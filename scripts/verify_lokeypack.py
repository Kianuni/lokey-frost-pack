#!/usr/bin/env python3
"""Structural integrity and vocabulary verifier for .lokeypack files."""

from __future__ import annotations

import argparse
import hashlib
import math
import struct
import sys
from pathlib import Path

REQUIRED_ENGLISH_TOKENS = [
    "app", "api", "aws", "bug", "cli", "cpu", "css", "dns", "gcp", "git",
    "gpu", "ide", "ios", "jsx", "jwt", "llm", "mac", "mcp", "npm", "pdf",
    "ppt", "pro", "sdk", "sql", "ssh", "tsx", "url", "usb", "vim", "vip",
    "vpn", "vue", "web", "xml", "zip",
    "java", "react", "flutter", "spring", "redis", "mysql", "docker",
    "iphone", "google", "rime", "lokey", "im", "youre",
]

REQUIRED_ENGLISH_TIER_WORDS: list[tuple[str, int]] = [
    ("the", -2380), ("an", -2380), ("its", -2380), ("was", -2380),
    ("has", -2380), ("did", -2380), ("ten", -2380),
    ("that", -2200), ("this", -2200), ("with", -2200), ("working", -2200),
    ("does", -2200), ("stories", -2200), ("seven", -2200), ("eight", -2200), ("nine", -2200),
    ("yes", -1950), ("no", -2080), ("ktv", -1920),
]

REQUIRED_CHINESE_WORDS: list[tuple[str, tuple[str, ...], int]] = [
    ("北京", ("bei", "jing"), -2600),
    ("上海", ("shang", "hai"), -2600),
    ("是的", ("shi", "de"), -2800),
    ("这个", ("zhe", "ge"), -2200),
    ("怎么办", ("zen", "me", "ban"), -2600),
    ("余额宝", ("yu", "e", "bao"), -3000),
    ("花呗", ("hua", "bei"), -3000),
    ("云闪付", ("yun", "shan", "fu"), -3100),
    ("支付宝", ("zhi", "fu", "bao"), -2800),
    ("微信支付", ("wei", "xin", "zhi", "fu"), -3000),
    ("小红书", ("xiao", "hong", "shu"), -3000),
    ("拼多多", ("pin", "duo", "duo"), -3000),
    ("瑞幸咖啡", ("rui", "xing", "ka", "fei"), -3200),
    ("饿了么", ("e", "le", "me"), -3000),
    ("微软双拼", ("wei", "ruan", "shuang", "pin"), -3200),
    ("小鹤双拼", ("xiao", "he", "shuang", "pin"), -3200),
    ("自然码", ("zi", "ran", "ma"), -3200),
    ("攻略", ("gong", "lve"), -3300),
    ("虐待", ("nve", "dai"), -3500),
    ("蜗牛", ("gua", "niu"), -3200),
    ("包括", ("bao", "gua"), -3000),
    ("液体", ("yi", "ti"), -3200),
    ("垃圾", ("le", "se"), -3600),
    ("暂停", ("zhan", "ting"), -3600),
]

MAINLAND_PRIMARY_NON_REGRESSION: list[tuple[tuple[str, ...], str, str]] = [
    (("yi", "ti"), "一体", "液体"),
    (("zhan", "shi"), "展示", "暂时"),
    (("zhan", "ting"), "展厅", "暂停"),
    (("bu", "zou"), "不走", "步骤"),
    (("gua", "hao"), "挂号", "括号"),
    (("fen", "bi"), "粉笔", "分泌"),
    (("qian", "wei"), "前卫", "纤维"),
]


def read_pool_str(buf: memoryview, pool_off: int, pool_size: int, s_off: int, s_len: int) -> str:
    if s_off < 0 or s_len <= 0 or s_off + s_len > pool_size:
        raise ValueError(f"Invalid string pool slice offset={s_off} len={s_len} pool_size={pool_size}")
    raw = bytes(buf[pool_off + s_off : pool_off + s_off + s_len])
    return raw.decode("utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify compiled .lokeypack binary integrity and vocabulary.")
    parser.add_argument("pack", type=Path, help="Path to compiled .lokeypack file")
    parser.add_argument(
        "--sha256-file",
        type=Path,
        default=None,
        help="Optional .sha256 checksum file to verify against (defaults to <pack>.sha256 if present)",
    )
    parser.add_argument(
        "--require-gram",
        action="store_true",
        help="Require embedded offline grammar segment",
    )
    args = parser.parse_args()

    pack_path: Path = args.pack
    if not pack_path.is_file():
        print(f"ERROR: Pack file not found: {pack_path}", file=sys.stderr)
        return 1

    data = pack_path.read_bytes()
    mv = memoryview(data)
    total_len = len(data)
    if total_len < 72 + 25376 + 48 or total_len % 8 != 0:
        print(f"ERROR: Invalid pack byte length {total_len}", file=sys.stderr)
        return 1

    sha_file = args.sha256_file
    if sha_file is None:
        candidate = Path(str(pack_path) + ".sha256")
        if candidate.is_file():
            sha_file = candidate
    actual_sha = hashlib.sha256(data).hexdigest()
    if sha_file is not None:
        expected_sha = sha_file.read_text(encoding="utf-8").strip().split()[0]
        if actual_sha != expected_sha:
            print(f"ERROR: SHA-256 mismatch: expected {expected_sha}, got {actual_sha}", file=sys.stderr)
            return 1

    hdr = struct.unpack_from("<18I", mv, 0)
    (
        magic,
        version,
        syl_count,
        syl_off,
        node_count,
        node_off,
        edge_count,
        edge_off,
        word_count,
        word_off,
        jp_count,
        jp_off,
        en_count,
        en_off,
        pool_size,
        pool_off,
        assoc_count,
        assoc_off,
    ) = hdr

    if magic != 0x464C4B4C or version != 2:
        print(f"ERROR: Invalid pack header magic={hex(magic)} version={version}", file=sys.stderr)
        return 1
    if syl_count < 400 or word_count < 400_000 or en_count < 15_000 or assoc_count < 100_000:
        print(
            f"ERROR: Unexpectedly low counts: syllables={syl_count}, words={word_count}, "
            f"english={en_count}, assoc={assoc_count}",
            file=sys.stderr,
        )
        return 1

    footer_off = total_len - 16
    scor_magic, scor_ver, scor_off, scor_sz = struct.unpack_from("<4I", mv, footer_off)
    if scor_magic != 0x4D4C4E4C or scor_ver != 2:
        print(f"ERROR: Invalid pack footer magic={hex(scor_magic)} ver={scor_ver}", file=sys.stderr)
        return 1
    if scor_off < pool_off + pool_size or scor_sz < 25376 or scor_off + scor_sz > footer_off - 32:
        print(f"ERROR: Invalid scoring section bounds off={scor_off} sz={scor_sz}", file=sys.stderr)
        return 1

    _, _, _, _, _, _, _, mat_off = struct.unpack_from("<8I", mv, scor_off)
    mat_floats = struct.unpack_from("<6336f", mv, mat_off)
    if not all(math.isfinite(v) and abs(v) <= 1.0e5 for v in mat_floats):
        print("ERROR: Out-of-range float in scoring section", file=sys.stderr)
        return 1

    etrl_off = footer_off - 32
    etrl_magic, etrl_ver, bwd_off, bwd_len, aux2_off, aux2_len, aux3_off, aux3_len = struct.unpack_from(
        "<4s7I", mv, etrl_off
    )
    if etrl_magic != b"LKEX" or etrl_ver != 1:
        print("ERROR: Missing or invalid extension trailer", file=sys.stderr)
        return 1
    end_of_scor = scor_off + scor_sz
    for name, c_off, c_len, exp_magic in [
        ("seg1", bwd_off, bwd_len, b"LNBR"),
        ("seg2", aux2_off, aux2_len, b"LNTR"),
        ("seg3", aux3_off, aux3_len, b"LNS6"),
    ]:
        if c_len == 0 or c_off < end_of_scor or c_off + c_len > etrl_off:
            print(f"ERROR: Invalid {name} slice off={c_off} len={c_len}", file=sys.stderr)
            return 1
        if bytes(mv[c_off : c_off + 4]) != exp_magic:
            print(f"ERROR: {name} magic mismatch: {bytes(mv[c_off : c_off + 4])!r}", file=sys.stderr)
            return 1

    gseg_summary = "none"
    max_etrl_end = max(bwd_off + bwd_len, aux2_off + aux2_len, aux3_off + aux3_len)
    gtrl_off = etrl_off - 16
    if max_etrl_end <= gtrl_off and bytes(mv[gtrl_off : gtrl_off + 4]) == b"LKGX":
        _, gtrl_ver, gram_off, gram_len = struct.unpack_from("<4s3I", mv, gtrl_off)
        if gtrl_ver != 1 or gram_len < 48 or gram_off % 8 != 0 or gram_len % 8 != 0:
            print("ERROR: Invalid grammar directory header", file=sys.stderr)
            return 1
        if gram_off < max_etrl_end or gram_off + gram_len > gtrl_off:
            print("ERROR: Out-of-bounds grammar slice", file=sys.stderr)
            return 1
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import grammar_segment

        rd = grammar_segment.GSEGReader(mv[gram_off : gram_off + gram_len])
        rd.validate_deep()
        for p_w, l_w, win_t, lose_t in [
            ("", "发表", "声明", "生命"),
            ("", "增强", "体质", "体制"),
            ("", "实时", "更新", "证明"),
            ("", "事实", "证明", "更新"),
            ("", "制定", "方案", "位置"),
            ("", "指定", "位置", "方案"),
            ("", "眼睛", "视力", "实力"),
            ("", "毕业", "典礼", "店里"),
            ("", "抑制", "物价", "我的"),
            ("时间", "的", "推移", "退役"),
            ("深刻", "的", "印象", "音箱"),
            ("强烈", "的", "反应", "反映"),
            ("如实", "地", "反映", "反应"),
            ("大量", "的", "精力", "经历"),
            ("人生", "的", "经历", "精力"),
            ("天青色", "等", "烟雨", "言语"),
            ("严厉", "的", "打击", "大家"),
        ]:
            s_win = rd.score_transition(p_w, l_w, win_t)
            s_lose = rd.score_transition(p_w, l_w, lose_t)
            if s_win <= s_lose or s_win < 130:
                print(
                    f"ERROR: Grammar ranking regression for {p_w}+{l_w}: '{win_t}'={s_win} vs '{lose_t}'={s_lose}",
                    file=sys.stderr,
                )
                return 1
        gseg_summary = f"{gram_len:,}B ({rd.context_count:,} ctx, {rd.edge_count:,} edges)"
    elif args.require_gram:
        print("ERROR: Missing required grammar segment", file=sys.stderr)
        return 1

    syl_to_id: dict[str, int] = {}
    for sid in range(1, syl_count + 1):
        raw8, _, slen, _, _ = struct.unpack_from("<8sBBHI", mv, syl_off + sid * 16)
        s = bytes(raw8[:slen]).decode("ascii")
        syl_to_id[s] = sid

    def lookup_trie_words(syls: tuple[str, ...]) -> dict[str, int]:
        node_idx = 0
        for s in syls:
            sid = syl_to_id.get(s)
            if sid is None:
                return {}
            first_edge, e_cnt, _, _, _, _ = struct.unpack_from("<IHHIhH", mv, node_off + node_idx * 16)
            lo, hi = 0, e_cnt - 1
            next_node = None
            while lo <= hi:
                mid = (lo + hi) >> 1
                e_sid, _, _, target_idx = struct.unpack_from("<HBBI", mv, edge_off + (first_edge + mid) * 8)
                if e_sid == sid:
                    next_node = target_idx
                    break
                if e_sid < sid:
                    lo = mid + 1
                else:
                    hi = mid - 1
            if next_node is None:
                return {}
            node_idx = next_node
        _, _, w_cnt, first_word, _, _ = struct.unpack_from("<IHHIhH", mv, node_off + node_idx * 16)
        out: dict[str, int] = {}
        for i in range(w_cnt):
            s_off, s_len, score_q8 = struct.unpack_from("<IHh", mv, word_off + (first_word + i) * 8)
            w_txt = read_pool_str(mv, pool_off, pool_size, s_off, s_len)
            out[w_txt] = score_q8
        return out

    def lookup_english(lower_key: str) -> tuple[str, int] | None:
        lo, hi = 0, en_count - 1
        while lo <= hi:
            mid = (lo + hi) >> 1
            l_off, d_off, l_len, d_len, score_q8, _ = struct.unpack_from("<IIHHhH", mv, en_off + mid * 16)
            k_str = read_pool_str(mv, pool_off, pool_size, l_off, l_len)
            if k_str == lower_key:
                d_str = read_pool_str(mv, pool_off, pool_size, d_off, d_len)
                return (d_str, score_q8)
            if k_str < lower_key:
                lo = mid + 1
            else:
                hi = mid - 1
        return None

    for tok in REQUIRED_ENGLISH_TOKENS:
        hit = lookup_english(tok)
        if hit is None:
            print(f"ERROR: Missing required English token '{tok}'", file=sys.stderr)
            return 1
        if hit[1] < -1900:
            print(f"ERROR: English token '{tok}' has weak score {hit[1]} (display='{hit[0]}')", file=sys.stderr)
            return 1

    for tok, min_q8 in REQUIRED_ENGLISH_TIER_WORDS:
        hit = lookup_english(tok)
        if hit is None:
            print(f"ERROR: Missing required core English word '{tok}'", file=sys.stderr)
            return 1
        if hit[1] < min_q8:
            print(f"ERROR: Core English word '{tok}' has weak score {hit[1]} < {min_q8} (display='{hit[0]}')", file=sys.stderr)
            return 1

    for w_txt, syls, min_q8 in REQUIRED_CHINESE_WORDS:
        words_at = lookup_trie_words(syls)
        if w_txt not in words_at:
            print(f"ERROR: Missing required Chinese word '{w_txt}' under {syls}", file=sys.stderr)
            return 1
        if words_at[w_txt] < min_q8:
            print(
                f"ERROR: Chinese word '{w_txt}' under {syls} has weak score {words_at[w_txt]} < {min_q8}",
                file=sys.stderr,
            )
            return 1

    for syls, ml_primary, tw_secondary in MAINLAND_PRIMARY_NON_REGRESSION:
        words_at = lookup_trie_words(syls)
        if ml_primary not in words_at or tw_secondary not in words_at:
            print(
                f"ERROR: Missing primary '{ml_primary}' or variant '{tw_secondary}' under {syls}",
                file=sys.stderr,
            )
            return 1
        best_word = max(words_at.items(), key=lambda kv: kv[1])[0]
        if best_word != ml_primary or words_at[ml_primary] - words_at[tw_secondary] < 400:
            print(
                f"ERROR: Mainland primary regression under {syls}: best='{best_word}' "
                f"('{ml_primary}'={words_at[ml_primary]} vs '{tw_secondary}'={words_at[tw_secondary]})",
                file=sys.stderr,
            )
            return 1

    jinv_words = lookup_trie_words(("ji", "nv"))
    if "妓女" in jinv_words:
        v_score = jinv_words["妓女"]
        if v_score > -3400:
            print(f"ERROR: Sensitive word under ('ji', 'nv') not demoted (score={v_score})", file=sys.stderr)
            return 1
        for benign in ("继女", "寄女"):
            if benign in jinv_words and jinv_words[benign] <= v_score:
                print(
                    f"ERROR: Benign word '{benign}' ({jinv_words[benign]}) did not outrank demoted term ({v_score})",
                    file=sys.stderr,
                )
                return 1

    def pack_code_be(acronym: str) -> int:
        raw_b = acronym.encode("ascii")[:8].ljust(8, b"\x00")
        return struct.unpack(">Q", raw_b)[0]

    def lookup_jianpin(acronym: str) -> list[str]:
        target = pack_code_be(acronym)
        lo, hi = 0, jp_count
        while lo < hi:
            mid = (lo + hi) >> 1
            k = struct.unpack_from(">Q", mv, jp_off + mid * 16)[0]
            if k < target:
                lo = mid + 1
            else:
                hi = mid
        out: list[str] = []
        idx = lo
        while idx < jp_count:
            k = struct.unpack_from(">Q", mv, jp_off + idx * 16)[0]
            if k != target:
                break
            w_off, w_len, _ = struct.unpack_from("<IHh", mv, jp_off + idx * 16 + 8)
            out.append(read_pool_str(mv, pool_off, pool_size, w_off, w_len))
            idx += 1
        return out

    def lookup_assoc(prefix: str) -> list[str]:
        target = prefix.encode("utf-8")
        lo, hi = 0, assoc_count
        while lo < hi:
            mid = (lo + hi) >> 1
            k_off, _, k_len, _, _, _ = struct.unpack_from("<IIHHhH", mv, assoc_off + mid * 16)
            k_bytes = bytes(mv[pool_off + k_off : pool_off + k_off + k_len])
            if k_bytes < target:
                lo = mid + 1
            else:
                hi = mid
        out: list[str] = []
        idx = lo
        while idx < assoc_count:
            k_off, v_off, k_len, v_len, _, _ = struct.unpack_from("<IIHHhH", mv, assoc_off + idx * 16)
            if bytes(mv[pool_off + k_off : pool_off + k_off + k_len]) != target:
                break
            out.append(read_pool_str(mv, pool_off, pool_size, v_off, v_len))
            idx += 1
        return out

    for acronym, expected_word in [
        ("hstz", "画蛇添足"),
        ("wmzk", "望梅止渴"),
        ("xzst", "雪中送炭"),
        ("pfcz", "破釜沉舟"),
        ("ysen", "一石二鸟"),
        ("qsbx", "七上八下"),
        ("qdtg", "巧夺天工"),
        ("gkts", "隔空投送"),
        ("xqtd", "星穹铁道"),
        ("hshwk", "黑神话悟空"),
    ]:
        jp_hits = lookup_jianpin(acronym)
        if expected_word not in jp_hits:
            print(f"ERROR: Jianpin '{acronym}' missing expected word '{expected_word}' (got {jp_hits[:5]})", file=sys.stderr)
            return 1

    for pref, expected_cont in [
        ("画蛇", "添足"),
        ("莫名", "其妙"),
        ("雪中", "送炭"),
        ("破釜", "沉舟"),
        ("一帆", "风顺"),
        ("望梅", "止渴"),
        ("锦上", "添花"),
        ("画蛇添", "足"),
    ]:
        ac_hits = lookup_assoc(pref)
        if expected_cont not in ac_hits:
            print(f"ERROR: Association '{pref}' missing expected continuation '{expected_cont}' (got {ac_hits[:5]})", file=sys.stderr)
            return 1

    obs = lookup_english("obsidian")
    if obs is None or obs[0] != "Obsidian":
        print(f"ERROR: Expected 'Obsidian' display casing for 'obsidian', got {obs}", file=sys.stderr)
        return 1

    print(
        f"VERIFY OK: {pack_path.name} ({total_len:,} bytes, sha256={actual_sha[:16]}..., "
        f"cn={word_count:,}, jp={jp_count:,}, en={en_count:,}, assoc={assoc_count:,}, gram={gseg_summary})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

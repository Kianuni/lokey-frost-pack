#!/usr/bin/env python3
"""Offline sentence-grammar segment compiler and reader."""

from __future__ import annotations

import math
import mmap
import multiprocessing as mp
import os
import struct
import time
from collections import defaultdict
from pathlib import Path

GSEG_MAGIC = b"LGRM"
GSEG_MAGIC_U32 = 0x4D52474C
GTRL_MAGIC = b"LKGX"
GTRL_MAGIC_U32 = 0x58474B4C
GSEG_VERSION = 1
GSEG_BLOCK_SHIFT = 6
GSEG_BLOCK_SIZE = 1 << GSEG_BLOCK_SHIFT
GSEG_HEADER_STRUCT = struct.Struct("<4s9IHHI")
GSEG_CTX_STRUCT = struct.Struct("<QIHh")
GSEG_EDGE_STRUCT = struct.Struct("<Q")

BARE_PARTICLE_TARGETS = frozenset({
    "的", "地", "得", "在", "再", "了", "着", "过",
    "吗", "呢", "吧", "啊", "呀", "哇", "啦", "嘛",
    "哦", "噢", "喔", "呗", "哈", "嘿", "呐", "哟", "咯", "喽",
})

FUNCTION_BRIDGE_SUFFIXES = ("的", "地", "得", "了", "在", "上", "下", "中", "里", "后", "前", "和", "与", "等")
FUNCTION_LEAD_PREFIXES = (
    "在", "对", "把", "被", "从", "向", "比", "跟", "和", "与",
    "为", "给", "不", "没", "很", "更", "最", "太", "是", "有", "去", "来",
)

LEXICAL_2CHAR_DE_TARGETS = frozenset({
    "目的", "标的", "有的", "真的", "别的", "新的", "好的", "是的", "的确", "打的",
})
LEXICAL_2CHAR_PARTICLE_END_TARGETS = frozenset({
    "为了", "除了", "了解", "明了", "知了", "算了", "完了", "罢了",
    "酒吧", "网吧", "贴吧", "氧吧", "嘴巴", "尾巴", "下巴", "泥巴", "大巴", "中巴", "哑巴",
    "干嘛", "喇嘛",
    "执着", "沉着", "衣着", "附着", "显著", "原著", "名著", "专著", "土著", "跟着", "随着", "沿着", "本着", "趁着", "接着",
    "存在", "现在", "正在", "实在", "内在", "外在", "潜在", "健在", "自在", "所在", "好在", "意在", "旨在",
})
UNSEGMENTED_GLUE_2CHAR_TARGETS = frozenset({
    "我是", "你是", "他是", "她是", "它是",
    "都很", "是很", "也很", "还很",
    "就会", "也会", "还会", "都会", "但会", "会对",
    "就像", "也像", "很像",
    "在一", "在找", "在看", "在想", "在做", "在说", "在吃", "在用",
    "并已", "生在", "生吧",
})
PRONOUN_OBJECT_TAILS = frozenset({"我", "你", "他", "她", "它"})
CLITIC_2CHAR_TAILS = frozenset({
    "了", "着", "吧", "吗", "呢", "啊", "呀", "哇", "啦", "嘛", "哦", "噢", "喔", "呗", "在",
})


def is_noisy_unsegmented_target(tgt: str) -> bool:
    if len(tgt) != 2:
        return False
    if tgt in UNSEGMENTED_GLUE_2CHAR_TARGETS:
        return True
    last = tgt[1]
    if last == "的":
        return tgt not in LEXICAL_2CHAR_DE_TARGETS
    if last in CLITIC_2CHAR_TAILS:
        return tgt not in LEXICAL_2CHAR_PARTICLE_END_TARGETS
    if last in PRONOUN_OBJECT_TAILS and tgt[0] in (
        "让", "给", "对", "向", "跟", "和", "与", "把", "被", "替", "帮", "陪", "找", "看", "问", "了", "但", "比", "使", "叫", "请",
    ):
        return True
    return False


def is_cjk_bmp(s: str) -> bool:
    return bool(s) and all(0x4E00 <= ord(ch) <= 0x9FFF for ch in s)


def pack_context_key64(ctx: str) -> int | None:
    n = len(ctx)
    if n < 1 or n > 4:
        return None
    codes = []
    for ch in ctx:
        cp = ord(ch)
        if cp < 0x4E00 or cp > 0x9FFF:
            return None
        codes.append(cp - 0x4E00 + 1)
    c0 = codes[0]
    c1 = codes[1] if n >= 2 else 0
    c2 = codes[2] if n >= 3 else 0
    c3 = codes[3] if n >= 4 else 0
    return (n << 60) | (c0 << 45) | (c1 << 30) | (c2 << 15) | c3


def pack_target_key48(tgt: str) -> int | None:
    if tgt == "$":
        return 7 << 45
    n = len(tgt)
    if n < 1:
        return None
    codes = []
    for ch in tgt:
        cp = ord(ch)
        if cp < 0x4E00 or cp > 0x9FFF:
            return None
        codes.append(cp - 0x4E00 + 1)
    if n == 1:
        return (1 << 45) | codes[0]
    if n == 2:
        return (2 << 45) | (codes[0] << 15) | codes[1]
    if n == 3:
        return (3 << 45) | (codes[0] << 30) | (codes[1] << 15) | codes[2]
    tag = 4 if n == 4 else 5
    h = 0x523B
    for c in codes[2:]:
        h = ((h * 0x9E37) ^ (c * 0x85EB) ^ (h >> 7)) & 0xFFFFFFFF
    tail15 = ((h >> 15) ^ h) & 0x7FFF
    return (tag << 45) | (codes[0] << 30) | (codes[1] << 15) | tail15


def fnv1a32(mv: memoryview, seed: int = 0x811C9DC5) -> int:
    h = seed
    n = len(mv)
    limit_head = min(n, 4096)
    for b in mv[:limit_head]:
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    for idx in range(limit_head, n, 64):
        h = ((h ^ mv[idx]) * 0x01000193) & 0xFFFFFFFF
    if n > limit_head:
        for b in mv[max(limit_head, n - 256) :]:
            h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h


class TargetWordTrieNode:
    __slots__ = ("children", "frozen_b0", "word", "weight")

    def __init__(self) -> None:
        self.children: dict[tuple[int, int], TargetWordTrieNode] = {}
        self.frozen_b0: tuple[tuple[int, tuple[tuple[int, TargetWordTrieNode], ...]], ...] = ()
        self.word: str | None = None
        self.weight: float = 0.0

    def freeze(self) -> None:
        if not self.children:
            self.frozen_b0 = ()
            return
        by_b0: dict[int, list[tuple[int, TargetWordTrieNode]]] = defaultdict(list)
        for (b0, b1), child in self.children.items():
            child.freeze()
            by_b0[b0].append((b1, child))
        self.frozen_b0 = tuple(
            (b0, tuple(sorted(b1_list, key=lambda x: x[0])))
            for b0, b1_list in sorted(by_b0.items(), key=lambda x: x[0])
        )
        self.children.clear()


def encode_octagram_char(ch: str) -> tuple[int, int] | None:
    u = ord(ch)
    if 0x4000 <= u < 0xA000:
        b0 = (u >> 8) + 0x40
        b1 = u & 0xFF
        if b1 == 0:
            return (0xE1, b0)
        return (b0, b1)
    return None


def encode_octagram_bytes(s: str) -> bytes | None:
    out = bytearray()
    for ch in s:
        u = ord(ch)
        if u < 0x80:
            out.append(u)
        elif 0x4000 <= u < 0xA000:
            b0 = (u >> 8) + 0x40
            b1 = u & 0xFF
            if b1 == 0:
                out.extend((0xE1, b0))
            else:
                out.extend((b0, b1))
        else:
            return None
    return bytes(out)


class DartsGramReader:

    VALUE_SCALE = 10000.0

    def __init__(self, path: Path) -> None:
        self._file = path.open("rb")
        self._mm = mmap.mmap(self._file.fileno(), 0, access=mmap.ACCESS_READ)
        if len(self._mm) < 48:
            raise ValueError(f"Grammar file too small: {path}")
        fmt = bytes(self._mm[:32]).split(b"\x00", 1)[0].decode("ascii", errors="replace")
        if not fmt.startswith("Rime::Grammar/"):
            raise ValueError(f"Unsupported .gram format header: {fmt!r}")
        _, da_size, rel_off_i32 = struct.unpack_from("<IIi", self._mm, 32)
        da_byte_off = 40 + rel_off_i32
        if da_byte_off < 40 or da_byte_off + da_size * 4 > len(self._mm):
            raise ValueError(f"Invalid double-array bounds off={da_byte_off} count={da_size}")
        self.da = memoryview(self._mm)[da_byte_off : da_byte_off + da_size * 4].cast("I")
        self.da_len = da_size

    def close(self) -> None:
        self.da.release()
        self._mm.close()
        self._file.close()

    def traverse_bytes(self, key_bytes: bytes, start_pos: int = 0) -> int | None:
        da = self.da
        n_da = self.da_len
        pos = start_pos
        for b in key_bytes:
            u = da[pos]
            off = (u >> 10) << ((u & 0x200) >> 6)
            nxt = pos ^ off ^ b
            if nxt >= n_da or (da[nxt] & 0x800000FF) != b:
                return None
            pos = nxt
        return pos

    def leaf_value_at(self, pos: int) -> float | None:
        da = self.da
        u = da[pos]
        if not (u & 0x100):
            return None
        off = (u >> 10) << ((u & 0x200) >> 6)
        leaf = pos ^ off
        if leaf >= self.da_len:
            return None
        return (da[leaf] & 0x7FFFFFFF) / self.VALUE_SCALE

    def query_rear_dollar(self, ctx_pos: int) -> float | None:
        p = self.traverse_bytes(b"$", ctx_pos)
        if p is None:
            return None
        return self.leaf_value_at(p)

    def intersect_target_trie(
        self,
        ctx_pos: int,
        root_node: TargetWordTrieNode,
        max_target_len: int,
    ) -> list[tuple[str, float, float]]:
        da = self.da
        n_da = self.da_len
        hits: list[tuple[str, float, float]] = []
        stack: list[tuple[int, TargetWordTrieNode, int]] = [(ctx_pos, root_node, 0)]

        while stack:
            pos, node, depth = stack.pop()
            u = da[pos]
            off = (u >> 10) << ((u & 0x200) >> 6)
            next_depth = depth + 1
            allow_deeper = next_depth < max_target_len
            for b0, b1_tuple in node.frozen_b0:
                p1 = pos ^ off ^ b0
                if p1 >= n_da or (da[p1] & 0x800000FF) != b0:
                    continue
                u1 = da[p1]
                off1 = (u1 >> 10) << ((u1 & 0x200) >> 6)
                for b1, child in b1_tuple:
                    p2 = p1 ^ off1 ^ b1
                    if p2 < n_da and (da[p2] & 0x800000FF) == b1:
                        if child.word is not None:
                            u2 = da[p2]
                            if u2 & 0x100:
                                lf = p2 ^ ((u2 >> 10) << ((u2 & 0x200) >> 6))
                                if lf < n_da:
                                    hits.append((child.word, (da[lf] & 0x7FFFFFFF) * 0.0001, child.weight))
                        if allow_deeper and child.frozen_b0:
                            stack.append((p2, child, next_depth))

        return hits


def quantize_gram_bonus_q8(ctx_len: int, tgt_len: int, log_val: float, tgt_weight: float) -> int:
    is_synthetic_ceiling = log_val >= 22.0
    log_w = min(4.8, max(0.0, math.log10(max(1.0, tgt_weight))))

    if tgt_len == 1:
        if is_synthetic_ceiling:
            return int(round(135 + 22.0 * log_w))
        if log_val < 13.8:
            return 0
        return max(45, min(260, int(round((log_val - 13.8) * 68.0))))

    if ctx_len == 1:
        if is_synthetic_ceiling:
            if tgt_weight < 40.0:
                return 0
            return int(round(155 + 24.0 * log_w))
        if log_val < 12.4:
            return 0
        return max(45, min(310, int(round((log_val - 12.4) * 84.0))))

    if ctx_len == 2:
        if is_synthetic_ceiling:
            if tgt_weight < 45.0:
                return 0
            return max(165, min(285, int(round(172.0 + 24.0 * log_w))))
        if log_val < 14.35:
            return 0
        return max(45, min(370, int(round((log_val - 14.35) * 86.0))))

    if is_synthetic_ceiling:
        if tgt_weight < 18.0:
            return 0
        return max(320, min(420, int(round(312.0 + 22.0 * log_w))))
    if log_val < 14.4:
        return 0
    return max(55, min(400, int(round((log_val - 14.4) * 86.0))))


def build_homophone_sensitivity_sets(
    cn_entries: dict[tuple[str, tuple[str, ...]], float] | None,
    word_max_w: dict[str, float],
) -> tuple[frozenset[str], frozenset[str], frozenset[str]]:
    if not cn_entries:
        all_words = frozenset(w for w in word_max_w if 1 <= len(w) <= 4 and is_cjk_bmp(w))
        return (all_words, all_words, frozenset())

    by_reading: dict[tuple[str, ...], list[tuple[str, float]]] = defaultdict(list)
    for (txt, syls), wt in cn_entries.items():
        if 1 <= len(txt) <= 4 and len(syls) == len(txt) and is_cjk_bmp(txt):
            by_reading[syls].append((txt, wt))

    homo_ctx: set[str] = set()
    close_top1: set[str] = set()
    non_top1: set[str] = set()
    for syls, items in by_reading.items():
        if len(syls) == 1:
            items.sort(key=lambda x: (-x[1], x[0]))
            top_wt = items[0][1] if items else 0.0
            if len(items) >= 2 and items[1][1] >= top_wt * 0.12:
                close_top1.add(items[0][0])
            for idx, (txt, wt) in enumerate(items[:16]):
                if wt >= max(80.0, top_wt * 0.012):
                    homo_ctx.add(txt)
                    if idx >= 1:
                        non_top1.add(txt)
            continue
        if len(items) < 2:
            continue
        items.sort(key=lambda x: (-x[1], x[0]))
        top_txt, top_wt = items[0]
        second_wt = items[1][1]
        if top_wt <= 0 or second_wt >= top_wt * 0.04:
            homo_ctx.add(top_txt)
        if top_wt <= 0 or second_wt >= top_wt * 0.08:
            close_top1.add(top_txt)
        for txt, wt in items[1:]:
            if wt >= max(10.0, top_wt * 0.0012):
                homo_ctx.add(txt)
                non_top1.add(txt)

    return (frozenset(homo_ctx), frozenset(close_top1), frozenset(non_top1))


def _is_ctx_homophone_active(ctx: str, homo_active: frozenset[str]) -> bool:
    if ctx in homo_active:
        return True
    clen = len(ctx)
    if clen == 3:
        if ctx[-1] in FUNCTION_BRIDGE_SUFFIXES and ctx[:2] in homo_active:
            return True
        if ctx[0] in FUNCTION_LEAD_PREFIXES and ctx[1:] in homo_active:
            return True
    return False


def _prune_ctx_edges(
    ctx: str,
    tgt_map: dict[str, int],
    close_top1: frozenset[str],
    non_top1: frozenset[str],
    ctx_is_homo: bool,
    ctx_is_high_freq: bool = False,
    attested_compounds: frozenset[str] = frozenset(),
) -> list[tuple[str, int]]:
    clen = len(ctx)
    if clen == 2:
        lane_a_cap = 96 if ctx_is_high_freq else 44
        lane_b_cap = (56 if ctx_is_high_freq else 24) if ctx_is_homo else (16 if ctx_is_high_freq else 8)
    elif clen == 1:
        lane_a_cap = 34 if ctx_is_high_freq else 14
        lane_b_cap = 16 if ctx_is_high_freq else 6
    else:
        lane_a_cap = 76 if ctx_is_high_freq else 36
        lane_b_cap = (28 if ctx_is_high_freq else 16) if ctx_is_homo else 8

    lane_a: list[tuple[int, int, str]] = []
    lane_b: list[tuple[int, int, str]] = []
    min_lane_b = 110 if ctx_is_homo else 175

    for tgt, bq8 in tgt_map.items():
        if tgt in BARE_PARTICLE_TARGETS or is_noisy_unsegmented_target(tgt):
            continue
        is_non_top1 = tgt in non_top1
        is_close_top1 = (not is_non_top1) and (tgt in close_top1)
        is_attested = bool(attested_compounds) and ((ctx + tgt) in attested_compounds)
        if is_non_top1 or is_close_top1:
            pri = bq8 + (36 if is_non_top1 else 12) + (16 if is_attested else 0)
            lane_a.append((pri, bq8, tgt))
        elif bq8 >= min_lane_b:
            pri_b = bq8 + (165 if is_attested else 0)
            lane_b.append((pri_b, bq8, tgt))

    lane_a.sort(key=lambda x: (-x[0], -x[1], x[2]))
    kept: list[tuple[str, int]] = [(tgt, bq8) for _, bq8, tgt in lane_a[:lane_a_cap]]

    for _, bq8, tgt in lane_a[lane_a_cap:]:
        if bq8 >= min_lane_b:
            pri_b = bq8 + (165 if (bool(attested_compounds) and ((ctx + tgt) in attested_compounds)) else 0)
            lane_b.append((pri_b, bq8, tgt))

    if lane_b and lane_b_cap > 0:
        lane_b.sort(key=lambda x: (-x[0], -x[1], x[2]))
        for _, bq8, tgt in lane_b[:lane_b_cap]:
            kept.append((tgt, bq8))
    return kept


_FORK_GRAM_READER: DartsGramReader | None = None
_FORK_ROOT_TRIE: TargetWordTrieNode | None = None
_FORK_NOISY_DE: frozenset[str] = frozenset()
_FORK_HOMO_ACTIVE: frozenset[str] = frozenset()
_FORK_CLOSE_TOP1: frozenset[str] = frozenset()
_FORK_NON_TOP1: frozenset[str] = frozenset()
_FORK_HIGH_FREQ_CTX: frozenset[str] = frozenset()
_FORK_ATTESTED_COMPOUNDS: frozenset[str] = frozenset()


def _scan_gram_chunk(contexts_chunk: list[str]) -> tuple[list[tuple[str, int, list[tuple[str, int]]]], int]:
    reader = _FORK_GRAM_READER
    root_trie = _FORK_ROOT_TRIE
    noisy_de = _FORK_NOISY_DE
    homo_active = _FORK_HOMO_ACTIVE
    close_top1 = _FORK_CLOSE_TOP1
    non_top1 = _FORK_NON_TOP1
    assert reader is not None and root_trie is not None

    results: list[tuple[str, int, list[tuple[str, int]]]] = []
    raw_count = 0

    for ctx in contexts_chunk:
        eb = encode_octagram_bytes(ctx)
        if eb is None:
            continue
        c_pos = reader.traverse_bytes(eb)
        if c_pos is None:
            continue
        clen = len(ctx)
        max_tlen = 2 if clen == 1 else min(3, 5 - clen)
        if max_tlen < 1:
            continue

        rear_q8 = 0
        if clen <= 3:
            rear_v = reader.query_rear_dollar(c_pos)
            if rear_v is not None and 12.5 <= rear_v < 22.0:
                rear_q8 = max(20, min(180, int(round((rear_v - 12.5) * 28.0))))

        hits = reader.intersect_target_trie(c_pos, root_trie, max_tlen)
        if not hits and rear_q8 == 0:
            continue

        local_map: dict[str, int] = {}
        last_ch = ctx[-1]
        block_de = last_ch in noisy_de
        for tgt, lval, tw in hits:
            if clen == 1 and len(tgt) == 1:
                continue
            if tgt in BARE_PARTICLE_TARGETS or tgt == ctx or is_noisy_unsegmented_target(tgt):
                continue
            if block_de and tgt.startswith("的"):
                continue
            bq8 = quantize_gram_bonus_q8(clen, len(tgt), lval, tw)
            if bq8 >= 45:
                raw_count += 1
                prev = local_map.get(tgt, 0)
                if bq8 > prev:
                    local_map[tgt] = bq8

        if local_map:
            ctx_is_homo = _is_ctx_homophone_active(ctx, homo_active)
            pruned = _prune_ctx_edges(
                ctx, local_map, close_top1, non_top1, ctx_is_homo, ctx in _FORK_HIGH_FREQ_CTX, _FORK_ATTESTED_COMPOUNDS
            )
            if pruned:
                results.append((ctx, rear_q8, pruned))

    return (results, raw_count)


def build_gseg_image(
    word_max_w: dict[str, float],
    simp_chars: set[str],
    noisy_de_prefixes: set[str],
    cn_entries: dict[tuple[str, tuple[str, ...]], float] | None = None,
    frost_dir: Path | None = None,
    gram_path: Path | None = None,
    max_c2_contexts: int = 28000,
    max_c3_word_contexts: int = 22000,
) -> tuple[bytes, dict[str, int]]:
    global _FORK_GRAM_READER, _FORK_ROOT_TRIE, _FORK_NOISY_DE, _FORK_HOMO_ACTIVE, _FORK_CLOSE_TOP1, _FORK_NON_TOP1, _FORK_HIGH_FREQ_CTX, _FORK_ATTESTED_COMPOUNDS
    t_start = time.time()

    homo_active, close_top1, non_top1 = build_homophone_sensitivity_sets(cn_entries, word_max_w)
    attested_compounds = frozenset(
        w for w, wt in word_max_w.items() if 4 <= len(w) <= 5 and wt >= 10.0 and is_cjk_bmp(w)
    )
    high_freq_w2 = sorted(
        ((w, wt) for w, wt in word_max_w.items() if len(w) == 2 and is_cjk_bmp(w)),
        key=lambda x: (-x[1], x[0]),
    )[:8500]
    high_freq_w1 = sorted(
        ((w, wt) for w, wt in word_max_w.items() if len(w) == 1 and is_cjk_bmp(w)),
        key=lambda x: (-x[1], x[0]),
    )[:600]
    high_freq_ctx_list: list[str] = [w for w, _ in high_freq_w1]
    for w, _ in high_freq_w2:
        high_freq_ctx_list.append(w)
        high_freq_ctx_list.append(w + "的")
        high_freq_ctx_list.append(w + "了")
        high_freq_ctx_list.append(w + "地")
    high_freq_ctx_set = frozenset(high_freq_ctx_list)

    root_trie = TargetWordTrieNode()
    valid_targets_count = 0

    for w, wt in word_max_w.items():
        wlen = len(w)
        if wlen < 1 or wlen > 4 or not is_cjk_bmp(w):
            continue
        if not all(c in simp_chars for c in w):
            continue
        if wlen == 1:
            if w in BARE_PARTICLE_TARGETS or wt < 150.0:
                continue
        elif wlen == 2:
            if wt < 10.0 or is_noisy_unsegmented_target(w):
                continue
        elif wlen == 3:
            if wt < 22.0:
                continue
        else:
            if wt < 35.0:
                continue

        node = root_trie
        ok = True
        for ch in w:
            pair = encode_octagram_char(ch)
            if pair is None:
                ok = False
                break
            nxt = node.children.get(pair)
            if nxt is None:
                nxt = TargetWordTrieNode()
                node.children[pair] = nxt
            node = nxt
        if ok:
            node.word = w
            node.weight = wt
            valid_targets_count += 1

    root_trie.freeze()
    print(
        f"    [gram] Built target word trie ({valid_targets_count:,} words, "
        f"{len(homo_active):,} homophone-active) in {time.time() - t_start:.2f}s",
        flush=True,
    )

    edges_by_ctx: dict[str, dict[str, int]] = defaultdict(dict)
    rear_by_ctx: dict[str, int] = {}
    noisy_de_frozen = frozenset(noisy_de_prefixes)

    def record_edge(ctx: str, tgt: str, bonus_q8: int) -> None:
        if bonus_q8 < 45 or not ctx or not tgt or ctx == tgt:
            return
        if tgt in BARE_PARTICLE_TARGETS or is_noisy_unsegmented_target(tgt):
            return
        if ctx[-1] in noisy_de_frozen and tgt.startswith("的"):
            return
        bucket = edges_by_ctx[ctx]
        prev = bucket.get(tgt, 0)
        if bonus_q8 > prev:
            bucket[tgt] = bonus_q8

    if cn_entries:
        for (txt, _), wt in cn_entries.items():
            if wt < 20.0 or not is_cjk_bmp(txt) or not all(c in simp_chars for c in txt):
                continue
            if len(txt) == 4:
                c2, t2 = txt[:2], txt[2:]
                if word_max_w.get(c2, 0.0) >= 15.0 and word_max_w.get(t2, 0.0) >= 15.0 and (c2 in homo_active or t2 in homo_active):
                    sc = max(145, min(260, int(round(115.0 + 38.0 * math.log10(wt + 1.0)))))
                    record_edge(c2, t2, sc)
            elif len(txt) == 5 and txt[2] in FUNCTION_BRIDGE_SUFFIXES:
                c2, c3, t2 = txt[:2], txt[:3], txt[3:]
                if word_max_w.get(c2, 0.0) >= 15.0 and word_max_w.get(t2, 0.0) >= 15.0 and (c2 in homo_active or t2 in homo_active):
                    sc = max(145, min(260, int(round(115.0 + 38.0 * math.log10(wt + 1.0)))))
                    record_edge(c3, t2, sc)

    if frost_dir is not None:
        t_corp = time.time()
        others_dir = frost_dir / "others"
        corpus_specs = [
            ("zhihu_deal_sort_merge.txt", 350_000, 30.0, 1.15),
            ("知频.txt", 450_000, 35.0, 1.05),
            ("维基频.txt", 450_000, 40.0, 0.95),
            ("3字统计结果.txt", 250_000, 45.0, 0.95),
        ]
        for fname, max_lines, min_raw_w, scale_mult in corpus_specs:
            fpath = others_dir / fname
            if not fpath.is_file():
                continue
            with fpath.open("r", encoding="utf-8", errors="ignore") as cf:
                for line_idx, raw in enumerate(cf):
                    if line_idx >= max_lines:
                        break
                    if "\t" not in raw:
                        continue
                    parts = raw.rstrip("\r\n").split("\t")
                    txt = parts[0]
                    tlen = len(txt)
                    if tlen < 3 or tlen > 6 or not is_cjk_bmp(txt):
                        continue
                    if not all(c in simp_chars for c in txt):
                        continue
                    try:
                        wv = float(parts[-1])
                    except ValueError:
                        continue
                    if wv < min_raw_w:
                        continue
                    for split_k in (1, 2, 3, 4):
                        if split_k >= tlen:
                            continue
                        tgt = txt[split_k:]
                        tgt_len = len(tgt)
                        if tgt_len < 2 or tgt_len > 4:
                            continue
                        if word_max_w.get(tgt, 0.0) < 10.0:
                            continue
                        ctx = txt[:split_k]
                        if 2 <= split_k <= 3:
                            if (
                                word_max_w.get(ctx, 0.0) < 8.0
                                and ctx[-1] not in FUNCTION_BRIDGE_SUFFIXES
                                and ctx[0] not in FUNCTION_LEAD_PREFIXES
                            ):
                                continue
                        elif split_k == 4:
                            if word_max_w.get(ctx[:2], 0.0) < 15.0 and word_max_w.get(ctx[:3], 0.0) < 15.0:
                                continue
                        sc = int(round((math.log10(wv * scale_mult + 1.0) - 1.15) * 92.0))
                        if 50 <= sc <= 340:
                            record_edge(ctx, tgt, sc)
        print(
            f"    [gram] Mined rime-frost corpora ({len(edges_by_ctx):,} contexts) in {time.time() - t_corp:.2f}s",
            flush=True,
        )

    gram_extracted_edges = 0
    if gram_path is not None and gram_path.is_file():
        t_gram = time.time()
        w1_ranked = sorted(
            ((w, wt) for w, wt in word_max_w.items() if len(w) == 1 and is_cjk_bmp(w) and w in simp_chars),
            key=lambda x: (-x[1], x[0]),
        )
        w2_ranked = sorted(
            ((w, wt) for w, wt in word_max_w.items() if len(w) == 2 and is_cjk_bmp(w) and all(c in simp_chars for c in w) and wt >= 8.0),
            key=lambda x: (-x[1], x[0]),
        )
        w3_ranked = sorted(
            ((w, wt) for w, wt in word_max_w.items() if len(w) == 3 and is_cjk_bmp(w) and all(c in simp_chars for c in w) and wt >= 5.0),
            key=lambda x: (-x[1], x[0]),
        )

        candidate_contexts: set[str] = set()
        for w, _ in w1_ranked[:1500]:
            if w not in ("的", "地", "得", "吗", "呢", "吧", "啊", "呀", "啦"):
                candidate_contexts.add(w)

        top_w2 = [w for w, _ in w2_ranked[:max_c2_contexts]]
        candidate_contexts.update(top_w2)
        top_w1_400 = [w for w, _ in w1_ranked[:400]]
        for lead in FUNCTION_LEAD_PREFIXES:
            for ch in top_w1_400:
                candidate_contexts.add(lead + ch)

        for w2 in top_w2[:20000]:
            candidate_contexts.add(w2 + "的")
            candidate_contexts.add(w2 + "了")
        for w2 in top_w2[:25000]:
            candidate_contexts.add(w2 + "等")
        for w2 in top_w2[:10000]:
            for suf in ("地", "得", "在", "上", "下", "中", "里", "后", "前", "和", "与"):
                candidate_contexts.add(w2 + suf)
        for lead in FUNCTION_LEAD_PREFIXES:
            for w2 in top_w2[:5500]:
                candidate_contexts.add(lead + w2)
        for w3, _ in w3_ranked[:max_c3_word_contexts]:
            candidate_contexts.add(w3)
            if len(w3) == 3:
                candidate_contexts.add(w3[1:] + "的")
                candidate_contexts.add(w3[1:] + "了")
                candidate_contexts.add(w3[1:] + "等")

        sorted_cands = sorted(candidate_contexts)
        reader = DartsGramReader(gram_path)
        try:
            _FORK_GRAM_READER = reader
            _FORK_ROOT_TRIE = root_trie
            _FORK_NOISY_DE = noisy_de_frozen
            _FORK_HOMO_ACTIVE = homo_active
            _FORK_CLOSE_TOP1 = close_top1
            _FORK_NON_TOP1 = non_top1
            _FORK_HIGH_FREQ_CTX = high_freq_ctx_set
            _FORK_ATTESTED_COMPOUNDS = attested_compounds

            use_workers = 1
            if "fork" in mp.get_all_start_methods() and os.environ.get("LOKEY_GRAM_WORKERS") != "1":
                use_workers = min(8, max(1, os.cpu_count() or 1))

            print(
                f"    [gram] Scanning {len(sorted_cands):,} candidate contexts in {gram_path.name} "
                f"(workers={use_workers})...",
                flush=True,
            )

            if use_workers > 1 and len(sorted_cands) >= 2000:
                chunk_sz = 2500
                chunks = [sorted_cands[i : i + chunk_sz] for i in range(0, len(sorted_cands), chunk_sz)]
                ctx_mp = mp.get_context("fork")
                with ctx_mp.Pool(processes=use_workers) as pool:
                    for chunk_res, chunk_raw in pool.imap(_scan_gram_chunk, chunks):
                        gram_extracted_edges += chunk_raw
                        for ctx, rq8, pruned_list in chunk_res:
                            if rq8 > 0:
                                rear_by_ctx[ctx] = rq8
                            bkt = edges_by_ctx[ctx]
                            for tgt, bq8 in pruned_list:
                                if bq8 > bkt.get(tgt, 0):
                                    bkt[tgt] = bq8
            else:
                chunk_res, chunk_raw = _scan_gram_chunk(sorted_cands)
                gram_extracted_edges += chunk_raw
                for ctx, rq8, pruned_list in chunk_res:
                    if rq8 > 0:
                        rear_by_ctx[ctx] = rq8
                    bkt = edges_by_ctx[ctx]
                    for tgt, bq8 in pruned_list:
                        if bq8 > bkt.get(tgt, 0):
                            bkt[tgt] = bq8
        finally:
            _FORK_GRAM_READER = None
            _FORK_ROOT_TRIE = None
            _FORK_ATTESTED_COMPOUNDS = frozenset()
            reader.close()

        print(
            f"    [gram] Extracted & pruned .gram contexts ({gram_extracted_edges:,} raw matches -> "
            f"{len(edges_by_ctx):,} active contexts) in {time.time() - t_gram:.2f}s",
            flush=True,
        )

    packed_contexts: list[tuple[int, int, list[tuple[int, int]]]] = []
    collision_drops = 0

    for ctx, tgt_map in edges_by_ctx.items():
        ckey = pack_context_key64(ctx)
        if ckey is None:
            continue
        ctx_is_homo = _is_ctx_homophone_active(ctx, homo_active)
        pruned_items = _prune_ctx_edges(
            ctx, tgt_map, close_top1, non_top1, ctx_is_homo, ctx in high_freq_ctx_set, attested_compounds
        )
        if not pruned_items:
            continue
        if not ctx_is_homo and pruned_items[0][1] < 95:
            continue
        by_tkey: dict[int, int] = {}
        for tgt_str, bq8 in pruned_items:
            tkey = pack_target_key48(tgt_str)
            if tkey is None:
                continue
            prev_b = by_tkey.get(tkey)
            if prev_b is not None:
                collision_drops += 1
                if bq8 > prev_b:
                    by_tkey[tkey] = bq8
            else:
                by_tkey[tkey] = bq8
        if not by_tkey:
            continue
        sorted_edges = sorted(by_tkey.items(), key=lambda kv: kv[0])
        rear_q8 = rear_by_ctx.get(ctx, 0)
        packed_contexts.append((ckey, rear_q8, sorted_edges))

    packed_contexts.sort(key=lambda item: item[0])

    context_count = len(packed_contexts)
    block_count = (context_count + GSEG_BLOCK_SIZE - 1) // GSEG_BLOCK_SIZE if context_count > 0 else 0
    block_dir_offset = GSEG_HEADER_STRUCT.size

    block_dir_buf = bytearray()
    for b_idx in range(block_count):
        first_key = packed_contexts[b_idx * GSEG_BLOCK_SIZE][0]
        block_dir_buf.extend(struct.pack("<Q", first_key))

    context_table_offset = block_dir_offset + len(block_dir_buf)
    ctx_table_buf = bytearray()
    edge_table_buf = bytearray()
    edge_cursor = 0
    max_bonus_seen = 0

    for ckey, rear_q8, edge_list in packed_contexts:
        ecnt = min(65535, len(edge_list))
        ctx_table_buf.extend(GSEG_CTX_STRUCT.pack(ckey, edge_cursor, ecnt, max(-32768, min(32767, rear_q8))))
        for tkey, bq8 in edge_list[:ecnt]:
            if bq8 > max_bonus_seen:
                max_bonus_seen = bq8
            u16_b = bq8 & 0xFFFF
            edge_u64 = (tkey << 16) | u16_b
            edge_table_buf.extend(GSEG_EDGE_STRUCT.pack(edge_u64))
        edge_cursor += ecnt

    edge_table_offset = context_table_offset + len(ctx_table_buf)
    total_edges = edge_cursor

    flags = 0x3
    skip_de_scale_pct = 82

    out = bytearray(GSEG_HEADER_STRUCT.size)
    out.extend(block_dir_buf)
    out.extend(ctx_table_buf)
    out.extend(edge_table_buf)
    while len(out) % 8 != 0:
        out.append(0)

    payload_csum = fnv1a32(memoryview(out)[48:])
    out[0:48] = GSEG_HEADER_STRUCT.pack(
        GSEG_MAGIC,
        GSEG_VERSION,
        flags,
        GSEG_BLOCK_SHIFT,
        context_count,
        block_count,
        block_dir_offset,
        context_table_offset,
        edge_table_offset,
        total_edges,
        min(65535, max_bonus_seen),
        skip_de_scale_pct,
        payload_csum,
    )

    elapsed = time.time() - t_start
    stats = {
        "valid_target_words": valid_targets_count,
        "homophone_active_words": len(homo_active),
        "gram_raw_candidates": gram_extracted_edges,
        "context_count": context_count,
        "block_count": block_count,
        "edge_count": total_edges,
        "max_bonus_q8": max_bonus_seen,
        "collision_drops": collision_drops,
        "byte_size": len(out),
        "elapsed_sec": round(elapsed, 2),
    }
    return bytes(out), stats


class GSEGReader:

    def __init__(self, buf: bytes | memoryview) -> None:
        mv = buf if isinstance(buf, memoryview) else memoryview(buf)
        if len(mv) < 48 or len(mv) % 8 != 0:
            raise ValueError(f"Invalid grammar segment byte length: {len(mv)}")
        (
            magic,
            ver,
            flags,
            block_shift,
            ctx_count,
            blk_count,
            blk_off,
            ctx_off,
            edge_off,
            edge_cnt,
            max_bonus,
            skip_de_pct,
            csum,
        ) = GSEG_HEADER_STRUCT.unpack_from(mv, 0)
        if magic != GSEG_MAGIC or ver != GSEG_VERSION:
            raise ValueError(f"Invalid grammar segment header={magic!r} ver={ver}")
        if block_shift != GSEG_BLOCK_SHIFT:
            raise ValueError(f"Unsupported grammar segment block_shift={block_shift}")
        exp_blocks = (ctx_count + GSEG_BLOCK_SIZE - 1) // GSEG_BLOCK_SIZE if ctx_count > 0 else 0
        if blk_count != exp_blocks:
            raise ValueError(f"Block count mismatch: {blk_count} != {exp_blocks}")
        if (
            blk_off != 48
            or ctx_off != blk_off + blk_count * 8
            or edge_off != ctx_off + ctx_count * 16
            or edge_off + edge_cnt * 8 > len(mv)
        ):
            raise ValueError("Invalid grammar segment bounds")
        actual_csum = fnv1a32(mv[48:])
        if csum != 0 and actual_csum != csum:
            raise ValueError(f"Grammar segment checksum mismatch: expected {hex(csum)}, got {hex(actual_csum)}")

        self.mv = mv
        self.flags = flags
        self.context_count = ctx_count
        self.block_count = blk_count
        self.block_dir_offset = blk_off
        self.context_table_offset = ctx_off
        self.edge_table_offset = edge_off
        self.edge_count = edge_cnt
        self.max_bonus_q8 = max_bonus
        self.skip_de_scale_pct = skip_de_pct

    def validate_deep(self) -> None:
        prev_ckey = -1
        for i in range(self.context_count):
            ckey, first_e, ecnt, _ = GSEG_CTX_STRUCT.unpack_from(
                self.mv, self.context_table_offset + i * 16
            )
            if ckey <= prev_ckey:
                raise ValueError(f"Non-monotonic context key at {i}")
            prev_ckey = ckey
            if first_e + ecnt > self.edge_count:
                raise ValueError(f"Out-of-bounds edge slice at context {i}")
            if i % GSEG_BLOCK_SIZE == 0:
                b_key = struct.unpack_from("<Q", self.mv, self.block_dir_offset + (i >> GSEG_BLOCK_SHIFT) * 8)[0]
                if b_key != ckey:
                    raise ValueError(f"Block directory mismatch at block {i >> GSEG_BLOCK_SHIFT}")

    def _find_context(self, ckey: int) -> tuple[int, int, int] | None:
        if self.context_count == 0:
            return None
        blo, bhi = 0, self.block_count - 1
        while blo <= bhi:
            bmid = (blo + bhi) >> 1
            k = struct.unpack_from("<Q", self.mv, self.block_dir_offset + bmid * 8)[0]
            if k <= ckey:
                blo = bmid + 1
            else:
                bhi = bmid - 1
        if bhi < 0:
            return None
        lo = bhi * GSEG_BLOCK_SIZE
        hi = min(self.context_count, lo + GSEG_BLOCK_SIZE) - 1
        while lo <= hi:
            mid = (lo + hi) >> 1
            mk, fe, ec, rear = GSEG_CTX_STRUCT.unpack_from(self.mv, self.context_table_offset + mid * 16)
            if mk == ckey:
                return (fe, ec, rear)
            if mk < ckey:
                lo = mid + 1
            else:
                hi = mid - 1
        return None

    def lookup_exact(self, ctx: str, tgt: str) -> int:
        ckey = pack_context_key64(ctx)
        tkey = pack_target_key48(tgt)
        if ckey is None or tkey is None:
            return 0
        hit = self._find_context(ckey)
        if hit is None:
            return 0
        first_e, ecnt, _ = hit
        lo = first_e
        hi = first_e + ecnt - 1
        while lo <= hi:
            mid = (lo + hi) >> 1
            ew = GSEG_EDGE_STRUCT.unpack_from(self.mv, self.edge_table_offset + mid * 8)[0]
            etk = ew >> 16
            if etk == tkey:
                raw_u16 = ew & 0xFFFF
                return raw_u16 - 0x10000 if (raw_u16 & 0x8000) else raw_u16
            if etk < tkey:
                lo = mid + 1
            else:
                hi = mid - 1
        return 0

    def score_transition(self, prev_word: str, last_word: str, target_word: str) -> int:
        if not target_word or target_word in BARE_PARTICLE_TARGETS or not is_cjk_bmp(target_word):
            return 0
        ctx_concat = (prev_word if is_cjk_bmp(prev_word) else "") + (last_word if is_cjk_bmp(last_word) else "")
        if not ctx_concat:
            return 0
        ctx_tail = ctx_concat[-4:]
        best = 0
        t_pref2 = target_word[:2] if len(target_word) >= 3 else None

        for clen in range(min(4, len(ctx_tail)), 0, -1):
            if clen == 1 and best >= 200:
                break
            sub_ctx = ctx_tail[-clen:]
            discount = 100 if clen >= 2 else 78
            sc = self.lookup_exact(sub_ctx, target_word)
            if t_pref2 is not None and clen >= 2:
                p_sc = (self.lookup_exact(sub_ctx, t_pref2) * 85) // 100
                if p_sc > sc:
                    sc = p_sc
            if sc > 0:
                weighted = (sc * discount) // 100
                if weighted > best:
                    best = weighted

        if len(ctx_tail) >= 3 and ctx_tail[-1] in ("的", "地", "了"):
            head2 = ctx_tail[-3:-1]
            sc_skip = self.lookup_exact(head2, target_word)
            if t_pref2 is not None:
                p_skip = (self.lookup_exact(head2, t_pref2) * 85) // 100
                if p_skip > sc_skip:
                    sc_skip = p_skip
            if sc_skip > 0:
                weighted_skip = (sc_skip * self.skip_de_scale_pct) // 100
                if weighted_skip > best:
                    best = weighted_skip

        return best

#!/usr/bin/env python3
"""Synchronizes release version, upstream commit/date, entry counts, byte size, and SHA-256 in README.md."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Update README.md metadata from manifest JSON.")
    parser.add_argument("--manifest", type=Path, required=True, help="Path to manifest JSON emitted by build_lokeypack.py")
    parser.add_argument("--version", type=str, required=True, help="Release tag (e.g. v0.9.8)")
    parser.add_argument("--readme", type=Path, default=Path("README.md"), help="Path to README.md")
    parser.add_argument(
        "--notices",
        type=Path,
        default=Path("THIRD_PARTY_NOTICES.md"),
        help="Optional path to THIRD_PARTY_NOTICES.md",
    )
    args = parser.parse_args()

    meta = json.loads(args.manifest.read_text(encoding="utf-8"))
    version = args.version if args.version.startswith("v") else f"v{args.version}"
    commit_sha: str = meta["upstream_commit"]
    commit_date: str = meta["upstream_date"]
    cn_words: int = meta["chinese_words"]
    jp_entries: int = meta["jianpin_entries"]
    en_entries: int = meta["english_entries"]
    assoc_entries: int = meta["association_entries"]
    gram_edges: int = int(meta.get("grammar_edges", 0))
    binary_bytes: int = meta["binary_bytes"]
    binary_mb_str = f"{binary_bytes / (1024 * 1024):.2f}"
    cn_wan_str = f"{cn_words / 10000:.1f}"
    cn_comma = f"{cn_words:,}"
    cn_url = cn_comma.replace(",", "%2C")
    sha256: str = meta["sha256"]

    text = args.readme.read_text(encoding="utf-8")

    text = re.sub(
        r"的 \d+\.\d+ 万词白霜外部词库包",
        f"的 {cn_wan_str} 万词白霜外部词库包",
        text,
    )
    text = re.sub(
        r"静态单文件免加载热挂载（<code>[\d.]+ MB</code>）",
        f"静态单文件免加载热挂载（<code>{binary_mb_str} MB</code>）",
        text,
    )
    text = re.sub(
        r"Entries-[\d%C]+%20CN%20%7C%20[\d.]+%20MB-6366F1",
        f"Entries-{cn_url}%20CN%20%7C%20{binary_mb_str}%20MB-6366F1",
        text,
    )
    text = re.sub(
        r"固定基线提交 `[0-9a-f]{40}`，`[\d-]+`",
        f"固定基线提交 `{commit_sha}`，`{commit_date}`",
        text,
    )
    text = re.sub(
        r"\(pinned at commit `[0-9a-f]{40}`, `[\d-]+`\)",
        f"(pinned at commit `{commit_sha}`, `{commit_date}`)",
        text,
    )
    text = re.sub(
        r"默认 commit: [0-9a-f]{40}",
        f"默认 commit: {commit_sha}",
        text,
    )
    text = re.sub(
        r"将 `[\d,]+` 条中文词条、`[\d,]+` 条简拼索引、`[\d,]+` 条英文/中英混输词条，以及 `[\d,]+` 条上下文搭配与 `[\d,]+` 条离线整句语法关系编译为单个静态 `\.lokeypack` 文件（`[\d.]+ MB`）",
        (
            f"将 `{cn_comma}` 条中文词条、`{jp_entries:,}` 条简拼索引、`{en_entries:,}` 条英文/中英混输词条，"
            f"以及 `{assoc_entries:,}` 条上下文搭配与 `{gram_edges:,}` 条离线整句语法关系编译为单个静态 `.lokeypack` 文件（`{binary_mb_str} MB`）"
        ),
        text,
    )
    text = re.sub(
        r"Packages `[\d,]+` Chinese words, `[\d,]+` Jianpin entries, `[\d,]+` English/CN-EN mixed entries, `[\d,]+` contextual association edges, and `[\d,]+` offline sentence-grammar edges into a single `[\d.]+ MB` static file",
        (
            f"Packages `{cn_comma}` Chinese words, `{jp_entries:,}` Jianpin entries, `{en_entries:,}` English/CN-EN mixed entries, "
            f"`{assoc_entries:,}` contextual association edges, and `{gram_edges:,}` offline sentence-grammar edges into a single `{binary_mb_str} MB` static file"
        ),
        text,
    )
    text = re.sub(
        r"- \*\*当前发布版本\*\*：`v[\d.]+`",
        f"- **当前发布版本**：`{version}`",
        text,
    )
    text = re.sub(
        r"- \*\*词条规模\*\*：`[\d,]+` 条中文词条 · `[\d,]+` 条简拼索引 · `[\d,]+` 条英文与混输词条",
        f"- **词条规模**：`{cn_comma}` 条中文词条 · `{jp_entries:,}` 条简拼索引 · `{en_entries:,}` 条英文与混输词条",
        text,
    )
    text = re.sub(
        r"- \*\*文件大小\*\*：`[\d,]+` 字节（`[\d.]+ MB`）",
        f"- **文件大小**：`{binary_bytes:,}` 字节（`{binary_mb_str} MB`）",
        text,
    )
    text = re.sub(
        r"- \*\*Release\*\*: `v[\d.]+`",
        f"- **Release**: `{version}`",
        text,
    )
    text = re.sub(
        r"- \*\*Entries\*\*: `[\d,]+` Chinese words · `[\d,]+` Jianpin · `[\d,]+` English/mixed",
        f"- **Entries**: `{cn_comma}` Chinese words · `{jp_entries:,}` Jianpin · `{en_entries:,}` English/mixed",
        text,
    )
    text = re.sub(
        r"- \*\*Size\*\*: `[\d,]+` bytes \(`[\d.]+ MB`\)",
        f"- **Size**: `{binary_bytes:,}` bytes (`{binary_mb_str} MB`)",
        text,
    )
    text = re.sub(
        r"- \*\*SHA-256\*\*：`[0-9a-f]{64}`",
        f"- **SHA-256**：`{sha256}`",
        text,
    )
    text = re.sub(
        r"- \*\*SHA-256\*\*: `[0-9a-f]{64}`",
        f"- **SHA-256**: `{sha256}`",
        text,
    )

    args.readme.write_text(text, encoding="utf-8")

    if args.notices.is_file():
        notices_text = args.notices.read_text(encoding="utf-8")
        notices_text = re.sub(
            r"- \*\*Pinned Baseline Commit\*\*: `[0-9a-f]{40}` \(`[\d-]+`\)",
            f"- **Pinned Baseline Commit**: `{commit_sha}` (`{commit_date}`)",
            notices_text,
        )
        args.notices.write_text(notices_text, encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

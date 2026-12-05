# Third-Party Notices and Attributions

`lokey-frost-pack` is licensed under the **GNU General Public License v3.0** (`LICENSE`). It compiles upstream open-source dictionaries and pre-computed statistical tables into a static `.lokeypack` lexicon file.

---

## 1. gaboolic/rime-frost (GPL-3.0)

- **Upstream Repository**: https://github.com/gaboolic/rime-frost
- **Pinned Baseline Commit**: `dd2b96d651da0f1221ec9112c4759a4819137a7a` (`2026-12-01`)
- **License**: GNU General Public License v3.0 — see `LICENSE` and `LICENSES/rime-frost-GPL-3.0.txt`
- **Scope**: `scripts/build_lokeypack.py` compiles Chinese dictionary tables (`cn_dicts/*.dict.yaml`, `cn_dicts_cell/*.dict.yaml`), frequency/orthography lists (`others/*.txt`), and English/CN-EN mixed tables (`en_dicts/*`) into `rime-frost.lokeypack` (excluding Emoji and OpenCC tables).
- **Upstream Acknowledgements**: `gaboolic/rime-frost` acknowledges and builds upon projects including:
  - [`iDvel/rime-ice`](https://github.com/iDvel/rime-ice) (`GPL-3.0`)
  - [`fxsjy/jieba`](https://github.com/fxsjy/jieba) (`MIT`)
  - [`mozillazg/python-pinyin`](https://github.com/mozillazg/python-pinyin) (`MIT`) and [`mozillazg/pinyin-data`](https://github.com/mozillazg/pinyin-data) (`MIT`)
  - [`esbatmop/MNBVC`](https://github.com/esbatmop/MNBVC) and [`kpu/kenlm`](https://github.com/kpu/kenlm)
  - Unicode Unihan, [`thunlp/THUOCL`](https://github.com/thunlp/THUOCL), `rime/rime-essay-simp`, `rimeinn/rime-moran`, `first20hours/google-10000-english`, and `tumuyan/rime-melt`

---

## 2. Tatoeba Mandarin Sentence Corpus (CC-BY-2.0 FR)

- **Files**: `data/mandarin-counts.tsv`, `data/commit-deltas.tsv`
- **Upstream Source**: https://tatoeba.org/en/downloads (`cmn_sentences_detailed.tsv.bz2`, SHA-256 `df15b916580d97db21a4f28c4f49f47aad7755025bc969b81762bcde6a47ea6a`)
- **License**: Creative Commons Attribution 2.0 France (`CC-BY-2.0 FR`) — https://creativecommons.org/licenses/by/2.0/fr/
- **Full Attribution & Contributor Credits**: See `LICENSES/Tatoeba.txt` verbatim.
- **Modifications**: Aggregated into simplified-Chinese phrase counts and numerical ranking parameters consumed offline by `scripts/build_lokeypack.py`; no raw sentence corpus is redistributed.

---

## 3. Universal Dependencies Chinese GSDSimp v2.16 (CC-BY-SA-4.0)

- **File**: `data/target-deltas.tsv`
- **Upstream Source**: https://github.com/UniversalDependencies/UD_Chinese-GSDSimp/tree/9b1fc1d388b8f4ac7cf12a704995618571454b80 (`v2.16`, derived from UD Chinese GSD; https://universaldependencies.org/treebanks/zh_gsdsimp/index.html)
- **Maintainers & Contributors**: Peng Qi, Koichi Yasuoka, and original Chinese Google Universal Dependency Treebank contributors.
- **License**: Creative Commons Attribution-ShareAlike 4.0 International (`CC-BY-SA-4.0`) — https://creativecommons.org/licenses/by-sa/4.0/
- **Full Attribution Notice**: See `LICENSES/UD-Chinese-GSDSimp.txt` verbatim.
- **Modifications**: Derived numerical word-scoring parameters (`data/target-deltas.tsv`) compiled into `rime-frost.lokeypack`; no raw treebank text is redistributed.

---

## 4. Statistical Association & Pre-Compiled Model Tables

- **Files**: `data/conversational-bigrams.tsv`, `data/conversational-assoc-v2.tsv`, `data/model_core.bin.zlib`, `data/model_chars.txt`, `data/ext_part1.bin`, `data/ext_part2.bin`, `data/ext_part3.bin`
- **Sources & Licenses**: Pre-compiled numerical scoring tables derived from `UD_Chinese-GSDSimp` `v2.16` (`CC-BY-SA-4.0`) and permissive (`MIT` / `Apache-2.0`) Chinese linguistic frequency statistics; no raw corpus text or upstream model weights are redistributed.

---

## 5. Wanxiang Rime Grammar Model (`amzxyz/rime-wanxiang-data`, CC BY 4.0)

- **Optional Build Input**: `vendor/wanxiang/wanxiang-lts-zh-hans.gram` (fetched via `scripts/fetch_wanxiang_gram.sh`)
- **Upstream Source**: https://github.com/amzxyz/rime-wanxiang-data/releases/tag/LTS (`wanxiang-lts-zh-hans.gram`, SHA-256 `e9ddd501b7d536bc5ea1346f8f900ae49a719a05be349e0a17cb27e717143ca5`)
- **Author & Contributors**: `amzxyz` and Rime Wanxiang contributors.
- **License**: Creative Commons Attribution 4.0 International (`CC BY 4.0`) — https://creativecommons.org/licenses/by/4.0/
- **Modifications**: Converted offline by `scripts/grammar_segment.py` into quantized transition tables embedded inside `rime-frost.lokeypack`.

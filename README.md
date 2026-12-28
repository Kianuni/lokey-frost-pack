<div align="center">
  <br>
  <h1>lokey-frost-pack</h1>
  <p><strong>面向 <a href="https://lokeyink.com/">Lokey</a>（对齐原生手感，支持全拼滑行、纯英文离线补全、九宫格与双拼的不联网 iOS 输入法）的 55.6 万词白霜外部词库包与离线编译器</strong></p>
  <p>静态单文件免加载热挂载（<code>83.81 MB</code>） · 支持本地 SHA-256 核验、浏览器可视化合包与 <code>--extra-dict</code> 离线定制</p>
  <p>
    <a href="https://lokeyink.com/"><strong>🌐 Lokey 产品官网</strong></a> ·
    <a href="https://apps.apple.com/app/lokey/id6837653938"><strong>🍎 App Store 下载</strong></a> ·
    <a href="https://studio.lokeyink.com/"><strong>🧩 词库合包工坊 (Pack Studio)</strong></a> ·
    <a href="https://www.icloud.com/shortcuts/c68654181363442c8388d4c869d6da57"><strong>⚡ iOS 快捷指令一键更新</strong></a> ·
    <a href="https://packs.lokeyink.com/latest/rime-frost.lokeypack"><strong>🚀 高速加速源下载</strong></a> ·
    <a href="https://github.com/Kianuni/lokey-frost-pack/releases/latest"><strong>📦 GitHub Releases</strong></a> ·
    <a href="https://github.com/Kianuni/Lokey-Audit">🔒 零联网审计仓 (Lokey-Audit)</a> ·
    <a href="#中文说明">简体中文</a> ·
    <a href="#english">English</a>
  </p>
  <p>
    <a href="https://github.com/Kianuni/lokey-frost-pack/releases/latest"><img alt="Latest Release" src="https://img.shields.io/github/v/release/Kianuni/lokey-frost-pack?style=flat-square&color=0EA5E9&label=Latest%20Pack"></a>
    <a href="https://lokeyink.com/"><img alt="Lokey Showcase" src="https://img.shields.io/badge/Lokey-Native%20Feel%20%C2%B7%20Offline-1D232A?style=flat-square"></a>
    <a href="https://github.com/Kianuni/Lokey-Audit"><img alt="Zero Network Audit" src="https://img.shields.io/badge/Client-Zero--Network%20Auditable-1E7E45?style=flat-square"></a>
    <img alt="Word Count" src="https://img.shields.io/badge/Entries-556%2C456%20CN%20%7C%2083.81%20MB-6366F1?style=flat-square">
  </p>
</div>

---

<a id="中文说明"></a>

## 中文说明

`lokey-frost-pack` 是面向 **[Lokey](https://lokeyink.com/)**（对齐原生手感，支持 26 键全拼与一笔滑行、纯英文离线补全纠错、九宫格 9 键及小鹤/自然码/微软/搜狗双拼的不联网 iOS 中文输入法）提供的**纯离线外部词库包、可视化合包工坊与离线编译器仓库**。Lokey 源码与二进制均不含任何网络框架或数据采集。

### 1. 项目定位与功能概览

- **词典底座（致敬开源上游）**：中文词汇表、多音字注音与基础词频源自开源项目 [`gaboolic/rime-frost`](https://github.com/gaboolic/rime-frost)（白霜词库，固定基线提交 `f0f40f031ab9d1d3feff8c6dedfe9de6e1168098`，`2026-12-18`），特此向上游维护者与社区贡献者致谢。
- **交付内容**：将 `556,456` 条中文词条、`219,187` 条简拼索引、`21,348` 条英文/中英混输词条，以及 `419,041` 条上下文搭配与 `4,635,441` 条离线整句语法关系编译为单个静态 `.lokeypack` 文件（`83.81 MB`），在保持键盘冷启动速度与低内存占用的同时提升长句同音消歧表现。
- **与客户端的隔离边界**：`.lokeypack` 为纯粹的被动只读静态数据文件。**Lokey** 主应用与键盘扩展内置独立基础词库（不导入外部包即可正常使用全部输入方案），且物理级零联网（可参见 [`Kianuni/Lokey-Audit`](https://github.com/Kianuni/Lokey-Audit)），永远不会联网拉取词库；有更大词量需求的用户可自愿下载 `.lokeypack` 后在本地手动导入。

### 2. 产物规格与 SHA-256 校验

- **当前发布版本**：`v0.9.12`（兼容 Lokey `1.0` 及后续版本；`Lokey 1.0.4+` 自动启用离线整句语法增强）
- **词条规模**：`556,456` 条中文词条 · `219,187` 条简拼索引 · `21,348` 条英文与混输词条
- **文件大小**：`87,885,952` 字节（`83.81 MB`）
- **SHA-256**：`92c956c78d84225dd8893edfc61b90e3d6e17c3923656b47bbee66db73375ec3`

从 [GitHub Releases](https://github.com/Kianuni/lokey-frost-pack/releases/latest) 或官方高速加速源（[`packs.lokeyink.com/latest/rime-frost.lokeypack`](https://packs.lokeyink.com/latest/rime-frost.lokeypack) · [`packs.lokeyink.com/latest/rime-frost.lokeypack.sha256`](https://packs.lokeyink.com/latest/rime-frost.lokeypack.sha256)，与 GitHub Releases 保持 SHA-256 字节级一致）下载词库包与校验文件至同一目录后，可在终端核验完整性：

```bash
shasum -a 256 -c rime-frost.lokeypack.sha256
# 预期输出: rime-frost.lokeypack: OK
```

### 3. iOS 导入与一键更新指南

1. **方式一（推荐）：iOS 快捷指令一键更新**
   - 安装官方透明可审计快捷指令 **[更新Lokey词库](https://www.icloud.com/shortcuts/c68654181363442c8388d4c869d6da57)**：一键通过 `packs.lokeyink.com` 下载最新外挂词库包，在系统快捷指令内完成本机 SHA-256 校验后自动唤起 Lokey 弹出导入确认页（联网全程留在系统快捷指令内，Lokey 本体保持零联网）。
2. **方式二：通过「文件」App 选择导入**
   - 下载 `rime-frost.lokeypack` 并保存至 iPhone「文件」App，打开 **Lokey → 词库数据 → 导入外部 `.lokeypack` 词库包** 选中该文件完成本机校验与安装。
3. **方式三：隔空投送（AirDrop）或「用 Lokey 打开」**
   - 从 Mac 通过 AirDrop 发送 `rime-frost.lokeypack` 至 iPhone，或在「文件」App 中点按该文件选择**分享 → 用 Lokey 打开**。
4. **一键切回内置词库**
   - 在「词库数据」页可随时查看词条规模与 SHA-256 摘要，并支持**一键切回内置基础词库**或左滑删除外部包。

### 4. 可视化合包工坊与离线自行编译 `.lokeypack`

- **在线免命令行（推荐）：[Lokey 词库合包工坊（Pack Studio）](https://studio.lokeyink.com/)** — 100% 运行在本地浏览器内（零服务器上传，支持断网使用）。选择官方白霜底座后，拖入搜狗 `.scel`、百度 `.bdict`、QQ `.qcel`、Rime `.dict.yaml` / `.userdb.txt` 或纯文本词表，数秒内在本机直接生成并校验定制 `.lokeypack`。

如需命令行复现或自动化编译，仅需 `git` 与 Python 3 标准库（零第三方 `pip` 依赖）：

```bash
# 场景 A：确定性复现发布版 rime-frost.lokeypack（默认 commit: f0f40f031ab9d1d3feff8c6dedfe9de6e1168098）
./scripts/fetch_rime_frost.sh
./scripts/fetch_wanxiang_gram.sh
PYTHONHASHSEED=0 python3 scripts/build_lokeypack.py
python3 scripts/verify_lokeypack.py --require-gram dist/rime-frost.lokeypack --sha256-file dist/rime-frost.lokeypack.sha256

# 场景 B：同步上游最新词条重新打包
RIME_FROST_COMMIT=main ./scripts/fetch_rime_frost.sh
python3 scripts/build_lokeypack.py -o dist/frost-latest.lokeypack

# 场景 C：并入自定义 Rime .dict.yaml 或制表符文本词表
python3 scripts/build_lokeypack.py \
  --extra-dict my_domain.dict.yaml \
  --extra-dict custom_terms.txt \
  -o dist/my-custom.lokeypack
```

### 5. 开源许可证与合规声明

- 本仓库源码与编译产物遵循 [`LICENSE`](./LICENSE) 所载开源许可证条款。
- 上游词典、语料及数据组件的许可证与归属声明见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) 与 [`LICENSES/`](./LICENSES/)。

---

<a id="english"></a>

## English

> 🌐 **Host Keyboard Showcase**: **[Lokey · Native iOS Feel, Physically Zero-Network](https://lokeyink.com/)** · 🍎 **App Store**: **[Download on the App Store](https://apps.apple.com/app/lokey/id6837653938)** · 🧩 **Pack Studio**: **[Browser Lexicon Merger](https://studio.lokeyink.com/)** · ⚡ **iOS Shortcut**: **[One-Tap Update](https://www.icloud.com/shortcuts/c68654181363442c8388d4c869d6da57)** · 🚀 **Fast Mirror**: **[`packs.lokeyink.com`](https://packs.lokeyink.com/latest/rime-frost.lokeypack)** · Security Audit Repo: **[`Kianuni/Lokey-Audit`](https://github.com/Kianuni/Lokey-Audit)** · Latest Release: **[`rime-frost.lokeypack`](https://github.com/Kianuni/lokey-frost-pack/releases/latest)**

`lokey-frost-pack` is the standalone, offline `.lokeypack` external lexicon pack, browser-based merger, and open-source compiler repository for **[Lokey](https://lokeyink.com/)**, an air-gapped, zero-network iOS Chinese keyboard (26-key Full Pinyin with single-stroke swipe, pure English offline completion & autocorrect, 9-key T9, and Xiaohe/Ziranma/Microsoft/Sogou Shuangpin) with zero networking frameworks or telemetry in source or binary.

### 1. Overview & Upstream Credit

- **Dictionary Foundation**: Chinese vocabulary, polyphone readings, and baseline word frequencies originate from [`gaboolic/rime-frost`](https://github.com/gaboolic/rime-frost) (pinned at commit `f0f40f031ab9d1d3feff8c6dedfe9de6e1168098`, `2026-12-18`). We gratefully acknowledge the upstream maintainers and contributors.
- **What `.lokeypack` Delivers**: Packages `556,456` Chinese words, `219,187` Jianpin entries, `21,348` English/CN-EN mixed entries, `419,041` contextual association edges, and `4,635,441` offline sentence-grammar edges into a single `83.81 MB` static file engineered for instant cold-launch and low runtime memory on iOS.
- **Independent Host App**: `.lokeypack` is a passive, read-only static binary file. **Lokey** ships with its own independent built-in lexicon (fully functional without any external pack) and never connects to the network (auditable in [`Kianuni/Lokey-Audit`](https://github.com/Kianuni/Lokey-Audit)).

### 2. Specifications & SHA-256 Checksum

- **Release**: `v0.9.12` (compatible with Lokey `1.0`+; `Lokey 1.0.4+` automatically enables offline sentence-grammar enhancements)
- **Entries**: `556,456` Chinese words · `219,187` Jianpin · `21,348` English/mixed
- **Size**: `87,885,952` bytes (`83.81 MB`)
- **SHA-256**: `92c956c78d84225dd8893edfc61b90e3d6e17c3923656b47bbee66db73375ec3`

```bash
shasum -a 256 -c rime-frost.lokeypack.sha256
# Expected: rime-frost.lokeypack: OK
```

### 3. iOS Import & One-Tap Update

1. **One-Tap iOS Shortcut (Recommended)**: Install **[Update Lokey Pack](https://www.icloud.com/shortcuts/c68654181363442c8388d4c869d6da57)** to fetch the latest pack from [`packs.lokeyink.com`](https://packs.lokeyink.com/latest/rime-frost.lokeypack), verify SHA-256 on-device, and open Lokey to import.
2. **Files App Picker**: Save `rime-frost.lokeypack` to the iOS **Files** app, then open **Lokey → Lexicon Data → Import External `.lokeypack`**.
3. **AirDrop / Open In**: AirDrop `rime-frost.lokeypack` from Mac to iPhone, or tap **Share → Open in Lokey** inside Files.

### 4. Browser Pack Studio & Offline CLI Build

- **No-CLI Browser Tool (Recommended): [Lokey Pack Studio](https://studio.lokeyink.com/)** — Runs 100% locally in your browser (zero server uploads, works offline). Load the official base pack, drop in Sogou `.scel`, Baidu `.bdict`, QQ `.qcel`, Rime `.dict.yaml` / `.userdb.txt`, or plain-text wordlists, and generate a verified custom `.lokeypack` in seconds.

For CLI reproduction or automated builds (requires only `git` and Python 3 standard library):

```bash
# Reproduce the release rime-frost.lokeypack
./scripts/fetch_rime_frost.sh
./scripts/fetch_wanxiang_gram.sh
PYTHONHASHSEED=0 python3 scripts/build_lokeypack.py
python3 scripts/verify_lokeypack.py --require-gram dist/rime-frost.lokeypack --sha256-file dist/rime-frost.lokeypack.sha256

# Merge custom Rime .dict.yaml or TSV wordlists
python3 scripts/build_lokeypack.py \
  --extra-dict my_domain.dict.yaml \
  -o dist/my-custom.lokeypack
```

### 5. License & Notices

- Repository source code and compiled artifacts are governed by [`LICENSE`](./LICENSE).
- Upstream dictionary, corpus, and data attributions are documented in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) and [`LICENSES/`](./LICENSES/).

---

<p align="center">
  <sub>
    <strong>Kianuni 苹果生态开源矩阵 · Apple Ecosystem Works</strong><br>
    <a href="https://github.com/Kianuni/Cutlo">Cutlo</a> ·
    <a href="https://github.com/Kianuni/Erosion-CN">Erosion-CN</a> ·
    <a href="https://github.com/Kianuni/AppleFlow">AppleFlow</a> ·
    <a href="https://github.com/Kianuni/AppleLens">AppleLens</a> ·
    <a href="https://github.com/Kianuni/WQGuard">WQGuard</a> ·
    <a href="https://github.com/Kianuni/Camlo">Camlo · 开幕</a> ·
    <a href="https://github.com/Kianuni/Enkard">Enkard</a>
  </sub>
</p>

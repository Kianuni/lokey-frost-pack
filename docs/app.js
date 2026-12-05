/* Lokey Pack Studio UI Controller */
(function () {
  "use strict";

  const OFFICIAL_PACK_MIRROR_URL = "https://packs.lokeyink.com/latest/rime-frost.lokeypack";
  const OFFICIAL_SHA_MIRROR_URL = "https://packs.lokeyink.com/latest/rime-frost.lokeypack.sha256";

  const I18N = {
    zh: {
      navSubtitle: "词库合包工坊",
      privacyBadge: "100% 浏览器本机内存合成 · 零上传服务器 · 支持断网运行",
      heroTitle: "把专业词库一键并入外挂词库包",
      heroDesc:
        "无需安装 Python 或敲命令行。选择官方白霜底座后，拖入搜狗细胞词库（<code>.scel</code>）、百度分类词库（<code>.bdict</code>）、QQ 分类词库（<code>.qcel</code>）、Rime 词表（<code>.dict.yaml</code> / <code>.userdb.txt</code>）或纯文本行业词表，数秒内在浏览器本地直接生成标准 <code>.lokeypack</code> 单文件。",
      step1Title: "加载基础词库底座（.lokeypack）",
      step1Sub: "以官方 55 万词白霜词库包作为底层词频与端侧语言模型底座",
      badgePending: "待加载",
      badgeLoaded: "✓ 底座就绪",
      fetchOfficialTitle: "⚡ 在线拉取最新官方白霜底座",
      fetchOfficialSub: "从 packs.lokeyink.com 拉取至浏览器内存并自动校验 SHA-256",
      pickLocalBaseTitle: "📂 选择本机已有的 .lokeypack 文件",
      pickLocalBaseSub: "支持点击选择或直接拖拽本机 rime-frost.lokeypack 到此处（纯离线可用）",
      mBaseFile: "当前底座",
      mBaseWords: "中文词条",
      mBaseEn: "简拼 / 英文混输",
      mBaseModel: "内置模型段",
      modelWithGram: "端侧语言模型 + 整句语法段",
      modelStandard: "端侧语言模型",
      step2Title: "添加专业词库或自定义词表（可多选叠加）",
      step2Sub: "支持搜狗 .scel、百度 .bdict、QQ .qcel、Rime .dict.yaml（自动剥离声调与辅助码）、.userdb.txt 及纯文本词表",
      step2EmptyBadge: "未添加词表",
      dropTitle: "点击选择词库文件，或将多个词库拖入此处",
      dropFormats:
        "支持格式：<code>.scel</code> 搜狗 · <code>.bdict</code> 百度 · <code>.qcel</code> QQ · <code>.dict.yaml</code> Rime · <code>.userdb.txt</code> · <code>.txt / .tsv</code>（含无拼音纯词条自动注音，兼容 UTF-8 / GB18030）",
      pasteToggle: "或者直接粘贴文本词条（支持「词条 Tab 拼音」或每行一个纯中文词）",
      pasteHint: "纯中文无拼音词条将基于底座词典自动执行多音字复合词注音（1–8 字）",
      addPastedBtn: "解析并加入列表",
      clearAllBtn: "清空全部",
      searchPlaceholder: "搜索已解析词条或拼音（如：阿司匹林 / asipilin）…",
      allSourcesOpt: "全部词表",
      thWord: "词条",
      thCode: "规范化拼音 / 编码",
      thSource: "来源词表",
      thTag: "备注",
      step3Title: "选择词频融合策略并生成外挂包",
      step3Sub: "生成前直接合入底层词典索引，导入 iPhone 后键盘零额外内存负担",
      presetLabel: "专业词频融合档位",
      presetGentle: "温和补充",
      presetBalanced: "均衡融入（推荐）",
      presetPriority: "专业优先",
      presetDesc_gentle: "以温和备选权重并入，适合 10 万条以上的百科/综合细胞词库，零干扰日常盲打首选。",
      presetDesc_balanced:
        "无同音冲突的专业长词直接排第 1，同时对极端高频值做安全封顶，绝不抢占「是的 / 这个 / 北京」等日常高频词首屏。",
      presetDesc_priority: "适当抬高专业词条权重，适合整天撰写病历、法律文书等重度垂直输入场景。",
      outNameLabel: "输出文件名",
      buildBtn: "在浏览器本地生成 .lokeypack",
      resultReadyBadge: "✓ 已在本地生成并校验通过",
      mFinalWords: "合并后中文总词数",
      mDeltaWords: "净新增 / 同音提权",
      mPackSize: "最终文件体积",
      downloadPackBtn: "⬇ 下载 .lokeypack 词库包",
      copyShaBtn: "复制 SHA-256",
      copiedShaBtn: "✓ 已复制",
      downloadShaBtn: "下载 .sha256 校验文件",
      importGuide:
        "<strong>导入 Lokey 方法：</strong>iPhone 下载完成后，在系统「文件」App 中点按该 <code>.lokeypack</code> 文件选择「用 Lokey 打开」（或打开 <strong>Lokey → 词库数据 → 导入外部词库包</strong> 选择该文件并核对上方 SHA-256）即可一键启用。",
      footerNote: "开源协议 GPL-3.0 · 词库编译全程运行于本地浏览器 Web Worker，无任何服务端通信 · 适配 Lokey iOS 离线输入法",
    },
    en: {
      navSubtitle: "Pack Studio",
      privacyBadge: "100% In-Browser Local Compilation · Zero Server Uploads · Works Offline",
      heroTitle: "Merge Custom Lexicons into a Single .lokeypack",
      heroDesc:
        "No Python or terminal required. Load the official Frost base pack, drop in Sogou (<code>.scel</code>), Baidu (<code>.bdict</code>), QQ (<code>.qcel</code>), Rime (<code>.dict.yaml</code> / <code>.userdb.txt</code>), or plain wordlists, and compile a standard <code>.lokeypack</code> locally in seconds.",
      step1Title: "Load Base .lokeypack",
      step1Sub: "Uses the 550k-word official Frost pack as the base lexicon & on-device language model",
      badgePending: "Pending",
      badgeLoaded: "✓ Base Ready",
      fetchOfficialTitle: "⚡ Fetch Latest Official Frost Pack",
      fetchOfficialSub: "Streams from packs.lokeyink.com into browser RAM and verifies SHA-256",
      pickLocalBaseTitle: "📂 Choose Local .lokeypack File",
      pickLocalBaseSub: "Click to pick or drag rime-frost.lokeypack from your device (100% offline)",
      mBaseFile: "Base File",
      mBaseWords: "Chinese Words",
      mBaseEn: "Jianpin / English",
      mBaseModel: "Embedded Models",
      modelWithGram: "On-Device Language Model + Grammar",
      modelStandard: "On-Device Language Model",
      step2Title: "Add Professional / Custom Dictionaries",
      step2Sub: "Supports Sogou .scel, Baidu .bdict, QQ .qcel, Rime .dict.yaml (strips tones & aux codes), .userdb.txt, and .txt/.tsv",
      step2EmptyBadge: "No Dicts Added",
      dropTitle: "Click to select dictionary files, or drag multiple files here",
      dropFormats:
        "Formats: <code>.scel</code> Sogou · <code>.bdict</code> Baidu · <code>.qcel</code> QQ · <code>.dict.yaml</code> Rime · <code>.userdb.txt</code> · <code>.txt / .tsv</code> (UTF-8 / GB18030)",
      pasteToggle: "Or paste plain wordlist lines directly (word<Tab>pinyin or one Chinese term per line)",
      pasteHint: "Pinyin-less Chinese terms (1–8 chars) are auto-romanized using compound readings from the base pack",
      addPastedBtn: "Parse & Add",
      clearAllBtn: "Clear All",
      searchPlaceholder: "Filter parsed words or Pinyin…",
      allSourcesOpt: "All Sources",
      thWord: "Surface",
      thCode: "Normalized Pinyin / Code",
      thSource: "Source",
      thTag: "Note",
      step3Title: "Weight Calibration & Local Build",
      step3Sub: "Merged directly into a unified static index with zero extra runtime memory on iOS",
      presetLabel: "Weight Blending Preset",
      presetGentle: "Gentle",
      presetBalanced: "Balanced (Recommended)",
      presetPriority: "Domain Priority",
      presetDesc_gentle: "Blends as gentle fallback candidates—ideal for 100k+ encyclopedia cell packs without disturbing everyday typing.",
      presetDesc_balanced:
        "Uncontested domain phrases rank #1 immediately while capping extreme raw weights so everyday words stay #1.",
      presetDesc_priority: "Boosts domain terms higher—suited for heavy medical, legal, or technical writing.",
      outNameLabel: "Output Filename",
      buildBtn: "Compile .lokeypack Locally",
      resultReadyBadge: "✓ Compiled & Verified Locally",
      mFinalWords: "Total Chinese Words",
      mDeltaWords: "New / Boosted",
      mPackSize: "Output Size",
      downloadPackBtn: "⬇ Download .lokeypack",
      copyShaBtn: "Copy SHA-256",
      copiedShaBtn: "✓ Copied",
      downloadShaBtn: "Download .sha256",
      importGuide:
        "<strong>How to import into Lokey:</strong> On iPhone, tap the downloaded <code>.lokeypack</code> in the <strong>Files</strong> app and choose <strong>Open in Lokey</strong> (or open <strong>Lokey → Lexicon Data → Import External .lokeypack</strong>).",
      footerNote: "GPL-3.0 · Runs 100% inside a local browser Web Worker with zero server communication · Built for Lokey on iOS",
    },
  };

  let curLang = "zh";
  let selectedPreset = "balanced";
  let baseLoaded = false;
  let sourcesMeta = []; // Array of source summaries
  let currentDownloadUrl = null;
  let lastBuiltSha256 = "";
  let lastBuiltFileName = "rime-frost-custom.lokeypack";
  let pastedBatchSeq = 1;

  // Worker RPC setup
  const worker = new Worker("./worker.js?v=2");
  let rpcSeq = 1;
  const pendingRpc = new Map();

  worker.onmessage = function (ev) {
    const data = ev.data || {};
    if (data.type === "PROGRESS") {
      updateBuildProgress(data.pct, data.stageText);
      return;
    }
    const entry = pendingRpc.get(data.id);
    if (!entry) return;
    pendingRpc.delete(data.id);
    if (data.ok) {
      entry.resolve(data.result);
    } else {
      entry.reject(new Error(data.error || "处理失败"));
    }
  };

  worker.onerror = function (err) {
    showError("本地编译线程异常：" + (err && err.message ? err.message : "未知错误"));
  };

  function callWorker(type, payload, transferList) {
    return new Promise(function (resolve, reject) {
      const id = rpcSeq++;
      pendingRpc.set(id, { resolve, reject });
      worker.postMessage({ id, type, payload }, transferList || []);
    });
  }

  // DOM Elements
  const el = {
    langToggleBtn: document.getElementById("langToggleBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    errorBanner: document.getElementById("errorBanner"),
    errorBannerText: document.getElementById("errorBannerText"),
    errorCloseBtn: document.getElementById("errorCloseBtn"),
    step1Badge: document.getElementById("step1Badge"),
    fetchRemoteBaseBtn: document.getElementById("fetchRemoteBaseBtn"),
    basePackInput: document.getElementById("basePackInput"),
    baseDropZone: document.getElementById("baseDropZone"),
    baseProgressWrap: document.getElementById("baseProgressWrap"),
    baseProgressLabel: document.getElementById("baseProgressLabel"),
    baseProgressPct: document.getElementById("baseProgressPct"),
    baseProgressBar: document.getElementById("baseProgressBar"),
    baseSummaryBox: document.getElementById("baseSummaryBox"),
    baseFileNameVal: document.getElementById("baseFileNameVal"),
    baseWordCountVal: document.getElementById("baseWordCountVal"),
    baseJpEnVal: document.getElementById("baseJpEnVal"),
    baseModelVal: document.getElementById("baseModelVal"),
    baseShaVal: document.getElementById("baseShaVal"),
    step2Card: document.getElementById("step2Card"),
    step2Badge: document.getElementById("step2Badge"),
    dictDropZone: document.getElementById("dictDropZone"),
    dictFilesInput: document.getElementById("dictFilesInput"),
    pasteTextarea: document.getElementById("pasteTextarea"),
    addPastedBtn: document.getElementById("addPastedBtn"),
    sourcesWrap: document.getElementById("sourcesWrap"),
    sourcesSummaryTitle: document.getElementById("sourcesSummaryTitle"),
    clearSourcesBtn: document.getElementById("clearSourcesBtn"),
    sourcesList: document.getElementById("sourcesList"),
    previewSearchInput: document.getElementById("previewSearchInput"),
    previewSourceSelect: document.getElementById("previewSourceSelect"),
    previewCountBar: document.getElementById("previewCountBar"),
    previewTbody: document.getElementById("previewTbody"),
    step3Card: document.getElementById("step3Card"),
    presetDescText: document.getElementById("presetDescText"),
    outputNameInput: document.getElementById("outputNameInput"),
    buildPackBtn: document.getElementById("buildPackBtn"),
    buildProgressWrap: document.getElementById("buildProgressWrap"),
    buildProgressLabel: document.getElementById("buildProgressLabel"),
    buildProgressPct: document.getElementById("buildProgressPct"),
    buildProgressBar: document.getElementById("buildProgressBar"),
    resultCard: document.getElementById("resultCard"),
    resultTitleText: document.getElementById("resultTitleText"),
    resultElapsedText: document.getElementById("resultElapsedText"),
    resTotalWordsVal: document.getElementById("resTotalWordsVal"),
    resDeltaWordsVal: document.getElementById("resDeltaWordsVal"),
    resSizeVal: document.getElementById("resSizeVal"),
    resShaVal: document.getElementById("resShaVal"),
    downloadPackLink: document.getElementById("downloadPackLink"),
    copyShaBtn: document.getElementById("copyShaBtn"),
    downloadShaBtn: document.getElementById("downloadShaBtn"),
  };

  function formatNum(n) {
    return Number(n || 0).toLocaleString();
  }

  function formatMB(bytes) {
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function showError(msg) {
    el.errorBannerText.textContent = msg;
    el.errorBanner.hidden = false;
  }

  function hideError() {
    el.errorBanner.hidden = true;
  }

  el.errorCloseBtn.addEventListener("click", hideError);

  function applyI18n() {
    const dict = I18N[curLang];
    document.documentElement.lang = curLang === "zh" ? "zh-CN" : "en";
    el.langToggleBtn.textContent = curLang === "zh" ? "EN" : "中文";

    document.querySelectorAll("[data-i18n]").forEach(function (node) {
      const key = node.getAttribute("data-i18n");
      if (dict[key] !== undefined) {
        if (dict[key].includes("<code") || dict[key].includes("<strong")) {
          node.innerHTML = dict[key];
        } else {
          node.textContent = dict[key];
        }
      }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (node) {
      const key = node.getAttribute("data-i18n-placeholder");
      if (dict[key]) node.setAttribute("placeholder", dict[key]);
    });

    el.presetDescText.textContent = dict["presetDesc_" + selectedPreset] || "";
    refreshStepBadges();
    renderSourcesList();
  }

  el.langToggleBtn.addEventListener("click", function () {
    curLang = curLang === "zh" ? "en" : "zh";
    applyI18n();
  });

  el.themeToggleBtn.addEventListener("click", function () {
    const html = document.documentElement;
    const current = html.getAttribute("data-theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDarkNow = current === "dark" || (!current && prefersDark);
    html.setAttribute("data-theme", isDarkNow ? "light" : "dark");
  });

  function refreshStepBadges() {
    const dict = I18N[curLang];
    if (baseLoaded) {
      el.step1Badge.textContent = dict.badgeLoaded;
      el.step1Badge.className = "state-badge state-ok";
      el.step2Card.classList.remove("is-disabled");
      el.step3Card.classList.remove("is-disabled");
    } else {
      el.step1Badge.textContent = dict.badgePending;
      el.step1Badge.className = "state-badge state-pending";
      el.step2Card.classList.add("is-disabled");
      el.step3Card.classList.add("is-disabled");
    }

    const totalCustom = sourcesMeta.reduce(function (acc, s) {
      return acc + s.cnCount + s.enCount;
    }, 0);

    if (sourcesMeta.length === 0) {
      el.step2Badge.textContent = dict.step2EmptyBadge;
      el.step2Badge.className = "state-badge state-pending";
    } else {
      el.step2Badge.textContent =
        curLang === "zh"
          ? `已载入 ${sourcesMeta.length} 份 · ${formatNum(totalCustom)} 词`
          : `${sourcesMeta.length} file(s) · ${formatNum(totalCustom)} entries`;
      el.step2Badge.className = "state-badge state-ok";
    }

    el.buildPackBtn.disabled = !baseLoaded;
  }

  // ---- STEP 1: Load Base Pack ----
  function renderBaseSummary(res) {
    const dict = I18N[curLang];
    baseLoaded = true;
    el.baseFileNameVal.textContent = `${res.fileName} (${formatMB(res.byteLength)})`;
    el.baseWordCountVal.textContent = formatNum(res.wordCount);
    el.baseJpEnVal.textContent = `${formatNum(res.jpCount)} / ${formatNum(res.enCount)}`;
    el.baseModelVal.textContent = res.hasGrammar ? dict.modelWithGram : dict.modelStandard;
    el.baseShaVal.textContent = res.sha256 || "—";
    el.baseSummaryBox.hidden = false;
    refreshStepBadges();
  }

  async function loadBaseBuffer(arrayBuffer, fileName, expectedSha256) {
    hideError();
    el.baseProgressWrap.hidden = false;
    el.baseProgressLabel.textContent =
      curLang === "zh" ? "正在校验底座结构与 SHA-256…" : "Validating base pack & SHA-256…";
    el.baseProgressPct.textContent = "92%";
    el.baseProgressBar.style.width = "92%";

    try {
      const res = await callWorker(
        "LOAD_BASE",
        { buffer: arrayBuffer, fileName, expectedSha256: expectedSha256 || "" },
        [arrayBuffer]
      );
      el.baseProgressBar.style.width = "100%";
      el.baseProgressPct.textContent = "100%";
      setTimeout(function () {
        el.baseProgressWrap.hidden = true;
      }, 260);
      renderBaseSummary(res);
    } catch (err) {
      el.baseProgressWrap.hidden = true;
      showError(err.message);
    }
  }

  async function fetchWithProgress(url, onPct) {
    const resp = await fetch(url, { mode: "cors", credentials: "omit" });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const contentLen = parseInt(resp.headers.get("content-length") || "0", 10);
    if (!resp.body || !contentLen) {
      const buf = await resp.arrayBuffer();
      onPct(100, buf.byteLength, buf.byteLength);
      return buf;
    }
    const reader = resp.body.getReader();
    const out = new Uint8Array(contentLen);
    let received = 0;
    let chunks = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!chunks && received + value.byteLength <= out.byteLength) {
        out.set(value, received);
      } else {
        if (!chunks) {
          chunks = [out.subarray(0, received)];
        }
        chunks.push(value);
      }
      received += value.byteLength;
      const pct = Math.min(95, Math.round((received / contentLen) * 90));
      onPct(pct, received, contentLen);
    }

    if (!chunks && received === out.byteLength) {
      return out.buffer;
    }
    const allChunks = chunks || [out.subarray(0, received)];
    const merged = new Uint8Array(received);
    let offset = 0;
    for (let i = 0; i < allChunks.length; i++) {
      merged.set(allChunks[i], offset);
      offset += allChunks[i].byteLength;
    }
    return merged.buffer;
  }

  el.fetchRemoteBaseBtn.addEventListener("click", async function () {
    hideError();
    el.fetchRemoteBaseBtn.disabled = true;
    el.baseProgressWrap.hidden = false;
    el.baseProgressBar.style.width = "4%";
    el.baseProgressPct.textContent = "4%";
    el.baseProgressLabel.textContent =
      curLang === "zh" ? "正在连接官方镜像源…" : "Connecting to official mirror…";

    // Try same-origin `./latest/rime-frost.lokeypack` or `../dist/rime-frost.lokeypack` first if available, else official mirror
    const candidateUrls = [
      { pack: "./latest/rime-frost.lokeypack", sha: "./latest/rime-frost.lokeypack.sha256" },
      { pack: "../dist/rime-frost.lokeypack", sha: "../dist/rime-frost.lokeypack.sha256" },
      { pack: OFFICIAL_PACK_MIRROR_URL, sha: OFFICIAL_SHA_MIRROR_URL },
    ];

    let loadedBuf = null;
    let expectedSha = "";

    for (let i = 0; i < candidateUrls.length; i++) {
      const cand = candidateUrls[i];
      try {
        try {
          const shaResp = await fetch(cand.sha, { mode: "cors", credentials: "omit" });
          if (shaResp.ok) {
            const shaTxt = (await shaResp.text()).trim();
            const firstTok = shaTxt.split(/\s+/)[0] || "";
            if (/^[0-9a-fA-F]{64}$/.test(firstTok)) {
              expectedSha = firstTok.toLowerCase();
            }
          }
        } catch (_) {
          // Optional SHA sidecar
        }

        loadedBuf = await fetchWithProgress(cand.pack, function (pct, recv, total) {
          el.baseProgressBar.style.width = pct + "%";
          el.baseProgressPct.textContent = pct + "%";
          el.baseProgressLabel.textContent =
            curLang === "zh"
              ? `正在下载官方底座（${formatMB(recv)} / ${formatMB(total)}）…`
              : `Downloading base pack (${formatMB(recv)} / ${formatMB(total)})…`;
        });
        break;
      } catch (_) {
        loadedBuf = null;
        expectedSha = "";
      }
    }

    el.fetchRemoteBaseBtn.disabled = false;
    if (!loadedBuf) {
      el.baseProgressWrap.hidden = true;
      showError(
        curLang === "zh"
          ? "当前环境暂无法跨域直连镜像流（或处于离线状态）。请先从 packs.lokeyink.com/latest/rime-frost.lokeypack 下载底座至本机，再点击右侧「选择本机已有的 .lokeypack 文件」加载。"
          : "Cross-origin stream unavailable or offline. Please download rime-frost.lokeypack locally first, then pick it via the right-hand tile."
      );
      return;
    }

    await loadBaseBuffer(loadedBuf, "rime-frost.lokeypack", expectedSha);
  });

  el.basePackInput.addEventListener("change", async function () {
    const file = el.basePackInput.files && el.basePackInput.files[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    el.basePackInput.value = "";
    await loadBaseBuffer(buf, file.name, "");
  });

  function bindDragHighlight(zoneEl, onDropFiles) {
    ["dragenter", "dragover"].forEach(function (evName) {
      zoneEl.addEventListener(evName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        zoneEl.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach(function (evName) {
      zoneEl.addEventListener(evName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        zoneEl.classList.remove("is-dragover");
      });
    });
    zoneEl.addEventListener("drop", function (e) {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0) {
        onDropFiles(Array.from(files));
      }
    });
  }

  bindDragHighlight(el.baseDropZone, async function (files) {
    const f = files[0];
    if (!f) return;
    const buf = await f.arrayBuffer();
    await loadBaseBuffer(buf, f.name, "");
  });

  // ---- STEP 2: Add Custom Dictionaries ----
  async function handleAddFiles(fileList) {
    if (!baseLoaded || !fileList || fileList.length === 0) return;
    hideError();
    const payloadFiles = [];
    const transfers = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const buf = await f.arrayBuffer();
      payloadFiles.push({ name: f.name, buffer: buf });
      transfers.push(buf);
    }
    try {
      const res = await callWorker(
        "ADD_FILES",
        {
          files: payloadFiles,
          query: el.previewSearchInput.value || "",
          filterSourceId: el.previewSourceSelect.value || "all",
        },
        transfers
      );
      for (let i = 0; i < res.added.length; i++) {
        sourcesMeta.push(res.added[i]);
      }
      syncSourceFilterOptions();
      renderSourcesList();
      renderPreviewTable(res.preview);
      refreshStepBadges();
      el.resultCard.hidden = true;
    } catch (err) {
      showError(err.message);
    }
  }

  el.dictFilesInput.addEventListener("change", async function () {
    const files = el.dictFilesInput.files ? Array.from(el.dictFilesInput.files) : [];
    el.dictFilesInput.value = "";
    await handleAddFiles(files);
  });

  bindDragHighlight(el.dictDropZone, handleAddFiles);

  el.addPastedBtn.addEventListener("click", async function () {
    const txt = (el.pasteTextarea.value || "").trim();
    if (!txt) return;
    hideError();
    try {
      const batchName =
        curLang === "zh" ? `粘贴词表 #${pastedBatchSeq++}` : `Pasted List #${pastedBatchSeq++}`;
      const res = await callWorker("ADD_FILES", {
        files: [{ name: batchName, textContent: txt }],
        query: el.previewSearchInput.value || "",
        filterSourceId: el.previewSourceSelect.value || "all",
      });
      for (let i = 0; i < res.added.length; i++) {
        sourcesMeta.push(res.added[i]);
      }
      el.pasteTextarea.value = "";
      syncSourceFilterOptions();
      renderSourcesList();
      renderPreviewTable(res.preview);
      refreshStepBadges();
      el.resultCard.hidden = true;
    } catch (err) {
      showError(err.message);
    }
  });

  el.clearSourcesBtn.addEventListener("click", async function () {
    await callWorker("CLEAR_SOURCES", {});
    sourcesMeta = [];
    syncSourceFilterOptions();
    renderSourcesList();
    renderPreviewTable({ totalMatched: 0, items: [] });
    refreshStepBadges();
    el.resultCard.hidden = true;
  });

  function syncSourceFilterOptions() {
    const curVal = el.previewSourceSelect.value;
    el.previewSourceSelect.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = I18N[curLang].allSourcesOpt;
    el.previewSourceSelect.appendChild(allOpt);

    sourcesMeta.forEach(function (s) {
      const opt = document.createElement("option");
      opt.value = s.sourceId;
      opt.textContent = s.metaTitle ? `${s.metaTitle} (${s.fileName})` : s.fileName;
      el.previewSourceSelect.appendChild(opt);
    });

    if (sourcesMeta.some((s) => s.sourceId === curVal)) {
      el.previewSourceSelect.value = curVal;
    } else {
      el.previewSourceSelect.value = "all";
    }
  }

  function renderSourcesList() {
    if (sourcesMeta.length === 0) {
      el.sourcesWrap.hidden = true;
      return;
    }
    el.sourcesWrap.hidden = false;
    const totalCn = sourcesMeta.reduce((a, s) => a + s.cnCount, 0);
    const totalEn = sourcesMeta.reduce((a, s) => a + s.enCount, 0);
    el.sourcesSummaryTitle.textContent =
      curLang === "zh"
        ? `已载入 ${sourcesMeta.length} 份词表（共解析中文词 ${formatNum(totalCn)} 条${totalEn > 0 ? ` · 英文混输 ${formatNum(totalEn)} 条` : ""}）`
        : `Loaded ${sourcesMeta.length} source(s) (${formatNum(totalCn)} Chinese${totalEn > 0 ? ` · ${formatNum(totalEn)} English` : ""})`;

    el.sourcesList.innerHTML = "";
    sourcesMeta.forEach(function (s) {
      const row = document.createElement("div");
      row.className = "source-item";

      const main = document.createElement("div");
      main.className = "source-main";

      const nameRow = document.createElement("div");
      nameRow.className = "source-name-row";

      const nameSpan = document.createElement("span");
      nameSpan.className = "source-name";
      nameSpan.textContent = s.metaTitle ? `${s.metaTitle} (${s.fileName})` : s.fileName;
      nameRow.appendChild(nameSpan);

      const fmtChip = document.createElement("span");
      fmtChip.className = "tag-chip";
      fmtChip.textContent = `${s.formatLabel} · ${s.encoding}`;
      nameRow.appendChild(fmtChip);

      if (s.metaCategory) {
        const catChip = document.createElement("span");
        catChip.className = "tag-chip tag-chip-green";
        catChip.textContent = s.metaCategory;
        nameRow.appendChild(catChip);
      }

      const meta = document.createElement("div");
      meta.className = "source-meta";
      const parts = [];
      parts.push(curLang === "zh" ? `有效中文词 ${formatNum(s.cnCount)} 条` : `${formatNum(s.cnCount)} CN words`);
      if (s.enCount > 0) {
        parts.push(curLang === "zh" ? `英文混输 ${formatNum(s.enCount)} 条` : `${formatNum(s.enCount)} EN tokens`);
      }
      if (s.autoRomanizedCount > 0) {
        parts.push(
          curLang === "zh"
            ? `含自动复合注音 ${formatNum(s.autoRomanizedCount)} 条`
            : `${formatNum(s.autoRomanizedCount)} auto-romanized`
        );
      }
      if (s.prunedPolyphoneCount > 0) {
        parts.push(
          curLang === "zh"
            ? `已净除多音冗余组合 ${formatNum(s.prunedPolyphoneCount)} 项`
            : `pruned ${formatNum(s.prunedPolyphoneCount)} noisy polyphone variants`
        );
      }
      const otherSkipped = Math.max(0, (s.skippedCount || 0) - (s.prunedPolyphoneCount || 0));
      if (otherSkipped > 0) {
        parts.push(
          curLang === "zh"
            ? `已过滤超长句/无效项 ${formatNum(otherSkipped)} 条`
            : `filtered ${formatNum(otherSkipped)} invalid/clause rows`
        );
      }
      meta.textContent = parts.join(" · ");

      main.appendChild(nameRow);
      main.appendChild(meta);

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "remove-btn";
      rmBtn.textContent = curLang === "zh" ? "移除" : "Remove";
      rmBtn.addEventListener("click", async function () {
        sourcesMeta = sourcesMeta.filter((x) => x.sourceId !== s.sourceId);
        syncSourceFilterOptions();
        const res = await callWorker("REMOVE_SOURCE", {
          sourceId: s.sourceId,
          query: el.previewSearchInput.value || "",
          filterSourceId: el.previewSourceSelect.value || "all",
        });
        renderSourcesList();
        renderPreviewTable(res.preview);
        refreshStepBadges();
        el.resultCard.hidden = true;
      });

      row.appendChild(main);
      row.appendChild(rmBtn);
      el.sourcesList.appendChild(row);
    });
  }

  function renderPreviewTable(preview) {
    const items = (preview && preview.items) || [];
    const total = (preview && preview.totalMatched) || 0;
    el.previewCountBar.textContent =
      curLang === "zh"
        ? `匹配词条 ${formatNum(total)} 条（当前预览前 ${items.length} 条）`
        : `${formatNum(total)} matching entries (showing top ${items.length})`;

    el.previewTbody.innerHTML = "";
    items.forEach(function (it) {
      const tr = document.createElement("tr");

      const tdWord = document.createElement("td");
      tdWord.textContent = it.surface;

      const tdCode = document.createElement("td");
      tdCode.className = "code-cell";
      tdCode.textContent = it.code;

      const tdSrc = document.createElement("td");
      tdSrc.textContent = it.sourceName;

      const tdNote = document.createElement("td");
      if (it.kind === "en") {
        tdNote.textContent = curLang === "zh" ? "中英混输" : "EN Mixed";
      } else if (it.autoRomanized) {
        tdNote.textContent = curLang === "zh" ? "自动注音" : "Auto Pinyin";
      } else if (it.hasExplicitWeight) {
        tdNote.textContent = `w=${it.weight}`;
      } else {
        tdNote.textContent = "—";
      }

      tr.appendChild(tdWord);
      tr.appendChild(tdCode);
      tr.appendChild(tdSrc);
      tr.appendChild(tdNote);
      el.previewTbody.appendChild(tr);
    });
  }

  let searchTimer = null;
  function triggerPreviewSearch() {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(async function () {
      if (sourcesMeta.length === 0) return;
      const preview = await callWorker("SEARCH_PREVIEW", {
        query: el.previewSearchInput.value || "",
        filterSourceId: el.previewSourceSelect.value || "all",
        limit: 80,
      });
      renderPreviewTable(preview);
    }, 90);
  }

  el.previewSearchInput.addEventListener("input", triggerPreviewSearch);
  el.previewSourceSelect.addEventListener("change", triggerPreviewSearch);

  // ---- STEP 3: Preset & Build ----
  document.querySelectorAll(".seg-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectedPreset = btn.getAttribute("data-preset") || "balanced";
      document.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      el.presetDescText.textContent = I18N[curLang]["presetDesc_" + selectedPreset] || "";
    });
  });

  function sanitizePackFileName(rawName) {
    let clean = (rawName || "").trim().replace(/[\\/:*?"<>|]+/g, "-");
    if (!clean) clean = "rime-frost-custom.lokeypack";
    if (!clean.toLowerCase().endsWith(".lokeypack")) {
      clean += ".lokeypack";
    }
    return clean;
  }

  function updateBuildProgress(pct, stageText) {
    el.buildProgressWrap.hidden = false;
    el.buildProgressBar.style.width = pct + "%";
    el.buildProgressPct.textContent = pct + "%";
    if (stageText) el.buildProgressLabel.textContent = stageText;
  }

  el.buildPackBtn.addEventListener("click", async function () {
    if (!baseLoaded) return;
    hideError();
    el.buildPackBtn.disabled = true;
    el.resultCard.hidden = true;
    updateBuildProgress(5, curLang === "zh" ? "正在启动本地编译…" : "Starting local build…");

    try {
      const outName = sanitizePackFileName(el.outputNameInput.value);
      el.outputNameInput.value = outName;

      const res = await callWorker("BUILD_PACK", { preset: selectedPreset });

      if (currentDownloadUrl) {
        URL.revokeObjectURL(currentDownloadUrl);
      }
      const blob = new Blob([res.buffer], { type: "application/octet-stream" });
      currentDownloadUrl = URL.createObjectURL(blob);
      lastBuiltSha256 = res.sha256;
      lastBuiltFileName = outName;

      el.resultTitleText.textContent = outName;
      el.resultElapsedText.textContent =
        curLang === "zh"
          ? `耗时 ${(res.elapsedMs / 1000).toFixed(2)} 秒`
          : `Built in ${(res.elapsedMs / 1000).toFixed(2)}s`;
      el.resTotalWordsVal.textContent = formatNum(res.stats.finalWords);
      const enSuffixZh = res.stats.addedEnWords > 0 ? ` · +${formatNum(res.stats.addedEnWords)} 英文` : "";
      const enSuffixEn = res.stats.addedEnWords > 0 ? ` · +${formatNum(res.stats.addedEnWords)} EN` : "";
      el.resDeltaWordsVal.textContent =
        curLang === "zh"
          ? `+${formatNum(res.stats.addedNewWords)} 新增 · ${formatNum(res.stats.updatedExistingWords)} 提权${enSuffixZh}`
          : `+${formatNum(res.stats.addedNewWords)} new · ${formatNum(res.stats.updatedExistingWords)} boosted${enSuffixEn}`;
      el.resSizeVal.textContent = `${formatMB(res.stats.byteLength)} (${formatNum(res.stats.byteLength)} B)`;
      el.resShaVal.textContent = res.sha256;

      el.downloadPackLink.href = currentDownloadUrl;
      el.downloadPackLink.download = outName;

      el.buildProgressWrap.hidden = true;
      el.resultCard.hidden = false;

      // Trigger automatic download convenience
      el.downloadPackLink.click();
    } catch (err) {
      el.buildProgressWrap.hidden = true;
      showError(err.message);
    } finally {
      el.buildPackBtn.disabled = false;
    }
  });

  el.copyShaBtn.addEventListener("click", async function () {
    if (!lastBuiltSha256) return;
    try {
      await navigator.clipboard.writeText(lastBuiltSha256);
      const dict = I18N[curLang];
      el.copyShaBtn.textContent = dict.copiedShaBtn;
      setTimeout(function () {
        el.copyShaBtn.textContent = I18N[curLang].copyShaBtn;
      }, 1600);
    } catch (_) {
      // Fallback selection
    }
  });

  el.downloadShaBtn.addEventListener("click", function () {
    if (!lastBuiltSha256) return;
    const content = `${lastBuiltSha256}  ${lastBuiltFileName}\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = lastBuiltFileName + ".sha256";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  });

  applyI18n();
})();

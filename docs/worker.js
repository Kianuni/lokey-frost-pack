/* Web Worker for Lokey Pack Studio — keeps main UI thread 100% non-blocking & avoids cloning huge entry arrays */
/* global importScripts, LokeyRepacker */
"use strict";

importScripts("./repacker-core.js");

let cachedBaseBytes = null;
let cachedBaseInfo = null;
let cachedBaseSha256 = "";
let cachedBaseName = "";
let cachedRomanizer = null;

// Keep parsed dictionary entries inside Worker heap (`id -> parsedSource`) so 100k+ `.scel` files never block main thread via structured-clone
const storedSources = new Map();
let nextSourceSeq = 1;

function getRomanizer() {
  if (!cachedBaseBytes || !cachedBaseInfo) return null;
  if (!cachedRomanizer) {
    cachedRomanizer = LokeyRepacker.createBasePackRomanizer(cachedBaseBytes, cachedBaseInfo);
  }
  return cachedRomanizer;
}

function summarizeSource(sourceId, parsed) {
  return {
    sourceId,
    fileName: parsed.fileName,
    format: parsed.format,
    formatLabel: parsed.formatLabel,
    encoding: parsed.encoding,
    metaTitle: parsed.metaTitle,
    metaCategory: parsed.metaCategory,
    metaDesc: parsed.metaDesc,
    totalRawCount: parsed.totalRawCount,
    cnCount: parsed.cnCount,
    enCount: parsed.enCount,
    autoRomanizedCount: parsed.autoRomanizedCount,
    prunedPolyphoneCount: parsed.prunedPolyphoneCount || 0,
    skippedCount: parsed.skippedCount,
    sampleEntries: parsed.entries.slice(0, 60),
  };
}

function searchStoredEntries(query, filterSourceId, limit) {
  const q = (query || "").trim().toLowerCase();
  const qCompact = q.replace(/[\s']+/g, "");
  const maxItems = limit || 80;
  const matched = [];
  let totalMatched = 0;

  for (const [sid, src] of storedSources.entries()) {
    if (filterSourceId && filterSourceId !== "all" && sid !== filterSourceId) continue;
    const entries = src.entries;
    for (let i = 0; i < entries.length; i++) {
      const item = entries[i];
      if (q) {
        const surfLower = item.surface.toLowerCase();
        if (item.kind === "en") {
          if (!surfLower.includes(q) && !item.lowerKey.includes(qCompact)) continue;
        } else {
          const pySpaced = item.syllables.join(" ");
          const pyCompact = item.syllables.join("");
          if (!surfLower.includes(q) && !pySpaced.includes(q) && !pyCompact.includes(qCompact)) {
            continue;
          }
        }
      }
      totalMatched++;
      if (matched.length < maxItems) {
        matched.push({
          sourceId: sid,
          sourceName: src.metaTitle || src.fileName,
          kind: item.kind,
          surface: item.surface,
          code: item.kind === "en" ? item.lowerKey : item.syllables.join(" "),
          weight: item.weight,
          hasExplicitWeight: item.hasExplicitWeight,
          autoRomanized: !!item.autoRomanized,
        });
      }
    }
  }

  return { totalMatched, items: matched };
}

self.onmessage = async function (ev) {
  const msg = ev.data || {};
  const { id, type, payload } = msg;

  try {
    if (type === "LOAD_BASE") {
      const uint8 = new Uint8Array(payload.buffer);
      const info = LokeyRepacker.inspectBasePack(uint8);
      const sha256 = payload.skipHash ? "" : await LokeyRepacker.sha256Hex(uint8);
      if (payload.expectedSha256 && sha256 && sha256 !== payload.expectedSha256.toLowerCase()) {
        throw new Error(
          `底座 SHA-256 校验不一致（期望 ${payload.expectedSha256.slice(0, 12)}…，实际 ${sha256.slice(0, 12)}…）。`
        );
      }
      cachedBaseBytes = uint8;
      cachedBaseInfo = info;
      cachedBaseSha256 = sha256;
      cachedBaseName = payload.fileName || "rime-frost.lokeypack";
      cachedRomanizer = null;

      self.postMessage({
        id,
        ok: true,
        result: {
          fileName: cachedBaseName,
          byteLength: info.byteLength,
          wordCount: info.wordCount,
          jpCount: info.jpCount,
          enCount: info.enCount,
          assocCount: info.assocCount,
          sylCount: info.sylCount,
          hasGrammar: info.hasGram,
          gramBytes: info.gramLen,
          gramContexts: info.gramContextCount,
          gramEdges: info.gramEdgeCount,
          sha256,
        },
      });
      return;
    }

    if (type === "ADD_FILES") {
      if (!cachedBaseInfo) {
        throw new Error("请先在第 1 步加载基础 .lokeypack 词库底座。");
      }
      const files = payload.files || [];
      const summaries = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const name = f.name || "自定义词表.txt";
        const lower = name.toLowerCase();
        let parsed;
        if (typeof f.textContent === "string") {
          parsed = LokeyRepacker.parseTextDictionary(
            f.textContent,
            name,
            cachedBaseInfo.sylToId,
            getRomanizer
          );
        } else {
          const u8 = new Uint8Array(f.buffer);
          const isScelOrQcelMagic =
            u8.byteLength >= 12 &&
            u8[0] === 0x40 &&
            u8[1] === 0x15 &&
            ((u8[5] === 0x43 && u8[6] === 0x53) || (u8[4] === 0xd2 && u8[5] === 0x6d && u8[6] === 0x53));
          const isBdictMagic =
            u8.byteLength >= 12 &&
            u8[0] === 0x62 &&
            u8[1] === 0x69 &&
            u8[2] === 0x70 &&
            u8[3] === 0x74 &&
            u8[4] === 0x62 &&
            u8[5] === 0x64 &&
            u8[6] === 0x73 &&
            u8[7] === 0x77;
          if (lower.endsWith(".bdict") || lower.endsWith(".bcd") || isBdictMagic) {
            parsed = LokeyRepacker.parseBdictBuffer(u8, name, cachedBaseInfo.sylToId, getRomanizer);
          } else if (lower.endsWith(".scel") || lower.endsWith(".qcel") || isScelOrQcelMagic) {
            parsed = LokeyRepacker.parseScelBuffer(u8, name, cachedBaseInfo.sylToId);
          } else {
            parsed = LokeyRepacker.parseTextDictionary(u8, name, cachedBaseInfo.sylToId, getRomanizer);
          }
        }
        const sourceId = `src_${nextSourceSeq++}`;
        storedSources.set(sourceId, parsed);
        summaries.push(summarizeSource(sourceId, parsed));
      }
      const preview = searchStoredEntries(payload.query || "", payload.filterSourceId || "all", 80);
      self.postMessage({ id, ok: true, result: { added: summaries, preview } });
      return;
    }

    if (type === "REMOVE_SOURCE") {
      if (payload && payload.sourceId) {
        storedSources.delete(payload.sourceId);
      }
      const preview = searchStoredEntries((payload && payload.query) || "", (payload && payload.filterSourceId) || "all", 80);
      self.postMessage({ id, ok: true, result: { preview } });
      return;
    }

    if (type === "CLEAR_SOURCES") {
      storedSources.clear();
      self.postMessage({ id, ok: true, result: { preview: { totalMatched: 0, items: [] } } });
      return;
    }

    if (type === "SEARCH_PREVIEW") {
      const preview = searchStoredEntries(
        (payload && payload.query) || "",
        (payload && payload.filterSourceId) || "all",
        (payload && payload.limit) || 80
      );
      self.postMessage({ id, ok: true, result: preview });
      return;
    }

    if (type === "BUILD_PACK") {
      if (!cachedBaseBytes || !cachedBaseInfo) {
        throw new Error("尚未加载基础 .lokeypack 词库底座。");
      }
      const activeSources = Array.from(storedSources.values());
      const t0 = Date.now();
      const built = await LokeyRepacker.repackLokeypack(
        cachedBaseBytes,
        activeSources,
        { preset: (payload && payload.preset) || "balanced" },
        function (pct, stageText) {
          self.postMessage({ type: "PROGRESS", id, pct, stageText });
        }
      );
      const elapsedMs = Date.now() - t0;
      const outBuf = built.bytes.buffer;
      self.postMessage(
        {
          id,
          ok: true,
          result: {
            buffer: outBuf,
            sha256: built.sha256,
            stats: built.stats,
            elapsedMs,
          },
        },
        [outBuf]
      );
      return;
    }

    throw new Error(`未知的 Worker 指令: ${type}`);
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
};

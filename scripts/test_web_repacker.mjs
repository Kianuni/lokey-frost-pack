#!/usr/bin/env node
/**
 * Automated end-to-end verification suite for `docs/repacker-core.js`:
 * 1. SHA-256 parity between WebCrypto and pure-JS fallback
 * 2. Bit-for-bit round-trip identity (`0` custom entries -> identical bytes & SHA-256)
 *    on both grammar-enabled and standard `.lokeypack` layouts
 * 3. Multi-format parsing & binary merge verification:
 *    - Sogou `.scel` (`0x44 -> 0x2628` and `0x45 -> 0x26C4` variants, `lue`/`nue` normalization)
 *    - Rime `.dict.yaml` (tone marks, `;aux` stripping, custom `columns:`, mixed CN-EN)
 *    - Rime `.userdb.txt` (including `c <= 0` tombstone filtering)
 *    - GB18030-encoded `.txt` (`'pin'yin` lines + Pinyin-less compound auto-romanization)
 * 4. Structural & vocabulary verification via `scripts/verify_lokeypack.py`
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const Repacker = require(path.join(repoRoot, "docs", "repacker-core.js"));

const packArg = process.argv[2] || path.join(repoRoot, "dist", "rime-frost.lokeypack");
assert.ok(fs.existsSync(packArg), `Base pack not found: ${packArg}`);

function nodeSha256(u8) {
  return crypto.createHash("sha256").update(u8).digest("hex");
}

function encodeUtf16LE(str) {
  return Buffer.from(str, "utf16le");
}

/**
 * Builds a valid binary Sogou `.scel` buffer (`variantByte = 0x44` or `0x45`) for testing.
 */
function buildSyntheticScel({ variantByte = 0x44, title, category, desc, pyList, wordGroups }) {
  const wordOffset = variantByte === 0x45 ? 0x26c4 : 0x2628;
  const bodyParts = [];

  for (const grp of wordGroups) {
    const hdr = Buffer.alloc(4 + grp.pyIndices.length * 2);
    hdr.writeUInt16LE(grp.words.length, 0);
    hdr.writeUInt16LE(grp.pyIndices.length * 2, 2);
    grp.pyIndices.forEach((idx, i) => hdr.writeUInt16LE(idx, 4 + i * 2));
    bodyParts.push(hdr);

    for (const w of grp.words) {
      const wBuf = encodeUtf16LE(w);
      const ext = Buffer.alloc(10);
      ext.writeUInt16LE(12, 0);
      const item = Buffer.alloc(2 + wBuf.length + 2 + ext.length);
      item.writeUInt16LE(wBuf.length, 0);
      wBuf.copy(item, 2);
      item.writeUInt16LE(ext.length, 2 + wBuf.length);
      ext.copy(item, 2 + wBuf.length + 2);
      bodyParts.push(item);
    }
  }

  const bodyBuf = Buffer.concat(bodyParts);
  const full = Buffer.alloc(wordOffset + bodyBuf.length);

  // Magic header
  full[0] = 0x40;
  full[1] = 0x15;
  full[4] = variantByte;
  full[5] = 0x43;
  full[6] = 0x53;
  full[7] = 0x01;
  full[8] = 0x01;

  encodeUtf16LE(title).copy(full, 0x130);
  encodeUtf16LE(category).copy(full, 0x338);
  encodeUtf16LE(desc).copy(full, 0x540);

  // Pinyin table at 0x1540
  full.writeUInt32LE(pyList.length, 0x1540);
  let pPos = 0x1544;
  pyList.forEach((py, idx) => {
    const pBuf = encodeUtf16LE(py);
    full.writeUInt16LE(idx, pPos);
    full.writeUInt16LE(pBuf.length, pPos + 2);
    pBuf.copy(full, pPos + 4);
    pPos += 4 + pBuf.length;
  });
  assert.ok(pPos <= wordOffset, "Synthetic SCEL pinyin table overflowed wordOffset");

  bodyBuf.copy(full, wordOffset);
  return new Uint8Array(full.buffer, full.byteOffset, full.byteLength);
}

/**
 * Builds a valid binary Baidu `.bdict` buffer (`biptbdsw`) for testing.
 */
function buildSyntheticBdict({ title, category, desc, records }) {
  const wordStart = 0x350;
  const parts = [];
  for (const rec of records) {
    const n = rec.pairs.length;
    const buf = Buffer.alloc(4 + n * 4);
    buf.writeUInt32LE(n, 0);
    rec.pairs.forEach(([sm, ym], idx) => {
      buf[4 + idx * 2] = sm;
      buf[4 + idx * 2 + 1] = ym;
    });
    encodeUtf16LE(rec.word).copy(buf, 4 + n * 2);
    parts.push(buf);
  }
  const body = Buffer.concat(parts);
  const full = Buffer.alloc(wordStart + body.length + 16);
  Buffer.from("biptbdsw", "ascii").copy(full, 0);
  full.writeUInt32LE(wordStart + body.length, 0x60);
  full.writeUInt32LE(records.length, 0x70);
  encodeUtf16LE(title).copy(full, 0x90);
  encodeUtf16LE(category).copy(full, 0x110);
  encodeUtf16LE(desc).copy(full, 0x150);
  body.copy(full, wordStart);
  return new Uint8Array(full.buffer, full.byteOffset, full.byteLength);
}

/**
 * Strips the embedded grammar slice from a grammar-enabled `.lokeypack`
 * to produce a valid standard `.lokeypack` (matching the 41.88 MB layout).
 */
function stripGrammarSegmentForTest(u8) {
  const info = Repacker.inspectBasePack(u8);
  if (!info.hasGram) return u8;
  assert.ok(info.hasExt, "Expected extension trailer alongside grammar directory");
  const out = new Uint8Array(info.gramOff + 48);
  out.set(u8.subarray(0, info.gramOff), 0);
  out.set(u8.subarray(info.extOff, info.extOff + 48), info.gramOff);
  return out;
}

/**
 * Looks up a word in a compiled `.lokeypack` binary directly via Trie edges.
 */
function lookupWordInPack(u8, syllables, targetSurface) {
  const info = Repacker.inspectBasePack(u8);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const dec = new TextDecoder("utf-8");

  let nodeIdx = 0;
  for (const s of syllables) {
    const sid = info.sylToId.get(s);
    if (!sid) return null;
    const nBase = info.nodeOff + nodeIdx * 16;
    const firstEdge = view.getUint32(nBase, true);
    const eCount = view.getUint16(nBase + 4, true);
    let foundChild = -1;
    let lo = 0, hi = eCount - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const ePos = info.edgeOff + (firstEdge + mid) * 8;
      const midSid = view.getUint16(ePos, true);
      if (midSid === sid) {
        foundChild = view.getUint32(ePos + 4, true);
        break;
      }
      if (midSid < sid) lo = mid + 1;
      else hi = mid - 1;
    }
    if (foundChild < 0) return null;
    nodeIdx = foundChild;
  }

  const nBase = info.nodeOff + nodeIdx * 16;
  const wCount = view.getUint16(nBase + 6, true);
  const firstWord = view.getUint32(nBase + 8, true);
  for (let i = 0; i < wCount; i++) {
    const wPos = info.wordOff + (firstWord + i) * 8;
    const sOff = view.getUint32(wPos, true);
    const sLen = view.getUint16(wPos + 4, true);
    const score = view.getInt16(wPos + 6, true);
    const txt = dec.decode(u8.subarray(info.poolOff + sOff, info.poolOff + sOff + sLen));
    if (txt === targetSurface) {
      return { rank: i, score, totalAtNode: wCount };
    }
  }
  return null;
}

function lookupJianpinInPack(u8, acronym, targetSurface) {
  const info = Repacker.inspectBasePack(u8);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const dec = new TextDecoder("utf-8");

  let codeBE = 0n;
  for (let i = 0; i < 8; i++) {
    const b = i < acronym.length ? acronym.charCodeAt(i) & 0xff : 0;
    codeBE = (codeBE << 8n) | BigInt(b);
  }

  // Binary search lower bound in `jianpin`
  let lo = 0, hi = info.jpCount;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const k = view.getBigUint64(info.jpOff + mid * 16, false);
    if (k < codeBE) lo = mid + 1;
    else hi = mid;
  }
  for (let idx = lo; idx < info.jpCount; idx++) {
    const rOff = info.jpOff + idx * 16;
    if (view.getBigUint64(rOff, false) !== codeBE) break;
    const sOff = view.getUint32(rOff + 8, true);
    const sLen = view.getUint16(rOff + 12, true);
    const score = view.getInt16(rOff + 14, true);
    const txt = dec.decode(u8.subarray(info.poolOff + sOff, info.poolOff + sOff + sLen));
    if (txt === targetSurface) return { score };
  }
  return null;
}

function lookupEnglishInPack(u8, lowerKey) {
  const info = Repacker.inspectBasePack(u8);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const dec = new TextDecoder("utf-8");

  let lo = 0, hi = info.enCount - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const eOff = info.enOff + mid * 16;
    const lOff = view.getUint32(eOff, true);
    const lLen = view.getUint16(eOff + 8, true);
    const k = dec.decode(u8.subarray(info.poolOff + lOff, info.poolOff + lOff + lLen));
    if (k === lowerKey) {
      const dOff = view.getUint32(eOff + 4, true);
      const dLen = view.getUint16(eOff + 10, true);
      const score = view.getInt16(eOff + 12, true);
      const display = dec.decode(u8.subarray(info.poolOff + dOff, info.poolOff + dOff + dLen));
      return { display, score };
    }
    if (k < lowerKey) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

async function main() {
  console.log("==> [1/4] Testing SHA-256 parity (WebCrypto vs pure-JS fallback)...");
  for (const sz of [0, 1, 55, 56, 64, 65, 128, 100_003]) {
    const sample = crypto.randomBytes(sz);
    const u8 = new Uint8Array(sample.buffer, sample.byteOffset, sample.byteLength);
    const expected = nodeSha256(u8);
    const gotWeb = await Repacker.sha256Hex(u8);
    assert.equal(gotWeb, expected, `WebCrypto SHA-256 mismatch at size ${sz}`);

    const savedCrypto = globalThis.crypto;
    try {
      Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
      const gotPure = await Repacker.sha256Hex(u8);
      assert.equal(gotPure, expected, `Pure-JS SHA-256 mismatch at size ${sz}`);
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: savedCrypto, configurable: true });
    }
  }

  console.log("==> [2/4] Testing zero-entry round-trip bit-for-bit identity on both 80MB & 41MB layouts...");
  const rawBuf = fs.readFileSync(packArg);
  const base80 = new Uint8Array(rawBuf.buffer, rawBuf.byteOffset, rawBuf.byteLength);
  const origSha80 = nodeSha256(base80);
  const info80 = Repacker.inspectBasePack(base80);

  const t0 = Date.now();
  const rt80 = await Repacker.repackLokeypack(base80, [], { preset: "balanced" });
  const rt80Ms = Date.now() - t0;
  assert.equal(rt80.bytes.byteLength, base80.byteLength, "Round-trip 80MB byteLength changed");
  assert.equal(rt80.sha256, origSha80, "Round-trip 80MB SHA-256 must be bit-for-bit identical");
  console.log(`    80MB pack zero-entry round-trip OK in ${rt80Ms} ms (SHA-256=${rt80.sha256.slice(0, 16)}...)`);

  const base41 = stripGrammarSegmentForTest(base80);
  const origSha41 = nodeSha256(base41);
  const info41 = Repacker.inspectBasePack(base41);
  assert.equal(info41.hasGram, false, "Stripped 41MB test pack should have hasGram=false");
  const rt41 = await Repacker.repackLokeypack(base41, [], { preset: "balanced" });
  assert.equal(rt41.bytes.byteLength, base41.byteLength, "Round-trip 41MB byteLength changed");
  assert.equal(rt41.sha256, origSha41, "Round-trip 41MB SHA-256 must be bit-for-bit identical");
  console.log(`    41MB pack zero-entry round-trip OK (size=${base41.byteLength.toLocaleString()}B, SHA-256=${rt41.sha256.slice(0, 16)}...)`);

  console.log("==> [3/4] Testing multi-format dictionary parsers (.scel v44/v45, .dict.yaml, .userdb.txt, GB18030 .txt)...");
  const romanizer = Repacker.createBasePackRomanizer(base80, info80);

  const scel44 = buildSyntheticScel({
    variantByte: 0x44,
    title: "临床医学专科词库",
    category: "医学医药",
    desc: "心血管与抗感染常用术语",
    pyList: ["a", "qi", "mei", "su", "guan", "zhuang", "dong", "mai", "lue", "nue", "ji"],
    wordGroups: [
      { pyIndices: [0, 1, 2, 3], words: ["阿奇霉素"] },
      { pyIndices: [4, 5, 6, 7], words: ["冠状动脉"] },
      { pyIndices: [8, 9, 10], words: ["略虐记"] }, // Tests `lue -> lve`, `nue -> nve`
    ],
  });
  const parsedScel44 = Repacker.parseScelBuffer(scel44, "medical_v44.scel", info80.sylToId);
  assert.equal(parsedScel44.metaTitle, "临床医学专科词库");
  assert.equal(parsedScel44.metaCategory, "医学医药");
  assert.equal(parsedScel44.cnCount, 3);
  assert.deepEqual(parsedScel44.entries[2].syllables, ["lve", "nve", "ji"]);

  const scel45 = buildSyntheticScel({
    variantByte: 0x45,
    title: "法律文书词库",
    category: "政法",
    desc: "诉讼常用术语",
    pyList: ["min", "shi", "su", "song", "fa", "yuan"],
    wordGroups: [{ pyIndices: [0, 1, 2, 3, 4], words: ["民事诉讼法"] }],
  });
  const parsedScel45 = Repacker.parseScelBuffer(scel45, "law_v45.scel", info80.sylToId);
  assert.equal(parsedScel45.cnCount, 1);

  // Synthetic Baidu `.bdict` with Cartesian polyphone noise (`森女`: `sen nv` [16,15 + 11,32] vs noisy `sen ru` [16,15 + 15,31])
  const bdictSample = buildSyntheticBdict({
    title: "测试百度词库",
    category: "综合",
    desc: "测试词库",
    records: [
      { word: "森女", pairs: [[16, 15], [11, 32]] },
      { word: "森女", pairs: [[16, 15], [15, 31]] }, // Archaic `女 -> ru` noise
    ],
  });
  const parsedBdict = Repacker.parseBdictBuffer(bdictSample, "sample.bdict", info80.sylToId, () => romanizer);
  assert.equal(parsedBdict.metaTitle, "测试百度词库");
  assert.equal(parsedBdict.cnCount, 1);
  assert.equal(parsedBdict.prunedPolyphoneCount, 1);
  assert.deepEqual(parsedBdict.entries[0].syllables, ["sen", "nv"]);

  const yamlSample = [
    "# Rime dictionary with auxiliary codes & tone marks",
    "---",
    "name: custom_pro",
    "version: '1.0'",
    "columns:",
    "  - code",
    "  - text",
    "  - weight",
    "...",
    "ào;ao sī;si tā;ta wéi;wg jiāo;jn náng;nh\t奥司他韦胶囊\t860",
    "shi;sh de;de\t世德\t999999999", // Extreme weight must be safely capped below everyday `是的`
    "openrouter\tOpenRouter\t800",
    "deepseek\tDeepSeek\t600",
  ].join("\n");
  const parsedYaml = Repacker.parseTextDictionary(yamlSample, "custom_pro.dict.yaml", info80.sylToId, () => romanizer);
  assert.equal(parsedYaml.cnCount, 2);
  assert.equal(parsedYaml.enCount, 2);
  assert.deepEqual(parsedYaml.entries[0].syllables, ["ao", "si", "ta", "wei", "jiao", "nang"]);

  const userDbSample = [
    "#@/db_type\tuserdb",
    "na wei lai te \t那维莱特\tc=5 d=0.95 t=1800",
    "fei qi mu bei \t废弃墓碑词\tc=-1 d=0.05 t=1801",
    "shan chu ling \t删除零词\tc=0 d=0.05 t=1802",
  ].join("\n");
  const parsedUserDb = Repacker.parseTextDictionary(userDbSample, "luna_pinyin.userdb.txt", info80.sylToId, () => romanizer);
  assert.equal(parsedUserDb.cnCount, 1);
  assert.equal(parsedUserDb.entries[0].surface, "那维莱特");

  // Generate GB18030-encoded bytes via Python to verify real GB18030 decoding + compound polyphone auto-romanizer
  const gb18030Hex = execFileSync(
    "python3",
    [
      "-c",
      "import sys; s = \"'fu'qiang'jing'shu 腹腔镜术\\n'fu'qiang'jing 错位四字词\\n支行行长\\n单细胞测序\\n阿司匹林肠溶片\\n\"; sys.stdout.write(s.encode('gb18030').hex())",
    ],
    { encoding: "utf-8" }
  ).trim();
  const gbBytes = new Uint8Array(Buffer.from(gb18030Hex, "hex"));
  const parsedGb = Repacker.parseTextDictionary(gbBytes, "hospital_gbk.txt", info80.sylToId, () => romanizer);
  assert.equal(parsedGb.encoding, "GB18030");
  assert.equal(parsedGb.cnCount, 4);
  assert.equal(parsedGb.skippedCount, 1, "Misaligned 3-syllable 4-char row must be skipped");
  assert.equal(parsedGb.autoRomanizedCount, 3);
  const bySurf = Object.fromEntries(parsedGb.entries.map((e) => [e.surface, e.syllables]));
  assert.deepEqual(bySurf["腹腔镜术"], ["fu", "qiang", "jing", "shu"]);
  assert.deepEqual(bySurf["支行行长"], ["zhi", "hang", "hang", "zhang"], "Compound polyphone 支行行长 failed");
  assert.deepEqual(bySurf["单细胞测序"], ["dan", "xi", "bao", "ce", "xu"], "Compound polyphone 单细胞测序 failed");
  assert.deepEqual(bySurf["阿司匹林肠溶片"], ["a", "si", "pi", "lin", "chang", "rong", "pian"]);

  console.log("==> [4/4] Compiling merged .lokeypack & verifying via verify_lokeypack.py...");
  const tMerge = Date.now();
  const merged = await Repacker.repackLokeypack(
    base80,
    [parsedScel44, parsedScel45, parsedBdict, parsedYaml, parsedUserDb, parsedGb],
    { preset: "balanced" }
  );
  const mergeMs = Date.now() - tMerge;
  console.log(
    `    Merged 5 sources in ${mergeMs} ms: totalWords=${merged.stats.finalWords.toLocaleString()} ` +
      `(+${merged.stats.addedNewWords} new, ${merged.stats.updatedExistingWords} boosted, +${merged.stats.addedEnWords} EN)`
  );

  // Verify Trie, Jianpin, English, and everyday top-1 safety (`是的` must still beat `是的同音专词`!)
  const hitOseltamivir = lookupWordInPack(merged.bytes, ["ao", "si", "ta", "wei", "jiao", "nang"], "奥司他韦胶囊");
  assert.ok(hitOseltamivir && hitOseltamivir.rank === 0, "奥司他韦胶囊 must rank #1 at its syllable node");

  const hitLveNve = lookupWordInPack(merged.bytes, ["lve", "nve", "ji"], "略虐记");
  assert.ok(hitLveNve, "SCEL lue/nue -> lve/nve word must be retrievable");

  const hitNeuvillette = lookupWordInPack(merged.bytes, ["na", "wei", "lai", "te"], "那维莱特");
  assert.ok(hitNeuvillette, "UserDB active phrase 那维莱特 must be retrievable");
  assert.equal(lookupWordInPack(merged.bytes, ["fei", "qi", "mu", "bei"], "废弃墓碑词"), null, "Tombstone must be skipped");

  const hitBankHead = lookupWordInPack(merged.bytes, ["zhi", "hang", "hang", "zhang"], "支行行长");
  assert.ok(hitBankHead, "Auto-romanized compound 支行行长 must be retrievable");

  const hitShiDe = lookupWordInPack(merged.bytes, ["shi", "de"], "是的");
  const hitHomophone = lookupWordInPack(merged.bytes, ["shi", "de"], "世德");
  assert.ok(hitShiDe && hitHomophone, "Both 是的 and 世德 should exist");
  assert.ok(
    hitShiDe.rank < hitHomophone.rank && hitShiDe.score > hitHomophone.score,
    `Everyday '是的' (score=${hitShiDe.score}) must stay ranked above capped custom homophone (score=${hitHomophone.score})`
  );

  assert.ok(lookupJianpinInPack(merged.bytes, "astwjn", "奥司他韦胶囊"), "Jianpin astwjn -> 奥司他韦胶囊 missing");
  assert.ok(lookupJianpinInPack(merged.bytes, "nwlt", "那维莱特"), "Jianpin nwlt -> 那维莱特 missing");
  const hitOpenRouter = lookupEnglishInPack(merged.bytes, "openrouter");
  assert.ok(hitOpenRouter && hitOpenRouter.display === "OpenRouter", "English mixed token OpenRouter missing");

  // Write temp `.lokeypack` + `.sha256` and invoke `scripts/verify_lokeypack.py`
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lokey-web-repack-"));
  const outPackPath = path.join(tmpDir, "rime-frost-custom.lokeypack");
  const outShaPath = outPackPath + ".sha256";
  try {
    fs.writeFileSync(outPackPath, merged.bytes);
    fs.writeFileSync(outShaPath, `${merged.sha256}  rime-frost-custom.lokeypack\n`, "utf-8");

    const verifyArgs = [path.join(repoRoot, "scripts", "verify_lokeypack.py")];
    if (info80.hasGram) verifyArgs.push("--require-gram");
    verifyArgs.push(outPackPath, "--sha256-file", outShaPath);

    const verifyOut = execFileSync("python3", verifyArgs, { encoding: "utf-8" }).trim();
    console.log(`    ${verifyOut}`);

    // Also verify merging onto the 41MB non-grammar pack passes `verify_lokeypack.py`
    const merged41 = await Repacker.repackLokeypack(base41, [parsedScel44, parsedYaml], { preset: "gentle" });
    const out41Path = path.join(tmpDir, "rime-frost-41m-custom.lokeypack");
    const out41ShaPath = out41Path + ".sha256";
    fs.writeFileSync(out41Path, merged41.bytes);
    fs.writeFileSync(out41ShaPath, `${merged41.sha256}  rime-frost-41m-custom.lokeypack\n`, "utf-8");
    const verifyOut41 = execFileSync(
      "python3",
      [path.join(repoRoot, "scripts", "verify_lokeypack.py"), out41Path, "--sha256-file", out41ShaPath],
      { encoding: "utf-8" }
    ).trim();
    console.log(`    ${verifyOut41}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log("ALL WEB REPACKER TESTS PASSED!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

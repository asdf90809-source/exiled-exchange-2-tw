// 繁中覆蓋層套用腳本：node tw/apply.mjs <上游原始碼資料夾>
// 環境變數（僅打包發布時需要）：
//   TW_REPO  = "owner/repo"  自動更新改指向此 repo
//   TW_BUILD = 1~99          個人版建置序號，版本號變為 x.y.(z*100+序號)
//   TW_SUMMARY_FILE = 路徑    另存品質摘要（寫進發布說明用）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TW = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] ?? path.join(TW, ".."));
const src = (...a) => path.join(ROOT, ...a);
const own = (...a) => path.join(TW, ...a);
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + "\n", "utf8");
const entries = (f) => (fs.existsSync(f) ? Object.entries(readJson(f)).filter(([k]) => !k.startsWith("_")) : []);
const report = [];
let failed = false;
const fail = (msg) => { failed = true; report.push(`❌ ${msg}`); };

const flatten = (obj, prefix = "", out = {}) => {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === "object") flatten(v, `${prefix}${k}.`, out);
    else out[prefix + k] = v;
  }
  return out;
};
// 依英文原檔結構寫入扁平 key（上游有些 key 本身含點，如 "map.mods.heist"；新 key 則建立巢狀）
function setDeep(obj, flatKey, value, enRoot) {
  const parts = flatKey.split(".");
  let node = obj, enNode = enRoot, i = 0;
  for (; i < parts.length - 1; i++) {
    const head = parts[i];
    if (enNode && parts.slice(i).join(".") in enNode) break;
    enNode = typeof enNode?.[head] === "object" ? enNode[head] : undefined;
    if (typeof node[head] !== "object" || node[head] === null) node[head] = {};
    node = node[head];
  }
  node[parts.slice(i).join(".")] = value;
}

// ---------- 0. 新增檔案：tw/files 依上游路徑放入，不覆蓋上游 ----------
const copied = [];
(function copyTree(dir, rel = "") {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = path.join(rel, ent.name), from = path.join(dir, ent.name);
    if (ent.isDirectory()) { copyTree(from, r); continue; }
    if (fs.existsSync(src(r))) { fail(`上游已有同名檔，拒絕覆蓋：${r}`); continue; }
    fs.mkdirSync(path.dirname(src(r)), { recursive: true });
    fs.copyFileSync(from, src(r));
    copied.push(ent.name);
  }
})(own("files"));

// ---------- 1. 介面翻譯 ----------
try {
  const i18n = (lang) => src(`renderer/public/data/${lang}/app_i18n.json`);
  const en = readJson(i18n("en"));
  for (const [k, v] of entries(own("i18n/en.json"))) setDeep(en, k, v, en);
  writeJson(i18n("en"), en);

  const tw = readJson(i18n("cmn-Hant"));
  const overlay = entries(own("i18n/cmn-Hant.json"));
  for (const [k, v] of overlay) setDeep(tw, k, v, en);

  const terms = entries(own("i18n/terms.json")).sort((a, b) => b[0].length - a[0].length);
  let termHits = 0;
  (function fixTerms(node) {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "object" && v) { fixTerms(v); continue; }
      if (typeof v !== "string") continue;
      node[k] = terms.reduce((s, [from, to]) => {
        termHits += s.split(from).length - 1;
        return s.replaceAll(from, to);
      }, v);
    }
  })(tw);
  writeJson(i18n("cmn-Hant"), tw);

  // 程式裡直接寫死在 t("…") 的英文字（不在英文原檔中，舊的覆蓋率檢查抓不到）
  const literal = new Set();
  (function scan(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, ent.name);
      if (ent.isDirectory()) scan(f);
      else if (/\.(vue|ts)$/.test(ent.name))
        for (const m of fs.readFileSync(f, "utf8").matchAll(/\bt\(\s*"([A-Za-z][^".:]*)"/g)) literal.add(m[1]);
    }
  })(src("renderer/src"));
  const enFlat = flatten(en), twFlat = flatten(tw);
  for (const k of literal) if (!(k in enFlat)) enFlat[k] = k;
  const keys = Object.keys(enFlat);
  const missing = keys.filter((k) => !(k in twFlat));
  const untranslated = keys.filter((k) => twFlat[k] === enFlat[k] && /[A-Za-z]{3,}/.test(enFlat[k]));
  report.push(
    "## 繁中介面品質摘要表", "| 項目 | 數值 |", "|---|---|",
    `| 英文原檔條目 | ${keys.length} |`,
    `| 覆蓋層覆寫 | ${overlay.length} |`,
    `| 大陸用語修正（處） | ${termHits} |`,
    `| 仍缺翻譯 | ${missing.length} |`,
    `| 與英文相同（可能未翻） | ${untranslated.length} |`,
    `| 覆蓋率 | ${(((keys.length - missing.length) / keys.length) * 100).toFixed(1)}% |`,
    ...missing.map((k) => `- 待補譯 \`${k}\`：${JSON.stringify(enFlat[k])}`),
    ...untranslated.map((k) => `- 與英文相同 \`${k}\``),
  );
} catch (e) {
  fail(`介面翻譯套用失敗：${e.message}`);
}

// ---------- 2. 小補丁：每項的所有修改全部套用或全部略過 ----------
report.push("", "## 小補丁與新功能掛載", "| 項目 | 結果 |", "|---|---|");
for (const t of readJson(own("tweaks.json"))) {
  const pending = new Map();
  let problem = null;
  for (const ed of t.edits) {
    const file = src(ed.file);
    if (!fs.existsSync(file)) { problem = `找不到檔案 ${ed.file}`; break; }
    const text = pending.get(file) ?? fs.readFileSync(file, "utf8");
    const eol = text.includes("\r\n") ? "\r\n" : "\n"; // Windows 打包機會轉成 CRLF
    const find = ed.find.replace(/\r?\n/g, eol);
    const count = text.split(find).length - 1;
    if (count !== 1) { problem = `${path.basename(ed.file)} 中原字串出現 ${count} 次（應為 1）`; break; }
    pending.set(file, text.replace(find, () => ed.replace.replace(/\r?\n/g, eol)));
  }
  if (problem) {
    report.push(`| ${t.why} | ⚠ 略過：${problem}（上游已改動，需更新 tweaks.json） |`);
    if (t.required) failed = true;
  } else {
    pending.forEach((text, file) => fs.writeFileSync(file, text, "utf8"));
    report.push(`| ${t.why} | ✅ 已套用 |`);
  }
}
if (copied.length) report.push("", `新增檔案 ${copied.length} 個：${copied.join("、")}`);

// ---------- 3. 發布設定 ----------
const { TW_REPO, TW_BUILD } = process.env;
if (TW_REPO) {
  const [owner, repo] = TW_REPO.split("/");
  const yml = src("main/electron-builder.yml");
  const before = fs.readFileSync(yml, "utf8");
  const after = before.replace(
    /^publish:\r?\n(?:[ \t]+-.*\r?\n)+/m,
    `publish:\n  provider: github\n  owner: ${owner}\n  repo: ${repo}\n  releaseType: release\n`,
  );
  if (after === before) fail("無法改寫自動更新來源（electron-builder.yml 格式已變）");
  else { fs.writeFileSync(yml, after, "utf8"); report.push("", `自動更新來源 → ${TW_REPO}`); }
}
if (TW_BUILD) {
  const n = Number(TW_BUILD);
  if (!(n >= 1 && n <= 99)) fail("TW_BUILD 需介於 1~99");
  else {
    const pkg = readJson(src("main/package.json"));
    const [a, b, c] = pkg.version.split(/[.-]/).map(Number);
    pkg.version = `${a}.${b}.${c * 100 + n}`;
    writeJson(src("main/package.json"), pkg);
    report.push(`版本號 → ${pkg.version}`);
    // 設定頁標題顯示版本號，方便確認是否已更新
    const twFile = src("renderer/public/data/cmn-Hant/app_i18n.json");
    const tw = readJson(twFile);
    if (tw.settings?.title) {
      tw.settings.title += `（繁中版 v${pkg.version}）`;
      writeJson(twFile, tw);
    }
  }
}

const skipped = report.filter((l) => l.includes("⚠ 略過")).length;
if (skipped) report.unshift(`> ⚠ 有 ${skipped} 項補丁因上游改動而略過，相關功能本版暫時失效`, "");
const text = report.join("\n");
console.log(text);
for (const f of [process.env.GITHUB_STEP_SUMMARY, process.env.TW_SUMMARY_FILE]) if (f) fs.appendFileSync(f, text + "\n");
process.exit(failed ? 1 : 0);

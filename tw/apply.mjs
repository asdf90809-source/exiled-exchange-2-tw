// 繁中覆蓋層套用腳本：node tw/apply.mjs <上游原始碼資料夾>
// 環境變數（僅打包發布時需要）：
//   TW_REPO   = "owner/repo"  自動更新改指向此 repo
//   TW_BUILD  = 數字（1~99）  個人版建置序號，版本號變為 x.y.(z*100+序號)
import fs from "node:fs";
import path from "node:path";

import { fileURLToPath } from "node:url";
const TW = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] ?? path.join(TW, ".."));
const p = (...a) => path.join(ROOT, ...a);
const twPath = (...a) => path.join(TW, ...a);
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + "\n", "utf8");
const report = [];
let failed = false;

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, prefix + k + ".", out);
    else out[prefix + k] = v;
  }
  return out;
}
function setDeep(obj, flatKey, value, enRoot) {
  // 依英文原檔的巢狀結構決定 key 怎麼切（上游有些 key 本身含點，如 "map.mods.heist"）
  const parts = flatKey.split(".");
  let node = obj, enNode = enRoot, i = 0;
  while (i < parts.length - 1) {
    const head = parts[i];
    const rest = parts.slice(i).join(".");
    if (enNode && typeof enNode[head] === "object") {
      enNode = enNode[head];
    } else if (enNode && rest in enNode) {
      break; // 上游本身就是含點的扁平 key
    } else {
      enNode = undefined; // 新增的 key：建立巢狀結構
    }
    if (typeof node[head] !== "object" || node[head] === null) node[head] = {};
    node = node[head];
    i++;
  }
  node[parts.slice(i).join(".")] = value;
}

// ---------- 0. 新增檔案（tw/files 依上游路徑放入） ----------
const copied = [];
function copyTree(from, rel = "") {
  if (!fs.existsSync(from)) return;
  for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
    const r = path.join(rel, ent.name);
    if (ent.isDirectory()) copyTree(path.join(from, ent.name), r);
    else {
      const dest = p(r);
      if (fs.existsSync(dest)) { failed = true; report.push(`❌ 上游已有同名檔，拒絕覆蓋：${r}`); continue; }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(from, ent.name), dest);
      copied.push(r);
    }
  }
}
copyTree(twPath("files"));

// ---------- 1. 介面翻譯 ----------
try {
  const enOverlayFile = twPath("i18n/en.json");
  if (fs.existsSync(enOverlayFile)) {
    const enFile = p("renderer/public/data/en/app_i18n.json");
    const en = readJson(enFile);
    for (const [k, v] of Object.entries(readJson(enOverlayFile))) {
      if (!k.startsWith("_")) setDeep(en, k, v, en);
    }
    writeJson(enFile, en);
  }
} catch (e) {
  failed = true;
  report.push(`❌ 英文備援文字套用失敗：${e.message}`);
}
try {
  const enFile = p("renderer/public/data/en/app_i18n.json");
  const twFile = p("renderer/public/data/cmn-Hant/app_i18n.json");
  const en = readJson(enFile);
  const tw = readJson(twFile);
  const overlay = readJson(twPath("i18n/cmn-Hant.json"));
  const terms = Object.entries(readJson(twPath("i18n/terms.json")))
    .filter(([k]) => !k.startsWith("_"))
    .sort((a, b) => b[0].length - a[0].length);

  let overridden = 0;
  for (const [k, v] of Object.entries(overlay)) {
    if (k.startsWith("_")) continue;
    setDeep(tw, k, v, en);
    overridden++;
  }

  let termHits = 0;
  const fixTerms = (node) => {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string") {
        let s = v;
        for (const [from, to] of terms) {
          if (s.includes(from)) { termHits += s.split(from).length - 1; s = s.split(from).join(to); }
        }
        node[k] = s;
      } else if (v && typeof v === "object") fixTerms(v);
    }
  };
  fixTerms(tw);
  writeJson(twFile, tw);

  const enFlat = flatten(en), twFlat = flatten(tw);
  const missing = Object.keys(enFlat).filter((k) => !(k in twFlat));
  const stillEnglish = Object.keys(enFlat).filter(
    (k) => k in twFlat && twFlat[k] === enFlat[k] && /[A-Za-z]{3,}/.test(enFlat[k]),
  );
  const coverage = (((Object.keys(enFlat).length - missing.length) / Object.keys(enFlat).length) * 100).toFixed(1);
  report.push(
    "## 繁中介面品質摘要表",
    "| 項目 | 數值 |", "|---|---|",
    `| 英文原檔條目 | ${Object.keys(enFlat).length} |`,
    `| 覆蓋層覆寫 | ${overridden} |`,
    `| 大陸用語修正（處） | ${termHits} |`,
    `| 仍缺翻譯 | ${missing.length} |`,
    `| 與英文相同（可能未翻） | ${stillEnglish.length} |`,
    `| 覆蓋率 | ${coverage}% |`,
  );
  if (missing.length) report.push("", "**上游新增、待補譯：**", ...missing.map((k) => `- \`${k}\`：${JSON.stringify(enFlat[k])}`));
  if (stillEnglish.length) report.push("", "**與英文相同：**", ...stillEnglish.map((k) => `- \`${k}\``));
} catch (e) {
  failed = true;
  report.push(`❌ 介面翻譯套用失敗：${e.message}`);
}

// ---------- 2. 小補丁（每項的所有修改要嘛全部套用、要嘛全部略過） ----------
report.push("", "## 小補丁與新功能掛載", "| 項目 | 結果 |", "|---|---|");
for (const t of readJson(twPath("tweaks.json"))) {
  const plans = [];
  let problem = null;
  for (const ed of t.edits) {
    const file = p(ed.file);
    if (!fs.existsSync(file)) { problem = `找不到檔案 ${ed.file}`; break; }
    const src = plans.find((x) => x.file === file)?.out ?? fs.readFileSync(file, "utf8");
    const eol = src.includes("\r\n") ? "\r\n" : "\n";
    const find = ed.find.replace(/\r?\n/g, eol);
    const repl = ed.replace.replace(/\r?\n/g, eol);
    const count = src.split(find).length - 1;
    if (count !== 1) { problem = `${path.basename(ed.file)} 中原字串出現 ${count} 次（應為 1）`; break; }
    const out = src.replace(find, () => repl);
    const existing = plans.find((x) => x.file === file);
    if (existing) existing.out = out; else plans.push({ file, out });
  }
  if (problem) {
    report.push(`| ${t.why} | ⚠ 略過：${problem}（上游已改動，需更新 tweaks.json） |`);
    if (t.required) failed = true;
  } else {
    for (const x of plans) fs.writeFileSync(x.file, x.out, "utf8");
    report.push(`| ${t.why} | ✅ 已套用 |`);
  }
}
if (copied.length) report.push("", `新增檔案 ${copied.length} 個：${copied.map((f) => path.basename(f)).join("、")}`);

// ---------- 3. 發布設定 ----------
const { TW_REPO, TW_BUILD } = process.env;
if (TW_REPO) {
  const [owner, repo] = TW_REPO.split("/");
  const yml = p("main/electron-builder.yml");
  const src = fs.readFileSync(yml, "utf8");
  const next = src.replace(/^publish:\r?\n(?:[ \t]+-.*\r?\n)+/m, `publish:\n  provider: github\n  owner: ${owner}\n  repo: ${repo}\n  releaseType: release\n`);
  if (next === src) { failed = true; report.push("❌ 無法改寫自動更新來源（electron-builder.yml 格式已變）"); }
  else { fs.writeFileSync(yml, next, "utf8"); report.push("", `自動更新來源 → ${TW_REPO}`); }
}
if (TW_BUILD) {
  const n = Number(TW_BUILD);
  if (!(n >= 1 && n <= 99)) { failed = true; report.push("❌ TW_BUILD 需介於 1~99"); }
  else {
    for (const f of ["main/package.json"]) {
      const pkg = readJson(p(f));
      const [a, b, c] = pkg.version.split(/[.-]/).map(Number);
      pkg.version = `${a}.${b}.${c * 100 + n}`;
      writeJson(p(f), pkg);
      report.push(`版本號 → ${pkg.version}`);
    }
  }
}

const text = report.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n");
process.exit(failed ? 1 : 0);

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
  // 依英文原檔的巢狀結構決定 key 怎麼切（有些 key 本身含空白或點）
  const parts = flatKey.split(".");
  let node = obj, enNode = enRoot, i = 0;
  while (i < parts.length - 1) {
    const head = parts[i];
    if (enNode && typeof enNode[head] === "object") {
      node[head] ??= {};
      node = node[head]; enNode = enNode[head]; i++;
    } else break;
  }
  node[parts.slice(i).join(".")] = value;
}

// ---------- 1. 介面翻譯 ----------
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

// ---------- 2. 小補丁 ----------
report.push("", "## 小補丁", "| 項目 | 檔案 | 結果 |", "|---|---|---|");
for (const t of readJson(twPath("tweaks.json"))) {
  for (const f of t.files) {
    const file = p(f);
    let result;
    if (!fs.existsSync(file)) result = "⚠ 檔案不存在（上游已改動）";
    else {
      const src = fs.readFileSync(file, "utf8");
      if (src.includes(t.find)) { fs.writeFileSync(file, src.split(t.find).join(t.replace), "utf8"); result = "✅ 已套用"; }
      else if (src.includes(t.replace)) result = "✅ 已是目標值";
      else result = "⚠ 找不到原字串（上游已改動，需檢查）";
    }
    report.push(`| ${t.why} | ${path.basename(f)} | ${result} |`);
  }
}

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

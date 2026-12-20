// 流亡鑑價個人版覆蓋層套用腳本：node ea/apply.mjs <流亡鑑價原始碼資料夾>
// 環境變數（僅打包發布時需要）：
//   EA_REPO  = "owner/repo"  自動更新改指向此 repo
//   EA_BUILD = 1~99          個人版建置序號，版本號變為 x.y.(z*100+序號)
//   EA_SUMMARY_FILE = 路徑    另存品質摘要（寫進發布說明用）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EA = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] ?? ".");
const src = (...a) => path.join(ROOT, ...a);
const own = (...a) => path.join(EA, ...a);
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + "\n", "utf8");
const report = ["## 個人版補丁品質摘要表", "| 項目 | 結果 |", "|---|---|"];
let failed = false;
const fail = (msg) => { failed = true; report.push(`| ❌ ${msg} | 失敗 |`); };

if (!fs.existsSync(src("renderer/src/web/App.vue"))) {
  console.error(`找不到流亡鑑價原始碼：${ROOT}`);
  process.exit(1);
}

// ---------- 1. 新增檔案：ea/files 依原始碼路徑放入，絕不覆蓋原檔 ----------
const copied = [];
(function copyTree(dir, rel = "") {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = path.join(rel, ent.name), from = path.join(dir, ent.name);
    if (ent.isDirectory()) { copyTree(from, r); continue; }
    if (fs.existsSync(src(r))) { fail(`原專案已有同名檔，拒絕覆蓋：${r}`); continue; }
    fs.mkdirSync(path.dirname(src(r)), { recursive: true });
    fs.copyFileSync(from, src(r));
    copied.push(r.replaceAll("\\", "/"));
  }
})(own("files"));

// ---------- 2. 介面字串：深層合併進 renderer/src/i18n/<語系>.json（已有的鍵不覆蓋） ----------
function merge(target, add, at = "") {
  let clash = [];
  for (const [k, v] of Object.entries(add)) {
    if (v && typeof v === "object") {
      if (target[k] !== undefined && typeof target[k] !== "object") { clash.push(at + k); continue; }
      target[k] ??= {};
      clash = clash.concat(merge(target[k], v, `${at}${k}.`));
    } else if (k in target) clash.push(at + k);
    else target[k] = v;
  }
  return clash;
}
for (const [lang, add] of Object.entries(readJson(own("i18n.json"))).filter(([k]) => !k.startsWith("_"))) {
  const f = src(`renderer/src/i18n/${lang}.json`);
  try {
    const obj = readJson(f);
    const clash = merge(obj, add);
    writeJson(f, obj);
    if (clash.length) fail(`${lang} 介面字串鍵已存在：${clash.join("、")}`);
  } catch (e) { fail(`${lang} 介面字串合併失敗：${e.message}`); }
}

// ---------- 3. 補丁：每項的所有修改全部套用或全部略過 ----------
for (const t of readJson(own("tweaks.json"))) {
  const pending = new Map();
  let problem = null;
  for (const ed of t.edits) {
    const file = src(ed.file);
    if (!fs.existsSync(file)) { problem = `找不到檔案 ${ed.file}`; break; }
    const text = pending.get(file) ?? fs.readFileSync(file, "utf8");
    const eol = text.includes("\r\n") ? "\r\n" : "\n"; // Windows 打包機會轉成 CRLF
    const find = ed.find.replace(/\r?\n/g, eol);
    const want = ed.count ?? 1;
    const count = text.split(find).length - 1;
    if (count !== want) { problem = `${path.basename(ed.file)} 原字串出現 ${count} 次（應為 ${want}）`; break; }
    pending.set(file, text.replaceAll(find, () => ed.replace.replace(/\r?\n/g, eol)));
  }
  if (problem) {
    report.push(`| ${t.why} | ⚠ 略過：${problem}（原專案已改動，需更新 ea/tweaks.json） |`);
    if (t.required) failed = true;
  } else {
    pending.forEach((text, file) => fs.writeFileSync(file, text, "utf8"));
    report.push(`| ${t.why} | ✅ 已套用 |`);
  }
}
if (copied.length) report.push("", `新增檔案 ${copied.length} 個：${copied.join("、")}`);

// ---------- 4. 發布設定：自動更新來源與版本號 ----------
const { EA_REPO, EA_BUILD } = process.env;
if (EA_REPO) {
  const [owner, repo] = EA_REPO.split("/");
  const yml = src("main/electron-builder.yml");
  const before = fs.readFileSync(yml, "utf8");
  const after = before.replace(
    /^publish:\r?\n(?:[ \t]+.*\r?\n)+/m,
    `publish:\n  - provider: github\n    owner: ${owner}\n    repo: ${repo}\n    releaseType: release\n`,
  );
  if (after === before || !after.includes(`repo: ${repo}`)) fail("無法改寫自動更新來源（electron-builder.yml 格式已變）");
  else { fs.writeFileSync(yml, after, "utf8"); report.push("", `自動更新來源 → ${EA_REPO}`); }
}
if (EA_BUILD) {
  const n = Number(EA_BUILD);
  if (!(Number.isInteger(n) && n >= 1 && n <= 99)) fail("EA_BUILD 需介於 1~99");
  else {
    const pkg = readJson(src("main/package.json"));
    const [a, b, c] = pkg.version.split(/[.-]/).map(Number);
    pkg.version = `${a}.${b}.${c * 100 + n}`;
    writeJson(src("main/package.json"), pkg);
    report.push(`版本號 → ${pkg.version}`);
  }
}

const skipped = report.filter((l) => l.includes("⚠ 略過")).length;
if (skipped) report.unshift(`> ⚠ 有 ${skipped} 項補丁因原專案改動而略過，相關功能本版暫時失效`, "");
const text = report.join("\n");
console.log(text);
for (const f of [process.env.GITHUB_STEP_SUMMARY, process.env.EA_SUMMARY_FILE]) if (f) fs.appendFileSync(f, text + "\n");
process.exit(failed ? 1 : 0);

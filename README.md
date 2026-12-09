# Exiled-Exchange-2 個人繁中版

以 [Kvan7/Exiled-Exchange-2](https://github.com/Kvan7/Exiled-Exchange-2)（MIT）為基礎的個人自用版本。
本 repo **不複製上游程式碼**，只放「繁中覆蓋層」，打包時才把它蓋到上游最新版上，所以上游怎麼改都不會衝突。

## 內容

| 檔案 | 用途 |
|---|---|
| `tw/i18n/cmn-Hant.json` | 介面翻譯補丁（補缺漏、修譯文），遊戲名詞以官方台服／POE2 編年史為準 |
| `tw/i18n/terms.json` | 大陸用語 → 台灣用語對照，自動套用到所有介面文字（含上游日後新增的） |
| `tw/tweaks.json` | 小補丁（目前：查價結果顯示延遲 0.9 秒 → 0.25 秒） |
| `tw/apply.mjs` | 套用腳本，並輸出「品質摘要表」 |
| `.github/workflows/release.yml` | 每 6 小時檢查上游新版 → 雲端打包 Windows 版 → 發布到本 repo |

## 使用方式

1. 到本 repo 的 **Releases** 下載 `Exiled-Exchange-2-Setup-x.y.z.exe` 安裝。
2. 之後程式會自動從本 repo 抓新版，重開即更新。
3. 想立刻重新打包：Actions → 繁中版自動發布 → Run workflow。

## 版本號規則

上游 `0.16.3` → 個人版 `0.16.301`、`0.16.302`…（最後兩碼是個人建置序號），確保永遠比上游原版新、自動更新能正確判斷。

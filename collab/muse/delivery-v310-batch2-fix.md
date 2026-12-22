# v3.1.0 第二批複審必修＋順手改 交付摘要（Muse，2026-12-22）

對應複審：`collab/claude/review-v310-batch2.md`（a3e5a61）。只準備、不部署、未併 main。
分支 `verify/v3.1.0`：`3db3e49` → **`3794087227f8bcdc2ad17f1e5d71719abed74e2b`**（本機對應 commit `c405990`，推送後 fetch 核對兩邊樹內容完全一致）。共 41 檔變更。

## ① 必修：下拉清單淺色半透明透字

- `shared/custom-select.js`（正式版）與 `測試版/shared/custom-select.js` 的 `.cs-listbox` 背景改為複審指定寫法：`background:linear-gradient(var(--surface),var(--surface)),var(--bg)`；兩份改後仍逐字相同（cmp 核對）。
- 新增測試（`測試版/tests/formal-pet.spec.js` 末尾 2 項）：淺色主題（手動選 light）與跟隨系統深色（colorScheme dark、無 data-theme）各開寵物頁自訂下拉，斷言清單 computed backgroundColor 的 alpha ＝ 1。
- 有效性驗證：暫時把正式版 custom-select 改回舊寫法重跑，2 項新測試皆失敗；改回修法後通過。證明測得到問題。

## ② 順手改：寵物頁清空提示文字

- 正式版與測試版寵物頁的清空完成提示改為「已清空目前狀態與背包，目標與方案未變更。」（原本「已清空設定，所有欄位回到空白。」與實際不符：目標會保留）。
- 對應斷言同步更新：`formal-pet.test.js`、`formal-pet.spec.js`、`pet-v39.test.js`、`pet-v39.spec.js`。刷怪頁的同句文字未動（其清空行為不同，不在本次範圍）。

## ③ 快取 ?v=

- 正式版（逐檔版號制）：本版改動過的共用檔 `sidebar.js`（8 頁引用）、`custom-select.js`（寵物頁 1 頁引用）由 `20261220j` 統一改 `20261222a`；未改動的共用檔（version.js、common.css 等）維持原版號。正式版樹內同一檔案單一版本。
- 測試版（全站單一版號制，cache-version.test.js 強制）：custom-select.js 內容有改，全站共用資源版號統一由 `20261222r` 升 `20261222s`（19 頁引用＋9 支測試的期望值同步），全樹已無 `20261222r` 殘留。

## 未動（依指示等使用者確認）

- 版本徽章 v3.1.0、更新日誌文字與入口：皆未動。正式版目前無更新日誌頁一事，待第 5 項向使用者說明後再議。

## 本機測試結果

- `npm test` 全鏈 exit 0：formal-pet 103/103、formal-auth 83/83、data-import 60/60、cache-version／health-check 等其餘各檔全過、0 失敗。
- ESLint exit 0、0 error。
- Playwright `formal-pet.spec.js`：Chromium 8/8、Firefox 8/8 通過（含新增 2 項不透明測試與更新後清空文案）；WebKit 8 項全數因本機缺系統相依（libgstreamer／libgtk-4 等）無法啟動瀏覽器而失敗，含本批未動的既有 6 項在內，屬既有本機環境限制（與先前 Emulator 本機環境錯誤同類），待 CI 覆蓋。
- 本批未跑 CI（verify 分支不觸發；dispatch rounds=3 在第 5 項最終 commit 階段，依複審下一步）。

## 待複審／下一步

- 請 Claude 複審本 commit；通過後第 5 項剩：版本號與徽章、日誌放法（皆待宇澤確認）→ 最終 commit → dispatch rounds=3 → 最終複審。

# 測試版自動化測試

不連 Firebase、不含帳號憑證或使用者資料，只讀測試版原始碼與本機模擬。

## 執行方式

在測試版目錄下：

    cd tests && npm test

或分別執行：

    node tests/health-check.test.js
    node tests/preset-sync.test.js
    node tests/ui-regression.test.js

需要 Node.js（無第三方依賴，不必 npm install）。

## 內容

- `health-check.test.js`：八頁靜態健檢（JS 語法、重複 id、快取版本、測試版資料隔離、
  共用元件）＋四計算機公式邊界模擬。公式預期答案為獨立推算，來源：
  星痕增量表（鬼金羊 4.9/一星 → [4.5,4.9,5.6,6.5] 等，依星痕試算表增量）、
  寵物本體/精魄平替規則（1 本體 = 10 紫）、萬妖果進度封頂 100、刷怪數值守衛。
- `preset-sync.test.js`：v09 方案合併正規化比較與雙裝置/三裝置交替同步 100 輪模擬，
  含順序相反、同時間戳不同內容、同時新增/修改/刪除、離線恢復、空裝置防清空。
  直接載入 `shared/preset-compare.js` 驗證正式共用模組。

- `ui-regression.test.js`：v10 方案提示分類（success/warning/error/info，實際載入
  `shared/preset-notice.js`）、過期提示清除、目前方案 current 類別切換的 DOM 模擬。
  本環境無 Playwright，未做真實瀏覽器渲染/computed style 量測。

## 未涵蓋

瀏覽器實機渲染、Firebase Emulator、雙帳號/跨裝置實機同步，需另行驗收。

## 瀏覽器回歸測試（Playwright，v11 新增）

`ui-playwright.spec.js` 為真實瀏覽器渲染測試（computed style、方案切換、
特殊名稱提示顏色、深淺色、手機寬度），以訪客身分操作、不碰雲端資料：

```bash
cd tests
npm install
npx playwright install chromium
BASE_URL=https://xyz3861.github.io/一念逍遙/測試版/ npm run test:ui
```

`npm test` 仍只跑 Node 模擬測試（health-check / preset-sync / ui-regression），
不含 Playwright，避免無瀏覽器環境失敗。

## v12 新增

- `storage-failure.test.js`：本機儲存失敗/部分寫入還原模擬 + 四頁靜態檢查，已納入 `npm test`。
- `preset-sync.test.js` 情境7~9：刪除紀錄缺失回寫、先後刪除+舊裝置不復活、明確復原保留。
- `ui-playwright.spec.js`：改名選擇器依頁面區分（刷怪 `input.rename-input`、其餘 `input.rename`），
  新增四頁 QuotaExceeded、刷怪 320~1920px 寬度、四頁×兩主題×10 特殊名稱案例；
  刪除紀錄多裝置同步需 Emulator，明確 skip。

## v13 新增

- `shared/preset-tx.js`：方案相關儲存鍵統一交易，任一寫入失敗還原全部原始鍵值。
- `storage-failure.test.js`：逐鍵（presets/presetsBackup/deletedPresets/activePresetId/baselineState）
  失敗 × 新增/覆蓋/改名/刪除/載入，完整原始值比對 + Ghost 復活情境 + 還原失敗旗標。
- `ui-playwright.spec.js`：取消改名選擇器修正（刷怪 aria-label「取消改名」）；
  四頁逐鍵故障瀏覽器案例（全鍵快照比對、重新整理無 Ghost）。

## v15 新增

- 首頁目錄自訂排序（`shared/menu-order.js`）：拖曳卡片、上下移動按鈕、
  完成/取消/恢復預設；側欄順序同步；本機依訪客/UID 隔離保存，
  登入者以 `users-test` 文件新欄位 `testMenuOrder` 同步（向下相容）。
- `menu-order.test.js`：排序正規化/移動/href 對應/帳號隔離模擬 + 八頁接入檢查，已納入 `npm test`。

## v16 新增

- 目錄排序帳號切換隔離：登入/登出/切換帳號取消原帳號排序模式並清除
  draft/dragId/同步狀態；快照與寫入核對 UID、authSessionVersion 與工作階段。
- 雲端快照以 `includeMetadataChanges` 等待伺服器確認，快取快照不採用也不回寫；
  編輯中遠端更新保留草稿，取消套用雲端、完成以草稿為準。
- 同步失敗顯示明確狀態並有限次數自動重試；本機儲存失敗保留排序草稿，
  不結束排序、不推送雲端。
- `menu-order.test.js` 新增快照決策/帳號分類/重試純函式測試；
  `ui-playwright.spec.js` 新增假 Firebase 瀏覽器案例：排序期間切換帳號與登出、
  空白快取與伺服器排序、本機儲存失敗、雲端寫入失敗重試、遠端衝突。
  假 Firebase 只攔截 CDN 腳本並使用 example.test 假帳號，不碰真實資料。

## v17 新增

- 首頁目錄排序雲端圖示串接：等待伺服器/寫入中顯示同步中，伺服器確認
  一致、採用雲端或寫入成功才顯示已同步並更新首頁最後成功同步時間；
  快取快照、儲存/同步失敗、離線、衝突不標已同步。
- 同步時間維持首頁（home）與四計算機分開、依 UID 與測試版命名空間隔離；
  回報核對 UID/session/generation，舊帳號延遲回傳不污染新帳號。
- 修正測試版同步圖示帳號事件名稱（test-auth-changed），切換帳號重置
  狀態與該帳號的同步時間。
- `menu-order.test.js` 新增 syncMarkForSnapshot 與八頁串接靜態檢查；
  `ui-playwright.spec.js` 新增假 Firebase 圖示案例：同步中→已同步與時間、
  快取不標已同步、排序寫入成功更新時間、寫入失敗不更新時間、
  帳號切換時間隔離與舊快照不污染、衝突狀態。

## Firebase Emulator 測試
一鍵：`npm install && npm run test:emulator`（需 Java 11+；本機 demo 專案 demo-yinian-test，不連正式 Firebase）。
全部（Node＋Playwright＋Emulator）：`npm run test:all`。CI 工作流程在 repo 根目錄 `.github/workflows/emulator-tests.yml`。v19：離線取消排序不標已同步、不更新同步時間；斷線清除伺服器確認，重連重新確認。設定在 `emulator/`（firebase.json、firestore.rules 測試副本、emulator.test.js、run.sh）。
若本機環境無法跑 Emulator，`emulator/github-actions.yml` 可放至 repo `.github/workflows/` 在 CI 執行。

## v20 跨瀏覽器整合測試

`emulator/cross-browser.spec.js`：真實測試版網站程式 + Firebase SDK(compat) +
Auth/Firestore Emulator + Playwright 雙 Browser Context。攔截 HTML 改寫為
demo-yinian-test 並注入 useEmulator，SDK 由 node_modules 本機提供，
不連正式 Firebase。涵蓋四計算機方案新增/改名/刪除雙裝置同步、不同帳號隔離、
同時修改合併、離線重連、快速帳號切換 A→B→A、延遲/失敗寫入、首頁目錄排序
與同步狀態；每項比對畫面、localStorage 與 Emulator 文件三處一致。

執行：`npm run test:cross`（run.sh 以 emulators:exec 啟動後跑 Playwright）。
`test:all` = Node + Playwright UI + Emulator + 跨瀏覽器整合。

## 下一階段（v21）

- 修正四計算機離線重連合併後回寫未確認就顯示已同步：回寫送出期間顯示
  同步中、不更新最後成功同步時間，伺服器確認（寫入成功）後才已同步。
- `emulator/cross-browser.spec.js` 新增 4 項：刷怪/萬妖果離線重連回寫未確認、
  離線編輯後重新整理資料保留、關閉頁面後重新登入（同裝置＋新裝置）資料保留。
- ESLint：`npm run lint`（設定在測試版根目錄 `eslint.config.js`，檢查 shared 與 tests）。
- fast-check：`property.test.js` 9 項性質測試（每項 200 組隨機輸入），已納入 `npm test`。
- 失敗紀錄保存：Playwright Trace/截圖/影片僅失敗保留 + HTML 報告
  （`tests/playwright.config.js`、`tests/emulator/playwright.config.js`）；
  `run.sh` 失敗時也把紀錄帶回 tests/。CI 上傳設定見 `emulator/github-actions.yml`
  範例（需手動更新根目錄 workflow，Artifacts 保存 14 天）。
- `test:all` = ESLint + Node（含 fast-check）+ Playwright UI + Emulator + 跨裝置。




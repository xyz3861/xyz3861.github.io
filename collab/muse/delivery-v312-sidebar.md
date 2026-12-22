# v3.1.2 交付：P-BUG-006 正式版側欄捲動修復（Muse，2026-12-23）

- 規格：`collab/claude/sidebar-scroll-verdict.md`（P-BUG-006／P2／R1，1 輪）
- 分支：`verify/v3.1.2`（從 main `2eb3972` 開，單一 commit）
- 遠端 commit：`e7d6e7177fd470681f348299d25e1435305f621e`，parent＝`2eb397295ce98b45dfedcf4bb5d07afe444a5b69`（main 可快轉）
- 本機 commit：`f0cdf30`；差異 42 檔（+326／−199），遠端 blob 逐一讀回 **42/42 與本機一致**
- 未併 main、未部署、未觸發 CI、未改 Workflow／Rules／測試版程式（測試版僅日誌資料、快取參數與測試期望）

## 修法三處（正式版 `一念逍遙/shared/common.css`，逐處同步測試版寫法、非整檔覆蓋）

1. 第 20 行 `.sidebar` 本體尾端加：`overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:var(--line) transparent`
2. 緊接新增兩行：`.sidebar::-webkit-scrollbar{width:6px}.sidebar::-webkit-scrollbar-thumb{background:var(--line);border-radius:999px}.sidebar::-webkit-scrollbar-track{background:transparent}` 與 `.sidebar>*{flex-shrink:0}`（與測試版第 20–22 行逐字一致，已 diff 核對）
3. 第 182 行 `touch-action` 選擇器：`.sidebar,.side-backdrop` → `.sidebar,.sidebar *,.side-backdrop`（與測試版同行逐字一致）

保留：正式版檔尾淺色對比修正（`.brand/.test-badge` #7a5c00，3 處）原樣未動；`sidebar.js` 未改。

## 回歸測試：先證明舊 CSS 失敗、再證明修後通過

新增 `一念逍遙/測試版/tests/sidebar-scroll.spec.js`（已登記 playwright.config testMatch 與 package.json test:ui／chromium／firefox／webkit 四清單）：假 Firebase 管理員登入（項目全開）、正式版目錄頁、1293×480 與 390×480 兩情境；斷言內容溢出前提成立→捲動後 scrollTop>0→亮暗按鈕完整落在可視範圍→點擊後 `data-theme` 由 light 變 dark。

- **修復前**（正式版 CSS 未改）：`2 failed`——兩情境都在 spec 第 85 行 `expect(scrolled).toBeGreaterThan(0)` 失敗（scrollTop 恆為 0），溢出前提斷言則通過，失敗點與根因相符。
- **修復後**：同 spec `2 passed`（6.0s）。

## 版本、快取與日誌

- 正式版 `shared/version.js`：`v3.1.1` → `v3.1.2`（註解同步）。
- 正式版 8 頁：`common.css?v=20261220j` → `20261223a`、`version.js?v=20261222c` → `20261223a`；common.css 檔頭註解參數同步。其他未異動資產（bg.css、problem-report.js 等）參數未動。
- 日誌：測試版 `shared/changelog-history-data.js` 新增正式版 v3.1.2 一筆（2026-12-23、標題「畫面較矮時，側欄可以往下滑」、分類「修正」、文字「視窗高度不足時，側欄底部的亮暗切換按鈕被切掉、點不到的問題」、source「v3.1.2發布結案」）。**文字照 verdict 範例撰寫，依 verdict 須宇澤本人確認後才發布。**
- 連動：測試版全站快取 `20261222u` → `20261223a`（244 處，照 v3.1.0／v3.1.1 資料檔異動慣例）；`changelog.test.js` 期望同步（50 筆／41 公開／9 隱藏、v3 組 13 筆、正式版 v3 徽章「正式版 v3.0.0–v3.1.2」）。

## 本機測試結果

- ESLint：exit 0
- `npm test` 全鏈：exit 0（17 套件全過；中途 changelog 主版本筆數期望 12→13 已同步修正）
- UI 套件 Chromium（`test:ui:chromium`，9 個 spec）：**167 passed／1 skipped／0 failed**（含新 spec 2 項；修復前同套件基準為 165 passed）

## 檔案清單（42）

正式版（10）：`一念逍遙/index.html`、`shared/common.css`、`shared/version.js`、刷怪／寵物／星痕／萬妖果計算機 `index.html`、管理員 `index.html`、管理員/公告設定 `index.html`、管理員/接收的回饋 `index.html`
測試版（32）：`測試版/index.html`、`shared/changelog-history-data.js`、各頁 `index.html`（刷怪／寵物／星痕／萬妖果／管理員 3 頁／更新日誌 7 頁等，僅快取參數）、`tests/`（sidebar-scroll.spec.js 新增、playwright.config.js、package.json、cache-version／calculators-v39／changelog／custom-select-esc／health-check／menu-order／pet-v39／storage-failure／ui-regression.test.js 僅快取參數或期望值）

## 待辦

- CI 由主對話觸發（R1，rounds=1）。
- 發布須宇澤本人同意；日誌條目文字亦待宇澤確認。

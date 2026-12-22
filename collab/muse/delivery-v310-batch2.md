# 正式版 v3.1.0 第二批交付（Muse，2026-12-22）

規格：`collab/claude/v310-spec.md` 第 4 項＋`collab/claude/review-v310-batch1.md` 複審要求。
基底：`verify/v3.1.0` 第一批 head `3f55ca2`。本批只做第 4 項「寵物計算機升級」與複審明列的正式版回歸測試；未併 main、未部署、未改 Rules／Workflow／玩家資料／計算公式；版本號與快取 `?v=` 統一留第 5 項，本批未動版本號。

## Commit

| 項目 | 遠端 commit（verify/v3.1.0） | 本機對應 commit |
|---|---|---|
| 4. 寵物計算機升級＋正式版回歸測試 | `3db3e49a19e78818be6276f44bf50bafd3c32518` | 49a0ede（樹內容經 diff 核對與遠端完全一致） |

註：接手時本機分支的三個第一批 commit 與遠端同內容、不同雜湊，已先 reset 對齊遠端 `3f55ca2` 再疊本批 commit，內容未變。

## 改動檔案（7 個）

| 檔案 | 內容 |
|---|---|
| `一念逍遙/寵物計算機/index.html` | 逐項移植（見下），非整檔覆蓋 |
| `一念逍遙/shared/custom-select.js` | 新增：與測試版同版（含 UI-001 修復），逐字相同 |
| `一念逍遙/測試版/tests/formal-pet.test.js` | 新增：正式版寵物邏輯／相容／命名測試 |
| `一念逍遙/測試版/tests/formal-pet.spec.js` | 新增：正式版寵物頁 Playwright 實開測試 |
| `一念逍遙/測試版/tests/formal-auth.test.js` | 新增：第一批 AUTH-001 正式版回歸（複審要求） |
| `一念逍遙/測試版/tests/package.json` | test 鏈加入 formal-auth、formal-pet；test:ui 與三瀏覽器清單加入 formal-pet.spec.js |
| `一念逍遙/測試版/tests/playwright.config.js` | testMatch 加入 formal-pet.spec.js |

## 寵物頁移植內容（逐項）

帶入：前置補齊（目標有效等級＋補齊明細）、輸入檢查（目前/目標驗證、超限阻擋計算、錯誤清單）、血脈顯示名（白→下品、綠→中品、藍→上品、紫→珍品，儲存值不變）、清空設定（兩段確認、只清目前與背包、目標與方案不動）、複製目前至目標、化1/化2/化3 快捷同步按鈕、可收合卡片（未用自動收合）、結果先看尚缺/足夠（明細收納）、自訂下拉（24 個 select 全數 `data-custom-select`）。

保留正式版原有（未被覆蓋）：`chongwu*` 欄位與 `chongwu.state.v1` 等儲存鍵、`users` 集合、淺色主題對比修正 CSS、`<main>`、側欄 `aria-label`、`preconnect`、正式版側欄與標題/meta。未帶入：資料匯入、更新日誌入口、測試版側欄/menu-order、「測試版」標題與 meta、`testChongwu*`／`users-test` 等任何測試命名（測試掃描驗證，見下）。

共用腳本介面（同步 s2／方案 s3，只改寵物頁內兩段，非整檔替換）：`applyState` 與帳號切換重載改走 `window.__petApplyValue`（舊值正規化）並於套用後 `CustomSelect.refresh()`；方案比對新增 `gradeEquiv`（「未培養」≡「白」不誤判未儲存）；新增 `window.__cwClearBaseline` 供清空設定解除方案關聯。

消耗表（BLOOD/CUM）與計算公式未動：純邏輯與測試版同一份（對照測試逐一比對，見下）。

快取參數：新帶入的 `custom-select.js` 引用暫用 `?v=20261220j`（正式版寵物頁現行最新參數），第 5 項統一處理時一併調整。

## 測試結果（本機）

- `formal-pet.test.js`：**103/103 通過**。
  - 已知案例 A–E 與 pet-v39 同期望值，改跑正式版純邏輯，全過。
  - 與測試版對照：`computePet` 同輸入 **13,824 組**（25 血脈×576 等級組合×目前/目標兩向）輸出逐一深比對，全一致。
  - v38 相容分類（內嵌移植前演算法為參考）：相同 952 組、前置補齊 1,425 組、超限/非法阻擋 11,447 組、**未分類差異 0**。差異只落在規格預期的兩類，逐類計數與範例已寫進測試輸出。
  - 新舊互開值域：新版 24 個下拉的每個可存值皆 ⊆ v38 選項值域。
  - 命名掃描：寵物頁與 custom-select.js 無 `testChongwu`/`users-test`/`test:` 前綴/`data-import`/`changelog.js` 等殘留；head 無「測試版」字樣（側欄「前往測試版」為正式版既有管理員連結，非資料命名，未動）。
  - 正式版保留項（preconnect、`<main>`、aria-label、對比修正、儲存鍵、users 集合）逐項斷言存在。
- `formal-pet.spec.js`：**Chromium／Firefox／WebKit 各 6/6 通過**。情境：預設收合與新名、v38 舊存檔（含「未培養」）開啟顯示下品且原值不被改寫、儲存/重載維持、超限舊存檔保留原值且禁止計算、未達靈品舊靈脈設 0 修正、清空設定（含方案不動與重載）、複製＋案例 A 補齊摘要＋新版存檔值域。
- `formal-auth.test.js`：**83/83 通過**（掃正式版 18 個 html/js：第一批 17＋本批新增 custom-select.js；舊推定寫法零殘留、sidebar 旗標斷言、menu-order 不讀 authEmail）。
- 既有套件：`npm test` 全鏈 17 檔全數通過、0 失敗；`npm run lint` 0 error。測試版目錄除 tests 設定外未改動。
- 本批未跑 CI（verify 分支不自動觸發；rounds=3 驗收依規格在最終 commit 階段手動 dispatch）。

## 與規格的出入

- 無功能性出入。兩點紀錄：
  1. `formal-auth.test.js` 的檔案數斷言為 18（規格/第一批基線為 17），因本批新增 `shared/custom-select.js`，已在測試內註明。
  2. UI-002（正式版星痕 360/540px 實測）不在第 4 項範圍，維持第一批交付的待辦狀態，未在本批處理。

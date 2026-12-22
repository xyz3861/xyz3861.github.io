# 正式版 v3.1.0 第一批交付（Muse，2026-12-22）

規格：`collab/claude/v310-spec.md`。基底 main `3eb7ec3`，分支 `verify/v3.1.0`（未併 main、未部署、未改 Rules／Workflow）。
本批只做規格順序 1～3，請複審；第 4 項寵物升級與第 5 項版本號／快取／日誌待複審後再做（快取版本參數依規格順序留到第 5 項統一處理，本批未動）。

## Commits（遠端 verify/v3.1.0）

| # | 項目 | 遠端 commit | 本機對應 commit |
|---|---|---|---|
| 1 | P-BUG-001 | `2b5b4eec493ee1f61c1e725257eaeb31affaab11` | 3a08f49 |
| 2 | AUTH-001 | `2d0d0f1b052de45dc3f96738a3b9c28cc62a4d45` | 61525f5 |
| 3 | 化形改名 | `3f55ca29fc68068232d26f8364329732ed04866a` | 9ac0f05 |

## 1. P-BUG-001（2b5b4ee）

- 改 `一念逍遙/管理員/index.html` 一處：移除清單中誤植的「返回正式版 ↗」卡（含其註解標記）。正式版全樹再掃描，「返回正式版」於正式版頁面零殘留（側欄的「前往測試版」連結不受影響）。
- 與先前離線修補（Run #108 全綠）同一改法。

## 2. AUTH-001（2d0d0f1）

修法比照測試版 `e9004fe6`：管理員 UI 只認 Firebase Auth 回呼；sidebar 新增 `authResolved` 旗標，未解析前一律隱藏；移除所有「未登入時以快取信箱推定管理員」寫法。快取 `shuaguai.authEmail.v1` 只保留預填顯示用途（head-auth 預填腳本、登入寫入／登出清除皆不變）。

### 盤點清單：正式版所有以 `shuaguai.authEmail.v1` 決定顯示的位置

**已修（快取推定管理員，共 8 處＋sidebar 1 處）：**

| 位置 | 原寫法 | 處置 |
|---|---|---|
| `shared/sidebar.js` apply() | `(!user&&cached==='jerry…')` 推定 | 改 `authResolved&&user&&email` 把關，onAuthStateChanged 回呼才設旗標 |
| `index.html` 回饋收件匣 | 同上 | 改只認 user |
| `index.html` 頁尾 apply(u)（死碼） | `(!u&&c==='jerry…')` | 同步改只認 u |
| `管理員/index.html` 公告編輯 gate | `(!user && cachedEmail === "jerry…")` | 改只認 user |
| `管理員/index.html` 回饋收件匣 | 同 sidebar 型 | 改只認 user |
| `管理員/公告設定/index.html` 公告編輯 gate | cachedEmail 型 | 改只認 user |
| `管理員/公告設定/index.html` 回饋收件匣 | sidebar 型 | 改只認 user |
| `管理員/接收的回饋/index.html` 公告編輯 gate | cachedEmail 型 | 改只認 user |
| `管理員/接收的回饋/index.html` 對話列表 | sidebar 型 | 改只認 user |

**保留不動（非管理員判斷，僅預填／記錄）：**
- 各頁 head-auth 預填腳本（目錄、刷怪、萬妖果、星痕、寵物、管理員三頁，共 8 頁）：以快取預填 auth-status 文字與登入／登出鈕顯示，Auth 回呼到達後即以真實狀態覆寫；與測試版修法一致保留。
- Auth 回呼內的快取寫入（登入 setItem／登出 removeItem）與登出鈕清除快取：保留。
- 各頁 PRIV 正則中的 `authEmail` 鍵名（儲存守衛的鍵名清單）：保留。
- `announceCache` 為公告文字快取，與身分無關，未觸及。

**與測試版的差異（已查證）：** 正式版 `shared/menu-order.js` 沒有 isAdmin、完全不讀 authEmail（測試版有，`e9004fe6` 有修），正式版此檔不需改。

## 3. 化形改名（3f55ca2）

- `index.html` 目錄寵物卡說明 1 處、`寵物計算機/index.html` meta description／og:description／副標共 3 處：「三靈等級」→「化形等級」。正式版全樹「三靈」零殘留。儲存值、欄位、計算邏輯未動。
- **與規格／任務描述的一處出入**：正式版寵物頁沒有測試版的「三靈目標按鈕」UI（正式版是人靈／地靈／天靈三個等級下拉，化形階段提示原本就寫「化形／未化形／一階化形…」），所以「化1／2／3 按鈕顯示」在正式版無對應物，未做；該 UI 屬第 4 項寵物升級移植時才會帶入。請複審確認此判讀。

## 測試結果（本機，基底 3eb7ec3＋本批三 commit）

- 正式版 AUTH 等效靜態檢查（鏡像測試版 `tests/auth-admin.test.js` 斷言、掃描正式版 17 個 html/js 檔）：**74/74 通過**（舊寫法零殘留、sidebar 旗標斷言全過）。此檢查目前為本機腳本未提交——是否比照測試版在 `測試版/tests` 新增正式版回歸測試檔（需同時加進 package.json test 鏈），請複審定奪。
- 既有測試套件 `npm test`（測試版樹，未改動）：15 個測試檔全數通過、0 失敗（393/290/28/111/122/163/10/59/36/347/110/51/60/20/141 等各檔通過數，exit 0）。
- 改過的 4 個頁面 inline script 以 vm 編譯檢查全過；`shared/sidebar.js` `node --check` 通過（正式版 shared 不在現行 ESLint 範圍內，與現況一致）。
- 本批未跑 CI（verify 分支不觸發；rounds 驗收依規格在最終 commit 階段）。

## 未做／待複審決定

- UI-002：依規格需在 360／540px 實測正式版星痕頁（原生下拉）才決定，本批未做，留待實測後回報「不適用」或另修。
- UI-001：隨第 4 項寵物升級帶入含修復的 custom-select，本批未動。
- 快取版本參數：依規格順序第 5 項統一處理；本批改了 `shared/sidebar.js` 內容但未 bump `?v=`，部署前會在第 5 項補上（目前僅在 verify 分支、未部署，無線上影響）。

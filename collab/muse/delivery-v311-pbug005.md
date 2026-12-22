# v3.1.1 準備交付：P-BUG-005 修復（Muse，2026-12-22）

狀態：**已推送至遠端分支 verify/v3.1.1**（2026-12-22 使用者核准；遠端 commit `87b2c944fea988592922c250504bd7d7f8a52d65`，9 檔 blob 已逐一讀回與本機 HEAD 一致）。未併 main、未部署。

## 規格來源

Claude `collab/claude/review-v310-final.md`（P-BUG-005 段）：
- 根因：`test-auth-changed` 處理器把 `baseline` 設成 `null`（新裝置／新帳號尚無 baselineState），之後 `isDirty()` 讀取 `baseline[id]` 丟錯，方案「載入／儲存」點擊在改動資料前中斷；重新整理後因 init 路徑有 `if (!baseline)` 補值而正常。資料不遺失。
- 修法：該行改 `baseline=lsGet("….baselineState.v1",null)||getState()`。
- 範圍：正式版與測試版一起修，補「首次登入載入方案」測試，先查刷怪。

## 修復內容（照規格逐字套用，各 1 行）

| 檔案 | 前綴 |
|---|---|
| 一念逍遙/寵物計算機/index.html | chongwu |
| 一念逍遙/萬妖果計算機/index.html | wanyaoguo |
| 一念逍遙/星痕計算機/index.html | xinghen |
| 一念逍遙/測試版/寵物計算機/index.html | chongwu |
| 一念逍遙/測試版/萬妖果計算機/index.html | wanyaoguo |
| 一念逍遙/測試版/星痕計算機/index.html | xinghen |

每頁 `test-auth-changed` 處理器內：`baseline=lsGet("<prefix>.baselineState.v1",null);` → `baseline=lsGet("<prefix>.baselineState.v1",null)||getState();`

## 刷怪查核結論：不受影響（未改程式）

- 結構：刷怪的帳號切換走 `__onAuthSwitch → bridge.resetForAuth()`，該函式重讀 baselineState 後本有 `if (!baselineState) baselineState = sanitizeState(clone(state));` 的 fallback；且 `hasUnsavedChanges()` 有 `if (!base) return false;` 守衛。不存在三頁的「handler 把 baseline 設 null 又無補值」型態。
- 動態驗證：新 spec 的刷怪查核測試（正式版＋測試版）在**未修復的基底上即通過**（模擬首次登入：切到無 baselineState 的新帳號 → 儲存新方案 → 載入，皆正常、無 pageerror）。

## 回歸測試

新增 `一念逍遙/測試版/tests/first-login-presets.spec.js`（14 項），並加入 `playwright.config.js` testMatch 與 `package.json` 的 test:ui／test:ui:chromium／firefox／webkit 清單。
模擬方式：新帳號 scope 只種 presets、不種 baselineState → `window.__setAuthUid()` 切帳號（首次登入）→ `__cloudInitDone()` 解除雲端載入鎖定 → 不重新整理直接點「載入」（含確認載入）／「儲存」（含確認儲存），斷言欄位值與 localStorage 寫入、且無 pageerror。

結果（Chromium 本機）：
- 修復前：12 fail（三計算機 × 正式/測試 × 載入/儲存，載入點擊後欄位不變，符合 bug 型態）／2 pass（刷怪查核）。
- 修復後：**14/14 pass**。
- UI 全套件 Chromium：**165 passed／1 skipped**（原 151＋新 14）。
- `npm test` 全鏈：exit 0。ESLint：0 error。
- Firefox／WebKit 本機未跑（本機環境限制，待 CI 覆蓋）；CI 尚未觸發（依指示由主對話決定時機）。

## Commit

- 基底：147bca1（現 main）。本機 worktree `~/workspace/v310-wt` 無此物件，以其內容等同的本機 commit 0d82e0f 為基底開分支（8 個相關檔案 blob SHA 已逐一與遠端 main 核對一致）。
- 本機分支：`verify/v3.1.1`，commit `6de28b3`（9 檔：6 頁面＋新 spec＋playwright.config.js＋package.json）。
- 遠端：**已推送**。2026-12-22 使用者核准後建立遠端分支 `verify/v3.1.1`（from main 147bca1），以 snapshot push-files 推送同一批 9 檔，遠端 commit `87b2c944fea988592922c250504bd7d7f8a52d65`；已逐一讀回 9 檔 blob SHA 與本機 HEAD 完全一致。

## 未做（依限制）

未併 main、未部署、未改 Rules／Workflow、未動玩家資料、未觸發 CI。

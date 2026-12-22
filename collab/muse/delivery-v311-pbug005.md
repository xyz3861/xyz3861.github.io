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

---

# 追加批（2026-12-22 23:2x）：rebase 至新 main＋正式版 v3.1.0 日誌靜態條目

狀態：**已 rebase 並推送至遠端 verify/v3.1.1**（2026-12-22 23:31 使用者於主對話同意解除安全檢查阻塞後執行）。本機 rebase 後 HEAD `d872a48`（基底 `1240775`，rebase 過程自動略過與 147bca1 等同的舊 commit、無衝突）；以 snapshot push-files 推送相對 1240775 的完整差異 35 檔＋workflow 檔（以 1240775 為準，共 36 檔），遠端新 commit **`58902647a68462abf22734058db7a6674568defe`**，推送前遠端 head 已核對仍為 `87b2c94`。未併 main、未部署、CI 由主對話觸發。
註：資料檔 `changelog-history-data.js` 已以 blob SHA 核對：本機版與 1240775 版完全一致（`dd64634e…`），故本批編輯與 rebase 後結果相同。

## 規格來源

Claude `collab/claude/v311-changelog-spec.md`（commit `206fbc8`）：併入 v3.1.1 的只有「正式版 v3.1.0 日誌靜態條目」；不改 Rules、不寫 Firestore；正式版日誌頁排 v3.1.1 之後、本批不做。

## 新增日誌條目全文（已寫入 `一念逍遙/測試版/shared/changelog-history-data.js`，置於 formal v38 條目之後、初版之前）

```json
{
  "env": "formal",
  "version": "v3.1.0",
  "newVersion": "v3.1.0",
  "date": "2026-12-22",
  "title": "寵物計算機更好用",
  "items": [
    { "category": "新增", "text": "寵物計算機可清空設定、複製目前至目標、快速選擇化形等級" },
    { "category": "調整", "text": "血脈名稱改為下品、中品、上品、珍品；「三靈」改稱「化形」；超過上限的等級會提示修正" },
    { "category": "優化", "text": "寵物卡片可收合，結果先顯示缺少數量" }
  ],
  "source": "v3.1.0發布結案"
}
```

- `version`/`newVersion`/`date`/`title`/三條 items 皆照規格逐字。`mappedVersion("formal","v3.1.0")` 走 changelog.js 既有「未來新版號原樣顯示」fallback，回傳 `v3.1.0`，與錨點測試一致。
- 唯一規格未明定欄位：`source`，比照 v38 條目模式填 `v3.1.0發布結案`，請 Claude 核對。

## 快取參數（照規格「同步更新相關快取參數」）

- 機制（已查證）：`changelog.js` 的 `loadStaticHistory()` 以自身 script src 換檔名載入資料檔，`?v=` 參數原樣帶過去，故資料檔快取版號＝各頁 `changelog.js?v=` 版號。
- 測試套件強制測試版全站共用資源單一統一版號（cache-version.test.js），比照前例（20261222r→s 全站統一升版含測試期望值），本次全站統一升 **`20261222s` → `20261222t`**：測試版 19 頁＋tests 9 檔，共 28 檔 244 處。正式版未動（不載入此資料檔）。

## 測試期望值同步（changelog.test.js，因新增一筆的機械性連動）

- 總筆數 47 → **48**；公開 38 → **39**；隱藏維持 9。
- 主版本圖鑑 v3 筆數 10 → **11**（標籤字串 `3/3/10/14/8` → `3/3/11/14/8`）。
- 正式版 v3 徽章 `正式版 v3.0.0` → **`正式版 v3.0.0–v3.1.0`**。

## 本機測試結果

- ESLint：0 error。
- `npm test` 全鏈：exit 0（17 套件全過，含 changelog.test.js 新期望、cache-version.test.js 新版號）。
- Playwright Chromium：`first-login-presets.spec.js`＋`changelog.spec.js` 共 **37/37 passed**。
- Firefox／WebKit 本機未跑（環境限制，待 CI）。

## 已推送檔案（相對 1240775 的完整差異，35 檔＋workflow 檔以 1240775 為準，共 36 檔；遠端 commit `58902647`）

- P-BUG-005（9）：正式版寵物／萬妖果／星痕 index.html、測試版寵物／萬妖果／星痕 index.html、測試版 tests/first-login-presets.spec.js（新增）、tests/package.json、tests/playwright.config.js。
- 本批（29）：測試版 shared/changelog-history-data.js；測試版 19 頁 index.html（首頁、刷怪、寵物、星痕、萬妖果、更新日誌、更新日誌 v1–v5、更新日誌/正式版、更新日誌/正式版 v1–v3、管理員、管理員/公告設定、管理員/接收的回饋、管理員/更新日誌管理）；測試版 tests 9 檔（cache-version、calculators-v39、changelog、custom-select-esc、health-check、menu-order、pet-v39、storage-failure、ui-regression，皆 .test.js）。
- 兩批重疊 3 檔（測試版寵物／星痕／萬妖果），合計 35 檔。workflow 檔 rebase 後以 1240775 為準，非我方異動、不在清單內。

## v3.1.1 版本號與日誌草稿（待宇澤確認，尚未寫入任何資料檔／線上）

- 版本號：**v3.1.1**（規格明定仍待宇澤確認）。
- 日誌草稿（玩家視角，待確認）：分類「修正」——「修正新裝置第一次登入時，方案載入與儲存按了沒反應、需重新整理才正常的問題」。
- 依規格，v3.1.1 自身條目等宇澤確認草稿後才另行加入；本批資料檔只加了正式版 v3.1.0 一筆。

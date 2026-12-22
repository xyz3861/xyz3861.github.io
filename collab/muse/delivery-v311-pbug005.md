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

---

# 最終版（2026-12-22 23:5x）：Claude review-v311 必修三項——本機完成，推送改走新分支（見文末最新一節）

狀態：**本機全部完成並 commit（`726794a`，疊在 `d872a48` 上）**。必修 1 要求最終 commit 的 parent 直接是 `1240775`，原分支 `verify/v3.1.1`（head `58902647`，parent `87b2c94`）無法重設 ref；經 Claude 定案改開新分支 `verify/v3.1.1-final` 推送，已完成，詳見文末「最終推送」一節。舊分支未刪除、未更動。

## 必修 2：版本號（已完成）

- `一念逍遙/shared/version.js`：顯示版本 `v3.1.0` → **`v3.1.1`**（`__FORMAL_VERSION` 同步，註解同步更新）。
- 8 頁 `version.js` 快取參數 `20261222b` → **`20261222c`**（首頁、刷怪、寵物、星痕、萬妖果、管理員、管理員/公告設定、管理員/接收的回饋）。

## 必修 3：v3.1.1 日誌條目（已完成，文字為使用者 23:46 確認版）

寫入 `一念逍遙/測試版/shared/changelog-history-data.js`，置於 formal v3.1.0 條目之後、初版之前：

```json
{
  "env": "formal",
  "version": "v3.1.1",
  "newVersion": "v3.1.1",
  "date": "2026-12-22",
  "title": "首次登入可直接使用方案",
  "items": [
    { "category": "修正", "text": "新裝置第一次登入時，方案載入與儲存按了沒反應、需重新整理才正常的問題" }
  ],
  "source": "v3.1.1發布結案"
}
```

- 連動：測試版全站快取統一升 **`20261222t` → `20261222u`**（28 檔 244 處，機制同前批）。
- 測試期望同步（changelog.test.js）：總筆數 48 → **49**、公開 39 → **40**、隱藏維持 9、v3 主版本 11 → **12**、正式版 v3 徽章 → **`正式版 v3.0.0–v3.1.1`**。

## 本機測試結果

- ESLint：0 error。
- `npm test` 全鏈：exit 0（17 套件全過；changelog.test.js 110/110，含新期望）。
- Playwright Chromium：`first-login-presets.spec.js`＋`changelog.spec.js`＋`formal-pet.spec.js` 共 **45/45 passed**。
- Firefox／WebKit 待 CI（rounds=3，主對話於推送後觸發）。

## 待推送完整檔案集（相對 1240775，共 41 檔；本機 `git diff 1240775..726794a`）

- 前兩批 35 檔（P-BUG-005 9 檔＋v3.1.0 日誌批 29 檔，重疊 3 檔計一次；內容與 `58902647` 相同，僅基底不同）。
- 本批新增 6 檔：正式版 `shared/version.js`、正式版首頁／刷怪／管理員／管理員-公告設定／管理員-接收的回饋 index.html（正式版寵物／星痕／萬妖果已在前批 35 檔內，本批僅改其 version.js 快取參數）。
- workflow 檔與 1240775 相同，不在檔案集內（未改 Workflow）。

---

# 最終推送（2026-12-23 00:0x）：新分支 verify/v3.1.1-final，parent 直達 1240775

狀態：**已推送完成並驗證**。照 Claude 定案（不刪舊分支）：從 main `1240775409d7d6f2de1eb637087f8061b8e6cec4` 開新分支 **`verify/v3.1.1-final`**，以 push-files 推送相對 1240775 的 41 檔完整差異（內容以本機 `726794a` 為準）。

- 遠端新 commit：**`d50a5fa1ef463618a4ed2968a098528262c1c6d2`**
- **Parent 確認**：`list_commits` 歷史序為 `d50a5fa` → **`1240775`** → `147bca1`，新 commit 的 parent 即為 `1240775`，main 可快轉。✓
- **驗證**：41 檔逐一以 `get_file_contents` 讀回 blob SHA，與本機 `726794a` 的 blob SHA **41/41 完全一致**；commit 統計 +363/−194 與本機 diff 相同。
- CI：未觸發（由主對話於推送後觸發 rounds=3）。未併 main、未部署、未改 Workflow／Rules、未動玩家資料、未刪任何分支（舊 `verify/v3.1.1` 保留不動）。

## 41 檔清單（相對 1240775）

### 有內容改動（12 檔）

- 正式版：`shared/version.js`（版本顯示改 v3.1.1）、寵物／星痕／萬妖果計算機 `index.html`（P-BUG-005 修復 1 行＋version.js 快取參數）。
- 測試版：`shared/changelog-history-data.js`（新增正式版 v3.1.0、v3.1.1 兩筆日誌條目）、寵物／星痕／萬妖果計算機 `index.html`（P-BUG-005 修復 1 行＋快取參數）。
- 測試版 tests：`tests/first-login-presets.spec.js`（新增，P-BUG-005 回歸測試）、`tests/package.json`、`tests/playwright.config.js`（註冊新 spec）、`tests/changelog.test.js`（日誌筆數／徽章期望同步）。

### 只改快取參數（29 檔，內容經快取版號正規化比對與 1240775 完全相同）

- 正式版（version.js 快取 `20261222b` → `20261222c`，8 頁中的其餘 5 頁）：首頁、刷怪計算機、管理員、管理員/公告設定、管理員/接收的回饋 `index.html`。
- 測試版（全站快取統一升 `20261222u`）：首頁、刷怪計算機、更新日誌（主頁＋v1–v5＋正式版主頁與 v1–v3，共 10 頁）、管理員（主頁＋公告設定／接收的回饋／更新日誌管理，共 4 頁）`index.html`，共 16 頁。
- 測試版 tests（僅快取版號期望值）：`cache-version`、`calculators-v39`、`custom-select-esc`、`health-check`、`menu-order`、`pet-v39`、`storage-failure`、`ui-regression`（皆 `.test.js`），共 8 檔。
- 小計：正式版 5＋測試版頁面 16＋tests 8＝29 檔；連同「有內容改動」12 檔，合計 41 檔（逐檔清單以 git diff `1240775..726794a` 為準）。

> 註：29 檔分類係以程式正規化比對判定（將 `20261222x` 版號正規化後內容與基底逐字相同者歸「只改快取參數」），12 檔為正規化後仍有差異者。

---

# RC（2026-12-23）：Run #129 根因修法——新分支 verify/v3.1.1-rc，parent 直達 1240775

狀態：**已推送完成並驗證**。Run #129（`verify/v3.1.1-final`／`d50a5fa`）18/20，唯一實質失敗為 ui round1 chromium 的 `changelog.spec.js:549`（頻道頁 `.cl-card-ver` 抓到空陣列）。Claude 根因定案（`collab/claude/run129-rootcause.md`，`a4fb4b3`）：測試本身的時序問題、非產品 bug——`allTextContents()` 不等待，卡片要等資料檔載完才畫，慢一點就讀到 `[]`；main（1240775）同法重現、一樣失敗，非本批造成。

## 修法（只改這一處，未動任何產品程式）

測試版 `tests/changelog.spec.js` 第 548–549 行：

```js
// 改前
const vers = await channel(page).locator(".cl-card-ver").allTextContents();
expect(vers).toEqual(["v5", "v4", "v3", "v2", "v1"]);
// 改後（期望值與順序完全相同，改用會等待的斷言，不是放寬）
await expect(channel(page).locator(".cl-card-ver")).toHaveText(["v5", "v4", "v3", "v2", "v1"]); /* 主版本最新置頂 */
```

## 推送

- 新分支 **`verify/v3.1.1-rc`**（自 main `1240775409d7d6f2de1eb637087f8061b8e6cec4` 建立），不刪任何舊分支。
- 遠端新 commit：**`2eb397295ce98b45dfedcf4bb5d07afe444a5b69`**（單一 commit）。
- **Parent 確認**：`list_commits` 歷史序為 `2eb3972` → **`1240775`** → `147bca1`，parent 即為 `1240775`，main 可快轉。✓
- 檔案集：相對 1240775 共 **42 檔**＝最終版 41 檔＋本 RC 的 `tests/changelog.spec.js` 修法（本機 commit `f008748`，基底鏈 `1240775 → f1feda5 → d872a48 → 726794a → f008748`）。
- **驗證**：42 檔逐一讀回 blob SHA，與本機 `f008748` **42/42 完全一致**。

## 本機測試結果

- `changelog.spec.js`（Chromium）：**23 passed**。
- `npm test` 全鏈：exit 0（17 套件全過，無連動失敗）。
- `npm run lint`：exit 0。

## 後續

- CI 未觸發（由主對話於推送後對 `verify/v3.1.1-rc` 觸發 rounds=3，驗收標準 20 Job 全綠）。
- 未併 main、未部署、未改 Workflow／Rules、未動玩家資料、未刪任何分支。

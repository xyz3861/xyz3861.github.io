# CI 加速 ①②③ 候選包（Muse 預備，待 Claude 推送驗證）

日期：2026-12-23。底：現行 main＝2eb3972 的 `.github/workflows/emulator-tests.yml`。
候選 YAML：`collab/muse/ci-speed-candidate.yml`（同批推送，SHA-256 `3c5335c0e2d77872d1164a5cf206110e1a6ed8c8504b8349c86e83e7d6b8cbc6`）。
**未推 workflow 到任何分支、未觸發 CI、未併 main。** workflow 檔請 Claude 用其 GitHub App 權限推驗證分支。

## ①②③ 各自是什麼（依 collab/claude/ci-speed/README.md 定義）

- **① WebKit UI 切三片**：WebKit UI 142 項切 3 片（Playwright `--shard`，47＋48＋47，Claude 已用 `--list` 核對無重複無遺漏）。第 1、2 片留在同輪 ui webkit Job；第 3 片交給同輪較閒的 ui chromium Job 代跑（獨立瀏覽器快取路徑 `~/.cache/ms-playwright-webkit`、獨立 server log、PW_BROWSER=webkit-p3 分開失敗紀錄目錄）。
- **② Emulator Rules 移到 checks**：Rules 測試（`npm run test:emulator`）從每輪 cross chromium Job 移到 checks Job，依驗收輪數重複執行（rounds=3 跑 3 次、rounds=1 跑 1 次），總次數不變。checks 因此新增 setup-java 與 Emulator 快取，timeout 15→20 分。
- **③ cross 測試順序調整**：`cross-browser.spec.js` 中「關閉頁面後重新登入」4 項移到檔案前面，讓 cross 兩分片由 271／165 秒變約 226／211 秒。**純搬移、內容未改**，即 `collab/claude/ci-speed/cross-order.patch`；不是 YAML 改動，驗證分支上由 Muse 套用（README 分工）。

模擬（Claude 依 #115–#118 實測推估，非實跑）：現況中位 402 秒 → 只做 ①② 約 374 秒 → ①②③ 約 324 秒。驗收以實跑為準（見文末）。

## 候選的組裝方式（重要）

Claude 的草稿 `emulator-tests.proposed.yml` 是以**安裝修法併入前**的 workflow 為底：草稿的安裝步驟是舊版單一步驟，若直接採用會**蓋掉已併入 main 的 70c4bbd 安裝防護**（apt 逾時中止、重試換官方鏡像、本體安裝 8 分上限）。
本候選改以**現行 main 原文為底**，只疊 ①② 的改動；候選與草稿的完整 diff 已核對，差異**只有**兩處安裝步驟恢復為 main 現行防護版（ui、cross 各一處）與檔頭註解一行後綴，其餘與草稿逐字一致。

## 覆蓋比對表（候選 vs 現行 main）

| 項目 | 現行 main | 候選 | 結論 |
|---|---|---|---|
| Job 數 | 4（checks、ui、cross、summary） | 4（同） | 不變；不新增 Job，並行上限仍 19／20 |
| ui／cross matrix | round（依 rounds 輸入 1 或 3 輪）× browser（chromium／firefox／webkit） | 完全相同（含 rounds 運算式） | 不變 |
| rounds 行為 | workflow_dispatch 選 1／3；push 觸發條件與 concurrency 相同 | 完全相同（`on:` 與 concurrency 區塊未動） | 不變 |
| Node 測試 `npm test` | 每輪 ui chromium，各 1 次 | 相同 | 不變 |
| ESLint／npm audit | checks 各 1 次 | 相同 | 不變 |
| Rules `test:emulator` 次數 | 每輪 1 次（在 cross chromium） | 每輪 1 次（在 checks 依 ROUNDS 迴圈） | 次數不變，只移位置（②） |
| UI 測試項數 | 每輪每瀏覽器 142 項全跑（webkit 在單一 Job） | 142 項全跑：webkit 改 3 片（47＋48＋47），chromium／firefox 原指令不變 | 覆蓋不減（①） |
| cross 測試 | `test:cross:<browser>` 每輪每瀏覽器 | 指令不變；③ 只改 spec 內測試宣告順序，25 項＋dialogue-site 1 項不變 | 覆蓋不減（③） |
| 斷言／等待／重試 | — | 未改任何測試檔（除 ③ 純搬移）、未加加重試、未放寬斷言 | 不變 |
| 安裝防護（70c4bbd） | ui／cross 各一組防卡死步驟 | 逐字保留（已 grep 核對兩組皆在） | 不回退 |
| summary 彙總 | needs 三 Job、全過才成功 | 未動 | 不變 |
| checks timeout | 15 分 | 20 分（因 Rules 搬入，草稿值） | ② 附帶 |
| ui 失敗紀錄 | server log 1 份 | 多收 `/tmp/yinian-server-wk.log`（第 3 片 server） | ① 附帶 |

## 請 Claude 確認的缺口（Muse 未自行發明改法）

1. **第 3 片步驟的瀏覽器安裝未套防護**：草稿中 chromium Job 代跑第 3 片的步驟內是 `npx playwright install --with-deps webkit` 單一指令，無 70c4bbd 的逾時／重試／換鏡像，也無步驟 timeout。候選照草稿保留原案；若驗證時該步遇到慢鏡像仍可能卡住。請 Claude 定：比照防護改寫，或接受草稿原案先驗證。
2. **③ patch 適用性已驗**：`cross-order.patch` 對現行 main 的 `cross-browser.spec.js`（與遠端 main 雜湊一致）`git apply --check` 通過；驗證分支套用後仍請跑 `--list` 核對 cross 25 項。

## 驗收條件（照 v311-changelog-spec.md 23:30 段）

- 以本候選為底推驗證分支（自分支自 2eb3972 開），③ 由 Muse 在同分支套 patch。
- rounds=3 跑**兩次**，兩次總時間都低於 **6 分鐘**、全綠、項數與現行相同。
- 覆蓋不減、不放寬斷言；**併 main 前需宇澤另外同意**。

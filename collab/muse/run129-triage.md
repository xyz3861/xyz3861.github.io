# Run #129 失敗 Triage（交 Claude 判根因）

整理：Muse，2026-12-23（Asia/Taipei）。結論先行：**失敗的確切 test 名稱與錯誤原文目前取不到**——GitHub MCP 連接器沒有 Actions 工具、REST log 端點需 repo admin 權限、Artifact 下載需登入授權（細節見第 3 節）。本機以 CI 相同指令重跑全套 UI chromium **未重現**（165 passed／1 skipped／0 failed）。型態與「round 1 單次偶發」一致，但根因未證實，請 Claude 以 trace／log 定案（比照 #117 的查證方式）。

## 1. Run 與 Job 資訊（GitHub 公開 API 實讀）

- Run #129：ID `51108458215`，分支 `verify/v3.1.1-final`，commit `d50a5fa`，rounds=3 手動觸發，整體 conclusion = failure（20 Job 中 18 成功、1 實質失敗、1 連帶失敗）。
- 失敗 Job：`test (ui, round 1, chromium)`，Job ID `157822101210`，2026-12-22 16:22:54Z 開始、16:25:11Z 結束（2 分 17 秒），conclusion = failure。
- 連帶失敗：`驗收彙總（全部 Job 通過才成功）`（Job ID `157832433746`），因上游有失敗而失敗，非獨立問題。
- 其餘 18 Job 全數 success，**含 ui round 2、round 3 的 chromium**（同 commit、同測試內容）。
- 連結：https://github.com/xyz3861/xyz3861.github.io/actions/runs/51108458215

## 2. Job 步驟層級（API 實讀）

失敗步驟為 Step 10 `Playwright 瀏覽器測試（UI workers=2，84 項含既有跳過）`，conclusion = failure；其餘步驟全數 success（Step 9 安裝 chromium 本體 skipped 為快取命中略過，正常）。Step 12 `保存測試失敗紀錄` success，Artifact 已產生。

Check-run annotations 只有兩筆，無 test 層級資訊：
- failure：`Process completed with exit code 1.`（workflow 第 249 行，即上述測試步驟）
- warning：Node.js 20 deprecated（actions 被強制跑 Node 24），與失敗無關。

## 3. 為何取不到 log／Artifact（已逐一實測）

- GitHub MCP 連接器工具目錄（47 個）**沒有任何 Actions／workflow／log／artifact 工具**，無法經連接器讀 Job log。
- 未登入 REST `GET /actions/jobs/157822101210/logs` → **403 `Must have admin rights to Repository.`**
- 未登入 REST 下載 Artifact `test-failure-records-ui-round1-chromium`（ID `17567582846`，4,293,571 bytes，sha256 `b81b54b3…131a9d`，2027-01-05 到期）→ **401**。
- 本機 `gh` 未登入、無 credential helper（且依規定不向使用者索取 Token）。
- **需要主對話協助**：以使用者已登入的瀏覽器開 Job 頁讀 log，或下載該 Artifact 解開 `test-results-*`／`playwright-report-*`，即可得到失敗 test 名稱、錯誤與 trace（Artifact 內容結構見 workflow 第 130–140 行：tests/test-results-*、tests/playwright-report-*、/tmp/yinian-server.log）。

## 4. 本機重現結果（未重現）

- 環境：worktree `~/workspace/v310-wt`，本機 HEAD `726794a`（與遠端 `d50a5fa` 內容一致，前一輪已逐檔 blob 核對）。
- 指令（與 CI ui job 相同）：`npm run test:ui:chromium`（`一念逍遙/測試版/tests/`，workers=2、fullyParallel，套件含 ui-playwright、menu-order-drag、pet-v39、changelog、data-import、auth-admin、formal-pet、first-login-presets 共 8 個 spec）。
- 結果：**exit 0，165 passed／1 skipped／0 failed**，耗時 5.6 分鐘（2026-12-22 16:40–16:46Z）。此前子集（first-login-presets＋changelog＋formal-pet）亦為 45/45 passed。
- 對照：CI 同 commit 的 ui round 2、round 3 chromium 皆 success → 失敗只在 round 1 chromium 出現一次，本機與 CI 另外兩輪皆未重現，型態偏向偶發／時序，但**未讀到 trace 前不下根因結論**。

## 5. 請 Claude 判讀的重點

1. 失敗 test 名稱與錯誤原文（需 log 或 Artifact trace，見第 3 節取得方式）。
2. 若為時序型偶發：比照 #117 處理原則標註，不得以「重跑會過」結案；若為確定性 bug：請給修法與回歸測試要求，Muse 再實作。
3. v3.1.1 最終驗收是否需在最終 commit 再補跑一輪 rounds=3 至全綠，請定案。

## 6. 補充：失敗證據原文（主對話以瀏覽器讀回 Job log）

第 3 節的缺口已補上——主對話以使用者已登入的瀏覽器開啟 Job 頁讀到 log 原文，確切證據如下：

- 失敗 Job：`test (ui, round 1, chromium)`，Job 耗時 2m17s；Playwright 結果 **164 passed／1 failed／1 skipped**，失敗時間 2026-12-23 00:25（GMT+8）。本 Job 唯一失敗就是這一項。
- 失敗 test：`changelog.spec.js:531`「永久入口：訪客版本標籤下更新日誌進頻道頁，主版本圖鑑搜尋與正式測試切換」。
- 錯誤：第 549 行 `expect(vers).toEqual(["v5","v4","v3","v2","v1"])`，**實際收到 `[]`**——頻道頁 `.cl-card-ver` 取到空陣列，沒有任何版本卡片渲染出來；**非 timeout 錯誤**。堆疊：`at changelog.spec.js:549:16`。附件含 screenshot／video／error-context／trace.zip。
- 對照資訊：
  - 本機同 commit 全套 Chromium：**165 passed／0 failed**（見第 4 節）。
  - CI 同 Run 的 ui round 2、round 3 chromium 皆 success。
  - 本次改動有動 `changelog-history-data.js`（新增 v3.1.0／v3.1.1 兩筆正式版條目）與 `changelog.test.js` 期望值。

**請 Claude 判讀（更新第 5 節問題）**：

1. 此失敗型態是偶發（資料載入時序，頻道頁在資料到達前就被讀取）還是新條目造成頻道頁渲染問題（確定性 bug）？
2. v3.1.1 是否需補跑 rounds=3 至全綠才算最終驗收？

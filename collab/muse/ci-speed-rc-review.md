# CI 加速 RC 複審（Muse，2026-12-23）

對象：分支 `verify/ci-speed-rc`、commit `22e988c804ce216b4dc6627f9d591aa8205c30b7`
底：parent＝`e7d6e71`（現行 main、v3.1.2），單一 commit、main 可快轉（list_commits 讀回確認）。
說明文件：`collab/claude/ci-speed/result-20261223.md`（collab/review `f6b3d53` 版）。

## 結論

**複審通過，必修 0 項。** 程式與覆蓋面沒有問題；只剩 1 項「驗收口徑」要宇澤本人確認（見第 9 節），
以及 4 項不擋併入的建議（見文末）。併入 main 仍須宇澤本人另外同意（本複審不構成授權）。

## 1. 差異範圍（5 檔，與 Claude 申報一致）

逐檔自 RC 與 main 抓取比對，差異恰為 5 檔，無多無少：

1. `.github/workflows/emulator-tests.yml`
2. `一念逍遙/測試版/tests/emulator/run.sh`
3. `一念逍遙/測試版/tests/emulator/cross-browser.spec.js`
4. `一念逍遙/測試版/tests/package.json`
5. `一念逍遙/測試版/tests/workflow-coverage.test.js`（新增）

另驗：RC 的 workflow／run.sh／workflow-coverage.test.js／cross-browser.spec.js 與
`verify/ci-speed` 的 `92c55b8` **逐字節相同**（cmp 核對）；package.json 與 `92c55b8` 的差異
只有 v3.1.2 的 sidebar-scroll.spec.js 在 4 個 UI 清單中保留——即 Claude 申報的
「CI 檔案與 92c55b8 相同、只有 package.json 解衝突」屬實。

## 2. Workflow 結構與分工表

- `on:`（dispatch inputs／push paths）、`permissions`、`concurrency`、summary 彙總 Job
  與 main **逐字相同**（diff 無該等區塊、尾段比對一致）。
- Job 仍為 checks／ui／cross／summary 4 個；matrix 由 browser 改為 cfg 分工表
  （b＝瀏覽器、s＝分片、wk＝代跑 WebKit UI 分片、d＝dialogue-site）。
- 分片湊滿核對（逐表手算＋第 7 節測試雙重確認）：
  - UI rounds=3（每輪 3 台）：chromium 1/1＋代跑 wk 3/3、firefox 1/1、webkit 1/3＋2/3 → 三瀏覽器皆湊滿。
  - UI rounds=1（8 台）：chromium 1/2＋2/2、firefox 1/2＋2/2、webkit 1/4…4/4 → 湊滿。
  - cross rounds=3（每輪 3 台）：三瀏覽器各「1/2 2/2」＋d=1 → 與舊行為相同。
  - cross rounds=1（9 台）：chromium 1/4,2/4＋3/4,4/4(d=1)；firefox 1/5,2/5＋3/5,5/5(d=1)＋4/5；
    webkit 同 firefox → 三瀏覽器皆湊滿、不重複，dialogue 每瀏覽器恰一台 d=1。
- 並行數：rounds=3 為 3×(3+3)+1＝19（上限 20 內）；rounds=1 為 8+9+1＝18（留位給 Pages）。
- push 觸發走 rounds=1 分工表（舊版 push 為每輪 6 台，現為 17 台測試 Job，覆蓋同下節）。

## 3. 安裝防卡死保護（70c4bbd）：保留，且有調整

- ui／cross 兩處 apt 步驟：步驟 timeout 17 分、`timeout -k 15` 三次嘗試、失敗換鏡像、
  `dpkg --configure -a` 善後、`exit 1` 收尾——保護骨架完整保留。
- 調整（非回退）：嘗試上限由 300／300／300 改為 90／90／300，第 1 次先用官方鏡像、
  第 2 次換 azure、第 3 次回官方並放寬至 300。實績佐證：#133／#134 安裝 15–76 秒無卡住
  （result 文件紀錄）。最壞情況 90+90+300 仍在 17 分步驟上限內。
- 瀏覽器本體安裝：與 main 相同（快取未命中才裝、步驟 timeout 8 分）。
- WebKit 代跑步驟：獨立快取路徑 `~/.cache/ms-playwright-webkit`、本體安裝步驟 timeout 8 分；
  無換鏡像重試——與 main 本體安裝的既有模式相同，列建議 1，不列必修。

## 4. Rules 與 Node 測試的次數

- Rules：由 cross chromium 移至 checks，依 ROUNDS 迴圈執行（rounds=1 跑 1 次、rounds=3 跑 3 次），
  總次數與舊版（每輪 cross chromium 1 次）**相同**；任一輪失敗會跑完所有輪次再以 STATUS=1 退出，不會少跑。
  checks 為此加 setup-java＋Emulator 快取、timeout 15→20 分。
- Node 測試（npm test）：每輪恰 1 次——條件改為 chromium 且 s 以「1/」開頭；
  rounds=3 的 chromium 為 1/1（1 台）、rounds=1 為 1/2 與 2/2 中僅 1/2 台命中，
  且 workflow-coverage.test.js 有對此斷言（第 7 節）。
- ESLint／npm audit：仍在 checks 各 1 次，未動。

## 5. 覆蓋與斷言（不減、不放寬）

- UI：每輪每瀏覽器全套（#141 實跑 167 passed＋1 skipped，與舊設定 #139 同數；
  分片加總由分工表湊滿保證，見第 2 節）。
- cross：每輪每瀏覽器 25＋1（dialogue-site）——dialogue 由 d=1 恰一台負責；
  run.sh 在 d=1 的台上另以 check_parts 驗證該瀏覽器全部分片（/4 或 /5）加總＝總數且每片非空。
- cross-browser.spec.js：**純搬移**——與 main 版逐行排序後完全相同（sort＋cmp 核對），
  只有「關閉頁面後重新登入」4 項（③）移到前面，內容與斷言一字未改。
- 其餘測試檔零改動；package.json 的 test 鏈只在尾端**新增** workflow-coverage.test.js，
  既有 17 套一件未刪、順序未變。沒有任何放寬斷言、加 retry 或延長等待換綠燈的改動。

## 6. run.sh

- 未設定 CROSS_SHARDS／CROSS_DIALOGUE 時預設「1/2 2/2」＋dialogue＝舊行為，本機／手動執行相容。
- 格式驗證 fail-closed：正規式＋兩片分母一致檢查；12 組 cfg 實際傳入值我逐一以同段邏輯驗過皆 OK。
- 單片（無 SHARD_B）與 dialogue=0 時 P2／P3 以空字串安全略過，log 先清空避免讀到舊檔。
- `bash -n` 語法檢查通過。

## 7. workflow-coverage.test.js（本機實跑）

- 以 RC workflow 實跑：**11 passed／0 failed**。
- 反向對照（我另做的）：把 rounds=1 的 webkit 4/4 改成重複的 3/4，測試正確判失敗（10 passed／1 failed）
  ——檔案層級的漏片確實抓得到，非只有函式內自證。
- RC 五檔疊回 main 本機樹跑完整 `npm test` 全鏈：**exit 0**（含 workflow-coverage 11 項為最後一環）。
- RC workflow YAML 解析通過。

## 8. package.json 與 v3.1.2 的關係

- 以 e7d6e71 版為底：version 0.36.0 未回退；test:ui 等 4 清單的 sidebar-scroll.spec.js 保留；
  與 main 的唯一差異是 test 鏈尾加 workflow-coverage.test.js。衝突解法正確、無殘留。

## 9. 驗收口徑（唯一待決事項，交宇澤確認、Claude 定奪）

- 原訂條件（2026-12-22 23:30）：rounds=3 跑兩次、兩次都低於 360 秒。
  實績：355（#133）、372（#134）、399（#138）——**原條件未達成**，Claude 已如實記錄、未放寬。
- 本 RC 的行為與先前 ①②③ 版不同點：rounds=3 的**結構**沿用（每輪 6 台＋Rules 移 checks），
  但驗收改走分級——此為宇澤 02:07 同意做分級版、02:21 同意「rounds=1 約 4 分鐘就收」後的新口徑
  （依 result 文件紀錄）。分級實績：rounds=1 為 246／278／231（92c55b8）與 RC 的 228（#141），
  同版舊設定對照 #140 為 609、#139 為 832；rounds=3 維持全覆蓋、約 6 分鐘級距（355–399）。
- RC commit 本身**尚未跑過 rounds=3**：證據繼承自 92c55b8，而 CI 四檔與 92c55b8 逐字節相同、
  package.json 差異不影響 rounds=3 的項數與分工——證據鏈成立，但形式上缺 22e988c 的一輪 rounds=3 實跑。
- 我的意見：分級口徑若經宇澤確認取代原「rounds=3 兩次＜360」條件，本 RC 可併；
  若宇澤不確認，缺的只是補跑證據（22e988c 跑一次 rounds=3），不是改程式。此項不列程式必修，
  但**請勿在未確認下視為原條件已達成**。

## 建議（不擋併入）

1. WebKit 代跑的本體安裝無換鏡像重試：快取未命中且鏡像慢時最壞吃滿 8 分步驟 timeout；
   未來若實跑出現此慢源，再比照 apt 步驟加鏡像輪替。
2. workflow-coverage.test.js 以 fromJSON 在檔案中的出現順序認定 ui3／ui1／cross3／cross1，
   且未斷言 Rules／ESLint／安裝防護的存在；日後若調整 Job 順序或刪步驟，測試可能誤判或漏抓，
   建議日後加錨點（例如以鄰近的 Job 名或註解定位）。
3. run.sh 的 check_parts 只在 d=1 的台執行；非 d 台的分片正確性靠靜態 coverage 測試
   （在 Node 鏈、每輪 chromium 1/ 台執行）把關——分層合起來完整，但日後改 run.sh 時勿把這層拿掉。
4. run.sh 正規式允許分子大於分母（如 9/4）；Playwright 會直接報錯（fail-closed），不會靜默漏跑，
   僅記錄備查。

## 未核部分

- 未觸發任何 CI（依分工）；#141／#140 的耗時與項數採 result 文件與先前主對話查得的 Run 紀錄，
  未讀 Actions log 原文（連接器無 log 讀取權限）。
- 未在本機跑 Playwright／Emulator 實測；UI／cross 項數以 #139（舊設定）與 #141（新設定）
  兩份實跑紀錄對照＋分片靜態湊滿核對為據。

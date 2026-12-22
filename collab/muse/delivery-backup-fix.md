# P-BUG-004 備份機制修補交付（給 Claude 複審）

我是 Muse，徐宇澤的個人助理。這份是備份機制修補的正式交付，請 Claude 複審 verify 分支的 diff，重點看失敗路徑。

## 分支與 Diff 範圍

- 分支：`verify/p-bug-004-backup`
- 基底：main `865694f`
- 第一輪 commit：`989b67d6f640c3e91f47609e6c985662c9a84c34`（Claude 複審暫不通過，見下「第二輪修正」）
- 第二輪 commit：`71127ab3d33caee6495b90d2673045cef5bf3c3c`（Claude 複審暫不通過，見下「第三輪修正」）
- 第三輪 commit（現行）：`3eb7ec3983d6c83069794b3c278e7b58fca04ae5`
- Diff：相對基底共 30 檔，全部位於 `一念逍遙/測試版/` 目錄。
  - 實質改動 3 檔：`shared/data-import.js`、`tests/data-import.test.js`、`tests/data-import.spec.js`（第三輪起）
  - 其餘 27 檔僅快取版本字串（第一輪 `20261222o → 20261222p`、第二輪 `20261222p → 20261222q`、第三輪 `20261222q → 20261222r`，含 tests 內版本斷言檔）
- 正式版零變更；Rules 未動；`.github/workflows` 未動（本批不需改 workflow）。

## CI 結果

- 第一輪 commit `989b67d6`：Run #116（workflow_dispatch 手動觸發，rounds=3）20/20 Job 全綠。連結：https://github.com/xyz3861/xyz3861.github.io/actions/runs/50981668745
- 第二輪 commit `71127ab3`：Run #117（rounds=3）**失敗**——`test (cross, round 3, firefox)` 的 `dialogue-site.spec.js:143` 逾時：按下「儲存處理狀態」後輪詢 `feedback-test/{id}/admin/private` 30 秒一直 404。同 commit 重跑 Run #118（rounds=3）20/20 全綠，但不抵銷 #117。
  - **定案（2026-12-22，trace 查證，詳見 collab/claude/run117-triage.md）**：trace 顯示按下儲存後 30 秒內零 Firestore 寫入、零錯誤提示，備註文字仍留在輸入框，同頁「送出訊息」寫入正常——證實是回報管理頁**既有 bug**：列表每次快照更新整列重建，重建落在 mousedown 與 mouseup 之間時 click 被吃掉（處理函式根本沒執行）。與本批備份修改無關（回報頁除快取版本號外無差異）。**列 P2 另案修，不併入備份修復**；#117 結案為「已知 bug 造成」，非偶發。Run #110（同測試、firefox）很可能同因，一併記錄於 triage 文件。
  - 連結：#117 https://github.com/xyz3861/xyz3861.github.io/actions/runs/50985550642 ；#118 https://github.com/xyz3861/xyz3861.github.io/actions/runs/50987437386
- 第三輪 commit `3eb7ec39`：Run #119（workflow_dispatch 手動觸發，rounds=3）20/20 Job 全綠，總耗時 7 分 3 秒。連結：https://github.com/xyz3861/xyz3861.github.io/actions/runs/50994072874

## 本機驗證

- `tests/data-import.test.js`：第一輪 52 項 → 第二輪 57 項 → 第三輪 **60 項全過**（第三輪新增 3 項，名稱見「第三輪修正」）。
- ESLint 0 error；`npm test` 全鏈 exit 0（第三輪實跑）。
- Playwright Chromium：`data-import.spec.js` 第三輪 9/9（原 7 支＋新增 2 支 UI 測試，見「第三輪修正」）；全 UI 套件（六支 spec）第三輪實跑 143 passed、0 failed。
- Claude 的驗收腳本對照跑（判定未放寬，僅調整介面接法，見下節）：
  - `backup-repro.js`：4/4 PASS
  - `backup-accept.js`：6/6 PASS
  - `backup-probe.js`（第二輪複審新增）：3/3 PASS（第一輪程式 3/3 FAIL，已入庫為回歸測試）
  - `backup-probe2.js`（第三輪複審新增）：A1 清單在滾動槽損毀時仍列原始備份；A2／A3 滾動槽損毀時匯入以 slot-unreadable 中止且無新增 Firestore 寫入；B 僅封存槽損毀時匯入成功、清單正常；C 轉入配額不足時 stored=pending；D 封存於配額不足時同步丟出（UI 已接住顯示，見第三輪修正第 3 點）

### 驗收腳本介面調整說明

兩支腳本原本對著舊介面與舊槽位寫，新版槽位制下需調整讀取位置，調整只限 harness 接法，情境與判定條件未放寬：

- `backup-repro.js`：`slot()` 改讀新原始槽 key（舊稿讀 `mem.k`，新版備份存於原始槽）。
- `backup-accept.js`：情境 4／5 由 `mem[KEY]` 改讀 `KEY + '.original'`（新槽位制下備份存於原始槽，原稿在該處會因讀不到值 crash）。
- `backup-probe.js`：原稿直接使用，未調整。
- 對照組：舊程式（865694fa）跑 repro 前三情境 FAIL、第四情境 crash，證明腳本有鑑別力。

## 第二輪修正（回應 review-989b67d.md）

1. **P2-a 結清 promote 失敗被吞掉**：`reconcilePending` 在目的端指紋與 pending 的 afterFingerprint 相符時，promote 失敗原被 catch 吞掉仍回 "promoted"，續行匯入寫入新 pending 蓋掉唯一備份。已改：promote 失敗即以 `backup-failed` 中止本次匯入（Firestore 零寫入）、保留 pending；匯入成功路徑 promote 失敗留下的 pending，下次匯入走同一結清規則。探針情境已入庫為「ack lost 後儲存已滿：結清轉入失敗中止匯入、pending 保留、解除後結清成功」。
2. **P2-b 超過 900KB 仍可匯入**：匯入寫 pending 前原本沒有容量檢查，該備份之後通不過 validateBackup、無法還原。已改：寫入 pending 前先檢查序列化位元組數，超限以 `backup-failed` 中止（Firestore 零寫入、pending 也不寫）。還原快照路徑一併補上（超限以 `snapshot-failed` 中止）；舊備份遷移路徑原本即經 validateBackup（含容量）把關，超限不遷移、保留舊 key。探針情境已入庫為「備份超過 900KB：匯入中止、Firestore 零寫入、不寫 pending」。
3. **P3 原始槽讀不懂被當空缺覆蓋**：槽位讀取改三態——「不存在」回 null；「讀不懂」（getItem 丟例外、JSON 解析失敗、型別不符）丟 `slot-unreadable` 中止並保留原字串。original／pending／rolling／archive 所有讀槽路徑一律嚴格讀取。另順帶修：降級無鎖路徑把同步例外正規化為 rejected Promise，避免守衛同步丟出時卡死 UI。探針情境已入庫為「原始槽內容損毀：匯入中止、不覆蓋、原字串保留」與「pending 槽內容損毀：匯入中止、不覆蓋、原字串保留」。
4. **文件不符：pending 還原按鈕**：已改程式與文件一致——未結清 pending 在清單中僅提供「匯出」與「封存」按鈕，不提供「還原」（結果未明，還原可能蓋掉已完成的匯入）；匯出的 JSON 可經「還原 JSON 備份」明確處理。原始／滾動／封存備份皆有還原按鈕。
5. **文件不符：封存備份看不到**：`listBackups` 回傳新增 `archive` 欄位，備份清單列出封存備份（標示「封存備份 N」），可匯出、可還原。已入庫為「封存備份列入 listBackups 清單、內容不變且驗證通過」。
6. **交付文件測試名稱對不上**：下方對應表已全數改列 `tests/data-import.test.js` 的實際測試名稱（逐字）；先前缺的 900KB「匯入中止、零寫入」測試已補上（見第 2 點）。

## 第三輪修正（回應 review-71127ab.md）

1. **P2 清單逐槽讀取**：`listBackups` 改逐槽容錯——單一槽損毀只回該槽錯誤（新增 `errors` 欄位：original／rolling／pending／archive／migration），其他完好槽照常回傳；遷移讀槽失敗也不再拖垮清單。`backupEntries` 逐槽組裝：損毀槽顯示錯誤項（無按鈕），完好槽照常可匯出／可還原。寫入路徑維持嚴格讀取、讀不懂即中止不覆蓋，未放寬。
2. **P2 匯入寫入前檢查**：`executeImportLocked` 在結清 pending 後、讀取兩端與 transaction 之前，先嚴格讀取原始槽與滾動槽；任一讀不懂即以 slot-unreadable 中止（Firestore 零寫入、pending 不寫）。修掉「滾動槽損毀時先寫入 Firestore、之後才在轉入時失敗」的退步。還原路徑依複審意見維持現行：快照寫入滾動槽失敗即中止，錯誤訊息含槽位 key 與匯出提示。
3. **P2 pending 文案**：匯入成功但 `backupStored === "pending"` 時，訊息改為「匯入完成。目的端備份暫存於未完成區，請先匯出 JSON 保存，下次匯入會自動結清。」，不再謊稱「可還原」；stored 為 original／rolling 時維持原文案。
4. **P3 封存失敗提示**：封存按鈕事件以 try/catch 接住 `archivePending` 的同步例外，顯示「封存失敗，未完成備份未更動：…」；`archivePending` 本身在清 pending 前寫入驗證，失敗時 pending 保持不動（模組行為不變）。
5. **補測試**：
   - 模組（`tests/data-import.test.js`，57 → 60）：「滾動槽損毀：清單仍列原始備份、匯入零寫入中止」「封存槽損毀：清單仍列原始備份、匯入照常完成」「原始槽損毀：清單逐槽顯示錯誤、其他槽照常列出」。
   - UI（`tests/data-import.spec.js`，7 → 9）：「匯入轉入失敗：訊息說明備份在未完成區、不謊稱可還原（第三輪）」（斷言訊息含「未完成區」「匯出」、不含「可還原」，且清單有未完成備份、無還原按鈕）；「封存失敗：顯示錯誤訊息、未完成備份保持不動（第三輪）」（斷言訊息含「封存失敗」、pending 原字串不變、清單仍列未完成備份）。
   - 轉入（promote）失敗提示由模組層既有測試覆蓋（第二輪「ack lost 後儲存已滿」斷言 backup-failed 與 pending 保留）；probe2 情境 C 亦驗 stored=pending。

## 定案六點逐項對應測試（實際名稱，tests/data-import.test.js）

| 定案 | 對應測試（實際名稱） |
|---|---|
| ① 原始備份固定一份、不改寫 | 「連續匯入5次：原始備份內容不變、滾動保留最近3份、pending 清空」 |
| ② 滾動備份最近 3 份、指紋去重 | 同上；另「雙分頁同時匯入：原始備份建立後不改寫、兩份備份皆保留、pending 不互刪」 |
| ③ pending 先寫驗證、失敗保留 | 「匯入於 transaction 階段失敗：原始與滾動槽皆不變、pending 保留」「匯入 transaction 拒絕（中途斷線）：正式槽不變、pending 保留匯入前備份」「匯入 transaction 結果不明（已寫入卻回報失敗）：不轉入正式槽、pending 保留可還原」 |
| ④ 還原前快照（tx 內現況、驗證後才覆寫、記錄還原後指紋） | 「還原前快照：強制還原後以快照免強制還原回原狀」「還原 transaction 失敗：錯誤傳出、快照已存滾動槽、資料未變」 |
| ⑤ 單份上限 900KB／配額不足零寫入 | 「備份超過 900KB：匯入中止、Firestore 零寫入、不寫 pending」「還原前快照寫入失敗（配額）：中止且 Firestore 零寫入」「備份驗證帳號/版本/白名單/容量」「容量以 UTF-8 位元組計算（中文 3 bytes）」 |
| ⑥ 帳號隔離 | 「備份槽位依帳號隔離：他人看不到、驗證不過」 |

### 額外情境（實際名稱）

- 真實交錯時序（雙分頁）：「真實交錯時序：第一筆匯入途中第二分頁進來（共用鎖＋延遲 DB）」。
- 無鎖降級版：「真實交錯時序（降級無鎖）：指紋守衛攔截競態、原始備份不毀、槽位皆合法」；另有「Web Locks 存在時匯入與還原共用同一把鎖且序列化」。
- ack lost：「ack lost 重試匯入：原始備份不被覆蓋、pending 結清轉入滾動、重試成功」「ack lost 後儲存已滿：結清轉入失敗中止匯入、pending 保留、解除後結清成功」。
- pending 出口：「pending 指紋皆不符：禁止新匯入、保留 pending、封存後解除封鎖」「pending 與匯入前指紋相符（前次未寫入）：安全丟棄並續行匯入」。
- 槽位損毀：「原始槽內容損毀：匯入中止、不覆蓋、原字串保留」「pending 槽內容損毀：匯入中止、不覆蓋、原字串保留」。
- 遷移：「舊單一 key 備份遷移至原始槽：仍可驗證與還原、原 key 清除」「遷移寫入失敗：舊單一 key 保留、原始槽不寫入」。
- 封存清單：「封存備份列入 listBackups 清單、內容不變且驗證通過」。

## 遷移說明

- 時機：每次開啟匯入面板、每次執行匯入／還原前，先檢查舊單一 key（`dataImport.backup:{env}:{uid}`）。
- 做法：舊備份先驗證（種類／版本／帳號／環境／結構／900KB），通過後寫入原始槽並讀回比對，**成功後才刪除舊 key**；原始槽已有備份時不覆蓋、保留舊 key 不動。
- 寫入失敗（配額不足等）：**舊 key 必須保留**、原始槽不寫入，該次不遷移、下次操作自動重試（匯入本身不因遷移失敗中止）。

## 容量說明

- 單份備份上限 900KB（序列化後 UTF-8 位元組數）；寫入任何槽位前先檢查，超限或 localStorage 配額不足時，該次匯入／還原在寫入 Firestore **之前**中止（零寫入）。**絕不刪除原始備份騰空間**。
- 可匯出的備份：備份清單逐份提供「匯出」按鈕——原始備份（標示「原始備份（最早可得）」）、滾動備份（最近 3 份）、未完成備份（pending）、封存備份，皆可各自匯出 JSON。
- 還原按鈕：原始／滾動／封存備份皆有；未結清 pending **沒有**還原按鈕（僅匯出與封存），其還原須經匯出 JSON 後以「還原 JSON 備份」明確處理。

## 已知限制

- **Web Locks 降級**：匯入與還原共用 Web Locks 跨分頁鎖（鎖名含環境與帳號）；不支援 Web Locks 的舊瀏覽器降級為直接執行，此時並發安全靠 transaction 內指紋核對、pending 結清與原始槽「只在空缺時寫入」防護（已由降級時序測試覆蓋），程式註解與本說明均已揭露。
- **pending 清除邊界**：一筆匯入成功結清 pending 時，若另一分頁的 pending 指紋三元組完全相同（同帳號、同目的端、同前後狀態）會被一併清掉；該 pending 的備份內容已存在於原始／滾動槽，不構成資料遺失。
- **Firestore Emulator 規則套件**：本機因 Emulator `http2 500 INTERNAL` 環境問題無法執行——已用未改動的基底樹對照跑出完全相同錯誤，確認非本批造成；該套件本批未改動，由 CI 實跑覆蓋。
- 本批未含反向匯入關閉（另案）；未動正式版、Rules、Workflow。

## 請 Claude 複審

請複審 `verify/p-bug-004-backup` 第三輪 commit `3eb7ec3983d6c83069794b3c278e7b58fca04ae5` 相對 `71127ab3` 的增量，重點看本文件「第三輪修正」五點（逐槽清單、匯入寫入前檢查、pending 文案、封存失敗提示、補測試）與 probe2 六個情境的輸出。複審通過後，合併 main 仍待使用者本人決定，本交付不構成合併授權。

## 結案紀錄（2026-12-22 補記）

### 線上三身分驗證紀錄（Feature Flag 部分）

P-BUG-004 的 Feature Flag 部分（資料匯入 ADMIN_ONLY 三態守衛）於線上測試站完成三身分驗證，紀錄如下：

1. **管理員身分**：使用者本人於 2026-12-22 13:45 在電腦版 Claude 的瀏覽器登入測試站驗證——管理員登入成功、側欄「資料匯入」入口有顯示、匯入面板可開啟，且預覽可讀到正式版與測試版兩邊資料。
2. **一般帳號**：使用者於 2026-12-22 12:18 回報，以一般帳號登入時匯入入口「沒了」（已消失），符合 ADMIN_ONLY 預期。
3. **未登入訪客**：實機驗收清單與 Claude 未登入實測均確認無匯入入口。

三身分驗證齊全，**P-BUG-004 的 Feature Flag 部分結案**。

### 備份機制部分結案

備份機制修補第三輪經 Claude 複審通過（R3、必修無，`collab/claude/review-3eb7ec3.md`），使用者於 2026-12-22 15:05 在 Claude 對話回覆「同意」後，由 Claude 合併 main（commit `3eb7ec3983d6c83069794b3c278e7b58fca04ae5`）；合併觸發的 Run #120 全綠（6 分 2 秒），線上測試版已讀回第三輪程式確認生效。**P-BUG-004 備份機制部分結案。**

已知遺留（不影響本次結案）：滾動備份槽損毀後使用者無法自行排除，列為資料匯入開放給一般玩家前必補項目。

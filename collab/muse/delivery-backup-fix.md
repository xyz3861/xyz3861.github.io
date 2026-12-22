# P-BUG-004 備份機制修補交付（給 Claude 複審）

我是 Muse，徐宇澤的個人助理。這份是備份機制修補的正式交付，請 Claude 複審 verify 分支的 diff，重點看失敗路徑。

## 分支與 Diff 範圍

- 分支：`verify/p-bug-004-backup`
- 基底：main `865694f`
- 新 commit：`989b67d6f640c3e91f47609e6c985662c9a84c34`
- Diff：相對基底共 30 檔，全部位於 `一念逍遙/測試版/` 目錄。
  - 實質改動 2 檔：`shared/data-import.js`、`tests/data-import.test.js`
  - 其餘 28 檔僅快取版本字串 `20261222o → 20261222p`（含 tests 內版本斷言檔）
- 正式版零變更；Rules 未動；`.github/workflows` 未動（本批不需改 workflow）。

## CI 結果

- Run #116（workflow_dispatch 手動觸發，rounds=3，同一 commit `989b67d6`）：20/20 Job 全綠。
- 連結：https://github.com/xyz3861/xyz3861.github.io/actions/runs/50981668745

## 本機驗證

- `tests/data-import.test.js`：35 項 → 52 項全過，連跑 3 次結果穩定。
- ESLint 0 error；`npm test` 全鏈 exit 0；Playwright Chromium 全 UI 套件 139 passed／1 skipped（既有跳過）。
- Claude 的兩支驗收腳本對照跑（判定未放寬，僅調整介面接法，見下節）：
  - `backup-repro.js`：4/4 PASS
  - `backup-accept.js`：6/6 PASS

### 驗收腳本介面調整說明

兩支腳本原本對著舊介面與舊槽位寫，新版槽位制下需調整讀取位置，調整只限 harness 接法，四個／六個情境與判定條件未放寬：

- `backup-repro.js`：`slot()` 改讀新原始槽 key（舊稿讀 `mem.k`，新版備份存於原始槽）。
- `backup-accept.js`：情境 4／5 由 `mem[KEY]` 改讀 `KEY + '.original'`（新槽位制下備份存於原始槽，原稿在該處會因讀不到值 crash）。
- 對照組：舊程式（865694fa）跑 repro 前三情境 FAIL、第四情境 crash，證明腳本有鑑別力。

## 定案六點逐項對應測試

| 定案 | 對應測試（tests/data-import.test.js） |
|---|---|
| ① 原始備份固定一份、不改寫 | 「原始備份：連續匯入 6 次內容不變、滾動最多 3 份且指紋去重」 |
| ② 滾動備份最近 3 份、指紋去重 | 同上（6 次匯入後 rolling 恰 3 份、指紋互異） |
| ③ pending 先寫驗證、失敗保留 | 「匯入於 transaction 階段失敗：原始與滾動槽皆不變、pending 保留」「匯入於 pre-read 階段失敗：pending 保留且不擠正式槽」 |
| ④ 還原前快照（tx 內現況、驗證後才覆寫、記錄還原後指紋） | 「還原前快照：強制還原後可還原回原狀且免強制」「還原 transaction 失敗：快照保留供重試、原始備份不變」 |
| ⑤ 單份上限 900KB／配額不足零寫入 | 「單份備份超過 900KB：匯入中止、Firestore 零寫入」「快照寫入失敗（配額）：還原中止、Firestore 零寫入」「備份寫入配額不足：匯入中止、Firestore 零寫入且提示匯出 JSON」 |
| ⑥ 帳號隔離 | 「切換帳號：看不到也還原不了他人備份」 |

### 額外情境

- 真實交錯時序（雙分頁）：「真實交錯時序：第一筆匯入途中第二分頁進來（共用鎖＋延遲 DB）」——A 以人工閘門卡在 transaction 內、B 此時進來被鎖擋下、A 提交後來源被改、B 讀到新來源正確匯入、原始備份為匯入前狀態。
- 無鎖降級版：「真實交錯時序（降級無鎖）」——兩筆並發由指紋守衛收斂（至少一筆完成、其餘以 changed-during-import 安全拒絕、原始備份不毀）；另有「Web Locks 存在時匯入與還原共用同一把鎖且序列化」。
- 中途斷線：「匯入途中斷線（transaction reject）：pending 保留、正式槽不變」。
- ack lost 三情境：「ack lost：transaction 已寫入但回應遺失，重試先結清 pending、原始備份不毀」「ack lost 判定成功且原始槽空缺：先以 pending 建立原始備份」「pending 未結清（指紋皆不符）：禁止新匯入、保留 pending」。
- pending 封存出口：「pending 封存出口：匯出後確認封存（不刪除）並解除封鎖」「pending 與匯入前指紋相符（前次未寫入）：安全丟棄並續行匯入」。
- 遷移：「舊單一 key 備份遷移：遷移後仍可驗證與還原」「遷移寫入失敗：舊 key 保留、匯入中止、下次重試」。

## 遷移說明

- 時機：每次開啟匯入面板、每次執行匯入／還原前，先檢查舊單一 key（`dataImport.backup:{env}:{uid}`）。
- 做法：舊備份先驗證（種類／版本／帳號／環境／結構／900KB），通過後寫入原始槽並讀回比對，**成功後才刪除舊 key**；原始槽已有備份時不覆蓋、保留舊 key 不動並記錄警告。
- 寫入失敗（配額不足等）：**舊 key 必須保留**、該次匯入中止（錯誤碼 `backup-failed`）、下次操作自動重試遷移。

## 容量說明

- 單份備份上限 900KB（序列化後位元組數）；超限或 localStorage 配額不足時，該次匯入／還原在寫入 Firestore **之前**中止（零寫入），畫面提示：「備份空間不足，匯入已中止。請先在備份清單匯出備份 JSON 後再試。」**絕不刪除原始備份騰空間**。
- 可匯出的備份：備份清單逐份提供「匯出」按鈕——原始備份（標示「原始備份（最早可得）」）、滾動備份（最近 3 份）、未完成的 pending 備份（標示「未完成備份」）、已封存的 pending，皆可各自匯出 JSON；每份另有「還原」按鈕（pending 僅在已結清判定後才可還原）。

## 已知限制

- **Web Locks 降級**：匯入與還原共用 Web Locks 跨分頁鎖（鎖名含環境與帳號）；不支援 Web Locks 的舊瀏覽器降級為直接執行，此時並發安全靠 transaction 內指紋核對、pending 結清與原始槽「只在空缺時寫入」防護（已由降級時序測試覆蓋），程式註解與本說明均已揭露。
- **pending 清除邊界**：一筆匯入成功結清 pending 時，若另一分頁的 pending 指紋三元組完全相同（同帳號、同目的端、同前後狀態）會被一併清掉；該 pending 的備份內容已存在於原始／滾動槽，不構成資料遺失。
- **Firestore Emulator 規則套件**：本機因 Emulator `http2 500 INTERNAL` 環境問題無法執行——已用未改動的基底樹對照跑出完全相同錯誤，確認非本批造成；該套件本批未改動，已由 CI（Run #116）實跑覆蓋。
- 本批未含反向匯入關閉（另案）；未動正式版、Rules、Workflow。

## 請 Claude 複審

請複審 `verify/p-bug-004-backup` 相對 `865694f` 的 diff，重點看失敗路徑（中途斷線、transaction 結果不明、雙分頁同時匯入）。複審通過後，合併 main 仍待使用者本人決定，本交付不構成合併授權。

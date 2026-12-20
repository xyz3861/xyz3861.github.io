# 雙向問題回報 Rules 部署與資料遷移（R3 閘門補正版，R3 三輪驗收後待 ChatGPT 最終驗收，未部署未遷移）

正式版維持 v19。Muse 無 Firebase 線上管理權限，僅負責草案/方案/腳本/隔離測試；
建立服務帳號、取得線上 Rules、建索引、部署、執行腳本、維護窗口皆使用者親自操作
（見 workspace/your_files/rules-migration/使用者操作指引.md）。
未經複審通過與使用者同意，不得部署 Rules、建線上索引、讀寫線上資料或遷移。

完整方案：workspace/your_files/rules-migration/Rules部署及資料遷移方案.md（R3 閘門補正版）
候選 Rules 唯一基準：tests/emulator/firestore-dialogue.rules.draft
SHA-256 d05a7250ce59beb5f3b3631f245a0142da4b88634721b367006778db27fb4e2f
（= 交付 firestore.rules.candidate = v37 ZIP 內同一份；v3 fe3d4001…/v4 509fc0a7… 已取代不得部署；
health-check 雜湊鎖定防漂移）。
中介維護 Rules：tests/emulator/firestore-maintenance.rules.draft
SHA-256 cddbc48e59daa725076f77932b63f387f52241e7ad233291cab1bd371a4fa1dc
（= 交付 firestore.rules.maintenance.candidate；凍結測試回報寫入、一般使用者主文件 get+list 暫停僅管理員、
正式集合逐字不變；health-check 雜湊鎖定）。
線上 Rules 全文尚未取得，部署前使用者主控台取得並與
本機 v27 基準 e2da00d0… 逐字 diff，不一致即停。

## 順序（不得調換，第二輪 item 1：凍結持續至最後才解凍）
盤點（唯讀）→ 索引 email ASC+sortAt DESC 啟用（僅此一個）→ 公告 →
維護凍結（中介維護 Rules 拒客戶端寫入與一般使用者主文件讀取，窗口 02:00–04:00 未授權）→
傳播評估（既有監聽器官方可能 10 分鐘、快取分開，不能只等 2 分鐘）+ 凍結生效驗證 →
備份（本機 Node 腳本+最小 IAM 雙 SA，僅 feedback-test/子集合/孤立子集合/
刪除紀錄/Rules/索引設定，不碰正式資料，備份拒寫工作區）→
隔離還原驗證（verify-restore，含刪除紀錄內容核對）→ 回填唯讀預演核對 →
帶預演權杖 execute 回填（凍結中，Admin SDK 繞過 Rules；sortAt=createdAt、
未讀判定表、adminNote 原子合併、halt 不截斷、同次讀取交易版本核對、
狀態機續跑、舊進度不略過）→
check-unfreeze 共同判定通過（盤點+殘留+未處理進度，未通過 exit 1）→
使用者部署候選 Rules 解凍 → 傳播等待 + 解凍驗證 →
雙帳號驗收 → 解除公告、刪金鑰停用 SA。
不得先部署候選 Rules 再回填（會提前解除凍結）。

## 回滾
Rules 回滾至備份舊全文；回滾期間禁止刪除回報（舊流程孤立子集合，模擬已證明），
必須清理依 deleting→墓碑→清 messages/reads/admin→刪主文件。
資料前向修復為原則，逐筆欄位級不倒退修復還原（保留新訊息/已讀/狀態與刪除紀錄、備註保全），
不把私人備註寫回主文件；完整替換僅限隔離環境，腳本拒絕線上執行。

## R3 閘門補正（G1–G5，2026-12-20）
G1 解凍證明逐筆涵蓋現存回報且 completed（空/缺筆/過時/dry/僅計數拒絕）；
G2 回填與還原預演權杖綁定逐筆資料+計畫指紋，內容變更須重新預演；
G3 private.adminNote 非字串整筆停手保留兩邊；G4 scoped 欄位修復只依
現存子集合推導；G5 同版狀態已讀證據（userStatusReadSeq）優先不恢復未讀。
live.js Emulator 整合測試正式串入 tests/emulator/run.sh 第三段
（demo-yinian-live-migration、firebase-admin 為 tests devDependency），
既有 Workflow cross chromium Job 每輪經 npm run test:emulator 執行一次
（R3 三輪共三次，不跨三瀏覽器重複），失敗使 Job 失敗。沿用現行 Workflow。

## 驗證狀態
本機局部：check-r3-gates 6/6、R3 對照回歸 5/5、check-r2 14/14、
模擬 18/18、第二輪回歸 13/13、health-check 238、verify-restore ok、
ESLint 與語法通過。本機 Emulator 實跑仍受沙箱限制失敗（Rules 段
http2 exception 500、live 段 gRPC UNAVAILABLE，原始錯誤保留於交付
驗證紀錄），不宣稱本機通過，CI 結果為準。R3 三輪結果與 Commit 見
交付 ZIP（文件推送後同步段）；完成後待 ChatGPT 最終驗收，不自行結案。
未部署 Rules、未建索引、未讀寫線上資料、未遷移、正式版 v19 不變。
Rules 不是篩選器：query all-or-nothing，權限驗證明確斷言 permission-denied。

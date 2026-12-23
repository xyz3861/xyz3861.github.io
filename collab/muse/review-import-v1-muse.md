# Muse 複審：資料匯入 v1（verify/import-v1 ＝ e6d897d）

- 審的 commit：`e6d897d3efd0da86993e5758729b122028159ec1`（parent `36599c4` ＝現行 main，線性可快轉）
- 基準文件：`collab/claude/import/review-import-v1.md`
- CI 證據：#162 rounds=3 20/20（Playwright 與 Emulator 採 CI，本機未重跑）
- 本機實跑（於 e6d897d）：Node 18 套全過、0 failed——data-import 129、health-check 402、cache-version 293、changelog 79、pet-v39 347、equip 176、menu-order 165、ui-regression 117、storage-failure 133、preset-sync 28、auth-admin 139、formal-auth 111、formal-pet 103、calculators-v39 36、custom-select-esc 51、workflow-coverage 11、known-answers 20、calc-precision 59（property.test.js 需 fast-check 相依、本機 worktree 未安裝，CI 已涵蓋）
- 風險分級：R3（會寫入玩家雲端方案、且寫入面含正式版線上資料，見第一節）

## 結論：通過，必修 0 項；重大風險知會 1 項（併入前請宇澤確認知悉）

---

## 一、【重大風險知會】寫入面判定：在測試版按「匯入正式版」會寫動正式版線上資料

逐行查 `測試版/shared/data-import.js` 的方向定義（第 20、296 行）：

- 本模組只存在於測試版（正式版 `一念逍遙/shared/` 沒有 data-import.js，本批亦未動任何正式版檔案）。測試版那份 `CURRENT_ENV="test"`，故 SRC=test、DST=formal。
- 讀：`users-test/{uid}`（來源）與 `users/{uid}`（目的，比對用，picker 以 `{source:"server"}` 讀伺服器最新值）。
- **寫：`users/{uid}`——也就是正式版線上文件。** 在測試版勾選並確認，等於把測試版的已儲存方案推入正式版，同名方案直接覆蓋正式版的內容。
- 反方向（正式→測試）目前只有模組邏輯與測試覆蓋，正式版站上沒有入口（正式版未掛此模組）。

這與 Claude 在對話的提醒一致，機制查證屬實。緩解措施都在：執行層權限守衛（僅管理員）、確認畫面明寫「把測試版儲存的方案帶到正式版」、警告逐一列出將被覆蓋的正式版方案、確認鈕為紅色「確認覆蓋並匯入」、寫入前本機備份、簽章比對防確認期間變動、可還原。

判定：方向與 Claude 規格書的定案（「從目前所在的站，送到另一站」）相符，不是實作錯誤，故不列必修；但影響範圍是正式版線上玩家資料（目前僅管理員本人帳號能觸及），**併入 main 前請宇澤明確確認知悉這個方向**。建議（不擋併入）：入口或確認畫面可再加一句「會覆蓋正式版目前的方案」等級的直白提醒，降低日後誤按成本。

## 二、覆蓋規則：通過

- 只帶「已儲存方案」：交易只寫各計算機的 presets 欄位（刷怪另寫其 updatedAt，理由見規格——其他頁寫 updatedAt 會連帶套用雲端設定，故不寫）；正在填的數字、設定、排序、已讀（changelogReadSeq）皆不動（單元＋Emulator 皆有斷言：匯入後目的端 Settings／UpdatedAt／已讀原值保留）。
- 五計算機逐項勾選（checkbox，無項目的計算機不可勾）；未勾選的計算機完全不進交易。
- 同名覆蓋沿用目的端 id 並給較新 updated_at（max(now, 舊值+1, 刪除紀錄+1)），避免目的端裝置舊方案在同步合併時蓋回；無同名則新增（沿用來源 id，衝突或非數字才產生新 id）。
- 空白方案：來源空白且目的端同名非空白→跳過不覆蓋；來源空白且無同名→不匯入；空白清單不可能蓋掉既有方案（計畫以目的端現有清單為底逐項替換／追加，看不懂的項目原樣保留）。
- 執行前警告列出將被覆蓋的方案名、可取消；確認後交易內重算計畫並以簽章比對，資料在確認期間有變動即中止（code=changed），不硬寫。

## 三、備份與還原（Claude 指定重點：編號、時間規則）：通過

- 備份時機與 fail-closed：備份在本機 localStorage 寫入成功（寫後讀回比對）才進行雲端交易；storage 不可用→直接拒絕；備份寫入失敗→交易中止、零寫入（單元測試「備份存不進去：不寫入」db.writes===0）。
- 編號：backupId＝`"b" + now + "-" + 隨機數`，以 uid 分 key（`presetImport.backups:{uid}`）；清單最新在前、同 id 去重；**上限 10 筆**由 writeBackups 的 slice 強制（單元測試驗證第 11 筆進來後最舊被淘汰且順序正確）。
- 備份內容只記被動到的方案（覆蓋項含舊內容 old、新增項含 id 與 stamp），不整包複製。
- 狀態與重試規則：先記 pending，交易成功標 done；Firestore 自動重跑且前次其實已寫入→以 planRestore 比對判定已套用、視為成功；「重跑過就不刪備份」屬實——只有 attempts===1 且錯誤屬確定未寫入（permission-denied／unauthenticated／invalid-argument／failed-precondition）才移除備份，其餘保留 pending（畫面標「結果未確認」）。
- 還原的時間規則：逐項比對目的端現行 updated_at 必須**恰等於**匯入時的 stamp，且未被較新刪除紀錄蓋掉，才動手——匯入後又改過（updated_at 已變）或已刪除的方案一律 skipped 不碰，「還原不覆蓋還原之後的新修改」成立（單元測試有匯入後 +1 改動再還原的情境）。覆蓋項以舊內容寫回並給 max(now, stamp+1) 的新時間；新增項移除並補刪除紀錄（at 同為較新時間），確保其他裝置同步時正確收斂；刷怪同步 bump updatedAt。
- 備份紀錄損毀：原內容另存 `key + ".broken"` 不直接刪除，之後照常備份（與「不刪除」原則一致）。

已知限制（規格已宣告，併入前知會即可）：
1. 備份只在操作的那台裝置——在手機匯入，備份就在手機，換電腦開測試版看不到那筆、無法在電腦還原。
2. v39.1 舊版的雲端四槽備份 key 新版不讀也不刪：資料還在，但新版介面無法還原舊備份（舊還原入口隨舊版一併移除）。此為宇澤新定案取代舊規格，提醒知悉。

## 四、權限：通過

- ACCESS_MODE 仍為 `ADMIN_ONLY`（常數未改），TEST_USER_EMAILS 為空。
- 不是只隱藏入口：`executeImport`／`executeRestore` 開頭都呼叫 accessGuardError，以 `firebase.auth().currentUser` 為準（不信任呼叫端傳入的 user）、且要求 uid 與 opts.uid 一致，不符即 access-denied；Emulator 測試實證一般玩家（已驗證信箱的合成帳號）呼叫 executeImport／executeRestore 皆被拒且零寫入。
- UI：非 ALL_USERS 時未通過 canUseImport 就不產生側欄入口；未登入點開（未來開放模式）僅提示登入。帳號切換有 1 秒輪詢偵測，切換即關閉面板，執行時守衛再驗一次 uid。
- 跨帳號／訪客的資料層拒絕由現行 Rules 提供（Emulator 以 repo 內 rules 副本驗證跨帳號讀寫、訪客讀取皆拒）。**線上 Rules 本批未動、亦未直接讀取線上版本**——與先前各批同一註記，非本批新增風險。
- 未寫進玩家日誌（changelog-history-data 只新增 v5.2.1 寵物換色一筆，env=test、seq 5、無 popup）；內部 CHANGELOG.md 有如實記錄「未開放，僅管理員可見」。

## 五、同批其他改動：通過

- 寵物換色：`--cur`／`--tar` 三種主題變體（深色 #74c0f5／#ffab66、亮色 #1a64a0／#a84a00、系統亮色 fallback）與裝備計算機逐值相同；僅 CSS 變數與 .field.cur／.field.tgt 規則，無計算邏輯改動。萬妖果（只有目前）、刷怪、星痕未改色，符合「沒有目標欄位就不改」。
- yaml 兩處：(1) emulator-tests.yml 觸發 paths 由 `一念逍遙/測試版/**` 放寬為 `一念逍遙/**`（只改正式版檔案也會跑測試）；(2) 註解與步驟名移除寫死的「cross 25 項」（改「全部項目」），不再與實際項數不符。TESTING.md 計數同步更新（data-import Emulator 14→16、每輪 479→481）。Workflow 本體邏輯（矩陣、輪數、覆蓋）未動。
- 版號連動：測試版 version.js v5.2.0→v5.2.1、全站快取參數 20261223f→20261223g 一致（cache-version 293 項通過）；正式版 version.js 未動、正式版檔案零變更（diff 37 檔全在測試版＋workflow）。
- Rules 檔案不在 diff；本批無公式改動（known-answers／calc-precision／equip 標準答案全過）。

## 六、建議（皆不擋併入）

1. 第一節的方向知會：併入前請宇澤確認知悉「測試版匯入＝寫入正式版」；可考慮把入口文案或確認畫面再寫直白一點。
2. 首次真實使用後，建議宇澤在正式版檢查一次方案完整（線上 Rules 未直接驗證的老註記），並在同一台裝置試還原一次，驗證本機備份流程實機可用。
3. 小註記：來源空白＋目的端同名也是空白但內容不同時，會以來源空白覆蓋（兩邊皆空白，實害為零，僅記錄）。

必修：0 項。未推 main、未改程式、未觸發 CI、未動 Rules、未對線上資料執行任何匯入。

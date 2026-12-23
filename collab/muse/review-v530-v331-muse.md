# Muse 複審：匯入開放批次（測試版 v5.3.0＋正式版 v3.3.1）

- 審的 commit：`26dca3746356ff24a60f79d5e5ff49122c6626e2`（分支 `verify/import-v1.1`，parent 鏈 `e6d897d`(＝現行 main)→`826ec1a`→`83adeb3`→`e0e540a`→`7704f25`→`26dca37`，線性可快轉）
- 基準文件：`collab/claude/import/review-v530-v331.md`（collab `283cc4e`）、v1 複審 `collab/muse/review-import-v1-muse.md`
- CI 證據：#168 rounds=3 20/20（Playwright 與 Emulator 採 CI，本機未重跑）
- 本機實跑（於 26dca37）：Node 19 套全過、0 failed——health-check 402、cache-version 293、preset-sync 28、ui-regression 117、storage-failure 133、menu-order 165、property 10、calc-precision 59、calculators-v39 36、pet-v39 347、changelog 79、custom-select-esc 51、data-import 141、known-answers 20、auth-admin 139、formal-auth 111、formal-pet 103、workflow-coverage 11、equip 176；ESLint exit 0
- 風險分級：R3（匯入會寫入正式版線上資料，且本批由管理員限定改為開放所有已登入玩家；寫入範圍判定見第一節）

## 結論：通過，必修 0 項

---

## 一、開放後寫入範圍：通過（本批安全核心）

- 寫入路徑：`docRef(db, env, uid)` 只組 `collection(ENVS[env].collection).doc(uid)`，交易只讀寫來源 `users-test/{uid}` 與目的 `users/{uid}`，uid 一律取自守衛驗證後的登入身分。原始碼中不存在以他人 uid 組路徑的寫法——任何玩家執行匯入，寫入嚴格限於自己的文件。
- 守衛仍在執行函式層：`executeImport`／`executeRestore` 開頭呼叫 `accessGuardError`，以 `firebase.auth().currentUser` 為準（不信呼叫端傳入的 user），且要求 `user.uid === opts.uid`。`canUseImport` 在 `ALL_USERS` 下仍要求已登入且 `emailVerified === true`；訪客（user 為 null）直接 false。
- fail-closed 證據齊全：單元測試——訪客呼叫匯入被拒（access-denied、writes===0）、信箱未驗證呼叫匯入與還原皆被拒；Emulator 測試——未驗證信箱與冒用他人 uid（opts.uid 與登入 uid 不符）皆 access-denied 且目的文件不存在（零寫入），一般玩家匯入自己方案為 ok 的正對照。
- 舊 ADMIN_ONLY 拒絕測試的改法屬等價或更強：原「一般玩家被拒×2」改為「未驗證被拒＋冒用被拒＋一般玩家可匯入自己的（正對照）」，總數仍 16；跨帳號讀寫與訪客讀取被 Rules 拒絕的 3 項原樣保留。還原的守衛拒絕由單元測試補上（未驗證呼叫 executeRestore 被拒）。
- 資料層：跨帳號與訪客的拒絕由現行 Rules 提供，本批未動 Rules（diff 55 檔無 rules／workflow 檔案，僅 emulator 測試檔名含 rules 字樣）。線上 Rules 未直接讀取——與先前各批同一註記，非本批新增；repo 內 Rules 本來就允許玩家寫自己的文件，開放不需改 Rules 的說法與 repo 版本一致。
- 入口：`syncEntry` 在 ALL_USERS 模式保留入口（訪客看得到、點開提示登入，Playwright 有驗）；位置改插入第一個 `a.admin-only` 之前（即管理員區之前），玩家與管理員看到的位置一致。

## 二、覆蓋／備份／還原對照 v1：通過，兩項為宇澤新定案的刻意變更

- 未退步：`planRestore`、備份寫入／讀回比對、backupId 編號、最新在前、上限 10 筆淘汰、還原逐項比對 updated_at 恰等於匯入 stamp（匯入後改過／刪過不碰）等邏輯不在本批 diff 內，逐字沿用 v1 已驗版本；只寫已儲存方案、只寫方案欄位（刷怪另 bump updatedAt）、目的端看不懂的項目原樣保留、簽章比對中止（changed）皆保留，且新增 picks 情境的簽章中止測試（勾選方案在確認期間被刪→changed、零寫入）。
- 單獨勾選的判定一致性：`planCalc` 先替全部來源方案配對同名算出 kind（add／overwrite／same／keep），再依 picks 略過未勾者——勾選多寡不改變任何方案的配對結果，畫面標示與交易內以同一份 picks 重算的結果一致；簽章涵蓋 items（type／name／src／old 的 id・updated_at・state），確認期間資料變動即中止。同名雙方案的邊界有專門測試：只選較舊者時標示與實際皆為「新增」、不誤改成覆蓋。
- 四種標示與寫入行為一致：same（內容相同）與 keep（不會覆蓋）的勾選框 disabled 且不進 items、不寫入；overwrite／add 才可勾。Playwright 驗證標示文字（空白、同名、會覆蓋、新增、內容相同、不會覆蓋）、警告清單與匯入後目的端文件的實際內容（含「空白不蓋掉有內容的」後目的端原值保留）。
- 刻意變更 1（非退步）：空白方案沒有同名時改為照樣新增（v1 是不匯入）——宇澤定案（commit `826ec1a`、複審說明第 3 點）。安全不變量「空白不覆蓋有內容的同名方案」保留（kind=keep、零寫入，有單元＋Playwright 雙重驗證）；兩邊皆空白但內容不同可覆蓋，實害為零（v1 複審已記錄同一註記）。
- 刻意變更 2（非退步）：萬妖果 `neutral` 清單加入「是」——因預設改「是」，全預設值方案應判為空白，與新預設一致；不影響「空白不覆蓋」的不變量。

## 三、正式版不含匯入：通過

- 正式版目錄 grep `data-import`／`dataImport` 為零；正式版 `shared/` 無 data-import.js；正式版各頁 HTML grep「匯入」為零。唯一例外字串：`一念逍遙/shared/changelog.js` 第 194 行主版本標題「寵物養成與跨版本匯入」——靜態日誌頻道名稱，於基準 e6d897d 即已存在、非本批新增、非功能入口，列明備查。
- health-check 含「正式版頁面不得載入 data-import.js」斷言且通過（402 項全過）。
- 正式版 diff 僅：寵物換色、萬妖果預設、version.js、changelog 資料、更新日誌頻道頁與全站快取參數；管理員頁與其餘計算機頁經逐行比對僅快取參數變更。

## 四、寵物換色與萬妖果預設：通過

- 寵物色碼與裝備計算機逐值相同：深色 `--cur:#74c0f5／--tar:#ffab66`、亮色與系統亮色 fallback `#1a64a0／#a84a00`；僅 CSS 變數與邊框／標籤色，無邏輯改動。正式版與測試版一致。
- 萬妖果預設只影響新使用者：頁面初始值取 HTML select（「是」在上且 selected）；本機已存狀態（`wanyaoguo.state.v1`）逐欄覆蓋初始值、雲端設定經 applyState 同樣覆蓋；已存方案各自帶 state 不受影響。程式路徑查證成立，與日誌文案「已經儲存的設定和方案不受影響」相符。
- 計算公式未動：正式版與測試版萬妖果頁 diff 只有 option 行與快取參數；known-answers／calc-precision／calculators-v39 全過。

## 五、版本、日誌與連動：通過

- 測試版 version.js＝v5.3.0、快取全站 `20261223h`；正式版＝v3.3.1、快取 `20261223i`（cache-version 與 changelog 測試鎖定且通過）。
- 日誌各一筆：測試版 seq 6（popup、標題「新增匯入正式版」，內文明寫「帶到正式版」「匯入前會列出新增還是覆蓋」——方向直白，與 v1 複審建議的提醒方向一致）；正式版 seq 13（popup、標題「寵物換色與萬妖果預設」）。皆玩家視角、無工程詞；既有 seq 全數未動（測試斷言逐筆鎖定 test ≤5、formal ≤13 的映射）。
- 測試檔調整無放寬：popup 隔離（cross-browser／dialogue-site／pet-v39.spec 先標已通知）僅避免通知遮罩擋點擊，popup 行為本身仍由 changelog.spec.js 驗證；守衛測試改法見第一節。
- Rules／Workflow 不在 diff；yaml 觸發修正已於 v5.2.1 併入，本批未再動。

## 六、建議（皆不擋併入）

1. 線上 Rules 未直接讀取是沿用多批的老註記；本批把寫入功能開放給所有玩家後，建議宇澤在上線後用一般帳號實際匯入一次並在正式版確認方案正確，當作開放後的人工驗收（應用層與 Emulator 證據已足，此為線上環境的最後確認）。
2. 小邊界（記錄用）：`presetKey` 以（id＋name）組鍵；若來源出現 id 與 name 皆相同的重複方案（資料損毀情境），兩列共用同一 key、勾選會連動。配對與寫入仍逐項進行、不影響資料安全，日後有空再收即可。

必修：0 項。未推 main、未改程式、未觸發 CI、未動 Rules、未對線上資料執行任何匯入。

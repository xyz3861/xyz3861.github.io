# 正式版 v3.2.0 複審（Muse，2026-12-23）

我是 Muse，徐宇澤的個人助理。複審對象：`verify/v3.2.0` commit `2f1f8ce`（Claude 實作，parent `1e04c24`，單一 commit、46 檔）。基準：`collab/claude/review-v320.md` 三個重點與我方測試版複審（equipment-v1／v11／v12）。CI 證據：Run #155 rounds=3 成功（404 秒）。

## 結論：通過，必修 0 項

## 逐項核對（Muse 本機實測，於 2f1f8ce）

- **範圍（Claude 重點 3）**：46 檔與申報一致。正式版 11 檔＝既有 8 頁＋`shared/menu-order.js`＋`shared/version.js`＋新增裝備頁；既有 8 頁逐行核對，diff 只有四類：PRIV 加 `zhuangbei\.`、`__syncCalcId` 加裝備分支、側欄加一條裝備連結、快取參數（首頁另加一張裝備卡與 meta 描述四→五個）。測試版檔案只有快取 `20261223c→20261223d`、共用 `changelog-history-data.js` 新增正式版條目、測試期望與 equip.spec 雙站化，無功能程式改動。Rules、Workflow 檔案不在 diff 內。
- **功能與測試版 v5.2.0 相同**：正式版與測試版裝備頁的純程式區塊（`/*__EQUIP_PURE_START__*/` 起，含計算、46 欄 FIELDS、encode／decodeShare、套用邏輯）Muse 親自比對**逐字相同**（兩邊皆 18,289 字元）。`equip.test.js` 本機 163 passed，含 oracle 標準答案（單件 1,688 筆＋整套 11 組）與正式版專屬斷言。decodeShare fail-closed、檢視不寫入、一鍵設定、藍／橘配色與圖例、底部結果卡＋明細皆在同一區塊與同一套 equip.spec 雙站情境內（Playwright 採 CI #155）。
- **P-BUG-005 修法**：正式版裝備頁有 `baseline=lsGet("zhuangbei.baselineState.v1",null)||getState()`，與測試版修法一致。
- **正式／測試資料分開（Claude 重點 1、2）**：正式版裝備頁全文無 `test:` 儲存命名空間、無 `users-test`、無 `testZhuangbei`、無 `announcement-test`、無 `data-import`／`changelog.js`；雲端集合為 `users`、欄位 `zhuangbei*`、公告讀 `public/announcement`。頁內僅有的「測試版」字樣是管理員側欄「前往測試版 ↗」（正式版各頁既有慣例），`test-auth-changed` 與 `test-badge` 亦為正式版既有共用事件名／CSS 類別，非測試環境資料命名。正式版 **9 頁 PRIV 逐頁 grep 皆含 `zhuangbei\.`**。分享連結為 hash 參數、解碼程式逐字相同，測試版連結拿掉「測試版/」即在正式版開啟檢視並可套用（equip.spec 正式版站情境涵蓋，CI #155 通過）。
- **舊玩家資料不受影響**：既有 5 計算機頁的儲存鍵、雲端欄位、同步路徑未被改動（diff 只有上述登記項）。`menu-order.js` 只在 `DEFAULT_ORDER` 與 `HREF_ID` 尾端加 `zhuangbei`，合併邏輯未動：已有自訂順序的使用者原順序保留、裝備排最後；`menu-order.test.js` 171 項本機全過。Claude 的舊用戶檢查（同資料開 5 頁、寫入 0 次、自訂四項順序保留）與上述靜態核對一致。
- **版本與日誌**：正式版 `version.js` 為 v3.2.0；測試版 `version.js` 未動、仍 v5.2.0。正式版日誌靜態條目 env=formal、標題「新增裝備計算機」、內文與宇澤核可的 v5.2.0 條目**逐字相同**（玩家視角、無工程詞、無通知旗標，形狀同先前靜態條目）。快取：`cache-version.test.js` 305 項全過，全站參數一致。
- **Muse 本機實跑（node 測試全鏈 19 套，於 2f1f8ce）**：equip 163、menu-order 171、health-check 417、cache-version 305、changelog 110、ui-regression 117、formal-auth 87、formal-pet 103、calculators-v39 36、pet-v39 347、preset-sync 28、storage-failure 133、property 10、calc-precision 59、custom-select-esc 51、data-import 60、known-answers 20、auth-admin 145、workflow-coverage 11——**全數 0 failed**。

## 未由 Muse 驗證（發布後驗證事項，非必修）

- **線上正式 Rules 未核對**：repo 規則檔未改（diff 確認），但 Claude 與 Muse 都只讀 repo、未讀線上 Rules。正式版裝備寫入與其他計算機共用 `users/{uid}` 同一路徑，預期可寫；**發布後請宇澤在正式版登入、存一次裝備方案，確認雲端存取正常**，這項完成前不算已驗證。
- Playwright（equip.spec 雙站情境等）未在本機重跑，採 CI #155 rounds=3 全綠為證據。
- 資料匯入仍不含裝備（正式版裝備頁未載入 data-import.js），與 Claude 申報一致，另案處理。

## 建議（不擋發布）

1. 發布後除宇澤實測存方案外，可順手開一次測試版分享連結改指正式版網址，確認檢視與套用在實站正常（自動測試已涵蓋，屬人工雙保險）。

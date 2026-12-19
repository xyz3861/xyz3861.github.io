# 雙向問題回報 Rules 部署與資料遷移方案（v35，未執行）

正式版維持 v19。本文件僅為方案，未經使用者同意不得部署 Rules、不得遷移線上資料。

## 正確順序（備份與還原驗證先行）

1. **備份**：匯出 `feedback-test` 全集合（含 `messages`、`reads`、`admin/private` 子集合）與現行線上 Rules 全文，保存時間戳與檔案雜湊。
2. **還原驗證**：在 Emulator／隔離專案還原備份，逐筆核對文件數、欄位、私人備註內容；還原失敗即停止，不部署。
3. **私人備註盤點**：掃描主文件殘留 `adminNote` 的筆數與清單（只記錄 ID 與是否存在，不外流內容）；確認遷移目標 `admin/private` 是否已有不同內容，衝突筆須人工確認合併（v35 管理頁已合併顯示並保留舊欄位至儲存確認）。
4. **建立索引**：`email+sortAt`、`email+userUnreadCount+sortAt`、`email+userStatusUnread+sortAt`、`adminUnreadCount+sortAt`、`status+sortAt`，等待索引建置完成。
5. **使用者親自部署 Rules 草案**（`tests/emulator/firestore-dialogue.rules.draft`），部署後立即以雙帳號驗證：本人可讀寫自己對話、他人讀主文件／list 訊息／讀私人備註皆 `permission-denied`。
6. **回填遷移**（核准後、管理員腳本分批、每批可重跑冪等）：舊筆補 `sortAt`（=createdAt 換算）、`messageSeq`、`userUnreadCount`、`adminUnreadCount`、`statusSeq`、`userStatusUnread`；`adminNote` 批次寫入 `admin/private` 後 `deleteField` 主文件欄位。
7. **殘留驗證**：重掃主文件 `adminNote` 殘留必須為 0；未讀計數與訊息 seq 一致性抽查；排序（sortAt）與分頁驗證。
8. **線上雙帳號驗收**：使用者／管理員互送、未讀、已讀跨裝置、離線重連、重新開啟。

## 回滾

- Rules 回滾：重新部署備份的舊 Rules 全文；客戶端具優雅降級（新回報 fallback 舊三欄位、對話顯示尚未啟用保留草稿），回滾不遺失已建立的 messages 子集合資料。
- 資料回滾：以步驟 1 備份還原；遷移只新增欄位與搬移私人備註，舊 `text/reply/replyAt` 不覆寫，還原時以備份逐筆比對。
- 任一步失敗：停止後續步驟、保留現場、回報，不自動重試遷移。

## Rules 語意更正（v35）

Firestore Security Rules **不是篩選器**：query 為 all-or-nothing，依潛在結果集判斷；query 可能回傳無權文件時整個 request 以 `permission-denied` 失敗，不會只回傳有權部分或自動變空結果（官方 https://firebase.google.com/docs/firestore/security/rules-query ）。v34 報告「list 只回傳允許文件、他人回空集合」敘述錯誤，v35 測試已改為明確驗證 `permission-denied` 錯誤碼，其他錯誤直接拋出，不吞錯。

## 測試數量核對

`dialogue-rules.test.js`：v34 以裸子字串 `t('` 計得 72，其中 4 個是 `authenticatedContext('` 誤計；真正呼叫點 68，孤立子集合迴圈 1 處執行 3 次，執行期 70，與 ChatGPT 重跑一致，報告 72 為誤計。v35：孤立子集合聚合為 1 項、新增 2 項 permission-denied 明確驗證（helper 內 1 呼叫點執行 2 次）；以詞邊界 `\bt\('` 計呼叫點 67、執行期斷言 68。以 CI log「通過 N / 失敗 0」為準。

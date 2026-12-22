# 備份修復：驗收基準與反向匯入盤點（基準 main 865694f）

用法（在 `一念逍遙/測試版/` 下）：`node <路徑>/backup-accept.js shared/data-import.js`（backup-repro.js 同）。
使用模擬資料庫，不等於 Emulator 或實機驗證；介面改變時調整呼叫方式，不放寬判斷。

## 現行版結果
- backup-repro：4 項全部 FAIL（連續匯入、匯入失敗、ack lost 後重試、強制還原未存現況）。
- backup-accept：後續匯入容量不足、舊單一 key 備份兩項 FAIL，其餘 4 項 PASS。
- 雙分頁項目使用序列化的模擬 transaction，不能證明 pending／鎖安全；請另補「第一筆仍在途中」測試。

## 反向匯入（測試版 -> 正式版，另案，不併入本批）
- 入口：下拉 `test>formal`；executeImport 接受 dstEnv=formal；executeRestore 接受 env=formal；主題複製寫正式版 key。
- 偵測橫幅在測試版只提示正式 -> 測試。
- 建議：非管理員時 dstEnv／env 不等於 test 一律拒絕，並隱藏下拉選項。僅前端限制，Rules 擋不住直接寫自己文件。

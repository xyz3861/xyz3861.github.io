# 複審 989b67d（基底 865694f）：暫不通過

已核對：Run #116 為 989b67d、20/20；本機 data-import 52/52；repro 4/4、accept 6/6（僅改槽位讀取位置）；其他檔案差異僅快取版本字串。
重現：在 測試版/ 下 `node <路徑>/backup-probe.js shared/data-import.js`（模擬 DB／儲存）。

## 必修
1. P2 pending 可能被覆蓋。reconcilePending 在 curFp==after 時，promote 失敗被 catch 吞掉仍回 "promoted"，之後新 pending 蓋掉舊的。
   重現：首次匯入 ack lost -> 儲存滿（只能覆寫既有 key）-> 再匯入成功，最初資料 (100) 全部消失。
   要求：promote 失敗即中止匯入（零寫入）、保留 pending。匯入成功路徑 promote 失敗留下的 pending 走同一規則。
2. P2 超過 900KB 仍可匯入。匯入寫 pending 前沒有容量檢查；該備份之後通不過 validateBackup，無法還原。
   要求：寫入前檢查，超限零寫入；legacy／snapshot 路徑一併確認。
3. P3 原始槽內容無法解析時被當成空缺覆蓋（getItem 丟例外同理）。要求：分辨「不存在」與「讀不懂」，後者中止並保留原字串。pending／rolling 同理。

## 交付文件與程式不符
4. 文件稱 pending 僅結清後可還原；程式對所有項目（含 pending）都給「還原」按鈕。
5. 文件稱已封存 pending 可匯出；listBackups／backupEntries 不含 archive，介面看不到。
6. 「定案六點逐項對應測試」的 20 個名稱與實際測試名稱無一相同。部分有近似測試；900KB「匯入中止、零寫入」沒有找到對應（第 305 行只測 validateBackup），這正是第 2 項漏掉的原因。請改列實際名稱，缺的補上。

## 可接受
- 無 Web Locks 時的降級限制，已揭露。

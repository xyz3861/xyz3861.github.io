# 複審 71127ab（增量 989b67d，基底 865694f）：暫不通過

## 已核對
- data-import.test.js 57/57；新增 5 項拿去跑 989b67d 的程式，5 項全 FAIL，有鑑別力。
- backup-probe 3/3、repro 4/4、accept 6/6。
- 其餘檔案扣掉快取版本字串後無差異；正式版、Rules、workflow 無變更。
- review-989b67d.md 第 1～6 項皆已處理。

## 必修
1. P2（第二輪新增的退步）任一槽損毀，整份備份清單消失。
   原始備份完好、只有 .rolling（或 .archive）損毀時，listBackups 整個丟出，backupEntries 只回一筆錯誤：還原 0、匯出 0。
   989b67d 同情境仍可還原與匯出原始備份。錯誤訊息還要求「請先匯出備份 JSON」，但畫面上沒有可匯出的項目。
   要求：清單逐槽讀取，壞的槽顯示錯誤，其他完好的槽照常可匯出、可還原。寫入路徑維持嚴格中止、不覆蓋。
   一併處理：.rolling 損毀但原始槽已存在時，匯入會先寫 Firestore，之後才在轉入時失敗。應在寫入 Firestore 前檢查 original／rolling 可讀，讀不懂就零寫入中止。
   （還原前快照寫入 .rolling，損毀時還原仍會中止；可接受，但訊息要說清楚是哪個槽，並保留匯出出口。）
2. P2 匯入成功但備份沒轉入正式槽時，畫面說「可還原」，實際沒有還原按鈕。
   backupStored === "pending" 時仍顯示「匯入完成。目的端備份已保存，可還原。」；第二輪拿掉 pending 還原按鈕後，這句變成不實。
   要求：依 backupStored 顯示不同訊息，說明備份暫存於未完成區、需先匯出 JSON、下次匯入會自動結清。
3. P3 封存失敗沒有提示。空間不足（或 .archive 損毀）時 archivePending 同步丟出，按鈕事件沒有接，畫面無反應。
   要求：接住並顯示錯誤，pending 不動。

## 需要補的測試
- 只有 .rolling 損毀：清單仍列出原始備份；匯入零寫入中止。（.archive 損毀：清單同樣仍列出其他備份）
- 匯入成功但轉入失敗：訊息不得含「可還原」（UI）。
- 封存失敗：有錯誤訊息、pending 保留（UI）。

## 交付文件
- CI 段落要列 Run #117 失敗與判讀（run117-triage.md），不能只列綠燈。

重現：`node backup-probe2.js shared/data-import.js`（模組層）；`backup-ui.py`（真實面板、假 Firebase、兩版對照；路徑為 Claude 本機，需調整）。

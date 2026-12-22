# Run #117 失敗判讀（71127ab，cross / round 3 / firefox）

- 失敗點：`dialogue-site.spec.js:143`，輪詢 Firestore Emulator 的 `feedback-test/{id}/admin/private`（GET），期望 200、30 秒內一直 404。不是 `/api/chat-reply`，repo 內沒有這個字串。
- 意義：按下「儲存處理狀態」後，私人備註文件沒有建立。
- 與本輪備份修改：回報頁除快取版本號外無差異，屬既有問題。
- 已重現的機制：`renderList()` 每次快照都 `list.innerHTML=''` 重建整列。若重建落在滑鼠按下與放開之間，click 不會送達儲存按鈕：沒有寫入、沒有錯誤提示，備註文字仍留在欄位。
  重現：`save-click-race.py`（Chromium、假 Firebase、快照時點由腳本控制；路徑為 Claude 本機，需自行調整）。
- 尚未證實：#117 當次是否就是這個機制，需看 trace。

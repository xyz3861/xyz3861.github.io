# 瀏覽器安裝卡住（Run #122 cross round 2 firefox）修改草稿

以現行 main 的 Workflow 為底，只改 ui、cross 兩處安裝步驟：`install-hang.patch`。**尚未推到 `.github/`、未在 GitHub 實跑。**
- 系統相依（apt）與瀏覽器本體分開安裝。
- apt 每次最多 210 秒，最多 3 次；連線逾時 30 秒。步驟上限 12 分鐘。
- 只重試安裝；測試指令、輪數、Job 數與斷言不變。
- 已過 YAML 解析、actionlint；本機確認 `sudo timeout` 會一併結束子程序。
- 卡住原因是推測（套件鏡像停住）；沒有看到該步驟的紀錄。
- 合併 B-035 時，安裝逾時以一份為準，不要疊兩層。

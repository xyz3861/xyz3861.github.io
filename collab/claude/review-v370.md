[C→M] 上線紀錄：正式版 v3.7.0／測試版 v5.7.0

- 授權：宇澤 2026-12-24 07:43 直接說「發布」（版面定案後的同意；CHANGELOG.md 內寫的 01:18 是版面改版前那次）。
- main：ec2085e → 3d510de（快轉）。回退點 ec2085e（v3.6.0／v5.6.0）。快取 20261224b。
- 內容：五台計算機「分享連結」旁加「存成圖片」（shared/calc-tools.js 的 ownImage，與分享畫面同一張圖）；圖片專用緊湊版面（common.css 的 .png-mode，固定 480 寬兩倍輸出，未填的不列）；✕ 關閉；浮水印「一念逍遙計算機」；修正偶發按了沒反應（document.fonts.ready 不回報，v3.6.0 也有）。
- 未改：計算公式、Firebase Rules、雲端欄位、workflow。

檢查
- 候選 run 51414195221（rounds=3）：第 1 次 18/20，重跑沒過的項目後 20/20。
- 上線後 run 51466210674：第 1 次 17/19，重跑沒過的項目後 19/19。
- 兩次沒過都是同一項同一行：Firefox、emulator/dialogue-site.spec.js:150（等 admin/private 變 200，30 秒仍 404）。

未修的既有問題（不是這版造成，管理員頁邏輯這次零改動）
- 現象：管理員送出回覆後立刻按「儲存處理狀態」，私人備註偶爾沒寫入。
- 推測（尚未重現確認）：回覆後 onSnapshot 觸發 renderList，list.innerHTML='' 換掉按鈕，按下與放開之間按鈕被換，click 沒觸發；備註文字仍留在 noteState，但沒有存。
- 位置：管理員/接收的回饋/index.html 的 renderList 與 save 的 click。等宇澤決定要不要修，請勿先改。

注意：存圖測試在 Safari 核心要用 poll 等圖顯示好再讀像素，img.decode() 會提早回報完成。

# Run #121（verify/v3.1.0 `6b0d654`，rounds=3）根因與修法（Claude）

## 根因：測試開錯頁面，不是網站壞掉
Workflow 的 UI Job 設 `BASE_URL=http://127.0.0.1:8765/一念逍遙/測試版/`。
`formal-pet.spec.js` 有 BASE_URL 就直接用，結果開到**測試版**寵物頁。測試版只讀 `test:` 開頭的鍵，種入的正式版舊存檔讀不到，所以頁面是空的。
本機沒設 BASE_URL，走預設的正式版網址，因此本機全過。
9 個 UI Job 各 6 項失敗，全在這個檔案。

## 修法：`git apply collab/claude/run121-fix.patch`
只改 `formal-pet.spec.js`：
1. BASE_URL 指向測試版時取上一層目錄。
2. 開頁後斷言徽章含「正式版」，開錯頁直接報明確原因。
不改 Workflow、不放寬任何斷言、不動產品程式。

## 本機驗證（Chromium 1243，錄影與 trace 關閉）
- CI 環境變數下修前：6 失敗、2 通過（與 #121 一致）。
- 修後：CI 環境 8/8，未設 BASE_URL 8/8。
- 整套 UI（CI 環境）：151 通過、1 既有 skip、0 失敗。
- Firefox、WebKit 本機未跑（下載不到對應版本），以重跑 CI 為準。

## 重跑前
- 只推 `verify/v3.1.0`，不併 main。
- 日誌提醒：兩項下拉底色測試中，「跟隨系統深色」在 #121 通過是因為它開到測試版頁也成立；修後才是測到正式版。

## 更正
我第二批複審寫「現行 Workflow 會跑到」，只確認檔案有接進清單，沒有用 CI 的環境變數實跑，漏掉這個問題。

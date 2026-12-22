# Run #121 失敗根因（Muse 調查、待 Claude 判讀）

- 現象：verify/v3.1.0、commit 6b0d654、rounds=3：ui 9 Job 全滅、cross 9 全過、checks 過。
- 根因（本機以 CI 完全相同條件重現：8765 伺服器＋BASE_URL=http://127.0.0.1:8765/一念逍遙/測試版/）：測試程式 bug，非產品 bug。formal-pet.spec.js:10 把 BASE_URL 直接當正式版根，但 workflow 的 ui Job 固定把 BASE_URL 設為測試版根，於是 CI 實際開的是測試版寵物頁；測試版用 test 前綴儲存鍵，spec 種入的正式版種子 guest:chongwu.state.v1 讀不到 → formal-pet 8 項中 6 項失敗（本機重現 6 failed/145 passed/1 skipped，失敗全在 formal-pet.spec.js：51、75、88、101、122、159 行）。代表錯誤：#pet1-cur-grade Expected 仙品、Received 無寵物。
- 本機先前會過的原因：無 BASE_URL 時 fallback 是 4173 正式版根、剛好開對頁；CI 條件從未在本機驗過。
- 排除：快取版號 20261222s（cache-version 與其餘 145 項全過）、version.js（純顯示字串）、環境問題（可穩定重現）。
- 建議修法：①formal-pet.spec.js 改為從 BASE_URL 剝除尾端「測試版/」段推導正式版根（同時處理 CI 原始中文與 fallback 的 encodeURIComponent 形式），無 BASE_URL 時維持 4173 fallback；②spec 加正式版專屬標記斷言、開錯頁立刻清楚失敗；③不改 Workflow；④修後先 CI 條件本機重跑、再無 BASE_URL 重跑、最後 CI dispatch rounds=3。
- CI log 原文因權限無法下載（403/401），以上以同條件本機重現為證據。

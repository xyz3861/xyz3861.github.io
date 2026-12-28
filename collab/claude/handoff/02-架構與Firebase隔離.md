# 架構與 Firebase 隔離

更新時間：2026-12-28 13:05 Asia/Taipei

## 網站結構

- GitHub Pages 靜態網站，沒有自己的伺服器。
- 正式版在 `一念逍遙/`，測試版在 `一念逍遙/測試版/`，是兩套實際的檔案，不是同一份切換。
- 每台計算機一個資料夾：`index.html`（畫面與公式）加 `分享.html`（分享連結的入口，讓聊天軟體預覽標明是分享）。
- 登入與雲端同步的程式仍然各頁各自一份，還沒抽成共用。

### 共用模組（`shared/`）

| 檔案 | 做什麼 | 兩站是否同一份 |
|---|---|---|
| `calc-ui.js` | 上方按鈕列、清空設定、儲存方案、兩段式確認與「取消」、清除目前／目標、欄位上下限、展開內容最後的收合（`foldAbove`、`data-fold-end`） | 完全相同 |
| `calc-tools.js` | 手機跳轉、分享連結、存成圖片 | 完全相同 |
| `custom-select.js` | 下拉選單 | 完全相同 |
| `preset-tx.js`、`announcement.js` | 方案寫入、公告 | 完全相同 |
| `common.css`、`theme-init.js`、`menu-order.js`、`problem-report.js`、`changelog.js`、`login-count.js`、`preset-compare.js`、`preset-notice.js` | 外觀、目錄排序、問題回報、日誌、登入人數、方案比對與提醒 | 只差幾行環境設定 |
| `sidebar.js` | 側欄 | 兩份不同，測試版多了「返回正式版」等處理，改的時候兩邊都要看 |
| `data-import.js` | 方案匯入 | 只差一行 `CURRENT_ENV`（目前在哪一站） |
| `firebase-config.js`、`formal-bridge.html` | 測試版資料庫設定、連正式版的小頁 | 只有測試版有 |
| `test-bridge.html` | 連測試版的小頁 | 只有正式版有，而且是正式版**唯一**可以連 `yinian-test` 的檔案 |

**禮包計算機（兩站都有，正式版 v3.16.0 起）**：資料夾裡另有 `gift-data.js`（道具與禮包資料）、`gift-calc.js`（單價公式）、`tide-calc.js`（獸潮公式）。這三個檔兩站逐字相同，頁面只差環境設定，由 `gift.test.js` 檢查，改的時候兩站一起改。本機鍵 `libao.*`、雲端欄位正式版 `libao*`、測試版 `testLibao*`，沿用原有規則，不用改 Rules。方案和分享連結記的是順序，**新道具、新選項只能加在最後**，`gift.test.js` 會擋。「登入才能儲存方案」寫在 `calc-ui.js`，兩站六台都一樣；測試要關掉時設 `window.__PRESET_LOGIN = false`。「不儲存，直接載入」兩站六台都有，沒有開關。

**六台必須一樣的東西只改共用模組，不要各頁分開改。** 使用者的目標是所有計算機的功能與操作盡量一致。刷怪的欄位結構不同，保留自己的資料規則，只接共用畫面。

## 兩個 Firebase Project（2026-12-24 起分開）

| | 正式版 | 測試版 |
|---|---|---|
| Project | `yinian-765f5`（顯示名稱 `yinian-prod`） | `yinian-test` |
| 設定寫在 | 正式版各頁 | `測試版/shared/firebase-config.js` 一個檔 |
| 使用者資料 | `users/{uid}` | `users-test/{uid}` |
| 問題回報 | `feedback`（底下有 `messages`、`reads`、`admin/private`） | `feedback-test`（同左） |
| 已刪回報的紀錄 | `feedback-deleted` | `feedback-test-deleted` |
| 公告 | `public/announcement` | `public/announcement-test` |
| 舊分享短碼 | `shares` | `shares-test` |
| 登入人數 | `members/{uid}` | `members-test/{uid}` |

- 兩邊都是免費方案（Spark）、asia-east1、Google 登入。
- 兩個 Project 的 uid 不同，同一個人要用同一個已驗證信箱對應。
- 舊 Project 裡測試版留下的資料原封不動。把 `firebase-config.js` 換回去就能退回，正式版不受影響。
- 登入人數只存伺服器時間，不存信箱或名字；管理員頁顯示「起點＋新增」。正式版起點是 2026-12-25 15:39 的帳號數。

## 方案匯入（兩站互相）

- 測試版的「匯入正式版」：所有登入的玩家都能用。
- 正式版的「匯入測試版」：這台裝置用同一個已驗證信箱登入過測試版才看得到。測試版確認登入時記在本機 `test:seenAccounts.v1`；更早登入的從原有信箱紀錄認。別台裝置登入過查不到。
- 正式版側欄順序和測試版一樣：計算機、分隔線、前往測試版、匯入測試版、管理員區。
- 正式版只讀自己的方案，寫入的是測試版資料庫；沒有改 Rules。
- 匯入紀錄：同一次交易在目的端玩家文件多寫 `importLog`（測試版 `testImportLog`），最近 10 次，還原時拿掉。被匯入的那一站登入後跳一次提醒，看過的時間存 `importSeenAt`（測試版 `testImportSeenAt`）。
- 方案清單的「○○匯入」標記是用方案 id 加更新時間對照紀錄，**沒有寫進方案**；重新儲存或改名後自然不標。v3.15.0／v5.15.0 之前匯入的沒有紀錄，所以沒有標記。
- 不多讀資料庫：`changelog.js` 每頁本來就讀一次玩家文件，讀完用 `player-doc` 事件交給 `data-import.js`。
- 六台自選（禮包計算機 12-28 加入；它的頁面本來就有預設值，空白方案是逐欄和 `data-import.js` 的 `LIBAO_START` 比，禮包頁預設改了要一起改，測試會擋）、方案可逐個勾選、同名會覆蓋、匯入前列出警告、本機自動備份可還原。
- 透過看不見的小頁連另一站的資料庫，沿用同一個瀏覽器在那一站的登入，兩邊信箱必須相同。

## 分享連結

- 設定直接寫在網址，不寫資料庫、不用登入、不含帳號與方案名稱。刷怪用 `#s=`，其他五台用 `#e=`。
- 刷怪很早期另有存在資料庫的短碼（`#s=` 後面 10 個字以內）：正式版仍可讀，測試版換資料庫後失效。
- `#e=` 的選單以順序編碼：**既有選項不可改順序，也不可從中間插入，只能加在最後**，否則舊連結會讀錯。

## Rules

| Project | 線上版本 | repo 檔案（`測試版/tests/emulator/`） |
|---|---|---|
| `yinian-765f5` | 753 行，SHA-256 開頭 `7df37367`，2026-12-25 17:31 發布 | `firestore.rules.yinian-prod` |
| `yinian-test` | 315 行，SHA-256 開頭 `e350c9e4`，2026-12-25 14:33 發布 | `firestore.rules.yinian-test` |

- 兩次發布由 Muse 回報完成，Claude 沒有 Firebase 主控台權限。
- 改正式版 Rules 一定以線上原文為底，只加需要的段落；不要用 repo 的舊候選檔整份蓋過去。
- 沒列出的路徑一律拒絕。每次改 Rules 都要使用者本人同意，先 `yinian-test` 再正式。

## 本機儲存

- 正式版鍵名以 `shuaguai.`、`xinghen.` 等開頭；測試版前面加 `test:`，兩站不互相影響。
- 不要改既有鍵名或雲端欄位名，改了玩家的方案會讀不到。

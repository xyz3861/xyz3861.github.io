# CHANGELOG（測試版）

> **版本狀態（統一口徑）**：測試版 **v5.1.1**（公開更新日誌玩家視角整理＋主版本實體別名目錄乾淨網址（更新日誌/v1–v5/、更新日誌/正式版/v1–v3/，不轉址），快取 20261222i）；正式版原 v38 新編號 v3.0.0，正式站未改。


> **現行狀態（2026-12-21 v39 測試版 B-011 第一次獨立驗收四項修正完成、待 ChatGPT 再次獨立驗收）**：彈窗 seq 綁定實際呈現版、帳號切換世代守衛＋同步排隊、管理員已發布分頁保留深度、新增 changelog Playwright 整合 12 項（修正前 7 失敗→修正後全過）。npm test 1432/1432、lint 全綠、Playwright Chromium 111 passed/1 skipped；Emulator 本機 http2 exception 500 未能實跑（既有測試同樣失敗），待 CI Node 20 R3 三輪（另行授權推送/Actions），不得視為已通過。未改正式版、未推送、未部署 Rules、未改線上資料/公式、未啟動 R3。詳 `v39測試版修正交付報告.md`（交付 ZIP）。


> **現行狀態（2026-12-21 正式發布前收尾，優先於下方所有歷史紀錄）**
> - 核准紀錄現行僅 **schema v4**（approved/ci-approved-record.json）；schema v2／v3、CiLogDir 選填、回滾依賴 GitHub API 皆為**已淘汰方案（歷史紀錄，勿照此操作）**。
> - 三輪 CI **已執行並封存**：Run #85（50661795175）20/20 Job 全綠、三輪原始 log 逐輪 125/14/62/15、648 次測試全過，不重跑。下方「CI 未執行／待 CI」皆為當時狀態，已被本段取代。
> - GitHub Actions 連接器**已授權**（custom.github-actions，最小權限）：Muse 可啟動/追蹤 CI、取得原始 log、核對證據；下方「無 workflow_dispatch 能力／須使用者按 Run」為舊能力盤點，已淘汰。
> - 正式版已發布 v38（main 7f632065b93a9555611fe7dea836342eff41048f，2026-12-21 窗口延長至 06:00 內完成）；候選 Rules 已部署解凍、三身分驗收通過、P0 全解除、公告已恢復原文。
> - 發布順序守衛：PublishMain 後必須先完成 GitHub Pages 部署、版本徽章與快取核對，全部通過才可部署候選 Rules 解凍。


## 未發布

- 2026-12-24 正式版 v3.9.0、測試版 v5.9.0（宇澤 12:09～12:18 提出，12:32 同意上線）：五台必須一樣的畫面抽成 shared/calc-ui.js（兩站同檔）：上方按鈕列、清空設定、方案卡與改名流程、兩段式按鈕、清除目前／清除目標；萬妖果、星痕、寵物、裝備的方案資料也共用 fieldPresets，刷怪保留自己的資料規則、只接畫面。儲存鍵、雲端欄位、合併規則不變。刷怪拿掉自動儲存狀態行（失敗才提醒）、同名儲存改要按兩次。寵物「清除目前」會清掉填過的資料，要按兩次。側欄每項加外框；目錄標題加版本標籤（12:37 併入，兩站標題都是「一念逍遙」＋標籤）。寵物圖片本體三隻同排。登入與雲端同步仍各自一份。不改計算公式、Rules。不跳通知。快取 20261224f。
- 2026-12-24 正式版 v3.8.2、測試版 v5.8.2（宇澤 10:38 提出）：五台「改名」畫面統一，改名時只留名稱欄、「確認改名」、「取消」（其他按鈕本來就停用，改為先收起；common.css 檔尾，按鈕加 rename-act）；手機上方「分享連結／存成圖片／清空設定」五台等寬排滿；「儲存目前設定」五台同寬。只改版面，不改計算公式、Rules、雲端欄位。不跳通知。快取 20261224e。
- 2026-12-24 正式版 v3.8.1、測試版 v5.8.1（宇澤 09:10 提出）：「存成圖片」第一下只出預覽、按鈕變「確認儲存」，第二下才下載；改欄位、按 ✕ 或別的按鈕就取消（自己的計算機與分享畫面相同）。轉圖改為全程同步（不用 canvas.toBlob，它偶爾不回應會讓按鈕卡住）。不改計算公式、Rules、雲端欄位。不跳通知。快取 20261224d。
- 2026-12-24 正式版 v3.8.0、測試版 v5.8.0（宇澤 08:00 提出）：萬妖果計算機化靈台加「一鍵升滿」（btn-altar-max）：品質設為紅、修為／品質／靈湧三項等級設為 30（都取選單最後一個選項；宇澤 08:03 補充品質也要），其他欄位不動，逐欄送出 input 走原本的儲存與同步。不改計算公式、Rules、雲端欄位。五台按鈕列包成 #top-bar（position:sticky，共用樣式在 common.css，stuck 底色由 calc-tools.js 切換；宇澤 08:10）；按鈕旁的提示一律自己一排、在按鈕下面（08:18 定案），全站提示同字型、大小、粗細、顏色，失敗才用紅色（08:27；common.css 檔尾「按鈕提示」）；跳轉停在固定列下方、存圖帶過去看並可回原位。小更新不跳通知。快取 20261224c。
- 2026-12-24 正式版 v3.7.0、測試版 v5.7.0（宇澤 01:18 同意上線）：五台計算機「分享連結」旁加「存成圖片」（calc-tools.js 的 ownImage：同一輪內把目前設定填進分享畫面、重畫到 canvas 後立刻收起，不改欄位、不儲存；與分享畫面存的圖相同）；圖片改專用版面（common.css 的 .png-mode：固定 480 寬兩倍輸出、單位 px、未填與未開的格子和空標題不列、神通一行一個；刷怪填滿從寬的 7.2 倍降到 2.2 倍）；圖片可按 ✕ 關閉；圖片加斜排浮水印「一念逍遙計算機」。修正 v3.6.0 起偶發的按鈕卡住（document.fonts.ready 不回報；全站只有系統字型，改為不等）。不改計算公式、Rules、雲端欄位。快取 20261224b。
- 2026-12-24 正式版 v3.6.0、測試版 v5.6.0（宇澤 00:12 同意上線）：兩站操作統一。刷怪清空兩段式、分享改唯讀查看＋套用（共用 calc-tools.js 的 viewer）；五台分享畫面可存 PNG（canvas 重畫，不上傳、無外部程式）；亮暗沒手動選過時跟系統（theme-init.js），暗版統一金色；寵物／裝備未填顯示「—」；萬妖果結果卡與明細（只列 render 已算好的數字，公式未動）；裝備分享一鍵設定只列境界、仙魔、古寶（分享碼仍含完整設定）；寵物不能選的等級不列出（`data-off` 讓分享碼編號不變）；正式版刷怪／萬妖果／星痕改自訂下拉；menu-order.js 兩站同一份（只有 ENV 不同），手機可拖曳，管理員選單固定順序；全站文字對比最低 6 以上；「三靈」一律寫「化形」（測試把關）。不改計算公式、Rules、雲端欄位。快取 20261224a。
- 2026-12-23 正式版 v3.5.1、測試版 v5.5.1：五個計算機各加 `分享.html`（分享入口，只有固定的 OG 標題與轉址），分享連結改指向它，聊天軟體預覽會標明是分享；舊連結（直接 `#e=`／`#s=`）照用。快取 20261223o。
- 2026-12-23 正式版 v3.5.0、測試版 v5.5.0：電腦側欄（≥900px）可收合、滑鼠浮出、拖曳調寬 180–360、鍵盤可操作；狀態存 `shuaguai.sideLayout.v1`（只在這台裝置），首繪由 theme-init.js 套用；取代 v37「永久展開」（宇澤 17:26 指定）。手機不變。兩站同一段程式（宇澤 21:05 同意正式版一起上）；另依宇澤 21:06 整理 v3.4.0／v5.4.0 日誌內容。快取 20261223n。
- 2026-12-23 正式版 v3.4.0、測試版 v5.4.0：新增 shared/calc-tools.js（兩站同檔），萬妖果／星痕補清空，萬妖果／星痕／寵物補分享連結（#e=，唯讀、不寫雲端、不改 Rules），四個計算機補手機跳轉；裝備沒有仙魔時收起古寶（值保留）；寵物手動換血脈時天地人自動落在血脈範圍（上限、仙品以上至少 10、靈品以下 0）（載入舊資料不動）；**寵物結算改變（宇澤 19:26 指定）**：背包整個移除（宇澤 19:48 同意刪除；不主動清舊存檔，之後儲存不再帶背包欄位）、移除前置補齊明細、清空改為目前與目標全部恢復預設（宇澤 20:03）、目標改跟隨目前＋清除個別修改取代複製（值仍存「維持原狀」，宇澤 20:12）；萬妖果計算境界預設跟隨主修境界（值存空白），本體每隻分開、精魄三隻合計，取消本體↔紫色 1:10 互換；測試版星痕星數選單不再被表格裁切。其餘公式不變。快取 20261223m。
- 2026-12-23 正式版 v3.3.4、測試版 v5.3.3：裝備計算機「仙魔法寶」卡併入一鍵設定；件數改按鈕（同寵物化形同步），古寶下拉同排。欄位 id、儲存值、分享碼與公式不變。快取 20261223l。
- 2026-12-23 正式版 v3.3.3、測試版 v5.3.2：裝備計算機「仙魔法寶」四欄同色排在一起（電腦藍上橘下，與一鍵設定一致）；九格的目前／目標仙魔標籤改藍／橘。只改版面與顏色，公式與資料不變。快取 20261223k。
- 2026-12-23 正式版 v3.3.2、測試版 v5.3.1：更新日誌頁卡片與上方公告之間補 14px 間距。快取 20261223j。
- 2026-12-23 正式版 v3.3.1：寵物「目前」藍／「目標」橘（與裝備同色）；萬妖果「主修在位面最高境界」預設改「是」、選項是在上（公式不變，已存內容保留）。正式版快取 20261223i。匯入功能依宇澤決定不上正式版。
- 2026-12-23 測試版 v5.3.0：匯入正式版開放給所有已登入玩家（宇澤 16:17 決定）；列出每個方案、可單獨勾選、標示空白／同名與結果；空白方案只在會蓋掉有內容的同名方案時才擋；萬妖果「主修在位面最高境界」預設改「是」、選項是在上（公式不變，已存內容保留）。快取 20261223h。正式版零變更。
- 2026-12-23 測試版（未開放，僅管理員可見，不進玩家日誌）：匯入功能依宇澤定案重做——測試版入口「匯入正式版」，五個計算機自選、只帶儲存的方案、同名覆蓋、匯入前列出警告、本機自動備份可還原；移除舊版的設定／排序／主題匯入與偵測橫幅。快取 20261223g。
- 2026-12-23 測試版 v5.2.1：寵物計算機「目前」改藍、「目標」改橘，與裝備計算機一致。正式版零變更。
- 2026-12-23 正式版 v3.3.0：新增更新日誌（側欄入口、紅點、每版通知一次、獨立頻道頁 v1–v3），日誌隨網站檔案發布，無管理員後台、不改 Rules。快取 20261223f。
- 2026-12-23 測試版拆除更新日誌管理後台：日誌改為只讀 shared/changelog-history-data.js，不再讀寫日誌集合；同版通知每台裝置只跳一次；身分確認後才判定紅點與通知。已讀欄位與舊集合、Rules 不動。快取 20261223f，不升版號。
- 2026-12-23 正式版 v3.2.0：裝備計算機升正式版（由測試版 v5.2.0 換環境設定產生，計算與操作程式相同）；測試版快取 20261223d。

- 2026-12-23 測試版 v5.2.0：新增裝備計算機（祭煉與精煉；儲存方案、雲端同步、分享連結）。快取 20261223f，正式版零變更。

- 2026-12-22 公開更新日誌玩家視角整理：46 筆保留改寫 37、公開隱藏 7、合併 2；公開只顯示新版號（移除原號小字）、搜尋只認新版號與公開內容、隱藏筆完全不顯示；移除管理員與工程內容。快取 20261222i，正式版零變更。

- 2026-12-22 更新日誌改獨立頻道頁（離線未推送）：側欄永久入口進 `更新日誌/` 頻道頁，主版本圖鑑 v5→v1 最新置頂、點卡看子版本完整內容（分類/搜尋/正式測試切換/載入更多保留）；彈窗僅更新通知，「前往更新日誌」跳頻道詳細才算已讀，關閉不標已讀、紅點與入口保留。寵物三靈同步顯示化1/化2/化3（底層 10/20/30 不變）併入本批。快取版本 20261222b，十頁。未改正式版/Rules/公式/線上資料。

- 2026-12-20 正式 feedback R3 三輪（Actions #83）：同一 Commit `b89e2159d2addb96548a967c4186d342efcbb14c` 以 workflow_dispatch rounds=3 執行，run 50624737013（https://github.com/xyz3861/xyz3861.github.io/actions/runs/50624737013），2026-12-20T12:24:17Z 開始、12:30:03Z 完成 success，牆鐘 5m46s，20/20 Job 全 success（checks＋三輪 UI/cross 共 18＋驗收彙總，累計 Job 70m22s；詳見《R3三輪驗收報告》）。每輪 Emulator 第四段原始 log 已取得並核對 125/125/0（step log 第 592 行 JSON、watchdog code=0，round1 11.2s／round2 11.9s／round3 13.4s，三輪合計 375 項全通過；完整 logs archive SHA-256 1b1459f31e06c0ee96e44dc7881c3f29ef212c36478f2b363e1a5d2a9b5a27fe，證據見《#83三輪第四段證據》）。P0-1 開發完成且三輪 Job 全綠、原始 log 已核對，待 ChatGPT 最終獨立驗收，尚未解除；P0-2～P0-7 維持發布阻斷。未部署 Rules、未建索引、未遷移／讀寫線上資料、未啟動 R4，正式版 v19 不變，沿用現行 Workflow。返回正式版入口與管理員排序保留下一階段介面調整，未實作。

- 2026-12-20 斷言數量核對補正：Emulator 斷言原宣稱 133（107+26）為裸 grep 誤計 authenticatedContext(' 八行之統計錯誤，正確 125（直接 99＋denied 26），無漏測未刪測試；preflight 靜態計數與測試 EXPECTED_TOTAL=125 雙重守衛，數量不足 CI 非零失敗，負向驗證 CI 模擬 27/27。Emulator 125 項未實跑維持未驗證，七項 P0 維持阻斷，未推送/啟動 Actions，停等 ChatGPT 確認。

- 2026-12-20 正式 feedback 最後兩項補正：preflight 強制驗證 firebase-formal.json 物件結構（null/false/0/空字串/陣列/缺欄位/型別錯誤一律非零退出，負向回歸 18 案例，CI 模擬 25/25）；測試暫存改 mkdtemp 獨立目錄（formal-collection/simulate/regression-round2），禁止覆寫備份防護不變，npm test 連跑兩次 54/54、static-check 45/45。Emulator 125 項未實跑維持未驗證，七項 P0 維持發布阻斷，未推送/部署/啟動 Actions/R4，停等 ChatGPT 複審。

- 正式 feedback 離線候選補正 B 路（2026-12-20）：交付包獨立可執行性完成——static-check 原依賴包外封存基準兩檔（測試候選 d05a7250…、測試中介 cddbc48e…）已複製納入 `rules/baseline/`（來源與雜湊註明），預設改包內相對路徑；空目錄實測 static-check 45/45、scripts 測試入口補正後 54/54（協調者空目錄解壓重跑定稿，見 `rules/獨立可執行性驗證紀錄.md`）。Emulator 125 項斷言仍未實跑、維持未驗證，後續 CI 驗證方案已文件化（`rules/Emulator-CI驗證方案.md`：run.sh 第四段串接、既有 Workflow cross chromium 每輪執行、R3 三輪、失敗判準、授權步驟；不改 Workflow 仍須先授權提交測試版才可觸發），不得宣稱 Rules 已通過行為驗收，本機 http2 失敗證據保留。備份驗證補強（A 路）已完成：雙備份完整驗證、負向測試零寫入、formal-collection 18/18、模擬合計 54/54（見《補正對照與覆蓋矩陣》），待 ChatGPT 再次獨立複審，不自行結案。七項 P0 維持發布阻斷；未推送、未部署、未操作線上 Firebase、未建資源、正式版 v19 與封存基準不變、未啟動 R4。返回正式版入口與管理員排序保留下一階段介面調整。

- 網站品質檢測與上線前準備八大類已於 2026-12-20 提前離線執行（Lighthouse 八頁手機/電腦、axe-core 深淺色、Link Checker、跨裝置/效能、資料安全/計算正確性、正式發布準備/自動化/規劃），先檢測後審查、未改網站、修正僅離線候選 patch 與正式發布候選包，停等 ChatGPT 獨立複審，不自行修正或結案；Firebase 核對平行推進、R3 與上線前文件維持封存、正式版 v19 不變、未部署/遷移/R4。返回正式版入口及管理員排序調整保留於下一階段介面調整。文件為交付同步版，未推送。（Rules 遷移 R3 閘門補正 G1–G5，R3 已結案封存（ChatGPT 最終獨立驗收通過，使用者 2026-12-20 14:07 CST 確認准予結案封存；Commit `5404a0648a31cbbd31c44fda1a44590b953c67c1`，Actions #79（https://github.com/xyz3861/xyz3861.github.io/actions/runs/50580224902）三輪 20/20 Job 全綠、Job 跨度 6m08s，live.js Emulator 整合測試 CI 三輪實跑通過；R3 三輪驗收交付 ZIP SHA-256 `c0ce14cc0971b3d0ee82f0768d8d766a3aa06b4600a678eec426ea624793a3e6`，不重跑 R3）；下一階段為 Firebase 上線操作文件補正（上線操作文件補正中、待 ChatGPT 最終複核，不自行結案；未授權部署 Rules、建立線上索引、遷移資料、維護窗口或 R4））

- 文件/腳本：候選 Rules 統一為測試版 d05a7250…e2f 並雜湊鎖定；中介維護 Rules cddbc48e…a1dc（凍結測試寫入、一般使用者主文件 get+list 暫停僅管理員防殘留備註外洩、正式集合逐字不變），凍結持續至備份/回填/解凍判定完成、候選 Rules 最後部署才解凍，傳播評估既有監聽器可能 10 分鐘與快取分開；線上還原欄位級不倒退修復（序號/已讀/狀態/排序保留較新、備註四來源保全、fields 明列限定、交易重確認版本），完整替換僅限隔離；備份含孤立子集合與刪除紀錄內容指紋、模式防混用；回填同次讀取版本核對、舊進度不略過；residualCheck 與 check-unfreeze 共同判定；唯讀預演+預演權杖禁止跳過；CLI 嚴格解析與 verify-restore。
- R3 閘門補正：G1 解凍證明逐筆涵蓋、G2 預演權杖綁定資料指紋、G3 private 非字串整筆停手、G4 scoped 只依現存子集合推導、G5 同版已讀證據優先；live.js Emulator 整合測試串入 run.sh 第三段（cross chromium 每輪一次、firebase-admin devDependency），沿用現行 Workflow。
- 驗證：check-r3-gates 6/6、R3 對照 5/5、模擬 18/18、第二輪回歸 13/13、check-r2 14/14、health-check 238、ESLint、verify-restore ok；本機 Emulator 沙箱限制失敗（原始錯誤保留），CI 為準；R3 三輪 Actions #79（Commit 5404a0648a31cbbd31c44fda1a44590b953c67c1，https://github.com/xyz3861/xyz3861.github.io/actions/runs/50580224902）20/20 Job 全綠、Job 跨度 6m08s，live.js Emulator 整合測試 CI 三輪實跑通過。R3 已結案封存（ChatGPT 最終獨立驗收通過，使用者 2026-12-20 14:07 CST 確認准予結案封存；Commit `5404a0648a31cbbd31c44fda1a44590b953c67c1`，Actions #79（https://github.com/xyz3861/xyz3861.github.io/actions/runs/50580224902）三輪 20/20 Job 全綠、Job 跨度 6m08s，live.js Emulator 整合測試 CI 三輪實跑通過；R3 三輪驗收交付 ZIP SHA-256 `c0ce14cc0971b3d0ee82f0768d8d766a3aa06b4600a678eec426ea624793a3e6`，不重跑 R3）。下一階段為 Firebase 上線操作文件補正（上線操作文件補正中、待 ChatGPT 最終複核，不自行結案；未授權部署 Rules、建立線上索引、遷移資料、維護窗口或 R4）。下一階段介面調整（返回正式版移至側欄主目錄最下方、全測試版使用者可見、返回箭頭圖示、分隔線區隔、移除管理員區重複入口、管理員區側欄子項目與管理員頁卡片順序統一公告設定→問題回報管理、正式版前往測試版仍限管理員）僅記入 ROADMAP、未實作。文件為交付同步版：本輪僅同步文件、不推送任何 Commit，與 Commit `5404a0648a31cbbd31c44fda1a44590b953c67c1` 內文件之差異為 R3 結案封存狀態、上線操作文件補正狀態之同步文字與本輪文件補正（回滾分情境、額度全流程計數、公告 updatedAt、指令與 IAM 可複製性），本輪不推送；程式、公式、同步、Rules 草案與 Workflow 均未變更。
- 未部署 Rules、未建索引、未讀寫線上資料、未遷移、正式版 v19 不變；Muse 無線上管理權限，線上操作由使用者親自執行。
- 上線操作文件補正（獨立審查四大問題：回滾分情境且殘留未確認為零禁止直接開放、250 筆全流程模擬 16,262 讀逐段計數且小 page-size 不能限筆試寫、公告同時更新 text＋數值型 updatedAt、主控台唯讀核對先行與指令/IAM 可複製性）僅文件補正、待 ChatGPT 最終複核，不自行結案；R3 維持結案封存不變，未改程式/Rules/YAML，未部署/建索引/遷移/推送，正式版 v19 不變。返回正式版入口與管理員排序下一階段介面調整項目保留不變、僅文件未實作。


正式版與測試版更新日誌獨立管理；本檔僅記錄測試版，未正式發布功能不得列入正式版紀錄。
每次版本發布同步整理：版本號、發布日期、更新內容須與實際發布一致。
分類：新增功能、功能與介面優化、錯誤修復、計算公式與遊戲數據更新、系統效能及安全性改善。

## v37（2026-12-20，介面優化，已驗收、正式結案及封存）

- 交付紀錄（2026-12-20）：Commit `616a0beedc06904763ac71441b6ef9952c295014`，Actions #76（R1 一輪，8 Job：checks＋UI 三瀏覽器＋cross 三瀏覽器＋彙總）全數成功，牆鐘 5m57s（https://github.com/xyz3861/xyz3861.github.io/actions/runs/50566237042）；Pages 部署成功，線上測試版已核對 v37／快取參數 20261220h／公開五頁 OG 測試版文案／管理員頁無 og 加 noindex。本機 Node 803 通過／0 失敗、ESLint 0、Playwright UI Chromium 83 通過／1 跳過／0 失敗（84 項）。ChatGPT 最終驗收通過（2026-12-20），正式結案及封存，保留上述 Commit，ZIP `測試版_v37.zip` SHA-256 `00d11c4d094e4beb931948a9a1131e083ffd8014eb2597ff2ddb0ba55731b5f5`；不修改程式、不重跑 Actions、不重新打包、不補拍截圖；不改公式、未部署 Rules、未遷移資料、正式版維持 v19、沿用現行 Workflow。下一階段為 Firebase 上線操作文件補正（上線操作文件補正中、待 ChatGPT 最終複核，不自行結案；未授權部署 Rules、建立線上索引、遷移資料、維護窗口或 R4）。長期開發規範新增：需要截圖時，先由 ChatGPT 詢問使用者是否已有截圖或已實際確認，避免重複驗收。更新日誌彈窗與 OCR 僅文件、不提前開發。v08/v01 判讀已接受不再追查。文件為交付同步版：程式與 Commit 一致，ROADMAP/CHANGELOG 本段為推送後同步，ZIP 內文件同此版、與 Commit 內文件僅差本段交付紀錄。

- 功能與介面優化：問題類型改共用下拉展開清單（沿用刷怪共用樣式、深淺色一致）；「請選擇問題類型」僅提示不可選、七分類不變、未選不可送出、舊分類映射保留；鍵盤/aria/觸控完整，外部點擊只關下拉、Esc 最上層優先，568×320 不裁切。
- 功能與介面優化：電腦版（≥900px）側欄永久展開、移除收合箭頭並忽略舊 `shuaguai.sidebar.v1` 收合值；手機（<900px）漢堡/抽屜/56px 手勢/suppressClick 不變，899/900 邊界已驗證。
- 功能與介面優化：測試版公開五頁（目錄＋四計算機）靜態 og:title/og:description/og:url 與 title/meta description，絕對網址逐頁正確、獨立文案並明確標示測試版；管理員三頁不加分享預覽、加 noindex 並移除誤導描述；正式版不動。
- 功能與介面優化：管理員欄位樣式統一、手機排版、回報資訊分行、移除重複標題/提示、浮動按鈕遮擋檢查；問題回報改「新增回報／我的回報」分頁（預設新增、我的回報顯示未讀數、切換保留草稿與 UID+reportId 草稿隔離）。
- 錯誤修復：私人備註讀取失敗/未完成禁止儲存覆蓋且不因重繪自動重試，按重試成功才恢復；新舊備註並存合併保留不遺失。
- 系統效能及安全性改善：文件基準修正（v35 15m05s、v36 第一階段 10m10s、最終 5m45s，3～6 分鐘目標已達成）；v08 無專屬 Commit、v01 對應判讀已接受不再追查。更新日誌彈窗與 OCR 僅文件通過、不實作。不改公式/同步/Rules/資料，正式版 v19 不變，沿用現行 Workflow。

## v36（2026-12-20，效率優化，已驗收、已結案封存）

- 錯誤修復（前置審查四項）：cross Emulator 設定改 fullyParallel:true（workers:1），分片實測 13/12；新增分片非空與覆蓋完整性檢查（空分片或總和不符即失敗）；健檢/快取版本掃描排除 playwright-report-*/test-results-* 報告目錄；三組 Emulator 的 Auth/Firestore/WebSocket/Hub/Logging port 全數明確固定且互不重疊（15 個 port 啟動前檢查唯一）。
- 錯誤修復（第二次審查）：check_shards 四個計數逐一驗證為有效正整數，Playwright 清單指令失敗立即退出；補 dialogue 清單失敗、空數量、零數量與 total 指令失敗異常情境回歸。
- 系統效能及安全性改善：基準量測彙總、npm/Playwright/Emulator 快取、UI workers=2、跨裝置獨立 Emulator 程序/port/專案分片平行（舊新 Rules 隔離）、一次啟動三輪九 Job 與彙總、過時 push 自動取消（手動驗收獨立 group）、Fail-fast 半自動、npm audit 僅報告；不刪測試、dialogue-site 保留三瀏覽器。
- 系統效能及安全性改善（第二階段）：UI 與 cross 拆獨立平行 Job，rounds=3 共 18 個測試 Job＋checks＋彙總；UI 移除 Java/Firebase 初始化，ESLint/npm audit 只執行一次，Node 與 Emulator Rules 維持每輪執行；維持 npm ci＋npm 快取、不直接快取 node_modules；覆蓋不變（UI 84/cross 25/dialogue-site 1 每瀏覽器）。新版 YAML 經獨立審查後已由使用者手動更新（Commit `50eb90273bba6b706fcfcebffb54b00a45006ee1`）；#74 單輪 8 Job 全綠 5m37s（較 #71 縮短 52.1%），#75 三輪十八 Job＋checks＋彙總共 20 Job 全綠 5m45s，達成 3～6 分鐘目標（較 v35 15m05s 縮短 61.9%），覆蓋不變、零額外費用；沿用現行 Workflow，無須更新。
- 驗收結案：ChatGPT 最終審查通過（2026-12-20），最終 Commit `50eb90273bba6b706fcfcebffb54b00a45006ee1`；Actions #75 原始 Run/Jobs JSON 已核對、SHA-256 完全吻合（run75.json `18cb2affbd947f2d27b8cfbfd91aad3153ea99abfe0d94324c8bf932b9c0ab14`、jobs75.json `10305a0fdd02927fd3544c9bce42e246777bc6f6f1fba16c4c13f34d72bda087`），20/20 Job 成功，累計 Job 執行時間 67m47s。效率比較基準：v35 三輪平行驗收 15m05s、v36 第一階段（#72 九 Job）10m10s（縮短 32.6%）、v36 最終（#75 十八測試 Job）5m45s（較 v35 縮短 61.9%、較 #72 縮短 43.4%）。不再進行效率優化、不重跑 Actions、不重新抓取 #75 JSON；正式版維持 v19。

## v35（2026-12-20，封存驗收通過、正式結案）

- 錯誤修復：新舊回報未讀計數夾限與舊回報管理員未讀顯示；已讀同步失敗不吞錯、不假推進；送訊息冪等 clientId 持久化（離線/重載/同時提交不重複）。
- 功能與介面優化：回報排序兩路合併（createdAt+sortAt 去重）、歷史分頁以 51 筆判 hasMore。
- 錯誤修復（獨立驗收三項）：messageSeq=0 首筆未讀歸零；對話草稿依 UID+reportId 隔離，切換不沿用、非當前送出完成不誤清；新舊私人備註並存（新空或不同）合併保留不遺失。
- 系統效能及安全性改善：新 Rules 真實網站 Emulator 整合、permission-denied 明確驗證、私人備註衝突合併保留、遷移備份/還原/回滾方案、Actions 快取優化範本與實際 workflow 備份。

## v34（2026-12-20，封存，獨立驗收通過）

- 新增功能：使用者與管理員雙向問題回報、歷史對話、雙向未讀提示、權限隔離（Rules 草案未部署，舊 Rules 優雅降級）。

## v33（2026-12-19，封存為穩定基準）

- 功能與介面優化：問題回報開啟期間阻擋背景操作；舊分類「登入問題」前端映射至「帳號或登入問題」。
- 錯誤修復：手機橫向 568×320 回報面板頂部裁切。

## v32（2026-12-19，封存，獨立驗收通過）

- 功能與介面優化：浮動按鈕垂直排列間距 12px（手機刷怪「跳轉」在上、「問題回報」在下，safe-area 偏移，底部留白防遮擋）。
- 錯誤修復：手機側欄手勢左緣放寬至 56px（v30 首次導入手勢、左緣原 28px 與 Android 返回手勢衝突，修正隨本版交付）；suppressClick 誤吞漢堡點擊。

## v31（2026-12-19）

- 新增功能：問題類型七項、預設「請選擇問題類型」（僅預設提示、未選不可送出；舊分類「登入問題」映射於 v33）。
- 功能與介面優化：透明遮罩（開啟回報面板時阻擋背景點擊，點外/Esc/再按按鈕收合並保留草稿）；共用下拉樣式（關閉狀態沿用共用樣式，展開清單仍為瀏覽器原生樣式，列 v37 待辦）。

## v30（2026-12-19）

- 新增功能：版本號共用顯示、問題回報收合行為、手機側欄手勢（左緣滑出/滑入、遮罩、方向鎖定）、問題回報紅色警示三角。
- 計算公式與遊戲數據更新：刷怪 27 筆神通倍率完整精度（368 筆核對一致）、萬妖果進度達 100% 才顯示圓滿、軫水蚓增幅 0.8/1.4/1.7。

- 第二次複審兩處文件修正（異常中止統一撤銷本次專用憑證、原始備份與修復前現況備份分離路徑避免覆蓋；docs-only.patch 僅五份 Markdown）已套用，待 ChatGPT 最終複核，不自行結案；短期身分僅評估相容性、限筆試寫待實際資料量確認，兩項程式提案暫不實作、未改程式。

- 八大類第二輪補正（2026-12-20）：無障礙 patch 改真正 unified diff 並獨立副本套用驗證（axe critical 2組→0、serious 8組→0，八頁深淺色重跑）；連結更正 185 項中 175 成功、10 跳過、0 確認失效；問題回報 #pr-btn/#pr-panel/#pr-overlay 補測 33/33；弱網/記憶體/未使用分析/星痕寵物公式/軫水蚓/fast-check/WebKit 補足（Emulator 本機與 npm audit 本機仍失敗、證據保留）；正式 feedback 集合方案未定列 P0 發布阻斷七項；手機效能最佳化候選中位數目錄 82→96、刷怪 77→92、萬妖果 80→94（本機條件）。僅離線副本、未改封存基準/正式版、未推送/部署/遷移/R4，停等 ChatGPT 再次獨立複審，不自行結案。返回正式版入口及管理員排序保留下一階段介面調整。

- 八大類離線整合封存與下一階段規劃（2026-12-20）：第三輪整合驗收通過、離線候選封存（ZIP SHA-256 3a80c794c9993ae5ee192d9172d2065b379a05a14f65a2f533e7833e425990e5、integrated.patch 9d309ec505b68c77fc1fa267fc5a37f7ee465387dfe6cc1cad02ef3c3cdedad3，雜湊核對一致、未重跑完整檢測）。整合 patch 直接套用會改正式共用 bg.css 並新增根層 bg.jpg/bg-mobile.jpg，故另製測試版資源隔離方案：bg 三檔搬至測試版專屬路徑、測試八頁 href 少一層、快取版號 20261220i，isolated.patch（13 檔、全在測試版下）獨立副本套用驗證通過、正式 17 檔雜湊不變、回滾驗證通過。正式 feedback 七項 P0 維持發布阻斷，離線方案完成（Rules 差異、格式相容、原地回填推薦、凍結備份回滾、正式索引 email ASC+sortAt DESC、腳本適配、共存發布順序、Emulator 27 案例計畫），不實作不部署。人工判定清單（無障礙 incomplete、登入後功能、實機/螢幕閱讀器/截圖/Esc 規格）全部未判定、不得視為通過，截圖先詢問使用者是否已有。返回正式版入口及管理員排序保留下一階段介面調整。僅離線，未推送/部署/改正式版/R4，停等 ChatGPT 獨立複審。

- 2026-12-20 正式 feedback 離線開發：正式候選/凍結 Rules 草案與遷移腳本離線候選完成（模擬 48/48、靜態檢查 45/45，Emulator 本機 http2 限制未實跑），兩處矛盾（解凍順序、索引判準）已統一，七項 P0 維持發布阻斷，停等 ChatGPT 複審；未部署、未操作線上、正式版 v19 不變。返回正式版入口與管理員排序保留下一階段介面調整。

- 2026-12-20 Emulator CI 路徑統一補正：正式 feedback 測試、preflight、兩份 Rules 草案與 firebase-formal.json 五檔同放 tests/emulator/（交付包 rules/emulator/），測試改 __dirname 同目錄讀取，不再透過上層目錄；新增執行前路徑及雜湊檢查，離線 CI 目錄模擬 7/7、static-check 45/45、npm test 54/54。Emulator 125 項仍未實跑維持未驗證，七項 P0 維持發布阻斷，未推送/部署/啟動 Actions/R4。

- 2026-12-20 正式 feedback R3 結案封存：ChatGPT 最終獨立驗收通過，正式 feedback R3 驗證准予結案封存，P0-1（Rules 候選定版及 Emulator 三輪驗證）解除阻斷。證據：Commit `b89e2159d2addb96548a967c4186d342efcbb14c`；單輪 Actions #82（run 50621536426）success 5m59s、8/8 Job、Emulator 第四段 125/125/0、watchdog code=0 11.1s；三輪 Actions #83（run 50624737013，workflow_dispatch rounds=3）20/20 Job 全 success、牆鐘 5m46s、每輪 125/125/0 合計 375 項、watchdog code=0（11.2s/11.9s/13.4s）；三輪驗證交付 ZIP SHA-256 `f7c2cb5fa02ef39f064f6b3c1b6c9f0be16500067d5d41378231395e741c9c1b`，#82/#83 完整原始 log、JSON、watchdog 紀錄保留於該 ZIP。不重跑 Actions。其餘六項 P0（P0-2～P0-7）維持發布阻斷，分類與執行順序見《剩餘六項P0整理報告》。未部署 Rules、未建立索引、未遷移資料、未修改正式版 v19，等待 ChatGPT 審查下一階段。返回正式版入口與管理員排序保留下一階段介面調整，未實作。

- 2026-12-20 A 類離線準備（等待電腦端核對期間平行完成）：剩餘六項 P0 中不依賴線上資料/使用者決策/額外授權部分已備妥——P0-5 判讀表與差異模板、P0-3 索引建立指引與驗證清單、P0-2 盤點計畫/A5-U4 判定表/預演判讀、P0-4 腳本定版雜湊核對（候選未漂移）與 dry-run 清單、P0-6 備份還原演練計畫與路徑分離檢查表、P0-7 窗口 runbook/go-no-go/雙帳號/回滾清單；B-018～B-026 離線評估完成（Smoke/OG 草案、通知巡檢、deprecation、工具評估等，僅評估不執行）。既有證據沿用不重跑；未推送、未啟動 Actions、未建金鑰/索引、未部署 Rules、未讀寫線上資料、未改正式版 v19。六項 P0 維持阻斷，待使用者電腦端三項唯讀核對與 ChatGPT 獨立驗收。
- 2026-12-20 A 類離線準備複審三項補正（僅文件）：備份時機區分遷移前原始備份與修復前現況備份，回填後修復必須重新取得當下現況備份（新路徑/manifest/preview token），不得沿用回填前備份；P0-7 驗收改管理員/一般帳號 A/一般帳號 B 三身分矩陣（隔離/越權 permission-denied、私人備註、未讀、重新開啟、墓碑刪除、清理）；正式 v19 相容性核對（v19 三欄位建立在候選 Rules 下被拒、讀取相容、管理員覆寫 reply/直接刪除被拒、其他集合不變），切換順序定為公告→凍結→備份→回填→殘留零→發布正式新版＋部署確認→部署候選 Rules→三身分驗收→索引確認→解除公告，禁止先部署 Rules 後發布新版，legacy shim 須重新 R3 預設不加；授權驗收寫入與禁止正式資料寫入明確區分。未重跑 Actions、未推送、未操作 Firebase、未改正式版 v19，六項 P0 維持阻斷，待 ChatGPT 最終複審。
- 2026-12-20 文件一致性最後修正（僅文件）：P0-7 維護窗口時間軸與相容性切換方案統一——殘留零/check-unfreeze 後先發布正式新版並確認部署完成＋快取確認，才部署候選 Rules 解凍，驗收統一三身分（管理員/一般帳號 A/一般帳號 B）；剩餘六項P0整理報告及現行操作指引（P0-3 指引、A類總報告、ROADMAP/MIGRATION 現行順序）雙帳號統一三身分，歷史紀錄保留原貌；授權遷移寫入（窗口內凍結後 R4 授權、定版腳本 allowlist＋preview token＋備份齊全、計畫明列欄位級、不改原文/email/createdAt、不刪真實回報）與禁止修改真實回報界線明確區分。未重跑 Actions、未推送、未操作 Firebase、未改正式版 v19，六項 P0 維持阻斷，待 ChatGPT 最終確認。
- 2026-12-20 最後兩項修正（僅文件）：檔案清單與雜湊排除清單本身重新產生，解壓後逐檔 SHA-256 驗證全數相符；P0-7 禁止寫入段明確排除前文明列且取得 R4 授權的欄位級遷移寫入，維護公告發布/恢復例外與授權寫入段統一，全文同類表述一併統一、歷史紀錄保留原貌。未重跑 Actions、未推送、未操作 Firebase、未改正式版 v19，六項 P0 維持阻斷，待 ChatGPT 最終確認。
- 2026-12-20 A 類離線準備結案封存：ChatGPT 最終獨立複審通過，A 類離線準備正式結案封存（追蹤表 T-024～T-027）。驗收依據保留：最終交付 ZIP《最後兩項修正最終交付.zip》SHA-256 `8a7ea09fddfc5844d71a936a91f49286e124938ec6a3443bc26c47c3a491f2cc`（105,724 bytes、19 檔），檔案清單排除自身、逐檔驗證 18 OK／0 FAIL。不重新打包、不重跑 Actions、不推送、不新增工作。六項 P0（P0-2～P0-7）維持發布阻斷，正式版維持 v19；暫停後續操作，等待使用者完成 P0-5 電腦端三項唯讀核對（線上 Rules SHA-256、IAM 完整角色、配額週期起訖/時區），再交 ChatGPT 審查下一階段。
- 2026-12-20 P0-5 電腦端三項唯讀核對完成（使用者 21:53 回報）：線上 Rules SHA-256 `a771ef8031d9f38627ec07aec284fced7557484bb7891c84e4189fd4d41d7bd6`，與 v27 基準 `e2da00d0…` 僅差 Windows CRLF 換行、內容逐字相同（ChatGPT 獨立重算＋Muse 本機基準轉 CRLF 重算雙重驗證，登錄等價雜湊對，diff 為零）；IAM 擁有者 1 人（本人）、Firebase Admin SDK 服務帳號 1 個（服務帳戶憑證建立者/Firebase 驗證管理員/Firebase Admin SDK Administrator 服務代理）、Google 系統服務代理 3 個、無陌生使用者、使用者管理金鑰 0；配額週期 12/20～12/21（21:51 台灣時間），讀剩 48,428、寫剩 19,924、刪除未顯示，重置約太平洋午夜＝台灣約 16:00（主控台時區文字未取得）。判讀、風險、待確認與解除建議（建議解除附殘留註記）見《P0-5-核對結果整理與解除建議.md》；P0-5 維持阻斷至 ChatGPT 最終審查通過，不自行解除；未建索引、未改 IAM、未部署 Rules、未操作線上資料，正式版 v19，其餘五項 P0 維持阻斷。

- 2026-12-20 P0-5 解除：ChatGPT 最終獨立審查通過，准予解除 P0-5（線上 Rules diff 核對完成，僅 CRLF 差異）；四項殘留註記（刪除數未顯示、主控台時區文字未取得、索引本輪未複查、服務帳號完整名稱未回報）保留納入 P0-3/P0-7 窗口前上線前檢查。剩餘 P0-2、P0-3、P0-4、P0-6、P0-7 維持發布阻斷，正式版 v19；下一階段優先 P0-3 正式複合索引（僅指引，待確認後使用者親自操作）。
- 2026-12-20 P0-3 解除：正式複合索引已建立啟用，ChatGPT 核對 Firebase 主控台截圖驗收通過（確認時間 2026/12/20 22:05 台灣時間；集合 `feedback`，欄位 email ASC、sortAt DESC、__name__ DESC，查詢範圍 Collection，狀態已啟用）。實際查詢驗證保留至三身分驗收。剩餘 P0-2、P0-4、P0-6、P0-7 維持發布阻斷，正式版 v19；下一步 P0-2/P0-4/P0-6 方案（免長效金鑰優先）待 ChatGPT 審查，未建立金鑰、未改 IAM、未讀寫線上資料、未部署 Rules。

- 2026-12-20 身分方案補正（離線檢查與操作方案，待 ChatGPT 審查）：優先專用服務帳號 impersonation 避免 Owner 直接執行；core.js 第 249 行起憑證守衛與 impersonated ADC 部分相容（SDK 支援、守衛未驗型別/帳號且未設 env 會拒絕），必要修改差異僅離線候選未推送；先唯讀角色（datastore.viewer）、寫入角色 R4 另行授權；最小讀取驗證 1 讀不做全量 inventory；維持 Spark 不綁卡。未改 IAM、未建金鑰、未登入線上、未讀寫 Firebase、未部署、未推送；P0-2/P0-4/P0-6/P0-7 維持阻斷。

- 2026-12-20 身分方案複審八項離線補正完成（T-031，待 ChatGPT 再次獨立複審）：core.js 憑證守衛強制非空物件與完整必要欄位、impersonation URL 嚴格解析、最小唯讀驗證腳本（feedback-test limit(1)，不輸出內容/ID）、正負向測試 55/55 與模擬全套全綠、diff 標準 -p1 可套用；未建服務帳號、未改 IAM、未登入 ADC、未讀寫線上、未推送；P0-2/P0-4/P0-6/P0-7 維持阻斷，正式版 v19。

- 2026-12-20 正式回報零資料上線方案評估（T-032，待 ChatGPT 審查）：使用者確認 v19 管理員頁「目前沒有回饋」、先前主控台未顯示 feedback 集合，評估以主控台唯讀核對（窗口前＋凍結後兩次）確認 feedback/feedback-deleted 及孤立子集合為空後，省略回填/A5-U4/盤點程式/備份還原/allowlist 腳本執行/服務帳號與 IAM/Node 與 gcloud 安裝，保留 R3 證據、維護公告、凍結、正式新版先行切換、候選 Rules 解凍、三身分驗收與回滾；發現任何資料或核對不確定立即停止簡化恢復完整方案。僅離線方案未執行線上操作；P0-2/P0-4/P0-6/P0-7 維持阻斷，正式版 v19。

- 2026-12-20 身分方案複審兩項離線補正（T-033，開發完成待再次複審）：formal-collection/simulate 恢復 mkdtemp、diff 套用後五檔 SHA 逐檔一致；verify-identity-readonly 與 core 守衛載入 SDK 前拒絕 FIRESTORE_EMULATOR_HOST，identity-guard 57/57。零資料方案優先，未登入 ADC/未改 IAM/未讀寫線上/未推送，P0-2/P0-4/P0-6/P0-7 維持阻斷，正式版 v19。

- 2026-12-20 零資料方案三項文件補正（T-034，開發完成待 ChatGPT 最終複審）：補 REST API showMissing=true 唯讀核對（OAuth scope 與主控台登入差異如實說明、APIs Explorer 瀏覽器方式未實測、非 200 不得判讀為空）、凍結生效確認（Publish 紀錄、等待滿 10 分鐘、Playground 模擬驗證後才第二次零資料核對）、回滾安全三情境（解凍後已有新回報禁止直接恢復 v27，須重新凍結、保全資料、重新審查）；確認零資料前回填/遷移備份不得列不適用。僅文件，未重跑 Actions、未改程式、未操作線上；P0-2/P0-4/P0-6/P0-7 維持阻斷，正式版 v19。

- 2026-12-20 零資料方案原則同意（T-034 文件補正驗收通過、T-033 身分方案離線驗收通過保留備援）：第 6 節「失敗即回滾 v27」舊敘述已統一三情境回滾規範；同意進入第一次零資料唯讀核對，APIs Explorer 未實測，授權或查詢失敗即停止、不得判定為空；部署前核對包（凍結 Rules `75f2c667…`、候選 Rules `17428977…`、正式發布候選待確認項）已準備。不重新打包、不重跑 Actions、未部署 Rules、未改 IAM、未發布正式版；P0-2/P0-4/P0-6/P0-7 維持阻斷，正式版 v19，本地未推送。

- 2026-12-20 正式發布候選包離線整合完成（v37＋八大類整合候選＋資源隔離正式側，測試→正式移植：集合/欄位/key/OG/快取 20261220j/前往測試版入口，版本提案 v38）；離線靜態檢查通過，未推送/未部署，待 ChatGPT 獨立驗收；P0-2/P0-4/P0-6/P0-7 維持阻斷，正式版 v19。

- 2026-12-20 正式發布候選技術決策定案：正式版 v38、保留 bg.jpg/bg-mobile.jpg、原子提交評估 Git Data API、正式/測試背景隔離完整實作（離線候選）、返回入口排序留下一版本、R4 涵蓋正式候選樹（離線回歸 39/39）、公告定版「網站維護中：問題回報功能升級，維護期間暫停送出回報，其他功能照常使用。」、窗口暫定 02:00–04:00 待確認；沿用現行 Workflow。P0-2/P0-4/P0-6 條件式不適用待第二次零資料核對，P0-7 未解除，正式版 v19。

- 2026-12-20 正式候選複審九項補正：原 39/39 更正標示為靜態檢查（非功能回歸）；移除 ||true 無效斷言、OG 逐頁解析、集合 feedback/users/shares 補齊；新增功能回歸（Playwright 實際操作候選樹：星痕/萬妖果實際計算、既有資料還原、guest 帳號隔離、preset 交易 rollback）10/10、靜態 62/62、語法 9/9，tests/run-r4.sh 可執行整合；原子提交確認 connector 不支援 binary，改使用者本機 git 單一 commit 方案；候選樹 manifest 逐檔雜湊綁定。待獨立複審，P0-2/P0-4/P0-6/P0-7 維持阻斷，正式版 v19，未推送/未部署。

- 2026-12-20 正式候選剩餘補正（T-039）：刷怪/寵物/萬妖果精確斷言功能 15/15、完整 R4 七階段、雜湊 32 檔、Cloud Shell 單一 commit、演練 PASS；Emulator 隔離 14 項本地未執行（http2 500）列 CI，完整回歸與三輪待 CI，不標通過。P0-2/P0-4/P0-6 待第二次零資料核對，P0-7 窗口待確認。

## 2026-12-20 Windows 本機 Git 發布方式定案
- 使用者環境確認：Windows 10、Git 2.44.0.windows.1、GCM 2.4.1、本機儲存庫 C:\Users\user\yinian-release、main 乾淨、HEAD b89e2159d2addb96548a967c4186d342efcbb14c、GitHub 重新授權成功、push --dry-run 成功。
- 正式發布改採 Windows 本機 Git 單一 commit；Cloud Shell 發布方案退役（零資料 REST 核對不受影響）；不採用 GitHub 網頁分批上傳備援。
- PowerShell 發布演練工具已交付（獨立分支、32 檔雜湊、允許清單守衛、binary 確認、單一 commit、revert/reset 回滾、全程不推送）；演練結果待使用者本機執行回報，未執行不標通過。
- P0-2/P0-4/P0-6 待凍結後第二次零資料核對，P0-7 窗口待確認；未授權推送/發布/部署 Rules/改 IAM。

- 2026-12-20 Windows 演練工具四項補正：revert 後 write-tree 與原始 HEAD tree 完整比對（差異 FAIL 保留現場、不 reset 掩蓋）、清單與工具內封存核准版本比對、commit 32 檔 blob 內容雜湊驗證、負向測試等價邏輯 6/6；腳本待使用者本機實跑，未推送/未發布。

- 2026-12-20 Windows 演練實機 FAIL 編碼修正：根因 PowerShell 5.1 以 OEM 碼頁（Big5）解碼 git UTF-8 中文路徑輸出；修正為主控台 UTF-8、git 位元組擷取明確 UTF-8 解碼、路徑清單全 `-z` NUL 分隔、pathspec-file-nul、ls-tree OID 讀 blob，守衛未放寬；等價回歸測試通過，PowerShell 本體待使用者本機實跑，未推送/未發布。失敗分支 rehearsal/v38-20261220-231330 提供 stash 安全清理指令。

- 2026-12-20 Windows 本機 Git 發布演練實機驗收 PASS（ChatGPT 核對，封存）：32 檔 commit blob SHA-256 全數相符、實際變更 27 檔（+1215/-448）、revert 後 tree 與原始 HEAD tree 完全一致、恢復 b89e2159d2addb96548a967c4186d342efcbb14c 工作目錄乾淨、演練分支刪除、全程未推送未發布。T-040/T-041/T-042 完成封存，不重跑、不補截圖。正式發布採 Windows 本機 Git 單一 commit，Workflow 沿用現行。剩餘阻擋：P0-2/P0-4/P0-6 待凍結後第二次零資料核對正式解除、P0-7 窗口時間待使用者確認、Emulator 14 項/既有完整回歸/三輪 CI 未執行、B-025 文件同步推送待授權。未經批准不推送正式版、不部署 Rules。

- 2026-12-20 發布前準備整理：隔離驗證分支提前 CI 方案（push 僅 main 觸發、workflow_dispatch 選驗證分支 rounds=3、Pages 來源 main 待目視確認）、tree hash 一致性核對、凍結/候選 Rules 全文與雜湊、維護公告定版、三身分驗收流程、發布當天 CMD/Cloud Shell 指令清單、零資料分支與三階段清單；新增 T-043。未推送/未發布/未部署，P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認。

- 2026-12-20 隔離驗證分支一鍵準備工具：Windows PowerShell 腳本自動建立 verify/v38-ci（候選 commit 與 CI 測試 commit 分開、UTF-8/NUL/封存核准雜湊守衛、遠端 main HEAD 防漂移、Workflow/Pages 守衛、預設不推送、-Push 須授權）；Emulator 14 項與正式候選回歸（static 62/functional 15）串入 run.sh 第五/六段，log 關鍵字與 JSON 驗收，不得只看 20 Job 全綠；GitHub Pages 已由使用者確認 Deploy from a branch、main、/(root)，不必再截圖；第二次零資料指令補 HTTP 狀態碼/錯誤處理/unset TOKEN；發布前遠端 main 核對；過時候選範圍未定敘述已修正。新增 T-044。未推送/未發布/未部署，P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認。
- 2026-12-20 深夜離線剩餘工作一次整理：隔離工具拆 Create/Push 兩模式（Push 只核對既有兩 commit/tree/父節點/32+7 雜湊/遠端 main，固定 refspec 禁止 main，全部 Workflow 檢查），流程負向測試等價實跑 10/10（PS 本體未實跑）；CI 覆蓋、回滾三情境、Rules 全文雜湊一致性核對；新增發布當天一鍵工具（Preflight/PublishMain/RollbackMain，確認字串守衛）；待使用者事項集中清單。未推送/未部署/未發布，P0-2/P0-4/P0-6/P0-7 維持阻斷，Emulator 14 與三輪 CI 待執行。新增 T-045。
- 2026-12-21 發布當天工具三項補正：發布工具強制綁定三輪 CI 核准紀錄（approved/ci-approved-record.json，candidate/CI commit、tree、baseline、manifest 雜湊、runId、rounds=3、success，缺失或不符拒絕，32+7 blob 雜湊核對）；RollbackMain 改保留歷史 revert（write-tree 與 v19 基準一致才 commit 一般推送）；指令清單統一 -Mode Create/Push 與 -Stage 操作，舊參數/占位符清除現行指引。負向等價測試 21/21（PS 本體未實跑）。新增 T-046。未推送/未部署/未發布，P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認。

- 2026-12-21 CI 核准驗證強化＋能力盤點：發布工具不再信任本機 JSON——Preflight/PublishMain/RollbackMain 向 GitHub REST API（公開 repo 免 token）核對 run ID、head_sha=ciCommit、head_branch=verify/v38-ci、event=workflow_dispatch、workflow 路徑、run_attempt、20 Job 名稱集合全 success、每輪 cross chromium Emulator 步驟 success（skipped=未執行拒絕）；API 無法連線 fail-closed。選填 -CiLogDir 解析 125/14/62/15 JSON 各至少 3 次（log 下載需登入，人工下載或 Muse 協助核對）。新增變更範圍守衛（候選變更⊆32 允許清單、CI commit 恰 7 檔）與 CI commit 中候選 32 檔 manifest 一致核對。核准紀錄 schema v2（新增 ciRunAttempt/ciWorkflowPath/ciHeadBranch/ciEvent，v1 停用）。負向等價測試 15/15（錯誤 run ID/commit、未執行、候選竄改、超範圍；PS 本體未實跑）。能力盤點：create_branch 有、binary 提交無（push_files 僅 UTF-8）、完整推送隔離分支無、workflow_dispatch 無（connector 無 Actions 工具）；最少人工方案＝2 條指令＋1 次網頁 Run。新增 T-047。未推送/未部署/未發布，P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認。
- 2026-12-21 CI log 綁定與回滾離線守衛最後補正：-CiLogDir 對 Preflight/PublishMain 改必填（不得選填），目錄須含 ci-log-manifest.json（範本 approved/ci-log-manifest.template.json）與恰 3 個 log，逐檔綁定 run ID/attempt/round/job ID（檔名 run-<runId>-attempt-<attempt>-round-<r>-job-<jobId>.log、manifest 雜湊、三輪雜湊/job/round 不得重複），逐輪核對 125/14/62/15 JSON 各恰 1 次與段落標題，禁止合併所有 log 計算字串次數；Job API 改指定 attempt 端點 /actions/runs/{id}/attempts/{attempt}/jobs，API job ID 須與核准紀錄 ciCrossChromiumJobIds 一致。核准紀錄升 schema v3（新增 baselineTree、ciCrossChromiumJobIds，v2 停用）。RollbackMain 改獨立本機核准紀錄＋tree/manifest 安全守衛（Assert-LocalBinding：baselineTree/candidate/CI tree、父節點、32+7 blob、變更範圍），不呼叫 GitHub API、不需 CiLogDir，API 無法連線仍可緊急回滾；Preflight/PublishMain 維持 API fail-closed。負向等價測試 tests/ci-log-binding-negative.py 23/23（log 缺失、重複 log、round/job/run/attempt 綁定錯誤、attempt 端點靜態檢查、API 離線回滾可用但發布拒絕；PS 本體未實跑）。新增 T-048。剩餘人工事項集中清單見離線剩餘工作總整理第 6 節。未推送/未部署/未發布，P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認。

- 2026-12-21 離線補正驗收通過封存：ChatGPT 獨立重跑 38/38 測試通過，ZIP《CIlog綁定與回滾離線守衛交付.zip》SHA-256 fcc22a43368cf67e8ad705f48f81981556488a6b1eca3412923a80101b320b5f 為封存版，不重跑、不再增加功能。發布指令清單舊版 schema v2／CiLogDir 選填／回滾依賴 API 描述已標註已淘汰方案，現行僅 schema v3、CiLogDir 必填逐輪綁定、回滾本機離線守衛。下一階段隔離分支三輪 CI，最少人工方案見《最少人工操作方案.md》。未推送/未部署/未發布，P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認，正式版 v19。

- 2026-12-21 工具修正（未發布）：隔離驗證分支 Create 實機 FAIL 根因為 blob 快取鍵使用可變 HEAD（CI commit 沿用候選 map）；改 commit SHA 快取鍵並新增 VerifyExisting 續接核對模式，既有分支與兩 commit 直接續接，不刪分支、不重建。回歸等價測試 11/11。未推送、正式版 v19 不變。

- 2026-12-21（T-050）：VerifyExisting 實機 Char.Split 型別錯誤全面修正——Get-CommitInfo 單筆解包索引根因、兩工具逐處型別安全化、錯誤診斷行號/堆疊；PowerShell 7.4.6 實跑型別測試 24/24 與 Create/VerifyExisting/Push E2E 全 PASS（非 Windows PowerShell 5.1，差異已揭露，5.1 待續接實跑）。保留兩 commit、不刪分支、未推送/未發布，P0 維持阻斷。詳見 ACCEPTANCE_TRACKER T-050。

- 2026-12-21（T-051）：驗證工具改獨立版 `verify-tool-v3/VerifyBranch-v3.ps1`（v3，SHA-256 `a0cab2b3ec16157c1e8af1c45fba95c0bf1f26209da67b3560eb3590f8e11c91`）＋一鍵 `RUN-VerifyExisting-v3.cmd`（雜湊核對後執行 VerifyExisting），不覆蓋舊 `yinian-verify-tool`；啟動顯示版本/雜湊/路徑/PS 版本。PS 5.1 僅靜態相容檢查、實跑 pwsh 7.4.6 已揭露，待 5.1 實機。未推送/未發布，P0 維持阻斷。

## v3 實機驗收封存（2026-12-21）

- Windows PowerShell 5.1 實機 VerifyExisting 驗收通過，exit code 0，全部安全守衛通過。
- 候選 commit：`7f632065b93a9555611fe7dea836342eff41048f`
- 候選 tree：`de84e37e7a6b1cd4f78958eaf03ffb969a6ddabe`
- CI commit：`cdb18a6fc43bc3468928628c327ff5f48d85983c`
- CI tree：`111d6487d83574c89c4812543f72eed7ec91c9a2`
- 工具：`VerifyBranch-v3.ps1` v3，SHA-256 `a0cab2b3ec16157c1e8af1c45fba95c0bf1f26209da67b3560eb3590f8e11c91`，腳本不修改。
- T-049／T-050／T-051 完成封存，不重跑 VerifyExisting、不重建 commit。
- 下一階段：授權後以 `RUN-Push-v3.cmd` 推送隔離分支 `verify/v38-ci`（不推送 main），接著 Actions 三輪 CI。
- 未推送、未部署 Rules、未發布正式版；P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認。

- 2026-12-21 三輪 CI Run 50658430361（#84，attempt 1，verify/v38-ci，cdb18a6f）FAIL：20 Job 16 成功、cross chromium 三輪 Emulator 步驟確定性失敗＋彙總失敗，牆鐘 5m40s。根因：新增 formal-env-isolation.test.js feedback 建立欄位不符候選 Rules（15 欄 vs 允許 9 欄、sortAt 固定值 vs request.time），CI 測試檔 bug，非候選/Rules bug；static/functional 未執行、逐輪計數未核對（log 下載 403 需管理員、artifacts 0），不產核准 JSON。main 未變更 b89e2159、正式版 v19。修正方案：僅修該測試檔九欄+serverTimestamp，新 CI commit 疊加、候選不動，授權後重跑。新增 T-053。
| T-053 | 正式發布 | 三輪 CI Run 50658430361 驗收與根因（隔離測試 feedback 欄位修正方案） | 進行中（CI FAIL，待授權修正重跑；不標通過） | 三輪CI驗收報告-Run50658430361.md | 公開 API run/jobs/annotations、compare 變更範圍 | 候選不動；P0 維持阻斷 |
- 2026-12-21 三輪 CI Run 50661795175（#85，attempt 1，verify/v38-ci，aa961e89）success：20/20 Job 全綠、牆鐘 5m57s、cross chromium 三輪 Emulator 步驟 success；原始 log 403 無法直接核計數，CiLogDir 綁定待 log 取得。schema v4 核准 JSON 已產出，main 未變更 b89e2159、正式版 v19。

- 2026-12-21：Actions 連接器一次性授權準備完成，原始 log 待授權後由 Muse 取得核對；正式發布驗收未標全部通過。

- 2026-12-21 Actions 連接器已授權，Run 50661795175（#85）三輪 cross chromium 原始 log 已由 Muse 經 custom.github-actions 取得並逐輪核對：每輪 formal-feedback 125/125/0、emulator-formal 14/14/0、static 62/62、functional 15/15 計數 JSON 主行各恰 1 次（formal-feedback 另 1 次為 watchdog 回顯，不重複計）。log manifest SHA-256 `48561416e5baef420a11015f1b7f0f0c4bc79fe6b6ef3380b1ea3f0d014c0a34`，三檔雜湊綁定 run/attempt/round/job。完整核准資料（schema v4＋ciLogManifestSha256＋逐輪計數）已建立。main 未變更 b89e2159、正式版 v19，未發布、未部署 Rules。T-053/T-054 完成；P0-2/P0-4/P0-6 待第二次零資料核對、P0-7 窗口待確認，正式發布仍待授權。

- 2026-12-21 三輪 CI 原始 log ChatGPT 獨立複審通過封存：ZIP/19 清單檔/三 log 雜湊/核准 JSON 綁定相符，648 次指定測試全過，不重跑。正式發布最後準備完成（第二次零資料指令含 HTTP/unset TOKEN、公告/Rules 雜湊重算、備份/回滾、發布工具相容性等價驗證、三身分準備、人工清單集中）；僅發布前準備，未授權正式發布/部署 Rules/改正式資料/啟動維護。P0-2/P0-4/P0-6 待第二次零資料、P0-7 待窗口確認，main b89e2159 正式版 v19。新增 T-055。
| T-055 | 正式發布 | CI 封存＋最後準備（零資料/Rules/備份回滾/工具相容性/三身分/人工清單） | 完成（待授權發布） | 正式發布最後準備與人工清單.md、發布工具相容性驗證.md | 相容性等價驗證、遠端 API 核對 | 發布/Rules 部署須授權；P0 維持阻斷 |

- 2026-12-21 正式發布前收尾（T-056）：文件統一 schema v4（v2/v3、CiLogDir 選填、CI 未執行、舊授權能力標註已淘汰/取代）、Preflight 雙擊啟動器、Pages 部署/版本/快取核對後才解凍守衛、第二次零資料涵蓋孤立子集合與缺失父文件、三身分驗收補強、回滾備份確認隨包、人工清單含耗時。不重跑 CI、不改候選、未發布、未部署 Rules；P0-2/4/6 待第二次零資料、P0-7 待窗口確認。

- 2026-12-21 最後兩項補正（T-057）：RUN-Preflight.cmd 改系統管理員身分啟動（沿用 v3 已驗證方式，net session 檢查＋腳本雜湊核對，不放寬 Git 全域 safe.directory；啟動器 v2 SHA-256 7b8b6ded…）；第二次零資料核對改父路徑限定列舉＋完整分頁（正式 feedback/feedback-deleted 與測試 feedback-test/feedback-test-deleted 區分，全資料庫 collection group 查詢淘汰），隨包 `第二次零資料核對.sh`，離線模擬測試 PASS/FAIL 情境皆正確。僅工具與文件，不改候選、不重跑 CI、未發布、未部署 Rules；正式發布仍須另行授權，P0-2/4/6 待第二次零資料、P0-7 待窗口確認。

- 2026-12-21 Windows PowerShell 5.1 實機 Preflight 驗收通過封存（T-058）：EXIT CODE 0，三輪原始 log 綁定及所有雜湊核對成功（ci-log-manifest 已統一工具規格 schemaVersion=1、ciRunId/ciRunAttempt/entries[]，新 manifest SHA-256 `1766d92b…`，核准紀錄 ciLogManifestSha256 同步；formal-feedback 主結果行計數修正 watchdog 回顯誤判）。修正版 ZIP《Preflight修正版v3交付.zip》SHA-256 `04f3f51395c064f87edbe17a03a8722a93a69a5ed8a7d9e6c4a23ab2d74ae86a`，獨立資料夾 `yinian-preflight-v3/`、管理員啟動 `RUN-Preflight-v3.cmd`。本機 verify/v38-ci 已 fast-forward 同步至 CI 核准 aa961e89bfde15833277a7e11f4e557e951f5f00。不重跑已封存 CI/演練、不新增功能；未推送 main、未部署 Rules、未發布正式版，正式 main 推送及 Rules 部署仍須對應授權。剩餘：P0-2/P0-4/P0-6 待凍結後第二次零資料核對、P0-7 窗口確認，進入正式發布準備依序執行。
| T-058 | 正式發布 | Preflight 修正版 v3（ci-log-manifest 規格統一、主結果行計數）＋PS 5.1 實機驗收封存 | 完成封存（EXIT 0；待正式發布授權） | yinian-preflight-v3/RUN-Preflight-v3.cmd、approved/、ci-logs/ | 實際資料 E2E pwsh 7.4.6 EXIT 0＋Windows PS 5.1 實機 EXIT 0 | 發布/Rules 部署須授權；P0-2/4/6、P0-7 維持 |

- 2026-12-21 v38 正式發布結案（T-060）：維護窗口延長至 06:00，流程於窗口內完成。公告先保存原文後改維護文案；凍結 Rules 部署並以一般帳號送出失敗驗證生效；第二次零資料核對修正版 Cloud Shell 重跑 PASS，P0-2/P0-4/P0-6 結案、P0 全解除；使用者授權 PublishMain 推送 main `7f632065b93a9555611fe7dea836342eff41048f`，Pages 部署、版本徽章 v38、快取 `?v=20261220j`、背景隔離與四計算機核對通過；使用者授權部署候選 Rules 解凍；三身分正式環境驗收通過（A 送出、管理員回覆＋私人備註 A 不可見、B 看不到 A 回報、A 未讀回覆、管理員刪除測試回報）；公告恢復原文「27710 招生中！乾坤、天下、八荒皆第一，歡迎有志之士加入！有意者請聯絡副宗主。」並經 Firestore 公開 REST 核對（updateTime 2026-12-20T20:10:10Z），正式站 shared/version.js 核對 V='v38'。正式版現為 v38。
| T-060 | 正式發布 | v38 正式發布全流程結案 | 完成封存 | main 7f632065、候選 Rules、公告 | 第二次零資料 PASS、Pages/版本/快取核對、三身分驗收、公告 REST 核對 | P0 全解除；文件同步另行授權 |

- 2026-12-21 v39 規劃交付（T-061）：更新日誌與彈窗、返回正式版入口移位、管理員排序統一、介面需求盤點，OCR 第二優先；僅方案，暫不開發不推送不改 Rules，正式版維持 v38。ZIP 起設定 UTF-8 中文檔名標記。

- 2026-12-21 v39 最終規劃定案（方案 B 日誌、寵物、排序六項、Esc 逐層；僅規劃與離線 Rules 草案，未開發未推送未部署，正式維持 v38）。詳方案第 22 節。

- 2026-12-21 v39 B-011 補正（方案第 23 節，T-075）：八項審查補正與完整離線整合 Rules 草案，僅規劃未開發未部署。

- 2026-12-21 v39 B-011 最終複審三項補正（方案第 24 節，T-076）：僅規劃與離線 Rules 草案，未開發未部署，正式維持 v38。

- 2026-12-21 v39 B-011 最終複審兩項補正（方案第 25 節，T-077）：僅規劃與離線 Rules 草案註解，未開發未部署，正式維持 v38。

- 2026-12-21 v39.1 備份完整性補正（T-092）：validateBackup 重算 fingerprint(data) 與 beforeFingerprint 比對、完整性標籤綁定 afterFingerprint，竄改（含 settings=null 保留指紋）一律拒絕且 force 不得繞過；寫入改 update 整體取代頂層欄位避免巢狀 settings 殘留；目的端無法辨識方案中止匯入/還原；指紋強化（舊備份相容）。離線開發，未推送、未部署 Rules、未改線上資料。

- 2026-12-21 v39.1 Run #92 離線修正（T-093）：根因分類——(1) 測試隔離缺陷：一般 UI 測試連線上 Firebase，線上更新日誌發布後訪客進站彈窗非同步覆蓋頁面，攔截特殊名稱/改名/拖曳/寵物複製/activePresetId/側欄手勢（log 明載 changelog-overlay intercepts pointer events）；新增 tests/isolate-online.js 阻擋 gstatic 並預設已讀，假 Firebase 測試後註冊 route 優先，日誌專屬測試不載入、彈窗覆蓋不減。(2) 產品防護：側欄方向判斷改比例鎖定（垂直占優放行捲動、水平占優接管、對角線等待），modal 開啟時手勢不作用於遮罩後；快取版本 20261221c。(3) Emulator 測試缺陷：反向前兩端排序已相同卻預期寫入，改明確建立不同排序驗證寫入＋相同排序 noop；data-import 斷言逐項清點 14，EXPECTED_TOTAL 13→14，Emulator 每輪 45+69+29+14+125+183+14=479，health-check 雙守衛。(4) WebKit 安裝逾時屬環境/apt，CI 改善方案另提（B-035），不改 Workflow。離線修正，未推送、未重跑 Actions、未部署 Rules、未改正式版/線上資料。

- 2026-12-21 v39.1 Run #93 離線修正＋日誌最終規格（T-094）：側欄觸控 pan-y＋垂直補足 scrollTop、左滑關閉/左緣開啟保留、CDP 真實多步手勢診斷；寵物清空根因為測試 file:// localStorage 並行 reload 整體遺失（五階段證據），改 HTTP origin＋目標保底，只清目前/背包不動目標/方案/activePreset；日誌分類顯示 🟢新增/🔵調整/🟣優化/🟠修正/⚪其他（儲存舊分類、Rules 白名單不變）、整篇貼上五段、版本圖鑑小卡（最新上、點卡詳情、返回、搜尋、手機單欄桌面多欄、未核實待確認）、管理三步＋進階收合＋未儲存提醒、入口 📖 更新日誌。快取 20261221d。離線，未推送、未 R3、未部署 Rules、未改匯入/公式/workflow/正式版。
- 2026-12-22 v39.1 日誌分頁返回修正（T-095）：版本圖鑑詳細頁暫時隱藏「載入更多」後，返回列表依分頁 cursor 狀態恢復；仍有下一批時可繼續載入且版本卡不重複，無下一批時維持隱藏。新增 Playwright 回歸（第一批 seq 25–6 進詳細返回、載入 seq 5–1、無重複、載完後再進詳細返回仍隱藏）。快取 20261222a。離線，未推送、未 R3、未部署 Rules、未改排序/搜尋/分類/正式測試隔離/匯入/公式/workflow/正式版。

- 2026-12-22 v39.1.0 測試版整合上線（快取 20261222d）：更新日誌改獨立頻道頁（側欄永久入口、主版本圖鑑 v5→v1 時間軸、點卡進詳細、搜尋/分類/載入更多、彈窗僅通知、前往詳細成功渲染才標已讀、關閉不消失）；五主版本玩家文案與 46 筆歷史對照（正式分頁 v4/v2/v1、測試 v5–v1）；寵物目前三靈同步顯示化1/化2/化3（底層 10/20/30、公式/Firebase 不變）；補登合併保留動態 seq、版本別名 v39.1≡v39.1.0。核准 HEAD 98a5a0dd1ca4f76a6699bcc901d043a291810f9c、tree 1243876a129f6e8beb8c3f4da64829b43f784d9e；R3 Run #96（50865519617）20/20 Jobs、UI 131 passed/1 skipped、Emulator 每輪 479、npm 1554/1554。使用者授權後 24 檔 snapshot 至 main 458a36fc3fde069e264c4b95ef4f2c6b4ff1f858，全在測試版目錄；Pages deployment 8735270197；正式版 v38、Rules、線上資料、Workflow 未動。待人工驗收與第五次複審，正式發布未授權。

- 2026-12-22 版本號全面改新版定案實作（測試版先行，快取 20261222i）：測試徽章 v5.1.0；46 筆新編號套用日誌圖鑑/詳細/搜尋（正式原 v38=v3.0.0（修 Bug v3.0.1）、測試原 v39.1=v5.1.0，工程與修正只升 patch），新號主顯示、原號小字追溯，新舊皆可搜尋；正式/測試獨立編號與隔離，已讀仍只看 seq 不重置。正式站未改、未推送，待複審與授權。
- 2026-12-22 新編號複審修正（離線未推送，快取 20261222i）：圖鑑環境標示只計當前環境（badge/筆數/最新不混另一環境）；正式原 v16 目錄自訂排序分類 v2.1.0（原 v19 v2.1.1）；測試原 v11 工程建設不升 minor（v2.2.1，後續 v2 段順移）；正式初版移除待確認、日期未知。正式站未改、未推送。

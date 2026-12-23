# Muse 複審：日誌頁批次（A 拆測試版後台／B 正式版 v3.3.0）

複審基準：Claude 交接 `collab/claude/review-v330-changelog.md` 最新版（collab commit `65984a6`，含 15:01 宇澤授權 A 一節）。
複審方式：逐檔靜態核對（GitHub 連接器讀取各 commit 原檔、目錄 SHA 對照、兩版程式逐字 diff、測試標題逐項盤點）。本機未實跑測試——取回的 repo 程式受執行風險限制不得在本機執行（同 v1.1 複審先例），自動化證據採 CI #157／#159，並已逐項以靜態核對補強。

---

## A 結論（可直接作為併入依據）

- **審查 commit：`dd6f77e4fa50f4fa88f2d0ce2a231c184ab80dc7`（分支 `verify/changelog-test`，parent `2f1f8ce`＝現行 main）**
- **結論：通過，必修 0 項。**
- 複審當下分支 tip 仍為 `dd6f77e`，與 CI #157（rounds=1，19／19）驗證的 commit 相同，**A 未變動**，符合宇澤 15:01 預授權條件（複審通過且 A 沒變，可直接併 A 上測試版）。

### A 逐項核對

| 項目 | 結果 | 證據 |
|---|---|---|
| 後台頁拆除 | 通過 | `測試版/管理員/更新日誌管理/` 整個目錄已刪除（base→A 目錄對照）；`管理員/index.html` 全文「更新日誌」出現次數為 0 |
| 入口拆除 | 通過 | `shared/sidebar.js` diff 僅移除 `changelog-admin` 連結定義與預設清單；`shared/menu-order.js` 的 `ADMIN_DEFAULT_ORDER` 移除 `changelog-admin` |
| 舊自訂排序相容 | 通過 | menu-order 合併邏輯只保留已知 id（第 47 行），玩家已存排序含 `changelog-admin` 會被安全濾除，不壞版 |
| 發布／編輯程式拆除 | 通過 | 測試版 `shared/changelog.js` 73,706→41,192 bytes；新版不再碰任何日誌集合，單元測試含「不再讀寫任何日誌集合」「後台頁與全站入口已移除」兩條鎖定斷言 |
| 線上已發布 1 則不遺失 | 通過 | 線上 `changelog-test/1`（v39）文字已搬入靜態檔 seq 1，逐項比對一致，僅「三靈同步」依全站改名定案作「化形同步」（與 Claude 申報相符） |
| 測試版玩家面不退步 | 通過 | 靜態條目 test seq 1–4 連號、無 popup 旗標（v5.2.0 條目維持不跳通知）；彈窗／紅點／頻道頁／已讀判定邏輯與 B 共用同一份程式（見 B 節 diff 證據）；changelog.spec.js 玩家情境全數重寫保留並擴充（通知一次、身分延遲、讀取失敗、帳號切換等） |
| 移除測試逐項判斷 | 通過 | 單元斷言 126→65：移除者全數對應被拆功能（發布／編輯／刪除交易與併發、草稿、補登合併、整篇貼上解析、revision 快取、meta bootstrap、輸入長度驗證、管理分頁、Rules 草案文字檢查、FakeDb 交易模擬）；玩家面覆蓋改由 spec 情境＋新單元斷言守（已讀只增不減、世代守衛 4 情境、雲端只碰已讀欄位、詳細渲染成功才標已讀） |
| 保留的 Rules 測試 | 通過 | `tests/emulator/` 31 檔 base→A→B 全數 SHA 不變，含 `changelog-test-only-rules.test.js` 與 `firestore.rules` |
| Rules／Workflow | 通過 | A 未動 Rules；`.github/workflows` 整批（A＋B）SHA 不變 |
| 正式版未被 A 波及 | 通過 | A 的變更全數落在 `一念逍遙/測試版/` 內 |

### A 註記（非必修，宇澤已知並接受）

- 線上 `changelog-test-history`（補登）與管理員草稿，Claude 讀取失敗無法確認是否有內容；宇澤 14:46 回「應該沒吧」決定不另外搬。資料與 Rules 都未刪除，只是網站不再顯示；日後若發現缺條目，可由 Firestore 原資料補回靜態檔。

---

## B 結論

- **審查 commit：`36599c45cd7205f36bcf062fb1997315644c342e`（分支 `verify/v3.3.0-r2`，parent `dd6f77e`）**
- **結論：通過，必修 0 項。** 依宇澤指示，B 等另外授權才發布，本結論不構成併入依據。
- parent 鏈 `36599c4 → dd6f77e → 2f1f8ce（main）` 線性，A 併入後 B 仍可快轉。
- CI #159（rounds=3）20／20。

### B 逐項核對

| 項目 | 結果 | 證據 |
|---|---|---|
| 只做玩家面 | 通過 | 正式版新增 `shared/changelog.js`、`shared/changelog-history-data.js`、`更新日誌/`（index＋v1／v2／v3 乾淨網址）；無任何管理／發布程式 |
| 兩版程式一致性 | 通過 | 正式版與測試版 `changelog.js` 逐字 diff：僅 CONFIG 5 行不同（env、channels、usersCollection、readKey、seenKey） |
| 側欄入口／紅點 | 通過 | 入口「📖 更新日誌」掛在版本標籤正下方、全身分可見；紅點為純圓點無數字（單元測試鎖定無 dot.textContent） |
| 進站彈窗只跳一次 | 通過 | `seenKey`（每裝置）比對 seq；彈窗「前往」不標已讀，詳細頁成功渲染才標（drawDetail 渲染失敗保留未讀與列表） |
| 頻道頁 | 通過 | 正式版 channels 只含 formal（只顯示正式版紀錄）；可搜尋版號／關鍵字；主版本圖鑑最新置頂 |
| 已讀紀錄與帳號切換 | 通過 | 登入者存 `users/{uid}.changelogReadSeq`（merge 單欄位、只增不減、被拒時重讀取 max）；訪客存本機。世代守衛（generation＋uid）：切換時清前一身分狀態、在途舊回應以 token 丟棄、切換中寫入只落舊 uid 文件不污染新帳號；雲端讀取失敗且本機無紀錄時不亮紅點不跳通知。spec 含 A→B 切換、同步中切換、訪客→登入→登出三情境 |
| 通知視窗不透明 | 通過 | `.changelog-dialog` 背景為雙層實色 surface（linear-gradient 同色疊加），不再透字 |
| seq／popup 欄位 | 通過 | 正式版 seq 1–12 連號、僅 seq 12（v3.3.0）popup:true；測試版 seq 1–4（seq 1＝v39 與線上 maxSeq=1 相容）；兩站資料檔中的 formal 條目 JSON 逐筆完全相同（程式比對 IDENTICAL） |
| v3 文案逐字 | 通過 | 兩份 changelog.js 第 219–220 行：標題「裝備、寵物與問題回報」、摘要「新增裝備計算機，寵物計算機更好用，問題回報也能接著聊。」與宇澤核可文字逐字一致 |
| 日誌文案 | 通過 | v3.3.0 條目（seq 12）玩家視角、只顯示新版號、無工程內容、無回報者私人資訊 |
| 方案資料不受影響 | 通過 | 正式版 shared 其餘 9 檔（含同步／儲存模組）SHA 不變；各計算機頁僅加 changelog.js script 標籤與快取參數；changelog 寫入只碰自己文件的 `changelogReadSeq` 一欄；spec 含「雲端只有已讀標記時五個計算機本機方案保留」情境 |
| 側欄捲動測試「先標已讀」 | 通過（非掩蓋） | `sidebar-scroll.spec.js` 與 base 只差 1 行：預置 localStorage `changelogRead=999999`，使通知遮罩不擋捲動測試；捲動斷言本身未改，v3.1.2 的側欄捲動修復未回退；changelog.spec.js 另有獨立的側欄捲動情境 |
| 版本與快取 | 通過 | 正式版 version.js＝v3.3.0；測試版仍 v5.2.0；兩站快取參數一致升 `20261223f`（抽查正式版寵物頁、測試版首頁全參數一致） |
| 正式版 sidebar.js 連動 | 通過 | 僅 1 行：通知遮罩開啟時停用側欄拖曳手勢，避免隔著彈窗拖動側欄；不影響捲動 |

### B 未驗（發布後事項，非必修）

- 真實帳號跨裝置已讀同步：待 v3.3.0 上線後由宇澤實測（Claude 交接已列）。

---

## 建議（不擋併入）

1. **先併 A、B 後發布**：A 已獲宇澤預授權且未變動，建議照授權直接併 A 上測試版；B 的 commit 以 A 為 parent，A 先併可保持 B 快轉，等宇澤試過 A、另外授權後再併 B 發布正式版 v3.3.0。
2. B 上線後請宇澤做一次跨裝置已讀實測（A 台讀過、B 台不應再跳通知），完成後本批全數結案。

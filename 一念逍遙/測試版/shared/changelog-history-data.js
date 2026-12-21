/* 靜態歷史版本資料（新編號 v1–v5；version=原版號追溯、newVersion=定案新版號）：來源 DEVELOPMENT_HISTORY/CHANGELOG/交付紀錄，
   不捏造；初版日期未知（date 留空、顯示日期未知，不標待確認）。動態日誌與補登以 env+version 去重，動態優先。 */
(function(){var DATA=[
 {
  "env": "test",
  "version": "v1",
  "newVersion": "v1.0.0",
  "date": "2026-12-18",
  "title": "建立測試版副本，大型修正先在測試版驗證",
  "items": [
   {
    "category": "新增",
    "text": "測試版八頁副本（目錄、四計算機、管理員三頁），獨立集合/命名空間隔離"
   },
   {
    "category": "優化",
    "text": "目錄標題「測試版」"
   },
   {
    "category": "其他",
    "text": "users-test/shares-test/feedback-test/announcement-test、test: 本機鍵隔離"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v2",
  "newVersion": "v1.0.1",
  "date": "2026-12-18",
  "title": "共用元件統一",
  "items": [
   {
    "category": "優化",
    "text": "八頁共用樣式/主題初始化方向統一（10 檔變更）"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v3",
  "newVersion": "v1.0.2",
  "date": "2026-12-18",
  "title": "路徑結構整理",
  "items": [
   {
    "category": "修正",
    "text": "ZIP 路徑改含一念逍遙/測試版/ 前綴"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v4",
  "newVersion": "v1.1.0",
  "date": "2026-12-18",
  "title": "四計算機儲存方案統一",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果新增儲存方案欄位（向下相容），四計算機方案統一"
   },
   {
    "category": "優化",
    "text": "方案文案/間距統一方向"
   },
   {
    "category": "其他",
    "text": "萬妖果方案雲端欄位新增"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v5",
  "newVersion": "v1.1.1",
  "date": "2026-12-18",
  "title": "共用 CSS 微調",
  "items": [
   {
    "category": "優化",
    "text": "shared/common.css 變更"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v6",
  "newVersion": "v1.1.2",
  "date": "2026-12-18",
  "title": "方案介面修正",
  "items": [
   {
    "category": "優化",
    "text": "方案間距/箭頭方向（九頁變更）"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v7",
  "newVersion": "v1.1.3",
  "date": "2026-12-18",
  "title": "方案介面定版",
  "items": [
   {
    "category": "優化",
    "text": "單一箭頭 ▼/▲、快取版 20261218d"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v8",
  "newVersion": "v2.0.0",
  "date": "2026-12-19",
  "title": "全站健檢起步",
  "items": [
   {
    "category": "其他",
    "text": "健檢規劃（v08–v11 僅測試版）"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v9",
  "newVersion": "v2.1.0",
  "date": "2026-12-19",
  "title": "健檢與同步測試",
  "items": [
   {
    "category": "新增",
    "text": "preset-compare.js、tests/（health-check、preset-sync）"
   },
   {
    "category": "優化",
    "text": "目前方案標記方向"
   },
   {
    "category": "修正",
    "text": "同步正規化比較"
   },
   {
    "category": "其他",
    "text": "同步時間隔離"
   },
   {
    "category": "其他",
    "text": "新增 Node 健檢/方案同步測試"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v10",
  "newVersion": "v2.2.0",
  "date": "2026-12-19",
  "title": "提示系統",
  "items": [
   {
    "category": "新增",
    "text": "preset-notice.js、ui-regression.test.js"
   },
   {
    "category": "優化",
    "text": "提示四色分類、目前方案綠色標記"
   },
   {
    "category": "其他",
    "text": "新增 UI 回歸測試"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v11",
  "newVersion": "v2.2.1",
  "date": "2026-12-19",
  "title": "Playwright UI 測試",
  "items": [
   {
    "category": "新增",
    "text": "ui-playwright.spec.js"
   },
   {
    "category": "優化",
    "text": "提示狀態明確傳入"
   },
   {
    "category": "其他",
    "text": "239 項通過（紀錄）"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v12",
  "newVersion": "v2.3.0",
  "date": "2026-12-19",
  "title": "儲存失敗防護",
  "items": [
   {
    "category": "新增",
    "text": "storage-failure.test.js"
   },
   {
    "category": "修正",
    "text": "儲存失敗情境"
   },
   {
    "category": "其他",
    "text": "本機儲存失敗回滾方向"
   },
   {
    "category": "其他",
    "text": "新增 storage-failure 測試"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v13",
  "newVersion": "v2.4.0",
  "date": "2026-12-19",
  "title": "方案交易保護",
  "items": [
   {
    "category": "新增",
    "text": "preset-tx.js"
   },
   {
    "category": "修正",
    "text": "方案操作交易化"
   },
   {
    "category": "其他",
    "text": "方案寫入保護"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v14",
  "newVersion": "v2.4.1",
  "date": "2026-12-19",
  "title": "健檢與同步修正整合",
  "items": [
   {
    "category": "修正",
    "text": "萬妖果進度>100 不封頂、超出顯示大羅後期%（使用者要求直接修正式版）"
   },
   {
    "category": "調整",
    "text": "萬妖果顯示邏輯（非公式）"
   },
   {
    "category": "其他",
    "text": "同步修正"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v15",
  "newVersion": "v2.5.0",
  "date": "2026-12-19",
  "title": "目錄自訂排序",
  "items": [
   {
    "category": "新增",
    "text": "menu-order.js、menu-order.test.js"
   },
   {
    "category": "優化",
    "text": "目錄卡片排序"
   },
   {
    "category": "其他",
    "text": "menuOrder 同步（v16 整合）"
   },
   {
    "category": "其他",
    "text": "新增 menu-order 測試"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v16",
  "newVersion": "v2.5.1",
  "date": "2026-12-19",
  "title": "排序同步整合",
  "items": [
   {
    "category": "其他",
    "text": "menuOrder 雲端同步"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v17",
  "newVersion": "v2.6.0",
  "date": "2026-12-19",
  "title": "同步狀態串接",
  "items": [
   {
    "category": "新增",
    "text": "同步狀態雲端圖示串接"
   },
   {
    "category": "優化",
    "text": "帳號旁小型 SVG 雲端圖示，取消常駐文字"
   },
   {
    "category": "其他",
    "text": "同步狀態判定"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v18",
  "newVersion": "v2.6.1",
  "date": "2026-12-19",
  "title": "Emulator 環境建立",
  "items": [
   {
    "category": "新增",
    "text": "tests/emulator/（firestore.rules、firebase.json、emulator.test.js、run.sh、workflow 範本）"
   },
   {
    "category": "優化",
    "text": "hasPendingWrites 同步狀態"
   },
   {
    "category": "修正",
    "text": "待寫入不誤標已同步方向"
   },
   {
    "category": "其他",
    "text": "Firebase Local Emulator Suite 正式建立"
   },
   {
    "category": "其他",
    "text": "Emulator 測試新增"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v19",
  "newVersion": "v2.6.2",
  "date": "2026-12-19",
  "title": "離線同步修正並正式發布",
  "items": [
   {
    "category": "優化",
    "text": "公告亮暗專用配色統一（正式+測試 16 頁）"
   },
   {
    "category": "修正",
    "text": "離線取消排序不誤標已同步"
   },
   {
    "category": "其他",
    "text": "離線/待寫入狀態修正"
   },
   {
    "category": "其他",
    "text": "585 項驗收通過；Actions Emulator 19 項"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v20",
  "newVersion": "v2.7.0",
  "date": "2026-12-19",
  "title": "跨裝置整合測試與同步穩定",
  "items": [
   {
    "category": "新增",
    "text": "cross-browser.spec.js（test:cross）"
   },
   {
    "category": "修正",
    "text": "離線舊資料蓋刪除紀錄使方案復活、待寫入誤標 synced；離線不呼叫 set()、重連伺服器確認後合併回寫"
   },
   {
    "category": "其他",
    "text": "跨裝置同步收斂修正"
   },
   {
    "category": "其他",
    "text": "首次 CI 跨裝置 8 通過 2 失敗→修正後合計 595 通過 0 失敗 1 跳過；Actions #6"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v21",
  "newVersion": "v2.7.1",
  "date": "2026-12-19",
  "title": "測試工具擴充",
  "items": [
   {
    "category": "新增",
    "text": "ESLint、fast-check、失敗 Artifacts（Trace/截圖/影片/報告）"
   },
   {
    "category": "優化",
    "text": "測試版返回正式版入口/徽章"
   },
   {
    "category": "修正",
    "text": "離線重載回寫收斂、雙裝置同時新增方案 id 撞號"
   },
   {
    "category": "其他",
    "text": "方案 id 唯一性"
   },
   {
    "category": "其他",
    "text": "Actions #12 全綠 Node 535、Playwright 67+1 跳過、Emulator 19、跨裝置 22/22，7m13s；#13、#14 連續三輪全綠"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v22",
  "newVersion": "v2.7.2",
  "date": "2026-12-19",
  "title": "三瀏覽器 Matrix",
  "items": [
   {
    "category": "新增",
    "text": "Firefox/WebKit 檢測"
   },
   {
    "category": "其他",
    "text": "Actions #16 三瀏覽器全綠"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v23",
  "newVersion": "v3.0.0",
  "date": "2026-12-19",
  "title": "問題回報系統",
  "items": [
   {
    "category": "新增",
    "text": "全站問題回報、類型、管理（狀態/篩選/備註）"
   },
   {
    "category": "優化",
    "text": "右下角回報按鈕"
   },
   {
    "category": "其他",
    "text": "沿用 feedback-test 相容；Rules 先提案"
   },
   {
    "category": "其他",
    "text": "v23 驗收準備文件"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v24",
  "newVersion": "v3.1.0",
  "date": "2026-12-19",
  "title": "私人備註資料層隔離與 Rules 欄位限制（v23 審查修正）",
  "items": [
   {
    "category": "新增",
    "text": "私人備註改存 feedback-test/{id}/admin/private 子集合 {adminNote,updatedAt}，僅 verified 管理員可讀寫，回報者/他人/未登入不可讀"
   },
   {
    "category": "優化",
    "text": "管理頁備註讀寫改走子集合（shared/problem-report.js、管理員/接收的回饋/index.html）"
   },
   {
    "category": "修正",
    "text": "v23 私人備註曾 update 主文件 adminNote（回報者本人可讀該欄位）之隔離缺陷；管理員 update 主文件限 status/fixVersion/handledAt/reply/replyAt 並驗證型別/列舉，text/createdAt/email 不可改；欄位統一 fixVersion；防重複文件 id=uid-hash(type+body)＋sending 鎖；body "
   },
   {
    "category": "其他",
    "text": "Rules 提案僅改 feedback-test（正式 feedback/users/public/shares 不變），未部署；完整可部署版見 v24-完整驗收.md"
   },
   {
    "category": "其他",
    "text": "Emulator 測試（tests/emulator/emulator.test.js、firestore.rules）與健檢更新；驗收文件 v24-acceptance/v24-完整驗收.md、v24-rules-proposal.md"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v25",
  "newVersion": "v3.2.0",
  "date": "2026-12-19",
  "title": "回報提交冪等與批次原子性（v24 審查修正）",
  "items": [
   {
    "category": "新增",
    "text": "每筆回報 crypto.randomUUID 唯一提交 ID，文件 ID=uid-提交ID；未確認提交存 localStorage，重試沿用原 ID/原內容/原時間"
   },
   {
    "category": "優化",
    "text": "送出鎖定；重試先 get 確認（本人可讀），已寫入即成功、未寫入才 create，set 失敗再 get 複核；不開放使用者 update"
   },
   {
    "category": "修正",
    "text": "刪除改 writeBatch 同批刪 admin/private 與主文件；狀態＋私人備註 writeBatch 原子寫入（整批成功或失敗）；v23 舊 adminNote 遷移方案（管理頁 fallback 顯示、儲存時批次寫子集合並 deleteField 移除主欄位，Rules 僅允許管理員移除、禁止寫入新值），未核准不動實際資料"
   },
   {
    "category": "其他",
    "text": "冪等提交避免重複回報；線上 Rules 版本當時無法取得（無 console 讀取管道），提案以 repo firestore.rules 為完整可部署版、僅 feedback-test 差異，未部署"
   },
   {
    "category": "其他",
    "text": "Emulator 整合測試新增同 ID 重試被拒更新但 get 確認、同內容新 ID、批次原子/部分失敗不部分成功、舊備註遷移、刪除批次（待 Actions Emulator 執行，本機沙箱限制）；文件 v25-acceptance/v25-完整驗收.md、v25-修正說明.md"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v26",
  "newVersion": "v3.3.0",
  "date": "2026-12-19",
  "title": "待確認佇列可靠性與私人備註保護（v25 審查修正）",
  "items": [
   {
    "category": "新增",
    "text": "無新使用者功能；待提交佇列 key 依 uid 隔離"
   },
   {
    "category": "優化",
    "text": "私人備註讀完才啟用儲存、讀取失敗禁用並提示；localStorage 失敗保留記憶體並提示勿關頁"
   },
   {
    "category": "修正",
    "text": "首次直接 create 不先 get；重試沿用原 ID/payload/createdAt（以類型＋原文判斷，不用含時間戳 payload）；verify 改 get({source:'server'})；批次刪除主＋子文件並驗無孤立"
   },
   {
    "category": "其他",
    "text": "Rules 以使用者提供線上版為基準，僅 feedback-test 改管理員 update 欄位限制與 admin/private 子集合，其餘完整保留；舊 adminNote 盤點：v23 程式曾寫主文件、線上實際資料未查（不擅自讀改），遷移待核准部署後管理員逐筆儲存；未部署"
   },
   {
    "category": "其他",
    "text": "本機 ESLint 0、Node 552 通過（164+28+97+122+131+10）；待 Actions 三瀏覽器/Emulator/跨裝置連續三輪全綠才算通過（v27 完成）；文件 v26-acceptance/v26-驗收.md、v26-acceptance/firestore.rules"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v27",
  "newVersion": "v3.3.1",
  "date": "2026-12-19",
  "title": "問題回報定版與 Rules 部署",
  "items": [
   {
    "category": "修正",
    "text": "v24–v27 審查修正收斂"
   },
   {
    "category": "其他",
    "text": "使用者部署 v27 Rules（feedback-test 私人備註），線上基本功能正常"
   },
   {
    "category": "其他",
    "text": "Actions #22–#24 三輪全綠"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v28",
  "newVersion": "v3.4.0",
  "date": "2026-12-19",
  "title": "我的問題回報",
  "items": [
   {
    "category": "新增",
    "text": "我的回報歷史、未讀徽章、分頁"
   },
   {
    "category": "優化",
    "text": "管理介面/手機排版、快取版本一致性檢測"
   },
   {
    "category": "其他",
    "text": "未讀追蹤"
   },
   {
    "category": "其他",
    "text": "Node 652、Actions #26 三瀏覽器全綠；ChatGPT 驗收通過"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v29",
  "newVersion": "v3.4.1",
  "date": "2026-12-19",
  "title": "我的回報未讀/分頁可靠性修正，並提出雙向對話方案（僅提案、未實作）",
  "items": [
   {
    "category": "新增",
    "text": "無程式新功能；雙向對話回報方案文件（v29-dialogue-proposal、v29-dialogue-proposal-v2）"
   },
   {
    "category": "優化",
    "text": "我的回報未讀優先排序、開啟/標已讀後重排"
   },
   {
    "category": "修正",
    "text": "回報 >20 筆時未讀計數與分頁異常、舊監聽未清理、登出未讀徽章未重置（271ddcca 未讀優先分頁與舊監聽清理、9320901a 開啟後重排、b58a6f3a 標已讀後重排）"
   },
   {
    "category": "其他",
    "text": "對話 Rules 僅提案（messages 子集合、reads、私人備註隔離設計），未部署、未遷移"
   },
   {
    "category": "其他",
    "text": "Actions #30 全綠；ZIP 新增 TESTING.md"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v30",
  "newVersion": "v3.5.0",
  "date": "2026-12-19",
  "title": "併入累積的介面/數據修正清單，並完成對話 Rules 草案驗證（70dbba2b「v30 併入清單」）",
  "items": [
   {
    "category": "新增",
    "text": "shared/version.js 版本號共用顯示（標題下版本徽章）、手機側欄手勢（shared/sidebar.js touchstart 左緣滑出/滑入、遮罩、方向鎖定、suppressClick）、問題回報紅色警示三角 ⚠（深色 #F87171／淺色 #B91C1C）"
   },
   {
    "category": "優化",
    "text": "回報面板點外/Esc/再按按鈕收合且保留草稿與類型、側欄收合按鈕統一 40×40；浮動按鈕此版仍為跳轉 bottom:18px 與回報 bottom:12px 並存（垂直排列間距 12px 為 v32，見歸屬核對）"
   },
   {
    "category": "修正",
    "text": "手勢初始左緣 EDGE=28px（v30/v31 ZIP 查證），真機與 Android 返回手勢衝突，於 v31 後 c0160741 放寬至 56px、v32 交付"
   },
   {
    "category": "調整",
    "text": "刷怪 27 神通/28 倍率格改試算表完整精度（368 筆核對一致、顯示仍 toFixed(2)）；萬妖果目前重數進度 ≥100% 才顯示圓滿（99.9999% 顯示最高重）；軫水蚓增幅改 0.8/1.4/1.7（d3437b14，正式＋測試同步，總增幅與三星上限不變）"
   },
   {
    "category": "其他",
    "text": "對話 Rules 草案（tests/emulator/firestore-dialogue.rules.draft、dialogue-rules.test.js 新增）九項修正 Emulator 測試，Actions #35–#38 全綠；未部署、線上維持舊 Rules 降級"
   },
   {
    "category": "其他",
    "text": "Actions #39 全綠；新增 tests/calc-precision.test.js 鎖定神通精度"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v31",
  "newVersion": "v3.6.0",
  "date": "2026-12-19",
  "title": "問題類型定版",
  "items": [
   {
    "category": "新增",
    "text": "七分類、預設請選擇"
   },
   {
    "category": "優化",
    "text": "透明遮罩（shared/problem-report.js 新增 pr-overlay，v30 ZIP 查無、v31 首次出現）、共用下拉樣式（shared/common.css 新增 .pr-select，appearance:none＋自訂箭頭，v31 首次出現；僅關閉狀態樣式，展開清單仍原生樣式，v37 待辦）"
   },
   {
    "category": "其他",
    "text": "Actions #40 全綠（紀錄）"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v32",
  "newVersion": "v3.6.1",
  "date": "2026-12-19",
  "title": "浮動按鈕與點擊抑制",
  "items": [
   {
    "category": "優化",
    "text": "浮動按鈕垂直排列間距 12px（shared/problem-report.js 新增 --float-bottom/--float-right 與 body:has(.jump-btn) 底部留白，v31 ZIP 查無、v32 首次出現；手機刷怪跳轉在上、回報在下，safe-area 偏移）；手勢左緣 EDGE 28→56px（c0160741）隨本版交付"
   },
   {
    "category": "修正",
    "text": "suppressClick 誤吞漢堡點擊"
   },
   {
    "category": "其他",
    "text": "Actions #43 全綠，ChatGPT 驗收通過"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v33",
  "newVersion": "v3.6.2",
  "date": "2026-12-19",
  "title": "背景阻擋與舊分類",
  "items": [
   {
    "category": "優化",
    "text": "回報開啟阻擋背景"
   },
   {
    "category": "修正",
    "text": "568×320 橫向裁切；舊分類映射"
   },
   {
    "category": "其他",
    "text": "Node 746、Playwright 76+1、Actions #45 全綠；ZIP 獨立驗收通過"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v34",
  "newVersion": "v4.0.0",
  "date": "2026-12-20",
  "title": "雙向對話客戶端",
  "items": [
   {
    "category": "新增",
    "text": "歷史對話、接續回覆、雲端未讀、重新開啟、私人備註隔離、舊 Rules 降級"
   },
   {
    "category": "優化",
    "text": "對話展開"
   },
   {
    "category": "修正",
    "text": "#46–#51 失敗/二分/恢復不計輪次"
   },
   {
    "category": "其他",
    "text": "對話 Rules 草案未部署，線上降級"
   },
   {
    "category": "其他",
    "text": "Node 761、ESLint 0、Actions #52–#56 五輪全綠"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v35",
  "newVersion": "v4.0.1",
  "date": "2026-12-20",
  "title": "未讀/草稿/備註三項修正",
  "items": [
   {
    "category": "新增",
    "text": "新 Rules 真實網站 Emulator 整合"
   },
   {
    "category": "優化",
    "text": "排序分頁、讀取失敗區分"
   },
   {
    "category": "修正",
    "text": "messageSeq=0 歸零、草稿 UID+reportId 隔離、私人備註並存不遺失、輸入競態、舊 Rules 免索引查詢（111 人工驗收）"
   },
   {
    "category": "其他",
    "text": "permission-denied 明確驗證、遷移備份回滾；Rules 未部署"
   },
   {
    "category": "其他",
    "text": "Node 774、ESLint 0、Actions #65–#67 平行三輪全綠 15m05s 牆鐘"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v36",
  "newVersion": "v4.0.2",
  "date": "2026-12-20",
  "title": "效率優化",
  "items": [
   {
    "category": "新增",
    "text": "快取、UI/cross 拆 18 Job、三輪一次啟動、Fail-fast 半自動"
   },
   {
    "category": "修正",
    "text": "fullyParallel 分片 13/12、check_shards 正整數、報告目錄排除、Emulator 五 port 隔離"
   },
   {
    "category": "其他",
    "text": "Emulator 隔離；Rules 未部署"
   },
   {
    "category": "其他",
    "text": "Node 786、ESLint 0、#74 單輪 8 Job 5m37s、#75 三輪 20/20 Job 成功、牆鐘 5m45s 達成 3～6 分鐘目標，累計 Job 執行時間 67m47s。效率比較基準：v35 三輪平行驗收 15m05s、v36 第一階段（#72 九 Job）10m10s（縮短 32.6%）、v36 最終（#75 十八測試 Job）5m45s（較 v35 縮短 61.9%、較"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v37",
  "newVersion": "v4.0.3",
  "date": "2026-12-20",
  "title": "介面優化",
  "items": [
   {
    "category": "優化",
    "text": "問題類型改共用下拉展開清單，深淺色一致、鍵盤與觸控完整"
   },
   {
    "category": "優化",
    "text": "電腦版側欄永久展開，手機漢堡與手勢不變"
   },
   {
    "category": "優化",
    "text": "公開五頁分享預覽資訊，管理員頁不加預覽並加 noindex"
   },
   {
    "category": "修正",
    "text": "私人備註讀取失敗禁止儲存覆蓋，新舊備註合併保留"
   }
  ],
  "source": "CHANGELOG"
 },
 {
  "env": "test",
  "version": "v39",
  "newVersion": "v5.0.0",
  "date": "2026-12-21",
  "title": "更新日誌與寵物、排序優化",
  "items": [
   {
    "category": "新增",
    "text": "版本更新日誌：管理員發布、草稿、預覽、進站彈窗與未讀紅點"
   },
   {
    "category": "新增",
    "text": "寵物計算機一鍵清空、三靈同步與快捷設定"
   },
   {
    "category": "調整",
    "text": "寵物品階名稱與天地人靈脈突破限制"
   },
   {
    "category": "優化",
    "text": "計算機自訂排序操作與手機操作體驗"
   },
   {
    "category": "修正",
    "text": "正式版入口與管理員排序等介面問題（正式版移植時修正）"
   }
  ],
  "source": "v39交付紀錄"
 },
 {
  "env": "test",
  "version": "v39.1",
  "newVersion": "v5.1.0",
  "date": "2026-12-22",
  "title": "雙向資料匯入與日誌優化（測試版已上線）",
  "items": [
   {
    "category": "新增",
    "text": "正式版與測試版雙向資料匯入，差異預覽與選擇性匯入"
   },
   {
    "category": "新增",
    "text": "更新日誌完整歷史版本、搜尋與分類分組顯示"
   },
   {
    "category": "優化",
    "text": "管理員整篇貼上自動解析分類與項目"
   }
  ],
  "source": "v39.1.0測試版上線紀錄"
 },
 {
  "env": "formal",
  "version": "v4",
  "newVersion": "v1.1.0",
  "date": "2026-12-18",
  "title": "四計算機儲存方案統一",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果新增儲存方案欄位（向下相容），四計算機方案統一"
   },
   {
    "category": "優化",
    "text": "方案文案/間距統一方向"
   },
   {
    "category": "其他",
    "text": "萬妖果方案雲端欄位新增"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v7",
  "newVersion": "v1.1.1",
  "date": "2026-12-18",
  "title": "儲存方案排版定版",
  "items": [
   {
    "category": "優化",
    "text": "單一箭頭 ▼/▲、快取版 20261218d"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v14",
  "newVersion": "v2.0.0",
  "date": "2026-12-19",
  "title": "健檢與同步修正整合",
  "items": [
   {
    "category": "修正",
    "text": "萬妖果進度>100 不封頂、超出顯示大羅後期%（使用者要求直接修正式版）"
   },
   {
    "category": "調整",
    "text": "萬妖果顯示邏輯（非公式）"
   },
   {
    "category": "其他",
    "text": "同步修正"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v16",
  "newVersion": "v2.1.0",
  "date": "2026-12-19",
  "title": "目錄自訂排序",
  "items": [
   {
    "category": "其他",
    "text": "menuOrder 雲端同步"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v19",
  "newVersion": "v2.1.1",
  "date": "2026-12-19",
  "title": "同步狀態與離線修正",
  "items": [
   {
    "category": "優化",
    "text": "公告亮暗專用配色統一（正式+測試 16 頁）"
   },
   {
    "category": "修正",
    "text": "離線取消排序不誤標已同步"
   },
   {
    "category": "其他",
    "text": "離線/待寫入狀態修正"
   },
   {
    "category": "其他",
    "text": "585 項驗收通過；Actions Emulator 19 項"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v38",
  "newVersion": "v3.0.0",
  "date": "2026-12-21",
  "title": "問題回報功能升級",
  "items": [
   {
    "category": "新增",
    "text": "使用者與管理員雙向問題回報、歷史對話與未讀提示"
   },
   {
    "category": "優化",
    "text": "介面與手機排版優化，正式與測試背景隔離"
   },
   {
    "category": "其他",
    "text": "三身分正式驗收通過，公告恢復原文"
   }
  ],
  "source": "v38發布結案"
 },
 {
  "env": "formal",
  "version": "初版",
  "newVersion": "v1.0.0",
  "date": "",
  "title": "計算機小站建立",
  "items": [
   {
    "category": "新增",
    "text": "刷怪計算機網頁版，其後新增萬妖果、星痕、寵物計算機"
   },
   {
    "category": "新增",
    "text": "目錄頁、側欄、公告、站內回饋與管理員頁"
   },
   {
    "category": "其他",
    "text": "Google 登入雲端同步與儲存方案"
   }
  ],
  "source": "DEVELOPMENT_HISTORY最初建立"
 }
];
if(typeof module!=="undefined"&&module.exports){module.exports=DATA;return;}
window.ChangelogHistoryData=DATA;})();

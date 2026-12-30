/* 更新日誌資料（唯一來源，隨網站發布；公開只顯示新版號 newVersion 與玩家文案，version 僅內部追溯）。
   publicHidden 不進公開列表/搜尋/圖鑑；初版日期未知（date 留空、顯示日期未知）。
   發新日誌：加一筆並給 seq（同環境最大值加一，不可重用或改動既有 seq）；
   需要進站通知時加 "popup": true，否則只亮紅點。
   env formal 的條目須與正式版同名檔完全相同（測試鎖定）。 */
(function(){var DATA=[
 {
  "env": "test",
  "version": "v1",
  "newVersion": "v1.0.0",
  "date": "2026-12-18",
  "title": "測試版上線",
  "items": [
   {
    "category": "新增",
    "text": "新增測試版，可先體驗即將推出的功能與修正"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v2",
  "newVersion": "v1.0.1",
  "date": "2026-12-18",
  "title": "全站介面更一致",
  "items": [
   {
    "category": "優化",
    "text": "統一各頁樣式與主題顯示"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v4",
  "newVersion": "v1.1.0",
  "date": "2026-12-18",
  "title": "四個計算機都能儲存方案",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果加入儲存方案，四個計算機的儲存方式統一"
   },
   {
    "category": "優化",
    "text": "方案文案與間距更一致"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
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
    "text": "調整儲存方案的間距與展開箭頭"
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
    "text": "儲存方案展開／收合箭頭統一"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v9",
  "newVersion": "v2.1.0",
  "date": "2026-12-19",
  "title": "同步判斷更準確",
  "items": [
   {
    "category": "修正",
    "text": "修正方案同步的比對方式，減少誤判"
   },
   {
    "category": "優化",
    "text": "目前使用中的方案標記更清楚"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v10",
  "newVersion": "v2.2.0",
  "date": "2026-12-19",
  "title": "操作提示更清楚",
  "items": [
   {
    "category": "新增",
    "text": "新增操作提示，依結果以不同顏色顯示"
   },
   {
    "category": "優化",
    "text": "目前方案以綠色標記"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v12",
  "newVersion": "v2.3.0",
  "date": "2026-12-19",
  "title": "儲存失敗時保護原有方案",
  "items": [
   {
    "category": "修正",
    "text": "儲存失敗時回復原狀，不覆蓋既有方案"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v13",
  "newVersion": "v2.4.0",
  "date": "2026-12-19",
  "title": "方案儲存更安全",
  "items": [
   {
    "category": "修正",
    "text": "方案寫入中斷時不留下不完整的資料"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v14",
  "newVersion": "v2.4.1",
  "date": "2026-12-19",
  "title": "萬妖果進度可超過 100%",
  "items": [
   {
    "category": "調整",
    "text": "進度超過 100% 時完整顯示超出的部分"
   },
   {
    "category": "修正",
    "text": "同步相關問題修正"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v15",
  "newVersion": "v2.5.0",
  "date": "2026-12-19",
  "title": "目錄可自訂排序",
  "items": [
   {
    "category": "新增",
    "text": "可依自己的使用習慣調整目錄卡片順序"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v16",
  "newVersion": "v2.5.1",
  "date": "2026-12-19",
  "title": "排序跨裝置同步",
  "items": [
   {
    "category": "新增",
    "text": "登入後，自訂排序會同步到其他裝置"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v17",
  "newVersion": "v2.6.0",
  "date": "2026-12-19",
  "title": "同步狀態看得到",
  "items": [
   {
    "category": "新增",
    "text": "帳號旁新增雲端圖示，顯示同步中／已同步／失敗／離線"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v19",
  "newVersion": "v2.6.2",
  "date": "2026-12-19",
  "title": "離線同步修正",
  "items": [
   {
    "category": "修正",
    "text": "離線時取消排序，不再誤顯示已同步；待同步資料不會誤標完成"
   },
   {
    "category": "優化",
    "text": "公告在亮版／暗版的配色統一"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v20",
  "newVersion": "v2.7.0",
  "date": "2026-12-19",
  "title": "跨裝置同步更穩定",
  "items": [
   {
    "category": "修正",
    "text": "修正離線舊資料讓已刪除方案復活的問題"
   },
   {
    "category": "修正",
    "text": "待同步資料不再誤標為已同步"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v21",
  "newVersion": "v2.7.1",
  "date": "2026-12-19",
  "title": "入口與同步修正",
  "items": [
   {
    "category": "新增",
    "text": "測試版新增返回正式版入口"
   },
   {
    "category": "修正",
    "text": "離線重新載入後資料正確回復"
   },
   {
    "category": "修正",
    "text": "兩台裝置同時新增方案不再互相衝突"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v23",
  "newVersion": "v3.0.0",
  "date": "2026-12-19",
  "title": "站內問題回報上線",
  "items": [
   {
    "category": "新增",
    "text": "可在站內送出問題回報並選擇類型"
   },
   {
    "category": "優化",
    "text": "右下角新增回報按鈕"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v25",
  "newVersion": "v3.2.0",
  "date": "2026-12-19",
  "title": "回報不會重複送出",
  "items": [
   {
    "category": "修正",
    "text": "網路不穩重試時沿用同一筆回報，不會重複建立"
   },
   {
    "category": "優化",
    "text": "送出後鎖定按鈕，避免連點重複送出"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v26",
  "newVersion": "v3.3.0",
  "date": "2026-12-19",
  "title": "回報送出失敗會保留內容",
  "items": [
   {
    "category": "修正",
    "text": "送出未確認時保留待送內容，重新開啟可接著送"
   },
   {
    "category": "優化",
    "text": "儲存失敗時提示保留頁面，避免內容遺失"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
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
    "text": "可查看自己送出的回報與處理狀態"
   },
   {
    "category": "新增",
    "text": "有新回覆時顯示未讀提醒"
   },
   {
    "category": "優化",
    "text": "手機版回報頁排版改善"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v29",
  "newVersion": "v3.4.1",
  "date": "2026-12-19",
  "title": "未讀與翻頁修正",
  "items": [
   {
    "category": "修正",
    "text": "回報較多時，未讀數量與翻頁顯示正確"
   },
   {
    "category": "優化",
    "text": "未讀回報優先排序"
   },
   {
    "category": "修正",
    "text": "登出後未讀提醒正確清除"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v30",
  "newVersion": "v3.5.0",
  "date": "2026-12-19",
  "title": "介面與計算顯示修正",
  "items": [
   {
    "category": "新增",
    "text": "手機可從左緣滑出側欄"
   },
   {
    "category": "優化",
    "text": "回報面板可點外側或按 Esc 收合，草稿會保留"
   },
   {
    "category": "調整",
    "text": "刷怪神通倍率以完整精度計算，顯示不變"
   },
   {
    "category": "調整",
    "text": "萬妖果進度達 100% 才顯示圓滿"
   },
   {
    "category": "調整",
    "text": "軫水蚓增幅調整為 0.8／1.4／1.7"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v31",
  "newVersion": "v3.6.0",
  "date": "2026-12-19",
  "title": "問題類型整理為七類",
  "items": [
   {
    "category": "調整",
    "text": "回報類型整理為七類，預設為「請選擇」"
   },
   {
    "category": "優化",
    "text": "回報開啟時背景遮罩與下拉樣式改善"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v32",
  "newVersion": "v3.6.1",
  "date": "2026-12-19",
  "title": "浮動按鈕排列改善",
  "items": [
   {
    "category": "優化",
    "text": "手機上跳轉與回報按鈕上下排列，不互相遮擋"
   },
   {
    "category": "修正",
    "text": "側欄手勢不再誤吞漢堡按鈕點擊"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v33",
  "newVersion": "v3.6.2",
  "date": "2026-12-19",
  "title": "回報面板與舊分類修正",
  "items": [
   {
    "category": "優化",
    "text": "回報開啟時阻擋背景操作"
   },
   {
    "category": "修正",
    "text": "手機橫向顯示不再裁切"
   },
   {
    "category": "修正",
    "text": "舊回報分類正確對應新分類"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v34",
  "newVersion": "v4.0.0",
  "date": "2026-12-20",
  "title": "問題回報可以接著聊",
  "items": [
   {
    "category": "新增",
    "text": "可在同一則回報中接續對話並查看歷史訊息"
   },
   {
    "category": "新增",
    "text": "有新回覆時顯示未讀提醒，可重新開啟已結案回報"
   }
  ],
  "source": "DEVELOPMENT_HISTORY"
 },
 {
  "env": "test",
  "version": "v35",
  "newVersion": "v4.0.1",
  "date": "2026-12-20",
  "title": "未讀與草稿修正",
  "items": [
   {
    "category": "修正",
    "text": "未讀計數歸零正確"
   },
   {
    "category": "修正",
    "text": "不同帳號的回報草稿互不干擾"
   },
   {
    "category": "優化",
    "text": "排序、翻頁與讀取失敗提示改善"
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
  "source": "DEVELOPMENT_HISTORY",
  "publicHidden": true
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
    "text": "問題類型下拉清單深淺色一致，鍵盤與觸控皆可操作"
   },
   {
    "category": "優化",
    "text": "電腦版側欄永久展開"
   },
   {
    "category": "優化",
    "text": "分享連結預覽資訊更完整"
   }
  ],
  "source": "CHANGELOG"
 },
 {
  "env": "test",
  "version": "v39",
  "seq": 1,
  "newVersion": "v5.0.0",
  "date": "2026-12-21",
  "title": "寵物計算機全面優化，新增版本更新日誌！",
  "items": [
   {
    "category": "新增",
    "text": "版本更新日誌，方便查看歷次更新內容。"
   },
   {
    "category": "新增",
    "text": "寵物計算機一鍵清空功能，快速重設目前狀態及背包資料。"
   },
   {
    "category": "新增",
    "text": "寵物計算機化形同步與快捷設定，減少重複輸入。"
   },
   {
    "category": "調整",
    "text": "寵物品階名稱，統一為下品、中品、上品、珍品。"
   },
   {
    "category": "調整",
    "text": "天地人靈脈升級及品階突破限制，使計算結果更符合遊戲機制。"
   },
   {
    "category": "調整",
    "text": "計算機自訂排序操作，提升手機使用體驗。"
   },
   {
    "category": "修正",
    "text": "部分介面顯示及操作異常，提升使用穩定性。"
   }
  ],
  "source": "v39交付紀錄"
 },
 {
  "env": "test",
  "version": "v39.1",
  "seq": 2,
  "newVersion": "v5.1.0",
  "date": "2026-12-22",
  "title": "正式版與測試版資料互通",
  "items": [
   {
    "category": "新增",
    "text": "正式版與測試版可雙向匯入資料，先看差異再選擇要帶入的項目"
   },
   {
    "category": "新增",
    "text": "匯入前自動備份，備份失敗不會進行匯入"
   },
   {
    "category": "新增",
    "text": "更新日誌可搜尋並依分類查看"
   },
   {
    "category": "調整",
    "text": "寵物目前化形快捷改顯示化1、化2、化3"
   },
   {
    "category": "修正",
    "text": "手機側欄可正常上下捲動"
   }
  ],
  "source": "v39.1.0測試版上線紀錄"
 },
 {
  "env": "test",
  "version": "v5.1.1",
  "seq": 3,
  "newVersion": "v5.1.1",
  "date": "2026-12-22",
  "title": "更新日誌更好讀",
  "items": [
   {
    "category": "優化",
    "text": "公開更新日誌改用玩家看得懂的說明，只顯示新版號"
   },
   {
    "category": "新增",
    "text": "每個主版本都有獨立頁面，可分享連結、重新整理與返回上一頁"
   },
   {
    "category": "修正",
    "text": "搜尋更新日誌時只認新版號與公開內容"
   }
  ],
  "source": "v5.1.1測試版上線紀錄"
 },
 {
  "env": "test",
  "version": "v5.2.0",
  "seq": 4,
  "newVersion": "v5.2.0",
  "date": "2026-12-23",
  "title": "新增裝備計算機",
  "items": [
   {
    "category": "新增",
    "text": "填目前與目標的祭煉、精煉，算出靈塵、鑄器石、補天玉、補天玉髓還缺或多出多少；可儲存方案，也能用連結分享給別人看"
   }
  ],
  "source": "v5.2.0測試版上線紀錄"
 },
 {
  "env": "test",
  "version": "v5.2.1",
  "seq": 5,
  "newVersion": "v5.2.1",
  "date": "2026-12-23",
  "title": "寵物目前與目標換色",
  "items": [
   {
    "category": "調整",
    "text": "寵物計算機的「目前」改成藍色、「目標」改成橘色，和裝備計算機一致"
   }
  ],
  "source": "v5.2.1測試版上線紀錄"
 },
 {
  "env": "test",
  "version": "v5.3.0",
  "seq": 6,
  "popup": true,
  "newVersion": "v5.3.0",
  "date": "2026-12-23",
  "title": "新增匯入正式版",
  "items": [
   {
    "category": "新增",
    "text": "左側選單新增「匯入正式版」，登入後可以挑選想要的方案，直接帶到正式版的同一個計算機"
   },
   {
    "category": "新增",
    "text": "匯入前會列出每個方案是新增還是覆蓋同名方案；匯入後可以在同一台裝置還原"
   },
   {
    "category": "調整",
    "text": "萬妖果計算機的「主修在位面最高境界」預設改成「是」；已經儲存的設定和方案不受影響"
   }
  ],
  "source": "v5.3.0測試版上線紀錄"
 },
 {
  "env": "test",
  "version": "v5.3.1",
  "seq": 7,
  "newVersion": "v5.3.1",
  "date": "2026-12-23",
  "title": "日誌版面間距",
  "items": [
   {
    "category": "修正",
    "text": "更新日誌頁的內容不再和上方公告黏在一起"
   }
  ],
  "source": "v5.3.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.3.2",
  "seq": 8,
  "newVersion": "v5.3.2",
  "date": "2026-12-23",
  "title": "裝備仙魔欄位與標籤配色",
  "items": [
   {
    "category": "調整",
    "text": "裝備計算機的仙魔法寶欄位改成同色排在一起：藍色是目前、橘色是目標"
   },
   {
    "category": "調整",
    "text": "法寶格子裡的「目前仙魔」改成藍色、「目標仙魔」改成橘色"
   }
  ],
  "source": "v5.3.2發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.3.3",
  "seq": 9,
  "newVersion": "v5.3.3",
  "date": "2026-12-23",
  "title": "仙魔併入一鍵設定",
  "items": [
   {
    "category": "調整",
    "text": "裝備計算機的仙魔法寶併入一鍵設定，件數改成按鈕直接點，古寶放在旁邊；已經儲存的設定和方案不受影響"
   }
  ],
  "source": "v5.3.3發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.4.0",
  "seq": 10,
  "popup": true,
  "newVersion": "v5.4.0",
  "date": "2026-12-23",
  "title": "分享、清空與手機跳轉",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果、星痕、寵物：可以分享設定，對方只能看，不會動到自己的資料"
   },
   {
    "category": "新增",
    "text": "萬妖果、星痕：可以清空設定，已儲存方案不受影響"
   },
   {
    "category": "新增",
    "text": "萬妖果、星痕、寵物、裝備：手機版右下角有跳轉選單"
   },
   {
    "category": "調整",
    "text": "寵物：不用填背包，直接算每隻缺多少本體、三隻合計缺多少精魄；本體和紫色精魄不再互換"
   },
   {
    "category": "調整",
    "text": "寵物：目標沒改就跟著目前，換血脈時天地人自動調整到可用範圍"
   },
   {
    "category": "調整",
    "text": "寵物：清空設定會連目標一起清空"
   },
   {
    "category": "調整",
    "text": "萬妖果：計算境界預設跟著主修境界"
   },
   {
    "category": "調整",
    "text": "裝備：沒有仙魔時不顯示古寶"
   },
   {
    "category": "修正",
    "text": "星痕：星數選單不再被擋住"
   }
  ],
  "source": "v5.4.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.5.0",
  "seq": 11,
  "popup": true,
  "newVersion": "v5.5.0",
  "date": "2026-12-23",
  "title": "電腦側欄可收合調寬",
  "items": [
   {
    "category": "新增",
    "text": "電腦版側欄：按左上角圖示可收合，收合後滑鼠移過去會浮出"
   },
   {
    "category": "新增",
    "text": "電腦版側欄：拖右側邊線可調寬度，拖到最左邊會收合"
   }
  ],
  "source": "v5.5.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.5.1",
  "seq": 12,
  "newVersion": "v5.5.1",
  "date": "2026-12-23",
  "title": "分享連結標明是分享",
  "items": [
   {
    "category": "調整",
    "text": "分享連結貼到 Discord 等聊天軟體時，預覽會寫明是別人分享的設定；以前的分享連結照樣能用"
   }
  ],
  "source": "v5.5.1發布紀錄"
 }, {
  "env": "test",
  "version": "v5.6.0",
  "seq": 13,
  "popup": true,
  "newVersion": "v5.6.0",
  "date": "2026-12-24",
  "title": "計算機操作更一致",
  "items": [
   {
    "category": "新增",
    "text": "分享畫面：可以存成圖片"
   },
   {
    "category": "新增",
    "text": "萬妖果：計算結果獨立成一張卡，也能看計算明細"
   },
   {
    "category": "調整",
    "text": "刷怪：打開別人分享的設定只能看，按「套用到我的設定」才會換成對方的"
   },
   {
    "category": "調整",
    "text": "裝備：分享的一鍵設定只列境界、仙魔、古寶"
   },
   {
    "category": "調整",
    "text": "寵物：天地人只列出能選的等級"
   },
   {
    "category": "調整",
    "text": "寵物、裝備：還沒填的時候，結果顯示「—」"
   },
   {
    "category": "優化",
    "text": "全站文字更清楚、標題更粗，亮版改最多"
   },
   {
    "category": "優化",
    "text": "沒手動選過亮暗的話，全站跟著手機設定；暗版統一成金色"
   }
  ],
  "source": "v5.6.0發布紀錄"
 }, {
  "env": "test",
  "version": "v5.7.0",
  "seq": 14,
  "popup": true,
  "newVersion": "v5.7.0",
  "date": "2026-12-24",
  "title": "自己的方案也能存成圖片",
  "items": [
   {
    "category": "新增",
    "text": "五台計算機：自己填好的內容也能存成圖片，按鈕在「分享連結」旁邊"
   },
   {
    "category": "優化",
    "text": "圖片變短很多：只列有填的內容，手機和電腦存出來一樣大"
   },
   {
    "category": "調整",
    "text": "存好的圖片可以按 ✕ 關掉"
   },
   {
    "category": "調整",
    "text": "圖片加上「一念逍遙計算機」浮水印"
   },
   {
    "category": "修正",
    "text": "偶爾按「存成圖片」沒有反應"
   }
  ],
  "source": "v5.7.0發布紀錄"
 }, {
  "env": "test",
  "version": "v5.8.0",
  "seq": 15,
  "popup": false,
  "newVersion": "v5.8.0",
  "date": "2026-12-24",
  "title": "化靈台一鍵升滿、按鈕列固定",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果計算機：化靈台加「一鍵升滿」，品質和三項等級一次升到最高"
   },
   {
    "category": "調整",
    "text": "五台計算機：分享、存圖、清空那排按鈕，往下滑會固定在最上面"
   },
   {
    "category": "調整",
    "text": "按鈕的提示文字統一放在按鈕下面，字型、大小、顏色也都一樣"
   }
  ],
  "source": "v5.8.0發布紀錄"
 }, {
  "env": "test",
  "version": "v5.8.1",
  "seq": 16,
  "popup": false,
  "newVersion": "v5.8.1",
  "date": "2026-12-24",
  "title": "存圖前先看預覽",
  "items": [
   {
    "category": "調整",
    "text": "存成圖片改成按第一下先看預覽，第二下「確認儲存」才存"
   },
   {
    "category": "修正",
    "text": "偶爾按「存成圖片」會卡住沒反應"
   }
  ],
  "source": "v5.8.1發布紀錄"
 }, {
  "env": "test",
  "version": "v5.8.2",
  "seq": 17,
  "popup": false,
  "newVersion": "v5.8.2",
  "date": "2026-12-24",
  "title": "改名畫面與按鈕排法統一",
  "items": [
   {
    "category": "調整",
    "text": "五個計算機的「改名」畫面和方案按鈕改成一樣，改名時只留名稱、「確認改名」和「取消」"
   },
   {
    "category": "調整",
    "text": "手機上方的「分享連結」「存成圖片」「清空設定」改成一樣寬"
   }
  ],
  "source": "v5.8.2發布紀錄"
 }, {
  "env": "test",
  "version": "v5.9.0",
  "seq": 18,
  "popup": false,
  "newVersion": "v5.9.0",
  "date": "2026-12-24",
  "title": "清除目前與清除目標",
  "items": [
   {
    "category": "新增",
    "text": "裝備、寵物計算機的「清除個別修改」拆成「清除目前」（藍）和「清除目標」（橘）"
   },
   {
    "category": "調整",
    "text": "側欄每一項都有外框，目前這一頁用金框；目錄標題也加上版本號"
   },
   {
    "category": "調整",
    "text": "寵物存成圖片時，三隻靈獸本體排在同一排"
   },
   {
    "category": "調整",
    "text": "五個計算機的儲存方案、清空設定操作完全一樣，用同名儲存要按兩次才會取代"
   }
  ],
  "source": "v5.9.0發布紀錄"
 }, {
  "env": "test",
  "version": "v5.9.1",
  "seq": 19,
  "popup": false,
  "newVersion": "v5.9.1",
  "date": "2026-12-24",
  "title": "畫面更清爽，確認可以取消",
  "items": [
   {
    "category": "新增",
    "text": "所有要按兩次確認的按鈕都多了「取消」，按了什麼都不會動"
   },
   {
    "category": "調整",
    "text": "畫面更清爽：框線變少、說明文字用滿整排、結果數字放大，並加上霧面效果"
   },
   {
    "category": "調整",
    "text": "「清除目前」「清除目標」「清除個別修改」都要按兩次，沒有東西可清時不顯示"
   },
   {
    "category": "調整",
    "text": "裝備、寵物計算機完全用不到的材料改顯示「—」"
   },
   {
    "category": "優化",
    "text": "手機打開「跳轉」時，後面的畫面點不到也滑不動"
   },
   {
    "category": "優化",
    "text": "更新日誌的版本改成卡片，看得出可以點進去"
   },
   {
    "category": "修正",
    "text": "手機往下滑時，上方按鈕和目錄鈕對齊；窄手機的標題不再被登入按鈕蓋住"
   },
   {
    "category": "修正",
    "text": "停在更新日誌時，側欄會標出目前這一頁"
   }
  ],
  "source": "v5.9.1發布紀錄"
 }, {
  "env": "test",
  "version": "v5.10.0",
  "seq": 20,
  "popup": false,
  "newVersion": "v5.10.0",
  "date": "2026-12-24",
  "title": "全新科技風外觀",
  "items": [
   {
    "category": "調整",
    "text": "全站換上科技風外觀：細線框、金色刻度、清楚的數字字型，亮版和暗版都有"
   },
   {
    "category": "調整",
    "text": "側欄每一項加上圖示，目前這一頁用金色亮條標示"
   },
   {
    "category": "調整",
    "text": "存成圖片也換成同一套外觀"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的流派改成左邊法、鬼、儒，右邊體、劍、血；手機由上到下同樣順序"
   },
   {
    "category": "調整",
    "text": "目錄的計算機卡片加上圖示"
   },
   {
    "category": "修正",
    "text": "自訂排序拖曳變順：卡片跟著滑鼠走，電腦可以直接抓整張卡片"
   }
  ],
  "source": "v5.10.0發布紀錄"
 }, {
  "env": "test",
  "version": "v5.11.0",
  "seq": 21,
  "popup": false,
  "newVersion": "v5.11.0",
  "date": "2026-12-24",
  "title": "測試版有自己的資料庫",
  "items": [
   {
    "category": "調整",
    "text": "測試版搬到自己的資料庫，和正式版完全分開；請用原本的 Google 帳號重新登入一次"
   },
   {
    "category": "新增",
    "text": "重新登入後，這台裝置上原本的方案會自動帶過來"
   },
   {
    "category": "調整",
    "text": "匯入正式版改為直接連到正式版，兩邊要登入同一個帳號；備份與還原照舊"
   }
  ],
  "source": "v5.11.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.11.1",
  "seq": 22,
  "popup": false,
  "newVersion": "v5.11.1",
  "date": "2026-12-25",
  "title": "管理頁面修正",
  "items": [
   {
    "category": "修正",
    "text": "管理頁面的備註偶爾沒有存到"
   }
  ],
  "source": "v5.11.1發布紀錄",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v5.11.2",
  "seq": 23,
  "popup": false,
  "newVersion": "v5.11.2",
  "date": "2026-12-25",
  "title": "問題回報修正",
  "items": [
   {
    "category": "修正",
    "text": "「我的問題回報」裡的按鈕偶爾點了沒反應"
   }
  ],
  "source": "v5.11.2發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.12.0",
  "seq": 24,
  "popup": false,
  "newVersion": "v5.12.0",
  "date": "2026-12-25",
  "title": "管理頁面統計",
  "items": [
   {
    "category": "新增",
    "text": "管理頁面顯示累計登入過的人數"
   }
  ],
  "source": "v5.12.0發布紀錄",
  "publicHidden": true
 },
 {
  "env": "test",
  "version": "v5.12.1",
  "seq": 25,
  "popup": false,
  "newVersion": "v5.12.1",
  "date": "2026-12-25",
  "title": "寵物分享順序",
  "items": [
   {
    "category": "調整",
    "text": "寵物計算機的分享畫面和圖片，順序改成血脈、人靈、地靈、天靈"
   }
  ],
  "source": "v5.12.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.13.0",
  "seq": 26,
  "popup": false,
  "newVersion": "v5.13.0",
  "date": "2026-12-25",
  "title": "刷怪後六名與欄位上下限",
  "items": [
   {
    "category": "新增",
    "text": "刷怪計算機的神通排行可以按「顯示後六名」，看第七到十二名（只供參考，不算進清怪效率）"
   },
   {
    "category": "調整",
    "text": "存成圖片時，提醒文字和「取消」放在按鈕下面，和清空設定同一個位置"
   },
   {
    "category": "修正",
    "text": "刷怪計算機的欄位不能再填負數"
   },
   {
    "category": "修正",
    "text": "星痕計算機的屬性最多填到三星最高；換算出來不可能的星數會寫「不合理」"
   }
  ],
  "source": "v5.13.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.14.0",
  "seq": 27,
  "popup": false,
  "newVersion": "v5.14.0",
  "date": "2026-12-25",
  "title": "神通倍率更新",
  "items": [
   {
    "category": "調整",
    "text": "刷怪計算機的大日沉淵改用新算法：傷害會隨目前出怪量和同時出現的怪物上限變動"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的星之燼 殞殺，冷卻時間改為隨出怪量變動（出怪量越多越短，最短 21 秒）"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的無量連斬、修羅三斬改用各自的會心算法"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的永焰燼天訣，出怪量超過 1 隻時倍率改以七成計算"
   },
   {
    "category": "調整",
    "text": "寵物計算機的計算明細，三隻靈獸的本體改成同一排"
   },
   {
    "category": "修正",
    "text": "刷怪計算機更新 9 招神通的倍率：大日沉淵、星之燼 殞殺、永焰燼天訣、永耀鎮獄、聖蠻 涅命如來、聖蠻 六道歸一、無量連斬、天荊木體、神威顯相"
   }
  ],
  "source": "v5.14.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.14.1",
  "seq": 28,
  "popup": false,
  "newVersion": "v5.14.1",
  "date": "2026-12-25",
  "title": "填寫範圍調整",
  "items": [
   {
    "category": "調整",
    "text": "星痕計算機的屬性可填範圍放寬：從零星最低 -1 到三星最高 +1"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的引怪機率加上填寫上限：引魔珠 48%、萬界 140%、域外古路 40%"
   }
  ],
  "source": "v5.14.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.14.2",
  "seq": 29,
  "popup": false,
  "newVersion": "v5.14.2",
  "date": "2026-12-26",
  "title": "匯入視窗外觀",
  "items": [
   {
    "category": "調整",
    "text": "「匯入正式版」視窗的外觀改成和問題回報視窗一樣"
   }
  ],
  "source": "v5.14.2發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.14.3",
  "seq": 30,
  "popup": false,
  "newVersion": "v5.14.3",
  "date": "2026-12-26",
  "title": "選單與畫面小修正",
  "items": [
   {
    "category": "調整",
    "text": "問題回報的「問題類型」清單拿掉不能選的「請選擇問題類型」"
   },
   {
    "category": "修正",
    "text": "「問題類型」清單打開時，後面的按鈕不會再透出來"
   },
   {
    "category": "修正",
    "text": "手機上打開下拉選單時，最後幾項不會再被「跳轉」和「問題回報」擋住"
   },
   {
    "category": "修正",
    "text": "方案名稱的欄位和其他欄位外觀一致；寵物計算機的數字換行更整齊"
   },
   {
    "category": "調整",
    "text": "刷怪計算機選普通怪、菁英怪的欄位改叫「怪物種類」"
   },
   {
    "category": "修正",
    "text": "刷怪計算機在部分螢幕寬度下，「研習倍率」不會再和「分享連結」疊在一起"
   },
   {
    "category": "修正",
    "text": "手機橫放時，確認清空的提醒不會佔掉半個畫面；公告的 ✕ 更好按"
   }
  ],
  "source": "v5.14.3發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.14.4",
  "seq": 31,
  "popup": false,
  "newVersion": "v5.14.4",
  "date": "2026-12-26",
  "title": "匯入視窗上下留空間",
  "items": [
   {
    "category": "修正",
    "text": "手機上「匯入正式版」視窗的方案很多時，上下會留空間，標題和「關閉」不會再被切到"
   }
  ],
  "source": "v5.14.4發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.14.5",
  "seq": 32,
  "popup": false,
  "newVersion": "v5.14.5",
  "date": "2026-12-26",
  "title": "正式版也能匯入測試版",
  "items": [
   {
    "category": "新增",
    "text": "正式版也能把方案匯入測試版了：在這台裝置登入過測試版，正式版側欄就會出現「匯入測試版」"
   }
  ],
  "source": "v5.14.5發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.15.0",
  "seq": 33,
  "popup": false,
  "newVersion": "v5.15.0",
  "date": "2026-12-26",
  "title": "匯入的方案看得出來",
  "items": [
   {
    "category": "新增",
    "text": "從正式版匯入方案後，打開這裡並登入會跳出提醒，列出帶來了哪些方案；看過就不再跳"
   },
   {
    "category": "新增",
    "text": "方案清單裡，匯入的方案會標「正式版匯入」；重新儲存或改名後就不標了"
   }
  ],
  "source": "v5.15.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.15.1",
  "seq": 34,
  "popup": false,
  "newVersion": "v5.15.1",
  "date": "2026-12-26",
  "title": "流派打開才能選境界",
  "items": [
   {
    "category": "調整",
    "text": "刷怪計算機「自身境界」：流派沒打開時不再顯示境界選單，打開後才能選；之前選過的境界會記著"
   }
  ],
  "source": "v5.15.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.15.2",
  "seq": 35,
  "popup": false,
  "newVersion": "v5.15.2",
  "date": "2026-12-26",
  "title": "萬妖果境界名稱更正",
  "items": [
   {
    "category": "修正",
    "text": "萬妖果計算機的「反虛」更正為「返虛」；以前存的方案和分享連結不受影響"
   }
  ],
  "source": "v5.15.2發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.16.0",
  "seq": 36,
  "popup": true,
  "newVersion": "v5.16.0",
  "date": "2026-12-27",
  "title": "新增禮包計算機",
  "items": [
   {
    "category": "新增",
    "text": "新增禮包計算機：填自己買代金的價錢和遊戲進度，兩百多個禮包直接排出 1 元能換到多少機緣；點開可以看內容怎麼算，也能自己填一包來比"
   },
   {
    "category": "新增",
    "text": "同一頁切到「獸潮」：選每層要換幾次、買幾個禮包，算出要打幾隻、存幾顆雷劫珠、拿到哪些輪次獎勵"
   },
   {
    "category": "新增",
    "text": "74 種道具單價都可以自己改，由它推算的道具會一起變；儲存方案、雲端同步、分享連結、存成圖片和其他計算機一樣"
   },
   {
    "category": "調整",
    "text": "儲存方案改成登入後才能用；沒登入時以前存的方案還在，照樣可以載入、改名、刪除，欄位也照樣自動記住"
   },
   {
    "category": "其他",
    "text": "禮包計算機目前只有測試版有，歡迎用「問題回報」告訴我們哪個禮包或數字不對"
   }
  ],
  "source": "v5.16.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.16.1",
  "seq": 37,
  "popup": false,
  "newVersion": "v5.16.1",
  "date": "2026-12-27",
  "title": "獸潮預設更簡單",
  "items": [
   {
    "category": "調整",
    "text": "禮包計算機的獸潮，一打開只先選好「免費」和「300 機緣」買滿，其他禮包和每層兌換次數都從 0 開始；填過的設定不受影響，想換成新的預設按「清空設定」"
   },
   {
    "category": "調整",
    "text": "獸潮結果的「划不划算」改名為「性價比」"
   }
  ],
  "source": "v5.16.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.17.0",
  "seq": 38,
  "popup": false,
  "newVersion": "v5.17.0",
  "date": "2026-12-27",
  "title": "禮包計算機更好找、更好看",
  "items": [
   {
    "category": "新增",
    "text": "每台計算機切換方案時，如果目前的更動還沒儲存，多一顆「不儲存，直接載入」：直接換過去，原本的方案不會被改到"
   },
   {
    "category": "新增",
    "text": "禮包排行可以「隱藏不要的禮包」，按「全部放回排行」就會全部回來"
   },
   {
    "category": "調整",
    "text": "禮包計算機的買代金、我的設定、道具單價收進同一塊「設定」，先列出最常用的五項，其他按一下再展開；道具單價可以用名稱找"
   },
   {
    "category": "調整",
    "text": "禮包計算機加上顏色：左邊色條是禮包種類，前三名有名次牌，數字金色是前 20 名、綠色是前 100 名，道具名稱照品質上色"
   },
   {
    "category": "調整",
    "text": "藍本命可以選「已升滿」，論道商店就不再列出；部分禮包和道具的名稱寫得更清楚"
   }
  ],
  "source": "v5.17.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.17.1",
  "seq": 39,
  "popup": false,
  "newVersion": "v5.17.1",
  "date": "2026-12-27",
  "title": "鹿的價值調整",
  "items": [
   {
    "category": "調整",
    "text": "禮包計算機的「鹿」改成值 20 個紫精魄（原本 10 個），有送鹿的週禮包性價比跟著提高；自己改過鹿的單價不受影響"
   },
   {
    "category": "修正",
    "text": "剛點開禮包就馬上改自選內容時，偶爾會自己收起來，已修正"
   }
  ],
  "source": "v5.17.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.17.2",
  "seq": 40,
  "popup": false,
  "newVersion": "v5.17.2",
  "date": "2026-12-27",
  "title": "數字一樣就同名次",
  "items": [
   {
    "category": "調整",
    "text": "禮包計算機的禮包排行和積分商店，數字一樣就算同名次，例如 1、1、1、4"
   }
  ],
  "source": "v5.17.2發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.18.0",
  "seq": 41,
  "popup": false,
  "newVersion": "v5.18.0",
  "date": "2026-12-27",
  "title": "電腦版側欄圖示列",
  "items": [
   {
    "category": "新增",
    "text": "電腦版側欄收起來時留一條圖示列：圖示直接能按，滑鼠移上去會顯示名稱；按空白處或最上面的圖示就展開"
   },
   {
    "category": "調整",
    "text": "電腦版側欄會跟著視窗高度縮放，視窗比較矮也能一次看到全部，不用捲"
   },
   {
    "category": "新增",
    "text": "禮包計算機的「更多設定」多了「天地真言」：選溢出就不算價值，論道商店和獸潮會一起變；原本的「拿來做什麼」併進「其他」"
   },
   {
    "category": "調整",
    "text": "所有自選禮包都先幫你挑價值最高的搭配，設定改了會跟著換；點開禮包可以自己指定，仙崽夢園的「2蛇/鹿」也能選了"
   }
  ],
  "source": "v5.18.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.19.0",
  "seq": 42,
  "popup": false,
  "newVersion": "v5.19.0",
  "date": "2026-12-27",
  "title": "目錄、手機側欄一頁看完",
  "items": [
   {
    "category": "調整",
    "text": "電腦版目錄會照視窗大小自動調整，一個畫面看到全部計算機，不用捲"
   },
   {
    "category": "調整",
    "text": "手機側欄的選項會照畫面高度調整，一般手機一次就能看到全部"
   },
   {
    "category": "調整",
    "text": "禮包計算機的「設定」「更多設定」和「禮包排行」一打開就是展開的"
   },
   {
    "category": "調整",
    "text": "禮包計算機裡價值是 0 的，數字改成紅色；積分商店可以按「隱藏價值 0 的」收起來"
   },
   {
    "category": "調整",
    "text": "用機緣或天命換的禮包，從積分商店移到「禮包排行」裡"
   },
   {
    "category": "新增",
    "text": "「匯入正式版」加入禮包計算機，在這裡存的禮包方案也能帶到正式版"
   }
  ],
  "source": "v5.19.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.19.1",
  "seq": 43,
  "popup": false,
  "newVersion": "v5.19.1",
  "date": "2026-12-28",
  "title": "禮包計算機的設定全部直接顯示",
  "items": [
   {
    "category": "調整",
    "text": "禮包計算機「我的設定」全部直接顯示，不用再點開"
   }
  ],
  "source": "v5.19.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.19.2",
  "seq": 44,
  "popup": false,
  "newVersion": "v5.19.2",
  "date": "2026-12-28",
  "title": "展開的內容最後就能收合",
  "items": [
   {
    "category": "調整",
    "text": "方塊裡面展開的內容，看到最後就能直接收合，不用再滑回上面：刷怪的後六名、禮包的篩選與排序和每個禮包的算法、萬妖果、寵物、裝備的計算明細"
   },
   {
    "category": "優化",
    "text": "收合之後畫面停在原來的地方，不會跳走"
   }
  ],
  "source": "v5.19.2發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.20.0",
  "seq": 45,
  "popup": false,
  "newVersion": "v5.20.0",
  "date": "2026-12-28",
  "title": "可以加到手機主畫面",
  "items": [
   {
    "category": "新增",
    "text": "可以把測試版加到手機主畫面，變成像 App 一樣：有自己的圖示，點開是全螢幕，沒有網址列。Android 用 Chrome 選單的「加到主畫面」或「安裝應用程式」，iPhone 用 Safari 分享選單的「加入主畫面」"
   },
   {
    "category": "優化",
    "text": "手機狀態列的顏色跟著亮版、暗版一起換"
   }
  ],
  "source": "v5.20.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.20.1",
  "seq": 46,
  "popup": false,
  "newVersion": "v5.20.1",
  "date": "2026-12-28",
  "title": "主畫面圖示不再被切到",
  "items": [
   {
    "category": "修正",
    "text": "加到手機主畫面後，圖示上的「一」和「測試」會被切掉，已修正。裝過的人要移除圖示再裝一次，才會換成新的"
   }
  ],
  "source": "v5.20.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.21.0",
  "seq": 47,
  "popup": false,
  "newVersion": "v5.21.0",
  "date": "2026-12-30",
  "title": "目錄可以直接安裝 App",
  "items": [
   {
    "category": "新增",
    "text": "目錄上方多了「安裝 App」，和「自訂排序」同一排。Android 和電腦的瀏覽器按了會直接跳出安裝視窗；iPhone 和還不能直接跳的瀏覽器，按了會在下面寫步驟。已經在 App 裡就不顯示"
   }
  ],
  "source": "v5.21.0發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.21.1",
  "seq": 48,
  "popup": false,
  "newVersion": "v5.21.1",
  "date": "2026-12-30",
  "title": "側欄的目錄移到最上面",
  "items": [
   {
    "category": "調整",
    "text": "側欄最上面改成「目錄」，「更新日誌」移到它的下一個"
   }
  ],
  "source": "v5.21.1發布紀錄"
 },
 {
  "env": "test",
  "version": "v5.21.2",
  "seq": 49,
  "popup": false,
  "newVersion": "v5.21.2",
  "date": "2026-12-30",
  "title": "側欄的更新日誌移到下面",
  "items": [
   {
    "category": "調整",
    "text": "側欄的「更新日誌」移到所有計算機和匯入的下面"
   }
  ],
  "source": "v5.21.2發布紀錄"
 },









 {
  "env": "formal",
  "version": "v4",
  "seq": 2,
  "newVersion": "v1.1.0",
  "date": "2026-12-18",
  "title": "四個計算機都能儲存方案",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果加入儲存方案，四個計算機的儲存方式統一"
   },
   {
    "category": "優化",
    "text": "方案文案與間距更一致"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v7",
  "seq": 3,
  "newVersion": "v1.1.1",
  "date": "2026-12-18",
  "title": "儲存方案排版定版",
  "items": [
   {
    "category": "優化",
    "text": "儲存方案展開／收合箭頭統一"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v14",
  "seq": 4,
  "newVersion": "v2.0.0",
  "date": "2026-12-19",
  "title": "萬妖果進度可超過 100%",
  "items": [
   {
    "category": "調整",
    "text": "進度超過 100% 時完整顯示超出的部分"
   },
   {
    "category": "修正",
    "text": "同步相關問題修正"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v16",
  "seq": 5,
  "newVersion": "v2.1.0",
  "date": "2026-12-19",
  "title": "目錄可自訂排序",
  "items": [
   {
    "category": "新增",
    "text": "可依自己的使用習慣調整目錄順序，登入後跨裝置同步"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v19",
  "seq": 6,
  "newVersion": "v2.1.1",
  "date": "2026-12-19",
  "title": "同步狀態與離線修正",
  "items": [
   {
    "category": "新增",
    "text": "帳號旁雲端圖示顯示同步狀態"
   },
   {
    "category": "修正",
    "text": "離線時取消排序，不再誤顯示已同步"
   },
   {
    "category": "優化",
    "text": "公告亮版／暗版配色統一"
   }
  ],
  "source": "正式版里程碑"
 },
 {
  "env": "formal",
  "version": "v38",
  "seq": 7,
  "newVersion": "v3.0.0",
  "date": "2026-12-21",
  "title": "問題回報可以接著聊",
  "items": [
   {
    "category": "新增",
    "text": "可在同一則回報中接續對話並查看歷史訊息"
   },
   {
    "category": "新增",
    "text": "有新回覆時顯示未讀提醒"
   },
   {
    "category": "優化",
    "text": "介面與手機排版改善"
   }
  ],
  "source": "v38發布結案"
 },
 {
  "env": "formal",
  "version": "v3.1.0",
  "seq": 8,
  "newVersion": "v3.1.0",
  "date": "2026-12-22",
  "title": "寵物計算機更好用",
  "items": [
   {
    "category": "新增",
    "text": "寵物計算機可清空設定、複製目前至目標、快速選擇化形等級"
   },
   {
    "category": "調整",
    "text": "血脈名稱改為下品、中品、上品、珍品；「三靈」改稱「化形」；超過上限的等級會提示修正"
   },
   {
    "category": "優化",
    "text": "寵物卡片可收合，結果先顯示缺少數量"
   }
  ],
  "source": "v3.1.0發布結案"
 },
 {
  "env": "formal",
  "version": "v3.1.1",
  "seq": 9,
  "newVersion": "v3.1.1",
  "date": "2026-12-22",
  "title": "首次登入可直接使用方案",
  "items": [
   {
    "category": "修正",
    "text": "新裝置第一次登入時，方案載入與儲存按了沒反應、需重新整理才正常的問題"
   }
  ],
  "source": "v3.1.1發布結案"
 },
 {
  "env": "formal",
  "version": "v3.1.2",
  "seq": 10,
  "newVersion": "v3.1.2",
  "date": "2026-12-23",
  "title": "畫面較矮時，側欄可以往下滑",
  "items": [
   {
    "category": "修正",
    "text": "視窗高度不足時，側欄底部的亮暗切換按鈕被切掉、點不到的問題"
   }
  ],
  "source": "v3.1.2發布結案"
 },
 {
  "env": "formal",
  "version": "v3.2.0",
  "seq": 11,
  "newVersion": "v3.2.0",
  "date": "2026-12-23",
  "title": "新增裝備計算機",
  "items": [
   {
    "category": "新增",
    "text": "填目前與目標的祭煉、精煉，算出靈塵、鑄器石、補天玉、補天玉髓還缺或多出多少；可儲存方案，也能用連結分享給別人看"
   }
  ],
  "source": "v3.2.0發布結案"
 },
 {
  "env": "formal",
  "version": "v3.3.0",
  "seq": 12,
  "popup": true,
  "newVersion": "v3.3.0",
  "date": "2026-12-23",
  "title": "新增更新日誌",
  "items": [
   {
    "category": "新增",
    "text": "左側選單新增更新日誌，可查看每個版本改了什麼，也能搜尋版本號或關鍵字"
   },
   {
    "category": "新增",
    "text": "有新版本時會通知一次，還沒看過的更新會顯示紅點"
   }
  ],
  "source": "v3.3.0發布結案"
 },
 {
  "env": "formal",
  "version": "v3.3.1",
  "seq": 13,
  "popup": true,
  "newVersion": "v3.3.1",
  "date": "2026-12-23",
  "title": "寵物換色與萬妖果預設",
  "items": [
   {
    "category": "調整",
    "text": "寵物計算機的「目前」改成藍色、「目標」改成橘色，和裝備計算機一致"
   },
   {
    "category": "調整",
    "text": "萬妖果計算機的「主修在位面最高境界」預設改成「是」；已經儲存的設定和方案不受影響"
   }
  ],
  "source": "v3.3.1發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.3.2",
  "seq": 14,
  "newVersion": "v3.3.2",
  "date": "2026-12-23",
  "title": "日誌版面間距",
  "items": [
   {
    "category": "修正",
    "text": "更新日誌頁的內容不再和上方公告黏在一起"
   }
  ],
  "source": "v3.3.2發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.3.3",
  "seq": 15,
  "newVersion": "v3.3.3",
  "date": "2026-12-23",
  "title": "裝備仙魔欄位與標籤配色",
  "items": [
   {
    "category": "調整",
    "text": "裝備計算機的仙魔法寶欄位改成同色排在一起：藍色是目前、橘色是目標"
   },
   {
    "category": "調整",
    "text": "法寶格子裡的「目前仙魔」改成藍色、「目標仙魔」改成橘色"
   }
  ],
  "source": "v3.3.3發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.3.4",
  "seq": 16,
  "newVersion": "v3.3.4",
  "date": "2026-12-23",
  "title": "仙魔併入一鍵設定",
  "items": [
   {
    "category": "調整",
    "text": "裝備計算機的仙魔法寶併入一鍵設定，件數改成按鈕直接點，古寶放在旁邊；已經儲存的設定和方案不受影響"
   }
  ],
  "source": "v3.3.4發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.4.0",
  "seq": 17,
  "popup": true,
  "newVersion": "v3.4.0",
  "date": "2026-12-23",
  "title": "分享、清空與手機跳轉",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果、星痕、寵物：可以分享設定，對方只能看，不會動到自己的資料"
   },
   {
    "category": "新增",
    "text": "萬妖果、星痕：可以清空設定，已儲存方案不受影響"
   },
   {
    "category": "新增",
    "text": "萬妖果、星痕、寵物、裝備：手機版右下角有跳轉選單"
   },
   {
    "category": "調整",
    "text": "寵物：不用填背包，直接算每隻缺多少本體、三隻合計缺多少精魄；本體和紫色精魄不再互換"
   },
   {
    "category": "調整",
    "text": "寵物：目標沒改就跟著目前，換血脈時天地人自動調整到可用範圍"
   },
   {
    "category": "調整",
    "text": "寵物：清空設定會連目標一起清空"
   },
   {
    "category": "調整",
    "text": "萬妖果：計算境界預設跟著主修境界"
   },
   {
    "category": "調整",
    "text": "裝備：沒有仙魔時不顯示古寶"
   }
  ],
  "source": "v3.4.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.5.0",
  "seq": 18,
  "popup": true,
  "newVersion": "v3.5.0",
  "date": "2026-12-23",
  "title": "電腦側欄可收合調寬",
  "items": [
   {
    "category": "新增",
    "text": "電腦版側欄：按左上角圖示可收合，收合後滑鼠移過去會浮出"
   },
   {
    "category": "新增",
    "text": "電腦版側欄：拖右側邊線可調寬度，拖到最左邊會收合"
   }
  ],
  "source": "v3.5.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.5.1",
  "seq": 19,
  "newVersion": "v3.5.1",
  "date": "2026-12-23",
  "title": "分享連結標明是分享",
  "items": [
   {
    "category": "調整",
    "text": "分享連結貼到 Discord 等聊天軟體時，預覽會寫明是別人分享的設定；以前的分享連結照樣能用"
   }
  ],
  "source": "v3.5.1發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.6.0",
  "seq": 20,
  "popup": true,
  "newVersion": "v3.6.0",
  "date": "2026-12-24",
  "title": "計算機操作更一致",
  "items": [
   {
    "category": "新增",
    "text": "分享畫面：可以存成圖片"
   },
   {
    "category": "新增",
    "text": "萬妖果：計算結果獨立成一張卡，也能看計算明細"
   },
   {
    "category": "調整",
    "text": "刷怪：清空設定要按兩次才會清掉，避免按錯"
   },
   {
    "category": "調整",
    "text": "刷怪：打開別人分享的設定只能看，按「套用到我的設定」才會換成對方的"
   },
   {
    "category": "調整",
    "text": "裝備：分享的一鍵設定只列境界、仙魔、古寶"
   },
   {
    "category": "調整",
    "text": "寵物：天地人只列出能選的等級"
   },
   {
    "category": "調整",
    "text": "寵物、裝備：還沒填的時候，結果顯示「—」"
   },
   {
    "category": "調整",
    "text": "目錄：自訂排序在手機上也能拖曳"
   },
   {
    "category": "調整",
    "text": "刷怪、萬妖果、星痕：下拉選單和其他計算機一樣"
   },
   {
    "category": "優化",
    "text": "全站文字更清楚、標題更粗，亮版改最多"
   },
   {
    "category": "優化",
    "text": "沒手動選過亮暗的話，全站跟著手機設定；暗版統一成金色"
   }
  ],
  "source": "v3.6.0發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.7.0",
  "seq": 21,
  "popup": true,
  "newVersion": "v3.7.0",
  "date": "2026-12-24",
  "title": "自己的方案也能存成圖片",
  "items": [
   {
    "category": "新增",
    "text": "五台計算機：自己填好的內容也能存成圖片，按鈕在「分享連結」旁邊"
   },
   {
    "category": "優化",
    "text": "圖片變短很多：只列有填的內容，手機和電腦存出來一樣大"
   },
   {
    "category": "調整",
    "text": "存好的圖片可以按 ✕ 關掉"
   },
   {
    "category": "調整",
    "text": "圖片加上「一念逍遙計算機」浮水印"
   },
   {
    "category": "修正",
    "text": "偶爾按「存成圖片」沒有反應"
   }
  ],
  "source": "v3.7.0發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.8.0",
  "seq": 22,
  "popup": false,
  "newVersion": "v3.8.0",
  "date": "2026-12-24",
  "title": "化靈台一鍵升滿、按鈕列固定",
  "items": [
   {
    "category": "新增",
    "text": "萬妖果計算機：化靈台加「一鍵升滿」，品質和三項等級一次升到最高"
   },
   {
    "category": "調整",
    "text": "五台計算機：分享、存圖、清空那排按鈕，往下滑會固定在最上面"
   },
   {
    "category": "調整",
    "text": "按鈕的提示文字統一放在按鈕下面，字型、大小、顏色也都一樣"
   }
  ],
  "source": "v3.8.0發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.8.1",
  "seq": 23,
  "popup": false,
  "newVersion": "v3.8.1",
  "date": "2026-12-24",
  "title": "存圖前先看預覽",
  "items": [
   {
    "category": "調整",
    "text": "存成圖片改成按第一下先看預覽，第二下「確認儲存」才存"
   },
   {
    "category": "修正",
    "text": "偶爾按「存成圖片」會卡住沒反應"
   }
  ],
  "source": "v3.8.1發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.8.2",
  "seq": 24,
  "popup": false,
  "newVersion": "v3.8.2",
  "date": "2026-12-24",
  "title": "改名畫面與按鈕排法統一",
  "items": [
   {
    "category": "調整",
    "text": "五個計算機的「改名」畫面和方案按鈕改成一樣，改名時只留名稱、「確認改名」和「取消」"
   },
   {
    "category": "調整",
    "text": "手機上方的「分享連結」「存成圖片」「清空設定」改成一樣寬"
   }
  ],
  "source": "v3.8.2發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.9.0",
  "seq": 25,
  "popup": false,
  "newVersion": "v3.9.0",
  "date": "2026-12-24",
  "title": "清除目前與清除目標",
  "items": [
   {
    "category": "新增",
    "text": "裝備、寵物計算機的「清除個別修改」拆成「清除目前」（藍）和「清除目標」（橘）"
   },
   {
    "category": "調整",
    "text": "側欄每一項都有外框，目前這一頁用金框；目錄標題也加上版本號"
   },
   {
    "category": "調整",
    "text": "寵物存成圖片時，三隻靈獸本體排在同一排"
   },
   {
    "category": "調整",
    "text": "五個計算機的儲存方案、清空設定操作完全一樣，用同名儲存要按兩次才會取代"
   }
  ],
  "source": "v3.9.0發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.9.1",
  "seq": 26,
  "popup": false,
  "newVersion": "v3.9.1",
  "date": "2026-12-24",
  "title": "畫面更清爽，確認可以取消",
  "items": [
   {
    "category": "新增",
    "text": "所有要按兩次確認的按鈕都多了「取消」，按了什麼都不會動"
   },
   {
    "category": "調整",
    "text": "畫面更清爽：框線變少、說明文字用滿整排、結果數字放大，並加上霧面效果"
   },
   {
    "category": "調整",
    "text": "「清除目前」「清除目標」「清除個別修改」都要按兩次，沒有東西可清時不顯示"
   },
   {
    "category": "調整",
    "text": "裝備、寵物計算機完全用不到的材料改顯示「—」"
   },
   {
    "category": "優化",
    "text": "手機打開「跳轉」時，後面的畫面點不到也滑不動"
   },
   {
    "category": "優化",
    "text": "更新日誌的版本改成卡片，看得出可以點進去"
   },
   {
    "category": "修正",
    "text": "手機往下滑時，上方按鈕和目錄鈕對齊；窄手機的標題不再被登入按鈕蓋住"
   },
   {
    "category": "修正",
    "text": "停在更新日誌時，側欄會標出目前這一頁"
   }
  ],
  "source": "v3.9.1發布紀錄"
 }, {
  "env": "formal",
  "version": "v3.10.0",
  "seq": 27,
  "popup": false,
  "newVersion": "v3.10.0",
  "date": "2026-12-24",
  "title": "全新科技風外觀",
  "items": [
   {
    "category": "調整",
    "text": "全站換上科技風外觀：細線框、金色刻度、清楚的數字字型，亮版和暗版都有"
   },
   {
    "category": "調整",
    "text": "側欄每一項加上圖示，目前這一頁用金色亮條標示"
   },
   {
    "category": "調整",
    "text": "存成圖片也換成同一套外觀"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的流派改成左邊法、鬼、儒，右邊體、劍、血；手機由上到下同樣順序"
   },
   {
    "category": "調整",
    "text": "目錄的計算機卡片加上圖示"
   },
   {
    "category": "修正",
    "text": "自訂排序拖曳變順：卡片跟著滑鼠走，電腦可以直接抓整張卡片"
   }
  ],
  "source": "v3.10.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.10.1",
  "seq": 28,
  "popup": false,
  "newVersion": "v3.10.1",
  "date": "2026-12-25",
  "title": "問題回報修正",
  "items": [
   {
    "category": "修正",
    "text": "處理問題回報時，備註偶爾沒有存到"
   }
  ],
  "source": "v3.10.1發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.11.0",
  "seq": 29,
  "popup": false,
  "newVersion": "v3.11.0",
  "date": "2026-12-25",
  "title": "問題回報修正與寵物分享順序",
  "items": [
   {
    "category": "調整",
    "text": "寵物計算機的分享畫面和圖片，順序改成血脈、人靈、地靈、天靈"
   },
   {
    "category": "修正",
    "text": "「我的問題回報」裡的按鈕偶爾點了沒反應"
   }
  ],
  "source": "v3.11.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.12.0",
  "seq": 30,
  "popup": false,
  "newVersion": "v3.12.0",
  "date": "2026-12-25",
  "title": "刷怪後六名與欄位上下限",
  "items": [
   {
    "category": "新增",
    "text": "刷怪計算機的神通排行可以按「顯示後六名」，看第七到十二名（只供參考，不算進清怪效率）"
   },
   {
    "category": "調整",
    "text": "存成圖片時，提醒文字和「取消」放在按鈕下面，和清空設定同一個位置"
   },
   {
    "category": "修正",
    "text": "刷怪計算機的欄位不能再填負數"
   },
   {
    "category": "修正",
    "text": "星痕計算機的屬性最多填到三星最高；換算出來不可能的星數會寫「不合理」"
   }
  ],
  "source": "v3.12.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.13.0",
  "seq": 31,
  "popup": false,
  "newVersion": "v3.13.0",
  "date": "2026-12-25",
  "title": "神通倍率更新",
  "items": [
   {
    "category": "調整",
    "text": "刷怪計算機的大日沉淵改用新算法：傷害會隨目前出怪量和同時出現的怪物上限變動"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的星之燼 殞殺，冷卻時間改為隨出怪量變動（出怪量越多越短，最短 21 秒）"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的無量連斬、修羅三斬改用各自的會心算法"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的永焰燼天訣，出怪量超過 1 隻時倍率改以七成計算"
   },
   {
    "category": "調整",
    "text": "寵物計算機的計算明細，三隻靈獸的本體改成同一排"
   },
   {
    "category": "修正",
    "text": "刷怪計算機更新 9 招神通的倍率：大日沉淵、星之燼 殞殺、永焰燼天訣、永耀鎮獄、聖蠻 涅命如來、聖蠻 六道歸一、無量連斬、天荊木體、神威顯相"
   }
  ],
  "source": "v3.13.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.13.1",
  "seq": 32,
  "popup": false,
  "newVersion": "v3.13.1",
  "date": "2026-12-25",
  "title": "填寫範圍調整",
  "items": [
   {
    "category": "調整",
    "text": "星痕計算機的屬性可填範圍放寬：從零星最低 -1 到三星最高 +1"
   },
   {
    "category": "調整",
    "text": "刷怪計算機的引怪機率加上填寫上限：引魔珠 48%、萬界 140%、域外古路 40%"
   }
  ],
  "source": "v3.13.1發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.13.2",
  "seq": 33,
  "popup": false,
  "newVersion": "v3.13.2",
  "date": "2026-12-26",
  "title": "選單與畫面小修正",
  "items": [
   {
    "category": "調整",
    "text": "問題回報的「問題類型」清單拿掉不能選的「請選擇問題類型」"
   },
   {
    "category": "修正",
    "text": "「問題類型」清單打開時，後面的按鈕不會再透出來"
   },
   {
    "category": "修正",
    "text": "手機上打開下拉選單時，最後幾項不會再被「跳轉」和「問題回報」擋住"
   },
   {
    "category": "修正",
    "text": "方案名稱的欄位和其他欄位外觀一致；寵物計算機的數字換行更整齊"
   },
   {
    "category": "調整",
    "text": "刷怪計算機選普通怪、菁英怪的欄位改叫「怪物種類」"
   },
   {
    "category": "修正",
    "text": "刷怪計算機在部分螢幕寬度下，「研習倍率」不會再和「分享連結」疊在一起"
   },
   {
    "category": "修正",
    "text": "手機橫放時，確認清空的提醒不會佔掉半個畫面；公告的 ✕ 更好按"
   }
  ],
  "source": "v3.13.2發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.14.0",
  "seq": 34,
  "popup": false,
  "newVersion": "v3.14.0",
  "date": "2026-12-26",
  "title": "把方案帶到測試版",
  "items": [
   {
    "category": "新增",
    "text": "登入過測試版的玩家，側欄會多「匯入測試版」，可以把這裡儲存的方案帶到測試版；自己勾選要帶哪些，同名會先提醒，匯入前自動備份，可以還原"
   },
   {
    "category": "新增",
    "text": "登入過測試版的玩家，側欄也看得到「前往測試版」"
   },
   {
    "category": "其他",
    "text": "以這台裝置用同一個 Google 帳號登入過測試版為準；換了裝置，先在那台登入一次測試版就會出現"
   }
  ],
  "source": "v3.14.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.15.0",
  "seq": 35,
  "popup": false,
  "newVersion": "v3.15.0",
  "date": "2026-12-26",
  "title": "匯入的方案看得出來",
  "items": [
   {
    "category": "新增",
    "text": "從測試版匯入方案後，打開這裡並登入會跳出提醒，列出帶來了哪些方案；看過就不再跳"
   },
   {
    "category": "新增",
    "text": "方案清單裡，匯入的方案會標「測試版匯入」；重新儲存或改名後就不標了"
   }
  ],
  "source": "v3.15.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.15.1",
  "seq": 36,
  "popup": false,
  "newVersion": "v3.15.1",
  "date": "2026-12-26",
  "title": "流派打開才能選境界",
  "items": [
   {
    "category": "調整",
    "text": "刷怪計算機「自身境界」：流派沒打開時不再顯示境界選單，打開後才能選；之前選過的境界會記著"
   }
  ],
  "source": "v3.15.1發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.15.2",
  "seq": 37,
  "popup": false,
  "newVersion": "v3.15.2",
  "date": "2026-12-26",
  "title": "萬妖果境界名稱更正",
  "items": [
   {
    "category": "修正",
    "text": "萬妖果計算機的「反虛」更正為「返虛」；以前存的方案和分享連結不受影響"
   }
  ],
  "source": "v3.15.2發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.16.0",
  "seq": 38,
  "popup": true,
  "newVersion": "v3.16.0",
  "date": "2026-12-28",
  "title": "新增禮包計算機",
  "items": [
   {
    "category": "新增",
    "text": "新增禮包計算機：填自己買代金的價錢和遊戲進度，兩百多個禮包直接排出 1 元能換到多少機緣；點開可以看內容怎麼算，也能自己填一包來比"
   },
   {
    "category": "新增",
    "text": "同一頁切到「獸潮」：選每層要換幾次、買幾個禮包，算出要打幾隻、存幾顆雷劫珠、拿到哪些輪次獎勵"
   },
   {
    "category": "新增",
    "text": "74 種道具單價都可以自己改；自選禮包會先挑價值最高的搭配，也能自己指定，不要的禮包可以隱藏"
   },
   {
    "category": "調整",
    "text": "儲存方案改成登入後才能用，六台計算機都一樣；沒登入時以前存的方案還在，照樣可以載入、改名、刪除，填的內容也照樣自動記住"
   },
   {
    "category": "新增",
    "text": "切換方案時如果目前的更動還沒儲存，多一顆「不儲存，直接載入」：直接換過去，原本的方案不會被改到"
   },
   {
    "category": "新增",
    "text": "「匯入測試版」加入禮包計算機，禮包的方案也能帶過去"
   },
   {
    "category": "調整",
    "text": "手機側欄的選項會照畫面高度調整，一般手機一次就能看到全部"
   },
   {
    "category": "調整",
    "text": "電腦版側欄收起來時留一條圖示列：圖示直接能按，滑鼠移上去會顯示名稱；側欄高度也會跟著視窗縮放，不用捲"
   },
   {
    "category": "調整",
    "text": "電腦版目錄會照視窗大小自動調整，一個畫面看到全部計算機，不用捲"
   }
  ],
  "source": "v3.16.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.16.1",
  "seq": 39,
  "popup": false,
  "newVersion": "v3.16.1",
  "date": "2026-12-28",
  "title": "禮包計算機的設定全部直接顯示",
  "items": [
   {
    "category": "調整",
    "text": "禮包計算機「我的設定」全部直接顯示，不用再點開"
   }
  ],
  "source": "v3.16.1發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.16.2",
  "seq": 40,
  "popup": false,
  "newVersion": "v3.16.2",
  "date": "2026-12-28",
  "title": "展開的內容最後就能收合",
  "items": [
   {
    "category": "調整",
    "text": "方塊裡面展開的內容，看到最後就能直接收合，不用再滑回上面：刷怪的後六名、禮包的篩選與排序和每個禮包的算法、萬妖果、寵物、裝備的計算明細"
   },
   {
    "category": "優化",
    "text": "收合之後畫面停在原來的地方，不會跳走"
   }
  ],
  "source": "v3.16.2發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.17.0",
  "seq": 41,
  "popup": false,
  "newVersion": "v3.17.0",
  "date": "2026-12-29",
  "title": "可以加到手機主畫面",
  "items": [
   {
    "category": "新增",
    "text": "可以把網站加到手機主畫面，變成像 App 一樣：有自己的圖示，點開是全螢幕，沒有網址列。Android 用瀏覽器選單的「加到主畫面」或「安裝應用程式」，iPhone 用 Safari 分享選單的「加入主畫面」"
   },
   {
    "category": "優化",
    "text": "手機狀態列的顏色跟著亮版、暗版一起換"
   }
  ],
  "source": "v3.17.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.18.0",
  "seq": 42,
  "popup": false,
  "newVersion": "v3.18.0",
  "date": "2026-12-30",
  "title": "目錄可以直接安裝 App",
  "items": [
   {
    "category": "新增",
    "text": "目錄上方多了「安裝 App」，和「自訂排序」同一排。Android 和電腦的瀏覽器按了會直接跳出安裝視窗；iPhone 和還不能直接跳的瀏覽器，按了會在下面寫步驟。已經在 App 裡就不顯示"
   }
  ],
  "source": "v3.18.0發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.18.1",
  "seq": 43,
  "popup": false,
  "newVersion": "v3.18.1",
  "date": "2026-12-30",
  "title": "側欄的目錄移到最上面",
  "items": [
   {
    "category": "調整",
    "text": "側欄最上面改成「目錄」，「更新日誌」移到它的下一個"
   }
  ],
  "source": "v3.18.1發布紀錄"
 },
 {
  "env": "formal",
  "version": "v3.18.2",
  "seq": 44,
  "popup": false,
  "newVersion": "v3.18.2",
  "date": "2026-12-30",
  "title": "側欄的更新日誌移到下面",
  "items": [
   {
    "category": "調整",
    "text": "側欄的「更新日誌」移到所有計算機和匯入的下面"
   }
  ],
  "source": "v3.18.2發布紀錄"
 },








 {
  "env": "formal",
  "version": "初版",
  "seq": 1,
  "newVersion": "v1.0.0",
  "date": "",
  "title": "計算機小站建立",
  "items": [
   {
    "category": "新增",
    "text": "刷怪計算機上線，其後陸續加入萬妖果、星痕與寵物計算機"
   },
   {
    "category": "新增",
    "text": "目錄、側欄與公告"
   },
   {
    "category": "新增",
    "text": "Google 登入後可雲端同步設定與儲存方案"
   }
  ],
  "source": "DEVELOPMENT_HISTORY最初建立"
 }
];
if(typeof module!=="undefined"&&module.exports){module.exports=DATA;return;}
window.ChangelogHistoryData=DATA;})();

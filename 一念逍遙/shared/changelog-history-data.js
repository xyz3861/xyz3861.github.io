/* 更新日誌資料（唯一來源，隨網站發布；公開只顯示新版號 newVersion 與玩家文案，version 僅內部追溯）。
   publicHidden 不進公開列表/搜尋/圖鑑；初版日期未知（date 留空、顯示日期未知）。
   發新日誌：加一筆並給 seq（同環境最大值加一，不可重用或改動既有 seq）；
   需要進站通知時加 "popup": true，否則只亮紅點。
   env formal 的條目須與測試版同名檔完全相同（測試鎖定）。 */
(function(){var DATA=[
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

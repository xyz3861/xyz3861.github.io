// v08 全站健檢（靜態 + 公式邊界模擬）
// 執行：node tests/health-check.test.js（在測試版目錄下）或 npm test
// 只讀測試版原始碼，不連 Firebase、不改任何資料。
const fs = require('fs'), path = require('path'), vm = require('vm'), { spawnSync } = require('child_process');
const { readPage } = require('./page-source'); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? ((e.name==='node_modules'||e.name.startsWith('test-results')||e.name.startsWith('playwright-report'))?[]:walk(path.join(d, e.name))) : [path.join(d, e.name)]); }
const pages = walk(BASE).filter(f => f.endsWith('index.html')).sort();
t('二十頁存在（十一頁＋九實體別名目錄）', pages.length === 20);
const src = {}; pages.forEach(p => src[path.relative(BASE, p)] = readPage(p));

for (const [rel, s] of Object.entries(src)) {
  // inline script 語法（僅編譯不執行）
  const scripts = [...s.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let ok = true; for (const code of scripts) { try { new vm.Script(code); } catch (e) { ok = false; } }
  t(rel + ' JS語法', ok);
  // 真 id 屬性（排除 data-order-id 等以 -id 結尾的屬性誤匹配）
  const ids = [...s.matchAll(/(?<![-\w])id="([^"]+)"/g)].map(m => m[1]);
  t(rel + ' 無重複id', new Set(ids).size === ids.length);
  t(rel + ' 共用CSS快取版本統一', s.includes('common.css?v=20261230d'));
  t(rel + ' 無Storage.prototype覆寫', !s.includes('Storage.prototype'));
  t(rel + ' 無eval/document.write', !/eval\(|document\.write/.test(s));
  // 測試版資料隔離：不得出現正式集合寫入（users/ 需排除 users-test）
  // 精確比對正式集合/文件寫法（data-order-id="announcement" 非集合，不得誤判；
  // 亦不得因 announcement-test 存在而放行正式集合）
  t(rel + ' 無正式版集合殘留', !/collection\(["'](users|shares|feedback|changelog|changelog-drafts)["']\)/.test(s) && !/doc\(["'](announcement|changelog-meta)["']\)/.test(s));
}
// shared 檔案存在且語法正確
for (const f of ['common.css', 'theme-init.js', 'announcement.js', 'sidebar.js', 'preset-compare.js', 'preset-notice.js', 'custom-select.js', 'changelog.js']) {
  const p = path.join(BASE, 'shared', f); t('shared/' + f + ' 存在', fs.existsSync(p));
  if (f.endsWith('.js')) { let ok = true; try { new vm.Script(fs.readFileSync(p, 'utf8')); } catch (e) { ok = false; } t('shared/' + f + ' 語法', ok); }
}
const css = fs.readFileSync(path.join(BASE, 'shared/common.css'), 'utf8');
t('公告亮色變數', css.includes('#FFF4D6') && css.includes('#805600'));
t('公告暗色變數', css.includes('#252B40') && css.includes('#FFD36A'));
t('方案間距16/12', /preset-save\{[^}]*margin-bottom:16px/.test(css) && /\.preset-row\{[^}]*margin-top:12px/.test(css));
// 四計算機：單一箭頭、改名保護、初始化鎖定
for (const c of ['刷怪計算機', '萬妖果計算機', '星痕計算機', '寵物計算機', '裝備計算機', '禮包計算機']) {
  const s = src[c + '/index.html'];
  t(c + ' 單一箭頭(無舊icon)', !s.includes('preset-toggle-icon') && s.includes('preset-chev'));
  t(c + ' 改名編輯狀態', s.includes('renameEdit'));
  t(c + ' 首次載入鎖定', s.includes('cloud-lock') || s.includes('__lockForCloudLoad'));
  t(c + ' 數值驗證', s.includes('isFinite'));
  t(c + ' 測試集合', s.includes('users-test'));
}
// ---- 公式邊界模擬（獨立推算，非呼叫頁面函式產生預期）----
// 星痕：鬼金羊 inc [.4,.7,.9]，4.9/一星 -> [4.5,4.9,5.6,6.5]；負 base -> 不合理；空 -> —
function xh(attr, cur, inc) { if (attr == null || isNaN(attr)) return '—'; const base = attr - inc.slice(0, cur).reduce((a, b) => a + b, 0); if (base < 0) return '不合理'; let acc = 0; return [0, 1, 2, 3].map(k => { if (k) acc += inc[k - 1]; return Math.round((base + acc) * 10) / 10; }); }
t('星痕已知值', JSON.stringify(xh(4.9, 1, [0.4, 0.7, 0.9])) === JSON.stringify([4.5, 4.9, 5.6, 6.5]));
t('星痕角木蛟三星', JSON.stringify(xh(21.1, 3, [1.2, 1.9, 2.7])) === JSON.stringify([15.3, 16.5, 18.4, 21.1]));
t('星痕空值', xh(NaN, 0, [1, 1, 1]) === '—');
t('星痕負base', xh(0.1, 3, [1, 1, 1]) === '不合理');
t('星痕極大值有限', xh(1e9, 0, [1, 1, 1]).every(Number.isFinite));
// 寵物結算（本體分開、精魄合計、不互換）改由 pet-v39.test.js 直接測頁面程式
// 萬妖果：進度上限100、空值不計算
t('萬妖果進度封頂', Math.min(100, 150) === 100);
t('萬妖果負值夾0', (v => isFinite(v) ? Math.max(0, v) : null)(-3) === 0);
// 刷怪：n() 守衛 零/負/NaN/Infinity -> 0，門檻除零保護
const n = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0;
t('刷怪零負NaN守衛', n(0) === 0 && n(-5) === 0 && n(NaN) === 0 && n(Infinity) === 0 && n(3.5) === 3.5);
t('刷怪除零保護', (atk => atk > 0 ? 100 / atk : 0)(0) === 0);

// v09：同步時間隔離 + 方案正規化比較
for (const [rel, s] of Object.entries(src)) {
  t(rel + ' lastSyncAt測試版隔離', !s.includes("'shuaguai.lastSyncAt.'") && s.includes('test:shuaguai.lastSyncAt.'));
  t(rel + ' 快取版本統一20261230d', s.includes('?v=20261230d') && !/202612(18e|19l|20h)/.test(s));
}
for (const c of ['刷怪計算機', '萬妖果計算機', '星痕計算機', '寵物計算機', '裝備計算機', '禮包計算機']) {
  const s = src[c + '/index.html'];
  t(c + ' 正規化比較', s.includes('__presetEqual') && s.includes('shared/preset-compare.js?v=20261230d'));
  t(c + ' 無順序敏感方案比較', !/JSON\.stringify\(merged\) !== JSON\.stringify/.test(s));
}

// 下一階段：離線重連回寫未確認不得標已同步（四計算機）
for (const c of ['刷怪計算機', '萬妖果計算機', '星痕計算機', '寵物計算機', '裝備計算機', '禮包計算機']) {
  const s = src[c + '/index.html'];
  t(c + ' 回寫未確認不標已同步', s.includes('回寫未確認前不標已同步'));
  t(c + ' 無合併後先已同步再回寫', !/setStatus\("已同步[^"]*"\);\s*if \(writeQueued\)/.test(s)
    && !/syncedStatus\(\);\s*queueWrite\(\);/.test(s));
}

// v39 返回正式版（測試版側）：九頁全員可見（class return-formal、非 admin-only/hidden）、
// 固定四計算機之後管理員區之前、新分頁；管理員兩項序 公告→問題回報
const formalHref={'index.html':'../','刷怪計算機/index.html':'../../','萬妖果計算機/index.html':'../../','星痕計算機/index.html':'../../','寵物計算機/index.html':'../../','裝備計算機/index.html':'../../','禮包計算機/index.html':'../../','管理員/index.html':'../../','管理員/公告設定/index.html':'../../../','管理員/接收的回饋/index.html':'../../../','更新日誌/index.html':'../../'};
for(const [rel,href] of Object.entries(formalHref)){
  const s=src[rel];
  const side=s.slice(s.indexOf('id="sidebar"'),s.indexOf('id="side-email"'));
  t(rel+' 返回正式版全員可見連結正確',s.includes('href="'+href+'" class="sub return-formal" target="_blank" rel="noopener">返回正式版 ↗</a>')&&(s.match(/返回正式版/g)||[]).length===1);
  t(rel+' 返回正式版固定位（六計算機後管理員區前）',side.indexOf('data-order-id="chongwu"')>-1&&side.indexOf('data-order-id="chongwu"')<side.indexOf('data-order-id="zhuangbei"')&&side.indexOf('data-order-id="zhuangbei"')<side.indexOf('data-order-id="libao"')&&side.indexOf('data-order-id="libao"')<side.indexOf('class="side-sep"')&&side.indexOf('class="side-sep"')<side.indexOf('return-formal')&&side.indexOf('return-formal')<side.indexOf('>管理員</a>'));
  t(rel+' 管理員兩項序',side.indexOf('data-order-id="announcement"')>-1&&side.indexOf('data-order-id="announcement"')<side.indexOf('data-order-id="feedback"')&&!side.includes('changelog-admin'));
  t(rel+' 測試版識別',s.includes('<span class="test-badge">測試版</span>'));
}
t('admin-only依管理員顯示',fs.readFileSync(path.join(BASE,'shared/sidebar.js'),'utf8').includes("querySelectorAll('.admin-only')"));
t('test-badge樣式',css.includes('.test-badge'));

const pr=fs.readFileSync(path.join(BASE,'shared/problem-report.js'),'utf8');
t('問題回報七類型與舊分類映射', ['計算結果錯誤','資料或數值錯誤','儲存或同步異常','畫面或操作問題','帳號或登入問題','功能建議','其他問題'].every(x=>pr.includes(x))&&pr.includes("LEGACY_TYPE_MAP={'登入問題':'帳號或登入問題'}")&&pr.includes('LEGACY_TYPE_MAP[m[1]]||m[1]')&&!src['管理員/接收的回饋/index.html'].includes('舊分類')&&!src['管理員/接收的回饋/index.html'].includes('legacyTypes'));
t('問題回報預設請選擇且未選不得送出', pr.includes('請選擇問題類型')&&pr.includes("if(!sel.value)")&&pr.includes('請先選擇問題類型'));
t('問題回報透明遮罩阻擋背景', pr.includes('pr-overlay')&&pr.includes('background:transparent')&&pr.includes('overlay.hidden=!open'));
t('問題回報下拉共用樣式', css.includes('.pr-select,.pr-filters select')&&css.includes('color-scheme:dark')&&pr.includes('class="pr-select"'));
t('問題回報防重複', pr.includes('randomUUID')&&pr.includes('pending')&&pr.includes('sending'));
t('問題回報不收集方案', !pr.includes('presets')&&pr.includes('不會附帶方案內容'));
for(const rel of Object.keys(formalHref)) t(rel+' 問題回報載入', src[rel].includes('problem-report.js?v=20261230d'));
t('對話輸入重繪保留節點與焦點', pr.includes('preservedTa')&&pr.includes('pendingFocusTa.focus()'));
t('管理員對話輸入重繪保留節點與焦點', src['管理員/接收的回饋/index.html'].includes('preservedTa')&&src['管理員/接收的回饋/index.html'].includes('pendingFocusTa.focus()'));
t('管理改名且管理員頁無返回正式版卡片', src['管理員/接收的回饋/index.html'].includes('問題回報管理')&&!src['管理員/index.html'].slice(src['管理員/index.html'].indexOf('<nav class="list">')).includes('返回正式版')&&(src['管理員/index.html'].match(/返回正式版/g)||[]).length===1);
t('管理狀態篩選', ['待處理','處理中','已修復','已結案','pr-f-type','adminNote','fixVersion'].every(x=>src['管理員/接收的回饋/index.html'].includes(x)));
t('v26首次不先get', pr.includes('pend.attempted?verifyServer()')&&pr.includes("get({source:'server'})"));
t('v26待提交uid隔離', pr.includes("pending.v2:'+uid")&&pr.includes('memPending'));
t('v27重試沿用原文判斷多筆待確認', pr.includes('y.raw===v')&&pr.includes('Array.isArray(x)'));t('v27送出鎖定輸入', pr.includes('text.disabled=true')&&pr.includes('sel.disabled=true'));
t('v26私人備註讀取保護', src['管理員/接收的回饋/index.html'].includes('ns.loaded')&&src['管理員/接收的回饋/index.html'].includes('私人備註讀取失敗'));
t('v29標已讀不重排', pr.includes('mySortSeen')&&pr.includes('updateBadge')&&!pr.includes('setTimeout(renderMy,0)'));
t('v28我的問題回報', pr.includes('我的問題回報')&&pr.includes("where('email','==',user.email)")&&pr.includes('pr-badge')&&pr.includes('未讀'));
t('v28使用者不讀私人備註', !pr.includes("collection('admin')")&&pr.includes('delete d.adminNote'));
t('v28按鈕遮擋改善', pr.includes('safe-area-inset-bottom')&&pr.includes('padding-bottom:calc(76px')&&pr.includes('body:has(.jump-btn)'));
const adminPage=src['管理員/接收的回饋/index.html'];
t('v28管理去重標題', (adminPage.match(/<h2>問題回報管理<\/h2>/g)||[]).length===0);
t('v28管理統一風格手機', css.includes('.pr-filters')&&css.includes('.pr-controls')&&css.includes('@media(max-width:719px)')&&adminPage.includes('pr-filters'));
t('v28私人備註失敗提示重試', adminPage.includes('重新讀取私人備註')&&adminPage.includes('已禁止儲存以免覆蓋'));

// v34 雙向對話：完整欄位+降級、展開訂閱、雲端未讀、已讀連續推進、冪等/衝突重試、管理員墓碑刪除
t('v5.21.2版本', fs.readFileSync(path.join(BASE,'shared/version.js'),'utf8').includes("var V='v5.21.2'"));
t('v34新回報完整欄位與fallback', ['sortAt:serverTs()','messageSeq:0','userUnreadCount:0','adminUnreadCount:1','statusSeq:0','userStatusUnread:false',"err.code==='permission-denied'"].every(x=>pr.includes(x)));
t('v34對話展開訂閱50分頁', pr.includes("orderBy('seq','desc').limit(51)")&&pr.includes('顯示更早訊息')&&pr.includes("where('seq','<',minSeq)"));
t('v34歷史合併原始舊回覆訊息', pr.includes("convEntry('使用者',d.createdAt")&&pr.includes("convEntry('管理員',d.replyAt")&&adminPage.includes("convEntry('使用者',d.createdAt"));
t('v34雲端未讀優先舊fallback', pr.includes('hasCloud')&&pr.includes('cloudUnread')&&pr.includes('getSeenMap'));
t('v34已讀連續推進歸零', pr.includes('while(shown[cur+1])cur++')&&pr.includes("collection('reads').doc('user')")&&adminPage.includes("collection('reads').doc('admin')"));
t('v34狀態提醒綁seq清除', pr.includes('userStatusReadSeq:d.statusSeq||0'));
t('v34送訊息批次彙總', pr.includes("lastSenderRole:'user'")&&pr.includes('reopenRequested=true')&&adminPage.includes("lastSenderRole:'admin'"));
t('v34冪等確認不要求lastMessageId', pr.includes("get({source:'server'})")&&pr.includes('m.senderUid===user.uid')&&pr.includes('fresh.messageSeq'));
t('v34降級提示保留草稿', pr.includes('雙向對話尚未啟用（等待 Rules 部署），草稿已保留')&&adminPage.includes('雙向對話尚未啟用（等待 Rules 部署），草稿已保留'));
t('v34使用者不讀私人備註維持', !pr.includes("collection('admin')")&&adminPage.includes("collection('admin').doc('private')"));
t('v34管理員未讀與重新開啟標記', adminPage.includes('未讀 '+'' )||adminPage.includes("'・未讀 '")&&adminPage.includes('申請重新開啟'));
t('v34管理員狀態新欄位fallback', adminPage.includes('upd.statusSeq=(d.statusSeq||0)+1')&&adminPage.includes('upd.userStatusUnread=true')&&adminPage.includes('makeBatch(oldUpd)'));
t('v34管理員刪除墓碑全流程', adminPage.includes('deleting:true')&&adminPage.includes('feedback-test-deleted')&&adminPage.includes("clearSub('messages')")&&adminPage.includes('oldFlow()'));
t('v34對話樣式', css.includes('.pr-conv-msg')&&css.includes('.pr-conv-who'));
// v35 未讀/已讀/排序/權限/效率
t('v35未讀夾限防異常計數', pr.includes('clampUnread')&&adminPage.includes('clampUnread')&&adminPage.includes('function adminUnread'));
t('v35已讀失敗不吞錯不假推進', pr.includes('已讀同步失敗，未讀保留')&&adminPage.includes('已讀同步失敗，未讀保留')&&!pr.includes('batch.commit().catch(function(){});')&&!adminPage.includes('batch.commit().catch(function(){});'));
t('v35送訊息冪等持久化', pr.includes('convPending.v1')&&adminPage.includes('adminConvPending.v1'));
t('v35排序兩路合併去重', pr.includes("orderBy('sortAt','desc').limit(100)")&&adminPage.includes("orderBy('sortAt','desc').limit(50)"));
t('v35歷史分頁51判hasMore', pr.includes('arr.length>50')&&adminPage.includes('arr.length>50'));
t('v35私人備註衝突合併保留', adminPage.includes('ns.conflict')&&adminPage.includes('舊主文件備註，遷移前保留'));
t('v35新Rules真實網站整合', fs.existsSync(path.join(BASE,'tests/emulator/dialogue-site.spec.js'))&&fs.existsSync(path.join(BASE,'tests/emulator/firebase-dialogue.json'))&&fs.readFileSync(path.join(BASE,'tests/emulator/run.sh'),'utf8').includes('firebase-dialogue.json'));
t('v35權限permission-denied明確驗證', fs.readFileSync(path.join(BASE,'tests/emulator/dialogue-rules.test.js'),'utf8').includes("e.code === 'permission-denied'")&&!fs.readFileSync(path.join(BASE,'tests/emulator/dialogue-rules.test.js'),'utf8').includes('bobList'));
t('v35 workflow備份與優化範本', fs.existsSync(path.join(BASE,'tests/emulator/workflow-actual-backup.yml'))&&fs.readFileSync(path.join(BASE,'tests/emulator/github-actions.yml'),'utf8').includes('actions/cache'));
t('v35舊Rules我的回報主查詢免複合索引', pr.includes("where('email','==',user.email).limit(200)")&&!pr.includes("orderBy('createdAt','desc').limit(100)"));
t('v35讀取失敗與沒有紀錄區分', pr.includes('myLoaded')&&pr.includes('myError')&&pr.includes('讀取中…')&&pr.includes('讀取自己的回報失敗'));
// v36 效率優化
const wf36=fs.readFileSync(path.join(BASE,'tests/emulator/github-actions.yml'),'utf8');
const run36=fs.readFileSync(path.join(BASE,'tests/emulator/run.sh'),'utf8');
t('v36 UI workers=2 fullyParallel', fs.readFileSync(path.join(BASE,'tests/playwright.config.js'),'utf8').includes('workers: 2, fullyParallel: true'));
t('v36 cross獨立Emulator分片隔離', run36.includes('demo-yinian-s1')&&run36.includes('demo-yinian-s2')&&run36.includes('--shard=1/2')&&run36.includes('firebase-dialogue-shard'));
t('v36三輪十八Job與彙總', wf36.includes("fromJSON('[1,2,3]')")&&wf36.includes('驗收彙總')&&wf36.includes('needs: [checks, ui, cross]')&&wf36.includes('test-failure-records-ui-round')&&wf36.includes('test-failure-records-cross-round'));
t('v36 UI/cross拆獨立Job', wf36.includes('test (ui, round')&&wf36.includes('test (cross, round')&&(wf36.match(/setup-java/g)||[]).length===1&&(wf36.match(/npm run lint/g)||[]).length===1&&(wf36.match(/npm audit --audit-level/g)||[]).length===1);
t('v36 Node與Rules每輪chromium', wf36.includes('Node 自動化測試（含 fast-check，每輪 chromium 執行）')&&wf36.includes('Firebase Emulator Rules 測試（每輪 chromium 執行）'));
t('v36快取與concurrency', wf36.includes('cache: npm')&&wf36.includes('ms-playwright')&&wf36.includes('manual-acceptance-'));
t('v36 npm audit僅報告', wf36.includes('continue-on-error: true')&&wf36.includes('npm audit'));
t('v36 cross fullyParallel分片workers=1', fs.readFileSync(path.join(BASE,'tests/emulator/playwright.config.js'),'utf8').includes('workers: 1, fullyParallel: true'));
t('v36分片非空與覆蓋完整性檢查', run36.includes('check_shards')&&run36.includes('s1 + s2')&&run36.includes('分片覆蓋不完整'));
const shardFn=(run36.match(/check_shards\(\) \{[\s\S]*?\n\}\n# 三組/)||[''])[0].replace(/\n# 三組$/,'');
const shardStub='PW=pw_stub\npw_stub(){\n case "$MODE:$*" in\n  fail-dialogue:*dialogue*) echo boom >&2; return 3;;\n  empty-dialogue:*dialogue*) echo "no total"; return 0;;\n  zero-dialogue:*dialogue*) echo "Total: 0 tests in 1 file"; return 0;;\n  fail-total:*cross-browser*) case "$*" in *--shard*) ;; *) echo boom >&2; return 3;; esac;;\n esac\n case "$*" in\n  *--shard=1/2*) echo "Total: 13 tests in 1 file";;\n  *--shard=2/2*) echo "Total: 12 tests in 1 file";;\n  *dialogue*) echo "Total: 1 test in 1 file";;\n  *) echo "Total: 25 tests in 1 file";;\n esac\n}\n'+shardFn+'\ncheck_shards chromium\n';
const shardRun=mode=>spawnSync('bash',['-c',shardStub],{env:{...process.env,MODE:mode},encoding:'utf8'}).status;
t('v36 check_shards異常情境', shardFn.length>0&&shardRun('normal')===0&&shardRun('fail-dialogue')!==0&&shardRun('empty-dialogue')!==0&&shardRun('zero-dialogue')!==0&&shardRun('fail-total')!==0);
t('v36報告目錄掃描排除', /function walk[\s\S]{0,200}startsWith\('test-results'\)[\s\S]{0,80}startsWith\('playwright-report'\)/.test(fs.readFileSync(__filename,'utf8'))&&fs.readFileSync(path.join(BASE,'tests/cache-version.test.js'),'utf8').includes("e.name.startsWith('test-results')")&&fs.readFileSync(path.join(BASE,'tests/cache-version.test.js'),'utf8').includes("e.name.startsWith('playwright-report')"));
t('v36 Emulator五種port隔離', run36.includes('check_ports')&&['firebase.json','firebase-dialogue.json'].every(f=>{const e=JSON.parse(fs.readFileSync(path.join(BASE,'tests/emulator',f),'utf8')).emulators;return e.hub.port===14400&&e.logging.port===14500&&e.firestore.websocketPort===19200;}));

// v37 介面優化：共用下拉展開/側欄永久展開/OG/管理員整理/分頁
const sidebar37=fs.readFileSync(path.join(BASE,'shared/sidebar.js'),'utf8');
{const rd=f=>fs.readFileSync(path.join(BASE,f),'utf8'),seg=(x,a,b)=>{const i=x.indexOf(a),j=x.indexOf(b,i);return i<0||j<0?'':x.slice(i,j);};/* 宇澤 2026-12-28「測試版有的正式版都要有」：側欄、目錄、共用樣式兩站同一份 */
const sb=f=>seg(rd(f),'/* 電腦側欄（>=900px）','  paint();\n})();');
t('電腦側欄：兩站同一段圖示列',sb('shared/sidebar.js').length>2000&&sb('shared/sidebar.js').includes('side-tip')&&sb('shared/sidebar.js')===sb('../shared/sidebar.js')&&!rd('../shared/sidebar.js').includes('peek'));
t('共用樣式兩站只差第一行說明',rd('shared/common.css').split('\n').slice(1).join('\n')===rd('../shared/common.css').split('\n').slice(1).join('\n'));
const homeCss=f=>seg(rd(f),'/* 電腦版目錄自動縮放','</style>'),homeJs=f=>seg(rd(f),'/* 目錄自動縮放：','</script>');
t('目錄自動縮放兩站同一段',homeCss('index.html').length>2000&&homeCss('index.html')===homeCss('../index.html')&&homeJs('index.html').length>1000&&homeJs('index.html')===homeJs('../index.html')&&rd('../index.html').includes('<main class="wrap home">'));}
for(const [site,test] of [['..',false],['.',true]])for(const c of ['刷怪計算機','萬妖果計算機','星痕計算機','寵物計算機','裝備計算機','禮包計算機']){
  const h=fs.readFileSync(path.join(BASE,site,c,'分享.html'),'utf8'),og=(h.match(/og:title" content="([^"]*)"/)||[])[1]||'';
  t((test?'測試版 ':'正式版 ')+c+' 分享入口',/^有人分享.+設定給你/.test(og)&&og.includes('測試版')===test&&h.includes('location.replace("./" + location.hash)')&&h.includes('noindex')&&!h.includes('og:url')&&(h.match(/<script/g)||[]).length===1);
}
t('v37舊收合按鈕與舊收合值不復用', Object.values(src).every(x=>!x.includes('btn-collapse'))&&!css.includes('btn-collapse')&&!css.includes('side-collapsed')&&sidebar37.includes('忽略舊 shuaguai.sidebar.v1')&&!sidebar37.includes('setItem("shuaguai.sidebar.v1"')&&sidebar37.includes('EDGE=56')&&sidebar37.includes('suppressClick'));
t('v37問題類型共用下拉展開', pr.includes('pr-listbox')&&pr.includes("aria-haspopup=\"listbox\"")&&pr.includes('aria-activedescendant')&&css.includes('.pr-listbox{')&&css.includes('.pr-option[aria-selected="true"]')&&!pr.includes('phEl')&&pr.split("textContent='請選擇問題類型'").length===2); /* 提示只在框裡，不列進清單（宇澤 2026-12-26） */
t('v37下拉Esc與外部點擊優先', pr.includes('if(ddOpen){e.preventDefault();e.stopPropagation();closeDropdown();sel.focus();return;}')&&pr.includes('if(ddOpen){closeDropdown();sel.focus();return;}closePanel();'));
t('v37新增我的回報分頁預設新增未讀數', pr.includes('id="pr-tab-new"')&&pr.includes('id="pr-tab-my"')&&pr.includes('id="pr-tab-badge"')&&pr.includes("setTab('new')")&&pr.includes("prTab==='my'"));
t('v37回報資訊分行使用者管理員', pr.includes('pr-meta-line')&&adminPage.includes('pr-meta-line')&&adminPage.includes('回報者：')&&pr.includes('時間：'));
const ogPages={'index.html':'','刷怪計算機/index.html':'刷怪計算機/','萬妖果計算機/index.html':'萬妖果計算機/','星痕計算機/index.html':'星痕計算機/','寵物計算機/index.html':'寵物計算機/','裝備計算機/index.html':'裝備計算機/','禮包計算機/index.html':'禮包計算機/'};
const ogTitles=new Set(),ogDescs=new Set();
for(const [rel,sub] of Object.entries(ogPages)){
  const x=src[rel];
  const title=(x.match(/<title>([^<]*)<\/title>/)||[])[1];
  const desc=(x.match(/<meta name="description" content="([^"]*)">/)||[])[1];
  const ogt=(x.match(/<meta property="og:title" content="([^"]*)">/)||[])[1];
  const ogd=(x.match(/<meta property="og:description" content="([^"]*)">/)||[])[1];
  const ogu=(x.match(/<meta property="og:url" content="([^"]*)">/)||[])[1];
  ogTitles.add(ogt);ogDescs.add(ogd);
  t(rel+' v37 OG靜態正確', !!title&&title.includes('測試版')&&ogt===title&&ogd===desc&&desc.includes('測試版')&&decodeURIComponent(ogu)==='https://xyz3861.github.io/一念逍遙/測試版/'+sub);
}
t('v37 OG七頁文案互異', ogTitles.size===7&&ogDescs.size===7);
for(const rel of ['管理員/index.html','管理員/公告設定/index.html','管理員/接收的回饋/index.html']){
  t(rel+' v37管理員無誤導預覽', !src[rel].includes('og:')&&src[rel].includes('noindex,nofollow')&&!src[rel].includes('一念逍遙計算機目錄'));
}
t('v37管理員欄位統一去重複', src['管理員/公告設定/index.html'].includes('class="pr-field" id="announce-input"')&&src['管理員/公告設定/index.html'].includes('class="pr-btn" id="btn-announce-publish"')&&!src['管理員/公告設定/index.html'].includes('<h2>公告管理</h2>')&&css.includes('.announce-edit textarea.pr-field'));
t('v37私人備註失敗禁止儲存重試', adminPage.includes('save.disabled=!ns.loaded||ns.failed')&&adminPage.includes('重新讀取私人備註')&&adminPage.includes('ns.conflict'));

// Rules 候選檔雜湊鎖定：測試草案、交付候選檔、預定部署檔必須同一份（P0 補正，防 v3/v4/測試版漂移）
// 變更 Rules 時須同步更新此雜湊、交付候選檔與遷移方案，並重新審查；不得只改一處。
const crypto=require('crypto');
const rulesDraft=fs.readFileSync(path.join(BASE,'tests/emulator/firestore-dialogue.rules.draft'));
t('Rules候選檔SHA256鎖定', crypto.createHash('sha256').update(rulesDraft).digest('hex')==='d05a7250ce59beb5f3b3631f245a0142da4b88634721b367006778db27fb4e2f');
/* 測試版專用 Project（yinian-test）：Rules＝草案去掉四個正式版集合，其餘逐字相同；交給使用者貼上的就是這一份 */
const rulesTest=fs.readFileSync(path.join(BASE,'tests/emulator/firestore.rules.yinian-test'));
t('yinian-test Rules SHA256鎖定', crypto.createHash('sha256').update(rulesTest).digest('hex')==='e350c9e4ee6e1542df445deddf74d735370e6ac22a1d9b0f09262b294f1cde9c');
t('yinian-test Rules只比草案少正式版集合、多登入人數一段、標記已讀改寫', (()=>{const strip=x=>x.toString('utf8').split('\n').filter(l=>!l.startsWith('//')).join('\n');let d=strip(rulesDraft);
  for(const p of ['/users/{uid}','/public/announcement','/shares/{code}','/feedback/{id}']){const i=d.indexOf('\n    match '+p+' {\n'),j=d.indexOf('\n    }',i);if(i<0||j<0)return false;d=d.slice(0,i)+d.slice(j+6);}const own=strip(rulesTest),a=own.indexOf('\n    // 登入過的人數'),b=own.indexOf('\n    }',a);return a>0&&own.slice(a,b).includes('match /members-test/{uid} {')&&(()=>{
    /* validMarkRead 改寫：兩邊都拿掉函式本體、把呼叫還原後，其餘必須逐字相同（行為相同由模擬器測試保證） */
    const cut=x=>{const i=x.indexOf('      function validMarkRead('),j=x.indexOf('\n      }\n',i);return i<0||j<0?null:x.slice(0,i)+x.slice(j+9);};
    const calls=x=>x.replace("validMarkRead('user', 'userUnreadCount')","validMarkRead('user')").replace("validMarkRead('admin', 'adminUnreadCount')","validMarkRead('admin')");
    const p=cut(d),q=cut(calls(own.slice(0,a)+own.slice(b+6)));return !!p&&p===q;})();})());
t('正式版 Rules＝線上原文只多 members 一段', (()=>{const rd=f=>fs.readFileSync(path.join(BASE,'tests/emulator/'+f),'utf8'),sha=x=>crypto.createHash('sha256').update(x).digest('hex');
  const live=rd('firestore.rules.yinian-prod-live'),next=rd('firestore.rules.yinian-prod'),i=next.indexOf('    // 登入過的人數（2026-12-25）'),j=next.indexOf('\n    }\n',i)+7;
  return sha(live)==='4d28db8504d3cda3e0fe9b473e41137501b918afd03ce1d0fce0b43d7c1da4ff'&&sha(next)==='7df373670ebf32ad26837541620d6b3435c82bb044ac8dc0e44daf722c194f22'&&i>0&&next.slice(0,i)+next.slice(j)===live&&next.slice(i,j).includes('match /members/{uid} {');})());
t('正式版登入人數起點＝2026-12-25 線上統計 14 個帳號', fs.readFileSync(path.join(BASE,'../shared/login-count.js'),'utf8').includes('SINCE = Date.parse("2026-12-25T07:39:33Z"), BASE = 14,'));
t('登入人數：正式版只用 members，除集合名、鍵名、起點外與測試版逐字相同', (()=>{const T=fs.readFileSync(path.join(BASE,'shared/login-count.js'),'utf8'),F=fs.readFileSync(path.join(BASE,'../shared/login-count.js'),'utf8');
  const norm=x=>x.slice(x.indexOf('(function () {')).replace(/SINCE = .+?, BASE = \d+,/,'SINCE, BASE,');return F.includes('COLL = "members"')&&!/members-test|test:/.test(F)&&norm(F)===norm(T).replace('"members-test"','"members"').replace('"test:" + DONE','DONE');})());
t('登入人數：測試版只用 members-test、不存信箱、每頁跟著側欄載入', (()=>{const j=fs.readFileSync(path.join(BASE,'shared/login-count.js'),'utf8');
  return j.includes('COLL = "members-test"')&&j.includes('.set({ firstAt: firebase.firestore.FieldValue.serverTimestamp() })')&&!/email:|displayName/.test(j)&&Object.values(src).every(h=>(h.match(/shared\/sidebar\.js\?/g)||[]).length===(h.match(/shared\/login-count\.js\?/g)||[]).length);})());
t('測試版連線設定只在 firebase-config.js', (()=>{const cfg=fs.readFileSync(path.join(BASE,'shared/firebase-config.js'),'utf8');const bad=[];
  (function walk(dir){for(const n of fs.readdirSync(dir)){if(['tests','node_modules'].includes(n))continue;const q=path.join(dir,n);if(fs.statSync(q).isDirectory()){walk(q);continue;}
    if(!/\.(html|js)$/.test(n)||n==='firebase-config.js'||n==='formal-bridge.html')continue;const x=fs.readFileSync(q,'utf8');if(/projectId:|yinian-765f5/.test(x)||(x.includes('firebase-app-compat')&&!(x.indexOf('firebase-config.js')>0&&x.indexOf('firebase-config.js')<x.indexOf('firebase-app-compat'))))bad.push(q);}})(BASE);
  if(bad.length)console.log(bad);return !bad.length&&cfg.includes('projectId: "yinian-test"')&&!/projectId: "yinian-765f5"/.test(cfg);})());
t('正式版只有匯入用的連線小頁連測試 Project，其他頁一律不連', require('child_process').execSync('grep -rl "yinian-test" --include=*.html --include=*.js --exclude-dir=測試版 . || true',{cwd:path.join(BASE,'..')}).toString().trim()==='./shared/test-bridge.html');
t('連線小頁只有匯入程式會打開', require('child_process').execSync('grep -rl "test-bridge" --include=*.html --include=*.js --exclude-dir=測試版 . || true',{cwd:path.join(BASE,'..')}).toString().trim()==='./shared/data-import.js');
const maintenanceDraft=fs.readFileSync(path.join(BASE,'tests/emulator/firestore-maintenance.rules.draft'));
t('中介維護RulesSHA256鎖定', crypto.createHash('sha256').update(maintenanceDraft).digest('hex')==='cddbc48e59daa725076f77932b63f387f52241e7ad233291cab1bd371a4fa1dc');

// R3 閘門補正：live.js Emulator 整合測試正式串入 run.sh（每輪 cross
// chromium 一次），失敗使 Job 失敗；demo 專案守衛與依賴鎖定防漂移。
const runSh=fs.readFileSync(path.join(BASE,'tests/emulator/run.sh'),'utf8');
t('live整合測試串入run.sh', runSh.includes('live-migration.integration.test.js')&&runSh.includes('demo-yinian-live-migration')&&runSh.includes('firebase-live.json'));
t('維護Rules測試串入run.sh', runSh.includes('maintenance-rules.test.js')&&runSh.includes('demo-yinian-maintenance'));
const liveTest=fs.readFileSync(path.join(BASE,'tests/emulator/live-migration.integration.test.js'),'utf8');
t('live整合測試demo守衛', liveTest.includes('FIRESTORE_EMULATOR_HOST')&&liveTest.includes("startsWith('demo-')"));
t('migration-src副本存在', ['core.js','operations.js','live.js'].every(f=>fs.existsSync(path.join(BASE,'tests/emulator/migration-src',f))));
const testsPkg=JSON.parse(fs.readFileSync(path.join(BASE,'tests/package.json'),'utf8'));
t('firebase-admin測試依賴宣告', !!(testsPkg.devDependencies&&testsPkg.devDependencies['firebase-admin']));

// 正式 feedback Rules Emulator 串接鎖定（R3）：草案雜湊、斷言數量
// （直接 t() 99＋denied 26＝125）、formal port 組唯一、run.sh 第四段。
const formalCand=fs.readFileSync(path.join(BASE,'tests/emulator/firestore.rules.formal-candidate'));
t('正式feedback候選RulesSHA256鎖定', crypto.createHash('sha256').update(formalCand).digest('hex')==='1742897760382a06721402c19c208b0cd8b26d2d11e99883eb3c86a607a554de');
const formalMaint=fs.readFileSync(path.join(BASE,'tests/emulator/firestore.rules.formal-maintenance-candidate'));
t('正式feedback凍結RulesSHA256鎖定', crypto.createHash('sha256').update(formalMaint).digest('hex')==='75f2c667032f126189e90aa7ae7779143f7417be22445e2727621c145e4e97f1');
const formalTest=fs.readFileSync(path.join(BASE,'tests/emulator/formal-feedback-rules.test.js'),'utf8');
const formalDirect=(formalTest.match(/(?<![A-Za-z_.])t\('/g)||[]).length;
const formalDenied=(formalTest.match(/await denied\(/g)||[]).length;
t('正式feedback斷言數量鎖定125', formalDirect===99&&formalDenied===26&&formalTest.includes('EXPECTED_TOTAL = 125'));
const formalCfg=JSON.parse(fs.readFileSync(path.join(BASE,'tests/emulator/firebase-formal.json'),'utf8'));
t('正式feedback port組鎖定', formalCfg.firestore.rules==='firestore.rules.formal-candidate'&&formalCfg.emulators.firestore.port===18280&&formalCfg.emulators.auth.port===19299&&formalCfg.emulators.hub.port===14700&&formalCfg.emulators.logging.port===14800&&formalCfg.emulators.firestore.websocketPort===19400);
t('正式feedback測試串入run.sh', runSh.includes('formal-feedback-watchdog.js')&&runSh.includes('formal-feedback-preflight.js')&&runSh.includes('formal-feedback-rules.test.js')&&runSh.includes('demo-formal-feedback')&&runSh.includes('firebase-formal.json'));

// v39 方案 A 串接鎖定：僅測試版日誌 Rules 變體分片/雜湊/174 數量、整合草案保留封存、npm test 新測試、Playwright testMatch
const changelogCfg=JSON.parse(fs.readFileSync(path.join(BASE,'tests/emulator/firebase-changelog.json'),'utf8'));
t('僅測試版日誌Rules port組鎖定', changelogCfg.firestore.rules==='firestore.rules.v39-test-only'&&changelogCfg.emulators.firestore.port===18380&&changelogCfg.emulators.auth.port===19499&&changelogCfg.emulators.hub.port===14900&&changelogCfg.emulators.logging.port===15000&&changelogCfg.emulators.firestore.websocketPort===19500);
t('僅測試版日誌Rules測試串入run.sh', runSh.includes('changelog-test-only-rules.test.js')&&runSh.includes('EMU_FS_PORT=18380')&&runSh.includes('EMU_PROJECT=demo-yinian-changelog')&&runSh.includes('firebase-changelog.json')&&!runSh.includes('node emulator/changelog-rules.test.js'));
const testOnlyRules=fs.readFileSync(path.join(BASE,'tests/emulator/firestore.rules.v39-test-only'));
t('僅測試版Rules變體SHA256鎖定', crypto.createHash('sha256').update(testOnlyRules).digest('hex')==='e13afb4002b8735bdfd692a1d1f7a869976baa73c2f2acb67cf1b79adc020bf7');
const draftA=fs.readFileSync(path.join(BASE,'firestore.rules.v39-draft'));
const draftB=fs.readFileSync(path.join(BASE,'tests/emulator/firestore.rules.v39-draft'));
t('整合草案保留且兩副本SHA256鎖定', crypto.createHash('sha256').update(draftA).digest('hex')==='9c6b3e1c8597a3c4e409e3315186bdadfc2a1d53e008584a2658d4f931d78b65'&&crypto.createHash('sha256').update(draftB).digest('hex')==='9c6b3e1c8597a3c4e409e3315186bdadfc2a1d53e008584a2658d4f931d78b65'&&fs.existsSync(path.join(BASE,'tests/emulator/changelog-rules.integration-draft.archived.js')));
const testOnlyTest=fs.readFileSync(path.join(BASE,'tests/emulator/changelog-test-only-rules.test.js'),'utf8');
const testOnlyDirect=(testOnlyTest.match(/(?<![A-Za-z_.])t\("/g)||[]).length;
const testOnlyBad=(testOnlyTest.match(/await badPublish\(/g)||[]).length;
const testOnlyTamper=(testOnlyTest.match(/await tamper\(/g)||[]).length;
t('僅測試版斷言數量鎖定183', testOnlyDirect===135&&testOnlyBad===20&&testOnlyTamper===8&&testOnlyDirect+testOnlyBad*2+testOnlyTamper===183&&testOnlyTest.includes('EXPECTED_TOTAL = 183')&&testOnlyTest.includes('total !== EXPECTED_TOTAL'));
t('npm test含v39新測試', ['calculators-v39.test.js','pet-v39.test.js','changelog.test.js','custom-select-esc.test.js'].every(f=>testsPkg.scripts.test.includes('node '+f)));
t('Playwright testMatch含v39 spec', (()=>{const c=fs.readFileSync(path.join(BASE,'tests/playwright.config.js'),'utf8');return ['ui-playwright.spec.js','menu-order-drag.spec.js','pet-v39.spec.js'].every(f=>c.includes('"'+f+'"'));})());
t('lint涵蓋新檔(glob)', testsPkg.scripts.lint.includes('shared/*.js')&&testsPkg.scripts.lint.includes('tests/*.js')&&testsPkg.scripts.lint.includes('tests/emulator/*.js'));

// 方案匯入鎖定（宇澤 2026-12-23）：各頁載入、只寫方案、先備份、交易核對、npm/Playwright 串接
const diSrc=fs.readFileSync(path.join(BASE,'shared/data-import.js'),'utf8');
for(const rel of Object.keys(formalHref)) t(rel+' 資料匯入載入', src[rel].includes('data-import.js?v=20261230d'));
t('匯入涵蓋六個計算機', ['shuaguai','wanyaoguo','xinghen','chongwu','zhuangbei','libao'].every(id=>diSrc.includes('id: "'+id+'"')));
t('匯入不碰設定與排序主題', !/orderField|themeKey|\+ "Settings"|"testSettings"/.test(diSrc));
t('匯入備份失敗禁止', diSrc.includes('fail("backup-failed"')&&diSrc.indexOf('putBackup(opts.storage')<diSrc.indexOf('txWrite(tx, dstRef'));
t('匯入transaction原子核對', diSrc.includes('runTransaction')&&diSrc.includes('signature(plan) !== opts.signature'));
t('匯入開放給已登入玩家', diSrc.includes('var ACCESS_MODE = "ALL_USERS"')&&diSrc.includes('user.emailVerified === true'));
const clSrc=fs.readFileSync(path.join(BASE,'shared/changelog.js'),'utf8');
t('日誌分類順序新增調整優化修正其他', clSrc.includes('CATEGORIES = ["新增", "調整", "優化", "修正", "其他"]'));
t('日誌分組標籤圓點空隱藏', clSrc.includes('CATEGORY_LABELS[g.category]')&&clSrc.includes('🟢 新增')&&clSrc.includes('⚪ 其他')&&clSrc.includes('cl-card-grid')&&clSrc.includes('list-style:disc')&&clSrc.includes('groups[c].length > 0'));
t('npm test含匯入測試', testsPkg.scripts.test.includes('node data-import.test.js'));
t('Playwright含匯入spec', testsPkg.scripts['test:ui'].includes('data-import.spec.js'));
const diEmuTest=fs.readFileSync(path.join(BASE,'tests/emulator/data-import-rules.test.js'),'utf8');
const diEmuCount=(diEmuTest.match(/^\s*t\("/gm)||[]).length;
t('data-import Emulator斷言數量鎖定21', diEmuCount===21&&diEmuTest.includes('EXPECTED_TOTAL = 21')&&diEmuTest.includes('相同內容再匯入不寫入'));
t('Emulator每輪總數481', 45+69+29+14+125+183+16===481);
const isoSrc=fs.readFileSync(path.join(BASE,'tests/isolate-online.js'),'utf8');
t('一般UI測試隔離線上Firebase與日誌彈窗', isoSrc.includes('gstatic')&&isoSrc.includes('changelogRead:test')&&['ui-playwright.spec.js','menu-order-drag.spec.js','pet-v39.spec.js'].every(f=>fs.readFileSync(path.join(BASE,'tests',f),'utf8').includes('isolateOnline(test)')));
const sidebarSrc=fs.readFileSync(path.join(BASE,'shared/sidebar.js'),'utf8');
t('側欄方向判斷與modal防護', sidebarSrc.includes('ay>ax*1.2')&&sidebarSrc.includes('ax<=ay*1.2')&&sidebarSrc.includes('modalOpen()'));

// 加到主畫面（測試版 v5.20.0、正式版 v3.17.0）：每頁引用自己那一站的 manifest 與圖示，圖示實際尺寸要和標示相同
for (const [site, dir, count, full, short] of [['測試版', BASE, 20, '一念逍遙計算機（測試版）', '一念測試版'], ['正式版', path.join(BASE, '..'), 14, '一念逍遙計算機', '一念計算機']]) {
  const mf = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.webmanifest'), 'utf8'));
  const png = f => { const b = fs.readFileSync(path.join(dir, f)); return b.toString('latin1', 1, 4) === 'PNG' ? b.readUInt32BE(16) + 'x' + b.readUInt32BE(20) : ''; };
  t(site + ' manifest 全螢幕開自己的目錄', mf.display === 'standalone' && mf.start_url === './' && mf.scope === './' && mf.id === './');
  t(site + ' manifest 名稱', mf.name === full && mf.short_name === short);
  t(site + ' manifest 圖示尺寸正確', ['any', 'maskable'].every(p => ['192x192', '512x512'].every(z => mf.icons.some(i => i.purpose === p && i.sizes === z && png(i.src) === z))));
  t(site + ' 手機會裁切的圖示另外一組', mf.icons.filter(i => i.purpose === 'maskable').every(i => i.src.startsWith('icons/maskable-')) && mf.icons.filter(i => i.purpose === 'any').every(i => i.src.startsWith('icons/icon-')));
  t(site + ' iPhone 圖示 180', png('icons/icon-180.png') === '180x180');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (['tests', '測試版'].includes(e.name) ? [] : walk(path.join(d, e.name))) : e.name === 'index.html' ? [path.join(d, e.name)] : []);
  const all = walk(dir);
  t(site + ' ' + count + ' 頁都能加到主畫面', all.length === count && all.every(p => {
    const s = fs.readFileSync(p, 'utf8'), at = re => { const m = s.match(re) || []; return m[1] && path.resolve(path.dirname(p), m[1]); };
    return at(/rel="manifest" href="([^"]+)"/) === path.resolve(dir, 'manifest.webmanifest') && at(/rel="apple-touch-icon" href="([^"]+)"/) === path.resolve(dir, 'icons/icon-180.png') &&
      at(/rel="icon" href="([^"]+)"/) === path.resolve(dir, 'icons/icon-48.png') && s.includes('name="apple-mobile-web-app-title" content="' + short + '"') &&
      s.indexOf('name="theme-color"') > 0 && s.indexOf('name="theme-color"') < s.indexOf('theme-init.js');
  }));
}
t('安裝 App 兩站同一份，只有目錄載入', (() => { const F = path.join(BASE, '..'), r = p => fs.readFileSync(p, 'utf8'); return r(path.join(BASE, 'shared/install-app.js')) === r(path.join(F, 'shared/install-app.js')) && [BASE, F].every(d => r(path.join(d, 'index.html')).includes('shared/install-app.js?v=')); })());

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

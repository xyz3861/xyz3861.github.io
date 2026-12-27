// v10 UI 回歸測試（DOM 模擬，非 Playwright）
// 本環境無 Playwright/瀏覽器 binary，無法做真實渲染與 computed style 量測；
// 本檔實際執行 shared/preset-notice.js 驗證提示分類，並以假 DOM 驗證
// current 類別切換邏輯與 common.css 顏色定義。真實瀏覽器驗收仍須另行執行。
// 執行：node tests/ui-regression.test.js（在測試版目錄下）或 npm test
const fs = require('fs'), path = require('path'), vm = require('vm');
const { readPage } = require('./page-source'); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }

// ---- 實際載入共用提示模組 ----
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(BASE, 'shared/preset-notice.js'), 'utf8'), sandbox);
const kind = sandbox.window.__presetNoticeKind;
const apply = sandbox.window.__applyPresetNotice;
t('preset-notice 模組載入', typeof kind === 'function' && typeof apply === 'function');

// 成功=綠
for (const m of ['已儲存方案「A」。', '已載入方案「A」。', '已刪除方案「A」。', '已改名為「B」。', '已清空設定，所有欄位回到空白。'])
  t('success: ' + m, kind(m) === 'success');
// 警告=橘黃（確認/未儲存/衝突/同名取代）
for (const m of ['再按一次「確認刪除」，方案「A」將被刪除。', '再按一次「確認儲存」，方案「A」會被目前欄位取代。',
  '目前設定已更動，還未儲存到方案「A」。再按一次「載入」會先儲存到「A」再繼續；按其他按鈕取消。',
  '已先儲存到目前方案。再按一次「確認載入」繼續。', '已有同名方案，再按一次「儲存目前設定」確認取代。',
  '此方案已在雲端被刪除，你的改名草稿已保留。確認改名時會再提醒你。',
  '此方案已在雲端被修改。再按一次「確認改名」將以你的名稱為準，或按取消保留雲端名稱。'])
  t('warning: ' + m.slice(0, 18), kind(m) === 'warning');
// 錯誤=紅（空白/重複改名/失敗/不存在/不一致）
for (const m of ['請輸入方案名稱。', '方案名稱不能空白。', '已有同名方案「A」，請換一個名稱。',
  '儲存方案失敗：此瀏覽環境無法使用 localStorage。', '此方案已不存在，請取消改名後重新整理清單。',
  '改名編輯狀態不一致，已取消改名，請重新操作。'])
  t('error: ' + m.slice(0, 18), kind(m) === 'error');
// 一般=灰、空=info
t('info 一般說明', kind('欄位變更會自動儲存。') === 'info');
t('info 空字串', kind('') === 'info');

// ---- apply：過期提示清除與狀態切換（假 DOM）----
function fakeEl() {
  const cls = new Set(['notice']);
  return { textContent: '', hidden: true, dataset: {},
    classList: { add: c => cls.add(c), remove: (...cs) => cs.forEach(c => cls.delete(c)), contains: c => cls.has(c) } };
}
const el = fakeEl();
apply(el, '已儲存方案「A」。');
t('apply 成功顯示綠', !el.hidden && el.classList.contains('kind-success') && el.dataset.noticeKind === 'success');
// 儲存成功後按刪除：警告取代成功，不殘留綠色
apply(el, '再按一次「確認刪除」，方案「A」將被刪除。');
t('apply 刪除警告取代成功', el.classList.contains('kind-warning') && !el.classList.contains('kind-success'));
// 取消後清除
apply(el, '');
t('apply 清除後隱藏', el.hidden && el.textContent === '' && el.classList.contains('kind-info'));
// 空白名稱紅色；修正後成功綠色、舊錯誤清除
apply(el, '請輸入方案名稱。');
t('apply 空白名稱紅色', el.classList.contains('kind-error'));
apply(el, '已儲存方案「A」。');
t('apply 修正後綠色無紅殘留', el.classList.contains('kind-success') && !el.classList.contains('kind-error'));
// preset-error：明確傳入狀態最高優先（v11），衝突由呼叫處傳 warning
const errEl = fakeEl();
apply(errEl, '某種未分類問題', 'error');
t('apply 明確 error', errEl.classList.contains('kind-error'));
apply(errEl, '再按一次「確認改名」將以你的名稱為準，或按取消保留雲端名稱。', 'warning');
t('apply 衝突明確 warning', errEl.classList.contains('kind-warning'));
// v11 特殊方案名稱不得干擾成功提示顏色（明確 success 最高優先）
for (const nm of ['錯誤','失敗','無效','請輸入','再按一次','確認取代','一般中文','English','123','😀🎉']) {
  const e2 = fakeEl();
  apply(e2, '已儲存方案「' + nm + '」。', 'success');
  t('特殊名稱成功綠: ' + nm, e2.classList.contains('kind-success') && e2.dataset.noticeKind === 'success');
  const e3 = fakeEl();
  apply(e3, '已載入方案「' + nm + '」。', 'success');
  t('特殊名稱載入綠: ' + nm, e3.classList.contains('kind-success'));
  const e4 = fakeEl();
  apply(e4, '再按一次「確認刪除」，方案「' + nm + '」將被刪除。', 'warning');
  t('特殊名稱刪除警告橘: ' + nm, e4.classList.contains('kind-warning'));
}
// 明確狀態覆蓋關鍵字；無效狀態退回關鍵字 fallback；未傳入維持 fallback
const e5 = fakeEl(); apply(e5, '已儲存方案「錯誤」。', 'error');
t('明確 error 覆蓋成功文字', e5.classList.contains('kind-error'));
const e6 = fakeEl(); apply(e6, '請輸入方案名稱。', 'bogus');
t('無效狀態退回關鍵字', e6.classList.contains('kind-error'));
const e7 = fakeEl(); apply(e7, '已儲存方案「A」。');
t('未傳入維持關鍵字 fallback', e7.classList.contains('kind-success'));

// ---- current 類別：兩方案切換/無目前方案（假 DOM + 各頁原始碼確認）----
function fakeRow() { const cls = new Set(['preset-row']);
  return { classList: { toggle: (c, on) => on ? cls.add(c) : cls.delete(c), contains: c => cls.has(c) } }; }
function renderRows(presets, activePresetId) {
  return presets.map(p => { const row = fakeRow();
    row.classList.toggle('current', p.id === activePresetId); return row; });
}
const two = [{ id: 1, name: 'C' }, { id: 2, name: 'D' }];
let rows = renderRows(two, 2);
t('current 恰一張且為 D', rows.filter(r => r.classList.contains('current')).length === 1 && rows[1].classList.contains('current'));
rows = renderRows(two, 1); // 載入 C 後切換
t('current 跟著載入切換到 C', rows[0].classList.contains('current') && !rows[1].classList.contains('current'));
rows = renderRows(two, null);
t('無目前方案零張 current', rows.every(r => !r.classList.contains('current')));
rows = renderRows(two, 999); // active 已被刪除
t('失效 active 零張 current', rows.every(r => !r.classList.contains('current')));

for (const c of ['刷怪計算機', '萬妖果計算機', '星痕計算機', '寵物計算機', '裝備計算機', '禮包計算機']) {
  const s = readPage(path.join(BASE, c, 'index.html'));
  t(c + ' current toggle', s.includes('row.classList.toggle("current", p.id === active)'));
  t(c + ' 載入 preset-notice', s.includes('shared/preset-notice.js?v=20261227d'));
  t(c + ' 刪除警告提示', s.includes('將被刪除'));
  t(c + ' 成功提示明確 success', /已儲存方案「" \+ (p\.name|name) \+ "」。", "success"\)/.test(s));
  t(c + ' 空白名稱明確 error', s.includes('請輸入方案名稱。", "error")'));
  t(c + ' 快取版本統一20261227d', s.includes('?v=20261227d') && !/202612(18e|19l|20h)/.test(s));
}

// ---- common.css 顏色定義（亮/暗/系統暗；非 computed style 量測）----
const css = fs.readFileSync(path.join(BASE, 'shared/common.css'), 'utf8');
// 2026-12-24 宇澤：按鈕提示全站同字型大小顏色（金），只有失敗用紅色；實際算出的樣式由 calc-tools.spec.js 驗
const msgRule = (css.match(/\n([^\n{]*#preset-notice[^\n{]*)\{font-family:inherit!important;font-size:\.9rem!important;font-weight:700!important;line-height:1\.5!important;color:var\(--msg\)!important\}/) || [])[1] || '';
t('CSS 提示統一規則涵蓋各種提示', ['.reset-row .notice', '.share-actions .notice', '.pet-actions .notice', '#preset-notice', '#share-banner-text', '.menu-order-status', '#pr-note'].every((x) => msgRule.split(',').includes(x)));
t('CSS 提示色 亮/暗/系統暗色', /:root\{--msg:#574000;--msg-err:#8a1810\}/.test(css) && /:root\[data-theme="dark"\]\{--msg:#e3c878;--msg-err:#ff9a8f\}/.test(css) && /prefers-color-scheme:dark\)\{:root:not\(\[data-theme\]\)\{--msg:#e3c878;--msg-err:#ff9a8f\}/.test(css));
t('CSS 失敗訊息用紅色', /\.kind-error:is\([^)]*#preset-notice[^)]*\)\{color:var\(--msg-err\)!important\}/.test(css));
t('CSS 沒有殘留舊的成功綠／警告橘', !/kind-success|kind-warning|kind-info/.test(css));
t('CSS current 綠框淡綠底', /\.preset-row\.current\{border-color:#0b5230;background:rgba\(20,113,63/.test(css));
t('CSS current 名稱綠', css.includes('.preset-row.current .pname{color:#0b5230}'));
t('CSS 無固定全綠提示', !/\.preset-notice,#preset-notice\{color:#14713F\}/.test(css));


// ---- UI併入：徽章/收合按鈕/側欄手勢/問題回報收合與三角形顏色（靜態定義）----
t('CSS 徽章在標題下方（brand 直向排列）', /\.sidebar \.brand\{display:flex;flex-direction:column/.test(css));
t('CSS 徽章金色完整不換行', /\.test-badge\{[^}]*white-space:nowrap[^}]*color:var\(--gold\)/.test(css));
t('v37 CSS無收合按鈕/收合樣式', !css.includes('btn-collapse')&&!css.includes('side-collapsed'));
t('v37 CSS共用下拉展開清單', css.includes('.pr-listbox{')&&css.includes('.pr-option.active')&&css.includes('min-height:40px'));
t('CSS 遮罩淡入淡出', css.includes('.side-backdrop.show{opacity:1;visibility:visible') && css.includes('transition:opacity .22s'));
t('CSS 手機防返回手勢與垂直捲動', css.includes('overscroll-behavior-x:none') && css.includes('touch-action:pan-y'));
const sidebarJs = fs.readFileSync(path.join(BASE, 'shared/sidebar.js'), 'utf8');
t('側欄左緣手勢與方向鎖定', sidebarJs.includes('EDGE=56') && sidebarJs.includes('"touchstart"') && sidebarJs.includes('"touchmove"') && sidebarJs.includes('ay>ax*1.2') && sidebarJs.includes('modalOpen()'));
t('側欄手勢避開輸入/橫滑容器', sidebarJs.includes('interactive(e.target)') && sidebarJs.includes('hScrollable(e.target)'));
t('側欄拖曳後抑制合成click', sidebarJs.includes('suppressClick'));
const prJs = fs.readFileSync(path.join(BASE, 'shared/problem-report.js'), 'utf8');
t('問題回報點外/Esc收合', prJs.includes('closePanel') && prJs.includes("e.key==='Escape'") && prJs.includes('overlay.addEventListener'));
t('問題回報三角形紅色亮暗', prJs.includes('#pr-btn .pr-warn{color:#B91C1C}') && prJs.includes('#F87171'));

t('v32浮動按鈕統一堆疊12px安全距離', css.includes('--float-gap:12px')&&css.includes('env(safe-area-inset-bottom')&&css.includes('.jump-btn{display:inline-flex')&&prJs.includes('height:var(--float-btn-h,40px)'));

// ---- UI-002：星痕表格星等下拉文字不得截斷（縮小箭頭保留區與內距） ----
const xhHtml = fs.readFileSync(path.join(BASE, '星痕計算機/index.html'), 'utf8');
t('UI-002 星痕表格下拉縮小內距', xhHtml.includes('.xh-table select[data-custom-select]{padding:7px 19px 7px 5px'));
t('UI-002 星痕表格欄位內距縮小', xhHtml.includes('.xh-table td{padding:8px 5px}'));

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

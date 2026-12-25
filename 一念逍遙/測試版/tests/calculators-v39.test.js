// v39 子任務C 靜態測試：刷怪／星痕／萬妖果三頁自訂下拉標記、共用腳本載入、
// 刷怪「清空設定」二次確認、頁面自有 Esc 不連帶其他層（規劃 22.2／22.5）。
// 執行：node tests/calculators-v39.test.js（在測試版目錄下）
// 只讀測試版原始碼，不連 Firebase、不改任何資料。
// 注意：shared/custom-select.js 由另一子任務提供（自動增強＋Esc 逐層），
// 本測試只驗證三頁有正確載入它，不驗證該檔存在或其內部行為。
const path = require('path'), vm = require('vm');
const { readPage } = require('./page-source'); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }

const PAGES = ['刷怪計算機', '星痕計算機', '萬妖果計算機'];
// 已知 select 模板數（含 JS 動態建立者）；新增下拉時同步更新，避免靜默漏標
const MIN_SELECTS = { '刷怪計算機': 8, '星痕計算機': 2, '萬妖果計算機': 8 };
const src = {};
for (const c of PAGES) src[c] = readPage(path.join(BASE, c, 'index.html'));

for (const c of PAGES) {
  const s = src[c];
  // inline script 語法（僅編譯不執行）
  const scripts = [...s.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let ok = true; for (const code of scripts) { try { new vm.Script(code); } catch (e) { ok = false; } }
  t(c + ' JS語法', ok);

  // 全部 select（含 JS 模板字串建立者）皆標記 data-custom-select
  const selects = [...s.matchAll(/<select\b[^>]*>/g)].map(m => m[0]);
  t(c + ' select 數量 >= ' + MIN_SELECTS[c] + '（實際 ' + selects.length + '）', selects.length >= MIN_SELECTS[c]);
  t(c + ' 所有 select 皆有 data-custom-select', selects.every(tag => /\bdata-custom-select\b/.test(tag)));

  // 載入共用自訂下拉元件，版本參數固定，且只載入一次
  const tag = '<script src="../shared/custom-select.js?v=20261225e"></script>';
  t(c + ' 載入 custom-select.js?v=20261225e 一次', s.split(tag).length - 1 === 1);
  // 放在 problem-report 之後：回報面板開啟時其 Esc 先處理並 stopPropagation，不連帶關其他層
  t(c + ' custom-select 在 problem-report 之後載入',
    s.indexOf('shared/problem-report.js') > -1 && s.indexOf(tag) > s.indexOf('shared/problem-report.js'));

  // 頁面自有 Esc：改名輸入框 Esc 只取消改名，stopPropagation 不連帶關閉側欄等其他層
  t(c + ' 改名 Esc stopPropagation 後取消改名',
    s.includes('if (e.key === "Escape") { e.stopPropagation(); cancelRename(); }'));
  t(c + ' 無未攔截的改名 Esc', !s.includes('if (e.key === "Escape") cancelRename();'));
}

// 動態建立的下拉模板也要標記（共用元件掃描／觀察時才會增強）
t('刷怪 動態 flow-realm select 有標記', /<select id="flow-realm-[^>]*data-custom-select>/.test(src['刷怪計算機']));
t('星痕 動態 xh-star select 有標記', /<select id="xh-star-[^>]*data-custom-select>/.test(src['星痕計算機']));
t('星痕 動態 xh-m-star select 有標記', /<select id="xh-m-star-[^>]*data-custom-select>/.test(src['星痕計算機']));

// ---- 刷怪清空設定二次確認 ----
const g = src['刷怪計算機'];
t('刷怪 清空按鈕文案「清空設定」', g.includes('<button type="button" class="reset" id="btn-reset">清空設定</button>'));
// 五台都用 shared/calc-ui.js 的同一段（實際操作由 calc-ui.spec.js 驗）
t('清空 提示元素預設隱藏', g.includes('<p class="notice" id="reset-notice" role="status" hidden></p>'));
t('清空 警告文案含確認清空與方案不受影響',
  g.includes('"再按一次「確認清空」，目前" + name + "輸入將回到空白，已儲存方案不受影響。"'));
const cb = g.slice(g.indexOf('function confirmButton('), g.indexOf('/* 清空設定：run 只清目前輸入'));
t('兩段式 第一次按只進入待確認，第二次先解除再執行', cb.includes('if (!pending) set(true); else { set(false); run(); }'));
t('兩段式 按其他按鈕取消', cb.includes('if (e.target !== btn && e.target.closest && e.target.closest("button")) off();'));
t('兩段式 改欄位（input/change）取消', cb.includes('["input", "change"].forEach(function (ev) { document.addEventListener(ev, off, true); });'));
t('兩段式 登入狀態變更取消', cb.includes('document.addEventListener("test-auth-changed", off);'));
t('兩段式 按鈕 Esc 取消且不連帶其他層', cb.includes('if (e.key === "Escape" && pending) { e.stopPropagation(); off(); }'));
for (const c of PAGES) t(c + ' 清空用共用模組、沒有自己的一份',
  /window\.CalcUI\.reset\(|T\.setup\(|CalcTools\.setup\(/.test(src[c]) && !/pendingReset|resetConfirmPending/.test(src[c]));
// 清除範圍僅目前輸入：不寫入／刪除已儲存方案
const handlerStart = g.indexOf('window.CalcUI.reset("刷怪計算機"');
const handler = handlerStart > -1 ? g.slice(handlerStart, g.indexOf('\n  });', handlerStart)) : '';
t('刷怪 清除邏輯保留（空白狀態／baseline／同步輸入／自動儲存／雲端）',
  ['state = clone(DEFAULT_STATE);', 'setBaseline(state, null);', 'syncInputs();', 'autosaveNow();', 'markLocalChange();'].every((x) => handler.includes(x)));
t('刷怪 清除不動已儲存方案（無 presets 指派／persistPresets）',
  handler.length > 0 && !/\bpresets\s*=/.test(handler) && !handler.includes('persistPresets'));

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

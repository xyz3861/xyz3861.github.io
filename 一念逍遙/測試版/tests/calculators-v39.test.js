// v39 子任務C 靜態測試：刷怪／星痕／萬妖果三頁自訂下拉標記、共用腳本載入、
// 刷怪「清空設定」二次確認、頁面自有 Esc 不連帶其他層（規劃 22.2／22.5）。
// 執行：node tests/calculators-v39.test.js（在測試版目錄下）
// 只讀測試版原始碼，不連 Firebase、不改任何資料。
// 注意：shared/custom-select.js 由另一子任務提供（自動增強＋Esc 逐層），
// 本測試只驗證三頁有正確載入它，不驗證該檔存在或其內部行為。
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }

const PAGES = ['刷怪計算機', '星痕計算機', '萬妖果計算機'];
// 已知 select 模板數（含 JS 動態建立者）；新增下拉時同步更新，避免靜默漏標
const MIN_SELECTS = { '刷怪計算機': 8, '星痕計算機': 2, '萬妖果計算機': 8 };
const src = {};
for (const c of PAGES) src[c] = fs.readFileSync(path.join(BASE, c, 'index.html'), 'utf8');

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
  const tag = '<script src="../shared/custom-select.js?v=20261222p"></script>';
  t(c + ' 載入 custom-select.js?v=20261222p 一次', s.split(tag).length - 1 === 1);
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
t('刷怪 確認警告元素預設隱藏', /<p class="reset-confirm-note" id="reset-confirm-note" role="alert" hidden>/.test(g));
t('刷怪 警告文案含確認清空與方案不受影響',
  g.includes('再按一次「確認清空」，目前刷怪計算機輸入將回到空白，已儲存方案不受影響。'));
t('刷怪 待確認狀態與按鈕文案切換',
  g.includes('var resetConfirmPending = false;') &&
  g.includes('$("btn-reset").textContent = on ? "確認清空" : "清空設定";') &&
  g.includes('$("reset-confirm-note").hidden = !on;'));
// 第一次按只進入待確認並 return，清除邏輯在守衛之後
const guard = g.indexOf('if (!resetConfirmPending) { setResetConfirm(true); return; }');
const clearBody = g.indexOf('state = clone(DEFAULT_STATE);', guard);
t('刷怪 第一次按不清除（守衛在清除邏輯之前）', guard > -1 && clearBody > guard);
t('刷怪 第二次按先解除待確認再清除',
  g.indexOf('setResetConfirm(false);', guard) > guard && g.indexOf('setResetConfirm(false);', guard) < clearBody);
// 取消路徑：其他操作／改欄位／按鈕上 Esc 皆取消待命、不清除
t('刷怪 其他點擊取消待確認', g.includes('if (resetConfirmPending && e.target !== $("btn-reset")) setResetConfirm(false);'));
t('刷怪 改欄位（input/change）取消待確認',
  g.includes('document.addEventListener("input", function () { if (resetConfirmPending) setResetConfirm(false); }, true);') &&
  g.includes('document.addEventListener("change", function () { if (resetConfirmPending) setResetConfirm(false); }, true);'));
t('刷怪 登入狀態變更取消待確認',
  g.includes('document.addEventListener("test-auth-changed", function () { if (resetConfirmPending) setResetConfirm(false); });'));
t('刷怪 按鈕 Esc 取消待確認且不連帶其他層',
  g.includes('if (e.key === "Escape" && resetConfirmPending) { e.stopPropagation(); setResetConfirm(false); }'));
// 清除範圍僅目前輸入：原清除邏輯保留，且不寫入／刪除已儲存方案
const handlerStart = g.indexOf('$("btn-reset").addEventListener("click"');
const handlerEnd = g.indexOf('/* ---- presets ---- */', handlerStart);
const handler = handlerStart > -1 && handlerEnd > handlerStart ? g.slice(handlerStart, handlerEnd) : '';
t('刷怪 清除邏輯保留（baseline／同步輸入／自動儲存／成功提示）',
  handler.includes('setBaseline(state, null);') && handler.includes('syncInputs();') &&
  handler.includes('autosaveNow();') && handler.includes('showNotice("已清空設定，所有欄位回到空白。", "success");'));
t('刷怪 清除不動已儲存方案（無 presets 指派／persistPresets）',
  handler.length > 0 && !/\bpresets\s*=/.test(handler) && !handler.includes('persistPresets'));

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

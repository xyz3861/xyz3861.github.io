// v12 本機儲存失敗回歸測試（Node 模擬 + 靜態檢查）
// 驗證：lsSet 回傳結果、persistPresets 部分寫入失敗還原原值、
// applyRemote 同時比較方案與 DeletedPresets、失敗不顯示成功（靜態）。
// 真實瀏覽器 QuotaExceeded 情境見 ui-playwright.spec.js。
const path = require('path');
const { readPage } = require('./page-source'); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }

// ---- 模擬 transactional persist（比照頁面 persistPresets）----
function makeStore(failKeys) {
  const m = new Map();
  return {
    map: m,
    getItem: k => (m.has(k) ? m.get(k) : null),
    removeItem: k => m.delete(k),
    setItem: (k, v) => { if (failKeys.has(k)) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } m.set(k, String(v)); },
  };
}
function persist(store, presets, deleted) {
  const keys = ['p.presets', 'p.backup', 'p.deleted'];
  const lsSet = (k, v) => { try { store.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const oldRaw = keys.map(k => store.getItem(k));
  let ok = lsSet(keys[0], presets);
  if (ok && presets.length) ok = lsSet(keys[1], presets);
  if (ok) ok = lsSet(keys[2], deleted);
  if (!ok) keys.forEach((k, i) => { try { if (oldRaw[i] == null) store.removeItem(k); else store.setItem(k, oldRaw[i]); } catch (e) {} });
  return ok;
}
{
  const st = makeStore(new Set());
  t('正常寫入成功', persist(st, [{ id: 1 }], []) === true && st.getItem('p.presets') === '[{"id":1}]');
  // 備份鍵失敗：方案鍵已寫入也必須還原（部分寫入不生效）
  const st2 = makeStore(new Set(['p.backup']));
  st2.map.set('p.presets', '[{"id":0}]'); st2.map.set('p.deleted', '[]');
  const ok = persist(st2, [{ id: 1 }], [{ id: 2, at: 5 }]);
  t('部分寫入失敗回傳false', ok === false);
  t('部分寫入失敗還原原方案', st2.getItem('p.presets') === '[{"id":0}]');
  t('部分寫入失敗還原刪除紀錄', st2.getItem('p.deleted') === '[]');
  // 全面 quota：新增方案重新整理後不存在（且不顯示成功由頁面檢查保證）
  const st3 = makeStore(new Set(['p.presets', 'p.backup', 'p.deleted']));
  t('quota新增回傳false且無殘留', persist(st3, [{ id: 9 }], []) === false && st3.getItem('p.presets') === null);
}

// ---- 靜態檢查四頁 ----
const CALCS = [
  ['刷怪計算機', null, null],
  ['萬妖果計算機', '__wyPresets', 'testWanyaoguoDeletedPresets'],
  ['星痕計算機', '__xhPresets', 'testXinghenDeletedPresets'],
  ['寵物計算機', '__cwPresets', 'testChongwuDeletedPresets'],
  ['裝備計算機', '__zbPresets', 'testZhuangbeiDeletedPresets'],
  ['禮包計算機', '__lbPresets', 'testLibaoDeletedPresets'],
];
for (const [calc, glob, delField] of CALCS) {
  const s = readPage(path.join(BASE, calc, 'index.html'));
  t(calc + ' 有儲存失敗訊息', s.includes('SAVE_FAIL_MSG') && s.includes('資料未保存'));
  t(calc + ' persistPresets回傳結果', /function persistPresets\(\) \{[\s\S]*?return ok;/.test(s));
  if (glob) {
    t(calc + ' lsSet回傳bool', s.includes('return true; } catch (e) { return false; }'));
    t(calc + ' applyRemote比較刪除紀錄', s.includes('__presetEqual(__pdata.deleted, d.' + delField));
    t(calc + ' 新增失敗保留名稱輸入', s.includes('名稱輸入保留，不顯示成功'));
    t(calc + ' 改名失敗保留草稿', s.includes('renameEdit 與草稿保留'));
  } else {
    t(calc + ' 320px tabs不溢出CSS', s.includes('@media (max-width:400px){.tabs{flex-wrap:wrap'));
    t(calc + ' 改名失敗保留草稿', s.includes('renameEdit 與草稿保留'));
    t(calc + ' 新增失敗保留名稱輸入', s.includes('名稱輸入保留，不顯示成功'));
  }
}

// ---- v13：完整還原所有相關儲存鍵（載入真正的 shared/preset-tx.js）----
global.window = {};
require('../shared/preset-tx.js');
const TXKEYS = ['p.presets.v1','p.presetsBackup.v1','p.deletedPresets.v1','p.activePresetId.v1','p.baselineState.v1','p.state.v1'];
function makeTxStore(failKey, failAfterFirst) {
  const m = new Map(); let writes = {};
  return { map: m,
    getItem: k => (m.has(k) ? m.get(k) : null),
    removeItem: k => m.delete(k),
    setItem: (k, v) => {
      writes[k] = (writes[k] || 0) + 1;
      if (k === failKey && (!failAfterFirst || writes[k] > 1)) {
        const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
      }
      m.set(k, String(v));
    } };
}
// 比照頁面操作序列：presetTx.begin -> persistPresets -> setBaseline -> commit/rollback
function runOp(store, mem, op) {
  const tx = window.__makePresetTx(store, TXKEYS);
  const lsSet = (k, v) => { try { store.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  function persist() {
    const own = tx.begin();
    let ok = lsSet('p.presets.v1', mem.presets);
    if (ok && mem.presets.length) ok = lsSet('p.presetsBackup.v1', mem.presets);
    if (ok) ok = lsSet('p.deletedPresets.v1', mem.deleted);
    if (!ok) tx.rollback(); else if (own) tx.commit();
    return ok;
  }
  function setBaseline(state, id) {
    const own = tx.begin();
    let ok = lsSet('p.baselineState.v1', state);
    if (ok) ok = lsSet('p.activePresetId.v1', id);
    if (!ok) tx.rollback(); else if (own) tx.commit();
    return ok;
  }
  tx.begin();
  let ok;
  if (op === 'load') { lsSet('p.state.v1', mem.state); ok = setBaseline(mem.state, mem.active); }
  else if (op === 'rename') ok = persist();
  else ok = persist() && setBaseline(mem.state, mem.active);
  if (ok) tx.commit();
  return { ok, restoreFailed: tx.restoreFailed() };
}
function seed(store, withExisting) {
  if (!withExisting) { store.map.set('p.baselineState.v1', '{"a":1}'); store.map.set('p.state.v1', '{"a":1}'); return; }
  store.map.set('p.presets.v1', '[{"id":1,"name":"A","state":{"a":1},"updated_at":10}]');
  store.map.set('p.presetsBackup.v1', '[{"id":1,"name":"A","state":{"a":1},"updated_at":10}]');
  store.map.set('p.deletedPresets.v1', '[]');
  store.map.set('p.activePresetId.v1', '1');
  store.map.set('p.baselineState.v1', '{"a":1}');
  store.map.set('p.state.v1', '{"a":1}');
}
function snapOf(store) { const o = {}; TXKEYS.forEach(k => { o[k] = store.getItem(k); }); return JSON.stringify(o); }
const A = { id: 1, name: 'A', state: { a: 1 }, updated_at: 10 };
const GHOST = { id: 2, name: 'Ghost', state: { a: 2 }, updated_at: 20 };
const OPS = [
  ['空白首次新增Ghost', false, { presets: [GHOST], deleted: [], state: { a: 2 }, active: 2 }, 'save'],
  ['已有方案新增', true, { presets: [A, GHOST], deleted: [], state: { a: 2 }, active: 2 }, 'save'],
  ['覆蓋', true, { presets: [{ id: 1, name: 'A', state: { a: 9 }, updated_at: 30 }], deleted: [], state: { a: 9 }, active: 1 }, 'save'],
  ['改名', true, { presets: [{ id: 1, name: '新名', state: { a: 1 }, updated_at: 30 }], deleted: [], state: { a: 1 }, active: 1 }, 'rename'],
  ['刪除', true, { presets: [], deleted: [{ id: 1, at: 30 }], state: { a: 1 }, active: null }, 'save'],
  ['載入', true, { presets: [A], deleted: [], state: { a: 5 }, active: 1 }, 'load'],
];
for (const failKey of TXKEYS.slice(0, 5)) {
  for (const [opName, existing, mem, op] of OPS) {
    if (op === 'rename' && failKey !== 'p.presets.v1' && failKey !== 'p.presetsBackup.v1' && failKey !== 'p.deletedPresets.v1') continue;
    if (op === 'load' && failKey !== 'p.baselineState.v1' && failKey !== 'p.activePresetId.v1') continue; // 載入不寫方案鍵
    if (opName === '刪除' && failKey === 'p.presetsBackup.v1') continue; // 刪空後不寫備份（保留原備份防誤刪）
    const st = makeTxStore(failKey, false);
    seed(st, existing);
    const before = snapOf(st);
    const r = runOp(st, mem, op);
    t(`v13 ${opName} 於 ${failKey} 失敗回傳false`, r.ok === false);
    t(`v13 ${opName} 於 ${failKey} 完整還原全部鍵`, snapOf(st) === before);
    t(`v13 ${opName} 於 ${failKey} 還原成功不誤報`, r.restoreFailed === false);
  }
}
// Ghost 復活情境：activePresetId 失敗後備份不得留 Ghost，合併來源（備份）無 Ghost
{
  const st = makeTxStore('p.activePresetId.v1', false); seed(st, false);
  const r = runOp(st, { presets: [GHOST], deleted: [], state: { a: 2 }, active: 2 }, 'save');
  t('v13 Ghost情境備份無殘留', r.ok === false && st.getItem('p.presetsBackup.v1') === null && st.getItem('p.presets.v1') === null);
}
// 還原本身失敗：presets 第一次寫入成功、active 失敗、還原 presets 時再次寫入失敗
{
  const st = makeTxStore('p.presets.v1', true); seed(st, true);
  // 另讓 activePresetId 也失敗以觸發 rollback：改用雙鍵失敗 store
  const orig = st.setItem;
  st.setItem = (k, v) => { if (k === 'p.activePresetId.v1') { const e = new Error('quota'); throw e; } return orig(k, v); };
  const r = runOp(st, { presets: [A, GHOST], deleted: [], state: { a: 2 }, active: 2 }, 'save');
  t('v13 還原失敗明確旗標', r.ok === false && r.restoreFailed === true);
}
// 正常操作成功且 commit 後不還原
{
  const st = makeTxStore(null, false); seed(st, false);
  const r = runOp(st, { presets: [GHOST], deleted: [], state: { a: 2 }, active: 2 }, 'save');
  t('v13 正常新增成功全鍵寫入', r.ok === true && JSON.parse(st.getItem('p.presetsBackup.v1'))[0].name === 'Ghost'
    && st.getItem('p.activePresetId.v1') === '2');
}
// 靜態檢查四頁 v13 接入
for (const [calc] of CALCS) {
  const s = readPage(path.join(BASE, calc, 'index.html'));
  t(calc + ' v13 載入preset-tx', s.includes('shared/preset-tx.js?v=20261230a'));
  t(calc + ' v13 交易begin/commit', (calc === '刷怪計算機' ? ['presetTx.begin()', 'presetTx.commit()', 'presetTx.rollback()'] : ['tx.begin()', 'tx.commit()', 'tx.rollback()']).every(x => s.includes(x)));
  t(calc + ' v13 還原失敗提示', s.includes('RESTORE_FAIL_MSG') && s.includes('無法完整還原'));
  t(calc + ' v13 不建議清除本站資料', s.includes('不要清除本站資料') && !s.includes('請清理瀏覽器儲存空間'));
  t(calc + ' v13 失敗不再重呼叫persist還原', !/persistPresets\(\); notice\(presetFailMsg/.test(s) && !/persistPresets\(\); showNotice/.test(s));
}

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

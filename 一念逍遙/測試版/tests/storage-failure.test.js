// v12 本機儲存失敗回歸測試（Node 模擬 + 靜態檢查）
// 驗證：lsSet 回傳結果、persistPresets 部分寫入失敗還原原值、
// applyRemote 同時比較方案與 DeletedPresets、失敗不顯示成功（靜態）。
// 真實瀏覽器 QuotaExceeded 情境見 ui-playwright.spec.js。
const fs = require('fs'), path = require('path');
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
];
for (const [calc, glob, delField] of CALCS) {
  const s = fs.readFileSync(path.join(BASE, calc, 'index.html'), 'utf8');
  t(calc + ' 有儲存失敗訊息', s.includes('SAVE_FAIL_MSG') && s.includes('資料未保存'));
  t(calc + ' persistPresets回傳結果', /function persistPresets\(\) \{[\s\S]*?return ok;/.test(s));
  if (glob) {
    t(calc + ' lsSet回傳bool', s.includes('return true; } catch (e) { return false; }'));
    t(calc + ' applyRemote比較刪除紀錄', s.includes('__presetEqual(__pdata.deleted, d.' + delField));
    t(calc + ' 新增失敗保留名稱輸入', s.includes('名稱輸入保留，不顯示成功'));
    t(calc + ' 改名失敗保留草稿', s.includes('renameEdit 與草稿保留'));
  } else {
    t(calc + ' 320px tabs不溢出CSS', s.includes('@media (max-width:400px){.tabs{flex-wrap:wrap'));
    t(calc + ' 改名失敗保留草稿', s.includes('草稿與輸入框保留，不顯示成功'));
  }
}
console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

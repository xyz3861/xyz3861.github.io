// v09 雙裝置/多裝置方案同步回歸測試
// 執行：node tests/preset-sync.test.js（或 npm test）
// 載入正式共用模組 shared/preset-compare.js，合併邏輯比照各計算機 merge()：
// 以 id 取較新者、同時間戳以正規化內容決勝、墓碑刪除、結果依 id 穩定排序、
// 與雲端比較用正規化相等才決定是否回寫。不連 Firebase、不含任何帳號資料。
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(BASE, 'shared/preset-compare.js'), 'utf8'), sandbox);
const { __presetCanon: canon, __presetEqual: equal, __presetSortById: sortById } = sandbox.window;
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
const clone = o => JSON.parse(JSON.stringify(o));

// ---- 正規化比較單元 ----
const A = { id: 1700000000001, name: 'A', state: { x: 1, y: 2 }, updated_at: 100 };
const B = { id: 1700000000002, name: 'B', state: { x: 3 }, updated_at: 200 };
t('順序不同視為相同', equal([A, B], [B, A]));
t('欄位順序不同視為相同', equal([{ id: 1, name: 'n', state: { a: 1, b: 2 } }],
                                  [{ state: { b: 2, a: 1 }, name: 'n', id: 1 }]));
t('內容不同不相等', !equal([A], [{ ...A, name: 'A2' }]));
t('巢狀無id陣列順序保留', !equal([{ id: 1, state: { list: [1, 2] } }],
                                   [{ id: 1, state: { list: [2, 1] } }]));
t('空與null相等', equal([], null) && equal(null, []));
t('墓碑順序不同視為相同', equal([{ id: 1, at: 5 }, { id: 2, at: 6 }],
                                   [{ id: 2, at: 6 }, { id: 1, at: 5 }]));

// ---- 裝置模擬（比照頁面 merge + 回寫判定）----
function merge(local, remote, localDel, remoteDel) {
  const byId = {};
  [local, remote].forEach(list => (list || []).forEach(p => {
    if (!p || p.id == null) return;
    if (!byId[p.id] || (p.updated_at || 0) > (byId[p.id].updated_at || 0)
        || ((p.updated_at || 0) === (byId[p.id].updated_at || 0) && canon(p) > canon(byId[p.id]))) byId[p.id] = p;
  }));
  const deadMap = {};
  (localDel || []).concat(remoteDel || []).forEach(x => {
    if (x && x.id != null) deadMap[x.id] = Math.max(deadMap[x.id] || 0, x.at || 0);
  });
  const deleted = sortById(Object.keys(deadMap).map(k => ({ id: isNaN(+k) ? k : +k, at: deadMap[k] })));
  const presets = sortById(Object.values(byId).filter(p => !(deadMap[p.id] >= (p.updated_at || 0))));
  return { presets, deleted };
}
// 一輪：每台裝置依序收到雲端快照，合併後與雲端正規化比較，不同才回寫
function simulate(devices, cloud, rounds) {
  let writes = 0; const writesPerRound = [];
  for (let r = 0; r < rounds; r++) {
    let rw = 0;
    for (const d of devices) {
      const m = merge(clone(d.presets), clone(cloud.presets), clone(d.deleted), clone(cloud.deleted));
      d.presets = m.presets; d.deleted = m.deleted;
      if (!equal(m.presets, cloud.presets) || !equal(m.deleted, cloud.deleted)) {
        cloud.presets = clone(m.presets); cloud.deleted = clone(m.deleted); writes++; rw++;
      }
    }
    writesPerRound.push(rw);
  }
  return { writes, writesPerRound, cloud };
}
const dev = presets => ({ presets: clone(presets), deleted: [] });

// 情境1：A持有方案A、B持有方案B，交替同步100輪
{
  const devices = [dev([A]), dev([B])];
  const cloud = { presets: [], deleted: [] };
  const r = simulate(devices, cloud, 100);
  t('雙裝置100輪最終一致', equal(devices[0].presets, devices[1].presets) && equal(devices[0].presets, cloud.presets));
  t('雙裝置收斂後不再寫入', r.writesPerRound.slice(5).every(w => w === 0));
  t('雙裝置總寫入有限(<=4)', r.writes <= 4);
  t('雙裝置兩方案都保留', cloud.presets.length === 2);
}
// 情境2：雲端順序與本機相反（舊版寫入的 [B,A]）
{
  const devices = [dev([A, B]), dev([B, A])];
  const cloud = { presets: clone([B, A]), deleted: [] };
  const r = simulate(devices, cloud, 100);
  t('順序相反不回寫', r.writes === 0);
}
// 情境3：三台裝置各持有不同方案，100輪
{
  const C = { id: 1700000000003, name: 'C', state: { x: 9 }, updated_at: 300 };
  const devices = [dev([A]), dev([B]), dev([C])];
  const cloud = { presets: [], deleted: [] };
  const r = simulate(devices, cloud, 100);
  t('三裝置100輪最終一致', devices.every(d => equal(d.presets, cloud.presets)));
  t('三裝置收斂後不再寫入', r.writesPerRound.slice(5).every(w => w === 0));
  t('三裝置三方案都保留', cloud.presets.length === 3);
}
// 情境4：同時間戳、不同內容（兩台同時改同一方案）
{
  const A1 = { id: 1700000000010, name: '甲', state: { x: 1 }, updated_at: 500 };
  const A2 = { id: 1700000000010, name: '乙', state: { x: 2 }, updated_at: 500 };
  const devices = [dev([A1]), dev([A2])];
  const cloud = { presets: clone([A1]), deleted: [] };
  const r = simulate(devices, cloud, 100);
  t('同時間戳最終一致不互翻', equal(devices[0].presets, devices[1].presets) && equal(devices[0].presets, cloud.presets));
  t('同時間戳收斂後不再寫入', r.writesPerRound.slice(5).every(w => w === 0));
}
// 情境5：同時新增+修改+刪除，離線恢復後同步
{
  const devices = [dev([A, B]), dev([A])];
  devices[0].deleted = [{ id: B.id, at: 400 }];            // A裝置離線刪B
  devices[0].presets = [ { ...A, name: 'A改', updated_at: 400 } ];
  devices[1].presets = [ clone(A), { id: 1700000000009, name: '新', state: {}, updated_at: 350 } ]; // B裝置離線新增
  const cloud = { presets: clone([A, B]), deleted: [] };
  const r = simulate(devices, cloud, 100);
  const names = cloud.presets.map(p => p.name).sort();
  t('離線刪除生效', !cloud.presets.some(p => p.id === B.id));
  t('離線修改與新增都保留', JSON.stringify(names) === JSON.stringify(['A改', '新']));
  t('離線恢復收斂後不再寫入', r.writesPerRound.slice(5).every(w => w === 0));
  t('墓碑保留', cloud.deleted.some(x => x.id === B.id));
}
// 情境6：空裝置不得清空雲端（空白防覆蓋）
{
  const devices = [dev([]), dev([A, B])];
  const cloud = { presets: clone([A, B]), deleted: [] };
  const r = simulate(devices, cloud, 100);
  t('空裝置不清空雲端', cloud.presets.length === 2 && r.writes === 0);
}

// 情境7（v12）：方案相同但遠端刪除紀錄缺一筆 → 必須回寫補齊
{
  const devices = [{ presets: clone([A]), deleted: [{ id: B.id, at: 400 }] }];
  const cloud = { presets: clone([A]), deleted: [] };
  const r = simulate(devices, cloud, 100);
  t('刪除紀錄缺失會回寫', r.writes >= 1 && cloud.deleted.some(x => x.id === B.id));
  t('刪除紀錄補齊後收斂', r.writesPerRound.slice(5).every(w => w === 0));
}
// 情境8（v12）：兩裝置先後刪除不同方案 + 舊裝置重新上線帶舊備份
{
  const C = { id: 1700000000003, name: 'C', state: {}, updated_at: 300 };
  const devices = [
    { presets: clone([A, C]), deleted: [{ id: B.id, at: 400 }] },
    { presets: clone([A, B]), deleted: [{ id: C.id, at: 450 }] },
    { presets: clone([A, B, C]), deleted: [] }, // 舊裝置/舊備份
  ];
  const cloud = { presets: clone([A, B, C]), deleted: [] };
  const r = simulate(devices, cloud, 100);
  t('先後刪除皆生效不復活', cloud.presets.length === 1 && cloud.presets[0].id === A.id);
  t('三裝置刪除紀錄一致', devices.every(d => equal(d.deleted, cloud.deleted)));
  t('三裝置刪除收斂後不再寫入', r.writesPerRound.slice(5).every(w => w === 0));
}
// 情境9（v12）：明確復原（updated_at 晚於墓碑）保留
{
  const revived = { ...B, updated_at: 600 };
  const devices = [{ presets: clone([A, revived]), deleted: [{ id: B.id, at: 400 }] }];
  const cloud = { presets: clone([A]), deleted: [{ id: B.id, at: 400 }] };
  const r = simulate(devices, cloud, 100);
  t('明確復原方案保留', cloud.presets.some(p => p.id === B.id));
  t('復原後收斂', r.writesPerRound.slice(5).every(w => w === 0));
}


console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

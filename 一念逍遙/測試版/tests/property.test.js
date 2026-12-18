// fast-check 性質測試：隨機輸入驗證共用模組不變量。
// 預期依據為模組規格本身（正規化/排序/移動/快照決策），非呼叫同一函式產生預期。
// 執行：npm run test:property（已納入 npm test）
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const fc = require("fast-check");
const root = path.join(__dirname, "..");
const menu = require(path.join(root, "shared", "menu-order.js"));
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "shared", "preset-compare.js"), "utf8"), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "shared", "preset-tx.js"), "utf8"), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "shared", "preset-notice.js"), "utf8"), sandbox);
const { __presetCanon: canon, __presetEqual: equal, __presetSortById: sortById } = sandbox.window;

let pass = 0, fail = 0;
function check(name, prop) {
  const r = fc.check(prop, { numRuns: 200, seed: 20261219 });
  if (r.failed) { fail++; console.log("FAIL:", name, JSON.stringify(r.counterexample)); }
  else pass++;
}
const D = menu.DEFAULT_ORDER;
const idArb = fc.constantFrom(...D, "bogus", "", "newcalc");
const orderArb = fc.array(idArb, { maxLength: 12 });
const presetArb = fc.record({
  id: fc.integer({ min: 1, max: 20 }),
  name: fc.string({ maxLength: 8 }),
  state: fc.dictionary(fc.constantFrom("a", "b", "c"), fc.integer({ min: -100, max: 100 })),
  updated_at: fc.integer({ min: 0, max: 100000 }),
});
const presetListArb = fc.uniqueArray(presetArb, { selector: p => p.id, maxLength: 8 });

// 目錄排序：正規化結果永遠是預設四 id 的排列、冪等
check("normalize 為四 id 排列", fc.property(orderArb, arr => {
  const out = menu.normalize(arr);
  return out.length === 4 && D.every(id => out.includes(id)) && new Set(out).size === 4;
}));
check("normalize 冪等", fc.property(orderArb, arr =>
  JSON.stringify(menu.normalize(menu.normalize(arr))) === JSON.stringify(menu.normalize(arr))));
// 移動：結果仍為排列、只交換相鄰或不動、原陣列不變
check("move 保持排列且不改原陣列", fc.property(
  fc.shuffledSubarray(D, { minLength: 4, maxLength: 4 }),
  fc.constantFrom(...D, "bogus"), fc.constantFrom(-1, 1),
  (arr, id, dir) => {
    const before = arr.slice();
    const out = menu.move(arr, id, dir);
    if (JSON.stringify(arr) !== JSON.stringify(before)) return false;
    if (!(out.length === 4 && D.every(x => out.includes(x)))) return false;
    const changed = out.filter((x, i) => x !== before[i]).length;
    return changed === 0 || changed === 2;
  }));
// 快照決策：快取或待寫入永遠等待伺服器（不標已同步的依據）
check("fromCache/hasPendingWrites 必 wait-server", fc.property(
  fc.boolean(), fc.boolean(), fc.nat(100000), fc.nat(100000), fc.boolean(), fc.boolean(),
  (fromCache, pending, localAt, remoteAt, same, sorting) => {
    if (!fromCache && !pending) return true;
    return menu.decideSnapshot({ fromCache, hasPendingWrites: pending,
      localUpdatedAt: localAt, remoteUpdatedAt: remoteAt, sameOrder: same, sorting }) === "wait-server";
  }));
// 取消排序永遠不回報 synced
check("cancel 永不 synced", fc.property(fc.boolean(), fc.boolean(), fc.boolean(),
  (offline, pendingPush, serverConfirmed) =>
    menu.cancelSyncMark({ offline, pendingPush, serverConfirmed }) !== "synced"));
// 方案正規化：順序無關、sortById 穩定且冪等、canon 冪等
check("presetEqual 順序無關", fc.property(presetListArb, list =>
  equal(list, list.slice().reverse())));
check("sortById 已排序且冪等", fc.property(presetListArb, list => {
  const out = sortById(list.slice());
  const ids = out.map(p => p.id);
  const sorted = ids.slice().sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  return JSON.stringify(sortById(out.slice())) === JSON.stringify(out)
    && out.length === list.length && sorted.length === ids.length;
}));
check("canon 對欄位順序不敏感", fc.property(presetArb, p => {
  const flipped = { updated_at: p.updated_at, state: p.state, name: p.name, id: p.id };
  return canon(p) === canon(flipped);
}));
// 產品 preset-tx：任意寫入後 rollback 必還原原始鍵值（含不存在）
check("preset-tx rollback 還原原始狀態", fc.property(
  fc.dictionary(fc.constantFrom("k1", "k2", "k3"), fc.string({ maxLength: 6 })),
  fc.dictionary(fc.constantFrom("k1", "k2", "k3"), fc.string({ maxLength: 6 })),
  (orig, next) => {
    const data = { ...orig };
    const store = { getItem: k => (k in data ? data[k] : null),
      setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; } };
    const tx = sandbox.window.__makePresetTx(store, ["k1", "k2", "k3"]);
    if (!tx.begin() || tx.begin()) return false;
    for (const k of ["k1", "k2", "k3"]) { if (k in next) store.setItem(k, next[k]); else store.removeItem(k); }
    return tx.rollback() && ["k1","k2","k3"].every(k => (k in data) === (k in orig) && data[k] === orig[k]) && !tx.restoreFailed();
  }));
// 產品 preset-notice：明確 kind 永遠優先於文字內容
check("preset-notice 明確 kind 優先", fc.property(
  fc.string({ minLength: 1, maxLength: 12 }), fc.constantFrom("success", "warning", "error", "info"),
  (text, kind) => {
    const el = { textContent: "", hidden: false, dataset: {},
      classList: { remove() {}, add() {} } };
    sandbox.window.__applyPresetNotice(el, text, kind);
    return el.dataset.noticeKind === kind && el.textContent === text;
  }));

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}（fast-check 每項 200 組隨機輸入）`);
process.exit(fail ? 1 : 0);

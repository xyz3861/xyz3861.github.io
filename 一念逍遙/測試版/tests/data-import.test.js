/* v39.1 B-036 雙向資料匯入離線測試：純邏輯 + 假 Firestore 交易模擬。
   不連線上、不讀寫玩家資料。 */
"use strict";
const assert = require("assert");
const di = require("../shared/data-import.js");
let pass = 0, fail = 0;
function t(name, fn) {
  return Promise.resolve().then(fn).then(
    () => { pass++; console.log("ok -", name); },
    (e) => { fail++; console.log("FAIL -", name, "-", e && e.message); });
}
const NOW = 1766000000000;
let idSeq = 900000;
const makeId = () => ++idSeq;
/* P-BUG-004：執行層守衛用的管理員身分（站內管理員 Email + 已驗證） */
const ADMIN = { uid: "u1", email: "jerry10655156@gmail.com", emailVerified: true };

const formalDoc = {
  settings: { level: 10, auto: false, zero: 0 },
  presets: [{ id: 1, name: "甲", data: { a: 1 } }, { id: 2, name: "乙", data: { a: 2 } }],
  updatedAt: NOW - 1000, deviceId: "devF",
  wanyaoguoSettings: { grade: 3 }, wanyaoguoPresets: [],
  menuOrder: ["chongwu", "shuaguai", "wanyaoguo", "xinghen"], menuOrderUpdatedAt: NOW - 500,
  /* 白名單外：不得被萃取/搬移 */
  changelogReadSeq: 9, testAdminMenuOrder: ["announcement"], adminNote: "x"
};
const testDoc = {
  testSettings: {}, testPresets: [{ id: 1, name: "甲", data: { a: 1 } },
    { id: 2, name: "乙改", data: { a: 22 } }, { id: 3, name: "丙", data: { a: 3 } }],
  testUpdatedAt: NOW - 2000,
  testMenuOrder: ["shuaguai", "wanyaoguo", "xinghen", "chongwu"],
  changelogReadSeq: 7
};

async function main() {
  await t("白名單萃取排除已讀/管理員欄位", () => {
    const x = di.extract(formalDoc, "formal");
    assert.strictEqual(JSON.stringify(x).includes("changelogReadSeq"), false);
    assert.strictEqual(JSON.stringify(x).includes("adminNote"), false);
    assert.strictEqual(x.calcs.shuaguai.settings.level, 10);
    assert.strictEqual(x.calcs.xinghen.settings, null); /* 缺欄與空白區分 */
    assert.deepStrictEqual(x.calcs.wanyaoguo.presets, []);
  });
  await t("欄位對映 formal/test 前綴", () => {
    assert.strictEqual(di.fields("formal", di.CALCS[0]).settings, "settings");
    assert.strictEqual(di.fields("test", di.CALCS[0]).settings, "testSettings");
    assert.strictEqual(di.fields("test", di.CALCS[1]).presets, "testWanyaoguoPresets");
    assert.strictEqual(di.ENVS.test.orderField, "testMenuOrder");
  });
  await t("空白判定 0/false 為有效值", () => {
    assert.strictEqual(di.isBlank({ a: 0 }), false);
    assert.strictEqual(di.isBlank({ a: false }), false);
    assert.strictEqual(di.isBlank({ a: "", b: null, c: {} }), true);
    assert.strictEqual(di.isBlank(null), true);
  });
  await t("差異預覽計數", () => {
    const p = di.diffPreview(di.extract(formalDoc, "formal"), di.extract(testDoc, "test"));
    assert.strictEqual(p.calcs.shuaguai.settings, "dstBlank");
    assert.strictEqual(p.calcs.shuaguai.addPresets, 1); /* 乙衝突保留兩版計新增，甲重複跳過 */
    assert.strictEqual(p.hasDiff, true);
  });
  await t("方案合併去重/衝突保留兩版/不刪目的端", () => {
    const m = di.mergePresets(formalDoc.presets, testDoc.testPresets, makeId);
    assert.strictEqual(m.merged.length, 4); /* 丙保留 + 乙匯入版 */
    assert.strictEqual(m.conflicts, 1);
    assert.ok(m.merged.some(p => p.name === "乙（匯入）"));
    assert.ok(m.merged.some(p => p.name === "丙"));
    const again = di.mergePresets(formalDoc.presets, m.merged, makeId);
    assert.strictEqual(again.added, 0); /* 冪等 */
  });
  await t("預設計畫僅補空缺+合併、不覆寫非空", () => {
    const src = di.extract(formalDoc, "formal"), dst = di.extract(testDoc, "test");
    const plan = di.buildPlan(src, dst, "test", {}, NOW, "devX", makeId);
    assert.deepStrictEqual(plan.write.testSettings, formalDoc.settings);
    assert.strictEqual(plan.write.testMenuOrder, undefined); /* 排序目的非空，fill 不覆寫 */
    assert.strictEqual(plan.write.testUpdatedAt, NOW); /* 不沿用來源時間戳 */
  });
  await t("明確採用來源才覆寫排序", () => {
    const src = di.extract(formalDoc, "formal"), dst = di.extract(testDoc, "test");
    const plan = di.buildPlan(src, dst, "test", { order: "source" }, NOW, "devX", makeId);
    assert.deepStrictEqual(plan.write.testMenuOrder, formalDoc.menuOrder);
  });
  await t("空白來源永不覆寫（即使選 source）", () => {
    const src = di.extract({ testSettings: {} }, "test");
    const dst = di.extract(formalDoc, "formal");
    const plan = di.buildPlan(src, dst, "formal",
      { calcs: { shuaguai: { settings: "source", presets: false } }, order: "keep" },
      NOW, "devX", makeId);
    assert.strictEqual(plan.write.settings, undefined);
    assert.strictEqual(plan.summary.changed, false);
  });
  await t("目的端未來時間戳以 +1 確保不回捲", () => {
    const src = di.extract(formalDoc, "formal");
    const dst = di.extract({ testSettings: {}, testUpdatedAt: NOW + 999999 }, "test");
    const plan = di.buildPlan(src, dst, "test", {}, NOW, "devX", makeId);
    assert.strictEqual(plan.write.testUpdatedAt, NOW + 1000000);
  });
  await t("備份驗證帳號/版本/白名單/容量", () => {
    const b = di.makeBackup("u1", "test", di.extract(testDoc, "test"), NOW);
    assert.strictEqual(di.validateBackup(b, "u1", "test").ok, true);
    assert.strictEqual(di.validateBackup(b, "u2", "test").ok, false);
    assert.strictEqual(di.validateBackup({ ...b, version: 99 }, "u1", "test").ok, false);
    const bad = JSON.parse(JSON.stringify(b));
    bad.data.calcs.shuaguai.changelogReadSeq = 1;
    assert.strictEqual(di.validateBackup(bad, "u1", "test").ok, false);
    const big = JSON.parse(JSON.stringify(b));
    big.data.calcs.shuaguai.settings = { blob: "x".repeat(di.MAX_BACKUP_BYTES) };
    assert.strictEqual(di.validateBackup(big, "u1", "test").ok, false);
  });
  await t("還原計畫與新修改阻擋", () => {
    const dst = di.extract(testDoc, "test");
    const b = di.makeBackup("u1", "test", dst, NOW);
    const after = di.extract({ ...testDoc, testSettings: { level: 99 } }, "test");
    di.setAfterFingerprint(b, di.fingerprint(after));
    assert.strictEqual(di.restorePlan(b, after, "test", NOW, "d", false).blocked, false);
    const newer = di.extract({ ...testDoc, testSettings: { level: 100 } }, "test");
    assert.strictEqual(di.restorePlan(b, newer, "test", NOW, "d", false).blocked, true);
    const forced = di.restorePlan(b, newer, "test", NOW, "d", true);
    assert.strictEqual(forced.blocked, false);
    assert.deepStrictEqual(forced.write.testSettings, {});
  });
  await t("偵測提示稍後/不再提醒/來源變化", () => {
    const base = { loggedIn: true, hasDiff: true, srcFingerprint: "fp1", now: NOW };
    assert.strictEqual(di.shouldPrompt({ ...base, record: {} }), true);
    assert.strictEqual(di.shouldPrompt({ ...base, loggedIn: false, record: {} }), false);
    assert.strictEqual(di.shouldPrompt({ ...base,
      record: { snoozeUntil: NOW + 1000, snoozeFingerprint: "fp1" } }), false);
    assert.strictEqual(di.shouldPrompt({ ...base, srcFingerprint: "fp2",
      record: { snoozeUntil: NOW + 1000, snoozeFingerprint: "fp1" } }), true);
    assert.strictEqual(di.shouldPrompt({ ...base,
      record: { neverFingerprint: "fp1" } }), false);
    assert.strictEqual(di.shouldPrompt({ ...base, srcFingerprint: "fp2",
      record: { neverFingerprint: "fp1" } }), true);
  });

  /* 假 Firestore：collection/doc/get/set/runTransaction */
  function fakeDb(docs) {
    const store = JSON.parse(JSON.stringify(docs));
    function ref(col, id) {
      return {
        get: () => Promise.resolve({
          exists: !!(store[col] && store[col][id]),
          data: () => JSON.parse(JSON.stringify(store[col][id]))
        }),
        _col: col, _id: id
      };
    }
    return {
      _store: store,
      collection: (col) => ({ doc: (id) => ref(col, id) }),
      runTransaction: (fn) => {
        const writes = [];
        const tx = {
          get: (r) => r.get(),
          set: (r, data, opts) => writes.push([r, data, opts, "set"]),
          update: (r, data) => writes.push([r, data, null, "update"])
        };
        /* Firestore 語意模擬：set merge:true 遞迴合併巢狀 map（殘留舊欄位）；
           update/mergeFields 頂層欄位整體取代；未列欄位不動。 */
        function deepMerge(dst, src) {
          Object.keys(src).forEach(k => {
            if (src[k] && typeof src[k] === "object" && !Array.isArray(src[k]) &&
                dst[k] && typeof dst[k] === "object" && !Array.isArray(dst[k]))
              deepMerge(dst[k], src[k]);
            else dst[k] = JSON.parse(JSON.stringify(src[k]));
          });
        }
        return fn(tx).then((result) => {
          writes.forEach(([r, data, opts, mode]) => {
            store[r._col] = store[r._col] || {};
            const existed = !!store[r._col][r._id];
            const cur = store[r._col][r._id] || {};
            if (mode === "set" && opts && opts.merge) deepMerge(cur, data);
            else Object.keys(data).forEach(k => {
              if (data[k] === "__DELETE__") delete cur[k];
              else cur[k] = JSON.parse(JSON.stringify(data[k]));
            });
            if (!existed && mode === "update") throw new Error("update 不存在文件");
            store[r._col][r._id] = cur;
          });
          return result;
        });
      }
    };
  }
  function fakeStorage(failSet) {
    const m = {};
    return { _m: m,
      getItem: k => (k in m ? m[k] : null),
      setItem: (k, v) => { if (failSet) throw new Error("quota"); m[k] = v; } };
  }

  await t("交易匯入正式->測試、來源不變、白名單外不搬", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage(false);
    const r = await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal", dstEnv: "test",
      choices: {}, now: NOW, deviceId: "devX", makeId,
      storage, backupKey: "bk" });
    assert.strictEqual(r.noop, false);
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, formalDoc.settings);
    assert.strictEqual(db._store["users-test"].u1.changelogReadSeq, 7); /* 未被來源 9 覆寫 */
    assert.deepStrictEqual(db._store.users.u1, formalDoc); /* 來源不變 */
    assert.ok(storage._m["bk.original"]); /* 備份已存入原始槽（2026-12-22 槽位制） */
    assert.strictEqual(storage._m.bk, undefined); /* 舊單一 key 不再寫入 */
    const again = await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal", dstEnv: "test",
      choices: {}, now: NOW + 1, deviceId: "devX", makeId, storage, backupKey: "bk2" });
    assert.strictEqual(again.noop, true); /* 重複匯入冪等 */
  });
  await t("交易匯入測試->正式（反向）", async () => {
    const db = fakeDb({ users: { u1: { settings: {} } },
      "users-test": { u1: { testSettings: { level: 5 }, testPresets: [{ id: 9, name: "丁" }] } } });
    const r = await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "test", dstEnv: "formal",
      choices: {}, now: NOW, deviceId: "devX", makeId,
      storage: fakeStorage(false), backupKey: "bk" });
    assert.strictEqual(r.noop, false);
    assert.deepStrictEqual(db._store.users.u1.settings, { level: 5 });
    assert.strictEqual(db._store.users.u1.presets.length, 1);
  });
  await t("備份失敗禁止匯入", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    await assert.rejects(di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal", dstEnv: "test",
      choices: {}, now: NOW, deviceId: "d", makeId,
      storage: fakeStorage(true), backupKey: "bk" }),
      (e) => e.code === "backup-failed");
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, {});
  });
  await t("還原交易與新修改阻擋/強制", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage(false);
    const r = await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal", dstEnv: "test",
      choices: {}, now: NOW, deviceId: "d", makeId, storage, backupKey: "bk" });
    db._store["users-test"].u1.testSettings = { level: 123 }; /* 匯入後新修改 */
    await assert.rejects(di.executeRestore(db, { user: ADMIN, uid: "u1", env: "test",
      backup: r.backup, now: NOW + 10, deviceId: "d", force: false,
      deleteField: () => "__DELETE__" }), (e) => e.code === "restore-blocked");
    const ok = await di.executeRestore(db, { user: ADMIN, uid: "u1", env: "test",
      backup: r.backup, now: NOW + 10, deviceId: "d", force: true,
      deleteField: () => "__DELETE__" });
    assert.strictEqual(ok.noop, false);
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, {});
  });
  await t("成本估算補正值", () => {
    assert.strictEqual(di.COST.importReads, 4);
    assert.strictEqual(di.COST.importWrites, 1);
  });


  /* --- 2026-12-21 ChatGPT 複審負向補正 --- */
  const goodBackup = () => di.makeBackup("u1", "test", di.extract(testDoc, "test"), NOW);
  await t("合法備份（含合法 null 欄位）驗證通過", () => {
    const b = goodBackup();
    assert.strictEqual(b.data.calcs.xinghen.settings, null);
    assert.strictEqual(di.validateBackup(b, "u1", "test").ok, true);
  });
  await t("data.calcs={} 拒絕且不產生刪除指令", () => {
    const b = goodBackup(); b.data.calcs = {};
    const v = di.validateBackup(b, "u1", "test");
    assert.strictEqual(v.ok, false);
    const plan = di.restorePlan(b, di.extract(testDoc, "test"), "test", NOW, "d", true);
    assert.strictEqual(plan.blocked, true);
    assert.strictEqual(JSON.stringify(plan).includes(di.DELETE), false);
  });
  await t("缺單一計算機/缺 settings/缺 presets/缺 updatedAt 皆拒絕", () => {
    for (const mut of [
      (b) => { delete b.data.calcs.chongwu; },
      (b) => { delete b.data.calcs.shuaguai.settings; },
      (b) => { delete b.data.calcs.shuaguai.presets; },
      (b) => { delete b.data.calcs.shuaguai.updatedAt; },
      (b) => { delete b.data.order; },
      (b) => { delete b.data.orderUpdatedAt; },
      (b) => { delete b.afterFingerprint; },
      (b) => { delete b.beforeFingerprint; },
      (b) => { delete b.createdAt; }
    ]) {
      const b = goodBackup(); mut(b);
      assert.strictEqual(di.validateBackup(b, "u1", "test").ok, false);
    }
  });
  await t("部分損毀型別拒絕（settings 陣列/presets 壞項/updatedAt 字串/order 重複）", () => {
    for (const mut of [
      (b) => { b.data.calcs.shuaguai.settings = []; },
      (b) => { b.data.calcs.shuaguai.presets = [{ name: 1 }]; },
      (b) => { b.data.calcs.shuaguai.updatedAt = "x"; },
      (b) => { b.data.order = ["shuaguai", "shuaguai"]; },
      (b) => { b.data.calcs.shuaguai = null; }
    ]) {
      const b = goodBackup(); mut(b);
      assert.strictEqual(di.validateBackup(b, "u1", "test").ok, false);
    }
  });
  await t("缺 afterFingerprint 不略過新修改保護；狀態未變可還原；force 明確確認可還原", () => {
    const b = goodBackup(); /* afterFingerprint=null */
    const same = di.restorePlan(b, di.extract(testDoc, "test"), "test", NOW, "d", false);
    assert.strictEqual(same.blocked, false);
    const changedDoc = JSON.parse(JSON.stringify(testDoc));
    changedDoc.testSettings = { level: 999 };
    const blocked = di.restorePlan(b, di.extract(changedDoc, "test"), "test", NOW, "d", false);
    assert.strictEqual(blocked.blocked, true);
    const forced = di.restorePlan(b, di.extract(changedDoc, "test"), "test", NOW, "d", true);
    assert.strictEqual(forced.blocked, false);
  });
  await t("容量以 UTF-8 位元組計算（中文 3 bytes）", () => {
    assert.strictEqual(di.utf8Bytes("中文a"), 7);
    const b = goodBackup();
    b.data.calcs.shuaguai.settings = { blob: "中".repeat(320000) }; /* 字串長度 < 上限，UTF-8 > 上限 */
    assert.ok(JSON.stringify(b).length < di.MAX_BACKUP_BYTES);
    const v = di.validateBackup(b, "u1", "test");
    assert.strictEqual(v.ok, false);
    assert.ok(v.errors.some((e) => e.includes("UTF-8")));
  });


  /* --- 2026-12-21 備份完整性追加補正 --- */
  await t("竄改 settings=null 保留原始指紋：validate 拒絕、force 不可繞過、不產生 DELETE", async () => {
    const b = goodBackup();
    const after = di.extract({ ...testDoc, testSettings: { level: 99 } }, "test");
    di.setAfterFingerprint(b, di.fingerprint(after));
    assert.strictEqual(di.validateBackup(b, "u1", "test").ok, true);
    const tampered = JSON.parse(JSON.stringify(b));
    tampered.data.calcs.shuaguai.settings = null; /* 保留原始 beforeFingerprint */
    const v = di.validateBackup(tampered, "u1", "test");
    assert.strictEqual(v.ok, false);
    assert.ok(v.errors.some(e => e.includes("完整性")));
    for (const force of [false, true]) {
      const plan = di.restorePlan(tampered, after, "test", NOW, "d", force);
      assert.strictEqual(plan.blocked, true);
      assert.strictEqual(plan.integrity, true);
      assert.strictEqual(JSON.stringify(plan).includes(di.DELETE), false);
    }
    const db = fakeDb({ "users-test": { u1: { ...testDoc, testSettings: { level: 99 } } } });
    await assert.rejects(di.executeRestore(db, { user: ADMIN, uid: "u1", env: "test",
      backup: tampered, now: NOW, deviceId: "d", force: true,
      deleteField: () => "__DELETE__" }), (e) => e.code === "backup-invalid");
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, { level: 99 });
  });
  await t("合法 null 備份（指紋相符）可還原並刪除欄位", async () => {
    const emptyDoc = { testMenuOrder: testDoc.testMenuOrder };
    const b = di.makeBackup("u1", "test", di.extract(emptyDoc, "test"), NOW);
    assert.strictEqual(b.data.calcs.shuaguai.settings, null);
    assert.strictEqual(di.validateBackup(b, "u1", "test").ok, true);
    const db = fakeDb({ "users-test": { u1: { testSettings: { level: 1 },
      testPresets: [{ id: 1, name: "甲" }], changelogReadSeq: 3 } } });
    const ok = await di.executeRestore(db, { user: ADMIN, uid: "u1", env: "test", backup: b,
      now: NOW, deviceId: "d", force: true, deleteField: () => "__DELETE__" });
    assert.strictEqual(ok.noop, false);
    assert.strictEqual("testSettings" in db._store["users-test"].u1, false);
    assert.strictEqual(db._store["users-test"].u1.changelogReadSeq, 3);
  });
  await t("竄改 afterFingerprint/beforeFingerprint/uid/createdAt 皆完整性拒絕", () => {
    for (const mut of [
      (b) => { b.afterFingerprint = di.fingerprint(di.extract(testDoc, "test")); },
      (b) => { b.beforeFingerprint = "deadbeef-0"; },
      (b) => { b.uid = "u1"; b.createdAt = NOW + 1; },
      (b) => { delete b.integrity; di.setAfterFingerprint(b, "x"); delete b.integrity; },
      (b) => { b.data.calcs.shuaguai.presets = []; },
      (b) => { b.data.order = ["xinghen", "chongwu", "shuaguai", "wanyaoguo"]; }
    ]) {
      const b = goodBackup(); mut(b);
      assert.strictEqual(di.validateBackup(b, "u1", "test").ok, false);
    }
  });
  await t("舊版弱指紋備份相容；竄改仍拒絕", () => {
    const b = goodBackup();
    b.beforeFingerprint = di.fingerprintLegacy(b.data);
    di.setAfterFingerprint(b, null);
    assert.strictEqual(di.validateBackup(b, "u1", "test").ok, true);
    const tampered = JSON.parse(JSON.stringify(b));
    tampered.data.calcs.shuaguai.settings = null;
    assert.strictEqual(di.validateBackup(tampered, "u1", "test").ok, false);
  });
  await t("巢狀 settings 還原不殘留新欄位、其他計算機與非匯入欄位不動", async () => {
    const dstDoc = { testSettings: { level: 1, nested: { a: 1 } },
      testWanyaoguoSettings: { grade: 3 }, changelogReadSeq: 5 };
    const b = di.makeBackup("u1", "test", di.extract(dstDoc, "test"), NOW);
    const db = fakeDb({ "users-test": { u1: {
      testSettings: { level: 2, nested: { a: 9, extra: 1 }, stale: true },
      testWanyaoguoSettings: { grade: 3 }, changelogReadSeq: 5 } } });
    await di.executeRestore(db, { user: ADMIN, uid: "u1", env: "test", backup: b,
      now: NOW, deviceId: "d", force: true, deleteField: () => "__DELETE__" });
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings,
      { level: 1, nested: { a: 1 } }); /* extra/stale 無殘留 */
    assert.deepStrictEqual(db._store["users-test"].u1.testWanyaoguoSettings, { grade: 3 });
    assert.strictEqual(db._store["users-test"].u1.changelogReadSeq, 5);
  });
  await t("巢狀 settings 匯入採用來源不殘留目的端舊欄位", async () => {
    const db = fakeDb({ users: { u1: { settings: { level: 10 } } },
      "users-test": { u1: { testSettings: { level: 1, stale: 2, nested: { x: 1 } },
        testWanyaoguoSettings: { grade: 7 }, changelogReadSeq: 4 } } });
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal", dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } }, order: "keep" },
      now: NOW, deviceId: "d", makeId, storage: fakeStorage(false), backupKey: "bk" });
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, { level: 10 });
    assert.deepStrictEqual(db._store["users-test"].u1.testWanyaoguoSettings, { grade: 7 });
    assert.strictEqual(db._store["users-test"].u1.changelogReadSeq, 4);
  });
  await t("目的端含無法辨識方案時匯入/還原中止不遺失", async () => {
    const db = fakeDb({ users: { u1: formalDoc },
      "users-test": { u1: { testSettings: {}, testPresets: [{ id: 1, name: "甲" }, { weird: true }] } } });
    await assert.rejects(di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal", dstEnv: "test",
      choices: {}, now: NOW, deviceId: "d", makeId,
      storage: fakeStorage(false), backupKey: "bk" }),
      (e) => e.code === "dst-lossy-presets");
    assert.strictEqual(db._store["users-test"].u1.testPresets.length, 2);
    const b = goodBackup();
    await assert.rejects(di.executeRestore(db, { user: ADMIN, uid: "u1", env: "test", backup: b,
      now: NOW, deviceId: "d", force: true, deleteField: () => "__DELETE__" }),
      (e) => e.code === "dst-lossy-presets");
    assert.strictEqual(db._store["users-test"].u1.testPresets.length, 2);
  });
  await t("深層損毀拒絕（__proto__/非有限/過深/order 不完整）", () => {
    const b1 = goodBackup();
    b1.data.calcs.shuaguai.settings = JSON.parse('{"__proto__":{"x":1}}');
    b1.beforeFingerprint = di.fingerprint(b1.data); di.setAfterFingerprint(b1, null);
    assert.strictEqual(di.validateBackup(b1, "u1", "test").ok, false);
    const b2 = goodBackup();
    b2.data.calcs.shuaguai.settings = { v: Infinity };
    b2.beforeFingerprint = di.fingerprint(b2.data); di.setAfterFingerprint(b2, null);
    assert.strictEqual(di.validateBackup(b2, "u1", "test").ok, false);
    const b3 = goodBackup();
    b3.data.order = ["shuaguai"];
    b3.beforeFingerprint = di.fingerprint(b3.data); di.setAfterFingerprint(b3, null);
    assert.strictEqual(di.validateBackup(b3, "u1", "test").ok, false);
  });

  /* --- 2026-12-22 P-BUG-004 管理員守衛（執行層、fail closed） --- */
  await t("isAdminUser：管理員 Email 且已驗證才通過", () => {
    assert.strictEqual(di.isAdminUser(ADMIN), true);
    assert.strictEqual(di.isAdminUser({ uid: "u1", email: "player@example.com", emailVerified: true }), false);
    assert.strictEqual(di.isAdminUser({ uid: "u1", email: "jerry10655156@gmail.com", emailVerified: false }), false);
    assert.strictEqual(di.isAdminUser({ uid: "u1", email: "jerry10655156@gmail.com" }), false);
    assert.strictEqual(di.isAdminUser(null), false);
    assert.strictEqual(di.isAdminUser(undefined), false);
  });
  await t("非管理員執行匯入一律拒絕且不寫入（無身分/一般玩家/未驗證/uid 不符）", async () => {
    const badUsers = [undefined, null,
      { uid: "u1", email: "player@example.com", emailVerified: true },
      { uid: "u1", email: "jerry10655156@gmail.com", emailVerified: false },
      { uid: "u2", email: "jerry10655156@gmail.com", emailVerified: true }];
    for (const bad of badUsers) {
      const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
      await assert.rejects(di.executeImport(db, { user: bad, uid: "u1",
        srcEnv: "formal", dstEnv: "test", choices: {}, now: NOW,
        deviceId: "d", makeId, storage: fakeStorage(false), backupKey: "bk" }),
        (e) => e.code === "access-denied");
      assert.deepStrictEqual(db._store["users-test"].u1, testDoc); /* 目的端未動 */
      assert.deepStrictEqual(db._store.users.u1, formalDoc); /* 來源未動 */
    }
  });
  await t("Feature Flag 三態：canUseImport 判斷矩陣（P-BUG-004）", () => {
    const player = { uid: "u9", email: "player@example.com", emailVerified: true };
    const playerUnverified = { uid: "u9", email: "player@example.com", emailVerified: false };
    const listed = { uid: "u8", email: "tester@example.com", emailVerified: true };
    const listedUnverified = { uid: "u8", email: "tester@example.com", emailVerified: false };
    const LIST = ["tester@example.com"];
    assert.strictEqual(di.ACCESS_MODE, "ADMIN_ONLY"); /* 目前預設未開放 */
    /* ADMIN_ONLY（預設）：僅管理員 */
    assert.strictEqual(di.canUseImport(ADMIN), true);
    assert.strictEqual(di.canUseImport(player), false);
    assert.strictEqual(di.canUseImport(null), false);
    /* TEST_USERS：管理員 + 名單內已驗證玩家 */
    assert.strictEqual(di.canUseImport(ADMIN, "TEST_USERS", LIST), true);
    assert.strictEqual(di.canUseImport(listed, "TEST_USERS", LIST), true);
    assert.strictEqual(di.canUseImport(listedUnverified, "TEST_USERS", LIST), false);
    assert.strictEqual(di.canUseImport(player, "TEST_USERS", LIST), false);
    /* ALL_USERS：所有已登入且已驗證玩家；未驗證仍拒絕 */
    assert.strictEqual(di.canUseImport(player, "ALL_USERS"), true);
    assert.strictEqual(di.canUseImport(playerUnverified, "ALL_USERS"), false);
    assert.strictEqual(di.canUseImport(null, "ALL_USERS"), false);
    /* 未知模式 fail closed */
    assert.strictEqual(di.canUseImport(player, "WHATEVER"), false);
  });
  await t("非管理員執行還原一律拒絕且不寫入", async () => {
    const b = goodBackup();
    for (const bad of [undefined,
        { uid: "u1", email: "player@example.com", emailVerified: true },
        { uid: "u1", email: "jerry10655156@gmail.com", emailVerified: false }]) {
      const db = fakeDb({ "users-test": { u1: testDoc } });
      await assert.rejects(di.executeRestore(db, { user: bad, uid: "u1", env: "test",
        backup: b, now: NOW, deviceId: "d", force: true,
        deleteField: () => "__DELETE__" }), (e) => e.code === "access-denied");
      assert.deepStrictEqual(db._store["users-test"].u1, testDoc);
    }
  });

  /* --- 2026-12-22 P-BUG-004 備份槽位定案（Claude 複審）回歸 --- */
  function fakeStorage2(failSet) {
    const m = {};
    return { _m: m,
      getItem: k => (k in m ? m[k] : null),
      setItem: (k, v) => { if (failSet) throw new Error("quota"); m[k] = String(v); },
      removeItem: k => { delete m[k]; } };
  }
  await t("連續匯入5次：原始備份內容不變、滾動保留最近3份、pending 清空", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    const originalData = di.extract(testDoc, "test");
    for (let i = 1; i <= 5; i++) {
      db._store.users.u1 = { ...formalDoc, settings: { level: 100 + i } };
      const r = await di.executeImport(db, { user: ADMIN, uid: "u1",
        srcEnv: "formal", dstEnv: "test",
        choices: { calcs: { shuaguai: { settings: "source", presets: false } },
          order: "keep" },
        now: NOW + i * 1000, deviceId: "d", makeId, storage });
      assert.strictEqual(r.noop, false, "第" + i + "次匯入應有變更");
    }
    const list = di.listBackups(storage, "u1", "test");
    assert.ok(list.original, "原始備份應存在");
    assert.deepStrictEqual(list.original.data, originalData); /* 第一次匯入前狀態 */
    assert.strictEqual(list.original.beforeFingerprint, di.fingerprint(originalData));
    assert.strictEqual(list.rolling.length, di.ROLLING_BACKUP_MAX); /* 上限 3 */
    assert.strictEqual(list.pending, null);
    /* 滾動最新一份 = 第5次匯入前狀態（目的端設定為第4次匯入值） */
    assert.strictEqual(list.rolling[0].data.calcs.shuaguai.settings.level, 104);
  });
  await t("匯入於 transaction 階段失敗：原始與滾動槽皆不變、pending 保留", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    for (let i = 1; i <= 2; i++) {
      db._store.users.u1 = { ...formalDoc, settings: { level: 200 + i } };
      await di.executeImport(db, { user: ADMIN, uid: "u1",
        srcEnv: "formal", dstEnv: "test",
        choices: { calcs: { shuaguai: { settings: "source", presets: false } },
          order: "keep" },
        now: NOW + i * 1000, deviceId: "d", makeId, storage });
    }
    const before = di.listBackups(storage, "u1", "test");
    assert.ok(before.original && before.rolling.length === 1);
    /* 目的端塞入無法辨識方案 → transaction 內 dst-lossy-presets 中止 */
    db._store["users-test"].u1.testPresets = [{ id: 1, name: "甲" }, { weird: true }];
    db._store.users.u1 = { ...formalDoc, settings: { level: 203 } };
    await assert.rejects(di.executeImport(db, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test", choices: {}, now: NOW + 9000,
      deviceId: "d", makeId, storage }), (e) => e.code === "dst-lossy-presets");
    const after = di.listBackups(storage, "u1", "test");
    assert.deepStrictEqual(after.original, before.original);
    assert.deepStrictEqual(after.rolling, before.rolling);
    assert.ok(after.pending, "失敗備份應保留於 pending");
    /* 預期 afterFingerprint 已於 transaction 之前寫入 pending（ack lost 判定用） */
    assert.strictEqual(typeof after.pending.afterFingerprint, "string");
  });
  await t("還原前快照：強制還原後以快照免強制還原回原狀", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    const r = await di.executeImport(db, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test", choices: {}, now: NOW,
      deviceId: "d", makeId, storage });
    db._store["users-test"].u1.testSettings = { level: 123 }; /* 匯入後新修改 */
    await assert.rejects(di.executeRestore(db, { user: ADMIN, uid: "u1",
      env: "test", backup: r.backup, now: NOW + 10, deviceId: "d",
      force: false, storage, deleteField: () => "__DELETE__" }),
      (e) => e.code === "restore-blocked");
    const ok = await di.executeRestore(db, { user: ADMIN, uid: "u1",
      env: "test", backup: r.backup, now: NOW + 10, deviceId: "d",
      force: true, storage, deleteField: () => "__DELETE__" });
    assert.strictEqual(ok.noop, false);
    assert.ok(ok.snapshot, "還原前應已存快照");
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, {});
    /* 快照記錄還原後指紋：以快照還原回去不必強制 */
    const back = await di.executeRestore(db, { user: ADMIN, uid: "u1",
      env: "test", backup: ok.snapshot, now: NOW + 20, deviceId: "d",
      force: false, storage, deleteField: () => "__DELETE__" });
    assert.strictEqual(back.noop, false);
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, { level: 123 });
  });
  await t("還原前快照寫入失敗（配額）：中止且 Firestore 零寫入", async () => {
    const db = fakeDb({ "users-test": { u1: testDoc } });
    const b = di.makeBackup("u1", "test",
      di.extract({ testSettings: { level: 5 } }, "test"), NOW);
    const before = JSON.stringify(db._store);
    await assert.rejects(di.executeRestore(db, { user: ADMIN, uid: "u1",
      env: "test", backup: b, now: NOW, deviceId: "d", force: true,
      storage: fakeStorage2(true), deleteField: () => "__DELETE__" }),
      (e) => e.code === "snapshot-failed");
    assert.strictEqual(JSON.stringify(db._store), before);
  });
  await t("舊單一 key 備份遷移至原始槽：仍可驗證與還原、原 key 清除", async () => {
    const storage = fakeStorage2(false);
    const legacy = di.makeBackup("u1", "test", di.extract(testDoc, "test"), NOW);
    storage.setItem("dataImport.backup:test:u1", JSON.stringify(legacy));
    const list = di.listBackups(storage, "u1", "test");
    assert.ok(list.original);
    assert.strictEqual(list.original.beforeFingerprint, legacy.beforeFingerprint);
    assert.strictEqual(storage.getItem("dataImport.backup:test:u1"), null);
    assert.strictEqual(di.validateBackup(list.original, "u1", "test").ok, true);
    const db = fakeDb({ "users-test": { u1: { ...testDoc, testSettings: { level: 77 } } } });
    const ok = await di.executeRestore(db, { user: ADMIN, uid: "u1",
      env: "test", backup: list.original, now: NOW + 5, deviceId: "d",
      force: true, storage, deleteField: () => "__DELETE__" });
    assert.strictEqual(ok.noop, false);
    assert.deepStrictEqual(db._store["users-test"].u1.testSettings, {});
  });
  await t("備份槽位依帳號隔離：他人看不到、驗證不過", async () => {
    const storage = fakeStorage2(false);
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const mine = di.listBackups(storage, "u1", "test");
    assert.ok(mine.original);
    const other = di.listBackups(storage, "u2", "test");
    assert.strictEqual(other.original, null);
    assert.deepStrictEqual(other.rolling, []);
    assert.strictEqual(other.pending, null);
    assert.strictEqual(di.validateBackup(mine.original, "u2", "test").ok, false);
  });

  await t("匯入 transaction 拒絕（中途斷線）：正式槽不變、pending 保留匯入前備份", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const before = di.listBackups(storage, "u1", "test");
    assert.ok(before.original);
    const preState = di.extract(db._store["users-test"].u1, "test");
    const dbFail = { collection: db.collection,
      runTransaction: () => Promise.reject(
        Object.assign(new Error("network offline"), { code: "unavailable" })) };
    db._store.users.u1 = { ...formalDoc, settings: { level: 404 } };
    await assert.rejects(di.executeImport(dbFail, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now: NOW + 3000, deviceId: "d", makeId, storage }),
      (e) => e.code === "unavailable");
    const after = di.listBackups(storage, "u1", "test");
    assert.deepStrictEqual(after.original, before.original);
    assert.deepStrictEqual(after.rolling, before.rolling);
    assert.ok(after.pending);
    assert.deepStrictEqual(after.pending.data, preState);
    assert.strictEqual(typeof after.pending.afterFingerprint, "string"); /* tx 前預寫 */
  });
  await t("匯入 transaction 結果不明（已寫入卻回報失敗）：不轉入正式槽、pending 保留可還原", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const before = di.listBackups(storage, "u1", "test");
    const preState = di.extract(db._store["users-test"].u1, "test");
    const dbUnknown = { collection: db.collection,
      runTransaction: (fn) => db.runTransaction(fn).then(() => {
        throw Object.assign(new Error("result unknown"), { code: "unknown" });
      }) };
    db._store.users.u1 = { ...formalDoc, settings: { level: 405 } };
    await assert.rejects(di.executeImport(dbUnknown, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now: NOW + 3000, deviceId: "d", makeId, storage }),
      (e) => e.code === "unknown");
    /* 寫入其實已套用（結果不明的本質），但備份未轉入正式槽 */
    assert.strictEqual(db._store["users-test"].u1.testSettings.level, 405);
    const after = di.listBackups(storage, "u1", "test");
    assert.deepStrictEqual(after.original, before.original);
    assert.deepStrictEqual(after.rolling, before.rolling);
    assert.ok(after.pending);
    assert.deepStrictEqual(after.pending.data, preState); /* 仍可據此還原 */
  });
  await t("雙分頁同時匯入：原始備份建立後不改寫、兩份備份皆保留、pending 不互刪", async () => {
    /* 此競態只存在於無 Web Locks 的降級環境（有鎖時兩分頁序列化、
       不會交錯）；本機 Node 24 內建 navigator.locks，故暫時以空
       navigator 模擬降級環境，測後還原。 */
    const navDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });
    try {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    const S0 = di.extract(testDoc, "test");
    let openGate;
    const gate = new Promise((res) => { openGate = res; });
    const dbA = { collection: db.collection,
      runTransaction: (fn) => db.runTransaction(fn).then((r) => gate.then(() => r)) };
    const opts = (lvl, now) => ({ user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now, deviceId: "d", makeId, storage });
    db._store.users.u1 = { ...formalDoc, settings: { level: 301 } };
    const pA = di.executeImport(dbA, opts(301, NOW + 1000)); /* A 先提交、晚轉入 */
    for (let i = 0; i < 100 &&
        di.extract(db._store["users-test"].u1, "test").calcs.shuaguai.settings.level !== 301; i++)
      await new Promise((r) => setTimeout(r, 5));
    assert.strictEqual(
      di.extract(db._store["users-test"].u1, "test").calcs.shuaguai.settings.level, 301);
    db._store.users.u1 = { ...formalDoc, settings: { level: 302 } };
    const rB = await di.executeImport(db, opts(302, NOW + 2000)); /* B 完整跑完 */
    /* B 開始時先結清 A 的 pending：A 已提交（指紋相符 after）→ A 的
       備份先轉入原始槽；B 自身備份隨後入滾動槽 */
    assert.strictEqual(rB.backupStored, "rolling");
    openGate();
    const rA = await pA;
    assert.strictEqual(rA.backupStored, "rolling"); /* 原始已建立，不改寫 */
    const list = di.listBackups(storage, "u1", "test");
    assert.deepStrictEqual(list.original.data, S0); /* 最早備份在原始槽且未被覆蓋 */
    assert.strictEqual(list.rolling.length, 2); /* A、B 兩份備份皆保留 */
    assert.ok(list.rolling.some((b) =>
      b.data.calcs.shuaguai.settings.level === 301)); /* B 的備份（A 匯入後狀態） */
    assert.strictEqual(list.pending, null);
    } finally {
      if (navDesc) Object.defineProperty(globalThis, "navigator", navDesc);
      else { try { delete globalThis.navigator; } catch (e) {} }
    }
  });
  await t("還原 transaction 失敗：錯誤傳出、快照已存滾動槽、資料未變", async () => {
    const db = fakeDb({ "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    const b = di.makeBackup("u1", "test",
      di.extract({ testSettings: { level: 5 } }, "test"), NOW);
    const dbFail = { collection: db.collection,
      runTransaction: () => Promise.reject(new Error("network offline")) };
    await assert.rejects(di.executeRestore(dbFail, { user: ADMIN, uid: "u1",
      env: "test", backup: b, now: NOW, deviceId: "d", force: true,
      storage, deleteField: () => "__DELETE__" }));
    assert.deepStrictEqual(db._store["users-test"].u1, testDoc);
    const list = di.listBackups(storage, "u1", "test");
    assert.strictEqual(list.rolling.length, 1);
    assert.deepStrictEqual(list.rolling[0].data, di.extract(testDoc, "test"));
  });
  await t("遷移寫入失敗：舊單一 key 保留、原始槽不寫入", async () => {
    const m = {};
    const storage = { _m: m,
      getItem: k => (k in m ? m[k] : null),
      setItem: (k, v) => { if (k.endsWith(".original")) throw new Error("quota"); m[k] = String(v); },
      removeItem: k => { delete m[k]; } };
    const legacy = di.makeBackup("u1", "test", di.extract(testDoc, "test"), NOW);
    storage.setItem("dataImport.backup:test:u1", JSON.stringify(legacy));
    const list = di.listBackups(storage, "u1", "test");
    assert.strictEqual(list.original, null);
    assert.ok(storage.getItem("dataImport.backup:test:u1")); /* 舊 key 必須保留 */
  });

  await t("ack lost 重試匯入：原始備份不被覆蓋、pending 結清轉入滾動、重試成功", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    const S0 = di.extract(testDoc, "test");
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const dbUnknown = { collection: db.collection,
      runTransaction: (fn) => db.runTransaction(fn).then(() => {
        throw Object.assign(new Error("ack lost"), { code: "unknown" });
      }) };
    const srcOpts = (lvl, now) => ({ user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now, deviceId: "d", makeId, storage });
    db._store.users.u1 = { ...formalDoc, settings: { level: 501 } };
    await assert.rejects(di.executeImport(dbUnknown, srcOpts(501, NOW + 1000)),
      (e) => e.code === "unknown");
    /* 寫入其實已套用；pending 保留且 afterFingerprint 已於 tx 前預寫 */
    assert.strictEqual(db._store["users-test"].u1.testSettings.level, 501);
    const mid = di.listBackups(storage, "u1", "test");
    assert.ok(mid.pending && typeof mid.pending.afterFingerprint === "string");
    assert.deepStrictEqual(mid.original.data, S0);
    /* 重試：先結清 pending（判定成功→轉入滾動），再完成新匯入 */
    db._store.users.u1 = { ...formalDoc, settings: { level: 502 } };
    const r = await di.executeImport(db, srcOpts(502, NOW + 2000));
    assert.strictEqual(r.noop, false);
    assert.strictEqual(db._store["users-test"].u1.testSettings.level, 502);
    const list = di.listBackups(storage, "u1", "test");
    assert.deepStrictEqual(list.original.data, S0); /* 原始備份未被覆蓋 */
    assert.strictEqual(list.pending, null);
    assert.ok(list.rolling.some((b) =>
      b.data.calcs.shuaguai.settings.level === 10)); /* 結清的 pending（匯入#1 後狀態） */
    assert.ok(list.rolling.some((b) =>
      b.data.calcs.shuaguai.settings.level === 501)); /* 重試匯入自身的備份 */
  });
  await t("pending 指紋皆不符：禁止新匯入、保留 pending、封存後解除封鎖", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const dbUnknown = { collection: db.collection,
      runTransaction: (fn) => db.runTransaction(fn).then(() => {
        throw Object.assign(new Error("ack lost"), { code: "unknown" });
      }) };
    const srcOpts = (lvl, now) => ({ user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now, deviceId: "d", makeId, storage });
    db._store.users.u1 = { ...formalDoc, settings: { level: 601 } };
    await assert.rejects(di.executeImport(dbUnknown, srcOpts(601, NOW + 1000)),
      (e) => e.code === "unknown");
    db._store["users-test"].u1.testSettings = { level: 999 }; /* 第三方改動 */
    db._store.users.u1 = { ...formalDoc, settings: { level: 602 } };
    await assert.rejects(di.executeImport(db, srcOpts(602, NOW + 2000)),
      (e) => e.code === "pending-unresolved");
    const mid = di.listBackups(storage, "u1", "test");
    assert.ok(mid.pending, "未結清 pending 必須保留");
    assert.strictEqual(db._store["users-test"].u1.testSettings.level, 999); /* 匯入未動資料 */
    const archived = di.archivePending(storage, "u1", "test");
    assert.ok(archived);
    assert.strictEqual(di.listBackups(storage, "u1", "test").pending, null);
    const arcList = JSON.parse(storage.getItem("dataImport.backup:test:u1.archive"));
    assert.strictEqual(arcList.length, 1); /* 封存不刪除 */
    const r = await di.executeImport(db, srcOpts(602, NOW + 3000));
    assert.strictEqual(r.noop, false); /* 解除封鎖後可匯入 */
    assert.strictEqual(db._store["users-test"].u1.testSettings.level, 602);
  });
  await t("pending 與匯入前指紋相符（前次未寫入）：安全丟棄並續行匯入", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    const S0 = di.extract(testDoc, "test");
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const dbFail = { collection: db.collection,
      runTransaction: () => Promise.reject(
        Object.assign(new Error("offline"), { code: "unavailable" })) };
    const srcOpts = (now) => ({ user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now, deviceId: "d", makeId, storage });
    db._store.users.u1 = { ...formalDoc, settings: { level: 701 } };
    await assert.rejects(di.executeImport(dbFail, srcOpts(NOW + 1000)),
      (e) => e.code === "unavailable");
    assert.ok(di.listBackups(storage, "u1", "test").pending);
    const r = await di.executeImport(db, srcOpts(NOW + 2000)); /* 重試 */
    assert.strictEqual(r.noop, false);
    assert.strictEqual(db._store["users-test"].u1.testSettings.level, 701);
    const list = di.listBackups(storage, "u1", "test");
    assert.strictEqual(list.pending, null);
    assert.deepStrictEqual(list.original.data, S0);
  });
  await t("Web Locks 存在時匯入與還原共用同一把鎖且序列化", async () => {
    const names = [];
    let active = 0, maxActive = 0, tail = Promise.resolve(), installed = false;
    const fakeLocks = { request: (name, cb) => {
      names.push(name);
      const run = tail.then(async () => {
        active++; maxActive = Math.max(maxActive, active);
        try { return await cb(); } finally { active--; }
      });
      tail = run.catch(() => {});
      return run;
    } };
    try {
      Object.defineProperty(globalThis, "navigator",
        { value: { locks: fakeLocks }, configurable: true });
      installed = true;
    } catch (e) {}
    try {
      const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
      const storage = fakeStorage2(false);
      const b = di.makeBackup("u1", "test",
        di.extract({ testSettings: { level: 5 } }, "test"), NOW);
      const results = await Promise.all([
        di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
          dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage }),
        di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
          dstEnv: "test", choices: {}, now: NOW + 1, deviceId: "d", makeId, storage }),
        di.executeRestore(db, { user: ADMIN, uid: "u1", env: "test", backup: b,
          now: NOW + 2, deviceId: "d", force: true, storage,
          deleteField: () => "__DELETE__" })
      ]);
      assert.strictEqual(results.length, 3); /* 三者皆完成 */
      if (installed) {
        assert.strictEqual(maxActive, 1); /* 臨界區序列化 */
        assert.strictEqual(names.length, 3);
        assert.ok(names.every((n) => n === di.importLockName("test", "u1")));
      }
    } finally {
      if (installed) { try { delete globalThis.navigator; } catch (e) {} }
    }
  });

  await t("真實交錯時序：第一筆匯入途中第二分頁進來（共用鎖＋延遲 DB）", async () => {
    /* 不用人工閘門序列化：fake DB 每步加固定延遲、兩分頁同時啟動，
       交錯由事件迴圈自然產生；分頁 A 進行中途來源被改（模擬使用者
       在另一分頁改了正式版資料）。共用同一把 Web Locks 假鎖時，
       B 必須等 A 完整結束才開始，槽位結果完全確定。 */
    const navDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    let tail = Promise.resolve();
    const fakeLocks = { request: (name, cb) => {
      const run = tail.then(() => cb());
      tail = run.catch(() => {});
      return run;
    } };
    const latencyDb = (db, ms) => {
      const delay = () => new Promise((r) => setTimeout(r, ms));
      return { _store: db._store,
        collection: (col) => ({ doc: (id) => {
          const ref = db.collection(col).doc(id);
          return { ...ref, get: async () => { await delay(); return ref.get(); } };
        } }),
        runTransaction: async (fn) => { await delay(); return db.runTransaction(fn); } };
    };
    try {
      Object.defineProperty(globalThis, "navigator",
        { value: { locks: fakeLocks }, configurable: true });
      const db0 = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
      const db = latencyDb(db0, 40);
      const storage = fakeStorage2(false);
      const S0 = di.extract(testDoc, "test");
      const srcOpts = (now) => ({ user: ADMIN, uid: "u1", srcEnv: "formal",
        dstEnv: "test",
        choices: { calcs: { shuaguai: { settings: "source", presets: false } },
          order: "keep" },
        now, deviceId: "d", makeId, storage });
      db0._store.users.u1 = { ...formalDoc, settings: { level: 801 } };
      const pA = di.executeImport(db, srcOpts(NOW + 1000)); /* 分頁 A 先進來 */
      const pB = di.executeImport(db, srcOpts(NOW + 2000)); /* B 立刻跟著進來 */
      /* A 完整結束（已提交）後、B 的讀取實際執行前，來源被改：
         B 的每步讀取有 40ms 延遲，A 完成後 10ms 變更必早於 B 讀到 */
      pA.then(() => setTimeout(() => {
        db0._store.users.u1 = { ...formalDoc, settings: { level: 802 } };
      }, 10));
      const [rA, rB] = await Promise.all([pA, pB]);
      assert.strictEqual(rA.noop, false);
      assert.strictEqual(rB.noop, false); /* B 在 A 之後讀到新來源，完成第二次匯入 */
      assert.strictEqual(db0._store["users-test"].u1.testSettings.level, 802);
      const list = di.listBackups(storage, "u1", "test");
      assert.deepStrictEqual(list.original.data, S0); /* 原始備份 = 最早狀態 */
      assert.strictEqual(list.rolling.length, 1);
      assert.strictEqual(list.rolling[0].data.calcs.shuaguai.settings.level, 801); /* B 的備份 = A 匯入後狀態 */
      assert.strictEqual(list.pending, null);
    } finally {
      if (navDesc) Object.defineProperty(globalThis, "navigator", navDesc);
      else { try { delete globalThis.navigator; } catch (e) {} }
    }
  });
  await t("真實交錯時序（降級無鎖）：指紋守衛攔截競態、原始備份不毀、槽位皆合法", async () => {
    const navDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });
    const latencyDb = (db, ms) => {
      const delay = () => new Promise((r) => setTimeout(r, ms));
      return { _store: db._store,
        collection: (col) => ({ doc: (id) => {
          const ref = db.collection(col).doc(id);
          return { ...ref, get: async () => { await delay(); return ref.get(); } };
        } }),
        runTransaction: async (fn) => { await delay(); return db.runTransaction(fn); } };
    };
    try {
      const db0 = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
      const db = latencyDb(db0, 40);
      const storage = fakeStorage2(false);
      const S0 = di.extract(testDoc, "test");
      const srcOpts = (now) => ({ user: ADMIN, uid: "u1", srcEnv: "formal",
        dstEnv: "test",
        choices: { calcs: { shuaguai: { settings: "source", presets: false } },
          order: "keep" },
        now, deviceId: "d", makeId, storage });
      db0._store.users.u1 = { ...formalDoc, settings: { level: 901 } };
      const settle = (p) => p.then((r) => ({ ok: true, r }),
        (e) => ({ ok: false, code: e && e.code }));
      const [sA, sB] = await Promise.all([
        settle(di.executeImport(db, srcOpts(NOW + 1000))),
        settle(di.executeImport(db, srcOpts(NOW + 2000)))]);
      /* 無鎖交錯下，後提交者的 transaction 指紋核對會攔截其中一筆
         （changed-during-import），或兩筆先後完成；不允許的是資料毀損 */
      assert.ok(sA.ok || sB.ok, "至少一筆匯入應完成");
      for (const s of [sA, sB])
        if (!s.ok) assert.strictEqual(s.code, "changed-during-import");
      assert.strictEqual(db0._store["users-test"].u1.testSettings.level, 901);
      const list = di.listBackups(storage, "u1", "test");
      assert.ok(list.original, "原始備份應存在");
      assert.deepStrictEqual(list.original.data, S0); /* 原始備份未被覆蓋 */
      for (const b of list.rolling)
        assert.strictEqual(di.validateBackup(b, "u1", "test").ok, true);
      if (list.pending)
        assert.strictEqual(di.validateBackup(list.pending, "u1", "test").ok, true);
    } finally {
      if (navDesc) Object.defineProperty(globalThis, "navigator", navDesc);
      else { try { delete globalThis.navigator; } catch (e) {} }
    }
  });

  /* --- 2026-12-22 Claude 複審第二輪（backup-probe.js 三情境入庫） --- */
  await t("ack lost 後儲存已滿：結清轉入失敗中止匯入、pending 保留、解除後結清成功", async () => {
    const db = fakeDb({ users: { u1: { settings: { a: 1 }, presets: [] } },
      "users-test": { u1: { testSettings: { a: 100 }, testPresets: [] } } });
    const m = {}; let full = false;
    const storage = { _m: m,
      getItem: k => (k in m ? m[k] : null),
      /* full：只能覆寫既有 key，新增 key 丟配額例外（模擬空間已滿） */
      setItem: (k, v) => { if (full && !(k in m)) throw new Error("QuotaExceededError"); m[k] = String(v); },
      removeItem: k => { delete m[k]; } };
    const dbUnknown = { collection: db.collection,
      runTransaction: (fn) => db.runTransaction(fn).then(() => {
        throw Object.assign(new Error("ack lost"), { code: "unknown" });
      }) };
    const srcOpts = (now) => ({ user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: true } },
        order: "keep" },
      now, deviceId: "d", makeId, storage });
    await assert.rejects(di.executeImport(dbUnknown, srcOpts(NOW)),
      (e) => e.code === "unknown");
    assert.strictEqual(db._store["users-test"].u1.testSettings.a, 1); /* 其實已寫入 */
    full = true; /* 儲存已滿：原始槽是新 key，轉入必然失敗 */
    db._store.users.u1 = { settings: { a: 2 }, presets: [] };
    await assert.rejects(di.executeImport(db, srcOpts(NOW + 1000)),
      (e) => e.code === "backup-failed");
    assert.strictEqual(db._store["users-test"].u1.testSettings.a, 1); /* 中止＝零寫入 */
    const mid = di.listBackups(storage, "u1", "test");
    assert.strictEqual(mid.original, null); /* 未假裝已轉入 */
    assert.ok(mid.pending, "pending 必須保留");
    assert.strictEqual(mid.pending.data.calcs.shuaguai.settings.a, 100); /* 唯一原始備份還在 */
    full = false; /* 解除已滿後重試：先結清轉入原始槽，再完成匯入 */
    const r = await di.executeImport(db, srcOpts(NOW + 2000));
    assert.strictEqual(r.noop, false);
    assert.strictEqual(db._store["users-test"].u1.testSettings.a, 2);
    const list = di.listBackups(storage, "u1", "test");
    assert.strictEqual(list.original.data.calcs.shuaguai.settings.a, 100);
    assert.strictEqual(list.pending, null);
  });
  await t("備份超過 900KB：匯入中止、Firestore 零寫入、不寫 pending", async () => {
    const db = fakeDb({ users: { u1: { settings: { a: 2 }, presets: [] } },
      "users-test": { u1: { testSettings: { a: 100, pad: "x".repeat(950 * 1024) },
        testPresets: [] } } });
    const storage = fakeStorage2(false);
    const before = JSON.stringify(db._store);
    await assert.rejects(di.executeImport(db, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: true } },
        order: "keep" },
      now: NOW, deviceId: "d", makeId, storage }),
      (e) => e.code === "backup-failed");
    assert.strictEqual(JSON.stringify(db._store), before); /* 零寫入 */
    assert.deepStrictEqual(Object.keys(storage._m), []); /* pending 也未寫 */
  });
  await t("原始槽內容損毀：匯入中止、不覆蓋、原字串保留", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    storage.setItem("bk.original", "{broken");
    const before = JSON.stringify(db._store);
    await assert.rejects(di.executeImport(db, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test", choices: {}, now: NOW,
      deviceId: "d", makeId, storage, backupKey: "bk" }),
      (e) => e.code === "slot-unreadable");
    assert.strictEqual(storage.getItem("bk.original"), "{broken");
    assert.strictEqual(JSON.stringify(db._store), before);
  });
  await t("pending 槽內容損毀：匯入中止、不覆蓋、原字串保留", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    storage.setItem("bk.pending", "{broken-pending");
    const before = JSON.stringify(db._store);
    await assert.rejects(di.executeImport(db, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test", choices: {}, now: NOW,
      deviceId: "d", makeId, storage, backupKey: "bk" }),
      (e) => e.code === "slot-unreadable");
    assert.strictEqual(storage.getItem("bk.pending"), "{broken-pending");
    assert.strictEqual(JSON.stringify(db._store), before);
  });
  await t("封存備份列入 listBackups 清單、內容不變且驗證通過", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const dbUnknown = { collection: db.collection,
      runTransaction: (fn) => db.runTransaction(fn).then(() => {
        throw Object.assign(new Error("ack lost"), { code: "unknown" });
      }) };
    db._store.users.u1 = { ...formalDoc, settings: { level: 111 } };
    await assert.rejects(di.executeImport(dbUnknown, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now: NOW + 1000, deviceId: "d", makeId, storage }),
      (e) => e.code === "unknown");
    const archived = di.archivePending(storage, "u1", "test");
    assert.ok(archived);
    const list = di.listBackups(storage, "u1", "test");
    assert.strictEqual(list.pending, null);
    assert.strictEqual(list.archive.length, 1); /* 封存列入清單（UI 可見可匯出） */
    assert.deepStrictEqual(list.archive[0], archived);
    assert.strictEqual(di.validateBackup(list.archive[0], "u1", "test").ok, true);
  });

  /* --- 2026-12-22 Claude 複審第三輪（review-71127ab） --- */
  await t("滾動槽損毀：清單仍列原始備份、匯入零寫入中止", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    const K = di.defaultBackupBase("u1", "test");
    storage.setItem(K + ".rolling", "{broken-rolling");
    const list = di.listBackups(storage, "u1", "test"); /* 逐槽讀取，不丟出 */
    assert.ok(list.original, "原始備份完好，仍須列出");
    assert.strictEqual(di.validateBackup(list.original, "u1", "test").ok, true);
    assert.deepStrictEqual(list.rolling, []);
    assert.ok(list.errors && list.errors.rolling, "滾動槽錯誤須記錄供 UI 顯示");
    assert.strictEqual(list.errors.original, null);
    db._store.users.u1 = { ...formalDoc, settings: { level: 55 } };
    const dstBefore = JSON.stringify(db._store["users-test"]);
    await assert.rejects(di.executeImport(db, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now: NOW + 1000, deviceId: "d", makeId, storage }),
      (e) => e.code === "slot-unreadable");
    assert.strictEqual(JSON.stringify(db._store["users-test"]), dstBefore); /* 零寫入 */
    assert.strictEqual(storage.getItem(K + ".pending"), null); /* pending 也未寫 */
    assert.strictEqual(storage.getItem(K + ".rolling"), "{broken-rolling"); /* 原字串保留 */
  });
  await t("封存槽損毀：清單仍列原始備份、匯入照常完成", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    const K = di.defaultBackupBase("u1", "test");
    storage.setItem(K + ".archive", "{broken-archive");
    const r = await di.executeImport(db, { user: ADMIN, uid: "u1",
      srcEnv: "formal", dstEnv: "test", choices: {}, now: NOW,
      deviceId: "d", makeId, storage });
    assert.strictEqual(r.noop, false);
    assert.strictEqual(r.backupStored, "original");
    const list = di.listBackups(storage, "u1", "test");
    assert.ok(list.original, "原始備份仍列出");
    assert.deepStrictEqual(list.archive, []);
    assert.ok(list.errors && list.errors.archive, "封存槽錯誤須記錄供 UI 顯示");
    assert.strictEqual(storage.getItem(K + ".archive"), "{broken-archive"); /* 不覆蓋 */
  });
  await t("原始槽損毀：清單逐槽顯示錯誤、其他槽照常列出", async () => {
    const db = fakeDb({ users: { u1: formalDoc }, "users-test": { u1: testDoc } });
    const storage = fakeStorage2(false);
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test", choices: {}, now: NOW, deviceId: "d", makeId, storage });
    db._store.users.u1 = { ...formalDoc, settings: { level: 77 } };
    await di.executeImport(db, { user: ADMIN, uid: "u1", srcEnv: "formal",
      dstEnv: "test",
      choices: { calcs: { shuaguai: { settings: "source", presets: false } },
        order: "keep" },
      now: NOW + 1000, deviceId: "d", makeId, storage });
    const K = di.defaultBackupBase("u1", "test");
    storage.setItem(K + ".original", "{broken-original");
    const list = di.listBackups(storage, "u1", "test"); /* 不丟出 */
    assert.strictEqual(list.original, null);
    assert.ok(list.errors && list.errors.original, "原始槽錯誤須記錄");
    assert.strictEqual(list.rolling.length, 1, "滾動備份照常列出");
    assert.strictEqual(storage.getItem(K + ".original"), "{broken-original");
  });

  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail }));
  if (fail) process.exit(1);
}
main();

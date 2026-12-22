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
    assert.ok(storage._m.bk); /* 備份已存 */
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

  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail }));
  if (fail) process.exit(1);
}
main();

/* 方案匯入 Emulator 驗證（不改 Rules；宇澤 2026-12-23 定案）：
   以 shared/data-import.js 的交易流程經 modular SDK 轉接器實跑：同帳號 users<->users-test
   匯入與還原、其他欄位不動、跨帳號與訪客被拒、一般玩家只能匯入自己的方案。
   管理員身分為 Emulator 合成帳號，非真實憑證。由 emulator/run.sh 執行。 */
"use strict";
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertFails } =
  require("@firebase/rules-unit-testing");
const { doc, setDoc, getDoc, runTransaction } =
  require("firebase/firestore");
const di = require(process.env.SITE_ROOT
  ? path.join(process.env.SITE_ROOT, "shared/data-import.js")
  : "../../shared/data-import.js");
/* P-BUG-004 管理員測試身分（Emulator 合成 claims，非真實帳號憑證） */
const ADMIN_JS = { uid: "admin-uid",
  email: "jerry10655156@gmail.com", emailVerified: true };

let pass = 0, fail = 0;
const EXPECTED_TOTAL = 21; // 逐項清點：匯入6+反向4+禮包2+跨帳號訪客3+還原4+玩家2
function t(name, cond) {
  if (cond) { pass++; console.log("ok -", name); }
  else { fail++; console.log("FAIL -", name); }
}
const watchdog = setTimeout(() => {
  console.error("FAIL - 測試逾時守衛觸發（120s）");
  process.exit(1);
}, 120000);

/* compat 介面轉接：模組 executeImport/executeRestore 直接跑在 Emulator 上 */
function compatDb(db) {
  function ref(col, id) {
    const r = doc(db, col + "/" + id);
    return { _r: r,
      get: () => getDoc(r).then(s => ({
        exists: s.exists(), data: () => s.data() || {} })),
      set: (v, o) => setDoc(r, v, o) };
  }
  return {
    collection: (col) => ({ doc: (id) => ref(col, id) }),
    runTransaction: (fn) => runTransaction(db, async (tx) => {
      const ctx = {
        get: (r) => tx.get(r._r).then(s => ({
          exists: s.exists(), data: () => s.data() || {} })),
        set: (r, v, o) => tx.set(r._r, v, o),
        update: (r, v) => tx.update(r._r, v)
      };
      return fn(ctx);
    })
  };
}

(async () => {
  const rules = fs.readFileSync(
    path.join(__dirname, "firestore.rules.v39-test-only"), "utf8");
  const env = await initializeTestEnvironment({
    projectId: process.env.EMU_PROJECT || "demo-yinian-changelog",
    firestore: { rules, host: "127.0.0.1",
      port: Number(process.env.EMU_FS_PORT || 18380) }
  });
  await env.clearFirestore();
  const admin = env.authenticatedContext("admin-uid",
    { email: "jerry10655156@gmail.com", email_verified: true }).firestore();
  const alice = env.authenticatedContext("alice-uid",
    { email: "alice@example.test", email_verified: true }).firestore();
  const bob = env.authenticatedContext("bob-uid",
    { email: "bob@example.test", email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const NOW = Date.now();
  const P = (id, name, lv, at) => ({ id, name, state: { "cur-lv": String(lv) }, updated_at: at });
  await setDoc(doc(admin, "users-test/admin-uid"), { changelogReadSeq: 5, testZhuangbeiSettings: { "cur-lv": "7" },
    testZhuangbeiPresets: [P(1, "主力", 90, 10), P(2, "備用", 50, 10)] });
  await setDoc(doc(admin, "users/admin-uid"), { changelogReadSeq: 8, zhuangbeiSettings: { "cur-lv": "33" },
    zhuangbeiUpdatedAt: 500, zhuangbeiPresets: [P(11, "主力", 10, 10)] });
  const read = async (path) => (await getDoc(doc(admin, path))).data();
  const storage = { _m: {},
    getItem(k) { return this._m[k] || null; },
    setItem(k, v) { this._m[k] = v; } };
  async function opts(srcEnv, dstEnv, now, calcs = ["zhuangbei"]) {
    const col = { formal: "users/admin-uid", test: "users-test/admin-uid" };
    const plan = di.buildPlan(await read(col[srcEnv]), await read(col[dstEnv]), srcEnv, dstEnv, calcs, now);
    return { uid: "admin-uid", user: ADMIN_JS, srcEnv, dstEnv, calcs, storage, now, signature: di.signature(plan) };
  }

  const r = await di.executeImport(compatDb(admin), await opts("test", "formal", NOW));
  let formal = await read("users/admin-uid");
  t("測試->正式交易匯入成功", r.noop === false);
  t("同名覆蓋沿用原編號", formal.zhuangbeiPresets[0].id === 11 && formal.zhuangbeiPresets[0].state["cur-lv"] === "90");
  t("沒同名的新增", formal.zhuangbeiPresets.length === 2 && formal.zhuangbeiPresets[1].id === 2);
  t("設定、時間、已讀不動", formal.zhuangbeiSettings["cur-lv"] === "33" && formal.zhuangbeiUpdatedAt === 500 && formal.changelogReadSeq === 8);
  t("匯入紀錄寫得進去，內容和方案對得上", formal.importLog.length === 1 && formal.importLog[0].id === r.backupId && formal.zhuangbeiPresets.every((p) => di.importedFrom(formal.importLog, p) === "test"));
  t("相同內容再匯入不寫入", (await di.executeImport(compatDb(admin), await opts("test", "formal", NOW + 1))).noop === true);

  const rr = await di.executeRestore(compatDb(admin), { uid: "admin-uid", user: ADMIN_JS, backupId: r.backupId, storage, now: NOW + 2 });
  formal = await read("users/admin-uid");
  t("還原成功", rr.restored.length === 2 && rr.skipped.length === 0);
  t("還原後內容回到匯入前", formal.zhuangbeiPresets.length === 1 && formal.zhuangbeiPresets[0].state["cur-lv"] === "10");
  t("還原後匯入紀錄一起拿掉", formal.importLog.length === 0);
  t("新增的方案留下刪除紀錄", formal.zhuangbeiDeletedPresets.length === 1 && formal.zhuangbeiDeletedPresets[0].id === 2);

  const back = await di.executeImport(compatDb(admin), await opts("formal", "test", NOW + 3));
  const testDoc = await read("users-test/admin-uid");
  t("正式->測試反向匯入成功", back.noop === false && testDoc.testZhuangbeiPresets[0].state["cur-lv"] === "10");
  t("反向匯入記在測試版的欄位", testDoc.testImportLog.length === 1 && testDoc.testImportLog[0].from === "formal" && testDoc.importLog === undefined);
  t("反向匯入保留目的端其他方案", testDoc.testZhuangbeiPresets.length === 2);
  t("反向匯入不倒退已讀、不動設定", testDoc.changelogReadSeq === 5 && testDoc.testZhuangbeiSettings["cur-lv"] === "7");

  /* 禮包計算機（宇澤 2026-12-28 加入）：兩個方向都寫得進去，設定不動 */
  const G = (id, name, coin, at) => ({ id, name, state: { "in-coin": String(coin) }, updated_at: at });
  await setDoc(doc(admin, "users-test/admin-uid"), { testLibaoSettings: { "in-coin": "1" }, testLibaoPresets: [G(1, "月卡", 70000, 10)] }, { merge: true });
  await setDoc(doc(admin, "users/admin-uid"), { libaoSettings: { "in-coin": "2" }, libaoPresets: [G(5, "大包", 66000, 10)] }, { merge: true });
  await di.executeImport(compatDb(admin), await opts("test", "formal", NOW + 4, ["libao"])); formal = await read("users/admin-uid");
  t("禮包計算機 測試->正式", formal.libaoPresets.map((p) => p.name + p.state["in-coin"]).join() === "大包66000,月卡70000" && formal.libaoSettings["in-coin"] === "2" && formal.zhuangbeiPresets.length === 1);
  await di.executeImport(compatDb(admin), await opts("formal", "test", NOW + 5, ["libao"])); const giftDoc = await read("users-test/admin-uid");
  t("禮包計算機 正式->測試", giftDoc.testLibaoPresets.map((p) => p.name + p.state["in-coin"]).join() === "月卡70000,大包66000" && giftDoc.testLibaoSettings["in-coin"] === "1" && giftDoc.testZhuangbeiPresets.length === 2);

  await assertFails(getDoc(doc(bob, "users/admin-uid")));
  t("跨帳號讀正式文件被拒", true);
  await assertFails(setDoc(doc(bob, "users-test/admin-uid"), { testZhuangbeiPresets: [] }, { merge: true }));
  t("跨帳號寫測試文件被拒", true);
  await assertFails(getDoc(doc(anon, "users-test/admin-uid")));
  t("訪客讀被拒", true);

  /* 開放給所有已登入玩家：一般玩家在現行 Rules 下可匯入自己的方案；未驗證信箱與冒用他人帳號被拒 */
  await setDoc(doc(alice, "users-test/alice-uid"), { testZhuangbeiPresets: [P(1, "主力", 90, 10)] });
  const aliceUser = { uid: "alice-uid", email: "alice@example.test", emailVerified: true };
  const code = async (fn) => { try { await fn(); return "ok"; } catch (e) { return e.code; } };
  const aliceTest = (await getDoc(doc(alice, "users-test/alice-uid"))).data();
  const aliceOpts = { uid: "alice-uid", user: aliceUser, srcEnv: "test", dstEnv: "formal", calcs: ["zhuangbei"], storage, now: NOW,
    signature: di.signature(di.buildPlan(aliceTest, {}, "test", "formal", ["zhuangbei"], NOW)) };
  const unverified = await code(() => di.executeImport(compatDb(alice), Object.assign({}, aliceOpts,
    { user: Object.assign({}, aliceUser, { emailVerified: false }) })));
  const stolen = await code(() => di.executeImport(compatDb(alice), Object.assign({}, aliceOpts, { uid: "admin-uid" })));
  t("未驗證信箱與冒用他人帳號匯入被拒且未寫入", unverified === "access-denied" && stolen === "access-denied" &&
    !(await getDoc(doc(alice, "users/alice-uid"))).exists());
  const own = await code(() => di.executeImport(compatDb(alice), aliceOpts));
  t("一般玩家可匯入自己的方案", own === "ok" &&
    (await getDoc(doc(alice, "users/alice-uid"))).data().zhuangbeiPresets[0].state["cur-lv"] === "90");

  await env.cleanup();
  clearTimeout(watchdog);
  console.log(JSON.stringify({ total: pass + fail, passed: pass,
    failed: fail, expectedTotal: EXPECTED_TOTAL }));
  if (fail || pass + fail !== EXPECTED_TOTAL) process.exit(1);
})().catch((e) => { console.error("FAIL -", e && e.message); process.exit(1); });

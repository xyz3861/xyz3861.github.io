/* v39.1 B-036 雙向匯入 Emulator 驗證（僅測試版 Rules 變體，不改 Rules）：
   2026-12-22 P-BUG-004：匯入改限管理員，正向流程改用專用管理員測試身分
   （Emulator 合成帳號，非真實憑證），另加一般玩家呼叫模組被守衛拒絕 2 項。
   以 shared/data-import.js 交易流程經 modular SDK 轉接器實跑：
   同帳號 users<->users-test 匯入、merge 不帶 changelogReadSeq 通過已讀防倒退、
   跨帳號不可讀寫、訪客全拒、還原。獨立執行：
   EMU_FS_PORT=18380 EMU_PROJECT=demo-yinian-changelog node emulator/data-import-rules.test.js
   （須先以 firebase-changelog.json 啟動 Emulator；本機 http2 500 環境問題待 CI。） */
"use strict";
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertFails } =
  require("@firebase/rules-unit-testing");
const { doc, setDoc, getDoc, runTransaction, deleteField, updateDoc } =
  require("firebase/firestore");
const di = require(process.env.SITE_ROOT
  ? path.join(process.env.SITE_ROOT, "shared/data-import.js")
  : "../../shared/data-import.js");
/* P-BUG-004 管理員測試身分（Emulator 合成 claims，非真實帳號憑證） */
const ADMIN_JS = { uid: "admin-uid",
  email: "jerry10655156@gmail.com", emailVerified: true };

let pass = 0, fail = 0;
const EXPECTED_TOTAL = 16; // 逐項清點：種子1+正式匯入4+反向2+跨帳號訪客3+還原1+巢狀/已讀/竄改3+玩家守衛拒絕2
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
  await setDoc(doc(admin, "users/admin-uid"), {
    settings: { level: 10 }, presets: [{ id: 1, name: "甲", data: {} }],
    updatedAt: NOW - 1000,
    menuOrder: ["chongwu", "shuaguai", "wanyaoguo", "xinghen"] });
  await setDoc(doc(admin, "users-test/admin-uid"), {
    testSettings: {}, testPresets: [], changelogReadSeq: 5 });
  t("種子寫入 users/users-test", true);

  const storage = { _m: {},
    getItem(k) { return this._m[k] || null; },
    setItem(k, v) { this._m[k] = v; } };
  const r = await di.executeImport(compatDb(admin), {
    user: ADMIN_JS, uid: "admin-uid", srcEnv: "formal", dstEnv: "test", choices: {},
    now: NOW, deviceId: "emu", storage, backupKey: "bk" });
  t("正式->測試交易匯入成功", r.noop === false);
  const dst = (await getDoc(doc(admin, "users-test/admin-uid"))).data();
  t("目的端設定已匯入", dst.testSettings.level === 10);
  t("merge 不帶已讀欄位、已讀不倒退", dst.changelogReadSeq === 5);
  t("方案已合併", dst.testPresets.length === 1);

  /* 第一次正式->測試已使兩端排序相同；反向前明確建立不同排序，
     分別驗證不同排序實際寫入與相同排序 noop。 */
  await updateDoc(doc(admin, "users-test/admin-uid"), {
    testMenuOrder: ["shuaguai", "wanyaoguo", "xinghen", "chongwu"] });
  const backChoices = { calcs: { shuaguai: { settings: "keep", presets: true } },
    order: "source" };
  const back = await di.executeImport(compatDb(admin), {
    user: ADMIN_JS, uid: "admin-uid", srcEnv: "test", dstEnv: "formal",
    choices: backChoices,
    now: NOW + 1000, deviceId: "emu", storage, backupKey: "bk2" });
  const backAgain = await di.executeImport(compatDb(admin), {
    user: ADMIN_JS, uid: "admin-uid", srcEnv: "test", dstEnv: "formal",
    choices: backChoices,
    now: NOW + 1500, deviceId: "emu", storage, backupKey: "bk3" });
  t("測試->正式反向匯入不同排序寫入、相同排序noop",
    back.noop === false && backAgain.noop === true);
  const formal = (await getDoc(doc(admin, "users/admin-uid"))).data();
  t("正式排序已更新且設定保留",
    formal.menuOrder[0] === "shuaguai" && formal.settings.level === 10);

  await assertFails(getDoc(doc(bob, "users/admin-uid")));
  t("跨帳號讀正式文件被拒", true);
  await assertFails(setDoc(doc(bob, "users-test/admin-uid"),
    { testSettings: { level: 0 } }, { merge: true }));
  t("跨帳號寫測試文件被拒", true);
  await assertFails(getDoc(doc(anon, "users-test/admin-uid")));
  t("訪客讀被拒", true);

  const restored = await di.executeRestore(compatDb(admin), {
    user: ADMIN_JS, uid: "admin-uid", env: "test", backup: r.backup,
    now: NOW + 2000, deviceId: "emu", force: true,
    deleteField: () => deleteField() });
  t("還原匯入前備份成功", restored.noop === false);

  /* 巢狀殘留：set merge:true 遞迴合併會殘留，模組改 update 整體取代 */
  await setDoc(doc(admin, "users-test/admin-uid"),
    { testSettings: { level: 1, nested: { a: 1 } } }, { merge: true });
  const nestedBackup = di.makeBackup("admin-uid", "test",
    di.extract((await getDoc(doc(admin, "users-test/admin-uid"))).data(), "test"),
    Date.now());
  await updateDoc(doc(admin, "users-test/admin-uid"),
    { testSettings: { level: 2, nested: { a: 9, extra: 1 }, stale: true } });
  await di.executeRestore(compatDb(admin), {
    user: ADMIN_JS, uid: "admin-uid", env: "test", backup: nestedBackup,
    now: Date.now(), deviceId: "emu", force: true,
    deleteField: () => deleteField() });
  const nestedAfter = (await getDoc(doc(admin, "users-test/admin-uid"))).data();
  t("巢狀 settings 還原無殘留欄位",
    nestedAfter.testSettings.level === 1 &&
    nestedAfter.testSettings.nested.a === 1 &&
    !("extra" in nestedAfter.testSettings.nested) &&
    !("stale" in nestedAfter.testSettings));
  t("還原不影響已讀欄位", nestedAfter.changelogReadSeq === 5);
  const tampered = JSON.parse(JSON.stringify(nestedBackup));
  tampered.data.calcs.shuaguai.settings = null;
  let tamperRejected = false;
  try {
    await di.executeRestore(compatDb(admin), {
      user: ADMIN_JS, uid: "admin-uid", env: "test", backup: tampered,
      now: Date.now(), deviceId: "emu", force: true,
      deleteField: () => deleteField() });
  } catch (e) { tamperRejected = e.code === "backup-invalid"; }
  t("竄改備份 force 還原被完整性拒絕", tamperRejected);

  /* P-BUG-004：一般玩家呼叫模組執行函式被守衛拒絕（Rules 本允許玩家
     寫自己的文件，攔截點在模組管理員守衛）；目的端不變。 */
  await setDoc(doc(alice, "users/alice-uid"), {
    settings: { level: 3 }, presets: [], updatedAt: NOW });
  await setDoc(doc(alice, "users-test/alice-uid"), {
    testSettings: {}, testPresets: [] });
  const aliceUser = { uid: "alice-uid",
    email: "alice@example.test", emailVerified: true };
  let importRejected = false;
  try {
    await di.executeImport(compatDb(alice), {
      user: aliceUser, uid: "alice-uid", srcEnv: "formal", dstEnv: "test",
      choices: {}, now: NOW + 3000, deviceId: "emu", storage, backupKey: "bkA" });
  } catch (e) { importRejected = e.code === "access-denied"; }
  const aliceDst = (await getDoc(doc(alice, "users-test/alice-uid"))).data();
  t("一般玩家呼叫匯入被模組守衛拒絕且未寫入",
    importRejected && aliceDst.testSettings &&
    Object.keys(aliceDst.testSettings).length === 0);
  const aliceBackup = di.makeBackup("alice-uid", "test",
    di.extract(aliceDst, "test"), NOW + 3000);
  let restoreRejected = false;
  try {
    await di.executeRestore(compatDb(alice), {
      user: aliceUser, uid: "alice-uid", env: "test", backup: aliceBackup,
      now: NOW + 3000, deviceId: "emu", force: true,
      deleteField: () => deleteField() });
  } catch (e) { restoreRejected = e.code === "access-denied"; }
  t("一般玩家呼叫還原被模組守衛拒絕", restoreRejected);

  await env.cleanup();
  clearTimeout(watchdog);
  console.log(JSON.stringify({ total: pass + fail, passed: pass,
    failed: fail, expectedTotal: EXPECTED_TOTAL }));
  if (fail || pass + fail !== EXPECTED_TOTAL) process.exit(1);
})().catch((e) => { console.error("FAIL -", e && e.message); process.exit(1); });

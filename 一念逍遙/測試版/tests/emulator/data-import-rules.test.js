/* v39.1 B-036 雙向匯入 Emulator 驗證（僅測試版 Rules 變體，不改 Rules）：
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

let pass = 0, fail = 0;
const EXPECTED_TOTAL = 14; // 逐項清點：種子1+正式匯入4+反向2+跨帳號訪客3+還原1+巢狀/已讀/竄改3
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
  const alice = env.authenticatedContext("alice-uid",
    { email: "alice@example.test", email_verified: true }).firestore();
  const bob = env.authenticatedContext("bob-uid",
    { email: "bob@example.test", email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const NOW = Date.now();
  await setDoc(doc(alice, "users/alice-uid"), {
    settings: { level: 10 }, presets: [{ id: 1, name: "甲", data: {} }],
    updatedAt: NOW - 1000,
    menuOrder: ["chongwu", "shuaguai", "wanyaoguo", "xinghen"] });
  await setDoc(doc(alice, "users-test/alice-uid"), {
    testSettings: {}, testPresets: [], changelogReadSeq: 5 });
  t("種子寫入 users/users-test", true);

  const storage = { _m: {},
    getItem(k) { return this._m[k] || null; },
    setItem(k, v) { this._m[k] = v; } };
  const r = await di.executeImport(compatDb(alice), {
    uid: "alice-uid", srcEnv: "formal", dstEnv: "test", choices: {},
    now: NOW, deviceId: "emu", storage, backupKey: "bk" });
  t("正式->測試交易匯入成功", r.noop === false);
  const dst = (await getDoc(doc(alice, "users-test/alice-uid"))).data();
  t("目的端設定已匯入", dst.testSettings.level === 10);
  t("merge 不帶已讀欄位、已讀不倒退", dst.changelogReadSeq === 5);
  t("方案已合併", dst.testPresets.length === 1);

  /* 第一次正式->測試已使兩端排序相同；反向前明確建立不同排序，
     分別驗證不同排序實際寫入與相同排序 noop。 */
  await updateDoc(doc(alice, "users-test/alice-uid"), {
    testMenuOrder: ["shuaguai", "wanyaoguo", "xinghen", "chongwu"] });
  const backChoices = { calcs: { shuaguai: { settings: "keep", presets: true } },
    order: "source" };
  const back = await di.executeImport(compatDb(alice), {
    uid: "alice-uid", srcEnv: "test", dstEnv: "formal",
    choices: backChoices,
    now: NOW + 1000, deviceId: "emu", storage, backupKey: "bk2" });
  const backAgain = await di.executeImport(compatDb(alice), {
    uid: "alice-uid", srcEnv: "test", dstEnv: "formal",
    choices: backChoices,
    now: NOW + 1500, deviceId: "emu", storage, backupKey: "bk3" });
  t("測試->正式反向匯入不同排序寫入、相同排序noop",
    back.noop === false && backAgain.noop === true);
  const formal = (await getDoc(doc(alice, "users/alice-uid"))).data();
  t("正式排序已更新且設定保留",
    formal.menuOrder[0] === "shuaguai" && formal.settings.level === 10);

  await assertFails(getDoc(doc(bob, "users/alice-uid")));
  t("跨帳號讀正式文件被拒", true);
  await assertFails(setDoc(doc(bob, "users-test/alice-uid"),
    { testSettings: { level: 0 } }, { merge: true }));
  t("跨帳號寫測試文件被拒", true);
  await assertFails(getDoc(doc(anon, "users-test/alice-uid")));
  t("訪客讀被拒", true);

  const restored = await di.executeRestore(compatDb(alice), {
    uid: "alice-uid", env: "test", backup: r.backup,
    now: NOW + 2000, deviceId: "emu", force: true,
    deleteField: () => deleteField() });
  t("還原匯入前備份成功", restored.noop === false);

  /* 巢狀殘留：set merge:true 遞迴合併會殘留，模組改 update 整體取代 */
  await setDoc(doc(alice, "users-test/alice-uid"),
    { testSettings: { level: 1, nested: { a: 1 } } }, { merge: true });
  const nestedBackup = di.makeBackup("alice-uid", "test",
    di.extract((await getDoc(doc(alice, "users-test/alice-uid"))).data(), "test"),
    Date.now());
  await updateDoc(doc(alice, "users-test/alice-uid"),
    { testSettings: { level: 2, nested: { a: 9, extra: 1 }, stale: true } });
  await di.executeRestore(compatDb(alice), {
    uid: "alice-uid", env: "test", backup: nestedBackup,
    now: Date.now(), deviceId: "emu", force: true,
    deleteField: () => deleteField() });
  const nestedAfter = (await getDoc(doc(alice, "users-test/alice-uid"))).data();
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
    await di.executeRestore(compatDb(alice), {
      uid: "alice-uid", env: "test", backup: tampered,
      now: Date.now(), deviceId: "emu", force: true,
      deleteField: () => deleteField() });
  } catch (e) { tamperRejected = e.code === "backup-invalid"; }
  t("竄改備份 force 還原被完整性拒絕", tamperRejected);

  await env.cleanup();
  clearTimeout(watchdog);
  console.log(JSON.stringify({ total: pass + fail, passed: pass,
    failed: fail, expectedTotal: EXPECTED_TOTAL }));
  if (fail || pass + fail !== EXPECTED_TOTAL) process.exit(1);
})().catch((e) => { console.error("FAIL -", e && e.message); process.exit(1); });

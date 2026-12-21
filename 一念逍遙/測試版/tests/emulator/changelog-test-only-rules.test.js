/* v39 僅測試版 Rules 變體 Emulator 測試（離線，未部署）：
   規則來源：同目錄 firestore.rules.v39-test-only（可用 RULES_FILE 覆寫路徑）。
   基準 v38（598 行，SHA 17428977…）只新增 changelog-test / changelog-test-drafts /
   public/changelog-test-meta 與 users-test 已讀防倒退；正式 changelog /
   changelog-drafts / public/changelog-meta 無 match，預設全拒（含管理員），
   users / public/announcement / shares / feedback 維持 v38 行為。
   涵蓋：測試日誌發布/編輯/刪除/meta 雙向一致性/草稿/已讀防倒退（沿用整合草案
   changelog-rules.test.js 的測試集合案例）、正式/測試隔離（正式全拒）、
   跨帳號、非法寫入、原 Rules 回歸抽查（公告/分享/正式+測試 feedback）。
   注意：舊 changelog-rules.test.js 的「正式集合發布成功」案例在本變體下
   必然失敗（設計如此），不得拿舊測試檔跑本變體，須以本檔取代該段。
   方案 A 整合：已串入 run.sh 非 cross 段最後一段（formal 之後），
   firebase-changelog.json 指向 firestore.rules.v39-test-only（port 組不變），
   run.sh 以 EMU_FS_PORT=18380 EMU_PROJECT=demo-yinian-changelog 執行本檔；
   任一斷言失敗或實際總數 != 174（EXPECTED_TOTAL 守衛）皆非零退出使 CI 失敗。
   Port/專案預設 18381 / demo-yinian-changelog-test-only 供獨立執行覆寫。 */
"use strict";
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");
const { initializeTestEnvironment, assertSucceeds, assertFails } =
  require("@firebase/rules-unit-testing");
const { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs,
  writeBatch, runTransaction, serverTimestamp, Timestamp } = require("firebase/firestore");

let pass = 0, fail = 0;
const EXPECTED_TOTAL = 183; // 直接斷言 135 + badPublish 20*2 + tamper 8；數量不符 CI 失敗
function t(name, cond) {
  if (cond) { pass++; console.log("ok -", name); }
  else { fail++; console.log("FAIL -", name); }
}
const watchdog = setTimeout(() => {
  console.error("FAIL - 測試逾時守衛觸發（180s），強制退出");
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail, expectedTotal: EXPECTED_TOTAL }));
  process.exit(1);
}, 180000);

/* 變體全文雜湊鎖定：Rules 有任何改動須同步更新此值並重跑，防漂移 */
const EXPECTED_RULES_SHA256 =
  "e13afb4002b8735bdfd692a1d1f7a869976baa73c2f2acb67cf1b79adc020bf7";

const entry = (seq, version, popup, items) => ({
  seq, version, title: "標題" + seq,
  items: items || [{ category: "新增", text: "項目" }],
  popup: !!popup, publishedAt: serverTimestamp(), updatedAt: serverTimestamp()
});
const metaInit = () => ({ maxSeq: 0, latestSeq: 0, latestVersion: "",
  latestPopup: false, revision: 1, updatedAt: serverTimestamp() });
const nine = (email) => ({ text: "回報", createdAt: 1000, email, sortAt: serverTimestamp(),
  messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false });

(async () => {
  const rulesPath = process.env.RULES_FILE ||
    path.join(__dirname, "firestore.rules.v39-test-only");
  const rulesBuf = fs.readFileSync(rulesPath);
  const actualSha = crypto.createHash("sha256").update(rulesBuf).digest("hex");
  if (actualSha !== EXPECTED_RULES_SHA256) {
    throw new Error("Rules SHA-256 不符鎖定值：" + actualSha +
      " != " + EXPECTED_RULES_SHA256 + "（" + rulesPath + "）");
  }
  t("變體 Rules SHA-256 鎖定", true);
  t("Rules 白名單含優化分類", rulesBuf.toString("utf8").includes("'新增', '調整', '優化', '修正', '其他'"));
  const env = await initializeTestEnvironment({
    projectId: process.env.EMU_PROJECT || "demo-yinian-changelog-test-only",
    firestore: { rules: rulesBuf.toString("utf8"), host: "127.0.0.1",
      port: Number(process.env.EMU_FS_PORT || 18381) }
  });
  await env.clearFirestore();
  const admin = env.authenticatedContext("admin-uid",
    { email: "jerry10655156@gmail.com", email_verified: true }).firestore();
  const adminUnverified = env.authenticatedContext("au-uid",
    { email: "jerry10655156@gmail.com", email_verified: false }).firestore();
  const alice = env.authenticatedContext("alice-uid",
    { email: "alice@example.test", email_verified: true }).firestore();
  const bob = env.authenticatedContext("bob-uid",
    { email: "bob@example.test", email_verified: true }).firestore();
  const carol = env.authenticatedContext("carol-uid",
    { email: "carol@example.test", email_verified: true }).firestore();
  const dave = env.authenticatedContext("dave-uid",
    { email: "dave@example.test", email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const META = "public/changelog-test-meta";
  const COL = "changelog-test";

  async function publish(db, seq, version, popup, items) {
    return runTransaction(db, async (tx) => {
      const meta = (await tx.get(doc(db, META))).data();
      tx.set(doc(db, COL + "/" + seq), entry(seq, version, popup, items));
      tx.update(doc(db, META), { maxSeq: seq, latestSeq: seq, latestVersion: version,
        latestPopup: !!popup, revision: meta.revision + 1, updatedAt: serverTimestamp() });
    });
  }

  /* ===== 正式/測試隔離：正式日誌無 match，預設全拒（先種子再驗證非「不存在」假象）===== */
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "changelog/1"),
      { seq: 1, version: "v39", title: "正式", items: [{ category: "新增", text: "x" }],
        popup: true, publishedAt: Timestamp.fromMillis(1000), updatedAt: Timestamp.fromMillis(1000) });
    await setDoc(doc(db, "changelog-drafts/d1"),
      { version: "v39", title: "正式草稿", items: [], popup: true, updatedAt: Timestamp.fromMillis(1000) });
    await setDoc(doc(db, "public/changelog-meta"),
      { maxSeq: 1, latestSeq: 1, latestVersion: "v39", latestPopup: true,
        revision: 2, updatedAt: Timestamp.fromMillis(1000) });
  });
  await assertFails(getDoc(doc(anon, "changelog/1"))); t("隔離：訪客讀正式 changelog 被拒", true);
  await assertFails(getDoc(doc(alice, "changelog/1"))); t("隔離：一般使用者讀正式 changelog 被拒", true);
  await assertFails(getDoc(doc(admin, "changelog/1"))); t("隔離：管理員讀正式 changelog 被拒", true);
  await assertFails(getDocs(collection(admin, "changelog"))); t("隔離：管理員 list 正式 changelog 被拒", true);
  await assertFails(getDoc(doc(admin, "changelog-drafts/d1"))); t("隔離：管理員讀正式草稿被拒", true);
  await assertFails(getDocs(collection(admin, "changelog-drafts"))); t("隔離：管理員 list 正式草稿被拒", true);
  await assertFails(getDoc(doc(anon, "public/changelog-meta"))); t("隔離：訪客讀正式 meta 被拒", true);
  await assertFails(getDoc(doc(admin, "public/changelog-meta"))); t("隔離：管理員讀正式 meta 被拒", true);
  await assertFails(setDoc(doc(admin, "changelog/2"), entry(2, "v40", false)));
  t("隔離：管理員建正式條目被拒", true);
  await assertFails(updateDoc(doc(admin, "changelog/1"), { title: "改" }));
  t("隔離：管理員改正式條目被拒", true);
  await assertFails(deleteDoc(doc(admin, "changelog/1"))); t("隔離：管理員刪正式條目被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-drafts/d2"),
    { version: "v40", title: "草稿", items: [], popup: false, updatedAt: serverTimestamp() }));
  t("隔離：管理員建正式草稿被拒", true);
  await assertFails(deleteDoc(doc(admin, "changelog-drafts/d1"))); t("隔離：管理員刪正式草稿被拒", true);
  await assertFails(setDoc(doc(admin, "public/changelog-meta"), metaInit()));
  t("隔離：管理員覆寫正式 meta 被拒", true);
  await assertFails(deleteDoc(doc(admin, "public/changelog-meta"))); t("隔離：管理員刪正式 meta 被拒", true);
  const formalBatch = writeBatch(admin);
  formalBatch.set(doc(admin, "changelog/9"), entry(9, "v99", true));
  formalBatch.update(doc(admin, "public/changelog-meta"),
    { maxSeq: 9, latestSeq: 9, latestVersion: "v99", latestPopup: true,
      revision: 3, updatedAt: serverTimestamp() });
  await assertFails(formalBatch.commit()); t("隔離：正式發布交易整批被拒", true);

  /* ===== meta bootstrap（測試集合）===== */
  await assertFails(setDoc(doc(anon, META), metaInit())); t("訪客建 meta 被拒", true);
  await assertFails(setDoc(doc(alice, META), metaInit())); t("一般使用者建 meta 被拒", true);
  await assertFails(setDoc(doc(bob, META), metaInit())); t("跨帳號建 meta 被拒", true);
  await assertFails(setDoc(doc(adminUnverified, META), metaInit())); t("未驗證管理員建 meta 被拒", true);
  await assertFails(setDoc(doc(admin, META), { ...metaInit(), maxSeq: 5 })); t("meta 初始值非零被拒", true);
  await assertFails(setDoc(doc(admin, META), { ...metaInit(), extra: 1 })); t("meta 夾帶欄位被拒", true);
  await assertSucceeds(setDoc(doc(admin, META), metaInit())); t("管理員 bootstrap meta", true);
  await assertFails(setDoc(doc(admin, META), metaInit())); t("meta 不得重建覆寫", true);
  await assertFails(deleteDoc(doc(admin, META))); t("meta 不可刪", true);
  await assertSucceeds(getDoc(doc(anon, META))); t("meta 公開 get", true);
  await assertFails(getDocs(collection(anon, "public"))); t("public 不可 list", true);
  await assertFails(setDoc(doc(bob, META), metaInit())); t("跨帳號覆寫 meta 被拒", true);

  /* ===== 發布交易（條目 + meta 原子）===== */
  await assertSucceeds(publish(admin, 1, "v39", true)); t("發布 seq1 交易成功", true);
  await assertSucceeds(publish(admin, 2, "v40", false)); t("發布 seq2 交易成功", true);
  let meta = (await getDoc(doc(admin, META))).data();
  t("meta 與條目一致", meta.maxSeq === 2 && meta.latestSeq === 2 &&
    meta.latestVersion === "v40" && meta.latestPopup === false && meta.revision === 3);
  await assertSucceeds(getDoc(doc(anon, COL + "/1"))); t("已發布訪客可讀", true);
  await assertSucceeds(getDocs(collection(alice, COL))); t("已發布可 list", true);
  await assertFails(setDoc(doc(alice, COL + "/3"), entry(3, "v41", false))); t("一般使用者寫條目被拒", true);
  await assertFails(setDoc(doc(bob, COL + "/3"), entry(3, "v41", false))); t("跨帳號寫條目被拒", true);
  await assertFails(updateDoc(doc(bob, COL + "/1"), { title: "竄改", updatedAt: serverTimestamp() }));
  t("跨帳號改條目被拒", true);
  await assertFails(deleteDoc(doc(alice, COL + "/1"))); t("一般使用者刪條目被拒", true);
  await assertFails(deleteDoc(doc(bob, COL + "/1"))); t("跨帳號刪條目被拒", true);
  await assertFails(setDoc(doc(adminUnverified, COL + "/3"), entry(3, "v41", false)));
  t("未驗證管理員寫條目被拒", true);

  /* ===== 非法寫入：夾帶/非法欄位/ID 不符/meta 不符，整批失敗且 meta 不變 ===== */
  const badPublish = async (name, seq, data, metaPatch) => {
    const b = writeBatch(admin);
    b.set(doc(admin, COL + "/" + seq), data);
    b.update(doc(admin, META), { maxSeq: seq, latestSeq: seq,
      latestVersion: data.version, latestPopup: !!data.popup,
      revision: meta.revision + 1, updatedAt: serverTimestamp(), ...metaPatch });
    await assertFails(b.commit()); t(name, true);
    const after = (await getDoc(doc(admin, META))).data();
    t(name + "（meta 不變）", after.revision === meta.revision && after.maxSeq === meta.maxSeq);
  };
  await badPublish("items 分類非法被拒", 3, entry(3, "v41", false, [{ category: "功能", text: "x" }]));
  await badPublish("items 夾帶 email 被拒", 3,
    entry(3, "v41", false, [{ category: "新增", text: "x", email: "a@b.c" }]));
  await badPublish("items 21 項被拒", 3,
    entry(3, "v41", false, Array.from({ length: 21 }, () => ({ category: "其他", text: "x" }))));
  await badPublish("items 空陣列被拒", 3, entry(3, "v41", false, []));
  await badPublish("text 201 字被拒", 3,
    entry(3, "v41", false, [{ category: "其他", text: "字".repeat(201) }]));
  await badPublish("text 空字串被拒", 3,
    entry(3, "v41", false, [{ category: "其他", text: "" }]));
  await badPublish("條目夾帶 adminNote 被拒", 3, { ...entry(3, "v41", false), adminNote: "secret" });
  await badPublish("條目缺 title 被拒", 3, (() => { const e = entry(3, "v41", false); delete e.title; return e; })());
  await badPublish("title 空字串被拒", 3, { ...entry(3, "v41", false), title: "" });
  await badPublish("title 101 字被拒", 3, { ...entry(3, "v41", false), title: "題".repeat(101) });
  await badPublish("version 空字串被拒", 3, entry(3, "", false));
  await badPublish("version 21 字被拒", 3, entry(3, "v".repeat(21), false));
  await badPublish("popup 非 bool 被拒", 3, { ...entry(3, "v41", false), popup: "yes" });
  await badPublish("seq 為 0 被拒", 0, entry(0, "v41", false));
  await badPublish("seq 為負數被拒", -1, entry(-1, "v41", false));
  await badPublish("seq 為字串被拒", 3, entry("3", "v41", false));
  await badPublish("publishedAt 非 request.time 被拒", 3,
    { ...entry(3, "v41", false), publishedAt: Timestamp.fromMillis(1000) });
  await badPublish("條目 ID 與 seq 不符被拒", 99, entry(3, "v41", false));
  await badPublish("發布 meta version 不符被拒", 3, entry(3, "v41", false), { latestVersion: "vXX" });
  await badPublish("發布 meta popup 不符被拒", 3, entry(3, "v41", false), { latestPopup: true });
  await assertFails(setDoc(doc(admin, COL + "/3"), entry(3, "v41", false)));
  t("只建條目不更新 meta 被拒", true);

  /* ===== meta 單獨竄改與 revision-only bump ===== */
  const tamper = async (name, patch) => {
    await assertFails(updateDoc(doc(admin, META),
      { revision: meta.revision + 1, updatedAt: serverTimestamp(), ...patch }));
    t(name, true);
  };
  await tamper("單獨改 latestVersion 被拒", { latestVersion: "vXX" });
  await tamper("單獨改 latestPopup 被拒", { latestPopup: true });
  await tamper("單獨下降 latestSeq 被拒", { latestSeq: 1, latestVersion: "v39", latestPopup: true });
  await tamper("單獨 maxSeq+1 無條目被拒", { maxSeq: 3, latestSeq: 3, latestVersion: "v41" });
  await tamper("latestSeq 指向不存在 seq 被拒", { latestSeq: 2, latestVersion: "v40", maxSeq: 1 });
  await tamper("meta 夾帶欄位被拒", { extra: 1 });
  await tamper("meta latestSeq 超過 maxSeq 被拒", { latestSeq: 99 });
  await tamper("meta maxSeq 負數被拒", { maxSeq: -1, latestSeq: 0, latestVersion: "", latestPopup: false });
  await assertFails(updateDoc(doc(admin, META),
    { revision: meta.revision + 2, updatedAt: serverTimestamp() }));
  t("revision 跳增被拒", true);
  await assertFails(updateDoc(doc(admin, META),
    { revision: meta.revision, updatedAt: serverTimestamp() }));
  t("revision 不增被拒", true);
  await assertFails(updateDoc(doc(bob, META),
    { revision: meta.revision + 1, updatedAt: serverTimestamp() }));
  t("跨帳號 bump meta 被拒", true);
  await assertSucceeds(updateDoc(doc(admin, META),
    { revision: meta.revision + 1, updatedAt: serverTimestamp() }));
  t("單獨 revision bump 快取失效允許", true);
  meta = (await getDoc(doc(admin, META))).data();
  t("bump 後四欄不變", meta.maxSeq === 2 && meta.latestSeq === 2 && meta.revision === 4);

  /* ===== 草稿僅管理員（含非法草稿、跨帳號）===== */
  const draft = { version: "v41", title: "草稿", items: [], popup: true, updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(admin, "changelog-test-drafts/d1"), draft)); t("管理員建草稿", true);
  await assertSucceeds(getDoc(doc(admin, "changelog-test-drafts/d1"))); t("管理員讀草稿", true);
  await assertFails(getDoc(doc(alice, "changelog-test-drafts/d1"))); t("一般使用者讀草稿被拒", true);
  await assertFails(getDoc(doc(bob, "changelog-test-drafts/d1"))); t("跨帳號讀草稿被拒", true);
  await assertFails(getDoc(doc(anon, "changelog-test-drafts/d1"))); t("訪客讀草稿被拒", true);
  await assertFails(getDocs(collection(alice, "changelog-test-drafts"))); t("一般使用者 list 草稿被拒", true);
  await assertFails(setDoc(doc(alice, "changelog-test-drafts/d2"), draft)); t("一般使用者建草稿被拒", true);
  await assertFails(setDoc(doc(bob, "changelog-test-drafts/d2"), draft)); t("跨帳號建草稿被拒", true);
  await assertFails(deleteDoc(doc(bob, "changelog-test-drafts/d1"))); t("跨帳號刪草稿被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-drafts/d2"),
    { ...draft, items: [{ category: "新增", text: "x", adminNote: "s" }] }));
  t("草稿夾帶欄位被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-drafts/d2"), { ...draft, title: "題".repeat(101) }));
  t("草稿 title 101 字被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-drafts/d2"), { ...draft, version: "v".repeat(21) }));
  t("草稿 version 21 字被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-drafts/d2"),
    { ...draft, items: Array.from({ length: 21 }, () => ({ category: "其他", text: "x" })) }));
  t("草稿 items 21 項被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-drafts/d2"), { ...draft, popup: "yes" }));
  t("草稿 popup 非 bool 被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-drafts/d2"),
    { ...draft, updatedAt: Timestamp.fromMillis(1000) }));
  t("草稿 updatedAt 非 request.time 被拒", true);
  await assertSucceeds(deleteDoc(doc(admin, "changelog-test-drafts/d1"))); t("管理員刪草稿", true);

  /* ===== 編輯：最新同步 meta、非最新四欄不變、version 不可改、漏 bump 被拒 ===== */
  await assertFails(updateDoc(doc(admin, COL + "/2"), { title: "改", updatedAt: serverTimestamp() }));
  t("只改條目不 bump revision 被拒", true);
  await runTransaction(admin, async (tx) => {
    const m = (await tx.get(doc(admin, META))).data();
    tx.update(doc(admin, COL + "/2"), { popup: true, updatedAt: serverTimestamp() });
    tx.update(doc(admin, META), { latestPopup: true, revision: m.revision + 1, updatedAt: serverTimestamp() });
  });
  t("編輯最新開關彈窗同步 meta", (await getDoc(doc(admin, META))).data().latestPopup === true);
  meta = (await getDoc(doc(admin, META))).data();
  const badEdit = writeBatch(admin);
  badEdit.update(doc(admin, COL + "/1"), { title: "改", updatedAt: serverTimestamp() });
  badEdit.update(doc(admin, META), { latestPopup: false, revision: meta.revision + 1, updatedAt: serverTimestamp() });
  await assertFails(badEdit.commit()); t("編輯非最新順帶改 meta latestPopup 被拒", true);
  const badVersion = writeBatch(admin);
  badVersion.update(doc(admin, COL + "/2"), { version: "v41", updatedAt: serverTimestamp() });
  badVersion.update(doc(admin, META), { latestVersion: "v41", revision: meta.revision + 1, updatedAt: serverTimestamp() });
  await assertFails(badVersion.commit()); t("編輯改 version 被拒", true);

  /* ===== 刪除：非最新 / 最新退次新 / 單獨刪被拒 / meta 指向已刪被拒 ===== */
  await assertSucceeds(publish(admin, 3, "v41", true)); t("發布 seq3", true);
  await assertFails(deleteDoc(doc(admin, COL + "/1"))); t("只刪條目不更新 meta 被拒", true);
  meta = (await getDoc(doc(admin, META))).data();
  const delNonLatest = writeBatch(admin);
  delNonLatest.delete(doc(admin, COL + "/1"));
  delNonLatest.update(doc(admin, META), { revision: meta.revision + 1, updatedAt: serverTimestamp() });
  await assertSucceeds(delNonLatest.commit()); t("刪非最新交易成功", true);
  meta = (await getDoc(doc(admin, META))).data();
  t("刪非最新 latest 不變", meta.latestSeq === 3 && meta.maxSeq === 3);
  const delBadMeta = writeBatch(admin);
  delBadMeta.delete(doc(admin, COL + "/3"));
  delBadMeta.update(doc(admin, META), { revision: meta.revision + 1, updatedAt: serverTimestamp() });
  await assertFails(delBadMeta.commit()); t("刪最新但 meta 仍指向已刪 seq 被拒", true);
  const delLatest = writeBatch(admin);
  delLatest.delete(doc(admin, COL + "/3"));
  delLatest.update(doc(admin, META), { latestSeq: 2, latestVersion: "v40", latestPopup: true,
    revision: meta.revision + 1, updatedAt: serverTimestamp() });
  await assertSucceeds(delLatest.commit()); t("刪最新退回次新交易成功", true);
  meta = (await getDoc(doc(admin, META))).data();
  t("刪最新後 maxSeq 不減", meta.maxSeq === 3 && meta.latestSeq === 2);

  /* ===== 已讀防倒退（僅 users-test）===== */
  await assertFails(setDoc(doc(carol, "users-test/carol-uid"), { changelogReadSeq: -1 }));
  t("已讀負數建立被拒", true);
  await assertFails(setDoc(doc(carol, "users-test/carol-uid"), { changelogReadSeq: 1.5 }));
  t("已讀小數建立被拒", true);
  await assertFails(setDoc(doc(carol, "users-test/carol-uid"), { changelogReadSeq: "3" }));
  t("已讀字串建立被拒", true);
  await assertSucceeds(setDoc(doc(carol, "users-test/carol-uid"), { testPresets: [] }));
  t("無已讀欄位建立成功", true);
  await assertSucceeds(setDoc(doc(carol, "users-test/carol-uid"),
    { changelogReadSeq: 2 }, { merge: true })); t("事後補已讀欄位 merge 成功", true);
  await assertSucceeds(setDoc(doc(carol, "users-test/carol-uid"),
    { changelogReadSeq: 2 }, { merge: true })); t("已讀等值寫入成功", true);
  await assertFails(setDoc(doc(carol, "users-test/carol-uid"),
    { changelogReadSeq: 1 }, { merge: true })); t("已讀倒退被拒（carol）", true);

  await assertSucceeds(setDoc(doc(alice, "users-test/alice-uid"),
    { testPresets: [{ id: "p1" }], changelogReadSeq: 2 })); t("本人建立含已讀文件", true);
  await assertSucceeds(setDoc(doc(alice, "users-test/alice-uid"),
    { changelogReadSeq: 3 }, { merge: true })); t("已讀推進 merge", true);
  await assertSucceeds(setDoc(doc(alice, "users-test/alice-uid"),
    { testPresets: [] }, { merge: true })); t("既有 merge 寫入保留已讀欄位", true);
  t("merge 後已讀仍在", (await getDoc(doc(alice, "users-test/alice-uid"))).data().changelogReadSeq === 3);
  await assertFails(setDoc(doc(alice, "users-test/alice-uid"),
    { changelogReadSeq: 1 }, { merge: true })); t("已讀倒退被拒", true);
  await assertFails(setDoc(doc(alice, "users-test/alice-uid"),
    { changelogReadSeq: -5 }, { merge: true })); t("已讀倒退至負數被拒", true);
  await assertFails(setDoc(doc(alice, "users-test/alice-uid"), { testPresets: [] }));
  t("整份覆寫移除已讀被拒", true);
  await assertFails(deleteDoc(doc(alice, "users-test/alice-uid"))); t("含已讀欄位禁刪文件", true);
  await assertFails(getDoc(doc(bob, "users-test/alice-uid"))); t("跨帳號讀不到已讀文件", true);
  await assertFails(setDoc(doc(bob, "users-test/alice-uid"), { changelogReadSeq: 9 }, { merge: true }));
  t("跨帳號寫不了已讀", true);
  await assertFails(deleteDoc(doc(bob, "users-test/alice-uid"))); t("跨帳號刪不了已讀文件", true);
  await assertFails(getDoc(doc(anon, "users-test/alice-uid"))); t("訪客讀不到已讀文件", true);
  await assertFails(setDoc(doc(anon, "users-test/alice-uid"), { changelogReadSeq: 9 }, { merge: true }));
  t("訪客寫不了已讀", true);
  await assertSucceeds(setDoc(doc(dave, "users-test/dave-uid"), { testPresets: [] }));
  await assertSucceeds(deleteDoc(doc(dave, "users-test/dave-uid")));
  t("無已讀欄位文件可刪（v38 行為保留）", true);

  /* ===== 正式 users 維持 v38 逐字：無已讀保護（刻意與 users-test 不同）===== */
  await assertSucceeds(setDoc(doc(alice, "users/alice-uid"), { changelogReadSeq: 1 }));
  t("正式 users 本人建立成功", true);
  await assertSucceeds(setDoc(doc(alice, "users/alice-uid"), { changelogReadSeq: 0 }, { merge: true }));
  t("正式 users 已讀可倒退（v38 逐字、未加保護）", true);
  await assertFails(getDoc(doc(bob, "users/alice-uid"))); t("跨帳號讀不到正式 users", true);
  await assertFails(setDoc(doc(bob, "users/alice-uid"), { changelogReadSeq: 9 }, { merge: true }));
  t("跨帳號寫不了正式 users", true);
  await assertFails(getDoc(doc(anon, "users/alice-uid"))); t("訪客讀不到正式 users", true);
  await assertSucceeds(deleteDoc(doc(alice, "users/alice-uid")));
  t("正式 users 含已讀欄位可刪（v38 逐字）", true);

  /* ===== 原 Rules 回歸抽查：公告 / 分享 / feedback（正式+測試）===== */
  await assertSucceeds(setDoc(doc(admin, "public/announcement"), { text: "正式公告", updatedAt: 1 }));
  await assertSucceeds(getDoc(doc(anon, "public/announcement"))); t("正式公告公開讀不變", true);
  await assertFails(setDoc(doc(alice, "public/announcement"), { text: "hack" }));
  t("非管理員寫正式公告仍被拒", true);
  await assertSucceeds(setDoc(doc(admin, "public/announcement-test"), { text: "hi", updatedAt: 1 }));
  await assertSucceeds(getDoc(doc(anon, "public/announcement-test"))); t("測試公告公開讀不變", true);
  await assertFails(setDoc(doc(alice, "public/announcement-test"), { text: "hack" }));
  t("非管理員寫測試公告仍被拒", true);
  await assertFails(setDoc(doc(admin, "public/unknown-doc"), { text: "x" }));
  t("public 未知文件仍全拒", true);

  await assertSucceeds(setDoc(doc(alice, "shares/code1"),
    { settings: { a: 1 }, ownerUid: "alice-uid", createdAt: 1 })); t("正式分享建立成功", true);
  await assertSucceeds(getDoc(doc(anon, "shares/code1"))); t("正式分享公開 get 不變", true);
  await assertFails(getDocs(collection(anon, "shares"))); t("正式分享不可 list", true);
  await assertFails(updateDoc(doc(bob, "shares/code1"),
    { settings: { a: 2 }, ownerUid: "alice-uid", createdAt: 1 })); t("跨帳號改正式分享被拒", true);
  await assertFails(deleteDoc(doc(bob, "shares/code1"))); t("跨帳號刪正式分享被拒", true);
  await assertFails(setDoc(doc(alice, "shares/bad"),
    { settings: {}, ownerUid: "alice-uid", createdAt: 1, extra: 1 })); t("正式分享夾帶欄位被拒", true);
  await assertFails(setDoc(doc(alice, "shares/bad2"),
    { settings: {}, ownerUid: "bob-uid", createdAt: 1 })); t("正式分享 ownerUid 非本人被拒", true);
  await assertSucceeds(setDoc(doc(alice, "shares-test/code1"),
    { settings: { a: 1 }, ownerUid: "alice-uid", createdAt: 1 })); t("測試分享建立成功", true);
  await assertSucceeds(getDoc(doc(anon, "shares-test/code1"))); t("測試分享公開 get 不變", true);
  await assertFails(updateDoc(doc(bob, "shares-test/code1"),
    { settings: { a: 2 }, ownerUid: "alice-uid", createdAt: 1 })); t("跨帳號改測試分享被拒", true);

  await assertSucceeds(setDoc(doc(alice, "feedback/f1"), nine("alice@example.test")));
  t("正式 feedback 九欄位建立成功", true);
  await assertSucceeds(getDoc(doc(alice, "feedback/f1"))); t("正式 feedback 本人可讀", true);
  await assertSucceeds(getDoc(doc(admin, "feedback/f1"))); t("正式 feedback 管理員可讀", true);
  await assertFails(getDoc(doc(bob, "feedback/f1"))); t("跨帳號讀正式 feedback 被拒", true);
  await assertFails(getDoc(doc(anon, "feedback/f1"))); t("訪客讀正式 feedback 被拒", true);
  await assertFails(setDoc(doc(anon, "feedback/f2"), nine("alice@example.test")));
  t("訪客建正式 feedback 被拒", true);
  await assertFails(setDoc(doc(alice, "feedback/f3"), { ...nine("alice@example.test"), extra: 1 }));
  t("正式 feedback 夾帶欄位被拒", true);
  await assertSucceeds(setDoc(doc(alice, "feedback-test/f1"), nine("alice@example.test")));
  t("測試 feedback 九欄位建立成功", true);
  await assertFails(getDoc(doc(bob, "feedback-test/f1"))); t("跨帳號讀測試 feedback 被拒", true);
  await assertSucceeds(getDoc(doc(admin, "feedback-test/f1"))); t("測試 feedback 管理員可讀", true);

  /* 正式操作（全拒）不影響測試 meta：隔離收尾核對 */
  const testMetaAfter = (await getDoc(doc(admin, META))).data();
  t("正式全拒操作不影響測試 meta", testMetaAfter.revision === meta.revision &&
    testMetaAfter.latestSeq === meta.latestSeq && testMetaAfter.maxSeq === meta.maxSeq);


  /* v39.1 歷史補登：公開讀、管理員寫、popup 強制 false、不碰 meta */
  const hist = { env: "test", version: "v1", date: "2026-12-18", title: "歷史",
    items: [{ category: "新增", text: "項目" }], historical: true, popup: false,
    updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(admin, "changelog-test-history/test-v1"), hist));
  t("管理員補登歷史成功", true);
  await assertSucceeds(getDoc(doc(anon, "changelog-test-history/test-v1")));
  t("訪客可讀公開歷史", true);
  await assertSucceeds(getDocs(collection(alice, "changelog-test-history")));
  t("一般玩家可列公開歷史", true);
  await assertFails(setDoc(doc(alice, "changelog-test-history/test-v2"), hist));
  t("非管理員補登被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-history/test-v3"), { ...hist, popup: true }));
  t("補登 popup=true 被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-history/test-v4"), { ...hist, env: "prod" }));
  t("補登非法 env 被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-history/test-v5"), { ...hist, extra: 1 }));
  t("補登夾帶欄位被拒", true);
  await assertFails(deleteDoc(doc(alice, "changelog-test-history/test-v1")));
  t("非管理員刪歷史被拒", true);

  await env.cleanup();
  clearTimeout(watchdog);
  console.log("\n通過 " + pass + " / 失敗 " + fail);
  const total = pass + fail;
  console.log(JSON.stringify({ total, passed: pass, failed: fail, expectedTotal: EXPECTED_TOTAL }));
  if (total !== EXPECTED_TOTAL) {
    console.error("FAIL - 斷言總數 " + total + " != 期望 " + EXPECTED_TOTAL + "（覆蓋缺失，CI 失敗）");
    process.exit(1);
  }
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e);
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail, expectedTotal: EXPECTED_TOTAL }));
  process.exit(1); });

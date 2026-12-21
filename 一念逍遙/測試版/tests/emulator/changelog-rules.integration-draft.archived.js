/* 封存勿跑：整合版草案（正式+測試日誌）專用測試，含正式集合發布成功案例，
   在僅測試版變體下必然失敗。方案 A 已改跑 changelog-test-only-rules.test.js；
   本檔僅供日後正式開放日誌、部署整合草案時復用，不得串入 run.sh。 */
/* v39 B-011 更新日誌 Rules Emulator 測試（離線草案，未部署）：
   只連本機 demo 專案（demo-yinian-changelog），無真實憑證、不連線上 Firebase。
   規則來源：同目錄 firestore.rules.v39-draft（與測試版根目錄整合草案副本逐字相同，離線測試以雜湊比對防漂移；firebase-tools 不允許 rules 路徑超出專案目錄）。
   涵蓋方案 22.7 權限矩陣、23.9 異常矩陣、24.1 meta 雙向一致性負向案例、
   25.2 revision-only bump 允許、已讀防倒退、正式/測試隔離。
   執行（工作目錄 tests/，需 node_modules 與 Java 17+）：
     firebase emulators:exec --config emulator/firebase-changelog.json \
       --project demo-yinian-changelog --only firestore,auth \
       "node emulator/changelog-rules.test.js"
   已串入 run.sh 非 cross 段（formal 段之後循序執行，獨立
   config/port/demo 專案分片）；rules 與測試同目錄，複製到 ASCII 暫存目錄可直接執行。 */
"use strict";
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertSucceeds, assertFails } =
  require("@firebase/rules-unit-testing");
const { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs,
  writeBatch, runTransaction, serverTimestamp } = require("firebase/firestore");

let pass = 0, fail = 0;
function t(name, cond) {
  if (cond) { pass++; console.log("ok -", name); }
  else { fail++; console.log("FAIL -", name); }
}
const watchdog = setTimeout(() => {
  console.error("FAIL - 測試逾時守衛觸發（180s），強制退出");
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail }));
  process.exit(1);
}, 180000);

const entry = (seq, version, popup, items) => ({
  seq, version, title: "標題" + seq,
  items: items || [{ category: "新增", text: "項目" }],
  popup: !!popup, publishedAt: serverTimestamp(), updatedAt: serverTimestamp()
});
const metaInit = () => ({ maxSeq: 0, latestSeq: 0, latestVersion: "",
  latestPopup: false, revision: 1, updatedAt: serverTimestamp() });

(async () => {
  const rules = fs.readFileSync(
    path.join(__dirname, "firestore.rules.v39-draft"), "utf8");
  const env = await initializeTestEnvironment({
    projectId: "demo-yinian-changelog",
    firestore: { rules, host: "127.0.0.1", port: 18380 }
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

  /* meta bootstrap */
  await assertFails(setDoc(doc(anon, META), metaInit())); t("訪客建 meta 被拒", true);
  await assertFails(setDoc(doc(alice, META), metaInit())); t("一般使用者建 meta 被拒", true);
  await assertFails(setDoc(doc(adminUnverified, META), metaInit())); t("未驗證管理員建 meta 被拒", true);
  await assertFails(setDoc(doc(admin, META), { ...metaInit(), maxSeq: 5 })); t("meta 初始值非零被拒", true);
  await assertSucceeds(setDoc(doc(admin, META), metaInit())); t("管理員 bootstrap meta", true);
  await assertFails(setDoc(doc(admin, META), metaInit())); t("meta 不得重建覆寫", true);
  await assertFails(deleteDoc(doc(admin, META))); t("meta 不可刪", true);
  await assertSucceeds(getDoc(doc(anon, META))); t("meta 公開 get", true);
  await assertFails(getDocs(collection(anon, "public"))); t("public 不可 list", true);

  /* 發布交易（條目 + meta 原子） */
  await assertSucceeds(publish(admin, 1, "v39", true)); t("發布 seq1 交易成功", true);
  await assertSucceeds(publish(admin, 2, "v40", false)); t("發布 seq2 交易成功", true);
  let meta = (await getDoc(doc(admin, META))).data();
  t("meta 與條目一致", meta.maxSeq === 2 && meta.latestSeq === 2 &&
    meta.latestVersion === "v40" && meta.latestPopup === false && meta.revision === 3);
  await assertSucceeds(getDoc(doc(anon, COL + "/1"))); t("已發布訪客可讀", true);
  await assertSucceeds(getDocs(collection(alice, COL))); t("已發布可 list", true);
  await assertFails(setDoc(doc(alice, COL + "/3"), entry(3, "v41", false))); t("一般使用者寫條目被拒", true);
  await assertFails(deleteDoc(doc(alice, COL + "/1"))); t("一般使用者刪條目被拒", true);

  /* 發布負向：夾帶/非法 items/ID 不符/meta 不符，整筆失敗 meta 不變 */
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
  await badPublish("text 201 字被拒", 3,
    entry(3, "v41", false, [{ category: "其他", text: "字".repeat(201) }]));
  await badPublish("條目夾帶 adminNote 被拒", 3, { ...entry(3, "v41", false), adminNote: "secret" });
  await badPublish("條目 ID 與 seq 不符被拒", 99, entry(3, "v41", false));
  await badPublish("發布 meta version 不符被拒", 3, entry(3, "v41", false), { latestVersion: "vXX" });
  await badPublish("發布 meta popup 不符被拒", 3, entry(3, "v41", false), { latestPopup: true });
  await assertFails(setDoc(doc(admin, COL + "/3"), entry(3, "v41", false)));
  t("只建條目不更新 meta 被拒", true);

  /* meta 單獨竄改（24.1）與 revision-only bump（25.2） */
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
  await assertFails(updateDoc(doc(admin, META),
    { revision: meta.revision + 2, updatedAt: serverTimestamp() }));
  t("revision 跳增被拒", true);
  await assertFails(updateDoc(doc(admin, META),
    { revision: meta.revision, updatedAt: serverTimestamp() }));
  t("revision 不增被拒", true);
  await assertSucceeds(updateDoc(doc(admin, META),
    { revision: meta.revision + 1, updatedAt: serverTimestamp() }));
  t("單獨 revision bump 快取失效允許", true);
  meta = (await getDoc(doc(admin, META))).data();
  t("bump 後四欄不變", meta.maxSeq === 2 && meta.latestSeq === 2 && meta.revision === 4);

  /* 草稿僅管理員 */
  const draft = { version: "v41", title: "草稿", items: [], popup: true, updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(admin, "changelog-test-drafts/d1"), draft)); t("管理員建草稿", true);
  await assertFails(getDoc(doc(alice, "changelog-test-drafts/d1"))); t("一般使用者讀草稿被拒", true);
  await assertFails(getDoc(doc(anon, "changelog-test-drafts/d1"))); t("訪客讀草稿被拒", true);
  await assertFails(getDocs(collection(alice, "changelog-test-drafts"))); t("一般使用者 list 草稿被拒", true);
  await assertFails(setDoc(doc(alice, "changelog-test-drafts/d2"), draft)); t("一般使用者建草稿被拒", true);
  await assertFails(setDoc(doc(admin, "changelog-test-drafts/d2"),
    { ...draft, items: [{ category: "新增", text: "x", adminNote: "s" }] }));
  t("草稿夾帶欄位被拒", true);
  await assertSucceeds(deleteDoc(doc(admin, "changelog-test-drafts/d1"))); t("管理員刪草稿", true);

  /* 編輯：最新同步 meta、非最新四欄不變、version 不可改、漏 bump 被拒 */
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

  /* 刪除：非最新 / 最新退次新 / 單獨刪被拒 / meta 指向已刪被拒 */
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

  /* 已讀防倒退（users-test 與 users） */
  await assertSucceeds(setDoc(doc(alice, "users-test/alice-uid"),
    { testPresets: [{ id: "p1" }], changelogReadSeq: 2 })); t("本人建立含已讀文件", true);
  await assertSucceeds(setDoc(doc(alice, "users-test/alice-uid"),
    { changelogReadSeq: 3 }, { merge: true })); t("已讀推進 merge", true);
  await assertSucceeds(setDoc(doc(alice, "users-test/alice-uid"),
    { testPresets: [] }, { merge: true })); t("既有 merge 寫入保留已讀欄位", true);
  t("merge 後已讀仍在", (await getDoc(doc(alice, "users-test/alice-uid"))).data().changelogReadSeq === 3);
  await assertFails(setDoc(doc(alice, "users-test/alice-uid"),
    { changelogReadSeq: 1 }, { merge: true })); t("已讀倒退被拒", true);
  await assertFails(setDoc(doc(alice, "users-test/alice-uid"), { testPresets: [] }));
  t("整份覆寫移除已讀被拒", true);
  await assertFails(deleteDoc(doc(alice, "users-test/alice-uid"))); t("含已讀欄位禁刪文件", true);
  await assertFails(getDoc(doc(bob, "users-test/alice-uid"))); t("他人讀不到已讀文件", true);
  await assertFails(setDoc(doc(bob, "users-test/alice-uid"), { changelogReadSeq: 9 }, { merge: true }));
  t("他人寫不了已讀", true);
  await assertSucceeds(setDoc(doc(alice, "users/alice-uid"), { changelogReadSeq: 1 }));
  await assertFails(setDoc(doc(alice, "users/alice-uid"), { changelogReadSeq: 0 }, { merge: true }));
  t("正式 users 已讀同樣防倒退", true);

  /* 正式/測試隔離：正式集合獨立 bootstrap+發布，不影響測試 meta */
  const testMetaBefore = (await getDoc(doc(admin, META))).data();
  await assertSucceeds(setDoc(doc(admin, "public/changelog-meta"), metaInit()));
  const formalBatch = writeBatch(admin);
  formalBatch.set(doc(admin, "changelog/1"), entry(1, "v39", true));
  formalBatch.update(doc(admin, "public/changelog-meta"),
    { maxSeq: 1, latestSeq: 1, latestVersion: "v39", latestPopup: true,
      revision: 2, updatedAt: serverTimestamp() });
  await assertSucceeds(formalBatch.commit()); t("正式集合發布成功（隔離）", true);
  const testMetaAfter = (await getDoc(doc(admin, META))).data();
  t("正式操作不影響測試 meta", testMetaAfter.revision === testMetaBefore.revision &&
    testMetaAfter.latestSeq === testMetaBefore.latestSeq);
  await assertFails(getDoc(doc(alice, "changelog-drafts/x"))); t("正式草稿一般使用者被拒", true);

  /* 既有權限回歸抽查 */
  await assertSucceeds(setDoc(doc(admin, "public/announcement-test"), { text: "hi", updatedAt: 1 }));
  await assertSucceeds(getDoc(doc(anon, "public/announcement-test"))); t("公告公開讀不變", true);
  await assertFails(setDoc(doc(alice, "public/announcement-test"), { text: "hack" }));
  t("非管理員寫公告仍被拒", true);

  await env.cleanup();
  clearTimeout(watchdog);
  console.log("\n通過 " + pass + " / 失敗 " + fail);
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail }));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

/* Firebase Emulator 整合測試：只連本機 demo 專案，禁止正式 Firebase。
   驗證雙帳號隔離、同步、方案增刪改、刪除不復活、目錄排序、Rules 權限。 */
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs } = require('firebase/firestore');

let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; console.log('ok -', name); } else { fail++; console.log('FAIL -', name); } }

(async () => {
  const rules = fs.readFileSync(path.join(__dirname, 'firestore.rules'), 'utf8');
  const env = await initializeTestEnvironment({
    projectId: 'demo-yinian-test',
    firestore: { rules, host: '127.0.0.1', port: 18080 },
  });
  await env.clearFirestore();
  const alice = env.authenticatedContext('alice-uid', { email: 'alice@example.test', email_verified: true }).firestore();
  const bob = env.authenticatedContext('bob-uid', { email: 'bob@example.test', email_verified: true }).firestore();
  const admin = env.authenticatedContext('admin-uid', { email: 'jerry10655156@gmail.com', email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();

  // 雙帳號隔離
  await assertSucceeds(setDoc(doc(alice, 'users-test/alice-uid'), { testPresets: [{ id: 'p1', name: 'A' }], testMenuOrder: ['xinghen', 'shuaguai'] }));
  t('alice 寫自己文件', true);
  await assertFails(getDoc(doc(bob, 'users-test/alice-uid'))); t('bob 讀不到 alice', true);
  await assertFails(setDoc(doc(bob, 'users-test/alice-uid'), { x: 1 })); t('bob 寫不了 alice', true);
  await assertFails(getDoc(doc(anon, 'users-test/alice-uid'))); t('未登入讀不到使用者文件', true);

  // 同步：同帳號第二裝置（同 UID 新 context）讀到方案與排序
  const alice2 = env.authenticatedContext('alice-uid', { email: 'alice@example.test', email_verified: true }).firestore();
  const snap = await getDoc(doc(alice2, 'users-test/alice-uid'));
  t('第二裝置同步方案', snap.data().testPresets[0].name === 'A');
  t('第二裝置同步目錄排序', JSON.stringify(snap.data().testMenuOrder) === '["xinghen","shuaguai"]');

  // 方案修改/刪除 + 刪除紀錄不復活
  await updateDoc(doc(alice, 'users-test/alice-uid'), { testPresets: [], testDeletedPresets: [{ id: 'p1', deleted_at: 1 }] });
  const snap2 = await getDoc(doc(alice2, 'users-test/alice-uid'));
  t('刪除後方案為空且有刪除紀錄', snap2.data().testPresets.length === 0 && snap2.data().testDeletedPresets[0].id === 'p1');

  // 公告：公開讀、僅管理員寫
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'public/announcement-test'), { text: 'hi', updatedAt: 1 });
  });
  await assertSucceeds(getDoc(doc(anon, 'public/announcement-test'))); t('公告公開讀', true);
  await assertFails(setDoc(doc(alice, 'public/announcement-test'), { text: 'hack' })); t('非管理員寫公告被拒', true);
  await assertSucceeds(setDoc(doc(admin, 'public/announcement-test'), { text: 'ok', updatedAt: 2 })); t('管理員寫公告', true);

  // 分享：公開 get、不可 list、僅擁有者改刪
  await assertSucceeds(setDoc(doc(alice, 'shares-test/abc123'), { settings: { a: 1 }, ownerUid: 'alice-uid', createdAt: 1 }));
  await assertSucceeds(getDoc(doc(anon, 'shares-test/abc123'))); t('分享未登入可讀', true);
  await assertFails(getDocs(collection(anon, 'shares-test'))); t('分享不可列舉', true);
  await assertFails(updateDoc(doc(bob, 'shares-test/abc123'), { settings: { a: 2 }, ownerUid: 'alice-uid', createdAt: 1 })); t('非擁有者改分享被拒', true);
  await assertFails(setDoc(doc(alice, 'shares-test/bad'), { settings: {}, ownerUid: 'alice-uid', createdAt: 1, extra: 1 })); t('分享多餘欄位被拒', true);

  // 回饋：登入可送、本人/管理員可讀、他人不可
  await assertSucceeds(setDoc(doc(alice, 'feedback-test/f1'), { text: 'hello', createdAt: 1, email: 'alice@example.test' }));
  await assertFails(getDoc(doc(bob, 'feedback-test/f1'))); t('他人讀回饋被拒', true);
  await assertSucceeds(getDoc(doc(admin, 'feedback-test/f1'))); t('管理員讀回饋', true);
  await assertFails(deleteDoc(doc(alice, 'feedback-test/f1'))); t('非管理員刪回饋被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback-test/f2'), { text: 'x', createdAt: 'now', email: 'alice@example.test' })); t('回饋 createdAt 非 number 被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback-test/f3'), { text: 'x', email: 'alice@example.test' })); t('回饋缺 createdAt 被拒', true);


  // v24 權限矩陣
  const unverified = env.authenticatedContext('u-uid', { email: 'u@example.test', email_verified: false }).firestore();
  const adminUnverified = env.authenticatedContext('au-uid', { email: 'jerry10655156@gmail.com', email_verified: false }).firestore();
  await assertFails(setDoc(doc(anon, 'feedback-test/x1'), { text:'x', createdAt:1, email:'a@b.c' })); t('未登入送回報被拒', true);
  await assertFails(setDoc(doc(unverified, 'feedback-test/x2'), { text:'x', createdAt:1, email:'u@example.test' })); t('未驗證email送回報被拒', true);
  await assertFails(getDoc(doc(anon, 'feedback-test/f1'))); t('未登入讀回報被拒', true);
  await assertSucceeds(getDoc(doc(alice, 'feedback-test/f1'))); t('本人讀自己回報', true);
  await assertFails(updateDoc(doc(alice, 'feedback-test/f1'), { status:'已結案' })); t('一般使用者改狀態被拒', true);
  await assertFails(updateDoc(doc(adminUnverified, 'feedback-test/f1'), { status:'已結案' })); t('未驗證管理員改狀態被拒', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback-test/f1'), { status:'處理中', fixVersion:'v24', handledAt:2 })); t('管理員改允許欄位', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/f1'), { text:'tamper' })); t('管理員改原文被拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/f1'), { email:'evil@example.test' })); t('管理員改所有者被拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/f1'), { status:'亂填' })); t('管理員狀態列舉外被拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/f1'), { adminNote:'secret' })); t('備註寫主文件被拒', true);
  await assertSucceeds(setDoc(doc(admin, 'feedback-test/f1/admin/private'), { adminNote:'secret', updatedAt:3 })); t('管理員寫私人備註子集合', true);
  await assertFails(getDoc(doc(alice, 'feedback-test/f1/admin/private'))); t('回報者讀不到私人備註', true);
  await assertFails(getDoc(doc(bob, 'feedback-test/f1/admin/private'))); t('其他帳號讀不到私人備註', true);
  await assertFails(getDoc(doc(anon, 'feedback-test/f1/admin/private'))); t('未登入讀不到私人備註', true);

  await env.cleanup();
  console.log(`\n通過 ${pass} / 失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

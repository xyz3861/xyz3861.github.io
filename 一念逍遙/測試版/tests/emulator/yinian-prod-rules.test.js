'use strict';
/* 正式版 Rules（線上原文＋members 一段）：新段落該擋的擋、該放的放；原有集合在加之前與加之後結果相同。全是模擬器假資料。 */
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs, getCountFromServer, serverTimestamp, Timestamp } = require('firebase/firestore');
const fs = require('fs'), path = require('path');
const P = 'demo-yinian-prod', OWNER = 'jerry10655156@gmail.com', fails = []; let pass = 0;
const check = async (fn, name, p) => { try { await fn(p); pass++; } catch (e) { fails.push(name + '：' + (e.message || e)); } };
const ok = (n, p) => check(assertSucceeds, n, p), no = (n, p) => check(assertFails, n, p);
async function open(file) {
  const env = await initializeTestEnvironment({ projectId: P, firestore: { rules: fs.readFileSync(path.join(__dirname, file), 'utf8'), host: '127.0.0.1', port: 18080 } });
  await env.clearFirestore();
  const as = (uid, email, verified = true) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
  return { env, alice: as('alice', 'alice@example.test'), bob: as('bob', 'bob@example.test'), carol: as('carol', 'carol@example.test'), admin: as('admin', OWNER), fake: as('fake', OWNER, false), guest: env.unauthenticatedContext().firestore() };
}
/* 原有集合：兩份 Rules 跑同一張表 */
async function unchanged(label, file) {
  const { env, alice, bob, admin, fake, guest } = await open(file), L = (n) => label + ' ' + n;
  const share = { settings: { a: 1 }, ownerUid: 'alice', createdAt: 1 };
  await ok(L('玩家存自己的方案'), setDoc(doc(alice, 'users/alice'), { a: 1 })); await ok(L('玩家讀自己的方案'), getDoc(doc(alice, 'users/alice')));
  await no(L('別人讀'), getDoc(doc(bob, 'users/alice'))); await no(L('別人寫'), setDoc(doc(bob, 'users/alice'), { a: 2 })); await no(L('訪客讀'), getDoc(doc(guest, 'users/alice'))); await no(L('管理員讀玩家方案'), getDoc(doc(admin, 'users/alice'))); await no(L('列出玩家'), getDocs(collection(admin, 'users')));
  await ok(L('管理員發公告'), setDoc(doc(admin, 'public/announcement'), { t: 'x' })); await ok(L('訪客看公告'), getDoc(doc(guest, 'public/announcement'))); await no(L('玩家發公告'), setDoc(doc(alice, 'public/announcement'), { t: 'y' })); await no(L('假管理員發公告'), setDoc(doc(fake, 'public/announcement'), { t: 'y' }));
  await ok(L('建立分享'), setDoc(doc(alice, 'shares/s1'), share)); await ok(L('訪客開分享'), getDoc(doc(guest, 'shares/s1'))); await no(L('列出分享'), getDocs(collection(alice, 'shares'))); await no(L('改別人的分享'), updateDoc(doc(bob, 'shares/s1'), { settings: {} })); await no(L('刪別人的分享'), deleteDoc(doc(bob, 'shares/s1'))); await ok(L('刪自己的分享'), deleteDoc(doc(alice, 'shares/s1')));
  await ok(L('送出回報'), setDoc(doc(alice, 'feedback/f1'), { text: '回報', createdAt: 1, email: 'alice@example.test', sortAt: serverTimestamp(), messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false }));
  await ok(L('本人看回報'), getDoc(doc(alice, 'feedback/f1'))); await ok(L('管理員看回報'), getDoc(doc(admin, 'feedback/f1'))); await no(L('別人看回報'), getDoc(doc(bob, 'feedback/f1'))); await ok(L('管理員私人備註'), setDoc(doc(admin, 'feedback/f1/admin/private'), { adminNote: 'n', updatedAt: 1 })); await no(L('玩家看私人備註'), getDoc(doc(alice, 'feedback/f1/admin/private')));
  await no(L('沒列出的集合'), setDoc(doc(admin, 'other/x'), { a: 1 })); await no(L('正式版沒有 members-test'), setDoc(doc(alice, 'members-test/alice'), { firstAt: serverTimestamp() }));
  await env.cleanup();
}
async function members() {
  const { env, alice, bob, carol, admin, fake, guest } = await open('firestore.rules.yinian-prod');
  const mine = (db, uid) => doc(db, 'members/' + uid), all = (db) => collection(db, 'members'), now = () => ({ firstAt: serverTimestamp() });
  await ok('本人查自己記過沒', getDoc(mine(alice, 'alice'))); await ok('本人建立', setDoc(mine(alice, 'alice'), now())); await ok('另一人建立', setDoc(mine(bob, 'bob'), now()));
  await no('重複建立', setDoc(mine(alice, 'alice'), now())); await no('刪自己那筆', deleteDoc(mine(alice, 'alice'))); await no('替別人建立', setDoc(mine(alice, 'carol'), now())); await no('訪客建立', setDoc(mine(guest, 'guest'), now()));
  await no('多帶信箱', setDoc(mine(carol, 'carol'), Object.assign({ email: 'x' }, now()))); await no('自己填時間', setDoc(mine(carol, 'carol'), { firstAt: Timestamp.fromMillis(1) })); await no('空白資料', setDoc(mine(carol, 'carol'), {}));
  await no('讀別人那筆', getDoc(mine(alice, 'bob'))); await no('玩家列名單', getDocs(all(alice))); await no('玩家查總數', getCountFromServer(all(alice))); await no('假管理員查總數', getCountFromServer(all(fake))); await no('訪客查總數', getCountFromServer(all(guest)));
  await no('管理員刪除', deleteDoc(mine(admin, 'bob')));
  await ok('管理員查總數為 2', getCountFromServer(all(admin)).then((s) => { if (s.data().count !== 2) throw new Error('總數 ' + s.data().count); }));
  await env.cleanup();
}
(async () => {
  await unchanged('加之前', 'firestore.rules.yinian-prod-live'); await unchanged('加之後', 'firestore.rules.yinian-prod'); await members();
  const total = pass + fails.length;
  console.log(`yinian-prod Rules：${pass} passed, ${fails.length} failed`); fails.forEach((f) => console.log('FAIL - ' + f));
  process.exit(fails.length || total !== 67 ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

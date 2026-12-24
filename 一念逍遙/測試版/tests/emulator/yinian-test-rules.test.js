/* yinian-test（測試版專用 Project）Rules：只連本機 demo 專案。
   對話／回報的細部行為由 dialogue-rules.test.js 以同一份 Rules 再跑一次；這裡驗證本人隔離、公告、分享與「正式版集合一律拒絕」。 */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs } = require('firebase/firestore');
let pass = 0; const fails = [];
async function ok(name, p) { try { await assertSucceeds(p); pass++; } catch (e) { fails.push(name + '（應允許）'); } }
async function no(name, p) { try { await assertFails(p); pass++; } catch (e) { fails.push(name + '（應拒絕）'); } }
(async () => {
  const rules = fs.readFileSync(path.join(__dirname, 'firestore.rules.yinian-test'), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-yinian-test', firestore: { rules, host: '127.0.0.1', port: 18080 } });
  await env.clearFirestore();
  const as = (uid, email, v) => env.authenticatedContext(uid, { email, email_verified: v !== false }).firestore();
  const alice = as('alice', 'alice@example.test'), bob = as('bob', 'bob@example.test'), admin = as('admin', 'jerry10655156@gmail.com');
  const fake = as('fake', 'jerry10655156@gmail.com', false), guest = env.unauthenticatedContext().firestore();
  await env.withSecurityRulesDisabled(async (c) => { const all = c.firestore(); for (const p of ['users/alice', 'public/announcement', 'shares/s1', 'feedback/f1', 'users-test/bob', 'public/announcement-test', 'anything/x'])
    await setDoc(doc(all, p), { text: 'x', email: 'alice@example.test', ownerUid: 'alice' }); });
  await ok('本人寫自己的方案', setDoc(doc(alice, 'users-test/alice'), { testPresets: [] }, { merge: true })); await ok('本人讀自己的方案', getDoc(doc(alice, 'users-test/alice')));
  await no('讀別人的方案', getDoc(doc(alice, 'users-test/bob'))); await no('寫別人的方案', setDoc(doc(alice, 'users-test/bob'), { a: 1 })); await no('刪別人的方案', deleteDoc(doc(alice, 'users-test/bob')));
  await no('管理員讀玩家方案', getDoc(doc(admin, 'users-test/bob'))); await no('列出全部玩家', getDocs(collection(alice, 'users-test'))); await no('訪客讀方案', getDoc(doc(guest, 'users-test/bob'))); await no('訪客寫方案', setDoc(doc(guest, 'users-test/guest'), { a: 1 }));
  await ok('訪客讀公告', getDoc(doc(guest, 'public/announcement-test'))); await ok('管理員寫公告', setDoc(doc(admin, 'public/announcement-test'), { text: '嗨', updatedAt: 1 }));
  await no('玩家寫公告', setDoc(doc(alice, 'public/announcement-test'), { text: '壞' })); await no('信箱未驗證的假管理員寫公告', setDoc(doc(fake, 'public/announcement-test'), { text: '壞' })); await no('其他 public 文件', getDoc(doc(guest, 'public/other')));
  const share = { settings: { a: 1 }, ownerUid: 'alice', createdAt: 1 };
  await ok('建立自己的分享', setDoc(doc(alice, 'shares-test/abcd'), share)); await ok('訪客用代碼讀分享', getDoc(doc(guest, 'shares-test/abcd'))); await no('列出分享', getDocs(collection(alice, 'shares-test')));
  await no('冒名建立分享', setDoc(doc(bob, 'shares-test/efgh'), share)); await no('改別人的分享', updateDoc(doc(bob, 'shares-test/abcd'), { settings: {} })); await no('分享多帶欄位', setDoc(doc(alice, 'shares-test/ijkl'), Object.assign({ x: 1 }, share)));
  for (const [who, db] of [['本人', alice], ['管理員', admin], ['訪客', guest]]) for (const p of ['users/alice', 'public/announcement', 'shares/s1', 'feedback/f1', 'anything/x']) {
    await no(who + '讀正式版或未列路徑 ' + p, getDoc(doc(db, p))); await no(who + '寫正式版或未列路徑 ' + p, setDoc(doc(db, p), { a: 1 }));
  }
  await env.cleanup();
  const total = pass + fails.length; console.log('yinian-test Rules：' + pass + ' passed, ' + fails.length + ' failed'); fails.forEach((f) => console.log('FAIL - ' + f));
  if (fails.length || total !== 50) { if (total !== 50) console.log('斷言數量不對：' + total); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });

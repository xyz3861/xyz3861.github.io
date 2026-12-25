/* yinian-test（測試版專用 Project）Rules：只連本機 demo 專案。
   對話／回報的細部行為由 dialogue-rules.test.js 以同一份 Rules 再跑一次；這裡驗證本人隔離、公告、分享與「正式版集合一律拒絕」。 */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs, getCountFromServer, serverTimestamp, Timestamp, writeBatch, deleteField } = require('firebase/firestore');
let pass = 0; const fails = [];
async function ok(name, p) { try { await assertSucceeds(p); pass++; } catch (e) { fails.push(name + '（應允許）'); } }
async function no(name, p) { try { await assertFails(p); pass++; } catch (e) { fails.push(name + '（應拒絕）'); } }
/* 標記已讀：validMarkRead 改寫後，要和原本的寫法（草案）允許、拒絕完全相同，所以兩份 Rules 跑同一張表 */
async function markReadTable(label, file) {
  const env = await initializeTestEnvironment({ projectId: 'demo-yinian-test', firestore: { rules: fs.readFileSync(path.join(__dirname, file), 'utf8'), host: '127.0.0.1', port: 18080 } });
  const as = (uid, email) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
  const people = { user: as('alice', 'alice@example.test'), admin: as('admin', 'jerry10655156@gmail.com'), other: as('bob', 'bob@example.test') };
  const rows = [
    ['玩家讀完歸零', 'user', 'user', 3, { userUnreadCount: 0 }, true], ['管理員讀完歸零', 'admin', 'admin', 3, { adminUnreadCount: 0 }, true],
    ['玩家清管理員的未讀', 'user', 'user', 3, { adminUnreadCount: 0 }, false], ['管理員清玩家的未讀', 'admin', 'admin', 3, { userUnreadCount: 0 }, false],
    ['玩家兩個一起清', 'user', 'user', 3, { userUnreadCount: 0, adminUnreadCount: 0 }, false], ['管理員兩個一起清', 'admin', 'admin', 3, { userUnreadCount: 0, adminUnreadCount: 0 }, false],
    ['玩家改成 1', 'user', 'user', 3, { userUnreadCount: 1 }, false], ['管理員改成 1', 'admin', 'admin', 3, { adminUnreadCount: 1 }, false],
    ['玩家改成負一', 'user', 'user', 3, { userUnreadCount: -1 }, false], ['玩家刪掉欄位', 'user', 'user', 3, { userUnreadCount: deleteField() }, false],
    ['玩家還沒讀到最新', 'user', 'user', 2, { userUnreadCount: 0 }, false], ['管理員還沒讀到最新', 'admin', 'admin', 2, { adminUnreadCount: 0 }, false],
    ['玩家夾帶改內容', 'user', 'user', 3, { userUnreadCount: 0, text: '改' }, false], ['管理員夾帶改內容', 'admin', 'admin', 3, { adminUnreadCount: 0, text: '改' }, false],
    ['別人替他標已讀', 'other', 'user', 3, { userUnreadCount: 0 }, false], ['刪除中的回報', 'user', 'user', 3, { userUnreadCount: 0 }, false, { deleting: true }],
    ['沒寫已讀進度就歸零', 'user', null, 0, { userUnreadCount: 0 }, false],
  ];
  for (const [name, who, party, seq, change, allow, extra] of rows) {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'feedback-test/m1'), Object.assign({ text: '原文', createdAt: 1, email: 'alice@example.test', sortAt: Timestamp.fromMillis(1), status: '處理中', messageSeq: 3, userUnreadCount: 2, adminUnreadCount: 4, statusSeq: 0, userStatusUnread: false }, extra || {})));
    const db = people[who], b = writeBatch(db);
    if (party) b.set(doc(db, 'feedback-test/m1/reads/' + party), { lastReadSeq: seq, updatedAt: serverTimestamp(), uid: { user: 'alice', admin: 'admin', other: 'bob' }[who] });
    b.update(doc(db, 'feedback-test/m1'), change);
    await (allow ? ok : no)(label + ' 標記已讀：' + name, b.commit());
  }
  await env.cleanup();
}
(async () => {
  await markReadTable('原寫法', 'firestore-dialogue.rules.draft'); await markReadTable('新寫法', 'firestore.rules.yinian-test');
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
  /* 登入過的人數：只能替自己建立一筆伺服器時間，不能改刪；只有管理員能查總數 */
  const mine = (db, uid) => doc(db, 'members-test/' + uid), now = () => ({ firstAt: serverTimestamp() });
  await ok('本人查自己記過沒', getDoc(mine(alice, 'alice'))); await ok('本人建立自己那筆', setDoc(mine(alice, 'alice'), now())); await ok('另一人建立', setDoc(mine(bob, 'bob'), now()));
  await no('重複建立（等於修改）', setDoc(mine(alice, 'alice'), now())); await no('刪掉自己那筆', deleteDoc(mine(alice, 'alice'))); await no('替別人建立', setDoc(mine(alice, 'carol'), now())); await no('訪客建立', setDoc(mine(guest, 'guest'), now()));
  const carol = as('carol', 'carol@example.test');
  await no('多帶信箱', setDoc(mine(carol, 'carol'), Object.assign({ email: 'x' }, now()))); await no('自己填時間', setDoc(mine(carol, 'carol'), { firstAt: Timestamp.fromMillis(1) })); await no('空白資料', setDoc(mine(carol, 'carol'), {}));
  await no('讀別人那筆', getDoc(mine(alice, 'bob'))); await no('玩家列出名單', getDocs(collection(alice, 'members-test'))); await no('玩家查總數', getCountFromServer(collection(alice, 'members-test'))); await no('假管理員查總數', getCountFromServer(collection(fake, 'members-test'))); await no('訪客查總數', getCountFromServer(collection(guest, 'members-test')));
  await ok('管理員查總數', getCountFromServer(collection(admin, 'members-test'))); await no('管理員刪除', deleteDoc(mine(admin, 'bob')));
  /* 網站實際用的查詢網址，照樣跑一次 */
  const rest = async (email) => { const b = (x) => Buffer.from(JSON.stringify(x)).toString('base64url'), t = Math.floor(Date.now() / 1000), P = 'demo-yinian-test';
    const token = b({ alg: 'none', typ: 'JWT' }) + '.' + b({ sub: 'r1', user_id: 'r1', email, email_verified: true, iat: t, exp: t + 3600, auth_time: t, aud: P, iss: 'https://securetoken.google.com/' + P, firebase: { sign_in_provider: 'google.com', identities: {} } }) + '.';
    const r = await fetch('http://127.0.0.1:18080/v1/projects/' + P + '/databases/(default)/documents:runAggregationQuery', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: 'members-test' }] }, aggregations: [{ alias: 'n', count: {} }] } }) });
    return { status: r.status, body: await r.json() }; };
  const good = await rest('jerry10655156@gmail.com'), bad = await rest('alice@example.test');
  const n = [].concat(good.body).filter((x) => x.result).map((x) => x.result.aggregateFields.n.integerValue)[0];
  if (good.status === 200 && Number(n) === 2) pass++; else fails.push('網址查總數應為 2：' + JSON.stringify(good));
  if (bad.status === 403) pass++; else fails.push('玩家用網址查總數應為 403：' + JSON.stringify(bad));
  await env.cleanup();
  const total = pass + fails.length; console.log('yinian-test Rules：' + pass + ' passed, ' + fails.length + ' failed'); fails.forEach((f) => console.log('FAIL - ' + f));
  if (fails.length || total !== 103) { if (total !== 103) console.log('斷言數量不對：' + total); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });

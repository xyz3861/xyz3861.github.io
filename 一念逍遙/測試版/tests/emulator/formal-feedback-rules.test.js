/* 正式 feedback Rules 草案 Emulator 行為測試（離線候選，未部署）：
   只連本機 demo 專案（demo-formal-feedback），無真實憑證、不連線上 Firebase。
   涵蓋離線方案 §8.2 案例 1–11、13、14、16（Rules 層）、18（deleting 寫入全拒）；
   案例 12、15、17、19–24 為遷移腳本層、25–27 為前端流程層，不在本檔
   （對照見 ../Rules差異對照表.md 與 ../驗證紀錄.md），不得以本檔通過宣稱該等案例通過。
   三階段：正式候選 → 正式凍結版 → 解凍（正式候選）本人讀取恢復。
   執行（CI 串接方式見 ../驗證紀錄.md）：
     node emulator/formal-feedback-preflight.js && \
     firebase emulators:exec --config emulator/firebase-formal.json \
       --project demo-formal-feedback --only firestore,auth \
       "node emulator/formal-feedback-rules.test.js"
   （工作目錄為 tests/ 或交付包 rules/；測試、兩份 Rules 草案、
   firebase-formal.json、preflight 同在 emulator/ 目錄，與 CI 最終
   配置 tests/emulator/ 一致，路徑皆以 __dirname 相對解析。）
   需 @firebase/rules-unit-testing 與 firebase 可解析（NODE_PATH 或 node_modules）。 */
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp,
  deleteField, collection, getDocs, query, where, Timestamp } = require('firebase/firestore');

let pass = 0, fail = 0;
const EXPECTED_TOTAL = 125; // 直接斷言 99 + denied 26，逐項清單見斷言數量核對報告
// 逾時守衛：任一 await 卡住（如環境初始化失敗後連線未釋放）不得讓 CI
// 掛到 Job timeout；逾時印 JSON 並以非零退出（不計入 125 項斷言）。
const watchdog = setTimeout(() => {
  console.error('FAIL - 測試逾時守衛觸發（180s），強制退出');
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail, expectedTotal: EXPECTED_TOTAL }));
  process.exit(1);
}, 180000);
const envs = []; // 三階段環境全部保留至結尾統一 cleanup（見下方說明）
function t(name, cond) { if (cond) { pass++; console.log('ok -', name); } else { fail++; console.log('FAIL -', name); } }
async function denied(promise, name) {
  try { await promise; } catch (e) {
    if (e && e.code === 'permission-denied') { t(name, true); return; }
    throw e;
  }
  t(name, false);
}
const nine = (email) => ({ text: '回報', createdAt: 1000, email, sortAt: serverTimestamp(),
  messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false });

(async () => {
  // 執行前路徑及雜湊檢查：同目錄檔案存在且 SHA-256 符合鎖定值才繼續，
  // 任一不符即 throw 停止（不計入 125 項行為斷言）。
  const LOCKED = {
    'firestore.rules.formal-candidate': '1742897760382a06721402c19c208b0cd8b26d2d11e99883eb3c86a607a554de',
    'firestore.rules.formal-maintenance-candidate': '75f2c667032f126189e90aa7ae7779143f7417be22445e2727621c145e4e97f1',
  };
  for (const [name, locked] of Object.entries(LOCKED)) {
    const p = path.join(__dirname, name);
    if (!fs.existsSync(p)) throw new Error('執行前檢查失敗：找不到 ' + p);
    const actual = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    if (actual !== locked) throw new Error(`執行前檢查失敗：${name} SHA-256 ${actual} != 鎖定值 ${locked}`);
  }
  const formalRules = fs.readFileSync(path.join(__dirname, 'firestore.rules.formal-candidate'), 'utf8');
  const maintRules = fs.readFileSync(path.join(__dirname, 'firestore.rules.formal-maintenance-candidate'), 'utf8');
  const env = await initializeTestEnvironment({
    projectId: 'demo-formal-feedback',
    firestore: { rules: formalRules, host: '127.0.0.1', port: 18280 },
  });
  envs.push(env);
  await env.clearFirestore();
  const alice = env.authenticatedContext('alice-uid', { email: 'alice@example.test', email_verified: true }).firestore();
  const bob = env.authenticatedContext('bob-uid', { email: 'bob@example.test', email_verified: true }).firestore();
  const admin = env.authenticatedContext('admin-uid', { email: 'jerry10655156@gmail.com', email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const eve = env.authenticatedContext('eve-uid', { email: 'alice@example.test', email_verified: false }).firestore();

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'feedback/legacy'), { text: '舊回報', createdAt: 1000, email: 'alice@example.test', reply: '舊回覆', replyAt: 2000, adminNote: '殘留私人備註' });
    await setDoc(doc(db, 'feedback/old1'), { text: '舊', createdAt: 1000, email: 'alice@example.test', reply: '舊回覆', replyAt: 2000 });
    await setDoc(doc(db, 'feedback-test-deleted/shared1'), { deletedAt: new Date(1) });
    await setDoc(doc(db, 'feedback-deleted/shared2'), { deletedAt: new Date(1) });
    await setDoc(doc(db, 'public/announcement'), { text: '公告', updatedAt: 1 });
  });

  // 案例1：九欄位建立與逐項拒絕；案例2：舊三欄位被拒
  await assertSucceeds(setDoc(doc(alice, 'feedback/new1'), nine('alice@example.test'))); t('案例1 九欄位建立成功', true);
  const missing = nine('alice@example.test'); delete missing.statusSeq;
  await assertFails(setDoc(doc(alice, 'feedback/bad1'), missing)); t('案例1 缺欄位被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/bad2'), { ...nine('alice@example.test'), extra: 1 })); t('案例1 多欄位被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/bad3'), { ...nine('alice@example.test'), messageSeq: 1 })); t('案例1 messageSeq 初值錯誤被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/bad4'), { ...nine('alice@example.test'), adminUnreadCount: 0 })); t('案例1 adminUnreadCount 初值錯誤被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/bad5'), { ...nine('alice@example.test'), sortAt: Timestamp.fromMillis(123) })); t('案例1 sortAt 非 request.time 被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/bad6'), nine('bob@example.test'))); t('案例1 email 非本人被拒', true);
  await assertFails(setDoc(doc(eve, 'feedback/bad7'), nine('alice@example.test'))); t('案例1 未驗證 Email 被拒', true);
  await assertFails(setDoc(doc(anon, 'feedback/bad8'), nine('alice@example.test'))); t('案例1 未登入被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/bad9'), { text: 'x', createdAt: 1, email: 'alice@example.test' })); t('案例2 舊三欄位建立被拒', true);

  // 案例10：雙區塊並存、墓碑不串集合
  await assertSucceeds(setDoc(doc(alice, 'feedback/shared1'), nine('alice@example.test'))); t('案例10 僅測試墓碑存在時正式建立仍可', true);
  await assertSucceeds(setDoc(doc(alice, 'feedback-test/shared2'), nine('alice@example.test'))); t('案例10 僅正式墓碑存在時測試建立仍可', true);
  await assertFails(setDoc(doc(alice, 'feedback/shared2'), nine('alice@example.test'))); t('案例10 正式墓碑存在時正式建立被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback-test/shared1'), nine('alice@example.test'))); t('案例10 測試墓碑存在時測試建立被拒', true);
  await assertSucceeds(setDoc(doc(alice, 'feedback-test/new1'), nine('alice@example.test'))); t('案例10 測試集合獨立建立成功', true);

  // 案例3：主文件讀取隔離（本人/他人/管理員/未登入，query all-or-nothing）
  t('案例3 本人 get 成功', (await getDoc(doc(alice, 'feedback/new1'))).exists());
  t('案例3 本人 list 自己回報成功', (await getDocs(query(collection(alice, 'feedback'), where('email', '==', 'alice@example.test')))).size >= 3);
  await denied(getDoc(doc(bob, 'feedback/new1')), '案例3 他人 get permission-denied');
  await denied(getDocs(query(collection(bob, 'feedback'), where('email', '==', 'alice@example.test'))), '案例3 他人 query 他人回報整批 permission-denied');
  await denied(getDocs(collection(bob, 'feedback')), '案例3 他人無條件 list permission-denied');
  t('案例3 管理員 get/list 成功', (await getDoc(doc(admin, 'feedback/new1'))).exists() && (await getDocs(collection(admin, 'feedback'))).size >= 3);
  await denied(getDoc(doc(anon, 'feedback/new1')), '案例3 未登入 get permission-denied');
  await denied(getDoc(doc(eve, 'feedback/new1')), '案例3 未驗證 Email get permission-denied');

  // 案例5/16：舊 adminNote 遷移隔離、主文件禁止再寫、回填與舊 reply 受限
  const mig = writeBatch(admin);
  mig.set(doc(admin, 'feedback/legacy/admin/private'), { adminNote: '殘留私人備註', updatedAt: 2 });
  mig.update(doc(admin, 'feedback/legacy'), { adminNote: deleteField() });
  await assertSucceeds(mig.commit()); t('案例16 舊 adminNote 遷移批次成功', true);
  t('案例16 遷移後本人讀主文件無 adminNote', !('adminNote' in (await getDoc(doc(alice, 'feedback/legacy'))).data()));
  await denied(getDoc(doc(alice, 'feedback/legacy/admin/private')), '案例8/16 本人讀私人備註 permission-denied');
  await denied(getDoc(doc(bob, 'feedback/legacy/admin/private')), '案例8 他人讀私人備註 permission-denied');
  await denied(getDoc(doc(anon, 'feedback/legacy/admin/private')), '案例8 未登入讀私人備註 permission-denied');
  t('案例8 管理員讀私人備註成功', (await getDoc(doc(admin, 'feedback/legacy/admin/private'))).exists());
  await assertFails(updateDoc(doc(admin, 'feedback/legacy'), { adminNote: 'new' })); t('案例5/16 禁止寫 adminNote 主文件', true);
  await assertFails(setDoc(doc(admin, 'feedback/legacy/admin/private'), { adminNote: 'x'.repeat(1001), updatedAt: 3 })); t('案例8 adminNote >1000 被拒', true);
  await assertFails(setDoc(doc(admin, 'feedback/nope/admin/private'), { adminNote: 'x', updatedAt: 3 })); t('案例8 父文件不存在建私人備註被拒', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback/old1'), { sortAt: Timestamp.fromMillis(1000), messageSeq: 0, userUnreadCount: 1, adminUnreadCount: 0, statusSeq: 0, userStatusUnread: false })); t('案例5 舊筆回填補缺失成功', true);
  await assertFails(updateDoc(doc(admin, 'feedback/old1'), { sortAt: Timestamp.fromMillis(9999) })); t('案例5 回填後改 sortAt 被拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback/old1'), { reply: '覆寫' })); t('案例5 已有 reply 不可改寫', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback/old1'), { reply: deleteField() })); t('案例5 已有 reply 可刪除', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback/old1'), { reply: '補回覆' })); t('案例5 無 reply 且 messageSeq=0 可新增 reply', true);

  // 案例6/13：messages 同批次彙總、未讀遞增、冪等重試、他人隔離
  async function sendMsg(db, coll, id, role, uid, clientId, seq, userUnread, adminUnread, extra) {
    const b = writeBatch(db);
    b.set(doc(db, coll + '/' + id + '/messages/' + clientId),
      { role, senderUid: uid, text: '訊息', createdAt: serverTimestamp(), seq });
    b.update(doc(db, coll + '/' + id), Object.assign({
      messageSeq: seq, lastMessageId: clientId, lastMessageAt: serverTimestamp(),
      lastSenderRole: role, userUnreadCount: userUnread, adminUnreadCount: adminUnread,
      sortAt: serverTimestamp(),
    }, extra || {}));
    return b.commit();
  }
  await assertSucceeds(sendMsg(admin, 'feedback', 'new1', 'admin', 'admin-uid', 'm1', 1, 1, 1)); t('案例6 管理員送訊息同批次成功', true);
  await assertFails(sendMsg(alice, 'feedback', 'new1', 'user', 'alice-uid', 'm2bad', 2, 0, 2)); t('案例6 送訊息偷歸零自己未讀被拒', true);
  await assertSucceeds(sendMsg(alice, 'feedback', 'new1', 'user', 'alice-uid', 'm2', 2, 1, 2)); t('案例6 本人送訊息同批次成功', true);
  let parent = (await getDoc(doc(alice, 'feedback/new1'))).data();
  t('案例13 未讀遞增正確（user=1, admin=2）', parent.userUnreadCount === 1 && parent.adminUnreadCount === 2 && parent.messageSeq === 2);
  await assertFails(sendMsg(alice, 'feedback', 'new1', 'user', 'alice-uid', 'm2', 3, 1, 3)); t('案例6 重複 messageId 重試整批被拒', true);
  parent = (await getDoc(doc(alice, 'feedback/new1'))).data();
  t('案例6 重試未重複累加未讀', parent.adminUnreadCount === 2 && parent.messageSeq === 2);
  await assertFails(sendMsg(bob, 'feedback', 'new1', 'user', 'bob-uid', 'bob1', 3, 1, 3)); t('案例6 他人寫入他人對話被拒', true);
  await assertFails(sendMsg(alice, 'feedback', 'new1', 'admin', 'alice-uid', 'fake1', 3, 2, 2)); t('案例6 本人冒充管理員訊息被拒', true);
  await denied(getDoc(doc(bob, 'feedback/new1/messages/m1')), '案例6 他人 get 訊息 permission-denied');
  await denied(getDocs(collection(bob, 'feedback/new1/messages')), '案例6 他人 list 訊息 permission-denied');
  await denied(getDocs(collection(anon, 'feedback/new1/messages')), '案例6 未登入 list 訊息 permission-denied');
  await assertFails(updateDoc(doc(admin, 'feedback/new1/messages/m1'), { text: '改' })); t('案例6 訊息 update 全拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback/new1'), { reply: '晚回覆' })); t('案例5 messageSeq>0 新增 reply 被拒', true);

  // 案例4/7/13：標已讀、reads 隔離與單調性、使用者竄改拒絕
  const badMark = writeBatch(alice);
  badMark.set(doc(alice, 'feedback/new1/reads/user'), { lastReadSeq: 1, updatedAt: serverTimestamp(), uid: 'alice-uid' });
  badMark.update(doc(alice, 'feedback/new1'), { userUnreadCount: 0 });
  await assertFails(badMark.commit()); t('案例4 未讀到最新序號標已讀歸零被拒', true);
  const mark = writeBatch(alice);
  mark.set(doc(alice, 'feedback/new1/reads/user'), { lastReadSeq: 2, updatedAt: serverTimestamp(), uid: 'alice-uid' });
  mark.update(doc(alice, 'feedback/new1'), { userUnreadCount: 0 });
  await assertSucceeds(mark.commit()); t('案例4/13 標已讀到最新並歸零成功', true);
  await assertFails(setDoc(doc(alice, 'feedback/new1/reads/admin'), { lastReadSeq: 2, updatedAt: serverTimestamp(), uid: 'alice-uid' })); t('案例7 本人寫管理員 reads 被拒', true);
  await denied(getDoc(doc(alice, 'feedback/new1/reads/admin')), '案例7 本人讀管理員 reads permission-denied');
  await denied(getDoc(doc(admin, 'feedback/new1/reads/user')), '案例7 管理員讀使用者 reads permission-denied');
  await assertFails(setDoc(doc(alice, 'feedback/new1/reads/user'), { lastReadSeq: 1, updatedAt: serverTimestamp(), uid: 'alice-uid' })); t('案例7 lastReadSeq 倒退被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/new1/reads/user'), { lastReadSeq: 99, updatedAt: serverTimestamp(), uid: 'alice-uid' })); t('案例7 lastReadSeq 超過 messageSeq 被拒', true);
  await assertFails(updateDoc(doc(alice, 'feedback/new1'), { text: '竄改' })); t('案例4 本人竄改 text 被拒', true);
  await assertFails(updateDoc(doc(alice, 'feedback/new1'), { email: 'bob@example.test' })); t('案例4 本人竄改 email 被拒', true);
  await assertFails(updateDoc(doc(alice, 'feedback/new1'), { status: '已結案' })); t('案例4 本人竄改 status 被拒', true);
  await assertFails(updateDoc(doc(alice, 'feedback/new1'), { userUnreadCount: 5 })); t('案例4 本人竄改未讀計數被拒', true);
  await assertFails(updateDoc(doc(bob, 'feedback/new1'), { userUnreadCount: 0 })); t('案例4 他人 update 被拒', true);

  // 案例5/14：狀態變更原子綁定與清除提醒綁版本
  await assertFails(updateDoc(doc(admin, 'feedback/new1'), { status: '已修復' })); t('案例5 狀態變更未帶綁定欄位被拒', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback/new1'), {
    status: '已修復', statusSeq: 1, lastStatusAt: serverTimestamp(),
    userStatusUnread: true, sortAt: serverTimestamp(), handledAt: 3, fixVersion: 'vNext',
  })); t('案例5/14 狀態變更原子綁定成功', true);
  await assertFails(updateDoc(doc(alice, 'feedback/new1'), { userStatusUnread: false })); t('案例4 清除提醒未綁 statusSeq 被拒', true);
  await assertFails(updateDoc(doc(alice, 'feedback/new1'), { userStatusUnread: false, userStatusReadSeq: 0 })); t('案例14 舊 statusSeq 清除被拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback/new1'), { userStatusUnread: false })); t('案例5 管理員清使用者狀態未讀被拒', true);
  await assertSucceeds(updateDoc(doc(alice, 'feedback/new1'), { userStatusUnread: false, userStatusReadSeq: 1 })); t('案例14 本人綁所見版本清除成功', true);

  // 案例10：其餘集合行為不變（users/public/shares 抽查）
  await assertSucceeds(setDoc(doc(alice, 'users/alice-uid'), { settings: {} })); t('案例10 users 本人寫入成功', true);
  await denied(getDoc(doc(bob, 'users/alice-uid')), '案例10 users 他人讀 permission-denied');
  t('案例10 public 公告未登入可讀', (await getDoc(doc(anon, 'public/announcement'))).exists());
  await assertFails(setDoc(doc(alice, 'public/announcement'), { text: '冒充', updatedAt: 2 })); t('案例10 公告使用者不可寫', true);
  await assertSucceeds(setDoc(doc(alice, 'shares/code1'), { settings: {}, ownerUid: 'alice-uid', createdAt: 1 })); t('案例10 shares 建立成功', true);
  await denied(getDocs(collection(alice, 'shares')), '案例10 shares list permission-denied');
  t('案例10 shares get 公開', (await getDoc(doc(anon, 'shares/code1'))).exists());

  // 案例9/18：刪除墓碑全序、deleting 不可解除、deleting 中寫入全拒
  await assertSucceeds(setDoc(doc(alice, 'feedback/del2'), nine('alice@example.test'))); t('案例9 刪除驗收筆建立', true);
  await assertSucceeds(sendMsg(alice, 'feedback', 'del2', 'user', 'alice-uid', 'dm1', 1, 0, 2)); t('案例9 刪除筆訊息建立', true);
  await assertFails(deleteDoc(doc(admin, 'feedback/del2'))); t('案例9 無墓碑直接刪主文件被拒（舊流程）', true);
  await assertFails(deleteDoc(doc(admin, 'feedback/del2/messages/dm1'))); t('案例9 非 deleting 刪訊息被拒', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback/del2'), { deleting: true })); t('案例9 設定 deleting 成功', true);
  await assertFails(updateDoc(doc(admin, 'feedback/del2'), { deleting: false })); t('案例9 deleting 不可解除', true);
  await assertFails(sendMsg(alice, 'feedback', 'del2', 'user', 'alice-uid', 'dm2', 2, 0, 3)); t('案例18 deleting 中送訊息被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback/del2/reads/user'), { lastReadSeq: 1, updatedAt: serverTimestamp(), uid: 'alice-uid' })); t('案例18 deleting 中寫 reads 被拒', true);
  await assertFails(setDoc(doc(admin, 'feedback/del2/admin/private'), { adminNote: 'x', updatedAt: 9 })); t('案例18 deleting 中建私人備註被拒', true);
  await assertFails(deleteDoc(doc(admin, 'feedback/del2'))); t('案例9 未建墓碑刪主文件被拒', true);
  const clean = writeBatch(admin);
  clean.delete(doc(admin, 'feedback/del2/messages/dm1'));
  await assertSucceeds(clean.commit()); t('案例9 deleting 中清子集合成功', true);
  await assertSucceeds(setDoc(doc(admin, 'feedback-deleted/del2'), { deletedAt: serverTimestamp() })); t('案例9 建正式墓碑成功', true);
  await assertSucceeds(deleteDoc(doc(admin, 'feedback/del2'))); t('案例9 清完後刪主文件成功', true);
  await assertFails(setDoc(doc(alice, 'feedback/del2'), nine('alice@example.test'))); t('案例9 同 ID 重建被拒', true);
  await assertFails(deleteDoc(doc(admin, 'feedback-deleted/del2'))); t('案例9 墓碑不可刪', true);
  await assertFails(updateDoc(doc(admin, 'feedback-deleted/del2'), { deletedAt: serverTimestamp() })); t('案例9 墓碑不可改', true);
  await denied(getDoc(doc(alice, 'feedback-deleted/del2')), '案例9 本人讀墓碑 permission-denied');
  t('案例9 管理員讀墓碑成功', (await getDoc(doc(admin, 'feedback-deleted/del2'))).exists());
  await env.withSecurityRulesDisabled(async (ctx) => {
    // 只取得一次 Firestore 實例共用：重複 ctx.firestore() 會重複設定
    // settings 並拋 failed-precondition（#80 第 93 項後卡死根因）。
    const db = ctx.firestore();
    let orphanFree = true;
    for (const sub of ['messages', 'reads', 'admin']) {
      const snap = await getDocs(collection(db, 'feedback/del2/' + sub));
      if (!snap.empty) orphanFree = false;
    }
    t('案例9 刪除後無孤立子集合', orphanFree);
    // 凍結階段種子（共用上方 db）
    await setDoc(doc(db, 'feedback/frozen1'), { text: '凍結筆', createdAt: 1000, email: 'alice@example.test', sortAt: new Date(1000), messageSeq: 1, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false });
    await setDoc(doc(db, 'feedback/frozen1/messages/m1'), { role: 'user', senderUid: 'alice-uid', text: '訊息', createdAt: new Date(1000), seq: 1 });
    await setDoc(doc(db, 'feedback/frozen1/reads/user'), { lastReadSeq: 1, updatedAt: new Date(1000), uid: 'alice-uid' });
    await setDoc(doc(db, 'feedback/frozen1/admin/private'), { adminNote: '私人備註', updatedAt: 2 });
    await setDoc(doc(db, 'feedback/frozenLegacy'), { text: '舊筆', createdAt: 1000, email: 'alice@example.test', adminNote: '殘留私人備註' });
  });
  // 不在此 cleanup：同 projectId 環境 cleanup 後重新 initializeTestEnvironment
  // 會重用已啟動的 Firestore 實例並拋 failed-precondition（settings can no
  // longer be changed，#80 實測卡死）；比照 maintenance-rules.test.js，
  // 前一環境保留至結尾統一 cleanup，資料亦跨階段保留。

  // 案例11：正式凍結版行為
  const env2 = await initializeTestEnvironment({
    projectId: 'demo-formal-feedback',
    firestore: { rules: maintRules, host: '127.0.0.1', port: 18280 },
  });
  envs.push(env2);
  const alice2 = env2.authenticatedContext('alice-uid', { email: 'alice@example.test', email_verified: true }).firestore();
  const bob2 = env2.authenticatedContext('bob-uid', { email: 'bob@example.test', email_verified: true }).firestore();
  const admin2 = env2.authenticatedContext('admin-uid', { email: 'jerry10655156@gmail.com', email_verified: true }).firestore();
  const anon2 = env2.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(alice2, 'feedback/fnew'), nine('alice@example.test'))); t('案例11 凍結：本人新回報被拒', true);
  await assertFails(setDoc(doc(admin2, 'feedback/fnew2'), nine('jerry10655156@gmail.com'))); t('案例11 凍結：管理員新回報被拒', true);
  await assertFails(updateDoc(doc(alice2, 'feedback/frozen1'), { userUnreadCount: 0 })); t('案例11 凍結：本人更新被拒', true);
  await assertFails(updateDoc(doc(admin2, 'feedback/frozen1'), { status: '已修復' })); t('案例11 凍結：管理員更新被拒', true);
  await assertFails(deleteDoc(doc(admin2, 'feedback/frozen1'))); t('案例11 凍結：管理員刪除被拒', true);
  await assertFails(setDoc(doc(alice2, 'feedback/frozen1/messages/m2'), { role: 'user', senderUid: 'alice-uid', text: 'x', createdAt: serverTimestamp(), seq: 2 })); t('案例11 凍結：新訊息被拒', true);
  await assertFails(deleteDoc(doc(admin2, 'feedback/frozen1/messages/m1'))); t('案例11 凍結：刪訊息被拒', true);
  await assertFails(setDoc(doc(alice2, 'feedback/frozen1/reads/user'), { lastReadSeq: 1, updatedAt: serverTimestamp(), uid: 'alice-uid' })); t('案例11 凍結：reads 寫入被拒', true);
  await assertFails(setDoc(doc(admin2, 'feedback/frozen1/admin/private'), { adminNote: '改', updatedAt: 3 })); t('案例11 凍結：私人備註寫入被拒', true);
  await assertFails(setDoc(doc(admin2, 'feedback-deleted/frozen1'), { deletedAt: serverTimestamp() })); t('案例11 凍結：墓碑建立被拒', true);
  await denied(getDoc(doc(alice2, 'feedback/frozen1')), '案例11 凍結：本人 get 主文件 permission-denied');
  await denied(getDoc(doc(alice2, 'feedback/frozenLegacy')), '案例11 凍結：殘留 adminNote 舊筆本人 get 被拒（不外洩）');
  await denied(getDocs(query(collection(alice2, 'feedback'), where('email', '==', 'alice@example.test'))), '案例11 凍結：本人 list 自己回報 permission-denied');
  await denied(getDoc(doc(bob2, 'feedback/frozen1')), '案例11 凍結：他人 get permission-denied');
  await denied(getDoc(doc(anon2, 'feedback/frozen1')), '案例11 凍結：未登入 get permission-denied');
  t('案例11 凍結：管理員 get 主文件保留', (await getDoc(doc(admin2, 'feedback/frozenLegacy'))).exists());
  t('案例11 凍結：管理員 list 保留', (await getDocs(collection(admin2, 'feedback'))).size >= 3);
  t('案例11 凍結：本人 messages 讀取保留', (await getDocs(collection(alice2, 'feedback/frozen1/messages'))).size === 1);
  await denied(getDocs(collection(bob2, 'feedback/frozen1/messages')), '案例11 凍結：他人 messages list permission-denied');
  t('案例11 凍結：本人 reads 讀取保留', (await getDoc(doc(alice2, 'feedback/frozen1/reads/user'))).exists());
  await denied(getDoc(doc(bob2, 'feedback/frozen1/reads/user')), '案例11 凍結：他人 reads permission-denied');
  t('案例11 凍結：管理員私人備註讀取保留', (await getDoc(doc(admin2, 'feedback/frozen1/admin/private'))).exists());
  await denied(getDoc(doc(alice2, 'feedback/frozen1/admin/private')), '案例11 凍結：本人私人備註 permission-denied');
  t('案例11 凍結：管理員墓碑讀取保留', (await getDoc(doc(admin2, 'feedback-deleted/del2'))).exists());
  await denied(getDoc(doc(alice2, 'feedback-deleted/del2')), '案例11 凍結：本人墓碑 permission-denied');
  // D-06 不擴大範圍：測試集合與其餘正式集合不受正式凍結影響
  await assertSucceeds(setDoc(doc(alice2, 'feedback-test/ft2'), nine('alice@example.test'))); t('案例11 凍結不擴大：feedback-test 建立仍可', true);
  await assertSucceeds(setDoc(doc(admin2, 'public/announcement'), { text: '維護公告', updatedAt: 5 })); t('案例11 凍結：正式公告管理員可寫', true);
  await assertSucceeds(setDoc(doc(alice2, 'users/alice-uid'), { settings: { a: 1 } })); t('案例11 凍結：users 本人寫入不受影響', true);
  await env2.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await updateDoc(doc(db, 'feedback/frozenLegacy'), { adminNote: deleteField() });
  });
  // 同上：env2 保留至結尾統一 cleanup。

  // 案例11 解凍恢復
  const env3 = await initializeTestEnvironment({
    projectId: 'demo-formal-feedback',
    firestore: { rules: formalRules, host: '127.0.0.1', port: 18280 },
  });
  envs.push(env3);
  const alice3 = env3.authenticatedContext('alice-uid', { email: 'alice@example.test', email_verified: true }).firestore();
  const recovered = await getDoc(doc(alice3, 'feedback/frozenLegacy'));
  t('案例11 解凍：本人 get 恢復且無 adminNote', recovered.exists() && !('adminNote' in recovered.data()));
  t('案例11 解凍：本人 list 恢復', (await getDocs(query(collection(alice3, 'feedback'), where('email', '==', 'alice@example.test')))).size >= 3);
  await denied(getDoc(doc(alice3, 'feedback/frozen1/admin/private')), '案例11 解凍：私人備註本人仍 permission-denied');
  for (const e of envs.reverse()) { try { await e.cleanup(); } catch (_) { /* 結尾清理失敗不掩蓋斷言結果 */ } }
  clearTimeout(watchdog);

  const total = pass + fail;
  console.log(JSON.stringify({ total, passed: pass, failed: fail, expectedTotal: EXPECTED_TOTAL }));
  if (total !== EXPECTED_TOTAL) {
    console.error('FAIL - 斷言總數 ' + total + ' != 期望 ' + EXPECTED_TOTAL + '（覆蓋缺失，CI 失敗）');
    process.exitCode = 1;
  }
  if (fail) process.exitCode = 1;
})().catch(async (err) => {
  console.error(err);
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail, expectedTotal: EXPECTED_TOTAL }));
  for (const e of envs.reverse()) { try { await e.cleanup(); } catch (_) { /* 例外路徑清理失敗不掩蓋原錯誤 */ } }
  // 未釋放的 Firestore 連線會讓事件迴圈不退出（#80 卡死 15 分鐘）；
  // 例外路徑明確 exit 非零，不得只設 exitCode 等待自然結束。
  process.exit(1);
});

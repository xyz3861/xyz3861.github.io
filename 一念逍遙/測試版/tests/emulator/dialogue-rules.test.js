/* 雙向對話 Rules 草案 v3 Emulator 行為測試：只連本機 demo 專案，草案未部署。
   驗證補正十項中的權限面：送訊息不推進自己已讀、狀態提醒、墓碑不可解除、
   主文件刪除須先墓碑、舊 adminNote 遷移後資料層隔離、冪等重試比對。 */
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, deleteField } = require('firebase/firestore');

let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; console.log('ok -', name); } else { fail++; console.log('FAIL -', name); } }

(async () => {
  const rules = fs.readFileSync(path.join(__dirname, 'firestore-dialogue.rules.draft'), 'utf8');
  const env = await initializeTestEnvironment({
    projectId: 'demo-yinian-test',
    firestore: { rules, host: '127.0.0.1', port: 18080 },
  });
  await env.clearFirestore();
  const alice = env.authenticatedContext('alice-uid', { email: 'alice@example.test', email_verified: true }).firestore();
  const bob = env.authenticatedContext('bob-uid', { email: 'bob@example.test', email_verified: true }).firestore();
  const admin = env.authenticatedContext('admin-uid', { email: 'jerry10655156@gmail.com', email_verified: true }).firestore();

  // 種子：舊格式回報（含舊 adminNote 主文件欄位，模擬遷移前）
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'feedback-test/r1'),
      { text: '舊回報', createdAt: 1, email: 'alice@example.test', adminNote: '舊私人備註' });
  });

  // 補正3：遷移（管理員批次寫子集合 + deleteField）後，資料層隔離
  const mig = writeBatch(admin);
  mig.set(doc(admin, 'feedback-test/r1/admin/private'), { adminNote: '舊私人備註', updatedAt: 2 });
  mig.update(doc(admin, 'feedback-test/r1'), { adminNote: deleteField() });
  await assertSucceeds(mig.commit()); t('舊 adminNote 遷移批次', true);
  const afterMig = await getDoc(doc(alice, 'feedback-test/r1'));
  t('遷移後本人讀主文件無 adminNote', !('adminNote' in afterMig.data()));
  await assertFails(getDoc(doc(alice, 'feedback-test/r1/admin/private'))); t('本人讀不到私人備註子集合', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/r1'), { adminNote: 'new' })); t('禁止再寫 adminNote 主文件', true);

  // 補正1：管理員送訊息（2 文件 batch，不寫自己 reads）；自己已讀不推進、對方未讀+1
  async function sendMsg(db, role, clientId, text, seq, userUnread, adminUnread, extra) {
    const b = writeBatch(db);
    b.set(doc(db, 'feedback-test/r1/messages/' + clientId),
      { role, senderUid: role === 'admin' ? 'admin-uid' : 'alice-uid', text, createdAt: serverTimestamp(), seq });
    b.update(doc(db, 'feedback-test/r1'), Object.assign({
      messageSeq: seq, lastMessageId: clientId, lastMessageAt: serverTimestamp(),
      lastSenderRole: role, userUnreadCount: userUnread, adminUnreadCount: adminUnread,
      sortAt: serverTimestamp(),
    }, extra || {}));
    return b.commit();
  }
  await assertSucceeds(sendMsg(admin, 'admin', 'm1', '管理員回覆', 1, 1, 0)); t('管理員送訊息 batch', true);
  const readsAdmin = await getDoc(doc(admin, 'feedback-test/r1/reads/admin'));
  t('送訊息未建立/推進自己 reads', !readsAdmin.exists());
  let parent = (await getDoc(doc(alice, 'feedback-test/r1'))).data();
  t('對方未讀+1 自己未讀不變', parent.userUnreadCount === 1 && parent.adminUnreadCount === 0);

  // 使用者在未讀管理員訊息時回覆：不得把 userUnread 歸零或推進自己已讀
  await assertFails(sendMsg(alice, 'user', 'm2bad', '偷歸零', 2, 0, 1)); t('送訊息偷改自己未讀被拒', true);
  await assertSucceeds(sendMsg(alice, 'user', 'm2', '使用者回覆', 2, 1, 1)); t('使用者送訊息 batch', true);
  parent = (await getDoc(doc(alice, 'feedback-test/r1'))).data();
  t('回覆後自己未讀仍保留', parent.userUnreadCount === 1 && parent.adminUnreadCount === 1);
  const readsUser = await getDoc(doc(alice, 'feedback-test/r1/reads/user'));
  t('使用者 reads 未被送訊息推進', !readsUser.exists());

  // 補正5：冪等重試同 clientId 整批被拒，未讀不重複累加；確認須比對內容/發送者
  await assertFails(sendMsg(alice, 'user', 'm2', '使用者回覆', 3, 1, 2)); t('同 clientId 重試整批被拒', true);
  parent = (await getDoc(doc(alice, 'feedback-test/r1'))).data();
  t('重試未重複累加未讀', parent.adminUnreadCount === 1 && parent.messageSeq === 2);
  const m2 = (await getDoc(doc(alice, 'feedback-test/r1/messages/m2'))).data();
  t('冪等確認比對內容與發送者', m2.text === '使用者回覆' && m2.senderUid === 'alice-uid' && m2.role === 'user');
  await assertFails(getDoc(doc(bob, 'feedback-test/r1/messages/m2'))); t('他人讀不到訊息', true);

  // 標記已讀：只到實際顯示 seq；讀到最新才歸零
  const mark = writeBatch(alice);
  mark.set(doc(alice, 'feedback-test/r1/reads/user'),
    { lastReadSeq: 2, updatedAt: serverTimestamp(), uid: 'alice-uid' });
  mark.update(doc(alice, 'feedback-test/r1'), { userUnreadCount: 0 });
  await assertSucceeds(mark.commit()); t('標記已讀到最新並歸零', true);
  await assertFails(setDoc(doc(alice, 'feedback-test/r1/reads/admin'),
    { lastReadSeq: 2, updatedAt: serverTimestamp(), uid: 'alice-uid' })); t('使用者寫不了管理員已讀', true);

  // 補正7：狀態變更提醒原子綁定
  await assertFails(updateDoc(doc(admin, 'feedback-test/r1'), { status: '已修復' })); t('改狀態未帶提醒欄位被拒', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback-test/r1'), {
    status: '已修復', statusSeq: 1, lastStatusAt: serverTimestamp(),
    userStatusUnread: true, sortAt: serverTimestamp(), handledAt: 3, fixVersion: 'v30',
  })); t('改狀態帶提醒欄位成功', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/r1'), { userStatusUnread: false })); t('管理員清使用者狀態未讀被拒', true);
  await assertFails(updateDoc(doc(alice, 'feedback-test/r1'), { userStatusUnread: false })); t('未綁 statusSeq 清除被拒', true);
  await assertFails(updateDoc(doc(alice, 'feedback-test/r1'), { userStatusUnread: false, userStatusReadSeq: 0 })); t('舊 statusSeq 清除被拒', true);
  await assertSucceeds(updateDoc(doc(alice, 'feedback-test/r1'), { userStatusUnread: false, userStatusReadSeq: 1 })); t('本人查看後綁 seq 清除', true);
  await assertFails(updateDoc(doc(alice, 'feedback-test/r1'), { userStatusUnread: true })); t('本人偽造狀態未讀被拒', true);

  // 已修復後使用者訊息只能申請重新開啟
  await assertSucceeds(sendMsg(alice, 'user', 'm3', '還是有問題', 3, 0, 2, { reopenRequested: true }));
  t('已修復後送訊息申請重新開啟', true);
  parent = (await getDoc(doc(alice, 'feedback-test/r1'))).data();
  t('重新開啟未改 status', parent.status === '已修復' && parent.reopenRequested === true);

  // 新回報強制完整欄位；舊版缺 sortAt 被拒
  await assertFails(setDoc(doc(alice, 'feedback-test/new1'), { text: 'x', createdAt: 1, email: 'alice@example.test' })); t('缺 sortAt 新回報被拒', true);
  await assertSucceeds(setDoc(doc(alice, 'feedback-test/new1'), { text: 'x', createdAt: 1, email: 'alice@example.test', sortAt: serverTimestamp(), messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false })); t('完整欄位新回報成功', true);
  // 回填：舊筆補欄位（sortAt=createdAt 換算），重試同值冪等、改值被拒
  await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'feedback-test/old1'), { text: '舊', createdAt: 1000, email: 'alice@example.test', reply: '舊回覆', replyAt: 2000 }); });
  const { Timestamp } = require('firebase/firestore');
  await assertSucceeds(updateDoc(doc(admin, 'feedback-test/old1'), { sortAt: Timestamp.fromMillis(1000), messageSeq: 0, userUnreadCount: 1, adminUnreadCount: 0, statusSeq: 0, userStatusUnread: false })); t('舊筆回填成功', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/old1'), { sortAt: Timestamp.fromMillis(9999) })); t('回填後改 sortAt 被拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/old1'), { reply: '覆寫' })); t('舊 reply 不可覆寫', true);
  // 補正4：刪除墓碑
  await assertFails(deleteDoc(doc(admin, 'feedback-test/r1'))); t('無墓碑直接刪主文件被拒（舊程式路徑）', true);
  await assertFails(deleteDoc(doc(admin, 'feedback-test/r1/messages/m1'))); t('無墓碑刪訊息被拒', true);
  await assertSucceeds(updateDoc(doc(admin, 'feedback-test/r1'), { deleting: true })); t('設刪除墓碑', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/r1'), { deleting: false })); t('墓碑不可解除', true);
  await assertFails(sendMsg(alice, 'user', 'm4', '刪除中回覆', 4, 0, 3)); t('墓碑後送訊息被拒', true);
  // 清子集合後刪主文件
  const del = writeBatch(admin);
  ['m1', 'm2', 'm3'].forEach((id) => del.delete(doc(admin, 'feedback-test/r1/messages/' + id)));
  del.delete(doc(admin, 'feedback-test/r1/reads/user'));
  del.delete(doc(admin, 'feedback-test/r1/admin/private'));
  await assertSucceeds(del.commit()); t('墓碑下批次清子集合', true);
  await assertFails(setDoc(doc(admin, 'feedback-test/r1/admin/private'), { adminNote: 'x', updatedAt: 9 })); t('墓碑期間建私人備註被拒', true);
  await assertFails(deleteDoc(doc(admin, 'feedback-test/r1'))); t('未建刪除紀錄刪主文件被拒', true);
  await assertSucceeds(setDoc(doc(admin, 'feedback-test-deleted/r1'), { deletedAt: serverTimestamp() })); t('建永久刪除紀錄', true);
  await assertSucceeds(deleteDoc(doc(admin, 'feedback-test/r1'))); t('清完後刪主文件', true);
  await assertFails(setDoc(doc(alice, 'feedback-test/r1'), { text: '重建', createdAt: 1, email: 'alice@example.test', sortAt: serverTimestamp(), messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false })); t('同 ID 重建被拒', true);
  await assertFails(setDoc(doc(admin, 'feedback-test/r1/admin/private'), { adminNote: 'x', updatedAt: 9 })); t('父文件不存在建私人備註被拒', true);

  console.log(`通過 ${pass} / 失敗 ${fail}`);
  await env.cleanup();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

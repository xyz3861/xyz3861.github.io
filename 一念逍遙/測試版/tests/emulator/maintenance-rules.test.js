/* 中介維護 Rules Emulator 行為測試（第二輪 item 1/7 + 複審第 1 項）：
   只連本機 demo 專案，未部署。
   驗證維護凍結：feedback-test 客戶端寫入（使用者+管理員、主文件+子集合+墓碑）
   一律 permission-denied；一般使用者主文件 get+list 暫停（含殘留
   adminNote 舊回報，整份文件讀取隱私）；管理員查詢保留；私人備註
   隔離；正式 feedback 不受影響；解凍（候選 Rules）後本人讀取恢復。
   執行：firebase emulators:exec --config emulator/firebase-maintenance.json
         --project demo-yinian-maintenance --only firestore,auth
         "node emulator/maintenance-rules.test.js"
   （run.sh 預設流程亦串接本檔，R3 三輪執行。） */
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, getDocs, query, where, deleteField, serverTimestamp } = require('firebase/firestore');

let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; console.log('ok -', name); } else { fail++; console.log('FAIL -', name); } }

(async () => {
  const rules = fs.readFileSync(path.join(__dirname, 'firestore-maintenance.rules.draft'), 'utf8');
  const env = await initializeTestEnvironment({
    projectId: 'demo-yinian-maintenance',
    firestore: { rules, host: '127.0.0.1', port: 18180 },
  });
  await env.clearFirestore();
  const alice = env.authenticatedContext('alice-uid', { email: 'alice@example.test', email_verified: true }).firestore();
  const bob = env.authenticatedContext('bob-uid', { email: 'bob@example.test', email_verified: true }).firestore();
  const admin = env.authenticatedContext('admin-uid', { email: 'jerry10655156@gmail.com', email_verified: true }).firestore();

  // 種子（繞過 Rules）：既有回報 + 訊息 + 私人備註 + 墓碑
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'feedback-test/r1'), {
      text: '既有回報', createdAt: 1, email: 'alice@example.test',
      sortAt: new Date(1), messageSeq: 1, userUnreadCount: 0,
      adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false,
    });
    await setDoc(doc(db, 'feedback-test/r1/messages/m1'),
      { role: 'user', senderUid: 'alice-uid', text: '訊息', createdAt: new Date(1), seq: 1 });
    await setDoc(doc(db, 'feedback-test/r1/admin/private'),
      { adminNote: '私人備註', updatedAt: 2 });
    await setDoc(doc(db, 'feedback-test-deleted/gone'), { deletedAt: new Date(1) });
    // 殘留備註舊回報：adminNote 尚未遷移、仍在主文件（複審第 1 項情境）
    await setDoc(doc(db, 'feedback-test/r-legacy'), {
      text: '舊回報', createdAt: 1, email: 'alice@example.test',
      adminNote: '殘留私人備註',
    });
  });

  // 凍結寫入拒絕：新回報（使用者與管理員皆拒，permission-denied 明確斷言）
  await assertFails(setDoc(doc(alice, 'feedback-test/new1'), {
    text: '新回報', createdAt: 2, email: 'alice@example.test', sortAt: serverTimestamp(),
    messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false,
  })); t('凍結：使用者新回報被拒 permission-denied', true);
  await assertFails(updateDoc(doc(alice, 'feedback-test/r1'), { userUnreadCount: 0 }));
  t('凍結：使用者更新主文件被拒', true);
  await assertFails(updateDoc(doc(admin, 'feedback-test/r1'), { status: '已修復' }));
  t('凍結：管理員更新主文件被拒', true);
  await assertFails(deleteDoc(doc(admin, 'feedback-test/r1')));
  t('凍結：管理員刪除主文件被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback-test/r1/messages/m2'),
    { role: 'user', senderUid: 'alice-uid', text: 'x', createdAt: serverTimestamp(), seq: 2 }));
  t('凍結：新訊息被拒', true);
  await assertFails(setDoc(doc(alice, 'feedback-test/r1/reads/user'),
    { lastReadSeq: 1, updatedAt: serverTimestamp(), uid: 'alice-uid' }));
  t('凍結：已讀進度寫入被拒', true);
  await assertFails(setDoc(doc(admin, 'feedback-test/r1/admin/private'),
    { adminNote: '改備註', updatedAt: 3 }));
  t('凍結：私人備註客戶端寫入被拒', true);
  await assertFails(setDoc(doc(admin, 'feedback-test-deleted/r1'),
    { deletedAt: serverTimestamp() }));
  t('凍結：墓碑建立被拒', true);
  await assertFails(deleteDoc(doc(admin, 'feedback-test/r1/messages/m1')));
  t('凍結：訊息刪除被拒', true);

  // 主文件讀取暫停一般使用者（get+list）：本人亦不可，避免殘留
  // adminNote 隨整份文件被讀走；管理員 get/list 查詢保留。
  await assertFails(getDoc(doc(alice, 'feedback-test/r1')));
  t('凍結讀取：本人 get 主文件被拒 permission-denied', true);
  await assertFails(getDoc(doc(alice, 'feedback-test/r-legacy')));
  t('凍結讀取：殘留備註舊回報本人 get 被拒（備註不外洩）', true);
  await assertFails(getDocs(query(collection(alice, 'feedback-test'),
    where('email', '==', 'alice@example.test'))));
  t('凍結讀取：本人 list 自己回報被拒 permission-denied', true);
  await assertFails(getDocs(collection(alice, 'feedback-test')));
  t('凍結讀取：本人 list 全部回報被拒', true);
  await assertFails(getDoc(doc(bob, 'feedback-test/r1'))); t('他人讀不到回報', true);
  await assertFails(getDocs(collection(bob, 'feedback-test')));
  t('他人 list 回報 permission-denied', true);
  const adminGet = await getDoc(doc(admin, 'feedback-test/r-legacy'));
  t('管理員查詢保留：get 殘留備註舊回報', adminGet.exists());
  const adminList = await getDocs(collection(admin, 'feedback-test'));
  t('管理員查詢保留：list 全部回報', adminList.size === 2);
  // messages 子集合本人讀取保留（不含私人備註）
  const msgs = await getDocs(collection(alice, 'feedback-test/r1/messages'));
  t('讀取保留：本人讀訊息列表', msgs.size === 1);
  await assertFails(getDocs(collection(bob, 'feedback-test/r1/messages')));
  t('他人 list 訊息 permission-denied', true);

  // 私人備註隔離：管理員可讀、使用者不可讀
  const priv = await getDoc(doc(admin, 'feedback-test/r1/admin/private'));
  t('私人備註：管理員讀取保留', priv.exists());
  await assertFails(getDoc(doc(alice, 'feedback-test/r1/admin/private')));
  t('私人備註：本人讀不到', true);
  const tomb = await getDoc(doc(admin, 'feedback-test-deleted/gone'));
  t('刪除紀錄：管理員讀取保留', tomb.exists());
  await assertFails(getDoc(doc(alice, 'feedback-test-deleted/gone')));
  t('刪除紀錄：使用者讀不到', true);

  // 正式集合不受凍結影響：正式 feedback 建立/讀取照舊，公告管理員可寫
  await assertSucceeds(setDoc(doc(alice, 'feedback/f1'),
    { text: '正式回饋', createdAt: 1, email: 'alice@example.test' }));
  t('正式 feedback 建立不受凍結影響', true);
  await assertSucceeds(setDoc(doc(admin, 'public/announcement-test'),
    { text: '維護公告', updatedAt: 1 }));
  t('維護公告（announcement-test）管理員可寫', true);
  await assertFails(setDoc(doc(alice, 'public/announcement-test'),
    { text: '冒充公告', updatedAt: 1 }));
  t('維護公告使用者不可寫', true);

  // 解凍恢復：模擬遷移完成（繞過 Rules 移除主文件殘留 adminNote，
  // 等同 Admin SDK 回填）後載入候選 Rules，本人 get/list 恢復正常，
  // 且主文件已無 adminNote。
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'feedback-test/r-legacy'),
      { adminNote: deleteField() });
  });
  const candidateRules = fs.readFileSync(
    path.join(__dirname, 'firestore-dialogue.rules.draft'), 'utf8');
  const env2 = await initializeTestEnvironment({
    projectId: 'demo-yinian-maintenance',
    firestore: { rules: candidateRules, host: '127.0.0.1', port: 18180 },
  });
  const alice2 = env2.authenticatedContext('alice-uid',
    { email: 'alice@example.test', email_verified: true }).firestore();
  const recovered = await getDoc(doc(alice2, 'feedback-test/r-legacy'));
  t('解凍恢復：本人 get 自己回報且無 adminNote',
    recovered.exists() && !('adminNote' in recovered.data()));
  const recoveredList = await getDocs(query(collection(alice2, 'feedback-test'),
    where('email', '==', 'alice@example.test')));
  t('解凍恢復：本人 list 自己回報', recoveredList.size === 2);
  await assertFails(getDoc(doc(alice2, 'feedback-test/r1/admin/private')));
  t('解凍恢復：私人備註本人仍讀不到', true);
  await env2.cleanup();
  await env.cleanup();
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail }));
  if (fail) process.exitCode = 1;
})().catch((err) => { console.error(err); process.exitCode = 1; });

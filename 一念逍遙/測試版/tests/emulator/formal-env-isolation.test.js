// 正式候選樹 Emulator 雲端同步 / UID 帳號隔離 / 正式-測試環境隔離測試
// 候選 Rules（firestore.rules.formal-candidate，SHA 17428977…）+ demo 專案，不連正式 Firebase。
// 執行：CI 由 tests/emulator/run.sh 第五段（正式候選 Emulator 隔離）以 firebase-formal.json、demo-formal-candidate 專案執行，cross chromium 每輪一次，失敗即 Job 失敗。
// log 驗證關鍵字：=== 正式候選 Emulator 隔離測試（demo-formal-candidate）=== 與 JSON {"kind":"emulator-formal","total":14,"passed":14,"failed":0,"expectedTotal":14}
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require(process.env.RUT_MODULE || '@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc } = require(process.env.FS_MODULE || 'firebase/firestore');

const EXPECTED = 14;
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('ok - ' + name); } catch (e) { fail++; console.log('FAIL - ' + name + ' :: ' + (e && e.message)); } };

(async () => {
  const rulesPath = path.join(__dirname, 'firestore.rules.formal-candidate');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const sha = crypto.createHash('sha256').update(fs.readFileSync(rulesPath)).digest('hex');
  if (sha !== '1742897760382a06721402c19c208b0cd8b26d2d11e99883eb3c86a607a554de') {
    console.error('FAIL - 候選 Rules 雜湊不符，停止：' + sha); process.exit(1);
  }
  const env = await initializeTestEnvironment({
    projectId: 'demo-formal-candidate',
    firestore: { rules, host: '127.0.0.1', port: 18280 },
  });
  const A = env.authenticatedContext('uidA', { email: 'a@example.com', email_verified: true }).firestore();
  const B = env.authenticatedContext('uidB', { email: 'b@example.com', email_verified: true }).firestore();
  const admin = env.authenticatedContext('uidAdmin', { email: 'jerry10655156@gmail.com', email_verified: true }).firestore();

  // 雲端同步：正式 users/{uid} 設定+方案寫入後讀回一致
  await t('正式 users 同步寫入（settings+presets）', () => assertSucceeds(setDoc(doc(A, 'users/uidA'),
    { settings: { realm: '真仙' }, presets: [{ id: 'p1', name: '進度號', updated_at: 1 }], updatedAt: 1000, deviceId: 'devA' })));
  await t('正式 users 同步讀回一致', async () => {
    const s = await assertSucceeds(getDoc(doc(A, 'users/uidA')));
    if (!s.exists() || s.data().presets[0].name !== '進度號') throw new Error('讀回不一致');
  });
  await t('正式 users merge 更新不遺失 presets', async () => {
    await assertSucceeds(updateDoc(doc(A, 'users/uidA'), { updatedAt: 2000 }));
    const s = await getDoc(doc(A, 'users/uidA'));
    if (s.data().presets.length !== 1) throw new Error('presets 遺失');
  });
  // UID 帳號隔離
  await t('UID 隔離：B 讀 A 的 users 被拒', () => assertFails(getDoc(doc(B, 'users/uidA'))));
  await t('UID 隔離：B 寫 A 的 users 被拒', () => assertFails(setDoc(doc(B, 'users/uidA'), { settings: {} })));
  await t('UID 隔離：B 寫自己 users 成功', () => assertSucceeds(setDoc(doc(B, 'users/uidB'), { settings: {}, presets: [], updatedAt: 1, deviceId: 'devB' })));
  // 正式/測試環境隔離：正式寫入不出現於測試集合，反之亦然
  await t('環境隔離：users/uidA 不存在於 users-test/uidA', async () => {
    const s = await assertSucceeds(getDoc(doc(A, 'users-test/uidA')));
    if (s.exists()) throw new Error('正式資料交叉至測試集合');
  });
  await t('環境隔離：寫 users-test 不影響 users', async () => {
    await assertSucceeds(setDoc(doc(A, 'users-test/uidA'), { settings: { realm: '測試' } }));
    const s = await getDoc(doc(A, 'users/uidA'));
    if (s.data().settings.realm !== '真仙') throw new Error('測試寫入交叉至正式');
  });
  // 正式 feedback：建立/隔離/管理員
  await t('正式 feedback 建立（完整欄位）', () => assertSucceeds(setDoc(doc(A, 'feedback/r1'), {
    text: '測試回報', createdAt: 1000, email: 'a@example.com', uid: 'uidA', status: '待處理',
    messageSeq: 0, sortAt: 1000, lastMessageAt: 1000, lastStatusAt: 1000, statusSeq: 0,
    userUnreadCount: 0, adminUnreadCount: 1, userStatusUnread: false, userStatusReadSeq: 0, reopenRequested: false,
  })));
  await t('正式 feedback：B 讀 A 回報被拒', () => assertFails(getDoc(doc(B, 'feedback/r1'))));
  await t('正式 feedback：管理員可讀', () => assertSucceeds(getDoc(doc(admin, 'feedback/r1'))));
  await t('環境隔離：feedback/r1 不存在於 feedback-test/r1', async () => {
    const s = await assertSucceeds(getDoc(doc(admin, 'feedback-test/r1')));
    if (s.exists()) throw new Error('正式回報交叉至測試集合');
  });
  // shares 正式集合
  await t('正式 shares 建立（ownerUid）', () => assertSucceeds(setDoc(doc(A, 'shares/abc123'),
    { settings: { realm: '真仙' }, ownerUid: 'uidA', createdAt: 1000 })));
  await t('正式 shares 公開 get、環境隔離 shares-test 無此文件', async () => {
    const s = await assertSucceeds(getDoc(doc(B, 'shares/abc123')));
    if (!s.exists()) throw new Error('shares 讀取失敗');
    const s2 = await assertSucceeds(getDoc(doc(B, 'shares-test/abc123')));
    if (s2.exists()) throw new Error('shares 交叉至測試集合');
  });

  await env.cleanup();
  console.log(JSON.stringify({ kind: 'emulator-formal', total: pass + fail, passed: pass, failed: fail, expectedTotal: EXPECTED }));
  process.exit(fail || pass + fail !== EXPECTED ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

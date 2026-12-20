'use strict';
/**
 * live-migration.integration.test.js — live.js 交易/修復 Emulator 整合案例
 * （第二輪複審第 7 項）。僅限本機 demo 專案、無真實憑證：
 * FIRESTORE_EMULATOR_HOST 指向 localhost、projectId 為 demo- 開頭時
 * live.js 不載入任何憑證（見 src/live.js Emulator 模式守衛）。
 *
 * 執行位置（R3 正式串接）：tests/emulator/run.sh 無參數模式第三段，
 * 由既有 Workflow cross Job 的 chromium（每輪一次、三輪共三次）經
 * `npm run test:emulator` 執行；firebase-admin 為 tests devDependency，
 * CI `npm ci` 安裝。migration-src/ 為遷移腳本 core/operations/live
 * 逐字副本（與交付 scripts/src 一致，health-check 鎖定串接）。
 * 本機：bash emulator/run.sh（依序 Rules/維護/live 三段）。
 * 未設定 FIRESTORE_EMULATOR_HOST 時直接失敗（不得誤連線上）。
 *
 * 驗證：backfill 交易版本核對（並行改 private 不遺失最新備註）、
 * field-repair 交易（不倒退序號/已讀、備註保全、衝突整筆不寫）、
 * 刪除紀錄保留、residualCheck/unfreezeCheck 判定。資料全部虛構。
 */
const assert = require('assert');

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('錯誤：未設定 FIRESTORE_EMULATOR_HOST，拒絕執行（避免誤連線上）');
  process.exit(1);
}
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-yinian-live-migration';
if (!process.env.GCLOUD_PROJECT.startsWith('demo-')) {
  console.error('錯誤：GCLOUD_PROJECT 必須是 demo- 開頭的本機專案');
  process.exit(1);
}

const core = require('./migration-src/core');
const ops = require('./migration-src/operations');
const { createLiveStore } = require('./migration-src/live');

const BASE = 1765000000000;
let pass = 0;
let fail = 0;
const t = (name, cond) => {
  if (cond) { pass++; console.log('ok -', name); }
  else { fail++; console.log('FAIL -', name); }
};

(async () => {
  const admin = require('firebase-admin');
  const store = createLiveStore(process.env.GCLOUD_PROJECT);
  const db = admin.firestore();
  const mainRef = (id) => db.collection('feedback-test').doc(id);

  // 清空 demo 專案測試集合（僅 Emulator）
  for (const col of ['feedback-test', 'feedback-test-deleted']) {
    const snap = await db.collection(col).listDocuments();
    for (const ref of snap) {
      for (const sub of ['messages', 'reads', 'admin']) {
        const docs = await ref.collection(sub).listDocuments();
        for (const d of docs) await d.delete();
      }
      await ref.delete();
    }
  }

  // 種子：舊回報（缺欄位 + 主文件殘留備註 + private 既有備註）
  await mainRef('r1').set({
    text: '模擬', email: 'sim@example.invalid', createdAt: BASE,
    status: '待處理', adminNote: '主文件殘留備註',
  });
  await mainRef('r1').collection('admin').doc('private')
    .set({ adminNote: '私人版備註', updatedAt: BASE });

  // backfill 交易：備註合併進 private、主文件移除、欄位補齊
  const bf = await ops.backfill(store, { dryRun: false, nowMs: BASE + 1000 });
  t('live backfill 寫入 1 筆', bf.written === 1);
  const r1 = (await store.getMain('r1')).data;
  t('live backfill 主文件無 adminNote 且欄位補齊',
    !('adminNote' in r1) && r1.messageSeq === 0 && core.isTs(r1.sortAt));
  const priv1 = (await store.getPrivate('r1')).data;
  t('live backfill 備註合併保全兩邊內容',
    priv1.adminNote.includes('私人版備註') && priv1.adminNote.includes('主文件殘留備註'));

  // 並行衝突：交易核對版本不符整筆不寫（直接以舊版本呼叫交易）
  const bundle = await ops.readDocBundle(store, 'r1');
  await mainRef('r1').collection('admin').doc('private')
    .set({ adminNote: '並行最新備註', updatedAt: BASE + 2000 });
  let conflict = false;
  try {
    await store.applyBackfillTx('r1', bundle.versions, {
      mainSet: { userUnreadCount: 9 }, mainDelete: [], privateSet: null,
    });
  } catch (err) { conflict = err instanceof core.ConflictError; }
  t('live 交易衝突：private 並行變更使交易停手', conflict);
  t('live 交易衝突後最新備註保留',
    (await store.getPrivate('r1')).data.adminNote === '並行最新備註');
  t('live 交易衝突後主文件未部分寫入',
    (await store.getMain('r1')).data.userUnreadCount !== 9);

  // field-repair：備份後新訊息 + 已讀進度不倒退、備註保全
  await mainRef('r2').set({
    text: '模擬', email: 'sim@example.invalid', createdAt: BASE, status: '待處理',
    sortAt: admin.firestore.Timestamp.fromMillis(BASE + 1), messageSeq: 1,
    userUnreadCount: 1, adminUnreadCount: 0, statusSeq: 0, userStatusUnread: false,
    lastMessageId: 'm1',
  });
  await mainRef('r2').collection('messages').doc('m1').set({
    role: 'admin', senderUid: 'a', text: '一', seq: 1,
    createdAt: admin.firestore.Timestamp.fromMillis(BASE + 1),
  });
  await mainRef('r2').collection('reads').doc('user').set({
    lastReadSeq: 1, uid: 'u',
    updatedAt: admin.firestore.Timestamp.fromMillis(BASE + 1),
  });
  const payload = await ops.collectBackupPayload(store, { simulated: false });
  const backupData = { payload };
  // 備份後：新訊息 seq2、已讀至 2、主文件出現新殘留備註
  await mainRef('r2').collection('messages').doc('m2').set({
    role: 'admin', senderUid: 'a', text: '二', seq: 2,
    createdAt: admin.firestore.Timestamp.fromMillis(BASE + 2),
  });
  await mainRef('r2').collection('reads').doc('user').set({
    lastReadSeq: 2, uid: 'u',
    updatedAt: admin.firestore.Timestamp.fromMillis(BASE + 2),
  });
  await mainRef('r2').update({
    messageSeq: 2, lastMessageId: 'm2', adminNote: '備份後備註',
    sortAt: admin.firestore.Timestamp.fromMillis(BASE + 2),
  });
  const repair = await ops.restore(store, backupData, {
    onlyId: 'r2', dryRun: false, ackCurrentBackup: true, live: true,
  });
  const r2 = (await store.getMain('r2')).data;
  const r2msgs = await store.listSub('r2', 'messages');
  const r2reads = await store.listSub('r2', 'reads');
  t('live field-repair 修復 1 筆', repair.repaired === 1);
  t('live field-repair 不倒退 messageSeq/lastReadSeq 且保留新訊息',
    r2.messageSeq === 2 && r2msgs.length === 2
    && r2reads.find((d) => d.id === 'user').data.lastReadSeq === 2);
  t('live field-repair 備註保全進 private 且主文件移除',
    !('adminNote' in r2)
    && (await store.getPrivate('r2')).data.adminNote.includes('備份後備註'));

  // 刪除紀錄：field-repair 不復活已刪除文件、墓碑保留
  await db.collection('feedback-test-deleted').doc('gone')
    .set({ deletedAt: admin.firestore.Timestamp.fromMillis(BASE) });
  const payload2 = await ops.collectBackupPayload(store, { simulated: false });
  t('live 備份收錄刪除紀錄', !!payload2.tombstones.gone);
  const inc = await ops.inventoryIncremental(store, payload2, {});
  t('live 增量盤點無差異', inc.hasDifferences === false);

  // 解凍判定：r1/r2 乾淨但無進度證明時不放行；給回填報告後放行
  const noProof = await ops.unfreezeCheck(store, {});
  t('live 解凍判定無進度證明不放行', noProof.ready === false);
  // G1：證明須逐筆涵蓋現存回報（r1/r2）且 completed，僅計數不放行
  const countsOnly = await ops.unfreezeCheck(store, {
    backfillReport: {
      statusCounts: { completed: 2, halted: 0, skipped: 0, conflict: 0, failed: 0 },
    },
  });
  t('live 解凍判定僅計數證明不放行', countsOnly.ready === false);
  const withProof = await ops.unfreezeCheck(store, {
    backfillReport: {
      dryRun: false,
      statusById: { r1: 'completed', r2: 'completed' },
      statusCounts: { completed: 2, halted: 0, skipped: 0, conflict: 0, failed: 0 },
    },
  });
  t('live 解凍判定乾淨+進度證明放行', withProof.ready === true);

  assert.strictEqual(fail, 0);
  console.log(JSON.stringify({ total: pass + fail, passed: pass, failed: fail }));
})().catch((err) => { console.error(err); process.exitCode = 1; });

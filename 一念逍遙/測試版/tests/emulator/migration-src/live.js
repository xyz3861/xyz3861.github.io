'use strict';
/**
 * live.js — 未來線上執行用的 firebase-admin adapter（與 simstore 同介面）。
 * 本檔在模擬模式永不載入；只有 CLI 通過全部線上守衛後才 require。
 * 憑證只經環境變數 GOOGLE_APPLICATION_CREDENTIALS 的「路徑」載入，
 * 值不進程式碼、不進報告、不進工作區。
 *
 * 注意：Admin SDK 繞過 Security Rules，allowlist 與回填約束由
 * core.js / operations.js 自我強制；本 adapter 另在每個路徑組裝處
 * 再次檢查集合名，雙重防呆。
 */
const {
  MAIN_COLLECTION, TOMBSTONE_COLLECTION, SUBCOLLECTIONS,
  assertCollectionAllowed, assertSubcollectionAllowed,
  ConflictError, isTs, fingerprint,
} = require('./core');

function createLiveStore(projectId) {
  let admin;
  try {
    admin = require('firebase-admin'); // 未來執行依賴，模擬模式零依賴
  } catch {
    throw new Error('未安裝 firebase-admin：線上執行前請先 npm install（模擬模式不需）');
  }
  if (!admin.apps.length) {
    // Emulator 整合測試模式（僅本機 demo 專案、無真實憑證）：設定
    // FIRESTORE_EMULATOR_HOST 且 projectId 為 demo- 開頭、host 為
    // localhost 時不載入任何憑證；其餘情況一律走 ADC 憑證路徑。
    const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '';
    const isLocalEmulator = /^(127\.0\.0\.1|localhost):\d+$/.test(emulatorHost)
      && typeof projectId === 'string' && projectId.startsWith('demo-');
    if (emulatorHost && !isLocalEmulator) {
      throw new Error('拒絕：FIRESTORE_EMULATOR_HOST 僅允許 localhost 且 demo- 專案');
    }
    admin.initializeApp(isLocalEmulator
      ? { projectId }
      : { credential: admin.credential.applicationDefault(), projectId });
  }
  const db = admin.firestore();
  const { Timestamp, FieldValue, FieldPath } = admin.firestore;

  const toFirestore = (value) => {
    if (isTs(value)) return Timestamp.fromMillis(value.__tsMs);
    if (value instanceof Uint8Array) return Buffer.from(value);
    if (value && value.__geo) {
      return new admin.firestore.GeoPoint(value.latitude, value.longitude);
    }
    if (value && typeof value.__refPath === 'string') return db.doc(value.__refPath);
    if (Array.isArray(value)) return value.map(toFirestore);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = toFirestore(v);
      return out;
    }
    return value;
  };
  const fromFirestore = (value) => {
    if (value instanceof Timestamp) return { __tsMs: value.toMillis() };
    if (Buffer.isBuffer(value)) return new Uint8Array(value);
    if (value instanceof admin.firestore.GeoPoint) {
      return { __geo: true, latitude: value.latitude, longitude: value.longitude };
    }
    if (value instanceof admin.firestore.DocumentReference) {
      return { __refPath: value.path };
    }
    if (Array.isArray(value)) return value.map(fromFirestore);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = fromFirestore(v);
      return out;
    }
    return value;
  };
  // updateTime 以 {seconds, nanoseconds} 保存，交易內精確比對
  const utOf = (snap) => (snap.updateTime
    ? { seconds: snap.updateTime.seconds, nanoseconds: snap.updateTime.nanoseconds }
    : null);

  const mainCol = () => db.collection(assertCollectionAllowed(MAIN_COLLECTION));
  const tombCol = () => db.collection(assertCollectionAllowed(TOMBSTONE_COLLECTION));
  const subCol = (id, sub) => mainCol().doc(id).collection(assertSubcollectionAllowed(sub));

  async function pageOf(col, cursor, pageSize) {
    let q = col.orderBy(FieldPath.documentId()).limit(pageSize);
    if (cursor) q = q.startAfter(cursor);
    const snap = await q.get();
    const ids = snap.docs.map((d) => d.id);
    return { ids, nextCursor: ids.length === pageSize ? ids[ids.length - 1] : null };
  }

  return {
    kind: 'live', // 模式標記：備份/還原防模擬與真實混用（E 項）
    listMainPage: (cursor, pageSize) => pageOf(mainCol(), cursor, pageSize),
    listTombstonePage: (cursor, pageSize) => pageOf(tombCol(), cursor, pageSize),
    async listAllMainRefIds() {
      // listDocuments 含主文件已刪但子集合殘留的父文件參照（孤立偵測）
      const refs = await mainCol().listDocuments();
      return refs.map((r) => r.id).sort();
    },
    async getMain(id) {
      const snap = await mainCol().doc(id).get();
      return snap.exists ? { data: fromFirestore(snap.data()), updateTime: utOf(snap) } : null;
    },
    async getPrivate(id) {
      const snap = await subCol(id, 'admin').doc('private').get();
      return snap.exists ? { data: fromFirestore(snap.data()), updateTime: utOf(snap) } : null;
    },
    async listSub(id, sub) {
      const snap = await subCol(id, sub).get();
      return snap.docs.map((d) => ({ id: d.id, data: fromFirestore(d.data()), updateTime: utOf(d) }));
    },
    async getTombstone(id) {
      const snap = await tombCol().doc(id).get();
      return snap.exists ? { data: fromFirestore(snap.data()), updateTime: utOf(snap) } : null;
    },
    /**
     * item 4 版本快照：主文件、私人備註、messages/reads 指紋、墓碑。
     * 指紋含文件 ID + updateTime + 內容，僅子集合變更也會改變。
     */
    async getVersions(id) {
      const [mainSnap, privSnap, msgSnap, readsSnap, adminSnap, tombSnap] = await Promise.all([
        mainCol().doc(id).get(),
        subCol(id, 'admin').doc('private').get(),
        subCol(id, 'messages').get(),
        subCol(id, 'reads').get(),
        subCol(id, 'admin').get(),
        tombCol().doc(id).get(),
      ]);
      const fp = (snap) => fingerprint(snap.docs
        .map((d) => [d.id, utOf(d), fromFirestore(d.data())])
        .sort((a, b) => (a[0] < b[0] ? -1 : 1)));
      const allSubs = [];
      for (const [sub, snap] of [['messages', msgSnap], ['reads', readsSnap], ['admin', adminSnap]]) {
        for (const d of [...snap.docs].sort((a, b) => (a.id < b.id ? -1 : 1))) {
          allSubs.push([sub, d.id, utOf(d), fromFirestore(d.data())]);
        }
      }
      return {
        main: mainSnap.exists ? utOf(mainSnap) : null,
        private: privSnap.exists ? utOf(privSnap) : null,
        messagesFingerprint: fp(msgSnap),
        readsFingerprint: fp(readsSnap),
        adminFingerprint: fp(adminSnap),
        subsFingerprint: fingerprint(allSubs),
        tombstone: tombSnap.exists ? utOf(tombSnap) : null,
      };
    },
    /**
     * 原子交易（item 4）：交易內重讀主文件、私人備註、messages、reads、墓碑
     * 並逐一核對版本；任一並行變更 → ConflictError 整筆不寫，
     * 由 operations 重讀重算有限重試，仍衝突記 conflict 未完成。
     */
    async applyBackfillTx(id, expected, { mainSet, mainDelete, privateSet }) {
      const mainRef = mainCol().doc(id);
      const privateRef = subCol(id, 'admin').doc('private');
      const tombRef = tombCol().doc(id);
      const expectedVersions = (expected && typeof expected === 'object')
        ? expected : { main: expected };
      await db.runTransaction(async (tx) => {
        const [snap, privSnap, msgSnap, readsSnap, adminSnap, tombSnap] = await Promise.all([
          tx.get(mainRef), tx.get(privateRef),
          tx.get(subCol(id, 'messages')), tx.get(subCol(id, 'reads')),
          tx.get(subCol(id, 'admin')),
          tx.get(tombRef),
        ]);
        const fp = (q) => fingerprint(q.docs
          .map((d) => [d.id, utOf(d), fromFirestore(d.data())])
          .sort((a, b) => (a[0] < b[0] ? -1 : 1)));
        const allSubs = [];
        for (const [sub, q] of [['messages', msgSnap], ['reads', readsSnap], ['admin', adminSnap]]) {
          for (const d of [...q.docs].sort((a, b) => (a.id < b.id ? -1 : 1))) {
            allSubs.push([sub, d.id, utOf(d), fromFirestore(d.data())]);
          }
        }
        const now = {
          main: snap.exists ? utOf(snap) : null,
          private: privSnap.exists ? utOf(privSnap) : null,
          messagesFingerprint: fp(msgSnap),
          readsFingerprint: fp(readsSnap),
          adminFingerprint: fp(adminSnap),
          subsFingerprint: fingerprint(allSubs),
          tombstone: tombSnap.exists ? utOf(tombSnap) : null,
        };
        for (const key of Object.keys(now)) {
          if (key in expectedVersions
              && JSON.stringify(expectedVersions[key]) !== JSON.stringify(now[key])) {
            throw new ConflictError(id);
          }
        }
        if (!snap.exists) throw new ConflictError(id);
        if (privateSet) tx.set(privateRef, toFirestore(privateSet));
        const patch = toFirestore(mainSet);
        for (const field of mainDelete) patch[field] = FieldValue.delete();
        tx.update(mainRef, patch);
      });
    },
    /**
     * 欄位級修復（item 2，線上還原）：只 update/set 指定欄位與子文件，
     * 永不刪除現況子文件或墓碑，保留備份後新訊息與永久刪除紀錄。
     */
    async patchDoc(id, { mainSet = {}, mainDelete = [], subSets = {} }) {
      const mainRef = mainCol().doc(id);
      const batch = db.batch();
      let ops = 0;
      if (Object.keys(mainSet).length || mainDelete.length) {
        const patch = toFirestore(mainSet);
        for (const field of mainDelete) patch[field] = FieldValue.delete();
        // 主文件可能不存在（重建）：set merge 同時涵蓋存在/不存在
        batch.set(mainRef, patch, { merge: true }); ops++;
      }
      for (const sub of SUBCOLLECTIONS) {
        for (const [subId, data] of Object.entries(subSets[sub] || {})) {
          batch.set(subCol(id, sub).doc(subId), toFirestore(data)); ops++;
        }
      }
      if (ops > 0) await batch.commit();
    },
    /**
     * 欄位級修復交易（A3）：交易內重讀主文件、刪除紀錄與全部子集合並
     * 核對 expected 版本（來自同一次讀取），任一並行變更/刪除 →
     * ConflictError 整筆不寫；主文件 adminNote 移除與 private 保全
     * 寫入同一交易原子生效（A2）。Firestore 交易自動重試時本函式
     * 會重跑，版本核對仍以 expected 為準，衝突不會被自動重試吞掉。
     */
    async patchDocTx(id, expected, { mainSet = {}, mainDelete = [], subSets = {} }) {
      const mainRef = mainCol().doc(id);
      const tombRef = tombCol().doc(id);
      await db.runTransaction(async (tx) => {
        const [snap, msgSnap, readsSnap, adminSnap, tombSnap] = await Promise.all([
          tx.get(mainRef),
          tx.get(subCol(id, 'messages')), tx.get(subCol(id, 'reads')),
          tx.get(subCol(id, 'admin')),
          tx.get(tombRef),
        ]);
        const fp = (q) => fingerprint(q.docs
          .map((d) => [d.id, utOf(d), fromFirestore(d.data())])
          .sort((a, b) => (a[0] < b[0] ? -1 : 1)));
        const privDoc = adminSnap.docs.find((d) => d.id === 'private');
        const allSubs = [];
        for (const [sub, q] of [['messages', msgSnap], ['reads', readsSnap], ['admin', adminSnap]]) {
          for (const d of [...q.docs].sort((a, b) => (a.id < b.id ? -1 : 1))) {
            allSubs.push([sub, d.id, utOf(d), fromFirestore(d.data())]);
          }
        }
        const now = {
          main: snap.exists ? utOf(snap) : null,
          private: privDoc ? utOf(privDoc) : null,
          messagesFingerprint: fp(msgSnap),
          readsFingerprint: fp(readsSnap),
          adminFingerprint: fp(adminSnap),
          subsFingerprint: fingerprint(allSubs),
          tombstone: tombSnap.exists ? utOf(tombSnap) : null,
        };
        for (const key of Object.keys(now)) {
          if (expected && key in expected
              && JSON.stringify(expected[key]) !== JSON.stringify(now[key])) {
            throw new ConflictError(id);
          }
        }
        if (Object.keys(mainSet).length || mainDelete.length) {
          const patch = toFirestore(mainSet);
          for (const field of mainDelete) patch[field] = FieldValue.delete();
          tx.set(mainRef, patch, { merge: true });
        }
        for (const sub of SUBCOLLECTIONS) {
          for (const [subId, data] of Object.entries(subSets[sub] || {})) {
            tx.set(subCol(id, sub).doc(subId), toFirestore(data));
          }
        }
      });
    },
    async restoreDoc(id, entry) {
      // 先清現有子集合再寫入備份內容，批次上限 500 分批提交
      const mainRef = mainCol().doc(id);
      let batch = db.batch();
      let ops = 0;
      const commitIfFull = async () => {
        if (ops >= 450) { await batch.commit(); batch = db.batch(); ops = 0; }
      };
      for (const sub of ['messages', 'reads', 'admin']) {
        const snap = await subCol(id, sub).get();
        for (const d of snap.docs) { batch.delete(d.ref); ops++; await commitIfFull(); }
      }
      if (entry === null || entry.main === null || entry.main === undefined) {
        // 完整替換（僅隔離）：孤立子集合不建主文件
        batch.delete(mainRef); ops++;
        if (entry) {
          for (const sub of ['messages', 'reads', 'admin']) {
            for (const [subId, data] of Object.entries(entry.subs[sub] || {})) {
              batch.set(subCol(id, sub).doc(subId), toFirestore(data)); ops++;
              await commitIfFull();
            }
          }
        }
      } else {
        batch.set(mainRef, toFirestore(entry.main)); ops++;
        for (const sub of ['messages', 'reads', 'admin']) {
          for (const [subId, data] of Object.entries(entry.subs[sub] || {})) {
            batch.set(subCol(id, sub).doc(subId), toFirestore(data)); ops++;
            await commitIfFull();
          }
        }
      }
      if (ops > 0) await batch.commit();
    },
    async restoreTombstone(id, entry) {
      const ref = tombCol().doc(id);
      if (entry === null) await ref.delete();
      else await ref.set(toFirestore(entry.data));
    },
  };
}

module.exports = { createLiveStore };

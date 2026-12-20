'use strict';
/**
 * operations.js — inventory / backup / restore / backfill 執行層。
 * 對 adapter 介面操作（simstore 或 live），兩者共用同一套邏輯。
 * 報告只含 ID / 計數 / 長度 / 代碼，不含內容。
 */
const fs = require('fs');
const {
  MAIN_COLLECTION, TOMBSTONE_COLLECTION, SUBCOLLECTIONS,
  MigrationError, ConflictError, has, isNonNegInt, isTs, deriveUnread,
  planBackfill, planFieldRepair, validateRepairFields,
  canonicalStringify, sha256, assertBackupPathAllowed,
  encodeValue, decodeValue, fingerprint, subcollectionFingerprint,
} = require('./core');

const BACKUP_FORMAT_VERSION = 2; // v2：孤立子集合 + 型別編碼 + 指紋（item 3）

/**
 * G2 預演權杖資料指紋：權杖必須綁定實際計畫所依據的資料與計畫本身，
 * 只雜湊 ID/action/codes 會讓 createdAt 等內容變更後權杖不變、執行
 * 寫入變更後的值。指紋只存雜湊，備註/內文永不進報告或紀錄。
 * privateSet/subSets 中 admin/private 的 updatedAt 為執行時刻
 * （nowMs），預演與執行時刻不同不應使權杖失效，雜湊前正規化移除。
 */
function stripVolatileUpdatedAt(value) {
  if (Array.isArray(value)) return value.map(stripVolatileUpdatedAt);
  if (value && typeof value === 'object' && !isTs(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = k === 'updatedAt' && typeof v === 'number'
        ? null : stripVolatileUpdatedAt(v);
    }
    return out;
  }
  return value;
}
const planFingerprint = (plan) => fingerprint(stripVolatileUpdatedAt({
  action: plan.action, codes: plan.codes,
  mainSet: plan.mainSet || {}, mainDelete: plan.mainDelete || [],
  privateSet: plan.privateSet || null, subSets: plan.subSets || null,
}));

async function forEachMainPage(store, pageSize, fn) {
  let cursor = null;
  let total = 0;
  do {
    const page = await store.listMainPage(cursor, pageSize);
    for (const id of page.ids) { await fn(id); total++; }
    cursor = page.nextCursor;
  } while (cursor);
  return total;
}

async function readDocBundle(store, id) {
  const main = await store.getMain(id);
  const priv = await store.getPrivate(id);
  const messageDocs = await store.listSub(id, 'messages');
  const messages = messageDocs.map((d) => d.data);
  const readsDocs = await store.listSub(id, 'reads');
  const reads = {};
  for (const d of readsDocs) reads[d.id] = d.data;
  const tombstone = store.getTombstone ? await store.getTombstone(id) : null;
  // B1：計畫與交易版本必須來自同一次讀取。舊版讀完內容後再呼叫
  // getVersions 讀第二次，兩次之間更新的私人備註會以舊內容配新版本
  // 通過核對而被覆蓋。版本一律由本次讀到的 updateTime/內容推導；
  // 交易內重讀核對時，任一並行變更都會使版本不符而衝突重算。
  const subFp = (docs) => fingerprint(
    [...docs].sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((d) => [d.id, d.updateTime, d.data]));
  const versions = {
    main: main ? main.updateTime : null,
    private: priv ? priv.updateTime : null,
    messagesFingerprint: subFp(messageDocs),
    readsFingerprint: subFp(readsDocs),
    tombstone: tombstone ? tombstone.updateTime : null,
  };
  return { main, priv, messages, messageDocs, reads, readsDocs, tombstone, versions };
}

/** 還原用完整讀取：主文件 + 全部子集合（含 updateTime）+ 刪除紀錄，
 *  版本由同一次讀取推導（A3/B1），交易內逐項重確認。 */
async function readRepairBundle(store, id) {
  const main = await store.getMain(id);
  const subDocs = {};
  const subs = {};
  for (const sub of SUBCOLLECTIONS) {
    subDocs[sub] = await store.listSub(id, sub);
    subs[sub] = {};
    for (const d of subDocs[sub]) subs[sub][d.id] = d.data;
  }
  const tombstone = store.getTombstone ? await store.getTombstone(id) : null;
  const subFp = (docs) => fingerprint(
    [...docs].sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((d) => [d.id, d.updateTime, d.data]));
  const allSubs = [];
  for (const sub of SUBCOLLECTIONS) {
    for (const d of [...subDocs[sub]].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      allSubs.push([sub, d.id, d.updateTime, d.data]);
    }
  }
  const privDoc = subDocs.admin.find((d) => d.id === 'private');
  const versions = {
    main: main ? main.updateTime : null,
    private: privDoc ? privDoc.updateTime : null,
    messagesFingerprint: subFp(subDocs.messages),
    readsFingerprint: subFp(subDocs.reads),
    adminFingerprint: subFp(subDocs.admin),
    subsFingerprint: fingerprint(allSubs),
    tombstone: tombstone ? tombstone.updateTime : null,
  };
  return { main, subs, subDocs, tombstone, versions };
}

async function readSubs(store, id) {
  const subs = {};
  for (const sub of SUBCOLLECTIONS) {
    subs[sub] = {};
    for (const d of await store.listSub(id, sub)) subs[sub][d.id] = d.data;
  }
  return subs;
}

/* ---------- inventory（唯讀盤點） ---------- */
async function inventory(store, { pageSize = 50, nowMs = Date.now() } = {}) {
  const report = {
    collection: MAIN_COLLECTION, total: 0, tombstones: 0,
    missingFields: {}, adminNoteResidual: [], anomalies: [], halts: [],
    deleting: [], orphanSubcollectionParents: [], tombstoneAnomalies: [],
    subCounts: { messages: 0, reads: 0, admin: 0 },
    planSummary: { write: 0, noop: 0, halt: 0, skip: 0 },
  };
  const fields = ['messageSeq', 'sortAt', 'statusSeq', 'userStatusUnread',
    'userUnreadCount', 'adminUnreadCount'];
  for (const f of fields) report.missingFields[f] = 0;

  const seen = new Set();
  report.total = await forEachMainPage(store, pageSize, async (id) => {
    seen.add(id);
    const { main, priv, messages, reads } = await readDocBundle(store, id);
    if (!main) return;
    for (const f of fields) if (!has(main.data, f)) report.missingFields[f]++;
    if (has(main.data, 'adminNote')) {
      report.adminNoteResidual.push({
        id, mainNoteLength: typeof main.data.adminNote === 'string' ? main.data.adminNote.length : null,
        privateNoteLength: priv && typeof priv.data.adminNote === 'string' ? priv.data.adminNote.length : null,
      });
    }
    if (main.data.deleting === true) report.deleting.push(id);
    report.subCounts.messages += messages.length;
    report.subCounts.reads += Object.keys(reads).length;
    if (priv) report.subCounts.admin += 1;
    const plan = planBackfill({
      id, main: main.data, privateDoc: priv ? priv.data : null, messages, reads, nowMs,
    });
    report.planSummary[plan.action]++;
    if (plan.anomalies.length) report.anomalies.push({ id, codes: plan.anomalies });
    if (plan.action === 'halt') report.halts.push({ id, codes: plan.codes });
  });

  // D4：刪除紀錄逐筆核對內容（deletedAt 必須是有效 Timestamp），
  // 只數筆數會放行缺少 deletedAt 的殘缺紀錄。
  let cursor = null;
  do {
    const page = await store.listTombstonePage(cursor, pageSize);
    report.tombstones += page.ids.length;
    for (const id of page.ids) {
      const tomb = store.getTombstone ? await store.getTombstone(id) : null;
      const codes = [];
      if (!tomb || !tomb.data || typeof tomb.data !== 'object') {
        codes.push('TOMBSTONE_DATA_MISSING');
      } else if (!isTs(tomb.data.deletedAt)) {
        codes.push('TOMBSTONE_MISSING_OR_INVALID_DELETED_AT');
      }
      if (codes.length) report.tombstoneAnomalies.push({ id, codes });
    }
    cursor = page.nextCursor;
  } while (cursor);

  const refIds = await store.listAllMainRefIds();
  report.orphanSubcollectionParents = refIds.filter((id) => !seen.has(id));
  // item 3/5：孤立子集合明細（僅 ID/計數）
  report.orphanDetails = [];
  for (const id of report.orphanSubcollectionParents) {
    const subs = await readSubs(store, id);
    const counts = {};
    for (const sub of SUBCOLLECTIONS) counts[sub] = Object.keys(subs[sub]).length;
    report.orphanDetails.push({ id, subCounts: counts });
    for (const sub of SUBCOLLECTIONS) report.subCounts[sub] += counts[sub];
  }
  return report;
}

/**
 * 備份來源/模式防混用（E 項）：模擬備份不得用於真實 store、真實備份
 * 不得誤入模擬流程（隔離還原驗證除外，見 restore 的 isolated 例外）。
 * store.kind 由 adapter 標記（simstore='simulated'、live='live'）；
 * 無標記的替身 store 不強制（離線測試替身）。
 */
function assertBackupModeMatchesStore(store, payload, { allowLiveBackupInSimulated = false } = {}) {
  if (!payload || typeof payload.simulated !== 'boolean' || !store || !store.kind) return;
  if (store.kind === 'live' && payload.simulated) {
    throw new MigrationError('SIMULATED_BACKUP_ON_LIVE',
      '拒絕：模擬備份不得用於真實（live）store，避免模擬資料寫入線上');
  }
  if (store.kind === 'simulated' && !payload.simulated && !allowLiveBackupInSimulated) {
    throw new MigrationError('LIVE_BACKUP_IN_SIMULATED',
      '拒絕：真實備份不得用於模擬流程（僅隔離還原驗證 isolated full-replace 例外）');
  }
}

/** 增量盤點（item 3 + E2）：主文件/子集合指紋 + 刪除紀錄完整 ID 集合
 *  與內容指紋比對，列出新增/變更/遺失（僅 ID，不含內容）。 */
async function inventoryIncremental(store, backupPayload, { pageSize = 50 } = {}) {
  assertBackupModeMatchesStore(store, backupPayload);
  const before = backupPayload.docs || {};
  const beforeFp = {};
  for (const [id, entry] of Object.entries(before)) {
    const main = decodeValue(entry.main);
    const subs = decodeValue(entry.subs || { messages: {}, reads: {}, admin: {} });
    beforeFp[id] = {
      main: fingerprint(main), subs: subcollectionFingerprint(subs),
      orphan: !!entry.orphan,
    };
  }
  const current = {};
  const seen = new Set();
  await forEachMainPage(store, pageSize, async (id) => {
    seen.add(id);
    const main = await store.getMain(id);
    const subs = await readSubs(store, id);
    current[id] = {
      main: fingerprint(main ? main.data : null),
      subs: subcollectionFingerprint(subs), orphan: false,
    };
  });
  for (const id of await store.listAllMainRefIds()) {
    if (seen.has(id)) continue;
    const subs = await readSubs(store, id);
    current[id] = { main: fingerprint(null), subs: subcollectionFingerprint(subs), orphan: true };
  }
  const added = Object.keys(current).filter((id) => !has(beforeFp, id)).sort();
  const removed = Object.keys(beforeFp).filter((id) => !has(current, id)).sort();
  const changed = [];
  const subcollectionOnlyChanged = [];
  for (const id of Object.keys(current).sort()) {
    if (!has(beforeFp, id)) continue;
    const mainChanged = beforeFp[id].main !== current[id].main
      || beforeFp[id].orphan !== current[id].orphan;
    const subsChanged = beforeFp[id].subs !== current[id].subs;
    if (mainChanged || subsChanged) changed.push(id);
    if (!mainChanged && subsChanged) subcollectionOnlyChanged.push(id);
  }
  // E2：刪除紀錄完整 ID + 內容指紋（舊版完全未比對，只新增墓碑也看不見）
  const beforeTombFp = {};
  for (const [id, entry] of Object.entries(backupPayload.tombstones || {})) {
    beforeTombFp[id] = fingerprint(decodeValue(entry.data));
  }
  const currentTombFp = {};
  let cursor = null;
  do {
    const page = await store.listTombstonePage(cursor, pageSize);
    for (const id of page.ids) {
      const tomb = store.getTombstone ? await store.getTombstone(id) : null;
      currentTombFp[id] = fingerprint(tomb ? tomb.data : null);
    }
    cursor = page.nextCursor;
  } while (cursor);
  const tombstones = {
    added: Object.keys(currentTombFp).filter((id) => !has(beforeTombFp, id)).sort(),
    removed: Object.keys(beforeTombFp).filter((id) => !has(currentTombFp, id)).sort(),
    changed: Object.keys(currentTombFp)
      .filter((id) => has(beforeTombFp, id) && beforeTombFp[id] !== currentTombFp[id]).sort(),
  };
  return {
    added, removed, changed, subcollectionOnlyChanged,
    currentTotal: Object.keys(current).length,
    tombstones,
    tombstoneAdded: tombstones.added,
    tombstoneRemoved: tombstones.removed,
    tombstoneChanged: tombstones.changed,
    currentTombstoneTotal: Object.keys(currentTombFp).length,
    hasDifferences: added.length + removed.length + changed.length
      + tombstones.added.length + tombstones.removed.length
      + tombstones.changed.length > 0,
  };
}

/* ---------- backup ---------- */
async function collectBackupPayload(store, { pageSize = 50, simulated }) {
  // E 項：模擬/真實標記以 store.kind 為準，呼叫端標記不符即拒絕，
  // 避免真實資料被標成模擬（或反之）混用。
  if (store && store.kind) {
    const storeSimulated = store.kind === 'simulated';
    if (simulated !== undefined && !!simulated !== storeSimulated) {
      throw new MigrationError('BACKUP_MODE_MISMATCH',
        `備份模式標記與 store 不符：store.kind=${store.kind}，simulated=${!!simulated}`);
    }
    simulated = storeSimulated;
  }
  const docs = {};
  const seen = new Set();
  const addEntry = async (id, main, orphan) => {
    const subs = await readSubs(store, id);
    docs[id] = {
      main: encodeValue(main ? main.data : null),
      updateTime: main ? main.updateTime : null,
      orphan: !!orphan,
      subs: encodeValue(subs),
      fingerprint: fingerprint(main ? main.data : null),
      subFingerprint: subcollectionFingerprint(subs),
      subCounts: Object.fromEntries(
        SUBCOLLECTIONS.map((sub) => [sub, Object.keys(subs[sub]).length])),
    };
  };
  await forEachMainPage(store, pageSize, async (id) => {
    seen.add(id);
    await addEntry(id, await store.getMain(id), false);
  });
  // item 3：孤立子集合（父文件不存在）一併收錄，否則備份不完整、還原遺失
  for (const id of await store.listAllMainRefIds()) {
    if (!seen.has(id)) await addEntry(id, null, true);
  }
  const tombstones = {};
  let cursor = null;
  do {
    const page = await store.listTombstonePage(cursor, pageSize);
    for (const id of page.ids) {
      const t = await store.getTombstone(id);
      tombstones[id] = {
        data: encodeValue(t ? t.data : null),
        updateTime: t ? t.updateTime : null,
      };
    }
    cursor = page.nextCursor;
  } while (cursor);
  return {
    formatVersion: BACKUP_FORMAT_VERSION, simulated: !!simulated,
    source: {
      mode: simulated ? 'simulated' : 'live',
      collections: [MAIN_COLLECTION, TOMBSTONE_COLLECTION],
    },
    collections: [MAIN_COLLECTION, TOMBSTONE_COLLECTION], docs, tombstones,
  };
}

/**
 * 寫出備份：路徑守衛（拒 workspace/repo）+ chmod 600 + SHA-256 manifest sidecar。
 * dry-run 時只回傳將寫入的計數與 SHA，不落檔。
 */
async function backup(store, {
  outPath, pageSize = 50, simulated, dryRun = true, nowIso, previewToken = null,
}) {
  const resolved = assertBackupPathAllowed(outPath);
  const payload = await collectBackupPayload(store, { pageSize, simulated });
  const payloadText = canonicalStringify(payload);
  const digest = sha256(payloadText);
  const manifest = {
    formatVersion: BACKUP_FORMAT_VERSION, createdAt: nowIso || new Date().toISOString(),
    simulated: !!simulated, sha256: digest,
    counts: {
      docs: Object.keys(payload.docs).length,
      orphans: Object.values(payload.docs).filter((d) => d.orphan).length,
      tombstones: Object.keys(payload.tombstones).length,
      subDocs: Object.values(payload.docs).reduce(
        (acc, d) => acc + SUBCOLLECTIONS.reduce((a, s) => a + Object.keys(d.subs[s]).length, 0), 0),
    },
  };
  // F 項：實際落檔前核對預演權杖（dry-run 報告的 manifest SHA-256）；
  // 資料在預演後變動導致 SHA 不同時拒絕落檔，須重新預演。
  if (!dryRun && previewToken !== null && previewToken !== digest) {
    throw new MigrationError('PREVIEW_TOKEN_MISMATCH',
      '預演權杖不符：備份內容與 dry-run 預演不同（資料可能已變動），請重新預演');
  }
  if (!dryRun) {
    fs.writeFileSync(resolved, canonicalStringify({ manifest, payload }), { mode: 0o600 });
    fs.chmodSync(resolved, 0o600);
    fs.writeFileSync(`${resolved}.manifest.json`, JSON.stringify(manifest, null, 2), { mode: 0o600 });
    fs.chmodSync(`${resolved}.manifest.json`, 0o600);
  }
  return { dryRun, path: resolved, manifest, previewToken: digest };
}

function loadBackupFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed.manifest || !parsed.payload) {
    throw new MigrationError('BACKUP_FORMAT_INVALID', '備份檔格式不符（缺 manifest/payload）');
  }
  const digest = sha256(canonicalStringify(parsed.payload));
  if (digest !== parsed.manifest.sha256) {
    throw new MigrationError('BACKUP_SHA_MISMATCH', '備份 SHA-256 不符，拒絕還原');
  }
  if (![1, 2].includes(parsed.payload.formatVersion)) {
    throw new MigrationError('BACKUP_FORMAT_INVALID',
      `不支援的備份格式版本：${parsed.payload.formatVersion}`);
  }
  for (const c of parsed.payload.collections || []) {
    if (c !== MAIN_COLLECTION && c !== TOMBSTONE_COLLECTION) {
      throw new MigrationError('BACKUP_COLLECTION_NOT_ALLOWED', `備份含非 allowlist 集合：${c}`);
    }
  }
  // E 項：manifest 與 payload 的模擬/真實標記必須一致，來源模式須相符
  if (typeof parsed.payload.simulated !== 'boolean'
      || parsed.manifest.simulated !== parsed.payload.simulated) {
    throw new MigrationError('BACKUP_MODE_MISMATCH',
      '備份 manifest 與 payload 的 simulated 標記不一致，拒絕使用');
  }
  if (parsed.payload.source
      && parsed.payload.source.mode !== (parsed.payload.simulated ? 'simulated' : 'live')) {
    throw new MigrationError('BACKUP_MODE_MISMATCH',
      '備份 source.mode 與 simulated 標記不一致，拒絕使用');
  }
  if (parsed.payload.formatVersion === 2) {
    const cols = [...(parsed.payload.collections || [])].sort();
    if (JSON.stringify(cols) !== JSON.stringify([MAIN_COLLECTION, TOMBSTONE_COLLECTION].sort())) {
      throw new MigrationError('BACKUP_FORMAT_INVALID',
        'v2 備份 collections 必須恰為 feedback-test 與 feedback-test-deleted');
    }
  }
  return parsed;
}

/* ---------- restore（item 2：線上欄位級修復；完整替換僅限隔離環境） ---------- */
/**
 * restore(store, backupData, { onlyId, dryRun, ackCurrentBackup, pageSize,
 *   mode='field-repair'|'full-replace', isolated=false, live=false, fields,
 *   previewToken, maxConflictRetries, nowMs })
 * - field-repair（線上預設）：不倒退合併（A1）、備註四來源保全（A2）、
 *   fields 只允許明列遷移欄位且不順帶子文件（A3）；每筆以同一次讀取
 *   的版本在交易內重確認主文件/刪除紀錄/受影響子文件，衝突重讀重算
 *   有限重試，仍衝突記 conflictSkipped 整筆不寫；無法安全合併記
 *   halted 整筆不寫。已永久刪除者不復活。
 * - full-replace：整筆替換（含刪除現況子文件），僅限隔離環境；
 *   live 模式一律拒絕，未給 isolated 明確旗標也拒絕（腳本強制檢查）。
 * - dryRun 只讀：回傳差異摘要（differing/halted/plans codes）與
 *   previewToken，零寫入。實際執行若給 previewToken，須先以 dry-run
 *   重算核對，資料已變動（權杖不符）拒絕執行，禁止跳過預演（F 項）。
 */
function restorePreviewToken(report) {
  return sha256(canonicalStringify({
    mode: report.mode, onlyId: report.onlyId,
    differing: [...report.differing].sort(),
    halted: report.halted.map((h) => [h.id, h.codes]).sort(),
    skippedDeleted: [...report.skippedDeleted].sort(),
    skippedDeleting: [...(report.skippedDeleting || [])].sort(),
    // G2：含逐筆資料+計畫指紋（備份內容、現況內容、實際寫入計畫），
    // 任一變更（即使 action/codes 相同）權杖即不同，須重新預演。
    plans: report.plans.map((pl) => [pl.id, pl.action, pl.codes, pl.fp || null]).sort(),
    tombstoneFingerprints: [...(report.tombstoneFingerprints || [])].sort(),
    tombstonesPreserved: report.tombstonesPreserved,
    tombstonesToRestore: [...report.tombstonesToRestore].sort(),
    tombstoneConflicts: [...report.tombstoneConflicts].sort(),
  }));
}

async function restore(store, backupData, {
  onlyId = null, dryRun = true, ackCurrentBackup = false, pageSize = 50,
  mode = 'field-repair', isolated = false, live = false, fields = null,
  previewToken = null, maxConflictRetries = 3, nowMs = Date.now(),
} = {}) {
  if (!['field-repair', 'full-replace'].includes(mode)) {
    throw new MigrationError('RESTORE_MODE_INVALID',
      `還原模式不合法：${mode}（只允許 field-repair / full-replace）`);
  }
  if (mode === 'full-replace' && live) {
    throw new MigrationError('RESTORE_FULL_REPLACE_ONLINE_FORBIDDEN',
      '拒絕線上完整替換還原：線上只能欄位級修復（field-repair）；完整替換僅限隔離環境');
  }
  if (mode === 'full-replace' && !isolated) {
    throw new MigrationError('RESTORE_FULL_REPLACE_REQUIRES_ISOLATED',
      '拒絕完整替換還原：須明確指定隔離環境（--isolated-environment），且不得用於線上');
  }
  validateRepairFields(fields); // A3：任何寫入前先驗證，越界整批拒絕
  if (fields && mode === 'full-replace') {
    throw new MigrationError('FIELD_REPAIR_FIELDS_INVALID',
      'full-replace 不接受 fields（欄位限定僅適用 field-repair）');
  }
  const { payload } = backupData;
  // E 項防混用：模擬備份不得進 live；真實備份進模擬僅限隔離驗證
  assertBackupModeMatchesStore(store, payload, {
    allowLiveBackupInSimulated: isolated && mode === 'full-replace',
  });
  if (live && payload.simulated) {
    throw new MigrationError('SIMULATED_BACKUP_ON_LIVE',
      '拒絕：模擬備份不得用於線上還原');
  }
  if (!dryRun && previewToken !== null) {
    const preview = await restore(store, backupData, {
      onlyId, dryRun: true, ackCurrentBackup: true, pageSize,
      mode, isolated, live, fields, maxConflictRetries, nowMs,
    });
    if (preview.previewToken !== previewToken) {
      throw new MigrationError('PREVIEW_TOKEN_MISMATCH',
        '預演權杖不符：現況與 dry-run 預演不同（資料可能已變動），請重新預演後再執行');
    }
  }
  const ids = onlyId ? [onlyId] : Object.keys(payload.docs).sort();
  if (onlyId && !has(payload.docs, onlyId)) {
    throw new MigrationError('RESTORE_ID_NOT_IN_BACKUP', `備份中無此 ID：${onlyId}`);
  }
  const report = {
    dryRun, onlyId, mode, isolated: !!isolated, examined: 0, differing: [],
    restored: 0, repaired: 0, noop: 0, skippedDeleted: [], skippedDeleting: [], halted: [],
    conflictSkipped: [], tombstonesRestored: 0, tombstoneFingerprints: [],
    tombstonesPreserved: 0, tombstonesToRestore: [], tombstoneConflicts: [],
    plans: [],
    warning: mode === 'full-replace'
      ? '完整替換僅限隔離環境：會覆寫現況子文件；執行前先備份現況（--ack-current-backup）'
      : '欄位級修復：不倒退合併、保留備份後新訊息與刪除紀錄，私人備註保全後只回 admin/private',
  };
  if (!dryRun && !ackCurrentBackup) {
    throw new MigrationError('RESTORE_ACK_REQUIRED',
      '拒絕還原：請先備份現況，再加 --ack-current-backup 明確確認');
  }
  for (let i = 0; i < ids.length; i += pageSize) {
    for (const id of ids.slice(i, i + pageSize)) {
      report.examined++;
      const entry = payload.docs[id];
      const backupMain = decodeValue(entry.main);
      const backupSubs = decodeValue(entry.subs || { messages: {}, reads: {}, admin: {} });
      if (mode === 'full-replace') {
        const current = await store.getMain(id);
        const currentSubs = await readSubs(store, id);
        const differs = (!current && backupMain !== null)
          || (current && canonicalStringify(encodeValue(current.data))
            !== canonicalStringify(encodeValue(backupMain)))
          || canonicalStringify(encodeValue(currentSubs))
            !== canonicalStringify(encodeValue(backupSubs));
        if (differs) report.differing.push(id);
        report.plans.push({
          id, action: differs ? 'repair' : 'noop', codes: ['FULL_REPLACE'],
          fp: fingerprint({
            backupMain, backupSubs,
            currentMain: current ? current.data : null, currentSubs,
          }),
        });
        if (!differs) report.noop++;
        if (!dryRun) {
          await store.restoreDoc(id, { main: backupMain, subs: backupSubs });
          report.restored++;
        }
        continue;
      }
      // field-repair：讀取→計畫→交易核對；衝突重讀重算（A3）
      let attempts = 0;
      for (;;) {
        attempts++;
        const bundle = await readRepairBundle(store, id);
        const plan = planFieldRepair({
          backupMain, backupSubs,
          currentMain: bundle.main ? bundle.main.data : null,
          currentSubs: bundle.subs,
          hasTombstone: !!bundle.tombstone, fields, nowMs,
        });
        // G2 指紋：備份+現況（主文件/全部子集合/墓碑/版本）+實際計畫
        const planFp = fingerprint({
          backupMain, backupSubs,
          currentMain: bundle.main ? bundle.main.data : null,
          currentSubs: bundle.subs,
          tombstone: bundle.tombstone ? bundle.tombstone.data : null,
          versions: bundle.versions, plan: planFingerprint(plan),
        });
        if (plan.action === 'skip-deleted' || plan.action === 'skip-deleting') {
          if (plan.action === 'skip-deleted') report.skippedDeleted.push(id);
          else report.skippedDeleting.push(id);
          report.plans.push({ id, action: plan.action, codes: plan.codes, fp: planFp });
          break;
        }
        if (plan.action === 'halt') {
          report.halted.push({ id, codes: plan.codes });
          report.plans.push({ id, action: plan.action, codes: plan.codes, fp: planFp });
          break;
        }
        if (plan.action === 'noop') {
          report.noop++;
          report.plans.push({ id, action: plan.action, codes: plan.codes, fp: planFp });
          break;
        }
        // repair
        if (dryRun) {
          report.differing.push(id);
          report.plans.push({ id, action: plan.action, codes: plan.codes, fp: planFp });
          break;
        }
        try {
          await store.patchDocTx(id, bundle.versions, {
            mainSet: plan.mainSet, mainDelete: plan.mainDelete, subSets: plan.subSets,
          });
          report.differing.push(id);
          report.plans.push({ id, action: plan.action, codes: plan.codes, fp: planFp });
          report.repaired++; report.restored++;
          break;
        } catch (err) {
          if (err instanceof ConflictError && attempts <= maxConflictRetries) continue;
          if (err instanceof ConflictError) {
            report.conflictSkipped.push({ id, attempts });
            report.plans.push({
              id, action: 'conflict', codes: ['CONFLICT_VERSION_MISMATCH'], fp: planFp,
            });
            break;
          }
          throw err;
        }
      }
    }
  }
  if (!onlyId) {
    for (const [id, entry] of Object.entries(payload.tombstones || {})) {
      const current = store.getTombstone ? await store.getTombstone(id) : null;
      report.tombstoneFingerprints.push([id, fingerprint({
        backup: decodeValue(entry.data),
        current: current ? current.data : null,
      })]);
      if (mode === 'field-repair' && current) {
        // 永久刪除紀錄保留現況，不覆寫不刪除
        report.tombstonesPreserved++;
        continue;
      }
      if (mode === 'field-repair' && !current) {
        // 備份有刪除紀錄、現況遺失：主文件仍存在時建立墓碑會造成
        // 「墓碑但主文件未 deleting」矛盾，列衝突不寫；主文件已不存在
        // 才恢復刪除紀錄（防止同 ID 重建）。
        const main = await store.getMain(id);
        if (main) { report.tombstoneConflicts.push(id); continue; }
        report.tombstonesToRestore.push(id);
        if (!dryRun) {
          await store.restoreTombstone(id, { data: decodeValue(entry.data) });
          report.tombstonesRestored++;
        }
        continue;
      }
      report.tombstonesToRestore.push(id);
      if (!dryRun) {
        await store.restoreTombstone(id, { data: decodeValue(entry.data) });
        report.tombstonesRestored++;
      }
    }
  }
  report.previewToken = restorePreviewToken(report);
  report.diffSummary = {
    examined: report.examined,
    differing: report.differing.length,
    halted: report.halted.length,
    conflictSkipped: report.conflictSkipped.length,
    skippedDeleted: report.skippedDeleted.length,
    skippedDeleting: report.skippedDeleting.length,
    noop: report.noop,
    tombstonesToRestore: report.tombstonesToRestore.length,
    tombstoneConflicts: report.tombstoneConflicts.length,
  };
  return report;
}

/**
 * 隔離還原驗證（item 6 可執行指令後端）：把備份以 full-replace 還原到
 * 隔離 store，逐筆比對主文件/子集合指紋與刪除紀錄完整 ID+內容指紋
 * （E1：deletedAt 差 1 毫秒也檢出），隔離 store 中備份外多餘文件
 * 亦列不符。回傳 ok 與計數（不含內容）。
 */
async function verifyRestoreIsolated(isolatedStore, backupData) {
  const report = await restore(isolatedStore, backupData, {
    dryRun: false, ackCurrentBackup: true, mode: 'full-replace', isolated: true,
  });
  const mismatches = [];
  for (const [id, entry] of Object.entries(backupData.payload.docs)) {
    const main = await isolatedStore.getMain(id);
    const subs = await readSubs(isolatedStore, id);
    const mainOk = fingerprint(main ? main.data : null)
      === fingerprint(decodeValue(entry.main));
    const subsOk = subcollectionFingerprint(subs)
      === subcollectionFingerprint(decodeValue(entry.subs));
    if (!mainOk || !subsOk) mismatches.push(id);
  }
  // 備份外多餘主文件/孤立子集合
  for (const id of await isolatedStore.listAllMainRefIds()) {
    if (!has(backupData.payload.docs, id)) mismatches.push(`extra:${id}`);
  }
  let tombstonesOk = 0;
  const tombstoneMismatches = [];
  const backupTombstones = backupData.payload.tombstones || {};
  for (const [id, entry] of Object.entries(backupTombstones)) {
    const current = await isolatedStore.getTombstone(id);
    if (current && fingerprint(current.data) === fingerprint(decodeValue(entry.data))) {
      tombstonesOk++;
    } else {
      tombstoneMismatches.push(id);
      mismatches.push(`tombstone:${id}`);
    }
  }
  let cursor = null;
  do {
    const page = await isolatedStore.listTombstonePage(cursor, 50);
    for (const id of page.ids) {
      if (!has(backupTombstones, id)) {
        tombstoneMismatches.push(`extra:${id}`);
        mismatches.push(`tombstone-extra:${id}`);
      }
    }
    cursor = page.nextCursor;
  } while (cursor);
  return {
    ok: mismatches.length === 0,
    docs: Object.keys(backupData.payload.docs).length,
    orphans: Object.values(backupData.payload.docs).filter((d) => d.orphan).length,
    tombstones: tombstonesOk,
    tombstoneMismatches,
    restored: report.restored,
    mismatches,
  };
}

/* ---------- backfill（item 4：版本核對 + 進度狀態機） ---------- */
/**
 * 進度狀態機：每筆狀態 ∈ completed / halted / skipped / conflict / failed。
 * - completed：已寫入或 noop（真正完成，resume 才跳過）
 * - halted / skipped / conflict / failed：未完成，resume 必須重跑，
 *   彙總不得誤列為完成。
 * state v2 只存 ID/狀態/計數，不含內容。舊 v1 processedIds 無法證明
 * 完成，降為 failed 重跑判讀，不得直接略過（第二輪複審 B1）。
 */
const PROGRESS_STATUSES = ['completed', 'halted', 'skipped', 'conflict', 'failed'];
function loadState(statePath) {
  if (!statePath || !require('fs').existsSync(statePath)) {
    return {
      statusById: {}, stats: {}, legacyUnverifiedIds: [],
      stateMissing: true, version: null,
    };
  }
  let parsed;
  try {
    parsed = JSON.parse(require('fs').readFileSync(statePath, 'utf8'));
  } catch (err) {
    // 進度檔損壞無法證明完成：拒絕續跑略過，須人工確認後重跑
    throw new MigrationError('PROGRESS_STATE_INVALID',
      `進度檔無法解析（${err.message}），拒絕依此略過任何文件`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
      || (parsed.statusById !== undefined
        && (typeof parsed.statusById !== 'object' || parsed.statusById === null
          || Array.isArray(parsed.statusById)))) {
    throw new MigrationError('PROGRESS_STATE_INVALID',
      '進度檔格式不符（須為物件且 statusById 為物件），拒絕依此證明完成');
  }
  const statusById = { ...(parsed.statusById || {}) };
  const legacyUnverifiedIds = [];
  // B1/續跑：舊版 v1 processedIds 無逐筆狀態證明，不得視為 completed
  // 略過；一律降為 failed 待重跑判讀（冪等回填重跑安全）。v2 以外版本
  // 的 completed 同樣無法證明，降級重跑。
  const trusted = parsed.version === 2;
  for (const id of parsed.processedIds || []) {
    if (!statusById[id]) {
      statusById[id] = 'failed';
      legacyUnverifiedIds.push(id);
    }
  }
  if (!trusted) {
    for (const [id, st] of Object.entries(statusById)) {
      if (st === 'completed') {
        statusById[id] = 'failed';
        if (!legacyUnverifiedIds.includes(id)) legacyUnverifiedIds.push(id);
      }
    }
  }
  for (const [id, st] of Object.entries(statusById)) {
    if (!PROGRESS_STATUSES.includes(st)) {
      statusById[id] = 'failed'; // 未知狀態無法證明完成，重跑判讀
      if (!legacyUnverifiedIds.includes(id)) legacyUnverifiedIds.push(id);
    }
  }
  return {
    statusById, stats: parsed.stats || {},
    legacyUnverifiedIds: legacyUnverifiedIds.sort(), stateMissing: false,
    version: parsed.version ?? null,
  };
}
function saveState(statePath, state) {
  if (!statePath) return;
  const completedIds = Object.entries(state.statusById)
    .filter(([, st]) => st === 'completed').map(([id]) => id).sort();
  fs.writeFileSync(statePath, JSON.stringify({
    version: 2, updatedAt: new Date().toISOString(),
    statusById: state.statusById, processedIds: completedIds, stats: state.stats,
  }, null, 2), { mode: 0o600 });
  fs.chmodSync(statePath, 0o600);
}
function summarizeStatuses(statusById) {
  const counts = Object.fromEntries(PROGRESS_STATUSES.map((st) => [st, 0]));
  for (const st of Object.values(statusById)) if (st in counts) counts[st]++;
  return counts;
}

/**
 * backfill(store, { dryRun, pageSize, statePath, resume, maxConflictRetries, nowMs })
 * - 每筆 transaction 同時核對 main/private/messages/reads/墓碑版本（item 4），
 *   任一並行變更 → ConflictError，重讀重算有限次，仍衝突記 conflict（未完成）。
 * - 非衝突寫入失敗記 failed、保存 state 後往外拋；resume 重跑未完成筆。
 */
function backfillPreviewToken(report) {
  return sha256(canonicalStringify({
    examined: report.examined, written: report.written, noop: report.noop,
    // G2：逐筆資料+計畫指紋（主文件/private/messages/reads/墓碑/版本
    // +實際 mainSet/mainDelete/privateSet 雜湊），內容變更權杖必變。
    planFingerprints: [...(report.planFingerprints || [])].sort(),
    halted: report.halted.map((h) => [h.id, h.codes]).sort(),
    skipped: report.skipped.map((s) => [s.id, s.codes]).sort(),
    anomalies: report.anomalies.map((a) => [a.id, a.codes]).sort(),
    plans: (report.plans || []).map((pl) => [pl.id, pl.action, pl.codes]).sort(),
  }));
}

async function backfill(store, {
  dryRun = true, pageSize = 50, statePath = null, resume = false,
  maxConflictRetries = 3, nowMs = Date.now(), previewToken = null,
} = {}) {
  // F 項：實際執行若給預演權杖，先唯讀重算核對；不符拒絕執行。
  if (!dryRun && previewToken !== null) {
    const preview = await backfill(store, {
      dryRun: true, pageSize, maxConflictRetries, nowMs, statePath, resume,
    });
    if (preview.previewToken !== previewToken) {
      throw new MigrationError('PREVIEW_TOKEN_MISMATCH',
        '預演權杖不符：現況與 dry-run 預演不同（資料可能已變動），請重新預演後再執行');
    }
  }
  // resume 預演亦載入進度（唯讀）使預演權杖與執行範圍一致；不落檔。
  const state = resume
    ? loadState(statePath)
    : { statusById: {}, stats: {}, legacyUnverifiedIds: [] };
  const report = {
    dryRun, examined: 0, written: 0, noop: 0, halted: [], skipped: [],
    conflictSkipped: [], failed: [], resumedSkipped: 0, anomalies: [],
    legacyUnverifiedIds: state.legacyUnverifiedIds || [],
    plans: [], // 逐筆計畫代碼（僅 ID/action/codes，供預演權杖與差異摘要）
    planFingerprints: [], // G2 逐筆 [id, 資料+計畫雜湊]，不含內容
    statusCounts: null,
    statusById: null, // G1 逐筆完成證明（執行後供 unfreezeCheck 核對覆蓋）
  };
  const fingerprintById = new Map();
  const persist = () => {
    state.stats = {
      examined: report.examined, written: report.written, noop: report.noop,
      ...summarizeStatuses(state.statusById),
    };
    saveState(statePath, state);
  };
  const setStatus = (id, status) => {
    if (!dryRun) { state.statusById[id] = status; persist(); }
  };

  await forEachMainPage(store, pageSize, async (id) => {
    if (!dryRun && state.statusById[id] === 'completed') {
      report.resumedSkipped++; return; // 只跳過真正完成
    }
    report.examined++;
    let attempts = 0;
    let anomalyRecorded = false;
    for (;;) {
      attempts++;
      const bundle = await readDocBundle(store, id);
      const { main, priv, messages, reads, versions } = bundle;
      if (!main) {
        fingerprintById.set(id, fingerprint({ main: null, versions }));
        report.skipped.push({ id, codes: ['MAIN_MISSING'] });
        report.plans.push({ id, action: 'skip', codes: ['MAIN_MISSING'] });
        setStatus(id, 'skipped'); break;
      }
      const plan = planBackfill({
        id, main: main.data, privateDoc: priv ? priv.data : null, messages, reads, nowMs,
      });
      fingerprintById.set(id, fingerprint({
        main: main.data, private: priv ? priv.data : null,
        messages: bundle.messageDocs.map((d) => [d.id, d.data]),
        reads: bundle.readsDocs.map((d) => [d.id, d.data]),
        tombstone: bundle.tombstone ? bundle.tombstone.data : null,
        versions, plan: planFingerprint(plan),
      }));
      if (plan.anomalies.length && !anomalyRecorded) {
        report.anomalies.push({ id, codes: plan.anomalies });
        anomalyRecorded = true;
      }
      if (plan.action === 'halt') {
        report.halted.push({ id, codes: plan.codes, noteLengths: plan.noteLengths });
        report.plans.push({ id, action: 'halt', codes: plan.codes });
        setStatus(id, 'halted'); break;
      }
      if (plan.action === 'skip') {
        report.skipped.push({ id, codes: plan.codes });
        report.plans.push({ id, action: 'skip', codes: plan.codes });
        setStatus(id, 'skipped'); break;
      }
      if (plan.action === 'noop') {
        report.noop++; setStatus(id, 'completed');
        report.plans.push({ id, action: 'noop', codes: plan.codes });
        break;
      }
      if (dryRun) {
        report.written++;
        report.plans.push({ id, action: 'write', codes: plan.codes });
        break;
      } // dry-run：written 代表「將寫入」
      try {
        await store.applyBackfillTx(id, versions, {
          mainSet: plan.mainSet, mainDelete: plan.mainDelete, privateSet: plan.privateSet,
        });
        report.written++;
        report.plans.push({ id, action: 'write', codes: plan.codes });
        setStatus(id, 'completed');
        break;
      } catch (err) {
        if (err instanceof ConflictError && attempts <= maxConflictRetries) continue;
        if (err instanceof ConflictError) {
          report.conflictSkipped.push({ id, attempts });
          setStatus(id, 'conflict');
          break;
        }
        report.failed.push({ id, code: err.code || 'ERROR' });
        setStatus(id, 'failed'); // 中斷前保存，resume 重跑此筆
        throw err;
      }
    }
  });
  report.planFingerprints = [...fingerprintById.entries()].sort();
  // G1：逐筆狀態證明。dry-run 為預計狀態（unfreezeCheck 拒絕 dry 證明）；
  // 執行為實際狀態（含 resume 先前完成筆），供覆蓋核對。
  report.statusById = dryRun
    ? Object.fromEntries(report.plans.map((pl) => [pl.id,
      pl.action === 'halt' ? 'halted'
        : pl.action === 'skip' ? 'skipped' : 'completed']))
    : { ...state.statusById };
  report.statusCounts = dryRun
    ? {
      completed: report.written + report.noop,
      halted: report.halted.length, skipped: report.skipped.length,
      conflict: report.conflictSkipped.length, failed: report.failed.length,
    }
    : summarizeStatuses(state.statusById);
  if (!dryRun) persist();
  report.previewToken = backfillPreviewToken(report);
  report.diffSummary = {
    examined: report.examined,
    willWrite: dryRun ? report.written : undefined,
    written: dryRun ? undefined : report.written,
    noop: report.noop,
    halted: report.halted.length,
    skipped: report.skipped.length,
    conflictSkipped: report.conflictSkipped.length,
    resumedSkipped: report.resumedSkipped,
  };
  return report;
}

/**
 * 殘留檢查（item 5）：任一異常存在 clean=false 並列明細（僅 ID/代碼/計數）。
 * 涵蓋 messageSeq 異常、孤立子集合、adminNote 殘留、缺欄位、未讀不一致、
 * seq 連續性（缺號/重複/非整數/超過 messageSeq）、刪除紀錄不一致、halt。
 */
async function residualCheck(store, { pageSize = 50, nowMs = Date.now() } = {}) {
  const inv = await inventory(store, { pageSize, nowMs });
  const issues = [];
  const add = (id, code, detail) => issues.push(detail ? { id, code, detail } : { id, code });
  const fields = ['messageSeq', 'sortAt', 'statusSeq', 'userStatusUnread',
    'userUnreadCount', 'adminUnreadCount'];
  const seen = new Set();
  await forEachMainPage(store, pageSize, async (id) => {
    seen.add(id);
    const { main, priv, messages, reads, tombstone } = await readDocBundle(store, id);
    if (!main) return;
    const data = main.data;
    for (const f of fields) if (!has(data, f)) add(id, `MISSING_FIELD:${f}`);
    if (has(data, 'adminNote')) add(id, 'ADMIN_NOTE_RESIDUAL_IN_MAIN');
    if (priv && typeof priv.data.adminNote === 'string' && priv.data.adminNote.length > 1000) {
      add(id, 'PRIVATE_ADMIN_NOTE_OVER_LIMIT', { length: priv.data.adminNote.length });
    }
    // G3：private.adminNote 非字串為異常，既有資料保留、阻擋解凍
    if (priv && has(priv.data, 'adminNote') && typeof priv.data.adminNote !== 'string') {
      add(id, 'PRIVATE_ADMIN_NOTE_NON_STRING');
    }
    // messageSeq 異常
    const seqs = messages.map((m) => m && m.seq);
    const maxSeq = seqs.reduce((a, v) => (Number.isInteger(v) ? Math.max(a, v) : a), 0);
    if (has(data, 'messageSeq') && !isNonNegInt(data.messageSeq)) {
      add(id, 'MESSAGE_SEQ_INVALID_VALUE');
    } else if (messages.length > 0 && data.messageSeq !== maxSeq) {
      add(id, 'MESSAGE_SEQ_DIFFERS_FROM_MESSAGES_MAX',
        { messageSeq: data.messageSeq ?? null, maxSeq });
    } else if (messages.length === 0 && isNonNegInt(data.messageSeq) && data.messageSeq > 0) {
      // D1：有序號但沒有訊息
      add(id, 'MESSAGE_SEQ_WITHOUT_MESSAGES', { messageSeq: data.messageSeq });
    }
    // D2/D3：sortAt/statusSeq 型別或值域錯誤（舊版只在盤點標記、不阻擋解凍）
    if (has(data, 'sortAt') && !isTs(data.sortAt)) add(id, 'SORT_AT_INVALID_VALUE');
    if (has(data, 'statusSeq') && !isNonNegInt(data.statusSeq)) {
      add(id, 'STATUS_SEQ_INVALID_VALUE');
    }
    if (!Number.isFinite(data.createdAt) || data.createdAt <= 0) {
      add(id, 'CREATED_AT_INVALID_VALUE');
    }
    if (has(data, 'status') && typeof data.status !== 'string') {
      add(id, 'STATUS_INVALID_VALUE');
    }
    // 已讀進度異常：型別錯誤或超過訊息序號
    for (const party of ['user', 'admin']) {
      const r = reads[party];
      if (!r) continue;
      if (!isNonNegInt(r.lastReadSeq)) {
        add(id, `LAST_READ_SEQ_INVALID_VALUE:${party}`);
      } else if (r.lastReadSeq > maxSeq && messages.length > 0) {
        add(id, `LAST_READ_SEQ_EXCEEDS_MESSAGES_MAX:${party}`,
          { lastReadSeq: r.lastReadSeq, maxSeq });
      } else if (r.lastReadSeq > 0 && messages.length === 0) {
        add(id, `LAST_READ_SEQ_WITHOUT_MESSAGES:${party}`, { lastReadSeq: r.lastReadSeq });
      }
    }
    // seq 連續性
    if (seqs.some((v) => !Number.isInteger(v) || v < 1)) add(id, 'MESSAGE_SEQ_NON_POSITIVE_INT');
    const uniq = new Set(seqs.filter((v) => Number.isInteger(v)));
    if (uniq.size !== seqs.filter((v) => Number.isInteger(v)).length) {
      add(id, 'MESSAGE_SEQ_DUPLICATE');
    }
    if (maxSeq > 0) {
      const missing = [];
      for (let i = 1; i <= maxSeq; i++) if (!uniq.has(i)) missing.push(i);
      if (missing.length) add(id, 'MESSAGE_SEQ_GAP', { missingCount: missing.length, maxSeq });
    }
    // 未讀不一致：異常值，或 messages 存在時與 reads 推導不符
    for (const f of ['userUnreadCount', 'adminUnreadCount']) {
      if (has(data, f) && !isNonNegInt(data[f])) add(id, `UNREAD_INVALID_VALUE:${f}`);
    }
    if (messages.length > 0
        && isNonNegInt(data.userUnreadCount) && isNonNegInt(data.adminUnreadCount)) {
      const derived = deriveUnread(data, messages, reads);
      // 計數可因多則未讀累加 >1，推導僅判 0/非0 方向是否一致
      if ((data.userUnreadCount > 0) !== (derived.user > 0)
          || (data.adminUnreadCount > 0) !== (derived.admin > 0)) {
        add(id, 'UNREAD_INCONSISTENT_WITH_MESSAGES_READS', {
          userUnreadCount: data.userUnreadCount, adminUnreadCount: data.adminUnreadCount,
          derivedUser: derived.user, derivedAdmin: derived.admin,
        });
      }
    }
    if (has(data, 'userStatusUnread') && typeof data.userStatusUnread !== 'boolean') {
      add(id, 'USER_STATUS_UNREAD_INVALID_VALUE');
    }
    // 刪除紀錄不一致
    if (data.deleting === true && !tombstone) add(id, 'DELETING_WITHOUT_TOMBSTONE');
    if (tombstone && data.deleting !== true) add(id, 'TOMBSTONE_BUT_MAIN_NOT_DELETING');
    if (tombstone && !(tombstone.data && isTs(tombstone.data.deletedAt))) {
      add(id, 'TOMBSTONE_MISSING_OR_INVALID_DELETED_AT');
    }
  });
  // 孤立子集合 + 墓碑殘留子集合
  for (const detail of inv.orphanDetails || []) {
    add(detail.id, 'ORPHAN_SUBCOLLECTION', { subCounts: detail.subCounts });
    const tombstone = store.getTombstone ? await store.getTombstone(detail.id) : null;
    if (tombstone) add(detail.id, 'TOMBSTONE_WITH_ORPHAN_SUBCOLLECTIONS');
    else add(detail.id, 'ORPHAN_WITHOUT_TOMBSTONE');
  }
  // D4：全部刪除紀錄逐筆核對（含無主文件、無孤立子集合者）
  for (const anomaly of inv.tombstoneAnomalies || []) {
    for (const code of anomaly.codes) add(anomaly.id, code);
  }
  // 盤點異常（sortAt/statusSeq/messageSeq 等保留異常值）一律阻擋解凍，
  // 不得只列在盤點報告卻讓 residualCheck 回 clean=true（D2/D3）。
  for (const anomaly of inv.anomalies) {
    for (const code of anomaly.codes) add(anomaly.id, `ANOMALY:${code}`);
  }
  for (const halt of inv.halts) add(halt.id, `HALT:${halt.codes.join(',')}`);
  return {
    missingFields: inv.missingFields,
    adminNoteResidualCount: inv.adminNoteResidual.length,
    adminNoteResidual: inv.adminNoteResidual,
    orphanSubcollectionParents: inv.orphanSubcollectionParents,
    halts: inv.halts,
    planSummary: inv.planSummary,
    anomalies: inv.anomalies,
    tombstoneAnomalies: inv.tombstoneAnomalies || [],
    total: inv.total,
    tombstones: inv.tombstones,
    issues,
    clean: issues.length === 0,
  };
}

/**
 * 解凍判定（D 項）：盤點 + 殘留檢查 + 未處理回填進度共同決定。
 * 唯讀，不寫任何資料。ready=false 時 reasons 逐項列明；呼叫端
 * （CLI check-unfreeze）以非零 exit code 明確失敗，不得以腳本
 * 正常退出視為驗收通過。
 * 進度證明：給 statePath（v2 state 檔）及/或 backfillReport（實際
 * 執行報告，須含逐筆 statusById）；證明須逐筆涵蓋現存每一筆回報
 * 且皆 completed，空/缺筆/錯誤版本/過時（含已不存在 ID）/dry-run
 * 證明皆不放行（G1）。skipped（含 deleting 進行中）亦阻擋解凍。
 */
async function unfreezeCheck(store, {
  pageSize = 50, nowMs = Date.now(), statePath = null, backfillReport = null,
} = {}) {
  const inv = await inventory(store, { pageSize, nowMs });
  const residual = await residualCheck(store, { pageSize, nowMs });
  const reasons = [];
  if (!residual.clean) {
    reasons.push({
      code: 'RESIDUAL_ISSUES', count: residual.issues.length,
      issues: residual.issues,
    });
  }
  const missingTotal = Object.values(inv.missingFields).reduce((a, b) => a + b, 0);
  if (missingTotal > 0) {
    reasons.push({ code: 'MISSING_FIELDS', missingFields: inv.missingFields });
  }
  if (inv.adminNoteResidual.length) {
    reasons.push({ code: 'ADMIN_NOTE_RESIDUAL', count: inv.adminNoteResidual.length });
  }
  if (inv.anomalies.length) {
    reasons.push({ code: 'INVENTORY_ANOMALIES', anomalies: inv.anomalies });
  }
  if (inv.halts.length) reasons.push({ code: 'INVENTORY_HALTS', halts: inv.halts });
  if (inv.orphanSubcollectionParents.length) {
    reasons.push({
      code: 'ORPHAN_SUBCOLLECTIONS', ids: inv.orphanSubcollectionParents,
    });
  }
  if ((inv.tombstoneAnomalies || []).length) {
    reasons.push({ code: 'TOMBSTONE_ANOMALIES', anomalies: inv.tombstoneAnomalies });
  }
  if (inv.deleting.length) {
    reasons.push({ code: 'DELETING_IN_PROGRESS', ids: inv.deleting });
  }
  // G1 進度證明覆蓋核對：證明必須有效（v2 / 實際執行報告）、逐筆
  // 涵蓋現存每一筆回報且皆為 completed；空證明、缺筆、錯誤版本、
  // dry-run 報告、含已不存在 ID 的過時證明一律拒絕解凍。只看
  // 未處理「數量」會讓空 statusById 在有回報時誤判 ready。
  const currentIds = [];
  await forEachMainPage(store, pageSize, async (id) => { currentIds.push(id); });
  currentIds.sort();
  let unresolvedProgress = { halted: 0, skipped: 0, conflict: 0, failed: 0 };
  const validateProof = (label, statusById) => {
    if (!statusById || typeof statusById !== 'object' || Array.isArray(statusById)) {
      reasons.push({ code: 'PROGRESS_PROOF_INVALID', proof: label });
      return;
    }
    const missingIds = currentIds.filter((id) => !(id in statusById));
    const incompleteIds = currentIds.filter(
      (id) => id in statusById && statusById[id] !== 'completed');
    const staleIds = Object.keys(statusById)
      .filter((id) => !currentIds.includes(id)).sort();
    if (missingIds.length) {
      reasons.push({ code: 'PROGRESS_PROOF_INCOMPLETE', proof: label, missingIds });
    }
    if (incompleteIds.length) {
      reasons.push({
        code: 'PROGRESS_PROOF_INCOMPLETE', proof: label,
        incomplete: incompleteIds.map((id) => ({ id, status: statusById[id] })),
      });
    }
    if (staleIds.length) {
      reasons.push({ code: 'PROGRESS_PROOF_STALE', proof: label, staleIds });
    }
    const counts = summarizeStatuses(statusById);
    for (const k of Object.keys(unresolvedProgress)) {
      unresolvedProgress[k] = Math.max(unresolvedProgress[k], counts[k]);
    }
    // 未知狀態值無法證明完成（summarizeStatuses 不計入，另行阻擋）
    const unknownIds = Object.entries(statusById)
      .filter(([, st]) => !PROGRESS_STATUSES.includes(st)).map(([id]) => id).sort();
    if (unknownIds.length) {
      reasons.push({ code: 'PROGRESS_PROOF_INVALID', proof: label, unknownIds });
    }
  };
  if (!backfillReport && !statePath) {
    reasons.push({ code: 'PROGRESS_PROOF_NOT_PROVIDED' });
  }
  if (backfillReport) {
    if (backfillReport.dryRun) {
      reasons.push({ code: 'PROGRESS_PROOF_DRY_RUN' });
    } else if (!backfillReport.statusById) {
      // 只有 statusCounts 彙總數量不足以證明逐筆完成（G1）
      reasons.push({ code: 'PROGRESS_PROOF_INCOMPLETE', proof: 'backfillReport',
        missingIds: currentIds });
    } else {
      validateProof('backfillReport', backfillReport.statusById);
    }
  }
  if (statePath) {
    let state = null;
    try {
      state = loadState(statePath);
    } catch (err) {
      if (!(err instanceof MigrationError)) throw err;
      reasons.push({ code: 'PROGRESS_STATE_INVALID', detail: err.code });
    }
    if (state) {
      if (state.stateMissing) {
        reasons.push({ code: 'PROGRESS_STATE_MISSING', statePath });
      } else if (state.version !== 2) {
        reasons.push({
          code: 'PROGRESS_STATE_VERSION_INVALID', version: state.version,
        });
        validateProof('statePath', state.statusById);
      } else {
        validateProof('statePath', state.statusById);
      }
      if (state.legacyUnverifiedIds.length) {
        reasons.push({
          code: 'PROGRESS_LEGACY_UNVERIFIED', ids: state.legacyUnverifiedIds,
        });
      }
    }
  }
  const unresolvedTotal = Object.values(unresolvedProgress).reduce((a, b) => a + b, 0);
  if (unresolvedTotal > 0) {
    reasons.push({ code: 'UNRESOLVED_BACKFILL_PROGRESS', counts: unresolvedProgress });
  }
  return {
    ready: reasons.length === 0,
    clean: reasons.length === 0,
    reasons,
    unresolvedProgress,
    inventory: {
      total: inv.total, tombstones: inv.tombstones,
      missingFields: inv.missingFields,
      adminNoteResidualCount: inv.adminNoteResidual.length,
      anomalies: inv.anomalies, halts: inv.halts,
      orphanSubcollectionParents: inv.orphanSubcollectionParents,
      tombstoneAnomalies: inv.tombstoneAnomalies || [],
      planSummary: inv.planSummary,
    },
    residual: {
      clean: residual.clean, issues: residual.issues,
      halts: residual.halts, planSummary: residual.planSummary,
    },
  };
}

module.exports = {
  BACKUP_FORMAT_VERSION, forEachMainPage, readDocBundle, readSubs,
  inventory, inventoryIncremental, collectBackupPayload, backup, loadBackupFile,
  restore, verifyRestoreIsolated, backfill, residualCheck, unfreezeCheck,
  assertBackupModeMatchesStore, readRepairBundle,
  loadState, saveState, summarizeStatuses, PROGRESS_STATUSES,
};

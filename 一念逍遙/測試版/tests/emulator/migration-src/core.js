'use strict';
/**
 * core.js — 純邏輯，零依賴，不碰任何網路 / Firebase。
 *
 * 重要前提：firebase-admin（Admin SDK）會繞過 Firestore Security Rules。
 * 因此本檔把候選 Rules（firestore-dialogue.rules.draft，
 * SHA-256 d05a7250ce59beb5f3b3631f245a0142da4b88634721b367006778db27fb4e2f）
 * 的回填約束在腳本端自我強制，確保寫入的資料與 Rules 一致，
 * 之後 client 端寫入不會被 Rules 拒絕。不能假設 Rules 會擋下錯誤回填。
 *
 * 報告紀律：所有 plan / report 物件只含文件 ID、欄位名、長度、代碼，
 * 絕不含 adminNote 內容、回報內文、email。
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAIN_COLLECTION = 'feedback-test';
const TOMBSTONE_COLLECTION = 'feedback-test-deleted';
const SUBCOLLECTIONS = ['messages', 'reads', 'admin'];
const ADMIN_NOTE_MAX = 1000;
// 確定性分隔標記（不含時間戳，保證冪等：重跑不會重複附加）
const MERGE_SEPARATOR = '\n--- 遷移合併（主文件殘留備註）---\n';
const HANDLED_STATUSES = ['處理中', '已修復', '已結案']; // 待處理 以外視為管理員已接手

class MigrationError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
class ConflictError extends MigrationError {
  constructor(id) { super('CONFLICT', `文件 ${id} 在讀取後被並行修改（updateTime 不符）`); this.id = id; }
}

/* ---------- Timestamp 表示法 ---------- */
// 模擬與備份 JSON 中以 { __tsMs: <毫秒> } 表示 Firestore Timestamp；
// live adapter 負責與 admin.firestore.Timestamp 互轉。
const ts = (ms) => ({ __tsMs: ms });
const isTs = (v) => !!v && typeof v === 'object' && Number.isFinite(v.__tsMs)
  && Object.keys(v).length === 1;

const has = (obj, key) => !!obj && Object.prototype.hasOwnProperty.call(obj, key);
const isNonNegInt = (v) => Number.isInteger(v) && v >= 0;
// 深複製須保留特殊值（NaN/Infinity/-0/Bytes/Date），不可用 JSON 往返（會遺失型別）
function clone(v) {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Date) return new Date(v.getTime());
  if (v instanceof Uint8Array) return new Uint8Array(v);
  if (Array.isArray(v)) return v.map(clone);
  const out = {};
  for (const [k, val] of Object.entries(v)) out[k] = clone(val);
  return out;
}

/* ---------- allowlist / 路徑守衛 ---------- */
function assertCollectionAllowed(name) {
  if (name === MAIN_COLLECTION || name === TOMBSTONE_COLLECTION) return name;
  throw new MigrationError('COLLECTION_NOT_ALLOWED',
    `拒絕操作集合「${name}」：allowlist 只允許 ${MAIN_COLLECTION}、${TOMBSTONE_COLLECTION} 及其子集合 ${SUBCOLLECTIONS.join('/')}（正式集合 feedback 一律拒絕）`);
}
function assertSubcollectionAllowed(name) {
  if (SUBCOLLECTIONS.includes(name)) return name;
  throw new MigrationError('SUBCOLLECTION_NOT_ALLOWED',
    `拒絕操作子集合「${name}」：allowlist 只允許 ${SUBCOLLECTIONS.join('/')}`);
}

/**
 * 備份輸出守衛：真實備份含私人備註，絕不寫入 workspace / repo。
 * 拒絕條件：位於 ~/workspace 之下、位於本腳本目錄之下、
 * 或任一上層目錄含 .git（repo 內）。模擬備份請寫 /tmp。
 */
function assertBackupPathAllowed(filePath) {
  if (!path.isAbsolute(filePath)) {
    throw new MigrationError('BACKUP_PATH_NOT_ABSOLUTE', '備份路徑必須是絕對路徑（工作區外）');
  }
  const resolved = path.resolve(filePath);
  const workspace = path.join(os.homedir(), 'workspace');
  const scriptsDir = path.resolve(__dirname, '..');
  const under = (dir) => resolved === dir || resolved.startsWith(dir + path.sep);
  if (under(workspace) || under(scriptsDir)) {
    throw new MigrationError('BACKUP_PATH_IN_WORKSPACE',
      '拒絕把備份寫入 workspace / 腳本目錄：真實備份須放在工作區外（模擬請用 /tmp）');
  }
  let dir = path.dirname(resolved);
  for (let i = 0; i < 12; i++) {
    if (fs.existsSync(path.join(dir, '.git'))) {
      throw new MigrationError('BACKUP_PATH_IN_REPO', `拒絕把備份寫入 git repo 內（${dir}）`);
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return resolved;
}

/**
 * 線上執行多重確認守衛（純函式，可測）。
 * 需要：--live、--confirm-project 與環境變數 MIGRATION_PROJECT_ID 一致、
 * --confirm-collection=feedback-test、環境變數 GOOGLE_APPLICATION_CREDENTIALS
 * 只給「路徑」（值不進程式碼/報告）、寫入操作另需 --execute。
 */
function validateLiveGuards(opts, env, { write }) {
  const problems = [];
  if (!opts.live) problems.push('缺少 --live');
  if (write && !opts.execute) problems.push('寫入操作缺少 --execute（預設 dry-run）');
  if (!opts.confirmProject) problems.push('缺少 --confirm-project=<專案ID>');
  if (!env.MIGRATION_PROJECT_ID) problems.push('環境變數 MIGRATION_PROJECT_ID 未設定');
  if (opts.confirmProject && env.MIGRATION_PROJECT_ID
      && opts.confirmProject !== env.MIGRATION_PROJECT_ID) {
    problems.push('--confirm-project 與 MIGRATION_PROJECT_ID 不一致');
  }
  if (opts.confirmCollection !== MAIN_COLLECTION) {
    problems.push(`缺少 --confirm-collection=${MAIN_COLLECTION}`);
  }
  if (!env.GOOGLE_APPLICATION_CREDENTIALS) {
    problems.push('環境變數 GOOGLE_APPLICATION_CREDENTIALS（憑證檔路徑）未設定');
  } else if (!path.isAbsolute(env.GOOGLE_APPLICATION_CREDENTIALS)) {
    problems.push('GOOGLE_APPLICATION_CREDENTIALS 必須是絕對路徑');
  } else if (path.resolve(env.GOOGLE_APPLICATION_CREDENTIALS)
      .startsWith(path.join(os.homedir(), 'workspace') + path.sep)) {
    problems.push('憑證檔不得放在 workspace 內');
  }
  if (problems.length) {
    throw new MigrationError('LIVE_GUARD_FAILED', `線上執行守衛未通過：${problems.join('；')}`);
  }
  return true;
}

/* ---------- 未讀判定表 ---------- */
/**
 * 僅在欄位缺失時用來推導，結果必為 0 或 1（Rules 回填僅允許 0/1）。
 * messages 存在：依 reads/<party>.lastReadSeq 之後有無對方訊息判定。
 * 無 messages（舊回報）：admin = 無 reply 且待處理 ? 1 : 0；
 * user = 有 reply 且無 reads/user 已讀證據 ? 1 : 0。
 */
function deriveUnread(main, messages, reads) {
  const reply = typeof main.reply === 'string' && main.reply.length > 0;
  const status = typeof main.status === 'string' ? main.status : '待處理';
  if (messages.length > 0) {
    const lastRead = (party) => {
      const r = reads[party];
      return r && isNonNegInt(r.lastReadSeq) ? r.lastReadSeq : 0;
    };
    const hasAfter = (role, seq) => messages.some(
      (m) => m && m.role === role && Number.isInteger(m.seq) && m.seq > seq);
    return {
      user: hasAfter('admin', lastRead('user')) ? 1 : 0,
      admin: hasAfter('user', lastRead('admin')) ? 1 : 0,
      basis: 'messages+reads',
    };
  }
  return {
    admin: (!reply && status === '待處理') ? 1 : 0,
    user: (reply && !reads.user) ? 1 : 0,
    basis: 'legacy-reply-status',
  };
}

/* ---------- 私人備註合併 ---------- */
/**
 * 回傳 { action, merged?, lengths }，action ∈
 *  none（主文件無殘留）| move（新空舊有）| equal（相等，只刪主文件欄位）
 *  already-merged（先前已合併，只刪主文件欄位，冪等）
 *  merge（兩者不同，確定性分隔標記合併）| halt-too-long | halt-non-string
 * 不回傳備註內容給報告層以外的呼叫者時請注意：merged 僅供寫入 private。
 */
function planAdminNoteMerge(mainNote, privateNote) {
  const lengths = {
    main: typeof mainNote === 'string' ? mainNote.length : null,
    private: typeof privateNote === 'string' ? privateNote.length : null,
  };
  // G3：既有 private.adminNote 非字串（物件/數字等異常型別）整筆停手，
  // 絕不視為空字串以主文件備註覆蓋，兩邊原資料完整保留待人工處置。
  if (privateNote !== undefined && typeof privateNote !== 'string') {
    return { action: 'halt-non-string-private', lengths };
  }
  if (mainNote === undefined) return { action: 'none', lengths };
  if (typeof mainNote !== 'string') return { action: 'halt-non-string', lengths };
  const priv = typeof privateNote === 'string' ? privateNote : '';
  if (mainNote === '') return { action: 'equal', lengths }; // 空字串殘留：只刪欄位
  if (priv === '') {
    return mainNote.length <= ADMIN_NOTE_MAX
      ? { action: 'move', merged: mainNote, lengths }
      : { action: 'halt-too-long', lengths };
  }
  if (priv === mainNote) return { action: 'equal', lengths };
  // 已合併判準涵蓋任一分隔段（不只尾段）：還原重跑時備份備註可能已在
  // private 中段，仍不得重複附加（冪等）。
  if (priv.endsWith(MERGE_SEPARATOR + mainNote)
      || priv.includes(MERGE_SEPARATOR + mainNote + MERGE_SEPARATOR)
      || priv.startsWith(mainNote + MERGE_SEPARATOR)) {
    return { action: 'already-merged', lengths };
  }
  const merged = priv + MERGE_SEPARATOR + mainNote;
  return merged.length <= ADMIN_NOTE_MAX
    ? { action: 'merge', merged, lengths: { ...lengths, merged: merged.length } }
    : { action: 'halt-too-long', lengths: { ...lengths, merged: merged.length } };
}

/* ---------- 單筆回填計畫 ---------- */
/**
 * planBackfill({ id, main, privateDoc, messages, reads, nowMs })
 * messages: [{role, seq, ...}]；reads: { user?: {...}, admin?: {...} }
 * 回傳 { id, action: 'write'|'noop'|'halt'|'skip', codes[], anomalies[],
 *        mainSet, mainDelete[], privateSet|null, noteLengths? }
 * halt/skip 保證不寫任何欄位。已有值一律保留不改，異常只標記。
 */
function planBackfill({ id, main, privateDoc, messages = [], reads = {}, nowMs }) {
  const plan = {
    id, action: 'noop', codes: [], anomalies: [], notes: [],
    mainSet: {}, mainDelete: [], privateSet: null,
  };
  const halt = (code) => { plan.action = 'halt'; plan.codes.push(code); return plan; };

  if (!main || typeof main !== 'object') return halt('MAIN_MISSING');
  if (main.deleting === true) {
    plan.action = 'skip'; plan.codes.push('SKIP_DELETING_TOMBSTONE_FLOW');
    return plan;
  }
  // createdAt 無效 → 整筆 halt 不寫（sortAt 無從換算，資料本身可疑）
  if (!Number.isFinite(main.createdAt) || main.createdAt <= 0) {
    return halt('CREATED_AT_INVALID');
  }

  const maxSeq = messages.reduce(
    (acc, m) => (m && Number.isInteger(m.seq) ? Math.max(acc, m.seq) : acc), 0);

  // messageSeq：缺失僅能補 0；已有 messages 且 maxSeq>0 卻缺失 → halt（補 0 會與訊息矛盾）
  if (!has(main, 'messageSeq')) {
    if (messages.length > 0 && maxSeq > 0) return halt('MESSAGE_SEQ_MISSING_BUT_MESSAGES_EXIST');
    plan.mainSet.messageSeq = 0; plan.codes.push('BACKFILL_MESSAGE_SEQ_0');
  } else if (!isNonNegInt(main.messageSeq)) {
    plan.anomalies.push('MESSAGE_SEQ_INVALID_VALUE_KEPT');
  } else if (messages.length > 0 && maxSeq !== main.messageSeq) {
    plan.anomalies.push('MESSAGE_SEQ_DIFFERS_FROM_MESSAGES_MAX_KEPT');
  } else if (messages.length === 0 && main.messageSeq > 0) {
    // D1：有序號卻無任何訊息，序號指向不存在的訊息，異常保留並阻擋解凍
    plan.anomalies.push('MESSAGE_SEQ_WITHOUT_MESSAGES_KEPT');
  }

  // sortAt：缺失一律 = createdAt(ms) 換算 Timestamp（Rules 唯一允許的回填值；
  // 不用 replyAt/lastMessageAt，否則 client 路徑會被拒、資料也不一致）。
  // 顯示排序由 client sortKey = max(sortAt, ...) 推導，不靠回填值。
  if (!has(main, 'sortAt')) {
    plan.mainSet.sortAt = ts(main.createdAt); plan.codes.push('BACKFILL_SORT_AT_FROM_CREATED_AT');
  } else if (!isTs(main.sortAt)) {
    plan.anomalies.push('SORT_AT_INVALID_VALUE_KEPT');
  }

  // statusSeq / userStatusUnread：狀態不變（本腳本永不改 status）→ 補 0 / false
  if (!has(main, 'statusSeq')) {
    plan.mainSet.statusSeq = 0; plan.codes.push('BACKFILL_STATUS_SEQ_0');
  } else if (!isNonNegInt(main.statusSeq)) {
    plan.anomalies.push('STATUS_SEQ_INVALID_VALUE_KEPT');
  }
  if (!has(main, 'userStatusUnread')) {
    plan.mainSet.userStatusUnread = false; plan.codes.push('BACKFILL_USER_STATUS_UNREAD_FALSE');
  } else if (typeof main.userStatusUnread !== 'boolean') {
    plan.anomalies.push('USER_STATUS_UNREAD_INVALID_VALUE_KEPT');
  }

  // 未讀：已有值保留（異常只標記、不夾擠）；缺失依判定表補 0/1
  const derived = deriveUnread(main, messages, reads);
  for (const [field, value] of [['userUnreadCount', derived.user],
                                ['adminUnreadCount', derived.admin]]) {
    if (!has(main, field)) {
      plan.mainSet[field] = value;
      plan.codes.push(`BACKFILL_${field === 'userUnreadCount' ? 'USER' : 'ADMIN'}_UNREAD_${value}`);
    } else if (!isNonNegInt(main[field])) {
      plan.anomalies.push(`${field.toUpperCase()}_INVALID_VALUE_KEPT`);
    } else if (main[field] !== value && messages.length === 0) {
      plan.notes.push(`${field.toUpperCase()}_EXISTING_DIFFERS_FROM_DERIVED_KEPT`);
    }
  }

  // 私人備註：主文件殘留 adminNote → 合併進 admin/private 後 deleteField
  const privateNote = privateDoc ? privateDoc.adminNote : undefined;
  if (typeof privateNote === 'string' && privateNote.length > ADMIN_NOTE_MAX) {
    plan.anomalies.push('PRIVATE_ADMIN_NOTE_OVER_LIMIT_KEPT');
  }
  const notePlan = planAdminNoteMerge(main.adminNote, privateNote);
  plan.noteLengths = notePlan.lengths;
  if (notePlan.action === 'halt-too-long') return halt('ADMIN_NOTE_MERGE_OVER_1000_KEEP_MAIN');
  if (notePlan.action === 'halt-non-string') return halt('ADMIN_NOTE_NON_STRING_KEEP_MAIN');
  if (notePlan.action === 'halt-non-string-private') {
    return halt('PRIVATE_ADMIN_NOTE_NON_STRING_KEEP_ALL');
  }
  if (notePlan.action === 'move' || notePlan.action === 'merge') {
    plan.privateSet = { adminNote: notePlan.merged, updatedAt: nowMs };
    plan.mainDelete.push('adminNote');
    plan.codes.push(notePlan.action === 'move' ? 'ADMIN_NOTE_MOVE_TO_PRIVATE' : 'ADMIN_NOTE_MERGE_TO_PRIVATE');
  } else if (notePlan.action === 'equal' || notePlan.action === 'already-merged') {
    plan.mainDelete.push('adminNote');
    plan.codes.push('ADMIN_NOTE_DELETE_RESIDUAL_FROM_MAIN');
  }

  if (Object.keys(plan.mainSet).length || plan.mainDelete.length || plan.privateSet) {
    plan.action = 'write';
  }
  return plan;
}

/* ---------- 刪除控管（Rules 回滾情境） ---------- */
/**
 * guardDelete：刪除主文件的唯一合法順序檢查。
 * 新 Rules：deleting=true + feedback-test-deleted 墓碑 + 子集合先清
 * （messages → reads → admin）才可刪主文件。
 * Rules 回滾到舊版期間：舊流程可直接刪主文件、孤立子集合，
 * 因此只要子集合非空或墓碑流程進行中，一律禁止刪除。
 * 回傳 { allowed, blockers[], requiredOrder[] }
 */
function guardDelete({ main, hasTombstone, subCounts, rulesVersion }) {
  const blockers = [];
  const subs = SUBCOLLECTIONS.filter((s) => (subCounts[s] || 0) > 0);
  if (rulesVersion === 'old') {
    if (subs.length) blockers.push(`RULES_ROLLED_BACK_OLD_FLOW_WOULD_ORPHAN:${subs.join(',')}`);
    if (main && main.deleting === true) blockers.push('RULES_ROLLED_BACK_DELETING_IN_PROGRESS');
    if (hasTombstone) blockers.push('RULES_ROLLED_BACK_TOMBSTONE_EXISTS');
  } else {
    if (!main) blockers.push('MAIN_MISSING');
    else if (main.deleting !== true) blockers.push('DELETING_NOT_TRUE');
    if (!hasTombstone) blockers.push('TOMBSTONE_MISSING');
    if (subs.length) blockers.push(`SUBCOLLECTIONS_NOT_CLEANED:${subs.join(',')}`);
  }
  return {
    allowed: blockers.length === 0,
    blockers,
    requiredOrder: ['set deleting=true', 'create feedback-test-deleted tombstone',
      'delete messages', 'delete reads', 'delete admin/private', 'delete main'],
  };
}

/* ---------- 備份 canonical JSON + SHA ---------- */
function canonicalStringify(value) {
  if (typeof value === 'number' && !Number.isFinite(value)) return JSON.stringify(String(value));
  if (Object.is(value, -0)) return '"-0"';
  if (value instanceof Date) return canonicalStringify({ __tsMs: value.getTime() });
  if (value instanceof Uint8Array) return canonicalStringify(encodeValue(value));
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}
const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');


/* ---------- 資料型別可逆編碼（備份往返） ---------- */
/**
 * Firestore 型別往返：string/number（含 NaN/±Infinity/-0）/boolean/null/
 * Timestamp({__tsMs})/map/array/Bytes(Uint8Array)/GeoPoint/DocumentReference。
 * 一般值原樣保留（舊備份相容）；特殊值以 {__type:...} 標記；
 * 含保留鍵（__type/__tsMs）的一般 map 以 {__type:'map',entries} 跳脫，
 * 避免與標記碰撞。undefined 不是 Firestore 型別，一律拒絕（不得默默遺失）。
 */
const RESERVED_KEYS = ['__type', '__tsMs'];
function encodeValue(v) {
  if (v === undefined) {
    throw new MigrationError('ENCODE_UNDEFINED', 'undefined 不是 Firestore 型別，拒絕編碼（不得默默遺失欄位）');
  }
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return { __type: 'nan' };
    if (v === Infinity) return { __type: 'inf' };
    if (v === -Infinity) return { __type: '-inf' };
    if (Object.is(v, -0)) return { __type: '-0' };
    return v;
  }
  if (v instanceof Date) return { __tsMs: v.getTime() };
  if (v instanceof Uint8Array) return { __type: 'bytes', base64: Buffer.from(v).toString('base64') };
  if (isTs(v)) return { __tsMs: v.__tsMs };
  if (Array.isArray(v)) return v.map(encodeValue);
  if (typeof v === 'object') {
    if (v.__geo && Number.isFinite(v.latitude) && Number.isFinite(v.longitude)) {
      return { __type: 'geopoint', latitude: v.latitude, longitude: v.longitude };
    }
    if (typeof v.__refPath === 'string') return { __type: 'reference', path: v.__refPath };
    const entries = Object.entries(v).map(([k, val]) => [k, encodeValue(val)]);
    if (Object.keys(v).some((k) => RESERVED_KEYS.includes(k))) {
      return { __type: 'map', entries };
    }
    return Object.fromEntries(entries);
  }
  throw new MigrationError('ENCODE_UNSUPPORTED', `不支援的型別：${typeof v}`);
}
function decodeValue(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(decodeValue);
  if (isTs(v)) return { __tsMs: v.__tsMs };
  if (typeof v.__type === 'string') {
    switch (v.__type) {
      case 'nan': return NaN;
      case 'inf': return Infinity;
      case '-inf': return -Infinity;
      case '-0': return -0;
      case 'bytes': return new Uint8Array(Buffer.from(v.base64, 'base64'));
      case 'geopoint': return { __geo: true, latitude: v.latitude, longitude: v.longitude };
      case 'reference': return { __refPath: v.path };
      case 'map': return Object.fromEntries(v.entries.map(([k, val]) => [k, decodeValue(val)]));
      default:
        throw new MigrationError('DECODE_UNKNOWN_TYPE', `未知型別標記：${v.__type}`);
    }
  }
  return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, decodeValue(val)]));
}
/** 型別往返驗證：encode→JSON→decode 後 canonical 必須一致（特殊值以 Object.is 區分 -0/NaN） */
function verifyTypeRoundTrip(value) {
  const encoded = encodeValue(value);
  const viaJson = JSON.parse(JSON.stringify(encoded));
  const decoded = decodeValue(viaJson);
  const ok = canonicalStringify(encodeValue(decoded)) === canonicalStringify(encoded);
  return { ok, encoded, decoded };
}

/* ---------- 指紋（增量盤點 / 交易版本核對） ---------- */
function fingerprint(value) {
  return sha256(canonicalStringify(encodeValue(value === undefined ? null : value)));
}
/** 子集合指紋：文件 ID 集合 + 每份內容雜湊；僅子集合變更也會改變 */
function subcollectionFingerprint(subs) {
  const shape = {};
  for (const sub of SUBCOLLECTIONS) {
    shape[sub] = Object.keys(subs[sub] || {}).sort()
      .map((id) => [id, fingerprint(subs[sub][id])]);
  }
  return sha256(canonicalStringify(shape));
}

/* ---------- 欄位級修復計畫（線上還原，item 2 + 第二輪複審 A1-A3） ---------- */
// 線上還原只修遷移受影響欄位；其餘欄位（text/status/reply 等）與
// 備份後新訊息、永久刪除紀錄一律保留。私人備註只回 admin/private。
// A1 不倒退：messageSeq 以合併後訊息最大 seq 為準（備份後新訊息保留，
//   被改壞的過大序號修回訊息最大值）、lastReadSeq 取兩邊最大值、
//   statusSeq/sortAt 取較新者、status 本身永不回寫（保留現況）。
// A2 備註保全：現況主文件、備份主文件、備份 private、現況 private
//   四來源全部合併進 private，核對後才在同一交易移除主文件殘留；
//   超長/型別錯誤整筆停手（action='halt'，零寫入）。
// A3 欄位限定：fields 只允許 MIGRATION_FIELDS 明列欄位，空清單/拼錯/
//   越界/重複一律拒絕；指定 fields 時只修該等主文件欄位，絕不順帶
//   寫子文件或移除 adminNote。無法安全合併（同 ID 訊息內容衝突、
//   序號指向不存在訊息、狀態版本與 status 矛盾等）整筆停手。
const MIGRATION_FIELDS = ['sortAt', 'messageSeq', 'statusSeq', 'userStatusUnread',
  'userUnreadCount', 'adminUnreadCount'];

function validateRepairFields(fields) {
  if (fields === null || fields === undefined) return null;
  if (!Array.isArray(fields) || fields.length === 0) {
    throw new MigrationError('FIELD_REPAIR_FIELDS_INVALID',
      'fields 必須是非空陣列，且只允許明列遷移欄位：' + MIGRATION_FIELDS.join(', '));
  }
  const seen = new Set();
  for (const f of fields) {
    if (f === 'adminNote') {
      throw new MigrationError('FIELD_REPAIR_ADMIN_NOTE',
        'adminNote 不得列入主文件修復欄位：私人備註只回 admin/private');
    }
    if (!MIGRATION_FIELDS.includes(f)) {
      throw new MigrationError('FIELD_REPAIR_FIELD_NOT_ALLOWED',
        `欄位「${f}」不在遷移修復允許清單（${MIGRATION_FIELDS.join(', ')}），拒絕修復`);
    }
    if (seen.has(f)) {
      throw new MigrationError('FIELD_REPAIR_FIELDS_INVALID', `fields 重複：${f}`);
    }
    seen.add(f);
  }
  return [...fields];
}

const sameValue = (a, b) => canonicalStringify(encodeValue(a === undefined ? null : a))
  === canonicalStringify(encodeValue(b === undefined ? null : b));

/**
 * planFieldRepair({ backupMain, backupSubs, currentMain, currentSubs,
 *                   hasTombstone, fields, nowMs })
 * 回傳 { action:'repair'|'noop'|'halt'|'skip-deleted',
 *        mainSet, mainDelete, subSets:{sub:{id:data}}, codes[] }
 * halt 保證 mainSet/mainDelete/subSets 全空（整筆不寫）。
 * subSets 只 upsert 合併後與現況不同者，永不刪除現況子文件（保留新訊息）。
 */
function planFieldRepair({
  backupMain, backupSubs = {}, currentMain, currentSubs = {},
  hasTombstone = false, fields = null, nowMs = null,
}) {
  const plan = {
    action: 'noop', mainSet: {}, mainDelete: [],
    subSets: { messages: {}, reads: {}, admin: {} }, codes: [],
  };
  const repairFields = validateRepairFields(fields); // null = 預設全遷移欄位+子文件
  const scoped = repairFields !== null;
  const wanted = new Set(scoped ? repairFields : MIGRATION_FIELDS);
  const halt = (code) => {
    plan.action = 'halt'; plan.codes.push(code);
    plan.mainSet = {}; plan.mainDelete = [];
    plan.subSets = { messages: {}, reads: {}, admin: {} };
    return plan;
  };

  // 永久刪除紀錄存在且主文件已刪：不得復活主文件（保留刪除紀錄與現況）
  if (!currentMain && hasTombstone) {
    plan.action = 'skip-deleted'; plan.codes.push('SKIP_PERMANENTLY_DELETED_KEEP_TOMBSTONE');
    return plan;
  }
  if (currentMain && currentMain.deleting === true) {
    // 刪除流程進行中：修復不得觸碰（與回填 skip 一致），待刪除完成或人工處置
    plan.action = 'skip-deleting';
    plan.codes.push('SKIP_DELETING_IN_PROGRESS');
    return plan;
  }
  if (scoped && !currentMain) {
    // 指定單一欄位卻無主文件：重建整份主文件超出指定範圍，停手
    return halt('FIELD_REPAIR_MAIN_MISSING_SCOPED');
  }

  /* ----- 子集合合併（union，現況新文件保留；同 ID 衝突判準如下） ----- */
  // G4：scoped（指定 fields）不還原子文件，推導只能根據實際存在且
  // 不會被修改的現況子集合；若以備份聯集推導 messageSeq/未讀，
  // 會寫出與現存訊息不一致的主文件值（clean 變異常）。scoped 時
  // mergedSubs = 現況子集合，備份子集合完全不參與推導或衝突判定。
  const mergedSubs = { messages: {}, reads: {}, admin: {} };
  for (const sub of SUBCOLLECTIONS) {
    const backupDocs = scoped ? {} : (backupSubs[sub] || {});
    const currentDocs = currentSubs[sub] || {};
    for (const id of new Set([...Object.keys(backupDocs), ...Object.keys(currentDocs)])) {
      const b = backupDocs[id];
      const c = currentDocs[id];
      if (b === undefined) { mergedSubs[sub][id] = clone(c); continue; }
      if (c === undefined) { mergedSubs[sub][id] = clone(b); continue; }
      if (sameValue(b, c)) { mergedSubs[sub][id] = clone(c); continue; }
      if (sub === 'reads') {
        // 已讀進度單調：lastReadSeq 取最大值，其餘欄位取進度較新一邊（同值取現況）
        const bSeq = isNonNegInt(b.lastReadSeq) ? b.lastReadSeq : null;
        const cSeq = isNonNegInt(c.lastReadSeq) ? c.lastReadSeq : null;
        if (bSeq === null || cSeq === null) return halt(`READS_LAST_READ_SEQ_INVALID:${id}`);
        const newer = bSeq > cSeq ? b : c;
        mergedSubs[sub][id] = { ...clone(newer), lastReadSeq: Math.max(bSeq, cSeq) };
        plan.codes.push(`MERGE_READS_MAX_LAST_READ_SEQ:${id}`);
        continue;
      }
      if (sub === 'admin' && id === 'private') {
        mergedSubs[sub][id] = clone(c); // 私人備註另行四來源合併（下方）
        continue;
      }
      // messages 同 ID 內容不同（訊息應不可變）或其他 admin 文件衝突：
      // 無法判定何者正確，整筆停手，不得猜測覆蓋。
      return halt(`SUBDOC_CONTENT_CONFLICT:${sub}/${id}`);
    }
  }
  const mergedMessages = Object.values(mergedSubs.messages);
  const maxSeq = mergedMessages.reduce(
    (acc, m) => (m && Number.isInteger(m.seq) ? Math.max(acc, m.seq) : acc), 0);
  const mergedReads = mergedSubs.reads;

  /* ----- 私人備註四來源合併（A2；scoped 時不處理子文件與殘留移除） ----- */
  let privateSet = null;
  let removeMainNote = false;
  if (!scoped) {
    const backupPrivate = (backupSubs.admin || {}).private || null;
    const currentPrivate = (currentSubs.admin || {}).private || null;
    const sources = [
      ['current-private', currentPrivate ? currentPrivate.adminNote : undefined],
      ['backup-private', backupPrivate ? backupPrivate.adminNote : undefined],
      ['backup-main', backupMain ? backupMain.adminNote : undefined],
      ['current-main', currentMain ? currentMain.adminNote : undefined],
    ];
    for (const [label, note] of sources) {
      if (note !== undefined && typeof note !== 'string') {
        return halt(`ADMIN_NOTE_NON_STRING_HALT:${label}`);
      }
    }
    // 以現況 private 為基底，逐一併入其餘來源（確定性分隔、冪等防重複）
    let mergedNote = typeof sources[0][1] === 'string' ? sources[0][1] : '';
    for (const [, note] of sources.slice(1)) {
      if (typeof note !== 'string' || note === '') continue;
      const m = planAdminNoteMerge(note, mergedNote);
      if (m.action === 'halt-too-long' || m.action === 'halt-non-string') {
        return halt('ADMIN_NOTE_MERGE_OVER_1000_HALT_KEEP_ALL');
      }
      if (m.action === 'move' || m.action === 'merge') mergedNote = m.merged;
      // equal / already-merged：內容已在 mergedNote 內，保全完成
    }
    if (mergedNote.length > ADMIN_NOTE_MAX) {
      return halt('ADMIN_NOTE_MERGE_OVER_1000_HALT_KEEP_ALL');
    }
    const currentNote = typeof sources[0][1] === 'string' ? sources[0][1] : null;
    if (mergedNote !== '' && mergedNote !== currentNote) {
      const updatedCandidates = [backupPrivate, currentPrivate]
        .map((d) => (d && Number.isFinite(d.updatedAt) ? d.updatedAt : null))
        .filter((v) => v !== null);
      privateSet = {
        adminNote: mergedNote,
        updatedAt: Math.max(nowMs || 0, ...updatedCandidates, 0),
      };
      plan.codes.push('REPAIR_ADMIN_NOTE_TO_PRIVATE_ONLY');
    }
    // 主文件殘留僅在內容已保全進 private（或本來就是空字串）後同交易移除
    if (currentMain && has(currentMain, 'adminNote')) {
      removeMainNote = true;
      plan.codes.push('REMOVE_ADMIN_NOTE_FROM_MAIN');
    }
  }

  /* ----- 主文件遷移欄位：不倒退合併（A1） ----- */
  const recreate = !currentMain && !!backupMain;
  if (recreate) {
    // 主文件遺失且無墓碑：以備份重建（adminNote 不進主文件，備註走 private）
    for (const [k, v] of Object.entries(backupMain)) {
      if (k === 'adminNote') continue;
      plan.mainSet[k] = clone(v);
    }
    plan.codes.push('RECREATE_MISSING_MAIN_WITHOUT_ADMIN_NOTE');
  }
  const baseMain = currentMain || backupMain || null;
  if (baseMain) {
    const target = {}; // 欄位 -> { value } 或 { delete:true }
    // messageSeq：有訊息以最大 seq 為準；無訊息但任一邊序號 >0 指向
    // 不存在訊息，無法安全合併停手；兩邊皆 0/缺失則 0。
    if (wanted.has('messageSeq')) {
      const seqs = [backupMain, currentMain]
        .map((m) => (m && has(m, 'messageSeq') ? m.messageSeq : null));
      if (seqs.some((v) => v !== null && !isNonNegInt(v)) && mergedMessages.length === 0) {
        return halt('MESSAGE_SEQ_INVALID_HALT');
      }
      if (mergedMessages.length > 0) {
        if (maxSeq < 1) return halt('MESSAGE_SEQ_INVALID_HALT');
        target.messageSeq = maxSeq;
      } else if (seqs.some((v) => isNonNegInt(v) && v > 0)) {
        return halt('MESSAGE_SEQ_WITHOUT_MESSAGES_HALT');
      } else {
        target.messageSeq = 0;
      }
    }
    // sortAt：取兩邊有效 Timestamp 較新者；一邊型別錯誤以另一邊修復；
    // 兩邊皆無效/缺失則停手（不得猜測），除非重建且備份本來就缺（舊格式）。
    if (wanted.has('sortAt')) {
      const candidates = [backupMain, currentMain]
        .map((m) => (m && isTs(m.sortAt) ? m.sortAt.__tsMs : null))
        .filter((v) => v !== null);
      if (candidates.length) target.sortAt = ts(Math.max(...candidates));
      else if (!recreate && ((backupMain && has(backupMain, 'sortAt'))
          || (currentMain && has(currentMain, 'sortAt')))) {
        return halt('SORT_AT_INVALID_HALT');
      }
    }
    // statusSeq / userStatusUnread：statusSeq 取較大者；未讀旗標跟隨
    // statusSeq 較新一邊。G5：同版（或一邊缺版）時已讀證據優先——
    // 任一邊 userStatusReadSeq >= 合併 statusSeq（且 >0）證明該版
    // 狀態已被使用者讀過，不得被另一邊舊的 userStatusUnread=true
    // 以 OR 恢復為未讀；無已讀證據時同版取 OR（未讀提醒不遺失）。
    // userStatusReadSeq 本身取兩邊最大值不倒退（預設範圍才寫回，
    // scoped 不順帶寫範圍外欄位）。備份 statusSeq 較新但 status 與
    // 現況不同，代表狀態版本與現況 status 矛盾，停手（status 本身
    // 永不回寫，避免倒退狀態）。
    if (wanted.has('statusSeq') || wanted.has('userStatusUnread')) {
      const bSeq = backupMain && isNonNegInt(backupMain.statusSeq) ? backupMain.statusSeq : null;
      const cSeq = currentMain && isNonNegInt(currentMain.statusSeq) ? currentMain.statusSeq : null;
      const bInvalid = backupMain && has(backupMain, 'statusSeq') && bSeq === null;
      const cInvalid = currentMain && has(currentMain, 'statusSeq') && cSeq === null;
      if (bInvalid && cInvalid) return halt('STATUS_SEQ_INVALID_HALT');
      if (bSeq !== null && cSeq !== null && bSeq > cSeq && backupMain && currentMain
          && backupMain.status !== currentMain.status) {
        return halt('STATUS_SEQ_AHEAD_BUT_STATUS_DIFFERS_HALT');
      }
      const mergedSeq = Math.max(bSeq ?? -1, cSeq ?? -1);
      if (wanted.has('statusSeq') && mergedSeq >= 0) target.statusSeq = mergedSeq;
      if (wanted.has('userStatusUnread')) {
        const bUnread = backupMain && typeof backupMain.userStatusUnread === 'boolean'
          ? backupMain.userStatusUnread : null;
        const cUnread = currentMain && typeof currentMain.userStatusUnread === 'boolean'
          ? currentMain.userStatusUnread : null;
        const readSeqOf = (m) => (m && isNonNegInt(m.userStatusReadSeq)
          ? m.userStatusReadSeq : null);
        const bRead = readSeqOf(backupMain);
        const cRead = readSeqOf(currentMain);
        const maxRead = Math.max(bRead ?? -1, cRead ?? -1);
        const readEvidence = mergedSeq > 0 && maxRead >= mergedSeq;
        if (readEvidence) {
          target.userStatusUnread = false;
        } else if (bSeq !== null && cSeq !== null && bSeq > cSeq) {
          if (bUnread !== null) target.userStatusUnread = bUnread;
        } else if (bSeq !== null && cSeq !== null && cSeq > bSeq) {
          if (cUnread !== null) target.userStatusUnread = cUnread;
        } else if (bUnread !== null || cUnread !== null) {
          target.userStatusUnread = !!(bUnread || cUnread);
        }
        // 已讀進度不倒退：預設範圍把較大的 userStatusReadSeq 寫回
        // （現況缺失或較小時）；scoped 不順帶（不在 MIGRATION_FIELDS）。
        if (!scoped && maxRead >= 0
            && (!currentMain || currentMain.userStatusReadSeq !== maxRead)) {
          plan.mainSet.userStatusReadSeq = maxRead;
          plan.codes.push('REPAIR_FIELD:userStatusReadSeq');
        }
      }
    }
    // 未讀計數：有訊息時以合併後 messages+reads 精確重算（對方訊息中
    // seq > 本方 lastReadSeq 的則數），被改壞的計數修回一致值、新訊息
    // 與已讀進度同時保留；無訊息時保留兩邊較大者（提醒不倒退），
    // 兩邊皆缺失才依舊回報判定表推導。
    for (const [field, party, role] of [
      ['userUnreadCount', 'user', 'admin'],
      ['adminUnreadCount', 'admin', 'user'],
    ]) {
      if (!wanted.has(field)) continue;
      if (mergedMessages.length > 0) {
        const lastRead = mergedReads[party] && isNonNegInt(mergedReads[party].lastReadSeq)
          ? mergedReads[party].lastReadSeq : 0;
        target[field] = mergedMessages.filter(
          (m) => m && m.role === role && Number.isInteger(m.seq) && m.seq > lastRead).length;
      } else {
        const values = [backupMain, currentMain]
          .map((m) => (m && isNonNegInt(m[field]) ? m[field] : null))
          .filter((v) => v !== null);
        if (values.length) target[field] = Math.max(...values);
        else if (!recreate) {
          const derived = deriveUnread(baseMain, [], mergedReads);
          target[field] = field === 'userUnreadCount' ? derived.user : derived.admin;
        }
      }
    }
    // 還原不發明備份與現況都沒有的欄位（那是回填的工作）：僅當任一邊
    // 有該欄位，或訊息本身證明 messageSeq/未讀應有值時，才套用目標值。
    // 備份缺欄位而現況已有回填/較新值時保留現況（不倒退刪除）。
    for (const field of Object.keys(target)) {
      const eitherHas = (backupMain && has(backupMain, field))
        || (currentMain && has(currentMain, field));
      const provenByMessages = mergedMessages.length > 0
        && ['messageSeq', 'userUnreadCount', 'adminUnreadCount'].includes(field);
      if (!eitherHas && !provenByMessages) delete target[field];
    }
    for (const [field, value] of Object.entries(target)) {
      if (recreate) {
        if (!sameValue(plan.mainSet[field], value)) {
          plan.mainSet[field] = clone(value);
          plan.codes.push(`REPAIR_FIELD:${field}`);
        }
      } else if (!has(currentMain, field) || !sameValue(currentMain[field], value)) {
        plan.mainSet[field] = clone(value);
        plan.codes.push(`REPAIR_FIELD:${field}`);
      }
    }
  }
  if (removeMainNote) plan.mainDelete.push('adminNote');

  /* ----- 子文件 upsert（僅預設範圍；scoped 絕不順帶） ----- */
  if (!scoped) {
    for (const sub of SUBCOLLECTIONS) {
      for (const [subId, data] of Object.entries(mergedSubs[sub])) {
        if (sub === 'admin' && subId === 'private') continue;
        const cur = (currentSubs[sub] || {})[subId];
        if (cur === undefined || !sameValue(cur, data)) {
          plan.subSets[sub][subId] = clone(data);
          plan.codes.push(`REPAIR_SUBDOC:${sub}/${subId}`);
        }
      }
    }
    if (privateSet) plan.subSets.admin.private = privateSet;
  }

  const hasWork = Object.keys(plan.mainSet).length || plan.mainDelete.length
    || SUBCOLLECTIONS.some((s) => Object.keys(plan.subSets[s]).length);
  plan.action = hasWork ? 'repair' : 'noop';
  if (!backupMain && !currentMain && hasWork) plan.codes.push('ORPHAN_SUBCOLLECTION_REPAIR');
  return plan;
}

module.exports = {
  MAIN_COLLECTION, TOMBSTONE_COLLECTION, SUBCOLLECTIONS, ADMIN_NOTE_MAX,
  MERGE_SEPARATOR, HANDLED_STATUSES,
  MigrationError, ConflictError,
  ts, isTs, has, isNonNegInt, clone,
  assertCollectionAllowed, assertSubcollectionAllowed,
  assertBackupPathAllowed, validateLiveGuards,
  deriveUnread, planAdminNoteMerge, planBackfill, guardDelete,
  canonicalStringify, sha256,
  encodeValue, decodeValue, verifyTypeRoundTrip,
  fingerprint, subcollectionFingerprint,
  MIGRATION_FIELDS, validateRepairFields, planFieldRepair,
};

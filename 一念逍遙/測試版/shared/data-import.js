/* v39.1 B-036 雙向資料匯入（正式版 <-> 測試版，同一登入帳號、玩家主動）。
   定案（2026-12-21）：主題僅同瀏覽器複製；本機自動備份 + JSON 匯出/還原；
   不跨版本同步刪除方案；不提供完全取代方案列表；雙向偵測、來源變化才再提示
   （稍後/不再提醒）；匯入資料範圍排除管理員資料。
   開放狀態（2026-12-22，P-BUG-004）：使用者澄清「不是不能、是還沒
   開放」，改為 Feature Flag 三態（ACCESS_MODE，單一設定點）：ADMIN_ONLY
   （預設，僅管理員）／TEST_USERS（管理員＋指定測試玩家名單）／ALL_USERS
   （所有已登入且 Email 已驗證的玩家）。六個位置共用 canUseImport 判斷：
   側欄入口、開啟面板、預覽、執行匯入、執行還原、偵測橫幅；身分以
   Firebase Auth 當下使用者為準，不認 localStorage 或呼叫端自稱身分，
   驗證失敗一律拒絕（fail closed）；模組內部執行函式本身亦驗證，
   非僅 UI 隱藏。日後開放只改 ACCESS_MODE 一處（TEST_USERS 另填名單）。
   安全：預設保留目的端、覆寫須明確選擇；備份失敗禁止匯入；還原前檢查
   匯入後新修改、禁止無提示覆蓋；Firestore transaction 原子核對來源/目的端；
   不沿用來源時間戳；區分空白/預設/有效 0/false；JSON 還原驗證帳號/版本/
   結構/白名單/容量。欄位白名單萃取與寫入，禁止整份文件複製；
   排除問題回報、管理員資料、更新日誌與已讀、公告、分享、刪除墓碑。
   欄位實查：正式 users{settings,presets,wanyaoguoSettings...,menuOrder}；
   測試 users-test{testSettings,testPresets,testWanyaoguoSettings...,testMenuOrder}。
   備份槽位（2026-12-22 P-BUG-004 備份機制定案，Claude 複審）：每帳號×
   目的端四槽——原始備份固定一份不輪替不自動刪除、一旦建立不再改寫
   （舊單一 key 遷移至此，標示「最早可得」）；滾動備份最近 3 份、指紋
   相同不重複占位；匯入先寫 pending 槽驗證、成功才轉入正式槽，失敗
   保留 pending 不擠正式槽；還原前以 transaction 內實際讀到的現況存
   快照（寫入驗證成功才覆寫，快照記錄還原後指紋使還原回去不必強制）；
   配額不足中止並提示匯出 JSON，不得刪除原始備份騰空間。
   ack lost 結清（同日 Claude 定案）：pending 的預期 afterFingerprint
   於 transaction 之前算好寫入；下次匯入前先結清 pending——目的端指紋
   與 afterFingerprint 相符＝前次已寫入，轉入正式槽（原始槽空缺時先
   建原始備份）；與 beforeFingerprint 相符＝未寫入，可安全丟棄；兩者
   皆不符＝保留 pending 並停止匯入，使用者匯出 JSON 後可明確確認將
   pending 封存（不刪除）解除封鎖。匯入與還原共用 Web Locks 跨分頁鎖
   （不支援時降級直接執行，靠指紋核對與槽位防護）。
   第二輪複審修補（同日）：結清 pending 時轉入正式槽失敗即中止匯入
   並保留 pending（不吞例外假裝已結清）；備份寫入任何槽位前先檢查
   900KB 上限，超限零寫入（匯入 pending、還原快照皆然；遷移已經
   validateBackup 把關）；槽位讀取分「不存在／讀不懂」兩態，讀不懂
   一律中止並保留原內容，不當空缺覆蓋；封存備份列入備份清單可見
   可匯出可還原，未結清 pending 於清單僅可匯出與封存、不提供還原
   第三輪複審修補（同日）：備份清單改逐槽讀取——單一槽位損毀只讓
   該槽顯示錯誤，其他完好槽照常可匯出／還原（寫入路徑維持嚴格中止
   不覆蓋）；匯入在寫入 Firestore 之前先確認原始／滾動槽可讀，讀不
   懂即零寫入中止；backupStored 為 pending 時 UI 改顯示未完成區文案
   （不再謊稱可還原）；封存操作失敗顯示錯誤訊息且 pending 保持不動
   按鈕（還原須經匯出 JSON 後明確處理）。詳見以下實作。
   純邏輯與交易流程可由 Node require 離線測試（tests/data-import.test.js）。 */
(function () {
  "use strict";

  var CALCS = [
    { id: "shuaguai", label: "刷怪計算機", formal: "", test: "test" },
    { id: "wanyaoguo", label: "萬妖果計算機", formal: "wanyaoguo", test: "testWanyaoguo" },
    { id: "xinghen", label: "星痕計算機", formal: "xinghen", test: "testXinghen" },
    { id: "chongwu", label: "寵物計算機", formal: "chongwu", test: "testChongwu" }
  ];
  var ENVS = {
    formal: { id: "formal", label: "正式版", collection: "users",
      orderField: "menuOrder", orderAtField: "menuOrderUpdatedAt",
      themeKey: "shuaguai.theme.v1" },
    test: { id: "test", label: "測試版", collection: "users-test",
      orderField: "testMenuOrder", orderAtField: "testMenuOrderUpdatedAt",
      themeKey: "test:shuaguai.theme.v1" }
  };
  var CALC_IDS = CALCS.map(function (c) { return c.id; });
  var BACKUP_KIND = "yinian-import-backup";
  var BACKUP_VERSION = 1;
  var MAX_BACKUP_BYTES = 900 * 1024;
  var ROLLING_BACKUP_MAX = 3;
  var MAX_PRESETS = 500;
  var DELETE = "__DATA_IMPORT_DELETE__";
  var ADMIN_EMAIL = "jerry10655156@gmail.com";
  /* 管理員判定：與站內其他管理員判斷一致（Email 相符）且 Email 已驗證；
     只認 Firebase Auth 的使用者物件，不認 localStorage／快取自稱身分。 */
  function isAdminUser(user) {
    return !!user && user.email === ADMIN_EMAIL && user.emailVerified === true;
  }
  /* ===== Feature Flag 三態開關（P-BUG-004，單一設定點） =====
     日後調整開放狀態只改 ACCESS_MODE；TEST_USERS 時另填 TEST_USER_EMAILS。
     採程式內常數而非遠端設定：讀不到遠端設定之風險不存在，常數本身
     即 fail closed 預設（ADMIN_ONLY），且變更必經發布與 CI 驗證。 */
  var ACCESS_MODE = "ADMIN_ONLY"; /* ADMIN_ONLY | TEST_USERS | ALL_USERS */
  var TEST_USER_EMAILS = []; /* TEST_USERS 模式的指定測試玩家 Email */
  /* 開放狀態判斷（六個位置共用）：管理員任何模式皆可用；其餘依模式。
     mode／allowlist 參數僅供離線測試注入，正式呼叫一律不傳、用常數。 */
  function canUseImport(user, mode, allowlist) {
    if (!user || !user.uid) return false;
    if (isAdminUser(user)) return true;
    var m = mode || ACCESS_MODE;
    if (m === "ALL_USERS") return user.emailVerified === true;
    if (m === "TEST_USERS") {
      var list = allowlist || TEST_USER_EMAILS;
      return user.emailVerified === true && !!user.email &&
        list.indexOf(user.email) >= 0;
    }
    return false; /* ADMIN_ONLY 或未知模式：一律拒絕（fail closed） */
  }
  /* 執行層守衛（P-BUG-004）：瀏覽器環境一律以 firebase.auth().currentUser
     為準，忽略呼叫端傳入的 user，避免自稱身分；Node 離線測試無 firebase
     全域時才用 opts.user。不符開放狀態、或 Auth 使用者 uid 與 opts.uid
     不一致，一律回傳 access-denied（fail closed），且在任何讀寫之前攔截。 */
  function accessGuardError(opts) {
    var user = opts && opts.user;
    try {
      if (typeof firebase !== "undefined" && firebase.auth) {
        user = firebase.auth().currentUser || null;
      }
    } catch (e) { user = null; }
    if (!canUseImport(user) || !opts || user.uid !== opts.uid) {
      var err = new Error("資料匯入尚未開放");
      err.code = "access-denied";
      return err;
    }
    return null;
  }

  function fields(env, calc) {
    var p = calc[env];
    if (!p) return { settings: "settings", presets: "presets", updatedAt: "updatedAt", deviceId: "deviceId" };
    if (p === "test") return { settings: "testSettings", presets: "testPresets", updatedAt: "testUpdatedAt", deviceId: "testDeviceId" };
    return { settings: p + "Settings", presets: p + "Presets", updatedAt: p + "UpdatedAt", deviceId: p + "DeviceId" };
  }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function stable(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k]);
    }).join(",") + "}";
  }
  function equal(a, b) { return stable(a) === stable(b); }
  /* 指紋：四路 FNV-1a 變體（128-bit 級）供完整性核對；非密碼學簽章，
     用途為偵測備份內容遭修改/損毀。舊版弱指紋僅供既有備份相容驗證。 */
  function fingerprint(data) {
    var s = stable(data);
    var hs = [0x811c9dc5, 0x01000193, 0x9e3779b1, 0x85ebca6b];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      for (var j = 0; j < 4; j++) {
        hs[j] ^= (c + j * 0x9e37) & 0xffff;
        hs[j] = Math.imul(hs[j], 0x01000193) >>> 0;
        hs[j] = ((hs[j] << 13) | (hs[j] >>> 19)) >>> 0;
      }
    }
    return hs.map(function (h) { return ("00000000" + h.toString(16)).slice(-8); }).join("") +
      "-" + s.length;
  }
  function fingerprintLegacy(data) {
    var s = stable(data), h1 = 5381, h2 = 52711;
    for (var i = 0; i < s.length; i++) {
      h1 = ((h1 << 5) + h1 + s.charCodeAt(i)) >>> 0;
      h2 = ((h2 << 5) + h2 ^ s.charCodeAt(i)) >>> 0;
    }
    return h1.toString(16) + "-" + h2.toString(16) + "-" + s.length;
  }
  function fingerprintMatches(data, fp) {
    return typeof fp === "string" && !!fp &&
      (fingerprint(data) === fp || fingerprintLegacy(data) === fp);
  }

  function utf8Bytes(str) {
    var TE = typeof globalThis !== "undefined" && globalThis.TextEncoder;
    if (TE) return new TE().encode(str).length;
    return unescape(encodeURIComponent(str)).length;
  }

  /* 空白判定：null/undefined/空字串/空物件/空陣列/全空白巢狀為空白；
     0 與 false 是有效值，永遠不算空白。 */
  function isBlank(v) {
    if (v === null || v === undefined || v === "") return true;
    if (typeof v === "number" || typeof v === "boolean") return false;
    if (Array.isArray(v)) return v.every(isBlank);
    if (isObj(v)) return Object.keys(v).every(function (k) { return isBlank(v[k]); });
    return false;
  }

  function normalizeOrder(v) {
    if (!Array.isArray(v)) return null;
    var out = [];
    v.forEach(function (id) {
      if (CALC_IDS.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id);
    });
    CALC_IDS.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    return out;
  }
  function validPreset(p) {
    return isObj(p) && (typeof p.id === "number" || typeof p.id === "string") &&
      typeof p.name === "string";
  }

  /* 白名單萃取：只讀允許欄位；缺欄以 null 標示（與空白/空陣列區分）。 */
  function extract(doc, env) {
    doc = isObj(doc) ? doc : {};
    var out = { calcs: {}, order: null, orderUpdatedAt: null };
    CALCS.forEach(function (calc) {
      var f = fields(env, calc);
      out.calcs[calc.id] = {
        settings: isObj(doc[f.settings]) ? clone(doc[f.settings]) : null,
        presets: Array.isArray(doc[f.presets])
          ? clone(doc[f.presets].filter(validPreset).slice(0, MAX_PRESETS)) : null,
        updatedAt: typeof doc[f.updatedAt] === "number" ? doc[f.updatedAt] : null
      };
    });
    out.order = normalizeOrder(doc[ENVS[env].orderField]);
    var oat = doc[ENVS[env].orderAtField];
    out.orderUpdatedAt = typeof oat === "number" ? oat : null;
    return out;
  }

  function presetContentKey(p) {
    var c = clone(p); delete c.id; delete c.updated_at;
    return stable(c);
  }
  /* 方案合併：不刪目的端、不取代列表；同 id 同內容/同名同內容跳過；
     同 id 不同內容保留兩版（來源版新 id + 名稱後綴）。冪等。 */
  function mergePresets(srcList, dstList, makeId) {
    var dst = (dstList || []).map(clone);
    var byId = {}, byContent = {};
    dst.forEach(function (p) {
      byId[String(p.id)] = p;
      byContent[presetContentKey(p)] = p;
    });
    var added = 0, skipped = 0, conflicts = 0;
    (srcList || []).forEach(function (sp) {
      if (!validPreset(sp)) { skipped++; return; }
      var key = presetContentKey(sp);
      var sameId = byId[String(sp.id)];
      if (sameId && equal(presetContentKey(sameId), key)) { skipped++; return; }
      if (!sameId && byContent[key]) { skipped++; return; }
      var np = clone(sp);
      if (sameId) {
        conflicts++;
        np.id = makeId ? makeId() : Date.now() * 1000 + Math.floor(Math.random() * 1000);
        if (!/（匯入）$/.test(np.name)) np.name = np.name + "（匯入）";
        /* 改名後內容鍵改變；重複匯入時以「原名+後綴且其餘內容相同」辨識跳過 */
        var renamedKey = presetContentKey(np);
        if (byContent[renamedKey]) { skipped++; conflicts--; return; }
        byContent[renamedKey] = np;
      } else {
        byContent[key] = np;
      }
      dst.push(np); byId[String(np.id)] = np; added++;
    });
    return { merged: dst, added: added, skipped: skipped, conflicts: conflicts };
  }

  function diffPreview(src, dst) {
    var out = { calcs: {}, order: null, hasDiff: false };
    CALCS.forEach(function (calc) {
      var s = src.calcs[calc.id], d = dst.calcs[calc.id];
      var m = mergePresets(s.presets, d.presets, function () { return "__preview__"; });
      var settings;
      if (equal(s.settings, d.settings)) settings = "same";
      else if (isBlank(s.settings)) settings = "srcBlank";
      else if (isBlank(d.settings)) settings = "dstBlank";
      else settings = "diff";
      out.calcs[calc.id] = {
        label: calc.label, settings: settings,
        srcPresets: (s.presets || []).length, dstPresets: (d.presets || []).length,
        addPresets: m.added, dupPresets: m.skipped, conflictPresets: m.conflicts
      };
      if (settings === "diff" || settings === "dstBlank" || m.added > 0) out.hasDiff = true;
    });
    out.order = equal(src.order, dst.order) ? "same"
      : (dst.order === null ? "dstBlank" : (src.order === null ? "srcBlank" : "diff"));
    if (out.order === "diff" || out.order === "dstBlank") out.hasDiff = true;
    return out;
  }

  /* 匯入計畫：choices.calcs[id]={settings:'keep'|'source'|'fill',presets:bool}
     choices.order 同三策略。預設 fill（僅補空缺）+ 方案合併。
     空白來源永不覆寫；updatedAt 用 now（不沿用來源時間戳），
     目的端時間戳異常未來時以目的端+1 確保匯入結果不被舊快照回捲。 */
  function buildPlan(src, dst, dstEnv, choices, now, deviceId, makeId) {
    choices = choices || {};
    var write = {}, summary = { calcs: {}, order: "keep", changed: false };
    CALCS.forEach(function (calc) {
      var s = src.calcs[calc.id], d = dst.calcs[calc.id];
      var ch = (choices.calcs && choices.calcs[calc.id]) || {};
      var strategy = ch.settings || "fill";
      var f = fields(dstEnv, calc);
      var entry = { settings: "keep", addedPresets: 0, conflicts: 0 };
      var touched = false;
      if (strategy !== "keep" && !isBlank(s.settings) && !equal(s.settings, d.settings)) {
        if (strategy === "source" || (strategy === "fill" && isBlank(d.settings))) {
          write[f.settings] = clone(s.settings);
          entry.settings = strategy; touched = true;
        }
      }
      if (ch.presets !== false) {
        var m = mergePresets(s.presets, d.presets, makeId);
        if (m.added > 0) {
          write[f.presets] = m.merged;
          entry.addedPresets = m.added; entry.conflicts = m.conflicts;
          touched = true;
        }
      }
      if (touched) {
        var base = typeof d.updatedAt === "number" ? d.updatedAt : 0;
        write[f.updatedAt] = Math.max(now, base + 1);
        if (deviceId) write[f.deviceId] = deviceId;
        summary.changed = true;
      }
      summary.calcs[calc.id] = entry;
    });
    var oStrategy = choices.order || "fill";
    if (oStrategy !== "keep" && src.order && !equal(src.order, dst.order) &&
        (oStrategy === "source" || dst.order === null)) {
      write[ENVS[dstEnv].orderField] = src.order.slice();
      var obase = typeof dst.orderUpdatedAt === "number" ? dst.orderUpdatedAt : 0;
      write[ENVS[dstEnv].orderAtField] = Math.max(now, obase + 1);
      summary.order = oStrategy; summary.changed = true;
    }
    return { write: write, summary: summary };
  }

  /* 備份：目的端白名單快照。還原寫回備份值；備份缺欄（null）以 DELETE 標示。 */
  /* 完整性標籤綁定備份中繼欄位（含 afterFingerprint），
     竄改 afterFingerprint 繞過新修改保護會使標籤不符而被拒絕。 */
  function integrityTag(b) {
    return fingerprint({ kind: b.kind, version: b.version, uid: b.uid, env: b.env,
      createdAt: b.createdAt, beforeFingerprint: b.beforeFingerprint,
      afterFingerprint: b.afterFingerprint });
  }
  function makeBackup(uid, env, data, now) {
    var b = { kind: BACKUP_KIND, version: BACKUP_VERSION, uid: uid, env: env,
      createdAt: now, data: clone(data), beforeFingerprint: fingerprint(data),
      afterFingerprint: null };
    b.integrity = integrityTag(b);
    return b;
  }
  function setAfterFingerprint(backup, fp) {
    backup.afterFingerprint = fp;
    backup.integrity = integrityTag(backup);
    return backup;
  }
  /* ===== 備份槽位（P-BUG-004 備份機制定案，2026-12-22） =====
     base = opts.backupKey（呼叫端給）或預設 "dataImport.backup:{env}:{uid}"。
     legacy（base 本身）：舊版單一 key，僅供遷移讀取，不再寫入。
     original（base+".original"）：原始備份，固定一份、不輪替、不自動
       刪除；舊單一 key 備份遷移至此，第一次成功匯入的備份亦入此格
       （UI 標示「最早可得」）。任何路徑不得刪除 original 騰空間。
     rolling（base+".rolling"）：最近 ROLLING_BACKUP_MAX 份（JSON 陣列，
       新→舊）；內容指紋（before+after）相同不重複占位。
     pending（base+".pending"）：匯入先寫此槽並驗證，成功才轉入
       original/rolling；失敗或結果不明保留 pending，不擠掉正式槽位。 */
  function backupSlots(base) {
    return { legacy: base, original: base + ".original",
      rolling: base + ".rolling", pending: base + ".pending",
      archive: base + ".archive" };
  }
  function defaultBackupBase(uid, env) { return "dataImport.backup:" + env + ":" + uid; }
  /* 槽位讀取分三態：「不存在」回 null；「讀不懂」（getItem 丟例外、
     JSON 解析失敗、型別不符）丟 slot-unreadable，絕不當成空缺——把
     損毀內容當空槽覆蓋等於刪掉唯一備份（2026-12-22 Claude 複審 P3）。
     所有讀槽路徑（遷移／轉入／結清／封存／清單）一律走此嚴格讀取。 */
  function slotUnreadableError(key) {
    var e = new Error("本機備份槽位內容無法讀取（" + key + "），已停止操作" +
      "並保留原內容，請先匯出備份 JSON 或洽管理員處理");
    e.code = "slot-unreadable";
    return e;
  }
  function readSlotRaw(storage, key) {
    var raw;
    try { raw = storage.getItem(key); }
    catch (e) { throw slotUnreadableError(key); }
    if (raw === null || raw === undefined || raw === "") return null;
    try { return JSON.parse(raw); }
    catch (e) { throw slotUnreadableError(key); }
  }
  function readBackupSlot(storage, key) {
    var v = readSlotRaw(storage, key);
    if (v === null) return null;
    if (!isObj(v)) throw slotUnreadableError(key);
    return v;
  }
  function readRollingSlot(storage, key) {
    var v = readSlotRaw(storage, key);
    if (v === null) return [];
    if (!Array.isArray(v)) throw slotUnreadableError(key);
    return v.filter(isObj);
  }
  /* 備份序列化位元組數（寫入任何槽位前的容量檢查用）。 */
  function backupBytes(backup) {
    try { return utf8Bytes(JSON.stringify(backup)); }
    catch (e) { return Infinity; }
  }
  /* 寫入後讀回逐字比對，不符視為失敗（呼叫端據此中止，絕不默默繼續）。 */
  function writeSlotVerified(storage, key, value) {
    var text = JSON.stringify(value);
    storage.setItem(key, text);
    if (storage.getItem(key) !== text) throw new Error("備份寫入驗證失敗");
  }
  function clearSlot(storage, key) {
    try {
      if (typeof storage.removeItem === "function") storage.removeItem(key);
      else storage.setItem(key, "");
    } catch (e) {}
  }
  /* 舊單一 key 備份遷移至原始槽：原始槽已有值不覆蓋；舊備份驗證不過
     不遷移、不刪除（保留原 key 待人工處理）；寫入失敗保留原 key。 */
  function migrateLegacyBackup(storage, base, uid, env) {
    if (!storage) return null;
    var slots = backupSlots(base);
    var original = readBackupSlot(storage, slots.original);
    if (original) return original;
    var legacy = readBackupSlot(storage, slots.legacy);
    if (!legacy) return null;
    if (!validateBackup(legacy, uid, env).ok) return null;
    try {
      writeSlotVerified(storage, slots.original, legacy);
      clearSlot(storage, slots.legacy);
      return legacy;
    } catch (e) { return null; }
  }
  /* 逐槽容錯讀取（清單專用）：單一槽損毀只回該槽的錯誤，不拖垮整份
     清單——其他完好槽照常可匯出／還原（2026-12-22 Claude 複審第三輪
     P2：第二輪任一槽損毀整份清單消失、還叫使用者匯出不存在的項目）。
     注意這只用於「讀取展示」；所有寫入路徑仍走嚴格讀取，讀不懂即
     中止、絕不覆蓋。 */
  function tryReadSlot(readFn) {
    try { return { value: readFn(), error: null }; }
    catch (e) { return { value: null, error: e }; }
  }
  function listBackups(storage, uid, env, base) {
    base = base || defaultBackupBase(uid, env);
    var slots = backupSlots(base);
    /* 遷移讀槽失敗（原始／舊 key 損毀）不擋清單：記下錯誤供 UI 顯示，
       損毀內容保留原字串不覆蓋，待人工處理。 */
    var migrationError = null;
    try { migrateLegacyBackup(storage, base, uid, env); }
    catch (e) { migrationError = e; }
    var o = tryReadSlot(function () { return readBackupSlot(storage, slots.original); });
    var r = tryReadSlot(function () { return readRollingSlot(storage, slots.rolling); });
    var p = tryReadSlot(function () { return readBackupSlot(storage, slots.pending); });
    var a = tryReadSlot(function () { return readRollingSlot(storage, slots.archive); });
    return { original: o.value, rolling: r.value || [],
      pending: p.value, archive: a.value || [],
      errors: { original: o.error, rolling: r.error,
        pending: p.error, archive: a.error, migration: migrationError } };
  }
  function sameBackupContent(a, b) {
    return !!a && !!b && a.beforeFingerprint === b.beforeFingerprint &&
      (a.afterFingerprint || null) === (b.afterFingerprint || null);
  }
  function addRollingBackup(storage, base, backup) {
    var slots = backupSlots(base);
    var list = readRollingSlot(storage, slots.rolling);
    if (list.some(function (b) { return sameBackupContent(b, backup); })) return list;
    list.unshift(backup);
    list = list.slice(0, ROLLING_BACKUP_MAX);
    writeSlotVerified(storage, slots.rolling, list);
    return list;
  }
  /* 匯入成功後轉入正式槽：原始槽空缺時入原始槽（最早可得），否則入
     滾動槽。原始備份一旦建立不再改寫（定案）：原始槽已有值時一律入
     滾動槽，不覆蓋、不交換。本函式的「讀槽→判斷→寫槽」為同步執行，
     不會被另一分頁插入；跨分頁順序另由 Web Locks 鎖保證（見
     withImportLock）。雙分頁競態下原始槽由先完成轉入者建立，另一份
     備份保留於滾動槽，不遺失。 */
  function promoteImportBackup(storage, base, backup) {
    var slots = backupSlots(base);
    if (!readBackupSlot(storage, slots.original)) {
      writeSlotVerified(storage, slots.original, backup);
      return "original";
    }
    addRollingBackup(storage, base, backup);
    return "rolling";
  }
  /* pending 封存（定案出口）：指紋皆不符的未結清 pending，使用者匯出
     JSON 並明確確認後呼叫——移入 archive 槽（陣列保留，不刪除），
     清空 pending 解除匯入封鎖。封存寫入驗證失敗時 pending 不動。 */
  function archivePending(storage, uid, env, base) {
    if (!storage) return null;
    base = base || defaultBackupBase(uid, env);
    var slots = backupSlots(base);
    var pending = readBackupSlot(storage, slots.pending);
    if (!pending) return null;
    var list = readSlotRaw(storage, slots.archive);
    if (list === null) list = [];
    if (!Array.isArray(list)) throw slotUnreadableError(slots.archive);
    list.unshift(pending);
    writeSlotVerified(storage, slots.archive, list);
    clearSlot(storage, slots.pending);
    return pending;
  }
  /* 跨分頁鎖（定案）：匯入與還原共用同一把 Web Locks 鎖（依目的端+
     帳號命名），避免兩分頁同時操作備份槽位與目的端。環境不支援
     Web Locks（Node 離線測試、Emulator、舊瀏覽器）時降級直接執行，
     仍靠 transaction 指紋核對與槽位防護（原始不改寫、pending 只清
     自己那份）；降級環境下「另一分頁 transaction 進行中、目的端仍
     等於 before」時丟棄 pending 的風險無法完全排除，已知限制。 */
  function importLockName(env, uid) { return "yinian-data-import:" + env + ":" + uid; }
  function withImportLock(env, uid, fn) {
    try {
      if (typeof navigator !== "undefined" && navigator.locks &&
          typeof navigator.locks.request === "function")
        return navigator.locks.request(importLockName(env, uid), fn);
    } catch (e) {}
    /* 降級路徑同步例外正規化為 rejected Promise：槽位讀取等同步守衛
       （如 slot-unreadable）丟出時，呼叫端一律以 .catch 收到，不因
       同步丟出而卡死 UI（Web Locks 路徑本身即回傳 Promise）。 */
    try { return fn(); } catch (e) { return Promise.reject(e); }
  }
  /* 完整性核對（force 不得繞過）：內容指紋須與 beforeFingerprint 一致；
     afterFingerprint 非 null 時完整性標籤須存在且相符。回傳錯誤字串或 null。 */
  function integrityError(obj) {
    if (!isObj(obj) || !isObj(obj.data)) return "備份結構不符";
    if (!fingerprintMatches(obj.data, obj.beforeFingerprint))
      return "備份完整性驗證失敗：內容與 beforeFingerprint 不符（可能遭修改或損毀），拒絕還原";
    if (obj.afterFingerprint !== null && obj.afterFingerprint !== undefined) {
      if (typeof obj.integrity !== "string" || obj.integrity !== integrityTag(obj))
        return "備份完整性驗證失敗：afterFingerprint 標籤不符（可能遭修改），拒絕還原";
    } else if (obj.integrity !== undefined &&
        (typeof obj.integrity !== "string" || obj.integrity !== integrityTag(obj))) {
      return "備份完整性驗證失敗：完整性標籤不符（可能遭修改），拒絕還原";
    }
    return null;
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* 嚴格驗證：必要欄位須「存在」；合法 null 與欄位缺失嚴格區分，
     缺失一律拒絕，絕不推定為刪除（ChatGPT 2026-12-21 重現 data.calcs={} 誤刪）。 */
  /* 深層值域檢查：僅允許 JSON 型別、有限數字、深度上限，拒絕 __proto__ 鍵，
     避免損毀備份寫入 Firestore 時失敗或污染物件原型。 */
  function deepValueError(v, depth) {
    if (depth > 20) return "巢狀深度超過上限";
    if (v === null || typeof v === "string" || typeof v === "boolean") return null;
    if (typeof v === "number") return isFinite(v) ? null : "含非有限數字";
    if (Array.isArray(v)) {
      for (var i = 0; i < v.length; i++) {
        var e = deepValueError(v[i], depth + 1); if (e) return e;
      }
      return null;
    }
    if (isObj(v)) {
      var keys = Object.keys(v);
      for (var j = 0; j < keys.length; j++) {
        if (keys[j] === "__proto__") return "含不允許的鍵 __proto__";
        var e2 = deepValueError(v[keys[j]], depth + 1); if (e2) return e2;
      }
      return null;
    }
    return "含不允許的值型別";
  }
  function validateBackup(obj, uid, env) {
    var errors = [];
    if (!isObj(obj)) return { ok: false, errors: ["備份不是物件"] };
    var bytes = 0;
    try { bytes = utf8Bytes(JSON.stringify(obj)); } catch (e) { errors.push("備份無法序列化"); }
    if (bytes > MAX_BACKUP_BYTES) errors.push("備份超過容量上限 " + MAX_BACKUP_BYTES + " bytes（UTF-8 實際 " + bytes + "）");
    ["kind", "version", "uid", "env", "createdAt", "data", "beforeFingerprint", "afterFingerprint"]
      .forEach(function (k) { if (!has(obj, k)) errors.push("備份缺少必要欄位 " + k); });
    Object.keys(obj).forEach(function (k) {
      if (["kind", "version", "uid", "env", "createdAt", "data", "beforeFingerprint", "afterFingerprint", "integrity"].indexOf(k) < 0)
        errors.push("備份含白名單外欄位 " + k);
    });
    if (obj.kind !== BACKUP_KIND) errors.push("備份種類不符");
    if (obj.version !== BACKUP_VERSION) errors.push("備份版本不支援");
    if (typeof obj.uid !== "string" || !obj.uid) errors.push("備份帳號欄位不符");
    if (uid && obj.uid !== uid) errors.push("備份帳號不符");
    if (obj.env !== "formal" && obj.env !== "test") errors.push("備份環境欄位不符");
    if (env && obj.env !== env) errors.push("備份環境不符");
    if (typeof obj.createdAt !== "number" || !isFinite(obj.createdAt)) errors.push("備份 createdAt 型別不符");
    if (typeof obj.beforeFingerprint !== "string" || !obj.beforeFingerprint)
      errors.push("備份 beforeFingerprint 缺失或型別不符");
    if (has(obj, "afterFingerprint") && obj.afterFingerprint !== null &&
        typeof obj.afterFingerprint !== "string")
      errors.push("備份 afterFingerprint 型別不符");
    if (!isObj(obj.data)) { errors.push("備份結構不符"); return { ok: false, errors: errors }; }
    ["calcs", "order", "orderUpdatedAt"].forEach(function (k) {
      if (!has(obj.data, k)) errors.push("備份缺少必要欄位 data." + k);
    });
    Object.keys(obj.data).forEach(function (k) {
      if (["calcs", "order", "orderUpdatedAt"].indexOf(k) < 0)
        errors.push("備份含白名單外欄位 " + k);
    });
    if (has(obj.data, "order") && obj.data.order !== null &&
        (!Array.isArray(obj.data.order) || obj.data.order.length !== CALC_IDS.length ||
         obj.data.order.some(function (id) { return CALC_IDS.indexOf(id) < 0; }) ||
         new Set(obj.data.order).size !== obj.data.order.length))
      errors.push("備份 order 型別不符（須為四計算機完整排列或 null）");
    if (has(obj.data, "orderUpdatedAt") && obj.data.orderUpdatedAt !== null &&
        (typeof obj.data.orderUpdatedAt !== "number" || !isFinite(obj.data.orderUpdatedAt)))
      errors.push("備份 orderUpdatedAt 型別不符");
    if (!isObj(obj.data.calcs)) errors.push("備份結構不符");
    else {
      CALC_IDS.forEach(function (id) {
        if (!has(obj.data.calcs, id)) errors.push("備份缺少必要計算機 " + id);
      });
      Object.keys(obj.data.calcs).forEach(function (id) {
        if (CALC_IDS.indexOf(id) < 0) { errors.push("備份含白名單外計算機 " + id); return; }
        var c = obj.data.calcs[id];
        if (!isObj(c)) { errors.push("備份 " + id + " 結構不符"); return; }
        ["settings", "presets", "updatedAt"].forEach(function (k) {
          if (!has(c, k)) errors.push("備份缺少必要欄位 " + id + "." + k);
        });
        Object.keys(c).forEach(function (k) {
          if (["settings", "presets", "updatedAt"].indexOf(k) < 0)
            errors.push("備份含白名單外欄位 " + id + "." + k);
        });
        if (has(c, "settings") && c.settings !== null && !isObj(c.settings))
          errors.push("備份 " + id + ".settings 型別不符");
        if (has(c, "presets") && c.presets !== null && !Array.isArray(c.presets))
          errors.push("備份 " + id + ".presets 型別不符");
        if (Array.isArray(c.presets)) {
          if (c.presets.length > MAX_PRESETS) errors.push("備份 " + id + " 方案數超過上限");
          c.presets.forEach(function (pr, i) {
            if (!validPreset(pr)) errors.push("備份 " + id + ".presets[" + i + "] 結構不符");
          });
        }
        if (has(c, "updatedAt") && c.updatedAt !== null &&
            (typeof c.updatedAt !== "number" || !isFinite(c.updatedAt)))
          errors.push("備份 " + id + ".updatedAt 型別不符");
      });
    }
    if (isObj(obj.data)) {
      var deepErr = deepValueError(obj.data, 0);
      if (deepErr) errors.push("備份內容不符：" + deepErr);
      /* 完整性：重算 fingerprint(data) 與 beforeFingerprint 比對，
         不一致立即拒絕（ChatGPT 2026-12-21 重現竄改 settings=null 保留指紋誤刪）。
         force 僅處理目的端新修改衝突，不得繞過完整性失敗。 */
      var intErr = integrityError(obj);
      if (intErr) errors.push(intErr);
    }
    return { ok: errors.length === 0, errors: errors };
  }
  function restorePlan(backup, current, env, now, deviceId, force) {
    /* 完整性失敗一律阻擋，force 不得繞過（force 僅處理新修改衝突）。 */
    var intErr = integrityError(backup);
    if (intErr) return { blocked: true, integrity: true, reason: intErr };
    var curFp = fingerprint(current);
    /* 缺 afterFingerprint 不得略過新修改保護：僅當目前狀態與備份前
       指紋完全一致（尚未匯入/無新修改）才可還原，否則阻擋待明確確認。 */
    var changedSince = backup.afterFingerprint
      ? curFp !== backup.afterFingerprint
      : !fingerprintMatches(current, backup.beforeFingerprint);
    if (changedSince && !force)
      return { blocked: true, reason: backup.afterFingerprint
        ? "匯入後目的端已有新修改，還原將覆蓋，須明確確認"
        : "備份缺少匯入後指紋，無法確認目的端無新修改，還原須明確確認" };
    var write = {}, data = backup.data;
    for (var ci = 0; ci < CALCS.length; ci++) {
      var cc = data && data.calcs && data.calcs[CALCS[ci].id];
      if (!isObj(cc) || !has(cc, "settings") || !has(cc, "presets") || !has(cc, "updatedAt"))
        return { blocked: true, reason: "備份缺少必要計算機欄位 " + CALCS[ci].id + "，拒絕還原（缺失不推定刪除）" };
    }
    if (!data || !has(data, "order") || !has(data, "orderUpdatedAt"))
      return { blocked: true, reason: "備份缺少必要排序欄位，拒絕還原（缺失不推定刪除）" };
    CALCS.forEach(function (calc) {
      var f = fields(env, calc);
      var c = data.calcs[calc.id];
      var cur = current.calcs[calc.id];
      var touched = false;
      if (!equal(c.settings, cur.settings)) {
        write[f.settings] = c.settings === null ? DELETE : clone(c.settings); touched = true;
      }
      if (!equal(c.presets, cur.presets)) {
        write[f.presets] = c.presets === null ? DELETE : clone(c.presets); touched = true;
      }
      if (touched) {
        var base = typeof cur.updatedAt === "number" ? cur.updatedAt : 0;
        write[f.updatedAt] = Math.max(now, base + 1);
        if (deviceId) write[f.deviceId] = deviceId;
      }
    });
    if (!equal(data.order, current.order)) {
      write[ENVS[env].orderField] = data.order === null ? DELETE : data.order.slice();
      var obase = typeof current.orderUpdatedAt === "number" ? current.orderUpdatedAt : 0;
      write[ENVS[env].orderAtField] = Math.max(now, obase + 1);
    }
    return { blocked: false, write: write, changed: Object.keys(write).length > 0 };
  }

  /* 偵測提示：來源指紋變化才再提示；稍後 snooze、對該指紋不再提醒。 */
  function shouldPrompt(opts) {
    if (!opts.loggedIn || !opts.hasDiff) return false;
    var rec = opts.record || {};
    if (rec.neverFingerprint && rec.neverFingerprint === opts.srcFingerprint) return false;
    if (rec.snoozeUntil && opts.now < rec.snoozeUntil &&
        rec.snoozeFingerprint === opts.srcFingerprint) return false;
    if (rec.handledFingerprint === opts.srcFingerprint) return false;
    return true;
  }

  /* 成本估算（補正）：預覽讀 2；執行前備份讀已含於預覽，transaction 內
     重讀 2 + 寫 1；偵測每次檢查讀 1（24h 節流、訪客不查）。
     一次完整匯入約 4 讀 1 寫；還原約 2 讀 1 寫。估算非實測。 */
  var COST = { previewReads: 2, importReads: 4, importWrites: 1,
    restoreReads: 2, restoreWrites: 1, detectReadsPerCheck: 1 };

  function docRef(db, env, uid) { return db.collection(ENVS[env].collection).doc(uid); }
  /* 寫入語意：文件存在用 update（頂層欄位整體取代，巢狀 settings 不殘留
     匯入後新增欄位；未列欄位如其他計算機/已讀/管理員資料完全不動），
     不存在用 set。避免 set merge:true 遞迴合併巢狀 map 造成殘留。 */
  function txWrite(tx, ref, exists, write) {
    if (exists && typeof tx.update === "function") tx.update(ref, write);
    else if (exists) tx.set(ref, write, { mergeFields: Object.keys(write) });
    else tx.set(ref, write);
  }
  /* 目的端原始文件若含萃取會遺失的方案（格式不符或超過上限），
     覆寫 presets 欄位將遺失該資料，一律中止並提示，不默默丟棄。 */
  function lossyPresetsFields(rawDoc, env, write) {
    var bad = [];
    CALCS.forEach(function (calc) {
      var f = fields(env, calc);
      if (!has(write, f.presets)) return;
      var raw = rawDoc ? rawDoc[f.presets] : undefined;
      if (Array.isArray(raw) &&
          (raw.length > MAX_PRESETS || raw.some(function (pr) { return !validPreset(pr); })))
        bad.push(calc.label);
    });
    return bad;
  }
  function snapData(snap) { return snap && snap.exists ? (snap.data() || {}) : {}; }

  /* pending 結清（ack lost 定案）：匯入開始前（鎖內）讀目的端指紋比對
     pending 的 before/afterFingerprint——相符 after＝前次其實已寫入，
     把 pending 轉入正式槽（原始槽空缺時先建原始備份；轉入失敗即中止
     本次匯入並保留 pending，不假裝已結清）；相符 before＝
     前次未寫入，安全丟棄；皆不符或 pending 驗證不過＝保留 pending 並
     以 pending-unresolved 停止匯入（出口：匯出 JSON 後封存，見
     archivePending）。pending 每帳號×目的端最多一份，未結清前新匯入
     不得覆寫它（本函式在 executeImportLocked 寫新 pending 之前執行）。 */
  function reconcilePending(db, opts, base, slots) {
    if (!opts.storage) return Promise.resolve("none");
    var pending = readBackupSlot(opts.storage, slots.pending);
    if (!pending) return Promise.resolve("none");
    if (!validateBackup(pending, opts.uid, opts.dstEnv).ok) {
      var verr = new Error("有一份未結清的匯入備份驗證不過，已停止本次匯入。" +
        "請先匯出該備份 JSON，再決定還原或封存後繼續。");
      verr.code = "pending-unresolved"; return Promise.reject(verr);
    }
    var dstRef = docRef(db, opts.dstEnv, opts.uid);
    return dstRef.get({ source: "server" }).then(function (snap) {
      var curFp = fingerprint(extract(snapData(snap), opts.dstEnv));
      if (pending.afterFingerprint && curFp === pending.afterFingerprint) {
        /* 轉入失敗（配額不足等）絕不吞掉：中止本次匯入（Firestore
           零寫入）、保留 pending 待下次結清；若假裝已轉入、續行匯入
           寫入新 pending，會蓋掉這份唯一備份（2026-12-22 Claude
           複審 P2：ack lost＋儲存已滿情境實測資料全失）。匯入成功
           路徑轉入失敗留下的 pending，下次匯入亦走同一規則。 */
        try {
          promoteImportBackup(opts.storage, base, pending);
        } catch (e) {
          var perr = new Error("未結清備份轉入正式備份槽失敗，已停止本次" +
            "匯入（未寫入任何資料），該備份仍保留：" + (e && e.message || e) +
            "（若為儲存空間不足，請先匯出備份 JSON 後再試）");
          perr.code = "backup-failed"; throw perr;
        }
        clearSlot(opts.storage, slots.pending);
        return "promoted";
      }
      if (curFp === pending.beforeFingerprint) {
        clearSlot(opts.storage, slots.pending);
        return "discarded";
      }
      var err = new Error("有一份結果未明的匯入備份尚未結清（目的端狀態與該備份的" +
        "匯入前／後指紋皆不符），已停止本次匯入。請先匯出該備份 JSON，" +
        "再決定還原或封存後繼續。");
      err.code = "pending-unresolved"; throw err;
    });
  }

  /* 執行匯入：守衛 -> 跨分頁鎖 -> 結清 pending -> 先讀兩端 -> 備份
     目的端寫入 pending 槽並驗證（預期 afterFingerprint 於 transaction
     之前算好寫入；失敗禁止匯入）-> transaction 內重讀核對來源/目的
     指紋與預覽一致（他裝置改動即中止）-> 原子寫入 -> 成功才把備份
     轉入原始/滾動槽並清 pending（只清自己那份）；transaction 失敗或
     結果不明時 pending 保留待下次結清，不擠掉任何正式槽位。
     storage: {getItem,setItem,removeItem?}（本機）；backupKey 為槽位 base，
     未給時以預設 key 推導。 */
  function executeImport(db, opts) {
    var guardErr = accessGuardError(opts || {});
    if (guardErr) return Promise.reject(guardErr);
    return withImportLock(opts.dstEnv, opts.uid, function () {
      return executeImportLocked(db, opts);
    });
  }
  function executeImportLocked(db, opts) {
    var srcRef = docRef(db, opts.srcEnv, opts.uid);
    var dstRef = docRef(db, opts.dstEnv, opts.uid);
    var base = opts.backupKey || defaultBackupBase(opts.uid, opts.dstEnv);
    var slots = backupSlots(base);
    return reconcilePending(db, opts, base, slots).then(function () {
    /* 寫入 Firestore 之前先確認原始／滾動槽可讀：滾動槽損毀時若先
       寫入、之後才在轉入時失敗，匯入雖完成但備份卡在未完成區，且
       原始槽尚空缺時風險更高——讀不懂就零寫入中止（寫入路徑維持
       嚴格；清單才逐槽容錯）。2026-12-22 Claude 複審第三輪 P2。 */
    if (opts.storage) {
      readBackupSlot(opts.storage, slots.original);
      readRollingSlot(opts.storage, slots.rolling);
    }
    return Promise.all([
      srcRef.get({ source: "server" }), dstRef.get({ source: "server" })
    ]).then(function (snaps) {
      var src = extract(snapData(snaps[0]), opts.srcEnv);
      var dst = extract(snapData(snaps[1]), opts.dstEnv);
      var now = opts.now || Date.now();
      var plan = buildPlan(src, dst, opts.dstEnv, opts.choices, now, opts.deviceId, opts.makeId);
      if (!plan.summary.changed) return { noop: true, summary: plan.summary };
      var backup = makeBackup(opts.uid, opts.dstEnv, dst, now);
      if (!opts.storage) {
        var e0 = new Error("備份失敗，已禁止匯入：未提供本機儲存");
        e0.code = "backup-failed"; throw e0;
      }
      /* 預期匯入後指紋於 transaction 之前算好並寫進 pending（定案）：
         ack lost 時下次匯入靠它判定前次是否已寫入。 */
      var expectedAfter = extract(
        Object.assign({}, snapData(snaps[1]), plan.write), opts.dstEnv);
      setAfterFingerprint(backup, fingerprint(expectedAfter));
      /* 容量檢查必須在寫入 pending 之前：超過上限的備份寫進去也通不過
         validateBackup、永遠無法還原，等於沒有備份（2026-12-22 Claude
         複審 P2）。超限即中止，Firestore 零寫入。還原快照路徑同樣在
         寫入前檢查（見 executeRestoreLocked）；舊備份遷移路徑已經
         validateBackup（含容量）把關，超限不遷移、保留舊 key。 */
      if (backupBytes(backup) > MAX_BACKUP_BYTES) {
        var e1 = new Error("備份超過容量上限 " + MAX_BACKUP_BYTES +
          " bytes，已禁止匯入（未寫入任何資料）。請先匯出備份 JSON 或縮減目的端資料後再試");
        e1.code = "backup-failed"; throw e1;
      }
      migrateLegacyBackup(opts.storage, base, opts.uid, opts.dstEnv);
      try {
        writeSlotVerified(opts.storage, slots.pending, backup);
        var back = readBackupSlot(opts.storage, slots.pending);
        if (!back || back.beforeFingerprint !== backup.beforeFingerprint)
          throw new Error("備份驗證失敗");
      } catch (e) {
        var err = new Error("備份失敗，已禁止匯入：" + (e && e.message || e) +
          "（若為儲存空間不足，請先匯出備份 JSON 後再試）");
        err.code = "backup-failed"; throw err;
      }
      var srcFp = fingerprint(src), dstFp = fingerprint(dst);
      return db.runTransaction(function (tx) {
        return Promise.all([tx.get(srcRef), tx.get(dstRef)]).then(function (ts) {
          var s2 = extract(snapData(ts[0]), opts.srcEnv);
          var d2 = extract(snapData(ts[1]), opts.dstEnv);
          if (fingerprint(s2) !== srcFp || fingerprint(d2) !== dstFp) {
            var e2 = new Error("來源或目的端資料已變更，請重新預覽");
            e2.code = "changed-during-import"; throw e2;
          }
          var lossy = lossyPresetsFields(snapData(ts[1]), opts.dstEnv, plan.write);
          if (lossy.length) {
            var e3 = new Error("目的端" + lossy.join("、") +
              "含無法辨識的方案資料，為避免遺失已中止匯入");
            e3.code = "dst-lossy-presets"; throw e3;
          }
          txWrite(tx, dstRef, !!(ts[1] && ts[1].exists), plan.write);
          return null;
        });
      }).then(function () {
        /* 轉入正式槽（原始槽空缺入原始槽，否則滾動槽）並清 pending；
           只清槽內仍是本份備份的那份，不動另一分頁的 pending（跨分頁
           鎖下通常不會發生，降級環境的最後防線）。轉入失敗時保留
           pending 待下次結清，不影響已完成的匯入。 */
        var stored = "pending";
        try {
          stored = promoteImportBackup(opts.storage, base, backup);
          var leftPending = readBackupSlot(opts.storage, slots.pending);
          if (leftPending && leftPending.beforeFingerprint === backup.beforeFingerprint)
            clearSlot(opts.storage, slots.pending);
        } catch (e) { stored = "pending"; }
        return { noop: false, summary: plan.summary, backup: backup, backupStored: stored };
      });
    });
    });
  }

  /* 執行還原（P-BUG-004 快照定案）：先自伺服器讀目的端現況並算還原
     計畫；有 opts.storage 時，先把「現況」存成滾動槽快照並驗證成功才
     繼續（快照失敗＝Firestore 零寫入中止；快照記錄還原後指紋，使日後
     以快照還原回去時不被判定為新修改、不必強制）；再進 transaction
     重讀並核對指紋與計畫所依據的現況一致（不一致即中止），才覆寫。
     未傳 storage 時不另存快照（離線/Emulator 相容；瀏覽器層一律傳）。 */
  function executeRestore(db, opts) {
    var guardErr = accessGuardError(opts || {});
    if (guardErr) return Promise.reject(guardErr);
    /* 與匯入共用同一把跨分頁鎖（依還原目的端+帳號） */
    return withImportLock(opts.env, opts.uid, function () {
      return executeRestoreLocked(db, opts);
    });
  }
  function executeRestoreLocked(db, opts) {
    var v = validateBackup(opts.backup, opts.uid, opts.env);
    if (!v.ok) {
      var err = new Error("備份驗證失敗：" + v.errors.join("；"));
      err.code = "backup-invalid"; return Promise.reject(err);
    }
    var ref = docRef(db, opts.env, opts.uid);
    var now = opts.now || Date.now();
    var base = opts.backupKey || defaultBackupBase(opts.uid, opts.env);
    return ref.get({ source: "server" }).then(function (snap0) {
      var current = extract(snapData(snap0), opts.env);
      var plan = restorePlan(opts.backup, current, opts.env,
        now, opts.deviceId, opts.force);
      if (plan.blocked) {
        var e = new Error(plan.reason); e.code = "restore-blocked"; throw e;
      }
      if (!plan.changed) return { noop: true };
      var lossy = lossyPresetsFields(snapData(snap0), opts.env, plan.write);
      if (lossy.length) {
        var e4 = new Error("目的端" + lossy.join("、") +
          "含無法辨識的方案資料，為避免遺失已中止還原");
        e4.code = "dst-lossy-presets"; throw e4;
      }
      var snapshot = null;
      if (opts.storage) {
        /* 還原後狀態＝現況原始文件套用 plan.write 後萃取（DELETE 欄位
           視為移除）；快照的 afterFingerprint 指向它，「還原回去」時
           目前指紋與之相符，不觸發新修改保護、不必強制。 */
        var merged = Object.assign({}, snapData(snap0));
        Object.keys(plan.write).forEach(function (k) {
          if (plan.write[k] === DELETE) delete merged[k];
          else merged[k] = plan.write[k];
        });
        snapshot = makeBackup(opts.uid, opts.env, current, now);
        setAfterFingerprint(snapshot, fingerprint(extract(merged, opts.env)));
        if (backupBytes(snapshot) > MAX_BACKUP_BYTES) {
          var e11 = new Error("還原前快照超過容量上限 " + MAX_BACKUP_BYTES +
            " bytes，已中止還原（未寫入任何資料）。請先匯出備份 JSON 後再試");
          e11.code = "snapshot-failed"; throw e11;
        }
        migrateLegacyBackup(opts.storage, base, opts.uid, opts.env);
        try {
          addRollingBackup(opts.storage, base, snapshot);
        } catch (e5) {
          var serr = new Error("還原前快照保存失敗，已中止還原（未寫入任何資料）：" +
            (e5 && e5.message || e5) +
            "（若為儲存空間不足，請先匯出備份 JSON 後再試）");
          serr.code = "snapshot-failed"; throw serr;
        }
      }
      var curFp = fingerprint(current);
      return db.runTransaction(function (tx) {
        return tx.get(ref).then(function (snap) {
          var cur2 = extract(snapData(snap), opts.env);
          if (fingerprint(cur2) !== curFp) {
            var e6 = new Error("目的端資料已變更，請重新確認後再還原");
            e6.code = "changed-during-restore"; throw e6;
          }
          var write = {};
          Object.keys(plan.write).forEach(function (k) {
            write[k] = plan.write[k] === DELETE
              ? opts.deleteField() : plan.write[k];
          });
          txWrite(tx, ref, !!(snap && snap.exists), write);
          return { noop: false, snapshot: snapshot };
        });
      });
    });
  }

  var api = {
    CALCS: CALCS, ENVS: ENVS, CALC_IDS: CALC_IDS, DELETE: DELETE, COST: COST,
    BACKUP_KIND: BACKUP_KIND, BACKUP_VERSION: BACKUP_VERSION,
    MAX_BACKUP_BYTES: MAX_BACKUP_BYTES, fields: fields, isBlank: isBlank,
    extract: extract, diffPreview: diffPreview, mergePresets: mergePresets,
    buildPlan: buildPlan, makeBackup: makeBackup, validateBackup: validateBackup,
    restorePlan: restorePlan, shouldPrompt: shouldPrompt, fingerprint: fingerprint,
    executeImport: executeImport, executeRestore: executeRestore, equal: equal, utf8Bytes: utf8Bytes,
    ADMIN_EMAIL: ADMIN_EMAIL, isAdminUser: isAdminUser,
    ACCESS_MODE: ACCESS_MODE, TEST_USER_EMAILS: TEST_USER_EMAILS, canUseImport: canUseImport,
    fingerprintLegacy: fingerprintLegacy, fingerprintMatches: fingerprintMatches,
    integrityError: integrityError, setAfterFingerprint: setAfterFingerprint,
    ROLLING_BACKUP_MAX: ROLLING_BACKUP_MAX, backupSlots: backupSlots,
    defaultBackupBase: defaultBackupBase, listBackups: listBackups,
    migrateLegacyBackup: migrateLegacyBackup, addRollingBackup: addRollingBackup,
    readBackupSlot: readBackupSlot, readRollingSlot: readRollingSlot,
    archivePending: archivePending, reconcilePending: reconcilePending,
    importLockName: importLockName
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  if (typeof document === "undefined") return;
  window.__dataImport = api;

  /* ---------- 瀏覽器層（測試版先行；正式移植時 CURRENT_ENV 改 formal） ---------- */
  var CURRENT_ENV = "test";
  var state = { user: null, srcEnv: "formal", dstEnv: "test",
    src: null, dst: null, preview: null, busy: false };
  function ls() {
    try { return window.localStorage; } catch (e) { return null; }
  }
  /* 身分一律即時讀 Firebase Auth，不用快取或先前狀態（P-BUG-004）。 */
  function freshUser() {
    try { return firebase.auth().currentUser || null; } catch (e) { return null; }
  }
  function canUse() { return canUseImport(freshUser()); }
  function backupKey(uid, env) { return "dataImport.backup:" + env + ":" + uid; }
  function detectKey(uid) { return "dataImport.detect:" + CURRENT_ENV + ":" + uid; }
  function deviceId() {
    var s = ls(), k = "dataImport.deviceId", v = s && s.getItem(k);
    if (!v) { v = Math.random().toString(36).slice(2); if (s) s.setItem(k, v); }
    return v;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var panel = null, banner = null;
  function buildPanel() {
    if (panel) return panel;
    panel = el("div", "di-overlay");
    panel.hidden = true;
    panel.setAttribute("data-esc-modal", "");
    panel.setAttribute("data-esc-close", ".di-close");
    var box = el("div", "di-box");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "資料匯入");
    var head = el("div", "di-head");
    head.appendChild(el("h2", null, "資料匯入"));
    var close = el("button", "di-close", "關閉");
    close.type = "button";
    close.addEventListener("click", function () { panel.hidden = true; });
    head.appendChild(close);
    var body = el("div", "di-body");
    box.appendChild(head); box.appendChild(body);
    panel.appendChild(box);
    document.body.appendChild(panel);
    if (!document.getElementById("di-style")) {
      var st = el("style"); st.id = "di-style";
      st.textContent =
        ".di-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:90;display:flex;align-items:center;justify-content:center;padding:12px}" +
        ".di-overlay[hidden]{display:none}" +
        ".di-box{background:var(--card,#fff);color:var(--text,#111);border:1px solid var(--line,#ccc);border-radius:14px;max-width:640px;width:100%;max-height:88vh;overflow:auto;padding:16px}" +
        ".di-head{display:flex;justify-content:space-between;align-items:center}" +
        ".di-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid var(--line,#ddd);padding:10px 0}" +
        ".di-row .di-name{font-weight:700;min-width:96px}" +
        ".di-msg{margin:10px 0;white-space:pre-wrap}" +
        ".di-banner{border:1px solid var(--line,#ccc);border-radius:12px;padding:12px;margin:12px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
        ".di-banner[hidden]{display:none}";
      document.head.appendChild(st);
    }
    return panel;
  }
  function msg(text) {
    var b = panel.querySelector(".di-body");
    var m = b.querySelector(".di-msg") || el("div", "di-msg");
    m.textContent = text; b.appendChild(m);
  }
  function strategySelect(value) {
    var sel = el("select", "di-strategy");
    [["fill", "僅補空缺"], ["keep", "保留目的端"], ["source", "採用來源端（覆寫）"]]
      .forEach(function (o) {
        var op = el("option", null, o[1]); op.value = o[0];
        if (o[0] === value) op.selected = true;
        sel.appendChild(op);
      });
    return sel;
  }
  function renderPreview() {
    var body = panel.querySelector(".di-body");
    body.innerHTML = "";
    var dirRow = el("div", "di-row");
    var dirSel = el("select", "di-dir");
    [["formal>test", "正式版 → 測試版"], ["test>formal", "測試版 → 正式版"]]
      .forEach(function (o) {
        var op = el("option", null, o[1]); op.value = o[0];
        if (o[0] === state.srcEnv + ">" + state.dstEnv) op.selected = true;
        dirSel.appendChild(op);
      });
    dirSel.addEventListener("change", function () {
      var p = dirSel.value.split(">");
      state.srcEnv = p[0]; state.dstEnv = p[1];
      loadPreview();
    });
    dirRow.appendChild(el("span", "di-name", "匯入方向"));
    dirRow.appendChild(dirSel);
    body.appendChild(dirRow);
    if (!state.user) { msg("請先登入 Google 帳號，匯入限同一帳號的正式版與測試版資料。"); return; }
    if (!canUseImport(state.user)) { msg("資料匯入尚未開放。"); return; }
    if (!state.preview) { msg("讀取中…"); return; }
    var selects = {};
    CALCS.forEach(function (calc) {
      var d = state.preview.calcs[calc.id];
      var row = el("div", "di-row");
      row.appendChild(el("span", "di-name", calc.label));
      var info = "設定：" + ({ same: "相同", diff: "不同", dstBlank: "目的端空白", srcBlank: "來源空白" })[d.settings] +
        "；方案 來源 " + d.srcPresets + "／目的 " + d.dstPresets +
        "，可新增 " + d.addPresets + (d.conflictPresets ? "（衝突保留兩版 " + d.conflictPresets + "）" : "");
      row.appendChild(el("span", null, info));
      var sel = strategySelect("fill");
      selects[calc.id] = sel;
      row.appendChild(sel);
      var lab = el("label", null, " 合併方案");
      var chk = el("input"); chk.type = "checkbox"; chk.checked = true;
      chk.className = "di-presets-" + calc.id;
      lab.insertBefore(chk, lab.firstChild);
      row.appendChild(lab);
      body.appendChild(row);
    });
    var oRow = el("div", "di-row");
    oRow.appendChild(el("span", "di-name", "自訂排序"));
    oRow.appendChild(el("span", null,
      { same: "相同", diff: "不同", dstBlank: "目的端未設定", srcBlank: "來源未設定" }[state.preview.order]));
    var oSel = strategySelect("fill"); selects.__order = oSel;
    oRow.appendChild(oSel);
    body.appendChild(oRow);
    var tRow = el("div", "di-row");
    tRow.appendChild(el("span", "di-name", "主題"));
    var s = ls();
    var srcTheme = s && s.getItem(ENVS[state.srcEnv].themeKey);
    var dstTheme = s && s.getItem(ENVS[state.dstEnv].themeKey);
    tRow.appendChild(el("span", null, "同瀏覽器複製：來源 " + (srcTheme || "未設定") +
      "／目的 " + (dstTheme || "未設定")));
    var tChk = el("input"); tChk.type = "checkbox"; tChk.className = "di-theme";
    tChk.checked = !!srcTheme && srcTheme !== dstTheme;
    var tLab = el("label", null, " 複製主題"); tLab.insertBefore(tChk, tLab.firstChild);
    tRow.appendChild(tLab);
    body.appendChild(tRow);
    var act = el("div", "di-row");
    var go = el("button", "di-go", "確認匯入（先自動備份目的端）");
    go.type = "button";
    go.addEventListener("click", function () {
      if (state.busy) return;
      var fresh = freshUser();
      if (!canUseImport(fresh)) { msg("資料匯入尚未開放。"); return; }
      state.user = fresh;
      var choices = { calcs: {}, order: selects.__order.value };
      CALCS.forEach(function (calc) {
        choices.calcs[calc.id] = {
          settings: selects[calc.id].value,
          presets: panel.querySelector(".di-presets-" + calc.id).checked
        };
      });
      var overwrite = CALCS.some(function (c) {
        return choices.calcs[c.id].settings === "source" &&
          state.preview.calcs[c.id].settings === "diff";
      }) || choices.order === "source";
      if (overwrite && !window.confirm("已選擇採用來源端，將覆寫目的端不同設定。匯入前會自動備份，確定繼續？")) return;
      state.busy = true; go.disabled = true;
      var uid = state.user.uid;
      executeImport(firebase.firestore(), {
        uid: uid, user: state.user, srcEnv: state.srcEnv, dstEnv: state.dstEnv,
        choices: choices, deviceId: deviceId(),
        storage: ls(), backupKey: backupKey(uid, state.dstEnv)
      }).then(function (r) {
        if (tChk.checked && srcTheme && s) s.setItem(ENVS[state.dstEnv].themeKey, srcTheme);
        /* backupStored=pending 表示備份只暫存在未完成區、沒有還原
           按鈕，文案必須照實說（第二輪清單拿掉 pending 還原後，原
           文案「可還原」變成不實，2026-12-22 Claude 複審第三輪 P2） */
        msg(r.noop ? "無可匯入差異，未寫入。"
          : r.backupStored === "pending"
            ? "匯入完成。目的端備份暫存於未完成區，請先匯出 JSON 保存，下次匯入會自動結清。"
            : "匯入完成。目的端備份已保存，可還原。");
        markHandled();
        loadPreview(true);
      }).catch(function (e) {
        msg("匯入未完成：" + (e && e.message || e));
      }).then(function () { state.busy = false; go.disabled = false; });
    });
    act.appendChild(go);
    var entries = backupEntries();
    if (!entries.length) act.appendChild(el("span", null, "尚無本機備份"));
    entries.forEach(function (entry) {
      if (!entry.backup) { /* 槽位讀不懂：顯示錯誤，不假裝沒有備份 */
        act.appendChild(el("span", null, entry.label));
        return;
      }
      /* 未結清 pending 不提供還原（結果未明，還原可能蓋掉已完成的
         匯入）：僅可匯出 JSON 與封存；匯出的 JSON 可經下方「還原
         JSON 備份」明確處理。原始／滾動／封存備份皆可還原。 */
      if (entry.kind !== "pending") {
        var restoreBtn = el("button", "di-restore", "還原：" + entry.label);
        restoreBtn.type = "button";
        restoreBtn.addEventListener("click", function () { doRestore(false, entry.backup); });
        act.appendChild(restoreBtn);
      }
      var expBtn = el("button", "di-export-entry", "匯出：" + entry.label);
      expBtn.type = "button";
      expBtn.addEventListener("click", function () { downloadBackup(entry.backup); });
      act.appendChild(expBtn);
      if (entry.kind === "pending") {
        /* 未結清 pending 的定案出口：匯出 JSON 後明確確認才封存 */
        var arcBtn = el("button", "di-archive-pending", "封存未完成備份並解除封鎖");
        arcBtn.type = "button";
        arcBtn.addEventListener("click", function () {
          if (!window.confirm("請先匯出這份未完成備份的 JSON 保存。封存後它會移入封存區（不刪除），並解除匯入封鎖。確定封存？")) return;
          var s2 = ls();
          if (!s2 || !state.user) return;
          /* 封存失敗（空間不足／封存槽損毀）要顯示錯誤，不可無聲
             無息；失敗時 archivePending 在清 pending 之前丟出，
             未完成備份保持不動（2026-12-22 Claude 複審第三輪 P3） */
          try {
            archivePending(s2, state.user.uid, state.dstEnv,
              backupKey(state.user.uid, state.dstEnv));
          } catch (e) {
            msg("封存失敗，未完成備份未更動：" + (e && e.message || e));
            return;
          }
          msg("已封存未完成備份，匯入封鎖解除。");
          loadPreview(true);
        });
        act.appendChild(arcBtn);
      }
    });
    var exportBtn = el("button", "di-export", "匯出備份 JSON");
    exportBtn.type = "button";
    exportBtn.addEventListener("click", exportBackup);
    act.appendChild(exportBtn);
    var importLab = el("label", null, " 還原 JSON 備份");
    var file = el("input"); file.type = "file"; file.accept = "application/json";
    file.addEventListener("change", function () {
      if (file.files && file.files[0]) importBackupFile(file.files[0]);
    });
    importLab.insertBefore(file, importLab.firstChild);
    act.appendChild(importLab);
    body.appendChild(act);
    msg("預設僅補空缺並合併方案，不覆寫目的端、不刪除來源或目的端方案。");
  }
  /* 備份清單（原始→滾動→pending→封存）：原始槽標示「最早可得」；
     listBackups 會順帶把舊單一 key 備份遷移至原始槽。清單逐槽讀取：
     單一槽位讀不懂時只有該槽回錯誤項顯示，其他完好槽照常列出，
     不把損毀備份假裝成不存在、也不拖垮整份清單。 */
  function backupEntries() {
    var s = ls();
    if (!s || !state.user) return [];
    var list;
    try {
      list = listBackups(s, state.user.uid, state.dstEnv,
        backupKey(state.user.uid, state.dstEnv));
    } catch (e) {
      return [{ kind: "unreadable", backup: null,
        label: "備份讀取失敗：" + (e && e.message || e) }];
    }
    var out = [];
    function fmt(b) {
      try { return new Date(b.createdAt).toLocaleString(); } catch (e) { return ""; }
    }
    /* 逐槽錯誤項：只有損毀的那一槽顯示錯誤，其他完好槽照常列出
       （可匯出／可還原），不因一槽損毀整份清單消失（第三輪 P2）。 */
    function slotErr(kind, name, err) {
      out.push({ kind: "unreadable", slot: kind, backup: null,
        label: name + "讀取失敗：" + (err && err.message || err) });
    }
    var errs = list.errors || {};
    if (list.original)
      out.push({ kind: "original", backup: list.original, label: "原始備份（最早可得）· " + fmt(list.original) });
    else if (errs.original) slotErr("original", "原始備份", errs.original);
    if (errs.rolling) slotErr("rolling", "滾動備份", errs.rolling);
    else list.rolling.forEach(function (b, i) {
      out.push({ kind: "rolling", backup: b, label: "備份 " + (i + 1) + " · " + fmt(b) });
    });
    if (list.pending)
      out.push({ kind: "pending", backup: list.pending, label: "未完成匯入的備份 · " + fmt(list.pending) });
    else if (errs.pending) slotErr("pending", "未完成備份", errs.pending);
    if (errs.archive) slotErr("archive", "封存備份", errs.archive);
    else list.archive.forEach(function (b, i) {
      out.push({ kind: "archive", backup: b, label: "封存備份 " + (i + 1) + " · " + fmt(b) });
    });
    /* 舊 key 損毀（原始槽完好或不存在時才會走到）另外提示，不重複
       報原始槽的錯誤。 */
    if (errs.migration && !errs.original)
      slotErr("legacy", "舊備份", errs.migration);
    return out;
  }
  function doRestore(force, backupOverride) {
    var fresh = freshUser();
    if (!canUseImport(fresh)) { msg("資料匯入尚未開放。"); return; }
    state.user = fresh;
    var backup = backupOverride;
    if (!backup) { msg("尚無本機備份。"); return; }
    executeRestore(firebase.firestore(), {
      uid: state.user.uid, user: state.user, env: state.dstEnv, backup: backup,
      deviceId: deviceId(), force: force,
      storage: ls(), backupKey: backupKey(state.user.uid, state.dstEnv),
      deleteField: function () { return firebase.firestore.FieldValue.delete(); }
    }).then(function (r) {
      msg(r.noop ? "目的端已與備份相同，未寫入。" : "已還原所選備份。");
      loadPreview(true);
    }).catch(function (e) {
      if (e && e.code === "restore-blocked" &&
          window.confirm(e.message + "。仍要還原並覆蓋新修改？")) {
        doRestore(true, backup); return;
      }
      msg("還原未完成：" + (e && e.message || e));
    });
  }
  function downloadBackup(backup) {
    var blob = new window.Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    var a = el("a");
    a.href = window.URL.createObjectURL(blob);
    a.download = "yinian-import-backup-" + state.dstEnv + ".json";
    a.click();
    setTimeout(function () { window.URL.revokeObjectURL(a.href); }, 1000);
  }
  function exportBackup() {
    if (!canUse()) { msg("資料匯入尚未開放。"); return; }
    var entries = backupEntries().filter(function (e) { return !!e.backup; });
    if (!entries.length) { msg("尚無本機備份可匯出。"); return; }
    downloadBackup(entries[0].backup);
  }
  function importBackupFile(file) {
    var fresh = freshUser();
    if (!canUseImport(fresh)) { msg("資料匯入尚未開放。"); return; }
    state.user = fresh;
    file.text().then(function (text) {
      var obj;
      try { obj = JSON.parse(text); } catch (e) { msg("JSON 格式錯誤。"); return; }
      var v = validateBackup(obj, state.user.uid, state.dstEnv);
      if (!v.ok) { msg("備份驗證失敗：" + v.errors.join("；")); return; }
      doRestore(false, obj);
    });
  }
  function loadPreview(keepMsg) {
    if (!canUseImport(state.user)) { renderPreview(); return; }
    var uid = state.user.uid, db = firebase.firestore();
    Promise.all([
      docRef(db, state.srcEnv, uid).get({ source: "server" }),
      docRef(db, state.dstEnv, uid).get({ source: "server" })
    ]).then(function (snaps) {
      if (!state.user || state.user.uid !== uid) return;
      state.src = extract(snapData(snaps[0]), state.srcEnv);
      state.dst = extract(snapData(snaps[1]), state.dstEnv);
      state.preview = diffPreview(state.src, state.dst);
      var old = keepMsg && panel.querySelector(".di-msg") &&
        panel.querySelector(".di-msg").textContent;
      renderPreview();
      if (old) msg(old);
    }).catch(function (e) {
      state.preview = null; renderPreview();
      msg("讀取失敗（離線或權限）：" + (e && e.message || e));
    });
  }
  function openPanel() {
    state.user = freshUser();
    if (!canUseImport(state.user)) return; /* 未開放對象不得開啟面板（入口亦不顯示） */
    buildPanel();
    panel.hidden = false;
    state.preview = null;
    renderPreview();
    loadPreview();
  }
  function detectRecord() {
    var s = ls();
    try { return JSON.parse(s.getItem(detectKey(state.user.uid))) || {}; }
    catch (e) { return {}; }
  }
  function saveDetect(rec) {
    var s = ls();
    if (s) s.setItem(detectKey(state.user.uid), JSON.stringify(rec));
  }
  function markHandled() {
    if (!state.src) return;
    var rec = detectRecord();
    rec.handledFingerprint = fingerprint(state.src);
    saveDetect(rec);
    if (banner) banner.hidden = true;
  }
  /* 雙向偵測：檢查另一端 -> 目前端；24h 節流，訪客不查，
     與更新日誌彈窗互斥（彈窗開著時延後）。 */
  function detect() {
    if (!canUseImport(state.user) || !ls()) return; /* 偵測橫幅僅開放對象（P-BUG-004） */
    var rec = detectRecord(), now = Date.now();
    if (rec.lastCheck && now - rec.lastCheck < 24 * 3600 * 1000) return;
    if (document.querySelector("[data-esc-modal]:not([hidden])")) return;
    var other = CURRENT_ENV === "test" ? "formal" : "test";
    try {
    var uid = state.user.uid, db = firebase.firestore();
    Promise.all([
      docRef(db, other, uid).get({ source: "server" }),
      docRef(db, CURRENT_ENV, uid).get({ source: "server" })
    ]).then(function (snaps) {
      if (!state.user || state.user.uid !== uid) return;
      var src = extract(snapData(snaps[0]), other);
      var dst = extract(snapData(snaps[1]), CURRENT_ENV);
      var fp = fingerprint(src);
      rec.lastCheck = now; saveDetect(rec);
      if (!shouldPrompt({ loggedIn: true, hasDiff: diffPreview(src, dst).hasDiff,
          srcFingerprint: fp, record: rec, now: now })) return;
      showBanner(other, fp);
    }).catch(function () {});
    } catch (e) {}
  }
  function showBanner(other, fp) {
    var main = document.querySelector("main") || document.body;
    if (!banner) {
      banner = el("div", "di-banner");
      main.insertBefore(banner, main.firstChild);
    }
    banner.innerHTML = "";
    banner.appendChild(el("span", null,
      "偵測到" + ENVS[other].label + "有可匯入資料，要匯入到" + ENVS[CURRENT_ENV].label + "嗎？"));
    var view = el("button", null, "查看並匯入"); view.type = "button";
    view.addEventListener("click", function () {
      state.srcEnv = other; state.dstEnv = CURRENT_ENV;
      banner.hidden = true; openPanel();
    });
    var later = el("button", null, "稍後提醒"); later.type = "button";
    later.addEventListener("click", function () {
      var rec = detectRecord();
      rec.snoozeUntil = Date.now() + 7 * 24 * 3600 * 1000;
      rec.snoozeFingerprint = fp; saveDetect(rec);
      banner.hidden = true;
    });
    var never = el("button", null, "不再提醒"); never.type = "button";
    never.addEventListener("click", function () {
      var rec = detectRecord();
      rec.neverFingerprint = fp; saveDetect(rec);
      banner.hidden = true;
    });
    banner.appendChild(view); banner.appendChild(later); banner.appendChild(never);
    banner.hidden = false;
  }
  /* 入口僅開放對象可見（P-BUG-004）：登入狀態每次輪詢同步，
     未開放對象（含未登入）移除既有入口，符合開放狀態才注入。 */
  function syncEntry() {
    var s = document.getElementById("sidebar");
    if (!s) return;
    var existing = s.querySelector(".di-entry");
    if (!canUse()) { if (existing) existing.remove(); return; }
    if (existing) return;
    var a = el("a", "sub di-entry", "資料匯入");
    a.href = "#data-import";
    a.addEventListener("click", function (e) { e.preventDefault(); openPanel(); });
    var email = document.getElementById("side-email");
    if (email) s.insertBefore(a, email); else s.appendChild(a);
  }
  function init() {
    syncEntry();
    if (!window.firebase || !firebase.apps.length) { setTimeout(init, 400); return; }
    /* 不註冊 onAuthStateChanged（避免干擾其他模組監聽順序）：本機輪詢
       currentUser 偵測登入/切換，帳號切換即作廢預覽。 */
    var lastUid = null;
    setInterval(function () {
      var user = null;
      try { user = firebase.auth().currentUser; } catch (e) {}
      var uid = user && user.uid;
      if (uid === lastUid) { state.user = user || null; syncEntry(); return; }
      var prevUid = lastUid;
      lastUid = uid; state.user = user || null;
      if (prevUid && uid !== prevUid) {
        state.src = state.dst = state.preview = null;
        if (panel) panel.hidden = true;
        if (banner) banner.hidden = true;
      }
      if (!canUseImport(user)) {
        if (panel) panel.hidden = true;
        if (banner) banner.hidden = true;
      }
      syncEntry();
      if (user) setTimeout(detect, 1500);
    }, 1000);
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();

/* 方案匯入（正式版 <-> 測試版，同一個 Google 信箱、玩家主動）。
   宇澤 2026-12-23 定案，取代 v39.1 B-036 舊版（設定／排序／主題匯入、偵測橫幅皆移除）：
   1. 方向固定「從目前所在的站，送到另一站」：測試版入口＝匯入正式版，正式版入口＝匯入測試版。
   2. 六個計算機的每個方案都列出並可單獨勾選；只帶「儲存的方案」，不動目的端目前填寫的數字。
   3. 目的端同名方案覆蓋，其餘方案保留；匯入前先列出會被覆蓋的方案警告，可取消。
   4. 須登入。空白方案照樣帶過去，但不覆蓋有內容的同名方案。
   資料規則（各計算機同步合併是「依 id 取 updated_at 較新者」，刪除靠刪除紀錄）：
   - 覆蓋沿用目的端的 id、換成較新的 updated_at，否則目的端裝置的舊方案會在同步時蓋回來。
   - 還原同理：覆蓋的方案以更新的時間寫回舊內容；新增的方案寫入刪除紀錄。
   - 刷怪計算機只在雲端 updatedAt 較新時才合併方案，因此只有它要更新 updatedAt；
     其他計算機更新 updatedAt 會連帶套用雲端設定，故不寫。
   - 只寫入方案欄位和匯入紀錄，設定、排序、已讀等其他欄位一律不碰。
   匯入紀錄（宇澤 2026-12-26）：同一次交易把「這次帶來哪些方案」記在目的端玩家自己的文件，最近 10 次；還原時一起拿掉。
   - 目的端打開並登入時跳一次提醒，看過就記時間（整個帳號只跳一次）；方案清單標「○○匯入」。
   - 標記不寫進方案：用方案 id＋更新時間對照，玩家重新儲存或改名後時間變了就自然不標，六台的同步合併不受影響。
   - 不多讀資料庫：changelog.js 每頁本來就會讀一次玩家文件，讀完用 player-doc 事件交過來；同一個瀏覽器匯入的另存本機，馬上看得到。
   備份：寫入雲端前先存在本機（只記被動到的方案），存不進去就不匯入；最近 10 筆。
   還原逐個方案比對 updated_at，匯入後又改過或刪掉的方案不動，因此結果未明的備份也能安全還原。
   兩個 Project（2026-12-24）：測試版與正式版各用自己的 Firebase Project，同一個人兩邊 uid 不同。
   - 來源用本頁的連線；目的端用看不見的小頁（formal-bridge.html／test-bridge.html）連線，沿用玩家在那一站的登入。
   - 兩邊信箱必須相同且都已驗證才放行；備份以「目的端 uid」記，拆開前的備份仍可還原。
   - 交易只能涵蓋一個 Project：來源在每次交易裡重新從伺服器讀一次，再用簽章確認和畫面相同。
   正式版的入口（宇澤 2026-12-26）：只有這台裝置用同一個信箱登入過測試版的人才看得到「匯入測試版」和「前往測試版」；
   管理員照樣看得到「前往測試版」。兩站的資料庫分開，別台裝置登入過查不到；要寫進測試版本來也得在這台登入過。
   開放狀態：ACCESS_MODE（目前 ALL_USERS＝所有已登入、信箱已驗證的玩家），身分以 Firebase Auth
   當下使用者為準，執行函式本身也會驗證，不是只隱藏入口。
   純邏輯與交易流程可由 Node require 離線測試（tests/data-import.test.js）。 */
(function () {
  "use strict";

  /* ===== 兩站唯一差異：目前所在的站 ===== */
  var CURRENT_ENV = "formal";

  /* 禮包計算機打開時本來就有預設值，要和預設完全一樣才算沒填；沒列到的欄位：設定、獸潮、自選是 0，其他是空白。
     預設改了這裡要一起改，data-import.spec.js 會拿頁面真正的預設來對。 */
  var LIBAO_START = { "td-xian": "1", "td-free": "7", "td-j300": "1", "st-zhu": "4", "st-chen": "4", "st-sheng": "4", "st-songhe": "3", "st-yuheng": "3",
    "st-gongfa": "1", "st-she": "1", "st-qidian": "1", "st-sui": "1", "st-xue": "1", "st-lilian": "1", "st-dan": "1", "st-yun": "1",
    "sp-AI2-0": "1", "sp-AI3-0": "1", "sp-AI4-0": "1", "sp-AI5-0": "1", "sp-AI9-0": "1", "sp-AI10-0": "1", "sp-R74-0": "",
    "ps-more": '[[{"i":"","q":""}],"","170","","",[]]' };
  /* neutral：該計算機「完全沒填」時欄位會有的值，全部都是這些值才算空白方案。start：改成逐欄和預設比。 */
  var CALCS = [
    { id: "shuaguai", label: "刷怪計算機", formal: "", test: "test", bumpUpdatedAt: true },
    { id: "wanyaoguo", label: "萬妖果計算機", formal: "wanyaoguo", test: "testWanyaoguo",
      neutral: ["化神", "前期", "是", "否", "0", "白"] },
    { id: "xinghen", label: "星痕計算機", formal: "xinghen", test: "testXinghen",
      neutral: ["零星", "0"] },
    { id: "chongwu", label: "寵物計算機", formal: "chongwu", test: "testChongwu",
      neutral: ["無寵物", "未啟動", "維持原狀", "0"] },
    { id: "zhuangbei", label: "裝備計算機", formal: "zhuangbei", test: "testZhuangbei",
      neutral: ["0"] },
    { id: "libao", label: "禮包計算機", formal: "libao", test: "testLibao", start: LIBAO_START }
  ];
  var SHUAGUAI_NUMBERS = ["wanjie", "crit", "critmult", "critadd", "monsterdmg",
    "zhongtian", "matk", "patk", "mbase", "pbase"];
  var ENVS = {
    formal: { id: "formal", label: "正式版", collection: "users" },
    test: { id: "test", label: "測試版", collection: "users-test" }
  };
  /* 另一站的連線小頁：data-import.js 旁邊的檔案 */
  var BRIDGES = { formal: "formal-bridge.html", test: "test-bridge.html" };
  var MAX_BACKUPS = 10;
  var ADMIN_EMAIL = "jerry10655156@gmail.com";
  var ACCESS_MODE = "ALL_USERS"; /* ADMIN_ONLY | TEST_USERS | ALL_USERS；宇澤 2026-12-23 16:17 決定全部開放 */
  var TEST_USER_EMAILS = [];

  function isAdminUser(user) {
    return !!user && user.email === ADMIN_EMAIL && user.emailVerified === true;
  }
  /* mode／allowlist 僅供離線測試注入，網站上一律用常數。 */
  function canUseImport(user, mode, allowlist) {
    if (!user || !user.uid) return false;
    if (isAdminUser(user)) return true;
    var m = mode || ACCESS_MODE;
    if (m === "ALL_USERS") return user.emailVerified === true;
    if (m === "TEST_USERS") {
      return user.emailVerified === true && !!user.email &&
        (allowlist || TEST_USER_EMAILS).indexOf(user.email) >= 0;
    }
    return false;
  }
  function samePerson(user, other, otherUid) {
    return !!user && !!other && other.uid === otherUid && user.emailVerified === true && other.emailVerified === true &&
      !!user.email && !!other.email && user.email.toLowerCase() === other.email.toLowerCase();
  }
  /* 這台裝置登入過測試版的信箱：測試版每次確認登入就記一筆（SEEN_KEY）；
     加上這項功能之前登入過的，從測試版各帳號原本就存在這台裝置的信箱紀錄認。 */
  var SEEN_KEY = "test:seenAccounts.v1", MAX_SEEN = 20;
  function mail(v) { return typeof v === "string" ? v.trim().toLowerCase() : ""; }
  function jsonList(storage, key) {
    try { var v = JSON.parse(storage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function seenOnTest(storage, email) {
    var want = mail(email);
    if (!want || !storage) return false;
    try {
      if (jsonList(storage, SEEN_KEY).some(function (v) { return mail(v) === want; })) return true;
      if (jsonList(storage, "test:carryAccounts.v1").some(function (a) { return isObj(a) && mail(a.email) === want; })) return true;
      for (var i = 0; i < storage.length; i++) {
        var k = storage.key(i);
        if (/^test:[^:]+:shuaguai\.authEmail\.v1$/.test(k) && mail(storage.getItem(k)) === want) return true;
      }
    } catch (e) { /* 不能用本機儲存：當作沒登入過 */ }
    return false;
  }
  function rememberSeen(storage, user) {
    var m = user && user.emailVerified === true ? mail(user.email) : "";
    if (!m || !storage) return;
    var list = jsonList(storage, SEEN_KEY).filter(function (v) { return typeof v === "string"; });
    if (list.indexOf(m) >= 0) return;
    try { storage.setItem(SEEN_KEY, JSON.stringify([m].concat(list).slice(0, MAX_SEEN))); } catch (e) { /* 空間不足：下次再記 */ }
  }
  function fail(code, message) { var e = new Error(message); e.code = code; return e; }
  /* 瀏覽器一律看 firebase.auth().currentUser，不信呼叫端傳入的 user。 */
  function accessGuardError(opts) {
    var user = opts && opts.user;
    try {
      if (typeof firebase !== "undefined" && firebase.auth) user = firebase.auth().currentUser || null;
    } catch (e) { user = null; }
    if (!canUseImport(user) || !opts || user.uid !== opts.uid) return fail("access-denied", "目前帳號不能使用匯入，請重新登入後再試。");
    /* 目的端在另一個 Project：兩邊必須是同一個已驗證的信箱 */
    if (opts.dstUser !== undefined && !samePerson(user, opts.dstUser, opts.dstUid))
      return fail("access-denied", "正式版和測試版登入的不是同一個帳號，請重新登入後再試。");
    return null;
  }

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function stable(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    return "{" + Object.keys(v).filter(function (k) { return v[k] !== undefined; }).sort().map(function (k) {
      return JSON.stringify(k) + ":" + stable(v[k]);
    }).join(",") + "}";
  }
  function num(v) { return typeof v === "number" && isFinite(v) ? v : 0; }
  function fields(env, calc) {
    var p = calc[env];
    return p
      ? { presets: p + "Presets", deleted: p + "DeletedPresets", updatedAt: p + "UpdatedAt" }
      : { presets: "presets", deleted: "deletedPresets", updatedAt: "updatedAt" };
  }
  /* ---------- 匯入紀錄 ---------- */
  var MAX_LOG = 10;
  function logFields(env) { return env === "formal" ? { log: "importLog", seen: "importSeenAt" } : { log: "testImportLog", seen: "testImportSeenAt" }; }
  function cleanLog(v) {
    return (Array.isArray(v) ? v : []).filter(function (b) {
      return isObj(b) && typeof b.id === "string" && num(b.at) > 0 && !!ENVS[b.from] && Array.isArray(b.calcs);
    }).map(function (b) {
      return { id: b.id, at: b.at, from: b.from, calcs: b.calcs.filter(function (c) { return isObj(c) && calcById(c.id) && Array.isArray(c.items); }).map(function (c) {
        return { id: c.id, items: c.items.filter(function (it) { return isObj(it) && it.id != null && typeof it.name === "string"; }).map(function (it) {
          return { id: it.id, name: it.name, stamp: num(it.stamp), over: it.over === true };
        }) };
      }) };
    }).sort(function (a, b) { return b.at - a.at; });
  }
  function addLog(list, entry) {
    return [entry].concat(cleanLog(list).filter(function (b) { return b.id !== entry.id; })).slice(0, MAX_LOG);
  }
  function dropLog(list, id) { return cleanLog(list).filter(function (b) { return b.id !== id; }); }
  /* 雲端為準；剛匯入、雲端那份還沒讀到的先留著（5 分鐘內） */
  var FRESH = 300000;
  function mergeLog(cloud, local, now) {
    cloud = cleanLog(cloud);
    return cleanLog(cloud.concat(cleanLog(local).filter(function (b) {
      return now - b.at < FRESH && !cloud.some(function (c) { return c.id === b.id; });
    }))).slice(0, MAX_LOG);
  }
  /* 還沒看過的匯入，依計算機整理；同一個方案被帶來兩次只列最新的 */
  function unseenImports(list, seen) {
    var fresh = cleanLog(list).filter(function (b) { return b.at > num(seen); }), out = { at: 0, times: fresh.length, from: fresh.length ? fresh[0].from : "", total: 0, calcs: [] }, had = {};
    CALCS.forEach(function (c) {
      var items = [];
      fresh.forEach(function (b) {
        out.at = Math.max(out.at, b.at);
        b.calcs.forEach(function (x) {
          if (x.id !== c.id) return;
          x.items.forEach(function (it) { var k = c.id + ":" + it.id; if (!had[k]) { had[k] = true; items.push(it); } });
        });
      });
      if (items.length) { out.calcs.push({ id: c.id, label: c.label, items: items }); out.total += items.length; }
    });
    return out;
  }
  /* 方案還是匯入時的樣子才標：id 和更新時間都要相同 */
  function importedFrom(list, p) {
    var from = "";
    if (p) (list || []).some(function (b) {
      return b.calcs.some(function (c) { return c.items.some(function (it) { if (it.id !== p.id || it.stamp !== p.updated_at) return false; from = b.from; return true; }); });
    });
    return from;
  }
  function calcById(id) { return CALCS.filter(function (c) { return c.id === id; })[0] || null; }
  function validPreset(p) {
    return isObj(p) && (typeof p.id === "number" || typeof p.id === "string") &&
      typeof p.name === "string" && !!p.name.trim() && isObj(p.state);
  }
  function isBlankPreset(calc, p) {
    if (calc.id === "shuaguai") return SHUAGUAI_NUMBERS.every(function (k) { return !p.state[k]; });
    if (calc.start) return Object.keys(p.state).every(function (k) {
      var v = p.state[k];
      return v === null || v === undefined || String(v) === (k in calc.start ? calc.start[k] : /^(td|st|sp)-/.test(k) ? "0" : "");
    });
    return (function blank(v) {
      if (v === null || v === undefined || v === "" || v === 0 || v === false) return true;
      if (typeof v === "string") return calc.neutral.indexOf(v) >= 0;
      if (typeof v === "object") return Object.keys(v).every(function (k) { return blank(v[k]); });
      return false;
    })(p.state);
  }
  function rawList(doc, field, label) {
    var v = doc ? doc[field] : undefined;
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) throw fail("bad-data", label + "的方案資料格式不對，為避免遺失已停止，沒有寫入任何資料。");
    return v;
  }
  function tombstones(list) {
    var map = {};
    list.forEach(function (t) { if (t && t.id != null) map[t.id] = Math.max(num(map[t.id]), num(t.at)); });
    return map;
  }
  /* 玩家看得到的方案：格式正確，且沒有被較新的刪除紀錄蓋掉。 */
  function visible(list, dead) {
    return list.filter(function (p) {
      return validPreset(p) && !(dead[p.id] !== undefined && dead[p.id] >= num(p.updated_at));
    });
  }
  function newestFirst(a, b) { return num(b.updated_at) - num(a.updated_at); }

  function presetKey(p) { return stable([p.id, p.name]); }
  /* 單一計算機的匯入計畫。keys 為勾選的方案（不給＝全部）。
     rows：每個來源方案一列 {key, name, blank, kind:'overwrite'|'add'|'same'|'keep'}，供畫面列出。
     items：這次真的要寫的 {type:'overwrite'|'add', name, blank, id, stamp, old}。
     先替所有來源方案配對同名、再略過沒勾的，勾選多寡不會改變各方案是覆蓋還是新增。
     目的端清單只替換或新增對應方案，其餘（含看不懂的項目）原樣保留。 */
  function planCalc(calc, srcDoc, dstDoc, srcEnv, dstEnv, now, makeId, keys) {
    var sf = fields(srcEnv, calc), df = fields(dstEnv, calc);
    var src = visible(rawList(srcDoc, sf.presets, ENVS[srcEnv].label + calc.label),
      tombstones(rawList(srcDoc, sf.deleted, ENVS[srcEnv].label + calc.label))).sort(newestFirst);
    var list = clone(rawList(dstDoc, df.presets, ENVS[dstEnv].label + calc.label));
    var dead = tombstones(rawList(dstDoc, df.deleted, ENVS[dstEnv].label + calc.label));
    var free = visible(list, dead).sort(newestFirst);
    var used = {};
    list.forEach(function (p) { if (p && p.id != null) used[p.id] = true; });
    var out = { id: calc.id, label: calc.label, rows: [], items: [], list: list };
    src.forEach(function (sp) {
      var at = -1;
      free.some(function (p, i) { if (p.name === sp.name) { at = i; return true; } return false; });
      /* 每個目的端方案只會被對到一次，來源有兩個同名方案時不會互相蓋掉 */
      var old = at >= 0 ? free.splice(at, 1)[0] : null;
      var key = presetKey(sp), blank = isBlankPreset(calc, sp);
      var kind = !old ? "add" : stable(old.state) === stable(sp.state) ? "same"
        : blank && !isBlankPreset(calc, old) ? "keep" : "overwrite";
      out.rows.push({ key: key, name: sp.name, blank: blank, kind: kind });
      if (kind === "same" || kind === "keep" || (keys && keys.indexOf(key) < 0)) return;
      var np = clone(sp), id = old ? old.id : sp.id;
      if (!old && (used[id] || typeof id !== "number")) {
        do { id = makeId(); } while (used[id]);
      }
      used[id] = true;
      np.id = id;
      np.updated_at = Math.max(now, old ? num(old.updated_at) + 1 : 0,
        dead[id] === undefined ? 0 : dead[id] + 1);
      if (old) list[list.indexOf(old)] = np; else list.push(np);
      out.items.push({ type: kind, name: sp.name, blank: blank, id: id,
        stamp: np.updated_at, old: old ? clone(old) : null, src: stable(sp.state) });
    });
    return out;
  }
  function defaultMakeId() { return Date.now() * 1000 + Math.floor(Math.random() * 1000); }
  /* picks：{計算機 id: [方案 key]}；不給＝所選計算機的全部方案。 */
  function buildPlan(srcDoc, dstDoc, srcEnv, dstEnv, calcIds, now, makeId, picks) {
    return CALCS.filter(function (c) { return calcIds.indexOf(c.id) >= 0; }).map(function (c) {
      return planCalc(c, srcDoc, dstDoc, srcEnv, dstEnv, now, makeId || defaultMakeId,
        picks ? picks[c.id] || [] : null);
    });
  }
  /* 警告畫面內容的簽章：寫入當下重算，不同就代表資料在確認期間變了，停止並請玩家重看。 */
  function signature(plan) {
    return stable(plan.map(function (p) {
      return [p.id, p.items.map(function (it) {
        return [it.type, it.name, it.src, it.old ? [it.old.id, num(it.old.updated_at), it.old.state] : null];
      })];
    }));
  }

  /* ---------- 本機備份 ---------- */
  function backupKey(uid) { return "presetImport.backups:" + uid; }
  function readBackups(storage, uid) {
    var raw = storage.getItem(backupKey(uid));
    if (!raw) return [];
    var v = null;
    try { v = JSON.parse(raw); } catch (e) { v = null; }
    if (!Array.isArray(v)) throw fail("backup-unreadable", "這台裝置上的備份紀錄讀不出來。");
    return v.filter(isObj);
  }
  function writeBackups(storage, uid, list) {
    var text = JSON.stringify(list.slice(0, MAX_BACKUPS));
    storage.setItem(backupKey(uid), text);
    if (storage.getItem(backupKey(uid)) !== text) throw new Error("寫入後讀回不一致");
  }
  function putBackup(storage, uid, backup) {
    try {
      var list;
      try { list = readBackups(storage, uid); } catch (e) {
        /* 損毀內容另外留存，不直接蓋掉，也不讓玩家永遠卡住 */
        storage.setItem(backupKey(uid) + ".broken", storage.getItem(backupKey(uid)));
        list = [];
      }
      writeBackups(storage, uid, [backup].concat(list.filter(function (b) { return b.id !== backup.id; })));
    } catch (e) {
      throw fail("backup-failed", "備份存不進這台裝置，已停止匯入，沒有寫入任何資料。請先清出瀏覽器空間再試。");
    }
  }
  /* 盡力而為：狀態標記失敗不影響資料，還原時仍會逐個方案比對。 */
  function updateBackup(storage, uid, id, fn) {
    try {
      writeBackups(storage, uid, readBackups(storage, uid).map(function (b) {
        return b.id === id ? fn(b) : b;
      }).filter(Boolean));
    } catch (e) { return false; }
    return true;
  }

  /* ---------- 雲端讀寫 ---------- */
  function docRef(db, env, uid) { return db.collection(ENVS[env].collection).doc(uid); }
  function snapData(snap) { return snap && snap.exists ? (snap.data() || {}) : {}; }
  function txWrite(tx, ref, snap, write, plain) {
    if (plain) write = plain(JSON.stringify(write)); /* 另一個頁面的 Firestore 只收在那個頁面建立的物件 */
    if (snap && snap.exists) tx.update(ref, write); else tx.set(ref, write, { merge: true });
  }
  function bump(calc, env, dstDoc, write, now) {
    if (!calc.bumpUpdatedAt) return;
    var f = fields(env, calc);
    write[f.updatedAt] = Math.max(now, num(dstDoc[f.updatedAt]) + 1);
  }
  /* 這些錯誤代表伺服器確定沒寫入；其他（斷線、逾時）結果未明，備份要留著。 */
  function definitelyNotWritten(e) {
    return /permission-denied|unauthenticated|invalid-argument|failed-precondition/
      .test(String(e && e.code || ""));
  }
  /* db 為目的端連線。opts：uid,user,srcEnv,dstEnv,calcs,picks?,signature,storage,now?,makeId?；
     兩個 Project 時另給 srcDb（來源連線）、dstUid、dstUser、plain。 */
  function executeImport(db, opts) {
    var denied = accessGuardError(opts);
    if (denied) return Promise.reject(denied);
    if (!opts.storage) return Promise.reject(fail("backup-failed", "這台裝置無法存備份，已停止匯入。"));
    var now = opts.now || Date.now(), backupId = "b" + now + "-" + Math.floor(Math.random() * 1e6);
    var srcRef = docRef(opts.srcDb || db, opts.srcEnv, opts.uid), dstUid = opts.dstUid || opts.uid, dstRef = docRef(db, opts.dstEnv, dstUid);
    /* Firestore 在斷線等情況會自動重跑交易；前一次可能其實已寫入、只是回應遺失。
       重跑時先看目的端是否已是我們寫的結果，是就算成功；跑過兩次以上就不刪備份。 */
    var last = null, attempts = 0;
    return db.runTransaction(function (tx) {
      return Promise.all([opts.srcDb ? srcRef.get({ source: "server" }) : tx.get(srcRef), tx.get(dstRef)]).then(function (snaps) {
        var dstDoc = snapData(snaps[1]);
        if (last && !planRestore(last.backup, dstDoc, now).skipped.length) return last.result;
        var plan = buildPlan(snapData(snaps[0]), dstDoc, opts.srcEnv, opts.dstEnv, opts.calcs, now, opts.makeId, opts.picks);
        if (signature(plan) !== opts.signature)
          throw fail("changed", "方案剛剛有變動，還沒匯入。請重新確認一次。");
        var write = {}, touched = plan.filter(function (p) { return p.items.length; });
        if (!touched.length) return { noop: true, plan: plan };
        touched.forEach(function (p) {
          var calc = calcById(p.id);
          write[fields(opts.dstEnv, calc).presets] = p.list;
          bump(calc, opts.dstEnv, dstDoc, write, now);
        });
        var backup = { v: 1, id: backupId, uid: dstUid, env: opts.dstEnv, at: now,
          status: "pending", calcs: touched.map(function (p) {
            return { id: p.id, items: p.items.map(function (it) {
              return { type: it.type, name: it.name, id: it.id, stamp: it.stamp, old: it.old };
            }) };
          }) };
        var entry = { id: backupId, at: now, from: opts.srcEnv, calcs: touched.map(function (p) {
          return { id: p.id, items: p.items.map(function (it) { return { id: it.id, name: it.name, stamp: it.stamp, over: it.type === "overwrite" }; }) };
        }) }, logField = logFields(opts.dstEnv).log;
        write[logField] = addLog(dstDoc[logField], entry);
        putBackup(opts.storage, dstUid, backup);
        attempts++;
        last = { backup: backup, result: { noop: false, plan: plan, backupId: backupId, entry: entry } };
        txWrite(tx, dstRef, snaps[1], write, opts.plain);
        return last.result;
      });
    }).then(function (r) {
      if (!r.noop) updateBackup(opts.storage, dstUid, backupId, function (b) { b.status = "done"; return b; });
      return r;
    }, function (e) {
      if (attempts === 1 && definitelyNotWritten(e)) updateBackup(opts.storage, dstUid, backupId, function () { return null; });
      throw e;
    });
  }

  /* 還原：只處理「仍是那次匯入結果」的方案，其他列在 skipped。 */
  function planRestore(backup, dstDoc, now) {
    var write = {}, restored = [], skipped = [];
    (Array.isArray(backup.calcs) ? backup.calcs : []).forEach(function (bc) {
      var calc = calcById(bc && bc.id);
      if (!calc || !Array.isArray(bc.items)) return;
      var f = fields(backup.env, calc), label = ENVS[backup.env].label + calc.label;
      var list = clone(rawList(dstDoc, f.presets, label));
      var deleted = clone(rawList(dstDoc, f.deleted, label)), dead = tombstones(deleted);
      var changed = false, buried = false;
      bc.items.forEach(function (it) {
        var i = -1;
        list.some(function (p, n) { if (p && p.id === it.id) { i = n; return true; } return false; });
        var gone = dead[it.id] !== undefined && dead[it.id] >= it.stamp;
        if (i < 0 || gone || num(list[i].updated_at) !== it.stamp ||
            (it.type === "overwrite" && !validPreset(it.old))) {
          skipped.push(calc.label + "「" + it.name + "」"); return;
        }
        var at = Math.max(now, it.stamp + 1);
        if (it.type === "overwrite") {
          list[i] = clone(it.old); list[i].updated_at = at;
        } else {
          list.splice(i, 1);
          deleted = deleted.filter(function (t) { return !(t && t.id === it.id); }).concat([{ id: it.id, at: at }]);
          buried = true;
        }
        changed = true; restored.push(calc.label + "「" + it.name + "」");
      });
      if (!changed) return;
      write[f.presets] = list;
      if (buried) write[f.deleted] = deleted;
      bump(calc, backup.env, dstDoc, write, now);
    });
    var logField = logFields(backup.env).log;
    if (restored.length && cleanLog(dstDoc[logField]).some(function (b) { return b.id === backup.id; })) write[logField] = dropLog(dstDoc[logField], backup.id);
    return { write: write, restored: restored, skipped: skipped };
  }
  function executeRestore(db, opts) {
    var denied = accessGuardError(opts);
    if (denied) return Promise.reject(denied);
    var backup = null, dstUid = opts.dstUid || opts.uid;
    try {
      backup = readBackups(opts.storage, dstUid).filter(function (b) { return b.id === opts.backupId; })[0];
    } catch (e) { return Promise.reject(e); }
    if (!backup || backup.uid !== dstUid || !ENVS[backup.env])
      return Promise.reject(fail("backup-missing", "找不到這份備份。"));
    var ref = docRef(db, backup.env, dstUid), now = opts.now || Date.now(), last = null;
    return db.runTransaction(function (tx) {
      return tx.get(ref).then(function (snap) {
        var plan = planRestore(backup, snapData(snap), now);
        if (!plan.restored.length) return last || plan; /* 重跑時已還原好：沿用前一次的結果 */
        txWrite(tx, ref, snap, plan.write, opts.plain);
        last = plan;
        return plan;
      });
    }).then(function (plan) {
      if (plan.restored.length)
        updateBackup(opts.storage, dstUid, backup.id, function (b) { b.status = "restored"; return b; });
      return { restored: plan.restored, skipped: plan.skipped, env: backup.env };
    });
  }

  var api = { CALCS: CALCS, ENVS: ENVS, CURRENT_ENV: CURRENT_ENV, MAX_BACKUPS: MAX_BACKUPS,
    ACCESS_MODE: ACCESS_MODE, ADMIN_EMAIL: ADMIN_EMAIL, isAdminUser: isAdminUser, canUseImport: canUseImport,
    logFields: logFields, cleanLog: cleanLog, addLog: addLog, dropLog: dropLog, mergeLog: mergeLog, unseenImports: unseenImports, importedFrom: importedFrom,
    seenOnTest: seenOnTest, rememberSeen: rememberSeen, SEEN_KEY: SEEN_KEY,
    fields: fields, presetKey: presetKey, isBlankPreset: isBlankPreset, buildPlan: buildPlan, signature: signature,
    backupKey: backupKey, readBackups: readBackups, planRestore: planRestore,
    executeImport: executeImport, executeRestore: executeRestore };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  if (typeof document === "undefined") return;
  window.__dataImport = api;

  /* ---------- 畫面 ---------- */
  var SRC = CURRENT_ENV, DST = CURRENT_ENV === "test" ? "formal" : "test";
  var ENTRY_TEXT = "匯入" + ENVS[DST].label;
  var overlay = null, opener = null, busy = false, generation = 0, picked = {}, onClose = null;

  function storage() { try { return window.localStorage; } catch (e) { return null; } }
  function currentUser() { try { return firebase.auth().currentUser || null; } catch (e) { return null; } }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(cls, text, onClick) {
    var b = el("button", cls, text); b.type = "button"; b.addEventListener("click", onClick); return b;
  }
  function addStyle() {
    if (document.getElementById("di-style")) return;
    var st = el("style"); st.id = "di-style";
    /* 外觀和「問題回報」視窗同一套：小圓角、細線、背景霧面（宇澤 2026-12-25 要求配色統一） */
    st.textContent =
      /* 視窗最高只到遮罩內側，上下固定留空；不用 vh，手機網址列在的時候 vh 比看得到的高（宇澤 2026-12-26） */
      ".di-overlay{position:fixed;inset:0;z-index:90;background:rgba(6,9,24,.28);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:calc(24px + env(safe-area-inset-top,0px)) 16px calc(24px + env(safe-area-inset-bottom,0px))}" +
      ".di-overlay[hidden]{display:none}html[data-theme=\"light\"] .di-overlay{background:rgba(40,52,90,.16)}" +
      ".di-box{background:linear-gradient(var(--surface,#fff),var(--surface,#fff)),var(--bg,#fff);color:var(--ink,#1c1f38);border:1px solid var(--hair-2,#aab0d4);border-radius:4px;box-shadow:0 18px 50px rgba(0,0,0,.35);max-width:520px;width:100%;max-height:min(85vh,100%);overflow-y:auto;overscroll-behavior:contain;padding:20px;box-sizing:border-box;line-height:1.6}" +
      ".di-box h2{margin:0;font-family:inherit;font-size:1.15rem;font-weight:800;outline:none}" +
      ".di-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px}" +
      ".di-box p{margin:8px 0}" +
      ".di-box button{border:1px solid var(--hair-2,#aab0d4);background:var(--surface-2,#f2f3fa);color:var(--accent,#3d4196);border-radius:4px;font:inherit;font-weight:700;cursor:pointer;padding:8px 16px;min-height:44px}" +
      ".di-box button:disabled{opacity:.5;cursor:not-allowed}" +
      ".di-box .di-primary{background:var(--accent,#3d4196);color:var(--accent-ink,#fff)}" +
      ".di-box .di-danger{background:#c62f35;border-color:#c62f35;color:#fff}" +
      ".di-pick{display:flex;align-items:center;gap:12px;min-height:48px;padding:6px 0;border-top:1px solid var(--hair-2,#aab0d4);cursor:pointer}" +
      ".di-pick input{width:22px;height:22px;flex:none;margin:0;accent-color:var(--accent,#3d4196)}" +
      ".di-pick b{flex:1}.di-pick span,.di-note{color:var(--muted,#3b4669);font-size:.88rem}" +
      ".di-pick.off,.di-preset.off{cursor:default}.di-pick.off b,.di-preset.off b{color:var(--muted,#3b4669)}" +
      ".di-preset{display:flex;align-items:center;gap:10px;min-height:44px;padding:2px 0 2px 34px;cursor:pointer}" +
      ".di-preset input{width:20px;height:20px;flex:none;margin:0;accent-color:var(--accent,#3d4196)}" +
      ".di-preset b{flex:1;min-width:0;font-weight:500;overflow-wrap:anywhere}" +
      ".di-preset span{font-size:.85rem;color:var(--muted,#3b4669);text-align:right;flex:none;max-width:60%}" +
      ".di-preset .di-over{color:var(--bad,#c62f35);font-weight:700}" +
      ".di-preset em{font-style:normal}.di-preset i{font-style:normal;border:1px solid var(--hair-2,#aab0d4);border-radius:3px;padding:0 6px;margin-right:5px;white-space:nowrap}" +
      ".di-warn{border:1px solid #c62f35;border-radius:4px;padding:10px 14px;margin:10px 0}" +
      ".di-warn ul,.di-list{margin:4px 0;padding-left:1.3em;list-style:disc;overflow-wrap:anywhere}" +
      ".di-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:16px}" +
      ".di-got{border-top:1px solid var(--hair-2,#aab0d4);padding:4px 0 6px}.di-got .di-link{min-height:44px}.di-got li small{color:var(--muted,#3b4669);font-size:.88rem}" +
      ".di-link{display:inline-flex;align-items:center;min-height:44px;color:var(--accent,#3d4196);font-weight:700}" +
      ".di-log{display:flex;align-items:center;gap:8px;border-top:1px solid var(--hair-2,#aab0d4);padding:8px 0}.di-log span{flex:1;font-size:.9rem}" +
      "@media(max-width:560px){.di-overlay{padding-left:8px;padding-right:8px}.di-box{padding:16px;max-height:100%}.di-actions button{flex:1}}" +
      "@media(max-height:480px){.di-overlay{padding-top:10px;padding-bottom:10px}.di-box{max-height:100%}}";
    document.head.appendChild(st);
  }
  function closePanel() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true; generation++; if (!busy) closeLink();
    if (onClose) { var done = onClose; onClose = null; done(); }
    if (opener && opener.isConnected) opener.focus();
  }
  function show(title, nodes, actions) {
    addStyle();
    if (!overlay) {
      overlay = el("div", "di-overlay");
      overlay.setAttribute("data-esc-modal", "");
      overlay.setAttribute("data-esc-close", ".di-close");
      document.body.appendChild(overlay);
    }
    overlay.textContent = "";
    var box = el("div", "di-box"), head = el("div", "di-head"), h = el("h2", null, title);
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    h.id = "di-title"; h.tabIndex = -1; box.setAttribute("aria-labelledby", "di-title");
    head.appendChild(h); head.appendChild(button("di-close", "關閉", closePanel));
    box.appendChild(head);
    nodes.forEach(function (n) { if (n) box.appendChild(n); });
    if (actions && actions.length) {
      var row = el("div", "di-actions");
      actions.forEach(function (a) { row.appendChild(a); });
      box.appendChild(row);
    }
    overlay.appendChild(box);
    overlay.hidden = false;
    h.focus({ preventScroll: true });
  }
  function message(title, text, back) {
    show(title, [el("p", "di-msg", text)], back ? [button("di-back", "返回", openPicker)] : []);
  }
  function errorText(e) {
    if (/unavailable|deadline-exceeded/.test(String(e && e.code || "")))
      return "連不上雲端，無法確認結果。請確認網路後重新打開這個視窗查看。";
    if (/permission-denied/.test(String(e && e.code || ""))) return "雲端拒絕存取，請重新登入後再試。";
    return String(e && e.message || e);
  }
  function names(items, type) {
    var ul = el("ul", "di-list");
    items.filter(function (it) { return it.type === type; }).forEach(function (it) {
      ul.appendChild(el("li", null, it.name + (it.blank ? "（空白）" : "")));
    });
    return ul;
  }
  function count(plan, type) {
    return plan.reduce(function (n, p) { return n + p.items.filter(function (it) { return it.type === type; }).length; }, 0);
  }

  /* ---------- 目的端連線（另一個 Project） ---------- */
  var BRIDGE_URL = (function () {
    var me = document.currentScript || document.querySelector('script[src*="data-import.js"]');
    return me && me.src ? me.src.replace(/data-import\.js/, BRIDGES[DST]) : "shared/" + BRIDGES[DST];
  })();
  var BRIDGE_WAIT = 20000, link = null; /* {frame, db, user, plain} */
  function closeLink() { if (link && link.frame.parentNode) link.frame.parentNode.removeChild(link.frame); link = null; }
  /* 每次打開匯入視窗都重新連：玩家可能剛在另一個分頁登入或換帳號 */
  function openLink() {
    closeLink();
    return new Promise(function (resolve, reject) {
      var frame = document.createElement("iframe"), start = Date.now();
      frame.src = BRIDGE_URL; frame.hidden = true; frame.tabIndex = -1; frame.title = ENVS[DST].label + "連線"; frame.setAttribute("aria-hidden", "true");
      document.body.appendChild(frame);
      link = { frame: frame };
      var mineLink = link;
      (function wait() {
        if (link !== mineLink) { reject(fail("closed", "已取消。")); return; }
        var w = null, b = null;
        try { w = frame.contentWindow; b = w.__bridge; } catch (e) { b = { failed: true }; }
        if (b && b.ready) {
          mineLink.win = w; mineLink.user = b.user; mineLink.db = w.firebase.firestore(); mineLink.plain = function (t) { return w.__plain(t); };
          resolve(mineLink); return;
        }
        if ((b && b.failed) || Date.now() - start > BRIDGE_WAIT) { closeLink(); reject(fail("unavailable", "連不上" + ENVS[DST].label + "。")); return; }
        setTimeout(wait, 60);
      })();
    });
  }
  function dstUser() { try { return link.win.__bridge.user; } catch (e) { return null; } } /* 執行當下再讀，不用打開視窗時的舊值 */
  function linkOpts(extra) {
    return Object.assign({ user: currentUser(), dstUid: link.user.uid, dstUser: dstUser(), plain: link.plain, storage: storage() }, extra);
  }
  function askLogin(user, other) {
    var a = el("a", "di-link", "打開" + ENVS[DST].label + "登入 ↗");
    a.href = DST === "test" ? BRIDGE_URL.replace(/shared\/[^/]*$/, "") + encodeURIComponent("測試版") + "/"
      : BRIDGE_URL.replace(/測試版\/shared\/.*$|%E6%B8%AC%E8%A9%A6%E7%89%88\/shared\/.*$/, ""); a.target = "_blank"; a.rel = "noopener";
    show(ENTRY_TEXT, [el("p", "di-msg", other
      ? ENVS[DST].label + "目前登入的是另一個帳號（" + other.email + "）。請在" + ENVS[DST].label + "改用 " + user.email + " 登入。"
      : "這台裝置還沒登入" + ENVS[DST].label + "。請先用同一個帳號（" + user.email + "）登入一次，再回來這裡。"), a],
      [button("di-retry di-primary", "登入好了，再讀一次", openPicker)]);
  }

  function openPicker() {
    var user = currentUser();
    if (!user && SRC === "formal" && !resolved) { /* 選單先照上次結果顯示，登入狀態還在確認 */
      var turn = ++generation;
      message(ENTRY_TEXT, "確認登入狀態中…");
      setTimeout(function () { if (turn === generation) openPicker(); }, 300);
      return;
    }
    if (!user) { message(ENTRY_TEXT, "請先登入 Google 帳號，才能匯入方案。"); return; }
    if (!canUseImport(user)) { message(ENTRY_TEXT, "目前帳號不能使用匯入，請重新登入後再試。"); return; }
    var mine = ++generation, uid = user.uid;
    message(ENTRY_TEXT, "讀取方案中…");
    openLink().then(function (dst) {
      if (mine !== generation) return null;
      if (!samePerson(user, dst.user, dst.user && dst.user.uid)) { askLogin(user, dst.user); return null; }
      return Promise.all([docRef(firebase.firestore(), SRC, uid).get({ source: "server" }), docRef(dst.db, DST, dst.user.uid).get({ source: "server" })]);
    }).then(function (snaps) {
        if (!snaps || mine !== generation) return;
        renderPicker(uid, snapData(snaps[0]), snapData(snaps[1]));
      }).catch(function (e) {
        if (mine === generation) message(ENTRY_TEXT, "讀取失敗：" + errorText(e));
      });
  }
  var KIND_TEXT = { overwrite: "會覆蓋", add: "新增", same: "內容相同", keep: "不會覆蓋" };
  function canPick(row) { return row.kind === "overwrite" || row.kind === "add"; }
  /* 每個計算機一列（勾選＝全選該計算機），底下列出每個方案，可單獨勾選。 */
  function renderPicker(uid, srcDoc, dstDoc) {
    var plan = buildPlan(srcDoc, dstDoc, SRC, DST, CALCS.map(function (c) { return c.id; }), Date.now());
    var nodes = [], syncs = [];
    var next = button("di-next di-primary", "下一步", function () {
      var picks = {}, ids = [];
      plan.forEach(function (p) {
        picks[p.id] = p.rows.filter(function (r) { return canPick(r) && picked[p.id + r.key]; }).map(function (r) { return r.key; });
        if (picks[p.id].length) ids.push(p.id);
      });
      renderWarning(uid, buildPlan(srcDoc, dstDoc, SRC, DST, ids, Date.now(), null, picks), picks);
    });
    function sync() {
      var total = syncs.reduce(function (n, fn) { return n + fn(); }, 0);
      next.disabled = !total;
      next.textContent = total ? "下一步（已選 " + total + " 個）" : "下一步";
    }
    plan.forEach(function (p) {
      var usable = p.rows.filter(canPick), boxes = [];
      var row = el("label", "di-pick" + (usable.length ? "" : " off")), all = el("input"), info = el("span");
      all.type = "checkbox"; all.value = p.id; all.disabled = !usable.length;
      all.addEventListener("change", function () {
        usable.forEach(function (r) { picked[p.id + r.key] = all.checked; });
        sync();
      });
      row.appendChild(all); row.appendChild(el("b", null, p.label)); row.appendChild(info);
      nodes.push(row);
      p.rows.forEach(function (r) {
        var line = el("label", "di-preset" + (canPick(r) ? "" : " off")), box = el("input"), tag = el("span");
        box.type = "checkbox"; box.disabled = !canPick(r);
        box.addEventListener("change", function () { picked[p.id + r.key] = box.checked; sync(); });
        if (canPick(r)) boxes.push([box, r]);
        if (r.blank) tag.appendChild(el("i", null, "空白"));
        if (r.kind !== "add") tag.appendChild(el("i", null, "同名"));
        tag.appendChild(el("em", r.kind === "overwrite" ? "di-over" : null, KIND_TEXT[r.kind]));
        line.appendChild(box); line.appendChild(el("b", null, r.name)); line.appendChild(tag);
        nodes.push(line);
      });
      syncs.push(function () {
        var n = 0;
        boxes.forEach(function (x) { x[0].checked = !!picked[p.id + x[1].key]; if (x[0].checked) n++; });
        all.checked = n > 0 && n === usable.length;
        all.indeterminate = n > 0 && n < usable.length;
        info.textContent = !p.rows.length ? "沒有方案" : !usable.length ? "沒有需要匯入的" : "已選 " + n + "／" + usable.length;
        return n;
      });
    });
    sync();
    show(ENTRY_TEXT, [el("p", null, "把" + ENVS[SRC].label + "儲存的方案帶到" + ENVS[DST].label +
      "，請勾選要匯入的方案。勾計算機可以一次全選。")].concat(nodes, [historyNode(uid)]), [next]);
  }
  function renderWarning(uid, plan, picks) {
    var over = count(plan, "overwrite"), nodes = [];
    if (over) {
      var warn = el("div", "di-warn");
      warn.appendChild(el("b", null, "⚠️ " + ENVS[DST].label + "有 " + over + " 個同名方案會被覆蓋"));
      plan.forEach(function (p) {
        if (!count([p], "overwrite")) return;
        warn.appendChild(el("div", null, p.label)); warn.appendChild(names(p.items, "overwrite"));
      });
      nodes.push(warn);
    }
    if (count(plan, "add")) {
      nodes.push(el("b", null, "會新增 " + count(plan, "add") + " 個方案"));
      plan.forEach(function (p) {
        if (!count([p], "add")) return;
        nodes.push(el("div", null, p.label)); nodes.push(names(p.items, "add"));
      });
    }
    nodes.push(el("p", null, "按確認後會直接改到" + ENVS[DST].label + "的方案。"));
    nodes.push(el("p", "di-note", ENVS[DST].label + "的其他方案和正在填的數字不會動，" + ENVS[SRC].label + "的方案也不會少。匯入前會自動備份在這台裝置，可以還原。"));
    var cancel = button("di-cancel", "取消", openPicker);
    var go = button("di-go " + (over ? "di-danger" : "di-primary"), over ? "確認覆蓋並匯入" : "確認匯入", function () {
      if (busy) return;
      busy = true; go.disabled = cancel.disabled = true; go.textContent = "匯入中…";
      var mine = generation, dstId = link.user.uid;
      executeImport(link.db, linkOpts({ uid: uid, srcDb: firebase.firestore(), srcEnv: SRC, dstEnv: DST,
        calcs: plan.map(function (p) { return p.id; }), picks: picks, signature: signature(plan) })).then(function (r) {
        picked = {};
        if (!r.noop) cacheLog(dstId, function (v) { v.list = addLog(v.list, r.entry); });
        if (mine !== generation) return;
        message("匯入完成", r.noop ? "兩邊方案已相同，沒有變更。"
          : "已覆蓋 " + count(r.plan, "overwrite") + " 個、新增 " + count(r.plan, "add") + " 個方案。打開" +
            ENVS[DST].label + "的計算機就看得到。", true);
      }).catch(function (e) {
        if (mine === generation) message("沒有完成匯入", errorText(e), true);
      }).then(function () { busy = false; if (overlay.hidden) closeLink(); });
    });
    show("確認匯入到" + ENVS[DST].label + "？", nodes, [cancel, go]);
  }
  function historyNode(uid) {
    var wrap = el("div", "di-history"), list;
    try { list = readBackups(storage(), link.user.uid); } catch (e) {
      wrap.appendChild(el("p", "di-note", errorText(e))); return wrap;
    }
    list = list.filter(function (b) { return b.status !== "restored" && ENVS[b.env] && Array.isArray(b.calcs); });
    if (!list.length) return null;
    wrap.appendChild(el("p", null, "最近的匯入"));
    list.forEach(function (b) {
      var row = el("div", "di-log");
      row.appendChild(el("span", null, new Date(b.at).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) +
        " 匯入" + ENVS[b.env].label + "：" + b.calcs.map(function (c) {
          return (calcById(c.id) || { label: "" }).label.replace("計算機", "") + " " + c.items.length + " 個";
        }).join("、") + (b.status === "pending" ? "（結果未確認）" : "")));
      row.appendChild(button("di-restore", "還原", function () { confirmRestore(uid, b); }));
      wrap.appendChild(row);
    });
    return wrap;
  }
  function confirmRestore(uid, b) {
    var cancel = button("di-cancel", "取消", openPicker);
    var go = button("di-go di-danger", "確認還原", function () {
      if (busy) return;
      busy = true; go.disabled = cancel.disabled = true; go.textContent = "還原中…";
      var mine = generation, dstId = link.user.uid;
      executeRestore(link.db, linkOpts({ uid: uid, backupId: b.id }))
        .then(function (r) {
          if (r.restored.length) cacheLog(dstId, function (v) { v.list = dropLog(v.list, b.id); });
          if (mine !== generation) return;
          message(r.restored.length ? "還原完成" : "沒有需要還原的方案",
            (r.restored.length ? "已還原 " + r.restored.length + " 個方案。" : "") +
            (r.skipped.length ? "這些方案在匯入後又改過、已刪除，或當時沒有寫入，所以沒有動：" + r.skipped.join("、") + "。" : ""), true);
        }).catch(function (e) {
          if (mine === generation) message("沒有完成還原", errorText(e), true);
        }).then(function () { busy = false; if (overlay.hidden) closeLink(); });
    });
    show("還原" + ENVS[b.env].label + "的方案？", [
      el("p", null, "那次匯入覆蓋掉的方案會換回原本內容，新增的方案會移除。"),
      el("p", "di-note", "匯入後你又改過的方案不會動。")], [cancel, go]);
  }

  /* ---------- 被匯入的那一站：提醒與標記 ---------- */
  function cacheKey(uid) { return "presetImport.log:" + uid; }
  function readCache(uid) {
    var v = null;
    try { v = JSON.parse(localStorage.getItem(cacheKey(uid)) || "null"); } catch (e) { v = null; }
    return { list: cleanLog(isObj(v) ? v.list : []), seen: isObj(v) ? num(v.seen) : 0 };
  }
  function cacheLog(uid, change) {
    var v = readCache(uid), before = JSON.stringify(v);
    change(v);
    if (JSON.stringify(v) === before) return;
    try { localStorage.setItem(cacheKey(uid), JSON.stringify(v)); } catch (e) { /* 空間不足：雲端還有一份 */ }
  }
  var marks = [], marksUid = null, docUid = null, docAt = 0, noticed = 0;
  function refreshMarks() {
    var user = currentUser(), uid = user ? user.uid : null, list = uid ? readCache(uid).list : [];
    if (uid !== marksUid) { marksUid = uid; docAt = Date.now(); noticed = 0; }
    if (JSON.stringify(list) === JSON.stringify(marks)) return;
    marks = list;
    window.dispatchEvent(new Event("import-marks")); /* calc-ui.js 重畫方案清單 */
  }
  /* calc-ui.js 畫方案清單時問：這個方案是從哪一站匯入的，不是就回空字串 */
  window.__importMark = function (p) { var from = importedFrom(marks, p); return from ? ENVS[from].label + "匯入" : ""; };
  function takeDoc() {
    var d = window.__playerDoc, user = currentUser(), f = logFields(SRC);
    if (!d || !user || d.uid !== user.uid) return;
    docUid = d.uid;
    cacheLog(d.uid, function (v) { v.list = mergeLog(d.data[f.log], v.list, Date.now()); v.seen = Math.max(v.seen, num(d.data[f.seen])); });
    refreshMarks(); notifyImports();
  }
  function markSeen(uid, at) {
    cacheLog(uid, function (v) { v.seen = Math.max(v.seen, at); });
    var user = currentUser(), write = {};
    if (!user || user.uid !== uid) return;
    write[logFields(SRC).seen] = at;
    try { docRef(firebase.firestore(), SRC, uid).set(write, { merge: true }).catch(function () { /* 沒網路：這台已記住，別台可能再跳一次 */ }); } catch (e) { /* 同上 */ }
  }
  function blocked() {
    return busy || (overlay && !overlay.hidden) || document.body.classList.contains("pr-open") || document.body.classList.contains("share-view") || !!document.querySelector(".changelog-overlay");
  }
  /* 雲端紀錄讀到了才跳，免得別台看過的又跳一次；一直讀不到（沒網路）就 8 秒後照本機的跳 */
  function notifyImports() {
    var uid = marksUid;
    if (!uid || (docUid !== uid && Date.now() - docAt < 8000)) return;
    var v = readCache(uid), got = unseenImports(v.list, v.seen);
    if (!got.total || got.at <= noticed || blocked()) return;
    noticed = got.at;
    var from = ENVS[got.from].label, here = ENVS[SRC].label, base = BRIDGE_URL.replace(/shared\/[^/]*$/, "");
    var when = new Date(got.at).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    var nodes = [el("p", null, "從" + from + "帶來了 " + got.total + " 個方案" + (got.times > 1 ? "，最近一次是 " + when : "（" + when + "）") + "。")];
    got.calcs.forEach(function (c) {
      var part = el("div", "di-got"), a = el("a", "di-link", c.label), ul = el("ul", "di-list");
      a.href = base + encodeURIComponent(c.label) + "/";
      c.items.forEach(function (it) { var li = el("li", null, it.name); if (it.over) li.appendChild(el("small", null, "（取代原本同名的）")); ul.appendChild(li); });
      part.appendChild(a); part.appendChild(ul); nodes.push(part);
    });
    nodes.push(el("p", "di-note", "在方案清單裡會標「" + from + "匯入」，重新儲存或改名後就不標了。想復原，請在匯入的那台裝置打開" + from + "的「匯入" + here + "」，按「還原」。"));
    opener = document.activeElement;
    onClose = function () { markSeen(uid, got.at); };
    show("有方案匯入進來了", nodes, [button("di-ok di-primary", "知道了", closePanel)]);
  }
  window.addEventListener("player-doc", takeDoc);
  /* 另一個分頁剛匯入或還原 */
  window.addEventListener("storage", function (e) { if (marksUid && e.key === cacheKey(marksUid)) { refreshMarks(); notifyImports(); } });

  /* 正式版：登入過測試版的人才看得到。登入狀態確認前先照上次的結果顯示，換頁時選單才不會晚一步才冒出來；
     確認後不符合就立刻收起。真正能不能匯入，執行時仍會重新確認兩邊是同一個人。 */
  var HINT_KEY = "shuaguai.testerMenu.v1", resolved = false;
  function hint() { try { return localStorage.getItem(HINT_KEY) === "1"; } catch (e) { return false; } }
  function setHint(on) { try { if (on) localStorage.setItem(HINT_KEY, "1"); else localStorage.removeItem(HINT_KEY); } catch (e) { /* 只是記住顯示 */ } }
  function isTester() {
    if (window.__sideAuthReady) resolved = true; /* 側欄比這支程式更早確認好的情況 */
    if (!resolved) return hint();
    var user = currentUser(), on = canUseImport(user) && seenOnTest(storage(), user.email);
    if (on !== hint()) setHint(on);
    return on;
  }
  /* 排法和測試版一樣（宇澤 2026-12-26）：計算機、分隔線、前往測試版、匯入測試版、管理員區。
     管理員不管有沒有登入過測試版，「前往測試版」都在同一個位置；其他沒登入過的人兩樣都沒有，也沒有分隔線。 */
  function syncTestLink(side, tester) {
    var a = side.querySelector('a.admin-only[href$="測試版/"]'), sep = side.querySelector(".side-sep");
    if (!a) return;
    /* 登入狀態確認前，管理員照 theme-init.js 記住的結果先排好，才不會確認後跳位置 */
    var user = currentUser(), admin = !!user && user.email === ADMIN_EMAIL; /* 只管連結顯示，和 sidebar.js 其他管理員選項同一個條件 */
    var on = tester || (resolved ? admin : document.documentElement.classList.contains("admin-hint"));
    if (on && !sep) {
      sep = el("div", "side-sep"); sep.setAttribute("role", "separator");
      side.insertBefore(sep, side.querySelector(".changelog-entry, a.admin-only"));
      side.insertBefore(a, sep.nextSibling);
    } else if (!on && sep) {
      sep.remove(); side.insertBefore(a, document.getElementById("side-email"));
    }
    if (on || resolved) a.hidden = !on;
  }
  /* 入口：測試版全面開放，未登入也看得到（點開提示登入）；未開放時只有可用的人看得到。 */
  function syncEntry() {
    var side = document.getElementById("sidebar");
    if (!side) return;
    var existing = side.querySelector(".di-entry"), allowed = ACCESS_MODE === "ALL_USERS" || canUseImport(currentUser());
    if (SRC === "formal") { allowed = isTester(); syncTestLink(side, allowed); }
    if (!allowed) { if (existing) existing.remove(); return; }
    if (existing) return;
    var a = el("a", "sub di-entry", ENTRY_TEXT);
    a.href = "#data-import";
    a.addEventListener("click", function (e) {
      e.preventDefault();
      if (busy) return;
      opener = a; picked = {}; openPicker();
    });
    /* 放在更新日誌、管理員區之前，玩家與管理員看到的位置一致 */
    var before = side.querySelector(".changelog-entry") || side.querySelector('a.admin-only:not([href$="測試版/"])') || document.getElementById("side-email");
    if (before && before.parentNode === side) side.insertBefore(a, before); else side.appendChild(a);
  }
  function init() {
    syncEntry();
    if (!window.firebase || !firebase.apps || !firebase.apps.length) { setTimeout(init, 400); return; }
    /* 輪詢而不註冊 onAuthStateChanged，避免影響其他模組的監聽順序；換帳號就關閉視窗。 */
    var lastUid = null;
    setInterval(function () {
      var user = currentUser(), uid = user ? user.uid : null;
      if (uid !== lastUid) { if (lastUid) closePanel(); lastUid = uid; if (SRC === "test") rememberSeen(storage(), user); }
      syncEntry(); refreshMarks(); if (uid && docUid !== uid) takeDoc(); notifyImports();
    }, 1000);
  }
  /* 正式版 sidebar.js 確認登入狀態後呼叫，不用等下一次輪詢 */
  api.authReady = function () { resolved = true; syncEntry(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

/* 更新日誌（玩家面）：側欄入口、未讀紅點、進站通知、獨立頻道頁。
   條目一律寫在 shared/changelog-history-data.js，隨網站發布；沒有管理員後台，
   也不讀寫任何日誌集合。正式版與測試版此檔除 CONFIG 外逐字相同（測試鎖定）。
   發新日誌：資料檔加一筆，seq 為同環境最大值加一；popup:true 才會進站通知。
   已讀：登入者存 users 文件的 changelogReadSeq（只增不減、merge 單欄位），
         訪客存本機。進版本詳細且成功渲染才算已讀，看列表與關閉通知都不算。
   通知：同一版在同一台裝置只跳一次；紅點保留到真正讀過。
   無 Firebase／離線：頻道頁照常可看，不顯示紅點與通知，不阻斷頁面。
   純邏輯可由 Node require 直接測試（見 tests/changelog.test.js）。 */
(function () {
  "use strict";

  var CONFIG = {
    env: "test",
    channels: ["test", "formal"],
    usersCollection: "users-test",
    readKey: "changelogRead:test",
    seenKey: "changelogPopupSeen:test",
    focusThrottleMs: 60000
  };
  /* v39.1 分類分組：標題順序固定 新增/調整/優化/修正/其他，空分類隱藏，
     同類保留原順序；歷史未知分類歸入其他（相容舊資料）。 */
  /* 資料存短分類，顯示用標籤：🟢新增/🔵調整/🟣優化/🟠修正/⚪其他；長名稱為相容別名。 */
  var CATEGORIES = ["新增", "調整", "優化", "修正", "其他"];
  var CATEGORY_LABELS = { "新增": "🟢 新增", "調整": "🔵 調整", "優化": "🟣 優化",
    "修正": "🟠 修正", "其他": "⚪ 其他" };
  var CATEGORY_ALIASES = { "新增功能": "新增", "功能調整": "調整", "體驗優化": "優化",
    "問題修正": "修正", "注意事項": "其他" };
  var CATEGORY_COLORS = { "新增": "#1a9e54", "調整": "#2563eb", "優化": "#9333ea",
    "修正": "#d97706", "其他": "#6b7280" };
  function normalizeCategory(c) {
    var v = String(c == null ? "" : c).trim()
      .replace(/^[✨🔧⚡🐛⚠️️🟢🔵🟣🟠⚪\s]+/, "").trim();
    if (CATEGORIES.indexOf(v) >= 0) return v;
    return CATEGORY_ALIASES[v] || null;
  }
  function groupItems(items) {
    var groups = {};
    CATEGORIES.forEach(function (c) { groups[c] = []; });
    (items || []).forEach(function (it) {
      var c = (it && normalizeCategory(it.category)) || "其他";
      groups[c].push(it);
    });
    return CATEGORIES.filter(function (c) { return groups[c].length > 0; })
      .map(function (c) { return { category: c, items: groups[c] }; });
  }
  /* ---------- 純邏輯 ---------- */
  function isInt(n) { return typeof n === "number" && isFinite(n) && Math.floor(n) === n; }
  function validSeq(n) { return isInt(n) && n >= 0; }

  /* ---------- 歷史版本 ---------- */
  function parseVersion(v) {
    var m = String(v || "").trim().toLowerCase().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
    return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null;
  }
  function compareVersion(a, b) { /* 新到舊：回傳負值表示 a 較新排前 */
    var x = parseVersion(a), y = parseVersion(b);
    if (x && y) { for (var i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; }
    if (x) return -1; if (y) return 1;
    return String(a).localeCompare(String(b));
  }
  /* 定案新編號映射（46 筆，內部追溯）：正式 v3.0.0、測試 v5.1.0；
     工程建設不升 minor、修正只升 patch；正式/測試獨立編號與隔離。
     公開只顯示新版號，已讀仍只看 seq。 */
  var VERSION_MAP = {
  "test": {
    "v1": "v1.0.0",
    "v2": "v1.0.1",
    "v3": "v1.0.2",
    "v4": "v1.1.0",
    "v5": "v1.1.1",
    "v6": "v1.1.2",
    "v7": "v1.1.3",
    "v8": "v2.0.0",
    "v9": "v2.1.0",
    "v10": "v2.2.0",
    "v11": "v2.2.1",
    "v12": "v2.3.0",
    "v13": "v2.4.0",
    "v14": "v2.4.1",
    "v15": "v2.5.0",
    "v16": "v2.5.1",
    "v17": "v2.6.0",
    "v18": "v2.6.1",
    "v19": "v2.6.2",
    "v20": "v2.7.0",
    "v21": "v2.7.1",
    "v22": "v2.7.2",
    "v23": "v3.0.0",
    "v24": "v3.1.0",
    "v25": "v3.2.0",
    "v26": "v3.3.0",
    "v27": "v3.3.1",
    "v28": "v3.4.0",
    "v29": "v3.4.1",
    "v30": "v3.5.0",
    "v31": "v3.6.0",
    "v32": "v3.6.1",
    "v33": "v3.6.2",
    "v34": "v4.0.0",
    "v35": "v4.0.1",
    "v36": "v4.0.2",
    "v37": "v4.0.3",
    "v39": "v5.0.0",
    "v39.1": "v5.1.0"
  },
  "formal": {
    "初版": "v1.0.0",
    "v4": "v1.1.0",
    "v7": "v1.1.1",
    "v14": "v2.0.0",
    "v16": "v2.1.0",
    "v19": "v2.1.1",
    "v38": "v3.0.0"
  }
};
  function normalizeVersionKey(v) {
    var p = parseVersion(v);
    if (!p) return String(v || "").trim().toLowerCase();
    while (p.length > 1 && p[p.length - 1] === 0) p.pop();
    return "v" + p.join(".");
  }
  function mappedVersion(env, version) {
    var table = VERSION_MAP[env === "formal" ? "formal" : "test"] || {};
    var raw = String(version || "").trim();
    if (table[raw]) return table[raw];
    var key = normalizeVersionKey(raw);
    for (var old in table) if (normalizeVersionKey(old) === key) return table[old];
    return raw; /* 未來新版號（如 v5.2.0）原樣顯示 */
  }
  function legacyVersionOf(entry) {
    if (!entry) return "";
    if (entry.legacyVersion) return entry.legacyVersion;
    var env = entry.env === "formal" ? "formal" : "test";
    var table = VERSION_MAP[env];
    var raw = String(entry.version || "").trim();
    if (table[raw] || Object.keys(table).some(function (o) { return normalizeVersionKey(o) === normalizeVersionKey(raw); })) return raw;
    var disp = entry.newVersion || raw;
    for (var old in table) if (normalizeVersionKey(table[old]) === normalizeVersionKey(disp)) return old;
    return "";
  }
  function displayVersion(entry) {
    if (!entry) return "";
    return entry.newVersion || mappedVersion(entry.env, entry.version);
  }
  function annotateVersion(entry) {
    var e = Object.assign({}, entry);
    e.env = e.env === "formal" ? "formal" : "test";
    e.legacyVersion = legacyVersionOf(e);
    e.newVersion = e.newVersion || mappedVersion(e.env, e.version);
    return e;
  }
  function historyKey(e) { /* 同環境新舊/別名合併：v39.1=v39.1.0=v5.1.0；不同 env 不合併；供重複檢查 */
    var a = annotateVersion(e || {});
    return a.env + ":" + normalizeVersionKey(a.newVersion || a.version);
  }
  /* 補上新版號並排序（測試版在前、版本新到舊）；不改動原始資料。 */
  function prepareHistory(list) {
    return (list || []).filter(function (e) { return e && e.version; }).map(annotateVersion)
      .sort(function (a, b) {
        if (a.env !== b.env) return a.env === "test" ? -1 : 1;
        return compareVersion(displayVersion(a), displayVersion(b));
      });
  }
  /* 本環境最新一筆可公開條目（seq 最大），供紅點與通知判定；沒有則為 null。 */
  function latestMeta(list, env) {
    var top = null;
    (list || []).forEach(function (e) {
      if (!e || e.env !== env || e.publicHidden || !isInt(e.seq) || e.seq < 1) return;
      if (!top || e.seq > top.seq) top = e;
    });
    return top ? { latestSeq: top.seq, latestVersion: displayVersion(top),
      latestPopup: top.popup === true, entry: top } : null;
  }
  /* 公開搜尋（玩家視角）：隱藏筆完全不顯示，只認新版號與公開內容，
     原版號僅內部映射追溯，不進公開搜尋。 */
  function searchHistory(list, query, env) {
    var q = String(query || "").trim().toLowerCase();
    return (list || []).filter(function (e) {
      if (e.publicHidden) return false;
      if (env && e.env !== env) return false;
      if (!q) return true;
      var hay = [displayVersion(e), e.env === "formal" ? "正式版" : "測試版", e.title, e.date].concat((e.items || []).map(function (i) { return i.category + " " + (CATEGORY_LABELS[normalizeCategory(i.category)] || "") + " " + i.text; }))
        .join(" ").toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  /* 主版本圖鑑 v1–v5：大更新才升主版本，子版本歸主版本詳細頁。
     歸檔區間（正式/測試共用）：1–7→v1、8–22→v2、23–33→v3、34–38→v4、
     39→v5、40 起→v6（未來重大改版）；無法解析（正式初版）歸 v1。
     原始紀錄不刪不改，主版本僅為呈現層。 */
  var MAIN_VERSIONS = [
    { id: "v6", name: "重大改版", summary: "下一個重大改版" },
    { id: "v5", name: "寵物養成與跨版本匯入", summary: "換版本時，先看兩邊的差異，再決定哪些資料要帶過去。" },
    { id: "v4", name: "問題回報可以接著聊", summary: "想補充問題時，打開原本的回報就能接著說。" },
    { id: "v3", name: "追蹤我的回報", summary: "回報送出後，隨時回來查看處理進度。" },
    { id: "v2", name: "常用工具排前面", summary: "把最常用的計算機放在最順手的位置。" },
    { id: "v1", name: "從刷怪到四大計算機", summary: "從刷怪開始，慢慢把四種常用計算放在同一個地方。" }
  ];
  function mainVersionOf(entry) {
    var v = parseVersion(displayVersion(entry));
    if (!v) return "v1";
    return "v" + Math.max(1, v[0]);
  }
  function groupMainVersions(list, env) {
    var byId = {};
    /* 環境標示只計當前環境：傳入 env 時先過濾，badge/筆數/最新皆不混另一環境。 */
    (list || []).filter(function (e) { return !e.publicHidden && (!env || e.env === env); }).forEach(function (e) {
      var id = mainVersionOf(e);
      (byId[id] = byId[id] || []).push(e);
    });
    return MAIN_VERSIONS.filter(function (m) { return byId[m.id] && byId[m.id].length; })
      .map(function (m) {
        var entries = byId[m.id].slice().sort(function (a, b) {
          return compareVersion(displayVersion(a), displayVersion(b));
        });
        var formalOnly = entries.every(function (e) { return e.env === "formal"; });
        var testOnly = entries.every(function (e) { return e.env !== "formal"; });
        var name = formalOnly && m.id === "v3" ? "裝備、禮包、寵物與問題回報" : m.name;
        var summary = formalOnly && m.id === "v3" ? "新增裝備、禮包計算機，寵物計算機更好用，問題回報也能接著聊。" : (m.summary || "");
        var badge = "";
        if (formalOnly || testOnly) {
          var lo = displayVersion(entries[entries.length - 1]);
          var hi = displayVersion(entries[0]);
          badge = (formalOnly ? "正式版 " : "測試版 ") + (lo === hi ? hi : lo + "–" + hi);
        }
        return { id: m.id, name: name, badge: badge, summary: summary, entries: entries, latest: entries[0] };
      });
  }
  function mergeReadSeq(a, b) {
    var x = validSeq(a) ? a : 0, y = validSeq(b) ? b : 0;
    return Math.max(x, y);
  }

  /* 紅點/彈窗判定（23.4）：hasRecord=false 為首次使用，只看最新版。 */
  function decideUnread(meta, readSeq, hasRecord) {
    if (!meta || !validSeq(meta.latestSeq) || meta.latestSeq === 0) {
      return { unread: false, popup: false, firstUse: !hasRecord, advanceTo: null };
    }
    if (!hasRecord) {
      if (meta.latestPopup) return { unread: true, popup: true, firstUse: true, advanceTo: null };
      return { unread: false, popup: false, firstUse: true, advanceTo: meta.latestSeq };
    }
    var read = validSeq(readSeq) ? readSeq : 0;
    var unread = meta.latestSeq > read;
    return { unread: unread, popup: unread && meta.latestPopup === true, firstUse: false, advanceTo: null };
  }

  function shouldSync(lastAt, now, force) {
    if (force) return true;
    if (!lastAt) return true;
    return now - lastAt >= CONFIG.focusThrottleMs;
  }

  /* 帳號世代守衛（修正 2）：auth 變更遞增 generation，舊 token 一律失效，
     延遲回應/舊帳號回寫以 isCurrent 丟棄，不帶入新帳號狀態。 */
  function createSessionGuard() {
    var generation = 0, uid = null;
    function token() { return { generation: generation, uid: uid }; }
    return {
      begin: function (nextUid) { generation++; uid = nextUid || null; return token(); },
      switchTo: function (nextUid) { generation++; uid = nextUid || null; return token(); },
      isCurrent: function (tok) {
        return !!tok && tok.generation === generation && tok.uid === uid;
      },
      current: token
    };
  }

  function userDoc(db, uid) { return db.collection(CONFIG.usersCollection).doc(uid); }

  /* 已讀推進（23.4）：只增不減、merge 單欄位；被 Rules 拒（舊值）時重讀取 max，不阻擋。 */
  function markReadCloud(db, uid, seq) {
    if (!uid || !validSeq(seq)) return Promise.resolve(0);
    var ref = userDoc(db, uid);
    return ref.get().then(function (snap) {
      var cur = snap.exists && validSeq(snap.data().changelogReadSeq) ? snap.data().changelogReadSeq : 0;
      if (seq <= cur) return cur;
      return ref.set({ changelogReadSeq: seq }, { merge: true }).then(function () { return seq; });
    }).catch(function (e) {
      if (e && e.code === "permission-denied") {
        return ref.get().then(function (snap) {
          return snap.exists && validSeq(snap.data().changelogReadSeq) ? snap.data().changelogReadSeq : seq;
        }).catch(function () { return seq; });
      }
      throw e;
    });
  }
  function readCloudSeq(db, uid) {
    if (!uid) return Promise.resolve(null);
    return userDoc(db, uid).get().then(function (snap) {
      /* 每頁只讀這一次玩家文件：順便交給 data-import.js 看有沒有匯入紀錄，不用再讀一次 */
      if (typeof window !== "undefined") { window.__playerDoc = { uid: uid, data: snap.exists ? snap.data() : {} }; window.dispatchEvent(new Event("player-doc")); }
      if (!snap.exists || !validSeq(snap.data().changelogReadSeq)) return null;
      return snap.data().changelogReadSeq;
    });
  }

  var api = {
    CONFIG: CONFIG, CATEGORIES: CATEGORIES, CATEGORY_LABELS: CATEGORY_LABELS,
    CATEGORY_ALIASES: CATEGORY_ALIASES, normalizeCategory: normalizeCategory, CATEGORY_COLORS: CATEGORY_COLORS,
    groupItems: groupItems, parseVersion: parseVersion, compareVersion: compareVersion,
    VERSION_MAP: VERSION_MAP, mappedVersion: mappedVersion, displayVersion: displayVersion,
    legacyVersionOf: legacyVersionOf, annotateVersion: annotateVersion, historyKey: historyKey,
    prepareHistory: prepareHistory, latestMeta: latestMeta, searchHistory: searchHistory,
    MAIN_VERSIONS: MAIN_VERSIONS, mainVersionOf: mainVersionOf, groupMainVersions: groupMainVersions,
    mergeReadSeq: mergeReadSeq, decideUnread: decideUnread, shouldSync: shouldSync,
    createSessionGuard: createSessionGuard,
    markReadCloud: markReadCloud, readCloudSeq: readCloudSeq
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

/* ---------- 瀏覽器層 ---------- */
var guard = createSessionGuard();
var state = {
  meta: null, readSeq: 0, hasRecord: false, uid: null, authKnown: false,
  token: guard.begin(null), popupSeq: null, detailSeq: null, lastSyncAt: 0,
  entryEl: null, dotEl: null, popupEl: null, channelEl: null, lastFocus: null, deferTimer: 0
};

function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function lsRemove(k) { try { localStorage.removeItem(k); } catch (e) {} }
function guestRead() {
  var v = lsGet(CONFIG.readKey);
  return v === null ? null : (validSeq(Number(v)) ? Number(v) : null);
}
function pendingKey(uid) { return CONFIG.readKey + ":" + uid; }
function pendingRead(uid) {
  var v = uid ? lsGet(pendingKey(uid)) : null;
  return v === null ? null : (validSeq(Number(v)) ? Number(v) : null);
}
function fb() {
  if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return null;
  try { return { db: firebase.firestore(), auth: firebase.auth() }; } catch (e) { return null; }
}
function isCurrent(token) { return guard.isCurrent(token); }

function injectStyle() {
  if (document.getElementById("changelog-style")) return;
  var s = document.createElement("style");
  s.id = "changelog-style";
  s.textContent =
    ".changelog-entry{position:relative}" +
    ".changelog-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#e5484d;margin-left:7px;vertical-align:middle}" +
    ".changelog-dot[hidden]{display:none}" +
    ".changelog-overlay{position:fixed;inset:0;z-index:90;background:rgba(8,10,28,.55);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".changelog-overlay[hidden]{display:none}" +
    ".changelog-dialog{background:linear-gradient(var(--surface,#fff),var(--surface,#fff)),var(--bg,#fff);color:var(--ink,#1c1f38);border:1px solid var(--line,#aab0d4);border-radius:16px;max-width:560px;width:100%;max-height:85vh;overflow-y:auto;padding:20px;box-shadow:0 16px 48px rgba(0,0,0,.35)}" +
    ".changelog-dialog h2{margin:0 0 4px;font-size:1.25rem}" +
    ".changelog-dialog .cl-meta{color:var(--muted,#3b4669);font-size:.85rem;margin-bottom:12px}" +
    ".cl-entry ul.cl-items{margin:2px 0 10px;padding-left:1.35em;line-height:1.65;list-style:disc}" +
    ".cl-entry .cl-cat-head{font-weight:800;margin:10px 0 2px;font-size:1rem}" +
    ".cl-entry .cl-ver{font-weight:900;color:var(--accent,#3d4196)}" +
    ".cl-entry .cl-meta{color:var(--muted,#3b4669);font-size:.85rem}" +
    "@media(max-width:560px){.changelog-overlay{padding:8px}.changelog-dialog{padding:14px;max-height:92vh;border-radius:12px}.cl-entry ul.cl-items{padding-left:1.2em;line-height:1.6}.cl-entry .cl-cat-head{margin:8px 0 2px}}" +
    ".changelog-dialog .cl-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}" +
    ".changelog-dialog button{border:1px solid var(--line,#aab0d4);background:var(--surface-2,#f2f3fa);color:var(--accent,#3d4196);border-radius:10px;font-weight:700;cursor:pointer;padding:8px 16px;min-height:2.5rem;font:inherit}" +
    ".changelog-dialog .cl-note{color:var(--muted,#3b4669);font-size:.85rem;line-height:1.55}" +
    ".cl-search{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--line,#aab0d4);border-radius:10px;font:inherit;background:var(--surface-2,#f2f3fa);color:inherit;margin:8px 0}" +
    ".cl-tabs{display:flex;gap:8px;margin:4px 0 8px}.cl-tabs button[aria-pressed='true']{background:var(--accent,#3d4196);color:var(--accent-ink,#fff)}" +
    ".cl-card-grid{position:relative;display:flex;flex-direction:column;gap:12px;margin:14px 0 4px 10px;padding-left:26px}" +
    ".cl-card-grid::before{content:'';position:absolute;left:7px;top:10px;bottom:10px;width:2px;background:linear-gradient(180deg,var(--accent,#3d4196),transparent)}" +
    ".cl-card{position:relative;text-align:left;display:flex;flex-direction:column;gap:4px;align-items:flex-start;width:100%;text-decoration:none;color:inherit;box-sizing:border-box;border:1.5px solid var(--line,#aab0d4);border-radius:12px;padding:12px 14px;background:var(--surface-2,#f2f3fa);cursor:pointer;transition:border-color .15s}" +
    ".cl-card:hover,.cl-card:focus-visible,.cl-card:active{border-color:var(--accent,#3d4196)}" +
    ".cl-card .cl-card-go{color:var(--accent,#3d4196);font-weight:700;font-size:.9rem;margin-top:4px}" +
    ".cl-channel a.cl-back{display:inline-block;border:1px solid var(--line,#aab0d4);background:var(--surface-2,#f2f3fa);color:var(--accent,#3d4196);border-radius:10px;font-weight:700;padding:8px 16px;min-height:2.5rem;text-decoration:none}" +
    ".cl-card::before{content:'';position:absolute;left:-25.5px;top:18px;width:12px;height:12px;border-radius:50%;background:var(--accent,#3d4196);box-shadow:0 0 0 3px var(--card,#fff)}" +
    ".cl-card:first-child::before{width:16px;height:16px;left:-27.5px;top:16px}" +
    ".cl-card .cl-card-ver{font-weight:900;font-size:1.05rem;color:var(--accent,#3d4196)}" +
    ".cl-card .cl-card-title{font-weight:700;line-height:1.45}" +
    ".cl-card .cl-card-meta{color:var(--muted,#3b4669);font-size:.82rem}" +
    ".cl-card .cl-card-sum{color:var(--muted,#3b4669);font-size:.86rem;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
    ".cl-channel{margin-top:14px;background:var(--surface,#fff);color:var(--ink,#1c1f38);border:1px solid var(--line,#aab0d4);border-radius:16px;padding:20px;box-shadow:var(--shadow,0 8px 24px rgba(0,0,0,.12))}" +
    ".cl-channel h2{margin:0 0 4px;font-size:1.25rem}" +
    ".cl-channel button{border:1px solid var(--line,#aab0d4);background:var(--surface-2,#f2f3fa);color:var(--accent,#3d4196);border-radius:10px;font-weight:700;cursor:pointer;padding:8px 16px;min-height:2.5rem;font:inherit}" +
    ".cl-channel .cl-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}" +
    ".cl-channel .cl-note{color:var(--muted,#3b4669);font-size:.85rem;line-height:1.55}" +
    "@media(max-width:560px){.cl-channel{padding:14px;border-radius:12px}}" +
    ".cl-env{font-size:.78rem;border:1px solid var(--line,#aab0d4);border-radius:999px;padding:1px 8px;white-space:nowrap}";
  document.head.appendChild(s);
}

function renderDot() {
  if (!state.dotEl) return;
  var d = decideUnread(state.meta, state.readSeq, state.hasRecord);
  state.dotEl.hidden = !d.unread;
  if (state.entryEl) {
    state.entryEl.setAttribute("aria-label", d.unread ? "更新日誌（有未讀更新）" : "更新日誌");
  }
}

/* 側欄底部入口（供 sidebar 整合呼叫；未呼叫時 init 自動掛到 #sidebar 底部）。
   紅點不顯示數字。重複呼叫回傳同一元素。 */
/* 頻道頁相對路徑：由 changelog.js script src 前綴推導（各頁深度不同）。 */
function channelUrl(version) {
  var prefix = "";
  var scripts = document.querySelectorAll("script[src]");
  for (var i = 0; i < scripts.length; i++) {
    var src = scripts[i].getAttribute("src") || "";
    var m = src.match(/^(.*)shared\/changelog\.js(\?|$)/);
    if (m) { prefix = m[1]; break; }
  }
  var main = version && /^v(\d+)/.test(version) ? "v" + RegExp.$1 + "/" : "";
  return prefix + encodeURIComponent("更新日誌") + "/" + main;
}
function mountSidebarEntry(container) {
  injectStyle();
  if (state.entryEl && state.entryEl.isConnected) return state.entryEl;
  var host = container || document.getElementById("sidebar");
  if (!host) return null;
  var a = document.createElement("a");
  a.href = channelUrl(); /* 永久入口進獨立頻道頁，不開彈窗 */
  a.className = "changelog-entry";
  /* 在更新日誌（含 v1、正式版等子頁）時標成目前這一頁，和其他側欄項目一樣有金框 */
  if (decodeURIComponent(location.pathname).split("/").indexOf("更新日誌") !== -1) { a.classList.add("active"); a.setAttribute("aria-current", "page"); }
  a.id = "changelog-entry";
  a.textContent = "更新日誌"; /* 圖示在 common.css */
  var dot = document.createElement("span");
  dot.className = "changelog-dot";
  dot.hidden = true;
  dot.setAttribute("aria-hidden", "true");
  a.appendChild(dot);
  function openFromSidebar() { location.href = channelUrl(); }
  /* 永久入口：排在計算機、前往另一站、匯入的下面，管理員的上面（宇澤 2026-12-30 21:41），全員含訪客可見，不參與排序。
     data-import.js、menu-order.js 插入項目時都會放在它前面，誰先跑順序都一樣 */
  var next = host.querySelector('a.admin-only:not([href$="測試版/"])') || document.getElementById("side-email");
  if (next && next.parentNode === host) host.insertBefore(a, next);
  else host.appendChild(a);
  /* 版本標籤本身可點開歷史（唯讀），鍵盤 Enter/Space 支援 */
  var badge = host.querySelector(".test-badge,.formal-badge,.version-badge");
  if (badge && !badge.__changelogBound) {
    badge.__changelogBound = true;
    badge.setAttribute("role", "button");
    badge.setAttribute("tabindex", "0");
    badge.setAttribute("aria-label", "查看更新日誌");
    badge.style.cursor = "pointer";
    badge.addEventListener("click", function (e) { e.preventDefault(); openFromSidebar(); });
    badge.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFromSidebar(); }
    });
  }
  state.entryEl = a; state.dotEl = dot;
  renderDot();
  return a;
}

/* 以 textContent 渲染條目，不注入 HTML。 */
function renderEntry(container, entry) {
  var box = document.createElement("div");
  box.className = "cl-entry";
  var head = document.createElement("div"); head.className = "cl-title";
  var ver = document.createElement("span");
  ver.className = "cl-ver";
  ver.textContent = displayVersion(entry) || ""; head.appendChild(ver); /* 公開只顯示新版號 */
  head.appendChild(document.createTextNode(" " + (entry.title || "")));
  box.appendChild(head);
  /* 分類分組渲染。 */
  groupItems(entry.items).forEach(function (g) {
    var h = document.createElement("div");
    h.className = "cl-cat-head";
    h.setAttribute("data-category", g.category);
    h.setAttribute("data-cat", g.category); /* 顏色在 common.css，亮暗各一套 */
    h.textContent = CATEGORY_LABELS[g.category] || g.category;
    box.appendChild(h);
    var ul = document.createElement("ul");
    ul.className = "cl-items";
    g.items.forEach(function (it) {
      var li = document.createElement("li");
      li.textContent = (it && it.text) || "";
      ul.appendChild(li);
    });
    box.appendChild(ul);
  });
  container.appendChild(box);
  return box;
}

function makeDialog(label) {
  injectStyle();
  var overlay = document.createElement("div");
  overlay.className = "changelog-overlay";
  var dialog = document.createElement("div");
  dialog.className = "changelog-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", label);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
  return { overlay: overlay, dialog: dialog };
}
/* 關閉通知：不標已讀、紅點保留；記住這台裝置已通知過此版，之後不再跳。 */
function closePopup() {
  if (!state.popupEl) return;
  if (isInt(state.popupSeq)) lsSet(CONFIG.seenKey, String(state.popupSeq));
  removePopup();
  if (state.lastFocus && state.lastFocus.isConnected) state.lastFocus.focus();
}
function removePopup() {
  if (state.popupEl) state.popupEl.remove();
  state.popupEl = null; state.popupSeq = null;
}
/* Esc 逐層：通知為最上層時只關它，不連帶側欄（capture + stopPropagation）。 */
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape" || !state.popupEl) return;
  e.preventDefault(); e.stopPropagation(); closePopup();
}, true);

/* 身分確認或切換：遞增世代使在途請求失效，清掉前一身分的已讀、紅點與通知。
   日誌內容與帳號無關，頻道頁不重畫；正在看的版本於同步後補標到目前身分。 */
function handleAuthChange(uid) {
  uid = uid || null;
  if (state.authKnown && uid === state.uid) return;
  state.authKnown = true;
  state.token = guard.switchTo(uid);
  state.uid = uid;
  state.meta = null;
  state.readSeq = 0;
  state.hasRecord = false;
  clearTimeout(state.deferTimer);
  removePopup();
  renderDot();
  sync(true);
}

function advanceRead(seq, opts) {
  if (!state.authKnown) return Promise.resolve(state.readSeq); /* 身分未確認：同步後補標 */
  var token = (opts && opts.token) || state.token;
  if (token && !isCurrent(token)) return Promise.resolve(state.readSeq); /* 過期呼叫不寫入 */
  if (!validSeq(seq) || (seq <= state.readSeq && state.hasRecord && !(opts && opts.flush))) {
    if (validSeq(seq)) state.hasRecord = true;
    renderDot();
    return Promise.resolve(state.readSeq);
  }
  state.readSeq = mergeReadSeq(state.readSeq, seq);
  state.hasRecord = true;
  renderDot();
  var uid = state.uid;
  if (!uid) { lsSet(CONFIG.readKey, String(state.readSeq)); return Promise.resolve(state.readSeq); }
  lsSet(pendingKey(uid), String(state.readSeq)); /* 離線佇列：分 uid，上線 max 合併 */
  var f = fb();
  if (!f) return Promise.resolve(state.readSeq);
  var target = state.readSeq;
  return markReadCloud(f.db, uid, target).then(function (cloud) {
    if (!isCurrent(token)) {
      /* 已切換帳號：雲端寫入只落舊 uid 文件（正確歸屬），
         不回寫新帳號 state/紅點；舊 uid pending 已同步則清除。 */
      if (cloud >= target) lsRemove(pendingKey(uid));
      return cloud;
    }
    state.readSeq = mergeReadSeq(state.readSeq, cloud);
    if (cloud >= state.readSeq) lsRemove(pendingKey(uid));
    renderDot();
    return state.readSeq;
  }).catch(function () { return state.readSeq; }); /* 同步失敗不阻擋，下次進站/焦點/online 重試 */
}

function showPopup(entry, token) {
  if (!entry || !isCurrent(token)) return;
  if (state.popupEl || state.channelEl) return; /* 頻道頁內不跳通知 */
  if (Number(lsGet(CONFIG.seenKey)) >= entry.seq) return; /* 這台裝置已通知過 */
  /* 與問題回報面板不疊窗：開啟中延後，關閉後再跳（切換帳號時取消）。 */
  if (document.body.classList.contains("pr-open")) {
    clearTimeout(state.deferTimer);
    state.deferTimer = setTimeout(function () { showPopup(entry, token); }, 1000);
    return;
  }
  state.lastFocus = document.activeElement;
  var made = makeDialog("更新日誌");
  state.popupEl = made.overlay;
  state.popupSeq = entry.seq;
  var h = document.createElement("h2");
  h.textContent = "更新通知";
  made.dialog.appendChild(h);
  var note = document.createElement("p");
  note.className = "cl-note";
  note.textContent = displayVersion(entry) + " " + (entry.title || "") +
    " 已發布，前往更新日誌查看完整內容。";
  made.dialog.appendChild(note);
  var actions = document.createElement("div");
  actions.className = "cl-actions";
  var go = document.createElement("button");
  go.type = "button"; go.textContent = "前往更新日誌";
  go.addEventListener("click", function () {
    closePopup(); /* 前往不標已讀，詳細成功渲染才標 */
    location.href = channelUrl(displayVersion(entry));
  });
  var ok = document.createElement("button");
  ok.type = "button"; ok.textContent = "關閉";
  ok.addEventListener("click", closePopup);
  actions.appendChild(go); actions.appendChild(ok);
  made.dialog.appendChild(actions);
  made.overlay.addEventListener("click", function (e) { if (e.target === made.overlay) closePopup(); });
  go.focus();
}

var historyPromise = null;
function loadHistory() {
  if (historyPromise) return historyPromise;
  historyPromise = new Promise(function (resolve) {
    if (window.ChangelogHistoryData) { resolve(window.ChangelogHistoryData); return; }
    var src = "";
    var scripts = document.querySelectorAll("script[src]");
    for (var i = 0; i < scripts.length; i++) {
      if (/changelog\.js(\?|$)/.test(scripts[i].getAttribute("src") || "")) { src = scripts[i].src; break; }
    }
    if (!src) { resolve([]); return; }
    var el = document.createElement("script");
    el.src = src.replace(/changelog\.js/, "changelog-history-data.js");
    el.onload = function () { resolve(window.ChangelogHistoryData || []); };
    el.onerror = function () { historyPromise = null; resolve([]); };
    document.head.appendChild(el);
  }).then(prepareHistory);
  return historyPromise;
}

/* 獨立頻道頁：主版本圖鑑最新置頂，點卡進該主版本的獨立網址。 */
function renderChannel(channelEl) {
  injectStyle();
  state.channelEl = channelEl;
  channelEl.classList.add("cl-channel");
  channelEl.textContent = "";
  var h = document.createElement("h2");
  h.textContent = "更新日誌";
  channelEl.appendChild(h);
  var search = document.createElement("input");
  search.type = "search"; search.className = "cl-search";
  search.placeholder = "搜尋版本號或關鍵字";
  search.setAttribute("aria-label", "搜尋版本號或關鍵字");
  channelEl.appendChild(search);
  var tabs = document.createElement("div"); tabs.className = "cl-tabs";
  /* 主版本實體別名目錄乾淨網址（不轉址）：本環境 更新日誌/v5/；測試版另可看
     更新日誌/正式版/v3/。每目錄皆完整頁面，可返回上一頁、重新整理與分享；
     舊 ?env=&main= 與 ?v= 僅相容直達、不作 canonical 連結。 */
  var params = new URLSearchParams(location.search);
  var tail = [];
  try {
    var segs = decodeURIComponent(location.pathname).split("/").filter(Boolean);
    var ci = segs.lastIndexOf("更新日誌");
    if (ci >= 0) tail = segs.slice(ci + 1).filter(function (x) { return x !== "index.html"; });
  } catch (e) { tail = []; }
  var pathEnv = null, pathMain = null;
  if (tail[0] === "正式版") { pathEnv = "formal"; if (/^v\d+$/.test(tail[1] || "")) pathMain = tail[1]; }
  else if (/^v\d+$/.test(tail[0] || "")) { pathEnv = CONFIG.env; pathMain = tail[0]; }
  var env = pathEnv || params.get("env") || CONFIG.env;
  if (CONFIG.channels.indexOf(env) < 0) env = CONFIG.env;
  var rootPrefix = "";
  for (var ti = 0; ti < tail.length; ti++) rootPrefix += "../";
  function mainUrl(id) {
    return rootPrefix + (env !== CONFIG.env ? encodeURIComponent("正式版") + "/" : "") +
      encodeURIComponent(id) + "/";
  }
  function listUrl(targetEnv) {
    var t = targetEnv || env;
    var u = rootPrefix + (t !== CONFIG.env ? encodeURIComponent("正式版") + "/" : "");
    return u || "./";
  }
  var scrollRestored = false;
  function saveListScroll() {
    try { sessionStorage.setItem("changelogScroll:" + env, String(window.scrollY || 0)); } catch (e) {}
  }
  function restoreListScroll() {
    if (scrollRestored || pathMain || params.get("main") || params.get("v")) return;
    scrollRestored = true;
    try {
      var y = Number(sessionStorage.getItem("changelogScroll:" + env));
      if (y > 0) {
        sessionStorage.removeItem("changelogScroll:" + env);
        window.requestAnimationFrame(function () { window.scrollTo(0, y); });
      }
    } catch (e) {}
  }
  CONFIG.channels.forEach(function (id) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = id === "formal" ? "正式版" : "測試版";
    b.setAttribute("aria-pressed", env === id ? "true" : "false");
    b.addEventListener("click", function () { location.href = listUrl(id); });
    tabs.appendChild(b);
  });
  if (CONFIG.channels.length > 1) channelEl.appendChild(tabs);
  var list = document.createElement("div");
  channelEl.appendChild(list);
  var note = document.createElement("p");
  note.className = "cl-note"; note.textContent = "載入中…";
  channelEl.appendChild(note);

  var all = [];
  function entryDate(en) { return en.date || "日期未知"; }
  function drawDetail(group) {
    /* 已讀僅進詳細才標，且須詳細成功渲染後才寫：先在離線容器完整渲染，
       任一條目渲染失敗則保留列表與未讀（紅點不消），不先行 advanceRead。
       只標本詳細實際渲染到的本環境條目最大 seq；列表瀏覽不標。 */
    var frag = document.createElement("div");
    var back = document.createElement("a");
    back.href = listUrl();
    back.className = "cl-back"; back.textContent = "← 返回版本圖鑑";
    frag.appendChild(back);
    var head = document.createElement("h3");
    head.textContent = group.id + " " + group.name;
    document.title = group.id + " " + group.name + "｜更新日誌";
    frag.appendChild(head);
    try {
      group.entries.forEach(function (en) {
        var metaLine = document.createElement("p");
        metaLine.className = "cl-note";
        metaLine.textContent = (en.env === "formal" ? "正式版" : "測試版") + "・" + entryDate(en) +
          (en.pending ? "・待確認" : "");
        frag.appendChild(metaLine);
        var inner = document.createElement("div");
        renderEntry(inner, en); /* 子版本完整內容，分類分組保留 */
        frag.appendChild(inner);
      });
    } catch (err) {
      note.textContent = "詳細內容載入失敗，未讀狀態保留，請重新整理後再試。";
      return; /* 渲染失敗：不切換畫面、不寫已讀 */
    }
    search.hidden = true; tabs.hidden = true;
    list.textContent = "";
    while (frag.firstChild) list.appendChild(frag.firstChild);
    note.textContent = "";
    var seqs = env === CONFIG.env ? group.entries.map(function (e) { return e.seq; }).filter(isInt) : [];
    if (seqs.length) { state.detailSeq = Math.max.apply(null, seqs); advanceRead(state.detailSeq); }
    try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); }
  }
  function draw() {
    search.hidden = false; tabs.hidden = false;
    var rows = searchHistory(all, search.value, env);
    list.textContent = "";
    if (!rows.length) { note.textContent = "查無符合的更新紀錄。"; return; }
    var grid = document.createElement("div");
    grid.className = "cl-card-grid";
    groupMainVersions(rows, env).forEach(function (g) { /* 主版本最新置頂 v5→v1 */
      var card = document.createElement("a");
      card.href = mainUrl(g.id);
      card.className = "cl-card";
      card.setAttribute("aria-label", "查看 " + g.id + " " + g.name + " 子版本");
      var ver = document.createElement("span"); ver.className = "cl-card-ver";
      ver.textContent = g.id;
      var title = document.createElement("span"); title.className = "cl-card-title";
      title.textContent = g.name;
      var meta = document.createElement("span"); meta.className = "cl-card-meta";
      meta.textContent = (g.badge ? g.badge + "・" : "") + "最新 " + displayVersion(g.latest) + "・" + entryDate(g.latest) +
        "・" + g.entries.length + " 個子版本";
      var sum = document.createElement("span"); sum.className = "cl-card-sum";
      sum.textContent = g.summary || g.latest.title || "內容待確認";
      card.appendChild(ver); card.appendChild(title);
      card.appendChild(meta); card.appendChild(sum);
      var go = document.createElement("span"); go.className = "cl-card-go";
      go.textContent = "查看完整內容 →"; /* 和目錄卡片的「開啟 →」同一種寫法，看得出可以點 */
      card.appendChild(go);
      card.addEventListener("click", saveListScroll);
      grid.appendChild(card);
    });
    list.appendChild(grid);
    note.textContent = "";
    restoreListScroll();
  }
  search.addEventListener("input", draw);

  return loadHistory().then(function (list) {
    if (!list.length) { note.textContent = "更新日誌載入失敗，請重新整理後再試。"; return; }
    all = list;
    draw();
    var groups = groupMainVersions(searchHistory(all, "", env), env);
    var mainId = pathMain || params.get("main");
    if (mainId) { /* 主版本獨立網址：重新整理/分享直達詳細 */
      var mg = groups.filter(function (g) { return g.id === mainId; })[0];
      if (mg) { drawDetail(mg); return; }
      note.textContent = "查無此主版本，已顯示版本圖鑑。";
      return;
    }
    var focusV = params.get("v");
    if (focusV) {
      var grp = groups.filter(function (g) {
        return g.entries.some(function (e) {
          return String(displayVersion(e)).toLowerCase() === focusV.toLowerCase();
        });
      })[0];
      if (grp) drawDetail(grp);
    }
    /* 列表不標已讀；進詳細才標（drawDetail）。 */
  });
}

/* 進站/焦點/online 同步：讀日誌檔與（登入時）雲端已讀，判定紅點與通知。
   身分未確認前不判定，避免對已讀過的登入者誤跳；過期世代的結果整批丟棄。 */
function sync(force) {
  var f = fb();
  if (!state.authKnown || !f) return Promise.resolve();
  if (!shouldSync(state.lastSyncAt, Date.now(), force)) return Promise.resolve();
  var token = state.token, uid = state.uid;
  state.lastSyncAt = Date.now();
  return loadHistory().then(function (list) {
    if (!isCurrent(token)) return null;
    var meta = latestMeta(list, CONFIG.env);
    if (!uid) return settle(meta, null, true, token);
    return readCloudSeq(f.db, uid).then(function (cloud) { return settle(meta, cloud, true, token); },
      function () { return settle(meta, null, false, token); });
  }).catch(function () {});
}
function settle(meta, cloud, reliable, token) {
  if (!isCurrent(token)) return null;
  var uid = state.uid, guest = guestRead(), pending = pendingRead(uid);
  /* 雲端已讀讀取失敗且本機也無紀錄：無從判斷，不亮紅點也不跳通知。 */
  if (!reliable && pending === null && !state.hasRecord) { state.meta = null; renderDot(); return null; }
  state.hasRecord = state.hasRecord || guest !== null || pending !== null || cloud !== null;
  state.readSeq = [guest || 0, pending || 0, cloud || 0].reduce(mergeReadSeq, state.readSeq);
  state.meta = meta;
  renderDot();
  var d = decideUnread(meta, state.readSeq, state.hasRecord);
  if (d.advanceTo !== null) return advanceRead(d.advanceTo, { token: token });
  if (state.detailSeq && state.detailSeq > state.readSeq) return advanceRead(state.detailSeq, { token: token });
  if (d.popup && reliable) showPopup(meta.entry, token);
  if (uid && reliable && state.readSeq > (cloud || 0)) return advanceRead(state.readSeq, { flush: true, token: token });
  return null;
}

window.Changelog = Object.assign({}, api, {
  mountSidebarEntry: mountSidebarEntry,
  sync: sync,
  renderEntry: renderEntry,
  getState: function () {
    return { meta: state.meta, readSeq: state.readSeq, hasRecord: state.hasRecord,
      uid: state.uid, authKnown: state.authKnown, popupSeq: state.popupSeq };
  }
});

function init() {
  try {
    mountSidebarEntry();
    var channelEl = document.getElementById("changelog-channel");
    if (channelEl) renderChannel(channelEl);
    var tries = 0;
    (function waitFirebase() {
      var f = fb();
      /* 本檔於各頁最後載入，監聽排在其他模組之後；只讀身分，不改登入流程。 */
      if (f) { f.auth.onAuthStateChanged(function (u) { handleAuthChange(u ? u.uid : null); }); return; }
      if (++tries <= 60) setTimeout(waitFirebase, 500); /* 最多等 30 秒，之後降級不阻斷 */
    })();
    window.addEventListener("focus", function () { sync(false); });
    window.addEventListener("online", function () { sync(true); }); /* 重連：補寫已讀佇列 */
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) sync(false);
    });
  } catch (e) { /* 降級：不阻斷頁面 */ }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
})();

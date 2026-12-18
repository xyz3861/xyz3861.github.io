/* v15 首頁目錄自訂排序：卡片與側欄順序一致。
   v16：帳號切換取消編輯、伺服器快照確認後才回寫、編輯衝突保留草稿、
   同步失敗明確狀態與有限重試、本機儲存失敗保留草稿。
   v18：hasPendingWrites 未確認快照不標已同步。
   v19：取消排序不標已同步、不更新同步時間；斷線清除伺服器確認狀態，
   重連必須重新取得伺服器確認才可標已同步。
   v17：首頁雲端圖示串接——等待伺服器/寫入中顯示同步中，伺服器確認一致、
   採用雲端或寫入成功才顯示已同步並更新首頁（home）最後成功同步時間；
   快取快照、失敗、離線、衝突不標已同步；回報核對 UID/session/generation，
   舊帳號延遲回傳不污染新帳號；非首頁不驅動計算機自己的同步圖示。
   本機：__store 鍵 shuaguai.menuOrder.v1（已列入私有鍵，訪客 guest、登入依 UID 隔離）。
   雲端：users-test 文件欄位 testMenuOrder / testMenuOrderUpdatedAt（向下相容新欄位，
   不影響既有設定、方案與分享連結）。管理員入口位置不變；未知/新增計算機排尾端。 */
(function () {
  "use strict";
  var DEFAULT_ORDER = ["shuaguai", "wanyaoguo", "xinghen", "chongwu"];
  var HREF_ID = [
    ["刷怪計算機", "shuaguai"],
    ["萬妖果計算機", "wanyaoguo"],
    ["星痕計算機", "xinghen"],
    ["寵物計算機", "chongwu"]
  ];
  var KEY = "shuaguai.menuOrder.v1";
  var MAX_SYNC_RETRIES = 5;

  function normalize(order, known) {
    var base = known && known.length ? known.slice() : DEFAULT_ORDER.slice();
    var out = [], seen = {};
    (Array.isArray(order) ? order : []).forEach(function (id) {
      if (base.indexOf(id) >= 0 && !seen[id]) { seen[id] = 1; out.push(id); }
    });
    base.forEach(function (id) { if (!seen[id]) out.push(id); });
    return out;
  }
  function move(order, id, dir) {
    var arr = order.slice(), i = arr.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= arr.length) return arr;
    arr[i] = arr[j]; arr[j] = id;
    return arr;
  }
  function idOfHref(href) {
    var h = decodeURIComponent(String(href || ""));
    for (var i = 0; i < HREF_ID.length; i++) {
      if (h.indexOf(HREF_ID[i][0]) >= 0) return HREF_ID[i][1];
    }
    return null;
  }
  function sameOrder(a, b) {
    a = normalize(a); b = normalize(b);
    return a.length === b.length && a.every(function (id, i) { return id === b[i]; });
  }
  /* 雲端快照決策（純函式，供 Node 回歸測試直接驗證）：
     快取快照一律等待伺服器確認，不採用、不回寫；編輯中遇到較新遠端排序
     先保留草稿並記為衝突；其餘依 updatedAt 判定採用或回寫。 */
  function decideSnapshot(input) {
    input = input || {};
    if (input.fromCache || input.hasPendingWrites) return "wait-server";
    var localAt = Number(input.localUpdatedAt) || 0;
    var remoteAt = Number(input.remoteUpdatedAt) || 0;
    var same = !!input.sameOrder;
    if (input.sorting && (remoteAt > localAt || (!same && remoteAt === localAt))) return "conflict";
    if (remoteAt > localAt) return "adopt-remote";
    if (localAt > remoteAt) return "push-local";
    if (!same) return input.pendingPush ? "push-local" : "adopt-remote";
    return "none";
  }
  /* v17：只有伺服器確認後「一致」或成功採用遠端可標已同步；
     快取、回寫中、編輯衝突、編輯中一律不可。寫入成功另行標記。 */
  function syncMarkForSnapshot(action, sorting) {
    if (sorting) return null;
    if (action === "none" || action === "adopt-remote") return "synced";
    if (action === "wait-server" || action === "push-local" || action === "conflict") return "syncing";
    return null;
  }
  /* v19：取消排序本身不是同步成功，永遠不回報 synced、不更新同步時間。
     離線→offline；有待推送或尚未伺服器確認→syncing；已確認且無待推送→null（不更動圖示）。 */
  function cancelSyncMark(input) {
    input = input || {};
    if (input.offline) return "offline";
    if (input.pendingPush || !input.serverConfirmed) return "syncing";
    return null;
  }
  function classifyAuthChange(currentUid, currentSession, nextUid, nextSession) {
    nextUid = nextUid || "guest";
    if (nextUid !== currentUid) return "switch";
    if (nextSession != null && Number(nextSession) !== Number(currentSession)) return "session-only";
    return "same";
  }
  function isPermanentSyncError(err) {
    return /permission-denied|unauthenticated|invalid-argument|not-found|already-exists|failed-precondition|out-of-range|unimplemented|data-loss/
      .test(String((err && err.code) || ""));
  }
  function retryDelayMs(attempt) {
    var n = Math.max(1, Math.min(MAX_SYNC_RETRIES, Number(attempt) || 1));
    return Math.min(16000, 1000 * Math.pow(2, n - 1));
  }

  var api = {
    DEFAULT_ORDER: DEFAULT_ORDER,
    normalize: normalize,
    move: move,
    idOfHref: idOfHref,
    sameOrder: sameOrder,
    decideSnapshot: decideSnapshot,
    syncMarkForSnapshot: syncMarkForSnapshot,
    cancelSyncMark: cancelSyncMark,
    classifyAuthChange: classifyAuthChange,
    isPermanentSyncError: isPermanentSyncError,
    retryDelayMs: retryDelayMs,
    MAX_SYNC_RETRIES: MAX_SYNC_RETRIES
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.__menuOrder = api;
  if (typeof document === "undefined") return;

  var current = DEFAULT_ORDER.slice();
  var localUpdatedAt = 0;
  var sorting = false, draft = null, dragId = null;
  var sortingOwnerUid = null, sortingOwnerSession = null;

  /* 帳號/工作階段狀態：activeUid 是本模組已確認（本機命名空間已切換）的帳號。
     Firebase callback 可能早於 test-auth-changed；此時只取消編輯與同步並記
     pendingAuthUid，等事件確認命名空間與 session 後才載入/訂閱新帳號。 */
  var activeUid = window.__authUid || "guest";
  var activeSession = Number(window.__authSessionVersion) || 0;
  var pendingAuthUid = null;
  var authGeneration = 0;

  var cloudUnsub = null, cloudUid = null, cloudGeneration = -1, cloudSession = null;
  var serverConfirmed = false;
  var pendingPush = null;      /* {uid,generation,session,order,updatedAt} */
  var pendingRemote = null;    /* 編輯衝突時保留的遠端排序 */
  var retryTimer = null, retryCount = 0;
  var snapshotRetryTimer = null, snapshotRetryCount = 0;
  var authListenerReady = false;

  var setModeUi = null;
  var statusEl = null;

  function isLoggedIn(uid) { return !!uid && uid !== "guest"; }
  function authMatches(uid, generation, session) {
    return uid === activeUid && generation === authGeneration &&
      (session == null || Number(session) === Number(activeSession)) &&
      pendingAuthUid == null;
  }

  function isHomePage() {
    try {
      var path = decodeURIComponent(window.location.pathname || "");
      return path.indexOf("計算機") < 0 && path.indexOf("管理員") < 0;
    } catch (e) { return false; }
  }
  /* 只在首頁驅動右上角雲端圖示（home 時間與四計算機分開）；
     傳入 captured 時核對 UID/session/generation 與 pendingAuth，
     並把 uid 交給 __syncStatus 再核對 window.__authUid，雙重防舊帳號污染。 */
  function reportSync(state, text, captured) {
    if (!isHomePage() || !window.__syncStatus) return;
    if (state === "hidden") { window.__syncStatus(text || "未登入", "hidden", activeUid); return; }
    if (!isLoggedIn(activeUid) || pendingAuthUid != null) return;
    if (captured && !authMatches(captured.uid, captured.generation, captured.session)) return;
    window.__syncStatus(text, state, activeUid);
  }
  function reportSyncing(text, captured) {
    reportSync("syncing", text || "目錄排序同步中…", captured);
  }
  function reportSynced(captured) {
    reportSync("synced", "目錄排序已同步", captured);
  }
  function isOffline() {
    try { return navigator.onLine === false; } catch (e) { return false; }
  }
  function setStatus(text, kind) {
    if (statusEl) {
      statusEl.textContent = text || "";
      statusEl.hidden = !text;
      statusEl.className = "menu-order-status" + (kind ? " kind-" + kind : "");
    }
  }
  function reportSyncFailure(text, captured) {
    setStatus(text, "error");
    if (isOffline()) {
      reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。", captured);
    } else {
      reportSync("failed", text, captured);
    }
    if (window.__saveError) window.__saveError(text);
  }

  function loadLocal() {
    try {
      var raw = window.__store && __store.getItem(KEY);
      var d = raw ? JSON.parse(raw) : null;
      if (d && Array.isArray(d.order)) {
        current = normalize(d.order);
        localUpdatedAt = Number(d.updatedAt) || 0;
        return;
      }
    } catch (e) {}
    current = DEFAULT_ORDER.slice();
    localUpdatedAt = 0;
  }
  function saveLocal(order, updatedAt) {
    try {
      __store.setItem(KEY, JSON.stringify({
        order: normalize(order == null ? current : order),
        updatedAt: updatedAt == null ? localUpdatedAt : updatedAt
      }));
      return true;
    } catch (e) { return false; }
  }

  function sidebarLinks() {
    var nav = document.getElementById("sidebar");
    if (!nav) return [];
    return Array.prototype.filter.call(nav.querySelectorAll("a.sub"), function (a) {
      return !a.classList.contains("admin-only") && idOfHref(a.getAttribute("href"));
    });
  }
  function applySidebar(order) {
    var links = sidebarLinks();
    if (!links.length) return;
    var nav = links[0].parentNode;
    var anchor = null;
    Array.prototype.forEach.call(nav.children, function (el) {
      if (!anchor && el.classList && el.classList.contains("admin-only")) anchor = el;
    });
    var byId = {};
    links.forEach(function (a) { byId[idOfHref(a.getAttribute("href"))] = a; });
    order.forEach(function (id) {
      if (byId[id]) nav.insertBefore(byId[id], anchor);
    });
  }
  function cards() {
    var list = document.querySelector(".list");
    if (!list) return [];
    return Array.prototype.filter.call(list.querySelectorAll("a.tool"), function (a) {
      return idOfHref(a.getAttribute("href"));
    });
  }
  function applyCards(order) {
    var list = document.querySelector(".list");
    if (!list) return;
    var byId = {};
    cards().forEach(function (a) { byId[idOfHref(a.getAttribute("href"))] = a; });
    order.forEach(function (id) { if (byId[id]) list.appendChild(byId[id]); });
  }
  function applyAll(order) { applySidebar(order); applyCards(order); }

  function clearDragUi() {
    dragId = null;
    cards().forEach(function (c) { c.classList.remove("menu-dragging"); });
  }
  function cancelSorting(applyCurrent) {
    var wasSorting = sorting;
    draft = null;
    sortingOwnerUid = null;
    sortingOwnerSession = null;
    clearDragUi();
    if (setModeUi) setModeUi(false);
    else sorting = false;
    if (wasSorting && applyCurrent) applyAll(current);
  }
  function clearSyncState() {
    if (cloudUnsub) { try { cloudUnsub(); } catch (e) {} }
    cloudUnsub = null;
    cloudUid = null;
    cloudGeneration = -1;
    cloudSession = null;
    serverConfirmed = false;
    pendingPush = null;
    pendingRemote = null;
    retryCount = 0;
    snapshotRetryCount = 0;
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    if (snapshotRetryTimer) { clearTimeout(snapshotRetryTimer); snapshotRetryTimer = null; }
  }

  /* ---------- 雲端同步（登入者，users-test 向下相容新欄位） ---------- */
  function cloudRef(uid) {
    return firebase.firestore().collection("users-test").doc(uid);
  }
  function schedulePushRetry(err, captured) {
    if (isPermanentSyncError(err)) {
      reportSyncFailure("目錄排序同步失敗，請確認登入狀態或權限；本機排序已保留。", captured);
      return;
    }
    if (retryCount >= MAX_SYNC_RETRIES) {
      reportSyncFailure("目錄排序同步失敗，本機排序已保留；重新連線後將再次嘗試。", captured);
      return;
    }
    retryCount++;
    var delay = retryDelayMs(retryCount);
    var text = "目錄排序同步失敗，將於 " + Math.round(delay / 1000) + " 秒後自動重試。";
    setStatus(text, "error");
    if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。", captured);
    else reportSync("failed", text, captured);
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(function () {
      retryTimer = null;
      if (!authMatches(captured.uid, captured.generation, captured.session)) return;
      if (!pendingPush) return;
      pushCloud();
    }, delay);
  }
  function pushCloud() {
    var uid = activeUid;
    if (!isLoggedIn(uid) || pendingAuthUid != null) return false;
    var captured = {
      uid: uid,
      generation: authGeneration,
      session: activeSession,
      order: current.slice(),
      updatedAt: localUpdatedAt
    };
    pendingPush = captured;
    if (!serverConfirmed) {
      setStatus("正在等待雲端確認，目錄排序將於確認後同步。", "info");
      reportSyncing("目錄排序同步中，正在等待雲端確認…", captured);
      return false;
    }
    if (isOffline()) {
      reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。", captured);
    } else {
      reportSyncing("目錄排序同步中…", captured);
    }
    if (!window.firebase || !firebase.apps || !firebase.apps.length) {
      schedulePushRetry(new Error("firebase-not-ready"), captured);
      return false;
    }
    var result;
    try {
      result = cloudRef(uid).set({
        testMenuOrder: captured.order.slice(),
        testMenuOrderUpdatedAt: captured.updatedAt
      }, { merge: true });
    } catch (err) {
      schedulePushRetry(err, captured);
      return false;
    }
    Promise.resolve(result).then(function () {
      if (!authMatches(captured.uid, captured.generation, captured.session)) return;
      var isLatest = !pendingPush || (pendingPush.updatedAt === captured.updatedAt &&
        sameOrder(pendingPush.order, captured.order));
      if (isLatest) pendingPush = null;
      retryCount = 0;
      setStatus("");
      /* 寫入成功才更新最後成功同步時間；若已有更新的待同步修改，維持同步中。 */
      if (isLatest && !sorting) reportSynced(captured);
      else reportSyncing("目錄排序同步中…", captured);
    }).catch(function (err) {
      if (!authMatches(captured.uid, captured.generation, captured.session)) return;
      schedulePushRetry(err, captured);
    });
    return true;
  }

  function adoptRemote(remote) {
    if (!saveLocal(remote.order, remote.updatedAt)) {
      pendingRemote = remote;
      reportSyncFailure("目錄排序本機儲存失敗，雲端排序尚未套用；原有排序已保留。", remote);
      return false;
    }
    current = normalize(remote.order);
    localUpdatedAt = remote.updatedAt;
    pendingRemote = null;
    pendingPush = null;
    retryCount = 0;
    setStatus("");
    applyAll(current);
    if (!sorting) reportSynced(remote);
    return true;
  }

  function handleSnapshot(uid, generation, session, snap) {
    if (!authMatches(uid, generation, session)) return;
    var fromCache = !!(snap && snap.metadata && snap.metadata.fromCache);
    var hasPendingWrites = !!(snap && snap.metadata && snap.metadata.hasPendingWrites);
    var d = snap && snap.exists ? snap.data() : null;
    var remoteOrder = d && Array.isArray(d.testMenuOrder) ? normalize(d.testMenuOrder) : null;
    var remoteAt = d && typeof d.testMenuOrderUpdatedAt === "number" ? d.testMenuOrderUpdatedAt : 0;
    var action = decideSnapshot({
      fromCache: fromCache,
      hasPendingWrites: hasPendingWrites,
      sorting: sorting,
      localUpdatedAt: localUpdatedAt,
      remoteUpdatedAt: remoteAt,
      sameOrder: remoteOrder ? sameOrder(current, remoteOrder) : localUpdatedAt === remoteAt,
      pendingPush: !!pendingPush
    });
    if (action === "wait-server") {
      if (pendingPush) setStatus("正在等待雲端確認，目錄排序將於確認後同步。", "info");
      /* 快取快照未經伺服器確認：顯示同步中（離線則離線），不更新同步時間。 */
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
      else reportSyncing("目錄排序同步中，正在等待雲端確認…");
      return;
    }
    serverConfirmed = true;
    snapshotRetryCount = 0;
    if (action === "conflict") {
      pendingRemote = { order: remoteOrder || DEFAULT_ORDER.slice(), updatedAt: remoteAt, uid: uid, generation: generation, session: session };
      setStatus("雲端目錄排序已更新；正在編輯的草稿已保留。完成排序將以草稿為準，取消則套用雲端排序。", "warning");
      reportSync("syncing", "目錄排序同步衝突：雲端已更新，草稿已保留；完成以草稿為準，取消套用雲端。");
      return;
    }
    if (action === "adopt-remote") {
      adoptRemote({ order: remoteOrder || DEFAULT_ORDER.slice(), updatedAt: remoteAt, uid: uid, generation: generation, session: session });
      return;
    }
    if (action === "push-local") {
      pendingRemote = null;
      if (sorting) {
        pendingPush = { uid: uid, generation: generation, session: session, order: current.slice(), updatedAt: localUpdatedAt };
        reportSyncing("目錄排序同步中…");
        return;
      }
      pushCloud();
      return;
    }
    pendingRemote = null;
    if (pendingPush && pendingPush.updatedAt === localUpdatedAt && sameOrder(pendingPush.order, current)) {
      pendingPush = null;
      retryCount = 0;
      setStatus("");
    }
    /* 伺服器確認雲端與本機一致：已同步並更新最後成功同步時間（編輯中不標）。 */
    if (syncMarkForSnapshot(action, sorting) === "synced") reportSynced();
  }
  function handleSnapshotError(uid, generation, session, err) {
    if (!authMatches(uid, generation, session)) return;
    serverConfirmed = false;
    cloudUnsub = null;
    cloudUid = null;
    cloudGeneration = -1;
    cloudSession = null;
    var captured = { uid: uid, generation: generation, session: session };
    if (isPermanentSyncError(err)) {
      reportSyncFailure("目錄排序同步失敗，請確認登入狀態或權限；本機排序已保留。", captured);
      return;
    }
    if (snapshotRetryCount >= MAX_SYNC_RETRIES) {
      reportSyncFailure("目錄排序同步失敗，本機排序已保留；重新連線後將再次嘗試。", captured);
      return;
    }
    snapshotRetryCount++;
    var delay = retryDelayMs(snapshotRetryCount);
    var text = "目錄排序同步失敗，將於 " + Math.round(delay / 1000) + " 秒後自動重試。";
    setStatus(text, "error");
    if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。", captured);
    else reportSync("failed", text, captured);
    if (snapshotRetryTimer) clearTimeout(snapshotRetryTimer);
    snapshotRetryTimer = setTimeout(function () {
      snapshotRetryTimer = null;
      if (!authMatches(uid, generation, session)) return;
      subscribeCloud();
    }, delay);
  }
  function subscribeCloud(force) {
    if (!isLoggedIn(activeUid) || pendingAuthUid != null) return;
    if (!window.firebase || !firebase.apps || !firebase.apps.length) return;
    if (!force && cloudUnsub && cloudUid === activeUid && cloudGeneration === authGeneration &&
        Number(cloudSession) === Number(activeSession)) return;
    if (cloudUnsub) { try { cloudUnsub(); } catch (e) {} cloudUnsub = null; }
    var uid = activeUid, generation = authGeneration, session = activeSession;
    if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
    else reportSyncing("目錄排序同步中，正在等待雲端確認…");
    cloudUid = uid;
    cloudGeneration = generation;
    cloudSession = session;
    serverConfirmed = false;
    try {
      cloudUnsub = cloudRef(uid).onSnapshot(
        { includeMetadataChanges: true },
        function (snap) { handleSnapshot(uid, generation, session, snap); },
        function (err) { handleSnapshotError(uid, generation, session, err); }
      );
    } catch (err) {
      handleSnapshotError(uid, generation, session, err);
    }
  }
  function watchCloud() {
    if (authListenerReady) { subscribeCloud(); return; }
    if (!window.firebase || !firebase.apps || !firebase.apps.length) { setTimeout(watchCloud, 500); return; }
    authListenerReady = true;
    firebase.auth().onAuthStateChanged(function (user) {
      var uid = user ? user.uid : "guest";
      if (uid === activeUid) {
        pendingAuthUid = null;
        subscribeCloud();
        return;
      }
      /* Firebase 先於本機命名空間切換事件到達：立即取消原帳號編輯與同步，
         但不載入/訂閱新帳號，避免把新帳號資料寫入舊命名空間。 */
      authGeneration++;
      clearSyncState();
      cancelSorting(false);
      pendingAuthUid = uid;
      setStatus("帳號切換中…", "info");
    });
  }

  function handleAuthEvent(detail) {
    if (!detail || !detail.uid) return;
    var nextUid = detail.uid;
    var nextSession = detail.session == null ? null : Number(detail.session);
    var kind = classifyAuthChange(activeUid, activeSession, nextUid, nextSession);
    if (kind === "same") {
      pendingAuthUid = null;
      subscribeCloud();
      return;
    }
    if (kind === "session-only") {
      activeSession = nextSession;
      if (sorting && sortingOwnerUid === activeUid) sortingOwnerSession = nextSession;
      pendingAuthUid = null;
      subscribeCloud();
      return;
    }
    authGeneration++;
    clearSyncState();
    cancelSorting(false);
    activeUid = nextUid;
    if (nextSession != null) activeSession = nextSession;
    pendingAuthUid = null;
    loadLocal();
    applyAll(current);
    setStatus("");
    if (isLoggedIn(activeUid)) {
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
      else reportSyncing("目錄排序同步中，正在等待雲端確認…");
    } else {
      reportSync("hidden", "未登入");
    }
    subscribeCloud();
  }

  /* ---------- 首頁排序模式 ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function buildToolbar() {
    var list = document.querySelector(".list");
    if (!list || document.getElementById("menu-order-bar")) return;
    var bar = el("div", "menu-order-bar");
    bar.id = "menu-order-bar";
    var start = el("button", "menu-order-btn", "自訂排序");
    start.type = "button"; start.id = "menu-order-start";
    var done = el("button", "menu-order-btn menu-order-done", "完成排序");
    done.type = "button"; done.id = "menu-order-done"; done.hidden = true;
    var cancel = el("button", "menu-order-btn", "取消");
    cancel.type = "button"; cancel.id = "menu-order-cancel"; cancel.hidden = true;
    var reset = el("button", "menu-order-btn", "恢復預設順序");
    reset.type = "button"; reset.id = "menu-order-reset"; reset.hidden = true;
    statusEl = el("div", "menu-order-status");
    statusEl.id = "menu-order-status";
    statusEl.hidden = true;
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    bar.appendChild(start); bar.appendChild(done); bar.appendChild(cancel); bar.appendChild(reset);
    bar.appendChild(statusEl);
    list.parentNode.insertBefore(bar, list);

    function setMode(on) {
      sorting = on;
      start.hidden = on; done.hidden = !on; cancel.hidden = !on; reset.hidden = !on;
      document.body.classList.toggle("menu-sorting", on);
      cards().forEach(function (card) {
        card.draggable = on;
        var ctl = card.querySelector(".menu-order-ctl");
        if (on && !ctl) {
          ctl = el("span", "menu-order-ctl");
          var up = el("button", "menu-order-move", "↑");
          up.type = "button"; up.setAttribute("aria-label", "上移");
          var down = el("button", "menu-order-move", "↓");
          down.type = "button"; down.setAttribute("aria-label", "下移");
          up.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            if (!sorting || !draft) return;
            draft = move(draft, idOfHref(card.getAttribute("href")), -1);
            applyCards(draft);
          });
          down.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            if (!sorting || !draft) return;
            draft = move(draft, idOfHref(card.getAttribute("href")), 1);
            applyCards(draft);
          });
          ctl.appendChild(up); ctl.appendChild(down);
          card.appendChild(ctl);
        }
        if (ctl) ctl.hidden = !on;
      });
      if (!on) clearDragUi();
    }
    setModeUi = setMode;

    start.addEventListener("click", function () {
      if (pendingAuthUid != null) {
        setStatus("帳號切換中，請稍候再調整排序。", "warning");
        return;
      }
      draft = current.slice();
      sortingOwnerUid = activeUid;
      sortingOwnerSession = activeSession;
      setStatus("");
      setMode(true);
    });
    cancel.addEventListener("click", function () {
      var remote = pendingRemote;
      draft = null;
      sortingOwnerUid = null;
      sortingOwnerSession = null;
      clearDragUi();
      setMode(false);
      if (remote && authMatches(remote.uid, remote.generation, remote.session)) {
        if (!adoptRemote(remote)) applyAll(current);
        return;
      }
      pendingRemote = null;
      setStatus("");
      applyAll(current);
      /* v19：取消不得標已同步或更新同步時間；離線顯示離線，
         待推送/未確認顯示同步中，已確認且無待推送不更動圖示。 */
      if (isLoggedIn(activeUid)) {
        var mark = cancelSyncMark({ offline: isOffline(), pendingPush: !!pendingPush, serverConfirmed: serverConfirmed });
        if (mark === "offline") reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
        else if (pendingPush) pushCloud();
        else if (mark === "syncing") reportSyncing("目錄排序同步中，正在等待雲端確認…");
      }
    });
    reset.addEventListener("click", function () {
      if (!sorting) return;
      draft = DEFAULT_ORDER.slice();
      applyCards(draft);
    });
    done.addEventListener("click", function () {
      if (!sorting || sortingOwnerUid !== activeUid ||
          Number(sortingOwnerSession) !== Number(activeSession) || pendingAuthUid != null) {
        cancelSorting(true);
        setStatus("帳號已切換，原排序草稿已取消，未寫入新帳號。", "error");
        return;
      }
      var candidate = normalize(draft || current);
      var candidateAt = Math.max(Date.now(), localUpdatedAt + 1,
        pendingRemote ? pendingRemote.updatedAt + 1 : 0);
      if (!saveLocal(candidate, candidateAt)) {
        /* 保留排序模式與草稿，讓使用者重試或取消；不結束、不推送、不顯示成功。 */
        applyCards(candidate);
        setStatus("目錄排序本機儲存失敗，草稿已保留；請釋放可用空間後再按完成排序，或取消。", "error");
        reportSync("failed", "目錄排序本機儲存失敗，尚未同步；草稿已保留。");
        if (window.__saveError) {
          window.__saveError("目錄排序本機儲存失敗，資料未保存，草稿已保留。請保留目前頁面，不要清除本站資料。");
        }
        return;
      }
      current = candidate;
      localUpdatedAt = candidateAt;
      draft = null;
      sortingOwnerUid = null;
      sortingOwnerSession = null;
      pendingRemote = null;
      clearDragUi();
      setMode(false);
      setStatus("");
      applyAll(current);
      if (isLoggedIn(activeUid)) {
        pendingPush = {
          uid: activeUid, generation: authGeneration, session: activeSession,
          order: current.slice(), updatedAt: localUpdatedAt
        };
        pushCloud();
      }
    });

    list.addEventListener("click", function (e) {
      if (sorting) e.preventDefault();
    });
    list.addEventListener("dragstart", function (e) {
      var card = e.target.closest ? e.target.closest("a.tool") : null;
      if (!sorting || !card || !draft) return;
      dragId = idOfHref(card.getAttribute("href"));
      if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", dragId); } catch (err) {} }
      card.classList.add("menu-dragging");
    });
    list.addEventListener("dragend", function () {
      clearDragUi();
    });
    list.addEventListener("dragover", function (e) {
      if (!sorting || !dragId || !draft) return;
      var card = e.target.closest ? e.target.closest("a.tool") : null;
      if (!card) return;
      e.preventDefault();
      var overId = idOfHref(card.getAttribute("href"));
      if (!overId || overId === dragId) return;
      var from = draft.indexOf(dragId), to = draft.indexOf(overId);
      if (from < 0 || to < 0) return;
      draft.splice(from, 1);
      draft.splice(to, 0, dragId);
      applyCards(draft);
    });
    list.addEventListener("drop", function (e) { if (sorting) e.preventDefault(); });
  }

  function init() {
    loadLocal();
    applySidebar(current);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        applyAll(current);
        buildToolbar();
      });
    } else {
      applyAll(current);
      buildToolbar();
    }
    document.addEventListener("test-auth-changed", function (e) {
      handleAuthEvent(e && e.detail);
    });
    window.addEventListener("offline", function () {
      serverConfirmed = false; /* v19：斷線後先前確認失效，重連須重新確認 */
      if (!isLoggedIn(activeUid) || pendingAuthUid != null) return;
      reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
    });
    window.addEventListener("online", function () {
      if (!isLoggedIn(activeUid) || pendingAuthUid != null) return;
      retryCount = 0;
      snapshotRetryCount = 0;
      reportSyncing("目錄排序同步中…");
      if (pendingPush && serverConfirmed) pushCloud();
      else subscribeCloud(true); /* 重新連線強制重新訂閱，取得伺服器確認快照後才標已同步 */
    });
    if (isLoggedIn(activeUid)) {
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
      else reportSyncing("目錄排序同步中，正在等待雲端確認…");
    }
    watchCloud();
  }
  init();
})();

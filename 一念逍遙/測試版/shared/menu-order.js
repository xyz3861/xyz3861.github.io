/* 目錄／管理員自訂排序：卡片與側欄順序一致（v39 B-032 兩組獨立）。
   calc 組：四計算機，本機鍵 shuaguai.menuOrder.v1 {order,updatedAt}（v38 格式不變），
     雲端 users-test 欄位 testMenuOrder / testMenuOrderUpdatedAt。
   admin 組：公告設定→問題回報管理→更新日誌管理（預設），本機獨立鍵
     shuaguai.menuOrder.testAdmin.v1，雲端 testAdminMenuOrder / testAdminMenuOrderUpdatedAt；
     僅管理員可操作。兩組獨立 draft/pendingPush/pendingRemote/衝突狀態，
     完成只 merge 寫入該組欄位、只寫該組本機鍵，互不覆蓋（規劃第 17/18/19/22.3 節）。
   拖曳：把手（touch-action 僅把手）＋Pointer Events 滑鼠/觸控、邊緣捲動、
     中斷（pointercancel/失焦/切分頁/Esc）還原本次拖曳前並保留排序模式；
     ↑↓ 按鈕為鍵盤/無障礙替代，控制元件為卡片兄弟元素（不巢狀於 <a>）。
   沿用 v16–v19 語意：帳號切換取消編輯、伺服器快照確認後才回寫、編輯衝突保留草稿
   （完成用本機、取消用雲端）、恢復預設免確認且完成才存、取消不標已同步、
   同步失敗有限重試、本機儲存失敗保留草稿、首頁雲端圖示串接（calc 組）。 */
(function () {
  "use strict";
  var DEFAULT_ORDER = ["shuaguai", "wanyaoguo", "xinghen", "chongwu"];
  var ADMIN_DEFAULT_ORDER = ["announcement", "feedback", "changelog-admin"];
  var HREF_ID = [
    ["刷怪計算機", "shuaguai"],
    ["萬妖果計算機", "wanyaoguo"],
    ["星痕計算機", "xinghen"],
    ["寵物計算機", "chongwu"]
  ];
  var ADMIN_HREF_ID = [
    ["更新日誌管理", "changelog-admin"],
    ["接收的回饋", "feedback"],
    ["問題回報管理", "feedback"],
    ["公告設定", "announcement"]
  ];
  var GROUPS = {
    calc: {
      ids: DEFAULT_ORDER, key: "shuaguai.menuOrder.v1", label: "目錄",
      cloudOrder: "testMenuOrder", cloudAt: "testMenuOrderUpdatedAt"
    },
    admin: {
      ids: ADMIN_DEFAULT_ORDER, key: "shuaguai.menuOrder.testAdmin.v1", label: "管理員",
      cloudOrder: "testAdminMenuOrder", cloudAt: "testAdminMenuOrderUpdatedAt"
    }
  };
  var MAX_SYNC_RETRIES = 5;
  var OWNER_EMAIL = "jerry10655156@gmail.com";

  function normalize(order, known) {
    var base = known && known.length ? known.slice() : DEFAULT_ORDER.slice();
    var out = [], seen = {};
    (Array.isArray(order) ? order : []).forEach(function (id) {
      if (base.indexOf(id) >= 0 && !seen[id]) { seen[id] = 1; out.push(id); }
    });
    base.forEach(function (id) { if (!seen[id]) out.push(id); });
    return out;
  }
  function normalizeGroup(order, group) {
    var g = GROUPS[group];
    return normalize(order, g ? g.ids : DEFAULT_ORDER);
  }
  function move(order, id, dir) {
    var arr = order.slice(), i = arr.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= arr.length) return arr;
    arr[i] = arr[j]; arr[j] = id;
    return arr;
  }
  function idFromTable(href, table) {
    var h = decodeURIComponent(String(href || ""));
    for (var i = 0; i < table.length; i++) {
      if (h.indexOf(table[i][0]) >= 0) return table[i][1];
    }
    return null;
  }
  function idOfHref(href) { return idFromTable(href, HREF_ID); }
  function adminIdOfHref(href) { return idFromTable(href, ADMIN_HREF_ID); }
  function groupIdOfHref(href, group) {
    return group === "admin" ? adminIdOfHref(href) : idOfHref(href);
  }
  /* 卡片/側欄連結 id：data-order-id 優先（須屬該組），否則由 href 推導；
     跨組/未知/已移除 id 一律 null，不得由舊資料帶出。 */
  function idOfCard(dataOrderId, href, group) {
    var g = GROUPS[group];
    if (!g) return null;
    if (dataOrderId) return g.ids.indexOf(dataOrderId) >= 0 ? dataOrderId : null;
    return groupIdOfHref(href, group);
  }
  function sameOrder(a, b, known) {
    a = normalize(a, known); b = normalize(b, known);
    return a.length === b.length && a.every(function (id, i) { return id === b[i]; });
  }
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
  function syncMarkForSnapshot(action, sorting) {
    if (sorting) return null;
    if (action === "none" || action === "adopt-remote") return "synced";
    if (action === "wait-server" || action === "push-local" || action === "conflict") return "syncing";
    return null;
  }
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
    ADMIN_DEFAULT_ORDER: ADMIN_DEFAULT_ORDER,
    GROUPS: GROUPS,
    normalize: normalize,
    normalizeGroup: normalizeGroup,
    move: move,
    idOfHref: idOfHref,
    adminIdOfHref: adminIdOfHref,
    groupIdOfHref: groupIdOfHref,
    idOfCard: idOfCard,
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

  /* 全域 Esc 逐層管理（與 custom-select.js 相同冪等實作） */
  function ensureEscLayers() {
    if (window.__escLayers && window.__escLayers.__installed) return window.__escLayers;
    var layers = (window.__escLayers && window.__escLayers.layers) || [];
    function pick() {
      var best = null;
      layers.forEach(function (l) {
        if (l && typeof l.isOpen === "function" && l.isOpen() &&
            (!best || (Number(l.priority) || 0) > (Number(best.priority) || 0))) best = l;
      });
      return best;
    }
    var mgr = {
      __installed: true, layers: layers,
      PRIORITY: { drag: 40, dropdown: 30, modal: 20, sidebar: 10 },
      register: function (name, priority, isOpen, close) {
        mgr.unregister(name);
        layers.push({ name: name, priority: priority, isOpen: isOpen, close: close });
        return mgr;
      },
      unregister: function (name) {
        for (var i = layers.length - 1; i >= 0; i--) if (layers[i].name === name) layers.splice(i, 1);
        return mgr;
      },
      handle: function (e) {
        var top = pick();
        if (top && (Number(top.priority) || 0) > 20) {
          e.preventDefault(); e.stopPropagation(); top.close(); return true;
        }
        var modalEl = document.querySelector("[data-esc-modal]:not([hidden])");
        if (modalEl) {
          e.preventDefault(); e.stopPropagation();
          var sel = modalEl.getAttribute("data-esc-close");
          var btn = sel ? modalEl.querySelector(sel) : null;
          if (btn) btn.click();
          else if (top && (Number(top.priority) || 0) === 20) top.close();
          else modalEl.hidden = true;
          return true;
        }
        if (top && (Number(top.priority) || 0) === 20) {
          e.preventDefault(); e.stopPropagation(); top.close(); return true;
        }
        var pr = document.getElementById("pr-panel");
        if (pr && !pr.hidden) return true;
        if (top) { e.preventDefault(); e.stopPropagation(); top.close(); return true; }
        return false;
      }
    };
    window.__escLayers = mgr;
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !e.isComposing) mgr.handle(e);
    }, true);
    return mgr;
  }
  var esc = ensureEscLayers();

  function makeGroupState(name) {
    return {
      name: name, def: GROUPS[name],
      current: GROUPS[name].ids.slice(), localUpdatedAt: 0,
      sorting: false, draft: null,
      sortingOwnerUid: null, sortingOwnerSession: null,
      pendingPush: null, pendingRemote: null,
      retryCount: 0, retryTimer: null
    };
  }
  var G = { calc: makeGroupState("calc"), admin: makeGroupState("admin") };
  var pageGroup = null; /* 本頁可排序組別（目錄 calc／管理員頁 admin／其餘 null） */

  var activeUid = window.__authUid || "guest";
  var activeSession = Number(window.__authSessionVersion) || 0;
  var pendingAuthUid = null;
  var authGeneration = 0;

  var cloudUnsub = null, cloudUid = null, cloudGeneration = -1, cloudSession = null;
  var serverConfirmed = false;
  var snapshotRetryTimer = null, snapshotRetryCount = 0;
  var authListenerReady = false;

  var setModeUi = null;
  var statusEl = null;
  var barEl = null;

  function isLoggedIn(uid) { return !!uid && uid !== "guest"; }
  function authMatches(uid, generation, session) {
    return uid === activeUid && generation === authGeneration &&
      (session == null || Number(session) === Number(activeSession)) &&
      pendingAuthUid == null;
  }
  function isAdmin() {
    try {
      var cached = window.__store && __store.getItem("shuaguai.authEmail.v1");
      if (cached === OWNER_EMAIL) return true;
    } catch (e) {}
    try {
      var u = window.firebase && firebase.apps && firebase.apps.length &&
        firebase.auth && firebase.auth().currentUser;
      if (u && u.email === OWNER_EMAIL) return true;
    } catch (e) {}
    var link = document.querySelector("#sidebar a.admin-only:not([hidden])");
    return !!link;
  }
  function isHomePage() {
    try {
      var path = decodeURIComponent(window.location.pathname || "");
      return path.indexOf("計算機") < 0 && path.indexOf("管理員") < 0;
    } catch (e) { return false; }
  }
  function reportSync(state, text, captured) {
    if (!isHomePage() || !window.__syncStatus) return;
    if (state === "hidden") { window.__syncStatus(text || "未登入", "hidden", activeUid); return; }
    if (!isLoggedIn(activeUid) || pendingAuthUid != null) return;
    if (captured && !authMatches(captured.uid, captured.generation, captured.session)) return;
    window.__syncStatus(text, state, activeUid);
  }
  function reportSyncing(text, captured) { reportSync("syncing", text || "目錄排序同步中…", captured); }
  function reportSynced(captured) { reportSync("synced", "目錄排序已同步", captured); }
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
  function reportSyncFailure(group, text, captured) {
    if (group.name === pageGroup) setStatus(text, "error");
    if (group.name === "calc") {
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。", captured);
      else reportSync("failed", text, captured);
    }
    if (window.__saveError) window.__saveError(text);
  }

  function loadLocal(group) {
    try {
      var raw = window.__store && __store.getItem(group.def.key);
      var d = raw ? JSON.parse(raw) : null;
      if (d && Array.isArray(d.order)) {
        group.current = normalize(d.order, group.def.ids);
        group.localUpdatedAt = Number(d.updatedAt) || 0;
        return;
      }
    } catch (e) {}
    group.current = group.def.ids.slice();
    group.localUpdatedAt = 0;
  }
  function saveLocal(group, order, updatedAt) {
    try {
      __store.setItem(group.def.key, JSON.stringify({
        order: normalize(order == null ? group.current : order, group.def.ids),
        updatedAt: updatedAt == null ? group.localUpdatedAt : updatedAt
      }));
      return true;
    } catch (e) { return false; }
  }

  /* ---------- DOM：側欄與卡片（僅同組容器內重排） ---------- */
  function sidebarLinks(group) {
    var nav = document.getElementById("sidebar");
    if (!nav) return [];
    return Array.prototype.filter.call(nav.querySelectorAll("a.sub"), function (a) {
      return !!idOfCard(a.getAttribute("data-order-id"), a.getAttribute("href"), group.name);
    });
  }
  function applySidebar(group, order) {
    var links = sidebarLinks(group);
    if (!links.length) return;
    var nav = links[0].parentNode;
    var anchor = null;
    if (group.name === "calc") {
      anchor = nav.querySelector(".side-sep") || nav.querySelector("a.return-formal");
      if (!anchor) {
        Array.prototype.forEach.call(nav.children, function (el) {
          if (!anchor && el.classList && el.classList.contains("admin-only")) anchor = el;
        });
      }
    } else {
      anchor = document.getElementById("side-email") || nav.querySelector(".btn-theme");
    }
    var byId = {};
    links.forEach(function (a) {
      byId[idOfCard(a.getAttribute("data-order-id"), a.getAttribute("href"), group.name)] = a;
    });
    order.forEach(function (id) { if (byId[id]) nav.insertBefore(byId[id], anchor); });
  }
  function cardEls(group) {
    var list = document.querySelector(".list");
    if (!list) return [];
    return Array.prototype.filter.call(list.querySelectorAll("a.tool"), function (a) {
      return !!idOfCard(a.getAttribute("data-order-id"), a.getAttribute("href"), group.name);
    });
  }
  function itemOf(card) {
    return card.parentNode && card.parentNode.classList &&
      card.parentNode.classList.contains("menu-order-item") ? card.parentNode : card;
  }
  function applyCards(group, order) {
    var list = document.querySelector(".list");
    if (!list) return;
    var byId = {}, items = [];
    cardEls(group).forEach(function (a) {
      var id = idOfCard(a.getAttribute("data-order-id"), a.getAttribute("href"), group.name);
      byId[id] = itemOf(a);
      items.push(itemOf(a));
    });
    if (!items.length) return;
    /* 錨點：同組項目之後第一個非同組子元素，非同組卡片不被擠移 */
    var anchor = null, seen = false;
    Array.prototype.forEach.call(list.children, function (el) {
      if (items.indexOf(el) >= 0) { seen = true; return; }
      if (seen && !anchor) anchor = el;
    });
    order.forEach(function (id) { if (byId[id]) list.insertBefore(byId[id], anchor); });
  }
  function applyAll(group, order) { applySidebar(group, order); applyCards(group, order); }
  function applyBoth() {
    ["calc", "admin"].forEach(function (n) { applyAll(G[n], G[n].sorting && G[n].draft ? G[n].draft : G[n].current); });
  }

  /* ---------- 拖曳（Pointer Events） ---------- */
  var drag = null; /* {group,id,item,pointerId,startX,startY,active,before,handle} */
  var suppressClickUntil = 0;
  var edgeTimer = null;
  function clearDragUi() {
    document.querySelectorAll(".menu-dragging,.menu-drop-target").forEach(function (el) {
      el.classList.remove("menu-dragging", "menu-drop-target");
    });
    if (edgeTimer) { clearInterval(edgeTimer); edgeTimer = null; }
  }
  function endDrag(restore) {
    if (!drag) return;
    var d = drag;
    drag = null;
    clearDragUi();
    document.body.classList.remove("menu-dragging-active");
    if (restore && d.active && d.group.sorting) {
      d.group.draft = d.before.slice();
      applyCards(d.group, d.group.draft);
    }
    if (d.active) suppressClickUntil = Date.now() + 350;
  }
  function cancelDrag() { endDrag(true); }
  esc.register("menu-order-drag", 40,
    function () { return !!(drag && drag.active); },
    function () { cancelDrag(); });
  window.addEventListener("blur", cancelDrag);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) cancelDrag();
  });

  function onHandlePointerDown(group, card, handle, e) {
    if (!group.sorting || !group.draft) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    drag = {
      group: group,
      id: idOfCard(card.getAttribute("data-order-id"), card.getAttribute("href"), group.name),
      item: itemOf(card), handle: handle, pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, active: false,
      before: group.draft.slice()
    };
    try { handle.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onHandlePointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < 6) return;
      drag.active = true;
      drag.item.classList.add("menu-dragging");
      document.body.classList.add("menu-dragging-active");
    }
    e.preventDefault();
    /* 邊緣捲動 */
    var edge = 64, dir = e.clientY < edge ? -1 : (e.clientY > window.innerHeight - edge ? 1 : 0);
    if (dir && !edgeTimer) {
      edgeTimer = setInterval(function () { window.scrollBy(0, dir * 14); }, 16);
    } else if (!dir && edgeTimer) { clearInterval(edgeTimer); edgeTimer = null; }
    /* 落點：以同組項目中點判定插入位置 */
    var group = drag.group;
    var items = cardEls(group).map(itemOf);
    var targetIdx = items.length - 1;
    for (var i = 0; i < items.length; i++) {
      var r = items[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) { targetIdx = i; break; }
    }
    items.forEach(function (it, i) {
      it.classList.toggle("menu-drop-target", i === targetIdx && it !== drag.item);
    });
    var from = group.draft.indexOf(drag.id);
    if (from < 0 || from === targetIdx) return;
    group.draft.splice(from, 1);
    group.draft.splice(targetIdx, 0, drag.id);
    applyCards(group, group.draft);
    drag.item.classList.add("menu-dragging");
  }
  function onHandlePointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    endDrag(false);
  }
  function onHandlePointerCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    endDrag(true);
  }

  function cancelSorting(group, applyCurrent) {
    var wasSorting = group.sorting;
    if (drag && drag.group === group) endDrag(true);
    group.draft = null;
    group.sortingOwnerUid = null;
    group.sortingOwnerSession = null;
    if (group.name === pageGroup && setModeUi) setModeUi(false);
    else group.sorting = false;
    if (wasSorting && applyCurrent) applyAll(group, group.current);
  }
  function cancelAllSorting(applyCurrent) {
    cancelSorting(G.calc, applyCurrent);
    cancelSorting(G.admin, applyCurrent);
  }
  function clearSyncState() {
    if (cloudUnsub) { try { cloudUnsub(); } catch (e) {} }
    cloudUnsub = null;
    cloudUid = null;
    cloudGeneration = -1;
    cloudSession = null;
    serverConfirmed = false;
    ["calc", "admin"].forEach(function (n) {
      var g = G[n];
      g.pendingPush = null;
      g.pendingRemote = null;
      g.retryCount = 0;
      if (g.retryTimer) { clearTimeout(g.retryTimer); g.retryTimer = null; }
    });
    snapshotRetryCount = 0;
    if (snapshotRetryTimer) { clearTimeout(snapshotRetryTimer); snapshotRetryTimer = null; }
  }

  /* ---------- 雲端同步（users-test，兩組欄位分開 merge） ---------- */
  function cloudRef(uid) {
    return firebase.firestore().collection("users-test").doc(uid);
  }
  function schedulePushRetry(group, err, captured) {
    var label = group.def.label;
    if (isPermanentSyncError(err)) {
      reportSyncFailure(group, label + "排序同步失敗，請確認登入狀態或權限；本機排序已保留。", captured);
      return;
    }
    if (group.retryCount >= MAX_SYNC_RETRIES) {
      reportSyncFailure(group, label + "排序同步失敗，本機排序已保留；重新連線後將再次嘗試。", captured);
      return;
    }
    group.retryCount++;
    var delay = retryDelayMs(group.retryCount);
    var text = label + "排序同步失敗，將於 " + Math.round(delay / 1000) + " 秒後自動重試。";
    if (group.name === pageGroup) setStatus(text, "error");
    if (group.name === "calc") {
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。", captured);
      else reportSync("failed", text, captured);
    }
    if (group.retryTimer) clearTimeout(group.retryTimer);
    group.retryTimer = setTimeout(function () {
      group.retryTimer = null;
      if (!authMatches(captured.uid, captured.generation, captured.session)) return;
      if (!group.pendingPush) return;
      pushCloud(group);
    }, delay);
  }
  function pushCloud(group) {
    var uid = activeUid;
    if (!isLoggedIn(uid) || pendingAuthUid != null) return false;
    if (group.name === "admin" && !isAdmin()) return false;
    var captured = {
      uid: uid, generation: authGeneration, session: activeSession,
      order: group.current.slice(), updatedAt: group.localUpdatedAt
    };
    group.pendingPush = captured;
    if (!serverConfirmed) {
      if (group.name === pageGroup) setStatus("正在等待雲端確認，" + group.def.label + "排序將於確認後同步。", "info");
      if (group.name === "calc") reportSyncing("目錄排序同步中，正在等待雲端確認…", captured);
      return false;
    }
    if (group.name === "calc") {
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。", captured);
      else reportSyncing("目錄排序同步中…", captured);
    }
    if (!window.firebase || !firebase.apps || !firebase.apps.length) {
      schedulePushRetry(group, new Error("firebase-not-ready"), captured);
      return false;
    }
    var payload = {};
    payload[group.def.cloudOrder] = captured.order.slice();
    payload[group.def.cloudAt] = captured.updatedAt;
    var result;
    try {
      result = cloudRef(uid).set(payload, { merge: true });
    } catch (err) {
      schedulePushRetry(group, err, captured);
      return false;
    }
    Promise.resolve(result).then(function () {
      if (!authMatches(captured.uid, captured.generation, captured.session)) return;
      var isLatest = !group.pendingPush || (group.pendingPush.updatedAt === captured.updatedAt &&
        sameOrder(group.pendingPush.order, captured.order, group.def.ids));
      if (isLatest) group.pendingPush = null;
      group.retryCount = 0;
      if (group.name === pageGroup) setStatus("");
      if (group.name === "calc") {
        if (isLatest && !group.sorting) reportSynced(captured);
        else reportSyncing("目錄排序同步中…", captured);
      }
    }).catch(function (err) {
      if (!authMatches(captured.uid, captured.generation, captured.session)) return;
      schedulePushRetry(group, err, captured);
    });
    return true;
  }

  function adoptRemote(group, remote) {
    if (!saveLocal(group, remote.order, remote.updatedAt)) {
      group.pendingRemote = remote;
      reportSyncFailure(group, group.def.label + "排序本機儲存失敗，雲端排序尚未套用；原有排序已保留。", remote);
      return false;
    }
    group.current = normalize(remote.order, group.def.ids);
    group.localUpdatedAt = remote.updatedAt;
    group.pendingRemote = null;
    group.pendingPush = null;
    group.retryCount = 0;
    if (group.name === pageGroup) setStatus("");
    applyAll(group, group.current);
    if (group.name === "calc" && !group.sorting) reportSynced(remote);
    return true;
  }

  function handleGroupSnapshot(group, uid, generation, session, d) {
    var remoteOrder = d && Array.isArray(d[group.def.cloudOrder])
      ? normalize(d[group.def.cloudOrder], group.def.ids) : null;
    var remoteAt = d && typeof d[group.def.cloudAt] === "number" ? d[group.def.cloudAt] : 0;
    var action = decideSnapshot({
      fromCache: false, hasPendingWrites: false,
      sorting: group.sorting,
      localUpdatedAt: group.localUpdatedAt,
      remoteUpdatedAt: remoteAt,
      sameOrder: remoteOrder ? sameOrder(group.current, remoteOrder, group.def.ids)
        : group.localUpdatedAt === remoteAt,
      pendingPush: !!group.pendingPush
    });
    if (action === "conflict") {
      group.pendingRemote = {
        order: remoteOrder || group.def.ids.slice(), updatedAt: remoteAt,
        uid: uid, generation: generation, session: session
      };
      if (group.name === pageGroup) {
        setStatus("雲端" + group.def.label + "排序已更新；正在編輯的草稿已保留。完成排序將以草稿為準，取消則套用雲端排序。", "warning");
      }
      if (group.name === "calc") {
        reportSync("syncing", "目錄排序同步衝突：雲端已更新，草稿已保留；完成以草稿為準，取消套用雲端。");
      }
      return action;
    }
    if (action === "adopt-remote") {
      adoptRemote(group, {
        order: remoteOrder || group.def.ids.slice(), updatedAt: remoteAt,
        uid: uid, generation: generation, session: session
      });
      return action;
    }
    if (action === "push-local") {
      group.pendingRemote = null;
      if (group.sorting) {
        group.pendingPush = {
          uid: uid, generation: generation, session: session,
          order: group.current.slice(), updatedAt: group.localUpdatedAt
        };
        if (group.name === "calc") reportSyncing("目錄排序同步中…");
        return action;
      }
      pushCloud(group);
      return action;
    }
    group.pendingRemote = null;
    if (group.pendingPush && group.pendingPush.updatedAt === group.localUpdatedAt &&
        sameOrder(group.pendingPush.order, group.current, group.def.ids)) {
      group.pendingPush = null;
      group.retryCount = 0;
      if (group.name === pageGroup) setStatus("");
    }
    if (group.name === "calc" && syncMarkForSnapshot(action, group.sorting) === "synced") reportSynced();
    return action;
  }

  function handleSnapshot(uid, generation, session, snap) {
    if (!authMatches(uid, generation, session)) return;
    var fromCache = !!(snap && snap.metadata && snap.metadata.fromCache);
    var hasPendingWrites = !!(snap && snap.metadata && snap.metadata.hasPendingWrites);
    if (fromCache || hasPendingWrites) {
      var anyPending = G.calc.pendingPush || G.admin.pendingPush;
      if (anyPending && pageGroup) {
        setStatus("正在等待雲端確認，" + G[pageGroup].def.label + "排序將於確認後同步。", "info");
      }
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
      else reportSyncing("目錄排序同步中，正在等待雲端確認…");
      return;
    }
    serverConfirmed = true;
    snapshotRetryCount = 0;
    var d = snap && snap.exists ? snap.data() : null;
    handleGroupSnapshot(G.calc, uid, generation, session, d);
    handleGroupSnapshot(G.admin, uid, generation, session, d);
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
      reportSyncFailure(G.calc, "目錄排序同步失敗，請確認登入狀態或權限；本機排序已保留。", captured);
      return;
    }
    if (snapshotRetryCount >= MAX_SYNC_RETRIES) {
      reportSyncFailure(G.calc, "目錄排序同步失敗，本機排序已保留；重新連線後將再次嘗試。", captured);
      return;
    }
    snapshotRetryCount++;
    var delay = retryDelayMs(snapshotRetryCount);
    var text = "目錄排序同步失敗，將於 " + Math.round(delay / 1000) + " 秒後自動重試。";
    if (pageGroup === "calc") setStatus(text, "error");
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
      refreshToolbarVisibility();
      var uid = user ? user.uid : "guest";
      if (uid === activeUid) {
        pendingAuthUid = null;
        subscribeCloud();
        return;
      }
      authGeneration++;
      clearSyncState();
      cancelAllSorting(false);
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
      refreshToolbarVisibility();
      return;
    }
    if (kind === "session-only") {
      activeSession = nextSession;
      ["calc", "admin"].forEach(function (n) {
        if (G[n].sorting && G[n].sortingOwnerUid === activeUid) G[n].sortingOwnerSession = nextSession;
      });
      pendingAuthUid = null;
      subscribeCloud();
      return;
    }
    authGeneration++;
    clearSyncState();
    cancelAllSorting(false);
    activeUid = nextUid;
    if (nextSession != null) activeSession = nextSession;
    pendingAuthUid = null;
    loadLocal(G.calc);
    loadLocal(G.admin);
    applyBoth();
    setStatus("");
    refreshToolbarVisibility();
    if (isLoggedIn(activeUid)) {
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
      else reportSyncing("目錄排序同步中，正在等待雲端確認…");
    } else {
      reportSync("hidden", "未登入");
    }
    subscribeCloud();
  }

  /* ---------- 排序模式 UI ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function injectStyle() {
    if (document.getElementById("menu-order-v39-style")) return;
    var st = document.createElement("style");
    st.id = "menu-order-v39-style";
    st.textContent =
      ".menu-order-item{position:relative;display:flex;min-width:0}" +
      ".menu-order-item>a.tool{flex:1;min-width:0}" +
      "body.menu-sorting .menu-order-item{cursor:default}" +
      ".menu-order-item.menu-dragging{opacity:.55;outline:2px dashed var(--accent);outline-offset:2px;border-radius:14px}" +
      ".menu-order-item.menu-drop-target{outline:2px solid var(--accent);outline-offset:2px;border-radius:14px}" +
      ".menu-order-handle{touch-action:none;cursor:grab}" +
      "body.menu-dragging-active,body.menu-dragging-active *{cursor:grabbing!important}" +
      ".menu-order-ctl{z-index:2}";
    (document.head || document.documentElement).appendChild(st);
  }
  function cardTitle(card) {
    var h = card.querySelector("h2");
    return (h ? h.textContent : card.textContent || "").trim().slice(0, 20);
  }
  function wrapCards(group) {
    cardEls(group).forEach(function (card) {
      var id = idOfCard(card.getAttribute("data-order-id"), card.getAttribute("href"), group.name);
      card.setAttribute("data-order-id", id);
      var item = itemOf(card);
      if (item === card) {
        item = el("div", "menu-order-item");
        item.setAttribute("data-order-id", id);
        card.parentNode.insertBefore(item, card);
        item.appendChild(card);
      }
      if (!item.querySelector(".menu-order-ctl")) {
        var ctl = el("span", "menu-order-ctl");
        ctl.hidden = true;
        var handle = el("button", "menu-order-move menu-order-handle", "≡");
        handle.type = "button";
        handle.setAttribute("aria-label", "拖曳排序：" + cardTitle(card));
        var up = el("button", "menu-order-move", "↑");
        up.type = "button"; up.setAttribute("aria-label", "上移：" + cardTitle(card));
        var down = el("button", "menu-order-move", "↓");
        down.type = "button"; down.setAttribute("aria-label", "下移：" + cardTitle(card));
        handle.addEventListener("pointerdown", function (e) { onHandlePointerDown(group, card, handle, e); });
        handle.addEventListener("pointermove", onHandlePointerMove);
        handle.addEventListener("pointerup", onHandlePointerUp);
        handle.addEventListener("pointercancel", onHandlePointerCancel);
        handle.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); });
        up.addEventListener("click", function (e) {
          e.preventDefault(); e.stopPropagation();
          if (!group.sorting || !group.draft) return;
          group.draft = move(group.draft, id, -1);
          applyCards(group, group.draft);
        });
        down.addEventListener("click", function (e) {
          e.preventDefault(); e.stopPropagation();
          if (!group.sorting || !group.draft) return;
          group.draft = move(group.draft, id, 1);
          applyCards(group, group.draft);
        });
        ctl.appendChild(handle); ctl.appendChild(up); ctl.appendChild(down);
        item.appendChild(ctl);
      }
    });
  }
  function refreshToolbarVisibility() {
    if (!barEl || !pageGroup) return;
    var show = pageGroup !== "admin" || isAdmin();
    barEl.hidden = !show;
    if (!show && G.admin.sorting) cancelSorting(G.admin, true);
  }
  function buildToolbar() {
    var list = document.querySelector(".list");
    if (!list || document.getElementById("menu-order-bar")) return;
    var group = null;
    if (cardEls(G.calc).length) group = G.calc;
    else if (cardEls(G.admin).length) group = G.admin;
    if (!group) return; /* 無可排序對象不顯示工具列 */
    pageGroup = group.name;
    injectStyle();
    wrapCards(group);
    applyCards(group, group.current);
    var bar = el("div", "menu-order-bar");
    bar.id = "menu-order-bar";
    bar.setAttribute("data-group", group.name);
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
    barEl = bar;

    function setMode(on) {
      group.sorting = on;
      start.hidden = on; done.hidden = !on; cancel.hidden = !on; reset.hidden = !on;
      document.body.classList.toggle("menu-sorting", on);
      cardEls(group).forEach(function (card) {
        var ctl = itemOf(card).querySelector(".menu-order-ctl");
        if (ctl) ctl.hidden = !on;
      });
      if (!on) { if (drag && drag.group === group) endDrag(true); clearDragUi(); }
    }
    setModeUi = setMode;

    start.addEventListener("click", function () {
      if (pendingAuthUid != null) {
        setStatus("帳號切換中，請稍候再調整排序。", "warning");
        return;
      }
      if (group.name === "admin" && !isAdmin()) return;
      group.draft = group.current.slice();
      group.sortingOwnerUid = activeUid;
      group.sortingOwnerSession = activeSession;
      setStatus(group.pendingRemote
        ? "雲端" + group.def.label + "排序已更新；正在編輯的草稿已保留。完成排序將以草稿為準，取消則套用雲端排序。"
        : "", group.pendingRemote ? "warning" : null);
      setMode(true);
    });
    cancel.addEventListener("click", function () {
      var remote = group.pendingRemote;
      group.draft = null;
      group.sortingOwnerUid = null;
      group.sortingOwnerSession = null;
      setMode(false);
      if (remote && authMatches(remote.uid, remote.generation, remote.session)) {
        if (!adoptRemote(group, remote)) applyAll(group, group.current);
        return;
      }
      group.pendingRemote = null;
      setStatus("");
      applyAll(group, group.current);
      if (group.name === "calc" && isLoggedIn(activeUid)) {
        var mark = cancelSyncMark({
          offline: isOffline(), pendingPush: !!group.pendingPush,
          serverConfirmed: serverConfirmed
        });
        if (mark === "offline") reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
        else if (group.pendingPush) pushCloud(group);
        else if (mark === "syncing") reportSyncing("目錄排序同步中，正在等待雲端確認…");
      }
    });
    reset.addEventListener("click", function () {
      if (!group.sorting) return;
      group.draft = group.def.ids.slice();
      applyCards(group, group.draft);
    });
    done.addEventListener("click", function () {
      if (!group.sorting || group.sortingOwnerUid !== activeUid ||
          Number(group.sortingOwnerSession) !== Number(activeSession) || pendingAuthUid != null ||
          (group.name === "admin" && !isAdmin())) {
        cancelSorting(group, true);
        setStatus("帳號已切換，原排序草稿已取消，未寫入新帳號。", "error");
        return;
      }
      var candidate = normalize(group.draft || group.current, group.def.ids);
      var candidateAt = Math.max(Date.now(), group.localUpdatedAt + 1,
        group.pendingRemote ? group.pendingRemote.updatedAt + 1 : 0);
      if (!saveLocal(group, candidate, candidateAt)) {
        applyCards(group, candidate);
        setStatus(group.def.label + "排序本機儲存失敗，草稿已保留；請釋放可用空間後再按完成排序，或取消。", "error");
        if (group.name === "calc") reportSync("failed", "目錄排序本機儲存失敗，尚未同步；草稿已保留。");
        if (window.__saveError) {
          window.__saveError(group.def.label + "排序本機儲存失敗，資料未保存，草稿已保留。請保留目前頁面，不要清除本站資料。");
        }
        return;
      }
      group.current = candidate;
      group.localUpdatedAt = candidateAt;
      group.draft = null;
      group.sortingOwnerUid = null;
      group.sortingOwnerSession = null;
      group.pendingRemote = null;
      setMode(false);
      setStatus("");
      applyAll(group, group.current);
      if (isLoggedIn(activeUid)) {
        group.pendingPush = {
          uid: activeUid, generation: authGeneration, session: activeSession,
          order: group.current.slice(), updatedAt: group.localUpdatedAt
        };
        pushCloud(group);
      }
    });

    /* 排序模式攔截卡片 click 不跳頁（capture）；拖曳後合成 click 吞掉 */
    list.addEventListener("click", function (e) {
      if (Date.now() < suppressClickUntil) {
        suppressClickUntil = 0;
        e.preventDefault(); e.stopPropagation();
        return;
      }
      if (group.sorting && !(e.target.closest && e.target.closest(".menu-order-ctl"))) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    refreshToolbarVisibility();
    var nav = document.getElementById("sidebar");
    if (nav && window.MutationObserver) {
      new MutationObserver(refreshToolbarVisibility)
        .observe(nav, { attributes: true, attributeFilter: ["hidden"], subtree: true });
    }
  }

  function init() {
    loadLocal(G.calc);
    loadLocal(G.admin);
    applySidebar(G.calc, G.calc.current);
    applySidebar(G.admin, G.admin.current);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        applyBoth();
        buildToolbar();
      });
    } else {
      applyBoth();
      buildToolbar();
    }
    document.addEventListener("test-auth-changed", function (e) {
      handleAuthEvent(e && e.detail);
    });
    window.addEventListener("storage", function (e) {
      if (!e || !e.key) return;
      ["calc", "admin"].forEach(function (n) {
        var g = G[n];
        if (e.key.slice(-g.def.key.length) === g.def.key && !g.sorting) {
          loadLocal(g);
          applyAll(g, g.current);
        }
      });
    });
    window.addEventListener("offline", function () {
      serverConfirmed = false;
      if (!isLoggedIn(activeUid) || pendingAuthUid != null) return;
      reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
    });
    window.addEventListener("online", function () {
      if (!isLoggedIn(activeUid) || pendingAuthUid != null) return;
      G.calc.retryCount = 0;
      G.admin.retryCount = 0;
      snapshotRetryCount = 0;
      reportSyncing("目錄排序同步中…");
      var anyPending = G.calc.pendingPush || G.admin.pendingPush;
      if (anyPending && serverConfirmed) {
        if (G.calc.pendingPush) pushCloud(G.calc);
        if (G.admin.pendingPush) pushCloud(G.admin);
      } else subscribeCloud(true);
    });
    if (isLoggedIn(activeUid)) {
      if (isOffline()) reportSync("offline", "目錄排序離線使用中，尚未同步；重新連線後將同步。");
      else reportSyncing("目錄排序同步中，正在等待雲端確認…");
    }
    watchCloud();
  }
  init();
})();

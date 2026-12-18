/* v15 首頁目錄自訂排序：卡片與側欄順序一致。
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

  var api = { DEFAULT_ORDER: DEFAULT_ORDER, normalize: normalize, move: move, idOfHref: idOfHref };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.__menuOrder = api;
  if (typeof document === "undefined") return;

  var current = DEFAULT_ORDER.slice();
  var localUpdatedAt = 0;
  var sorting = false, draft = null, dragId = null;
  var cloudUnsub = null, cloudUid = null;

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
  function saveLocal() {
    try { __store.setItem(KEY, JSON.stringify({ order: current, updatedAt: localUpdatedAt })); return true; }
    catch (e) { return false; }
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

  /* ---------- 雲端同步（登入者，users-test 向下相容新欄位） ---------- */
  function cloudRef(uid) {
    return firebase.firestore().collection("users-test").doc(uid);
  }
  function pushCloud() {
    var uid = window.__authUid;
    if (!uid || uid === "guest" || !window.firebase || !firebase.apps.length) return;
    cloudRef(uid).set({
      testMenuOrder: current.slice(),
      testMenuOrderUpdatedAt: localUpdatedAt
    }, { merge: true }).catch(function () {});
  }
  function watchCloud() {
    if (!window.firebase || !firebase.apps || !firebase.apps.length) { setTimeout(watchCloud, 500); return; }
    firebase.auth().onAuthStateChanged(function (user) {
      var uid = user ? user.uid : null;
      if (cloudUnsub) { cloudUnsub(); cloudUnsub = null; }
      cloudUid = uid;
      if (!uid) return;
      cloudUnsub = cloudRef(uid).onSnapshot(function (snap) {
        if (cloudUid !== uid) return;
        var d = snap.exists ? snap.data() : null;
        var remoteAt = d && typeof d.testMenuOrderUpdatedAt === "number" ? d.testMenuOrderUpdatedAt : 0;
        if (d && Array.isArray(d.testMenuOrder) && remoteAt > localUpdatedAt) {
          current = normalize(d.testMenuOrder);
          localUpdatedAt = remoteAt;
          saveLocal();
          if (!sorting) applyAll(current);
        } else if (localUpdatedAt > remoteAt) {
          pushCloud();
        }
      }, function () {});
    });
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
    bar.appendChild(start); bar.appendChild(done); bar.appendChild(cancel); bar.appendChild(reset);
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
            draft = move(draft, idOfHref(card.getAttribute("href")), -1);
            applyCards(draft);
          });
          down.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            draft = move(draft, idOfHref(card.getAttribute("href")), 1);
            applyCards(draft);
          });
          ctl.appendChild(up); ctl.appendChild(down);
          card.appendChild(ctl);
        }
        if (ctl) ctl.hidden = !on;
      });
    }
    start.addEventListener("click", function () {
      draft = current.slice();
      setMode(true);
    });
    cancel.addEventListener("click", function () {
      draft = null;
      setMode(false);
      applyAll(current);
    });
    reset.addEventListener("click", function () {
      draft = DEFAULT_ORDER.slice();
      applyCards(draft);
    });
    done.addEventListener("click", function () {
      current = normalize(draft || current);
      draft = null;
      localUpdatedAt = Date.now();
      if (!saveLocal()) {
        if (window.__saveError) __saveError("排序儲存失敗，資料未保存");
      }
      setMode(false);
      applyAll(current);
      pushCloud();
    });

    list.addEventListener("click", function (e) {
      if (sorting) e.preventDefault();
    });
    list.addEventListener("dragstart", function (e) {
      var card = e.target.closest ? e.target.closest("a.tool") : null;
      if (!sorting || !card) return;
      dragId = idOfHref(card.getAttribute("href"));
      if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", dragId); } catch (err) {} }
      card.classList.add("menu-dragging");
    });
    list.addEventListener("dragend", function () {
      dragId = null;
      cards().forEach(function (c) { c.classList.remove("menu-dragging"); });
    });
    list.addEventListener("dragover", function (e) {
      if (!sorting || !dragId) return;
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
    watchCloud();
    document.addEventListener("test-auth-changed", function () {
      if (sorting) return;
      loadLocal();
      applyAll(current);
    });
  }
  init();
})();

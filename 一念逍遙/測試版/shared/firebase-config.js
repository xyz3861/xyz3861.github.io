/* 測試版的 Firebase 連線設定：全站唯一來源（宇澤 2026-12-24 決定正式、測試分兩個 Project）。
   - 測試版用 yinian-test；正式版仍是 yinian-765f5，設定寫在正式版自己的頁面。這份設定本來就是公開的，不是密碼。
   - 要退回舊資料庫：把 __FIREBASE_CONFIG 換回 yinian-765f5 那組即可，舊的測試資料都還在。
   - 換 Project 後同一個 Google 帳號的 uid 會不同，本機資料鍵是 test:<uid>:…，所以舊方案要搬到新 uid 底下：
     登入時找同一個信箱的舊 uid，把這台裝置上的資料「複製」過去。只補該計算機完全沒資料的情況，
     不覆蓋、不刪除舊資料；複製不完整就整個計算機退回，下次登入再試。之後由原本的同步流程送上雲端。 */
(function () {
  "use strict";
  if (window.__PRESET_LOGIN === undefined) window.__PRESET_LOGIN = true; /* 登入才能儲存方案（宇澤 2026-12-27，先只有測試版；規則在 calc-ui.js） */
  if (window.__LOAD_SKIP === undefined) window.__LOAD_SKIP = true; /* 切換方案時多一顆「不儲存，直接載入」（宇澤 2026-12-27，先只有測試版） */
  window.__FIREBASE_CONFIG = {
    apiKey: "AIzaSyALNcF1n5x6QD3YX0fFZH95dGNDZ9ufzZE",
    authDomain: "yinian-test.firebaseapp.com",
    projectId: "yinian-test",
    storageBucket: "yinian-test.firebasestorage.app",
    messagingSenderId: "851483532702",
    appId: "1:851483532702:web:2566cc6bfddca43e530a8f"
  };
  var PROJECT_KEY = "test:firebaseProject", CARRY_KEY = "test:carryAccounts.v1", HIDE_KEY = "test:carryNoticeHidden";
  var EMAIL = ":shuaguai.authEmail.v1", GROUPS = ["shuaguai", "wanyaoguo", "xinghen", "chongwu", "zhuangbei"];
  var NOT_DATA = /^shuaguai\.authEmail\.|\.deviceId\./; /* 信箱由登入流程寫；裝置代號各帳號自己產生 */
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function keys() { var out = []; try { for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch (e) { /* 不能用本機儲存 */ } return out; }
  function same(a, b) { return !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); }
  function accounts() { try { var v = JSON.parse(get(CARRY_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }

  /* 換 Project 後第一次打開：記下這台裝置登入過的帳號（uid＋信箱），再把目前帳號設回訪客（新 Project 還沒登入）。 */
  (function remember() {
    if (get(PROJECT_KEY) === window.__FIREBASE_CONFIG.projectId) return;
    var current = get("test:currentUid"), found = {};
    keys().forEach(function (k) {
      var m = /^test:([^:]+):shuaguai\.authEmail\.v1$/.exec(k);
      if (m && m[1] !== "guest") found[m[1]] = get(k);
    });
    /* 第一次登入當下信箱可能還記在訪客底下 */
    if (current && current !== "guest" && !found[current]) found[current] = get("test:guest" + EMAIL);
    var list = accounts();
    Object.keys(found).forEach(function (uid) {
      if (found[uid] && !list.some(function (a) { return a.uid === uid; })) list.push({ uid: uid, email: found[uid] });
    });
    try {
      localStorage.setItem(CARRY_KEY, JSON.stringify(list));
      if (current && current !== "guest") localStorage.setItem("test:currentUid", "guest");
      localStorage.setItem(PROJECT_KEY, window.__FIREBASE_CONFIG.projectId); /* 最後才寫：前面失敗下次重做 */
    } catch (e) { /* 空間不足：下次再試，舊資料不動 */ }
  })();

  function groupOf(rest) { var g = rest.split(".")[0]; return GROUPS.indexOf(g) >= 0 && !NOT_DATA.test(rest) ? g : ""; }
  /* 回傳帶過來的計算機數；next 為新 uid。必須在切換帳號「之前」呼叫，頁面才會讀到帶過來的資料。 */
  function carry(next, email) {
    if (!next || next === "guest" || !email) return 0;
    var all = keys(), moved = 0;
    accounts().forEach(function (old) {
      if (!same(old.email, email) || old.uid === next) return;
      GROUPS.forEach(function (g) {
        var from = "test:" + old.uid + ":", to = "test:" + next + ":";
        function mine(prefix) { return all.filter(function (k) { return k.indexOf(prefix) === 0 && groupOf(k.slice(prefix.length)) === g; }); }
        var src = mine(from);
        if (!src.length || mine(to).length) return;
        var done = [];
        try {
          src.forEach(function (k) {
            var nk = to + k.slice(from.length), v = get(k);
            if (v === null) return;
            localStorage.setItem(nk, v); done.push(nk);
            if (get(nk) !== v) throw new Error("寫入後讀回不一致");
          });
          all = all.concat(done); moved++;
        } catch (e) {
          done.forEach(function (k) { try { localStorage.removeItem(k); } catch (x) { /* 已盡力 */ } });
        }
      });
    });
    return moved;
  }
  /* 各頁切換帳號時呼叫：信箱以 Firebase Auth 當下使用者為準 */
  window.__carryOldAccount = function (next) {
    var user = null;
    try { user = window.firebase.auth().currentUser; } catch (e) { /* 還沒載入 */ }
    if (!user || user.uid !== next || user.emailVerified !== true) return 0;
    var n = carry(next, user.email);
    if (n) notice("原本的測試版方案已經帶過來了。", true);
    return n;
  };
  window.__carryTest = { carry: carry, accounts: accounts };

  /* 提醒重新登入：只有這台裝置以前登入過、現在還沒登入才顯示 */
  var box = null;
  function notice(text, done) {
    if (!document.body) { document.addEventListener("DOMContentLoaded", function () { notice(text, done); }); return; }
    if (!box) {
      box = document.createElement("div"); box.className = "share-banner"; box.id = "carry-notice"; box.setAttribute("role", "status");
      var t = document.createElement("span"), x = document.createElement("button");
      x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "關閉");
      x.addEventListener("click", function () { box.hidden = true; try { localStorage.setItem(HIDE_KEY, "1"); } catch (e) { /* 只是記住關閉 */ } });
      box.appendChild(t); box.appendChild(x);
      var head = document.querySelector(".page-head, header");
      if (head && head.parentNode) head.parentNode.insertBefore(box, head.nextSibling); else document.body.insertBefore(box, document.body.firstChild);
    }
    box.firstChild.textContent = text; box.hidden = false; box.dataset.done = done ? "1" : "";
  }
  document.addEventListener("DOMContentLoaded", function () {
    if (accounts().length && get(HIDE_KEY) !== "1" && (get("test:currentUid") || "guest") === "guest")
      notice("測試版換了新的資料庫，請用原本的 Google 帳號重新登入一次，這台裝置上的方案會自動帶過來。", false);
  });
  document.addEventListener("test-auth-changed", function (e) {
    if (e.detail && e.detail.uid !== "guest" && box && !box.dataset.done) box.hidden = true;
  });
})();

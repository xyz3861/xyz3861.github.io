/* 總共多少人登入過（宇澤 2026-12-25）：累計帳號數，不是在線人數。
   - 每個帳號第一次登入時，在 members/<uid> 建立一筆，只存伺服器時間，不存信箱或名字。
   - 每台裝置每個帳號成功後就記住，不再讀寫；Rules 還沒開放或沒網路時安靜跳過，下次開網頁再試。
   - 管理員頁用 count 查詢只拿總數，不下載名單。
   - SINCE／BASE：起點。BASE＝SINCE 那一刻 Firebase 已有的帳號數；在那之前建立的帳號已經算在裡面，不重複記。 */
(function () {
  "use strict";
  var COLL = "members", SINCE = Date.parse("2026-12-25T07:39:33Z"), BASE = 14, DONE = "loginCounted.v1.";
  var tried = {};
  function done(uid) { try { return window.__store.getItem(DONE + uid) === "1"; } catch (e) { return false; } }
  /* 只是省讀寫的記號：存不進去就下次再查，不跳「儲存失敗」嚇人 */
  function markDone(uid) { try { localStorage.setItem(DONE + uid, "1"); } catch (e) { /* 空間不足 */ } }
  function createdAt(user) { var t = Date.parse(user.metadata && user.metadata.creationTime || ""); return isFinite(t) ? t : Infinity; }
  function record(user) {
    if (!user || user.isAnonymous || tried[user.uid] || done(user.uid)) return Promise.resolve();
    tried[user.uid] = true;
    if (createdAt(user) < SINCE) { markDone(user.uid); return Promise.resolve(); }
    var ref;
    try { ref = firebase.firestore().collection(COLL).doc(user.uid); } catch (e) { return Promise.resolve(); }
    /* 先讀伺服器：別台裝置可能記過了（Rules 不准改第二次） */
    return Promise.resolve().then(function () { return ref.get({ source: "server" }); }).then(function (snap) {
      return snap.exists ? null : ref.set({ firstAt: firebase.firestore.FieldValue.serverTimestamp() });
    }).then(function () { markDone(user.uid); }).catch(function () { /* 不影響玩家使用，下次再試 */ });
  }

  /* 管理員頁 */
  var seq = 0;
  function total(user) {
    var root = "projects/" + firebase.app().options.projectId + "/databases/(default)/documents";
    return user.getIdToken().then(function (token) {
      return window.fetch((window.__FIRESTORE_REST || "https://firestore.googleapis.com") + "/v1/" + root + ":runAggregationQuery", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: COLL }] }, aggregations: [{ alias: "n", count: {} }] } })
      });
    }).then(function (res) {
      if (!res.ok) { var e = new Error("HTTP " + res.status); e.status = res.status; throw e; }
      return res.json();
    }).then(function (rows) {
      var hit = [].concat(rows).filter(function (r) { return r && r.result; })[0];
      var n = Number(hit && hit.result.aggregateFields.n.integerValue);
      if (!hit || !isFinite(n)) throw new Error("沒有回傳筆數");
      return BASE + n;
    });
  }
  /* ready：先等自己這筆記完再算（最多 3 秒），第一次打開才不會少算自己 */
  function show(user, ready) {
    var box = document.getElementById("login-count"); if (!box) return;
    var num = box.querySelector(".lc-num"), note = box.querySelector(".lc-note"), again = box.querySelector("button"), my = ++seq;
    var admin = !!(user && user.email === "jerry10655156@gmail.com");
    box.hidden = !admin; num.textContent = "—"; again.hidden = true; note.textContent = "";
    if (!admin) return;
    note.textContent = "讀取中…"; note.classList.remove("kind-error");
    Promise.race([ready || Promise.resolve(), new Promise(function (r) { setTimeout(r, 3000); })]).then(function () { return total(user); }).then(function (n) {
      if (my !== seq) return;
      note.classList.remove("kind-error"); num.textContent = n.toLocaleString("zh-TW") + " 人";
      note.textContent = "累計登入過的帳號，不是在線人數。"; again.hidden = false; again.textContent = "重新整理";
    }).catch(function (e) {
      if (my !== seq) return;
      note.classList.add("kind-error"); note.textContent = e && e.status === 403 ? "資料庫還沒開放這項統計（Rules 尚未更新）。" : "讀取失敗，請確認網路後再試一次。";
      again.hidden = false; again.textContent = "再試一次";
    });
  }
  function init() {
    if (!window.firebase || !firebase.apps || !firebase.apps.length) { setTimeout(init, 500); return; }
    var auth = firebase.auth(), box = document.getElementById("login-count");
    if (box) box.querySelector("button").addEventListener("click", function () { show(auth.currentUser); });
    auth.onAuthStateChanged(function (user) { show(user, record(user)); });
  }
  init();
})();

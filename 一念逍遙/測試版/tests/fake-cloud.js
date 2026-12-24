// 瀏覽器測試用假 Firebase（不連線上）：equip.spec.js、calc-tools.spec.js 共用。
"use strict";
/* ---- 假 Firebase：users-test/{uid} 以 merge 寫入，與 Firestore 相同會保留未寫的欄位 ---- */
const SDK = `(() => {
  const K = "__fakeCloud", load = () => JSON.parse(localStorage.getItem(K) || "{}");
  const subs = []; let user = JSON.parse(localStorage.getItem("__fakeUser") || "null"); const authCbs = [];
  const snap = (id) => { const d = load()[id]; return { exists: !!d, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } }; };
  const ref = (c, id) => ({ id,
    set(data) { const all = load(); all[c + "/" + id] = Object.assign({}, all[c + "/" + id], JSON.parse(JSON.stringify(data)));
      localStorage.setItem(K, JSON.stringify(all)); (window.__writes = window.__writes || []).push([c + "/" + id, data]); return Promise.resolve(); },
    get: () => Promise.resolve(snap(c + "/" + id)),
    onSnapshot(o, cb) { const f = typeof o === "function" ? o : cb; const s = [c + "/" + id, f]; subs.push(s); setTimeout(() => f(snap(c + "/" + id)), 0); return () => subs.splice(subs.indexOf(s), 1); },
    collection: (n) => coll(c + "/" + id + "/" + n) });
  const q = { where: () => q, orderBy: () => q, limit: () => q, get: () => Promise.resolve({ docs: [], empty: true, size: 0, forEach() {} }),
    onSnapshot(o, cb) { const f = typeof o === "function" ? o : cb; setTimeout(() => f({ docs: [], empty: true, size: 0, forEach() {}, docChanges: () => [], metadata: { fromCache: false } }), 0); return () => {}; } };
  const coll = (c) => Object.assign({}, q, { doc: (id) => ref(c, id || "auto") });
  const fs = () => ({ collection: coll, runTransaction: () => Promise.reject(new Error("fake")) });
  fs.FieldValue = { serverTimestamp: () => Date.now(), delete: () => null };
  const a = { get currentUser() { return user; }, onAuthStateChanged(cb) { authCbs.push(cb); setTimeout(() => cb(user), 0); return () => {}; },
    getRedirectResult: () => Promise.resolve({}), signOut: () => { window.__login(null); return Promise.resolve(); } };
  const auth = () => a; auth.GoogleAuthProvider = function () {};
  window.__login = (uid, email) => { user = uid ? { uid, email: email || uid + "@example.test", emailVerified: true } : null; localStorage.setItem("__fakeUser", JSON.stringify(user)); authCbs.forEach((cb) => cb(user)); };
  window.firebase = { apps: [], initializeApp() { this.apps.push({}); return {}; }, app() { if (!this.apps.length) throw new Error("no-app"); return this.apps[0]; }, auth, firestore: fs };
})();`;
async function fakeCloud(page) {
  await page.route(/gstatic\.com\/firebasejs\/.*\.js/, (r) => r.fulfill({ contentType: "application/javascript", body: r.request().url().includes("firebase-app-compat") ? SDK : "" }));
}
module.exports = { fakeCloud };

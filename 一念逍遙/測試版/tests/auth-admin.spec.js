// AUTH-001 Playwright 回歸：假 Firebase，不連線上、無憑證。
// 情境：(1) 未登入＋本機殘留管理員快取 → 管理員入口不顯示、管理員頁 gate 不放行
//       (2) 非管理員登入 → 不顯示
//       (3) 管理員登入（Auth 回呼確認）→ 正常顯示、gate 放行
"use strict";
const { test, expect } = require("@playwright/test");
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" +
  encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const OWNER = "jerry10655156@gmail.com";

function fakeInit(cfg) {
  if (window.__fakeAuth) return;
  var user = cfg.user || null;
  function coll() {
    return { doc: function () { return docRef(); },
      where: function () { return this; }, orderBy: function () { return this; },
      limit: function () { return this; },
      get: function () { return Promise.resolve({ docs: [], empty: true, size: 0, forEach: function () {} }); },
      onSnapshot: function (cb) {
        setTimeout(function () { cb({ docs: [], empty: true, size: 0, forEach: function () {} }); }, 0);
        return function () {};
      } };
  }
  function docRef() {
    return { get: function () { return Promise.resolve({ exists: false, data: function () { return undefined; } }); },
      set: function () { return Promise.resolve(); },
      update: function () { return Promise.resolve(); },
      delete: function () { return Promise.resolve(); },
      onSnapshot: function (cb) {
        setTimeout(function () { cb({ exists: false, data: function () { return undefined; } }); }, 0);
        return function () {};
      },
      collection: function () { return coll(); } };
  }
  function firestoreFn() { return { collection: coll,
    runTransaction: function (fn) { return Promise.resolve().then(function () { return fn({ get: function () { return Promise.resolve({ exists: false, data: function () { return undefined; } }); }, set: function () {}, update: function () {} }); }); } }; }
  firestoreFn.FieldValue = { serverTimestamp: function () { return Date.now(); },
    delete: function () { return { __delete: true }; } };
  var auth = { get currentUser() { return user; },
    onAuthStateChanged: function (cb) {
      setTimeout(function () { cb(user); }, 0);
      return function () {};
    },
    signOut: function () { return Promise.resolve(); },
    signInWithPopup: function () { return Promise.reject(new Error("mock")); },
    signInWithRedirect: function () { return Promise.resolve(); },
    getRedirectResult: function () { return Promise.resolve(null); } };
  function authFn() { return auth; }
  authFn.GoogleAuthProvider = function () {};
  window.firebase = { apps: [{}], initializeApp: function () {},
    auth: authFn, firestore: firestoreFn };
  window.__fakeAuth = true;
  try {
    Object.keys(cfg.local || {}).forEach(function (k) {
      localStorage.setItem(k, cfg.local[k]);
    });
  } catch (e) {}
}

async function setup(page, user, local) {
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, { user, local: local || {} });
}

const CACHE_AS_OWNER = { "test:guest:shuaguai.authEmail.v1": OWNER };

test("未登入＋本機殘留管理員快取：側欄管理員入口不顯示", async ({ page }) => {
  await setup(page, null, CACHE_AS_OWNER);
  await page.goto(BASE);
  await expect(page.locator("#sidebar a.admin-only:not([hidden])")).toHaveCount(0);
  await expect(page.locator("#sidebar a.admin-only").first()).toBeHidden();
});

test("非管理員登入：側欄管理員入口不顯示", async ({ page }) => {
  await setup(page, { uid: "u-player", email: "player@example.com" }, CACHE_AS_OWNER);
  await page.goto(BASE);
  await expect(page.locator("#sidebar a.admin-only:not([hidden])")).toHaveCount(0);
});

test("管理員登入（Auth 確認）：側欄管理員入口正常顯示", async ({ page }) => {
  await setup(page, { uid: "u-owner", email: OWNER }, {});
  await page.goto(BASE);
  await expect(page.locator("#sidebar a.admin-only:not([hidden])")).toHaveCount(4);
});

test("未登入＋殘留快取：管理員頁 gate 不放行；管理員登入才放行", async ({ page }) => {
  await setup(page, null, CACHE_AS_OWNER);
  await page.goto(BASE + encodeURIComponent("管理員") + "/" + encodeURIComponent("更新日誌管理") + "/");
  await expect(page.locator("#admin-main")).toBeHidden();
  await expect(page.locator("#admin-gate")).toBeVisible();
});

test("管理員登入：管理員頁 gate 放行", async ({ page }) => {
  await setup(page, { uid: "u-owner", email: OWNER }, {});
  await page.goto(BASE + encodeURIComponent("管理員") + "/" + encodeURIComponent("更新日誌管理") + "/");
  await expect(page.locator("#admin-main")).toBeVisible();
  await expect(page.locator("#admin-gate")).toBeHidden();
});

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
  await expect(page.locator("#sidebar a.admin-only:not([hidden])")).toHaveCount(3);
});

/* 換頁時管理員選單要和目錄一起出現（宇澤 2026-12-24）：Firebase 還沒回來前先用上次確認過的結果 */
const MENU = "test:shuaguai.adminMenu.v1";
test("管理員確認過一次後，換頁時 Firebase 還沒回來也直接顯示；登出後清掉", async ({ page }) => {
  await setup(page, { uid: "u-owner", email: OWNER }, {});
  await page.goto(BASE); await expect(page.locator("#sidebar a.admin-only:not([hidden])")).toHaveCount(3);
  expect(await page.evaluate((k) => localStorage.getItem(k), MENU)).toBe("1");
  const slow = await page.context().newPage(); /* 沒有 Firebase：等於一直在載入 */
  await slow.route("**www.gstatic.com/**", (r) => r.abort()); await slow.setViewportSize({ width: 1280, height: 900 });
  await slow.goto(BASE + encodeURI("管理員/")); await expect(slow.locator("#sidebar").getByText("公告設定", { exact: true })).toBeVisible();
  await expect(slow.locator("#admin-main")).toBeHidden(); /* 只有連結先出現，管理內容仍等登入結果 */
  const out = await page.context().newPage(); await setup(out, null, {}); await out.setViewportSize({ width: 1280, height: 900 }); await out.goto(BASE);
  await expect(out.locator("#sidebar").getByText("公告設定", { exact: true })).toBeHidden(); await expect.poll(() => out.evaluate((k) => localStorage.getItem(k), MENU)).toBeNull();
});

// P-BUG-006 回歸（v3.1.2）：正式版側欄在矮視窗無法捲動、亮暗切換點不到。
// 正式版 .sidebar 缺 overflow-y（測試版 eaa0048 已修、正式版未同步）：
// 視窗高度不足時底部項目（信箱／亮暗切換）被裁切且不可捲動。
// 情境：假 Firebase 管理員登入（項目全開、側欄最高），1293×480 與 390×480，
// 捲動側欄後點亮暗切換並確認主題改變。舊 CSS 下 scrollTop 恆為 0、本測試必失敗。
// 不連線上（gstatic 阻擋）、無憑證。執行：npx playwright test sidebar-scroll.spec.js
"use strict";
const { test, expect } = require("@playwright/test");
// CI 的 BASE_URL 指向測試版目錄；本檔要測正式版，所以一律取上一層（同 formal-pet.spec）。
const ENV_BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/").replace(/\/?$/, "/");
const BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(ENV_BASE) ? new URL("../", ENV_BASE).href : ENV_BASE;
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

async function openAsOwner(page) {
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, {
    user: { uid: "u-owner", email: OWNER },
    local: { "shuaguai.theme.v1": "light", "changelogRead": "999999" }, // 日誌視為已讀，通知不擋側欄
  });
  await page.goto(BASE);
  // 防呆：開錯到測試版頁面時直接指出原因
  await expect(page.locator(".test-badge").first()).toContainText("正式版");
  // 管理員項目全開（側欄內容最高、最容易溢出的情境）
  await expect(page.locator("#sidebar a.admin-only:not([hidden])")).toHaveCount(4);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
}

async function scrollSidebarToBottomAndToggleTheme(page) {
  const sidebar = page.locator("#sidebar");
  // 前提：此視窗高度下側欄內容確實溢出（否則本情境沒有測到東西）
  const overflow = await sidebar.evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(overflow).toBeGreaterThan(0);
  // 捲到最底：舊 CSS 無 overflow-y，scrollTop 恆為 0，這一步先失敗
  await sidebar.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const scrolled = await sidebar.evaluate((el) => el.scrollTop);
  expect(scrolled).toBeGreaterThan(0);
  // 亮暗切換按鈕完整落在可視範圍內
  const btn = page.locator("#btn-theme");
  await expect(btn).toBeVisible();
  const box = await btn.boundingBox();
  const vh = page.viewportSize().height;
  expect(box).not.toBeNull();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vh + 1);
  // 真的點得到，且主題真的切換
  await btn.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
}

test("桌面 1293×480 放得下全部；更矮（300）時管理員側欄可捲動；亮暗切換都可達可點", async ({ page }) => {
  await page.setViewportSize({ width: 1293, height: 480 });
  await openAsOwner(page);
  // v3.16.0 起側欄高度跟著視窗縮放，480 不用捲就看得到最下面的按鈕
  expect(await page.locator("#sidebar").evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  const low = await page.locator("#btn-theme").boundingBox();
  expect(low.y + low.height).toBeLessThanOrEqual(481);
  await page.setViewportSize({ width: 1293, height: 300 });
  await scrollSidebarToBottomAndToggleTheme(page);
});

test("手機 390×480：抽屜側欄可捲動、亮暗切換可達可點", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await openAsOwner(page);
  await page.click("#btn-menu");
  await expect(page.locator("#sidebar")).toHaveClass(/open/);
  await scrollSidebarToBottomAndToggleTheme(page);
});

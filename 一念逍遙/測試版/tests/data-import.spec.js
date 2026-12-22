// v39.1 B-036 雙向匯入 Playwright：假 firebase，側欄入口->預覽->匯入->還原、
// 偵測提示稍後/不再提醒。不連線上、無憑證。
// 2026-12-22 P-BUG-004：匯入改限管理員，正向流程改用管理員假身分
// （專用測試資料），另加一般玩家／訪客負向案例（無入口、呼叫被拒）。
"use strict";
const { test, expect } = require("@playwright/test");
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" +
  encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");

function fakeInit(cfg) {
  if (window.__fakeDI) return;
  var data = JSON.parse(JSON.stringify(cfg.data || {}));
  var listeners = [];
  var user = cfg.user || null;
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function snap(path) {
    return { exists: path in data, data: function () { return clone(data[path]); } };
  }
  function applySet(path, v, opts) {
    /* Firestore 語意：merge/mergeFields/update 保留未列欄位、列出欄位整體取代 */
    var cur = opts && (opts.merge || opts.mergeFields || opts.update)
      ? Object.assign({}, data[path]) : {};
    Object.keys(v).forEach(function (k) {
      if (v[k] && v[k].__delete) delete cur[k]; else cur[k] = clone(v[k]);
    });
    data[path] = cur;
  }
  function docRef(path) {
    return { path: path,
      get: function () { return Promise.resolve(snap(path)); },
      set: function (v, o) { applySet(path, v, o); return Promise.resolve(); },
      onSnapshot: function (cb) { setTimeout(function () { cb(snap(path)); }, 0); return function () {}; },
      collection: function (n) { return collection(path + "/" + n); } };
  }
  function collection(path) {
    return { doc: function (id) { return docRef(path + "/" + id); },
      where: function () { return this; }, orderBy: function () { return this; },
      limit: function () { return this; },
      get: function () { return Promise.resolve({ docs: [], empty: true, size: 0, forEach: function () {} }); },
      onSnapshot: function (cb) {
        setTimeout(function () { cb({ docs: [], empty: true, size: 0, forEach: function () {} }); }, 0);
        return function () {};
      } };
  }
  var db = { collection: collection,
    runTransaction: function (fn) {
      var writes = [];
      var tx = { get: function (r) { return Promise.resolve(snap(r.path)); },
        set: function (r, v, o) { writes.push([r.path, v, o]); },
        update: function (r, v) { writes.push([r.path, v, { update: true }]); } };
      return Promise.resolve().then(function () { return fn(tx); }).then(function (res) {
        writes.forEach(function (w) { applySet(w[0], w[1], w[2]); });
        return res;
      });
    } };
  function firestoreFn() { return db; }
  firestoreFn.FieldValue = {
    serverTimestamp: function () { return Date.now(); },
    delete: function () { return { __delete: true }; } };
  var auth = { get currentUser() { return user; },
    onAuthStateChanged: function (cb) {
      listeners.push(cb);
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
  window.__fakeDI = { get: function (p) { return clone(data[p]); } };
  try {
    if (!sessionStorage.getItem("__diSeeded")) {
      sessionStorage.setItem("__diSeeded", "1");
      localStorage.clear();
      Object.keys(cfg.local || {}).forEach(function (k) {
        localStorage.setItem(k, cfg.local[k]);
      });
    }
  } catch (e) {}
}

const ADMIN_USER = { uid: "u1", email: "jerry10655156@gmail.com", emailVerified: true };
const PLAYER_USER = { uid: "u1", email: "player@example.com", emailVerified: true };
async function setup(page, data, local, user) {
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, {
    user: user === undefined ? ADMIN_USER : user,
    data, local: local || {}
  });
  await page.goto(BASE);
}

const formal = { settings: { level: 10 }, presets: [{ id: 1, name: "甲", data: {} }],
  updatedAt: 1000, menuOrder: ["chongwu", "shuaguai", "wanyaoguo", "xinghen"] };
const testDoc = { testSettings: {}, testPresets: [], changelogReadSeq: 3 };

test("側欄入口預覽匯入正式->測試並還原", async ({ page }) => {
  await setup(page, { "users/u1": formal, "users-test/u1": testDoc });
  await page.locator(".di-entry").click();
  await expect(page.locator(".di-box")).toContainText("刷怪計算機");
  await expect(page.locator(".di-box")).toContainText("可新增 1");
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("匯入完成");
  const after = await page.evaluate(() => window.__fakeDI.get("users-test/u1"));
  expect(after.testSettings).toEqual({ level: 10 });
  expect(after.testPresets.length).toBe(1);
  expect(after.changelogReadSeq).toBe(3);
  await page.locator(".di-restore").click();
  await expect(page.locator(".di-msg")).toContainText("已還原");
  const restored = await page.evaluate(() => window.__fakeDI.get("users-test/u1"));
  expect(restored.testSettings).toEqual({});
  expect(restored.testPresets).toEqual([]);
});

test("反向匯入測試->正式", async ({ page }) => {
  await setup(page, {
    "users/u1": { settings: {} },
    "users-test/u1": { testSettings: { level: 7 }, testPresets: [{ id: 9, name: "丁" }] }
  });
  await page.locator(".di-entry").click();
  await page.locator(".di-dir").selectOption("test>formal");
  await expect(page.locator(".di-box")).toContainText("可新增 1");
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("匯入完成");
  const after = await page.evaluate(() => window.__fakeDI.get("users/u1"));
  expect(after.settings).toEqual({ level: 7 });
});

test("偵測提示稍後提醒後不再出現於本次", async ({ page }) => {
  await setup(page, { "users/u1": formal, "users-test/u1": testDoc });
  await expect(page.locator(".di-banner")).toBeVisible({ timeout: 8000 });
  await page.locator(".di-banner button", { hasText: "稍後提醒" }).click();
  await expect(page.locator(".di-banner")).toBeHidden();
});

test("訪客無入口、不偵測（P-BUG-004）", async ({ page }) => {
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, { user: null, data: {}, local: {} });
  await page.goto(BASE);
  await expect(page.locator(".di-entry")).toHaveCount(0);
  await expect(page.locator(".di-banner")).toHaveCount(0);
});

test("一般玩家無入口無橫幅、直接呼叫執行函式被拒（P-BUG-004）", async ({ page }) => {
  await setup(page, { "users/u1": formal, "users-test/u1": testDoc }, {}, PLAYER_USER);
  await expect(page.locator(".di-entry")).toHaveCount(0);
  await expect(page.locator(".di-banner")).toHaveCount(0);
  /* 即使自稱管理員傳入 executeImport，瀏覽器層以 Auth 當下使用者為準拒絕 */
  const code = await page.evaluate(async () => {
    try {
      await window.__dataImport.executeImport(firebase.firestore(), {
        uid: "u1",
        user: { uid: "u1", email: "jerry10655156@gmail.com", emailVerified: true },
        srcEnv: "formal", dstEnv: "test", choices: {},
        storage: window.localStorage, backupKey: "bk-neg", deviceId: "d" });
      return "not-rejected";
    } catch (e) { return e.code || String(e); }
  });
  expect(code).toBe("access-denied");
  const after = await page.evaluate(() => window.__fakeDI.get("users-test/u1"));
  expect(after.testSettings).toEqual({}); /* 未被寫入 */
});

test("匯入轉入失敗：訊息說明備份在未完成區、不謊稱可還原（第三輪）", async ({ page }) => {
  await setup(page, { "users/u1": formal, "users-test/u1": testDoc });
  /* 讓正式槽（original／rolling）寫入必定失敗，備份只能留在 pending */
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k).endsWith(".original") || String(k).endsWith(".rolling"))
        throw new Error("QuotaExceededError");
      return orig.call(this, k, v);
    };
  });
  await page.locator(".di-entry").click();
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("未完成區");
  const msgText = await page.locator(".di-msg").textContent();
  expect(msgText).toContain("匯入完成");
  expect(msgText).toContain("匯出");
  expect(msgText).not.toContain("可還原");
  /* 匯入本身有完成、資料已寫入 */
  const after = await page.evaluate(() => window.__fakeDI.get("users-test/u1"));
  expect(after.testSettings).toEqual({ level: 10 });
  /* 未完成備份列在清單可匯出，但沒有還原按鈕 */
  await expect(page.locator(".di-box")).toContainText("未完成匯入的備份");
  await expect(page.locator(".di-restore")).toHaveCount(0);
});

test("封存失敗：顯示錯誤訊息、未完成備份保持不動（第三輪）", async ({ page }) => {
  await setup(page, { "users/u1": formal, "users-test/u1": testDoc });
  page.on("dialog", (d) => d.accept());
  /* 造一份未結清 pending（指紋不符情境的出口情境） */
  await page.evaluate(() => {
    const di = window.__dataImport;
    const cur = di.extract(window.__fakeDI.get("users-test/u1"), "test");
    const b = di.makeBackup("u1", "test", cur, Date.now());
    di.setAfterFingerprint(b, "fp-not-matching");
    localStorage.setItem("dataImport.backup:test:u1.pending", JSON.stringify(b));
    /* 封存槽寫入必定失敗 */
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k).endsWith(".archive")) throw new Error("QuotaExceededError");
      return orig.call(this, k, v);
    };
  });
  await page.locator(".di-entry").click();
  await expect(page.locator(".di-box")).toContainText("未完成匯入的備份");
  await page.locator(".di-archive-pending").click();
  await expect(page.locator(".di-msg")).toContainText("封存失敗");
  const pending = await page.evaluate(() =>
    localStorage.getItem("dataImport.backup:test:u1.pending"));
  expect(pending).toContain("fp-not-matching"); /* pending 原封不動 */
  await expect(page.locator(".di-box")).toContainText("未完成匯入的備份");
});

test("日誌分組渲染順序顏色標籤空隱藏", async ({ page }) => {
  await setup(page, { "users/u1": formal, "users-test/u1": testDoc });
  const heads = await page.evaluate(() => {
    const box = document.createElement("div");
    document.body.appendChild(box);
    window.Changelog.renderEntry(box, { version: "v39.1", title: "測試", items: [
      { category: "修正", text: "修1" }, { category: "新增", text: "新1" },
      { category: "優化", text: "優1" }, { category: "修正", text: "修2" }] });
    return Array.from(box.querySelectorAll(".cl-cat-head")).map(h => ({
      text: h.textContent, color: h.style.color, weight: getComputedStyle(h).fontWeight }));
  });
  expect(heads.map(h => h.text)).toEqual(["🟢 新增", "🟣 優化", "🟠 修正"]);
  expect(heads[0].color).not.toBe(heads[1].color);
});

test("管理員整篇貼上解析逐項編輯手機增高", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, {
    user: { uid: "admin1", email: "jerry10655156@gmail.com" }, data: {}, local: {} });
  await page.goto(BASE + encodeURIComponent("管理員") + "/" +
    encodeURIComponent("更新日誌管理") + "/");
  await page.evaluate(() => { document.getElementById("admin-main").hidden = false; });
  const paste = page.locator("#cl-paste");
  await paste.fill("新增：\n- 甲\n調整: 乙\n優化：\n- 丙\n修正：丁");
  const h1 = await paste.evaluate(el => el.getBoundingClientRect().height);
  await paste.fill("新增：\n" + Array.from({ length: 12 }, (_, i) => "- 項目" + i).join("\n"));
  const h2 = await paste.evaluate(el => el.getBoundingClientRect().height);
  expect(h2).toBeGreaterThan(h1);
  await paste.fill("新增：\n- 甲\n調整: 乙\n優化：\n- 丙\n修正：丁");
  await page.locator("#cl-parse").click();
  const rows = page.locator("#cl-items .cl-item-row");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(2).locator("select")).toHaveValue("優化");
  await rows.nth(0).locator("textarea").fill("甲改");
  await page.locator("#cl-preview-btn").click();
  await expect(page.locator("#cl-preview")).toContainText("🟢 新增");
  await expect(page.locator("#cl-preview")).toContainText("甲改");
});

// 更新日誌 Playwright 回歸：假 firebase（記憶體 Firestore/Auth）＋固定日誌檔，
// 實測紅點、進站通知、已讀、帳號切換、頻道頁與方案資料不受影響。不連線上 Firebase、無憑證。
// 執行（tests/ 目錄）：npx playwright test changelog.spec.js --project=chromium
"use strict";
const { test, expect } = require("@playwright/test");

const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" +
  encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const OWNER = "jerry10655156@gmail.com";
/* 只列已上線日誌頁的站；兩站行為必須一致。 */
const SITES = [{ name: "測試版", env: "test", base: BASE, users: "users-test/", ls: "test:",
  read: "changelogRead:test", mains: ["v5", "v4", "v3", "v2", "v1"], dirs: ["正式版/", "正式版/v1/", "正式版/v2/", "正式版/v3/"] },
  { name: "正式版", env: "formal", base: new URL("../", BASE).href, users: "users/", ls: "",
    read: "changelogRead", mains: ["v3", "v2", "v1"], dirs: [] }];

/* ---------- 假 firebase（在頁面載入前注入） ---------- */
function fakeInit(cfg) {
  if (window.__fake) return;
  var data = {};
  Object.keys(cfg.data || {}).forEach(function (k) { data[k] = JSON.parse(JSON.stringify(cfg.data[k])); });
  var listeners = [];      /* auth listeners */
  var snapListeners = [];  /* firestore onSnapshot */
  var delays = {};         /* path 前綴 -> ms（持續，clearDelays 清除） */
  var gates = {};          /* path 前綴 -> {promise, release} 一次性閘門 */
  var failSets = {};       /* path -> 次數 */
  var failGets = cfg.failGets || {}; /* path -> true */
  var currentUser = cfg.user || null;
  var autoId = 0;
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function wait(path) {
    var jobs = [];
    Object.keys(gates).forEach(function (p) {
      if (path.indexOf(p) === 0) { jobs.push(gates[p].promise); delete gates[p]; }
    });
    Object.keys(delays).forEach(function (p) {
      if (path.indexOf(p) === 0 && delays[p] > 0) {
        jobs.push(new Promise(function (r) { setTimeout(r, delays[p]); }));
      }
    });
    return Promise.all(jobs);
  }
  function snap(path) {
    return { id: path.split("/").pop(), exists: path in data,
      data: function () { return clone(data[path]); }, ref: docRef(path) };
  }
  function notify() {
    snapListeners.slice().forEach(function (l) {
      setTimeout(function () { try { l.cb(l.make()); } catch (e) {} }, 0);
    });
  }
  function applySet(path, v, opts) {
    if (failSets[path] > 0) {
      failSets[path]--;
      var e = new Error("unavailable"); e.code = "unavailable"; throw e;
    }
    data[path] = opts && opts.merge ? Object.assign({}, data[path], clone(v)) : clone(v);
    notify();
  }
  function docRef(path) {
    return {
      id: path.split("/").pop(), path: path,
      get: function () { return wait(path).then(function () {
        if (failGets[path]) { var e = new Error("unavailable"); e.code = "unavailable"; throw e; }
        return snap(path); }); },
      set: function (v, opts) {
        return wait(path).then(function () { applySet(path, v, opts); });
      },
      update: function (v) {
        return wait(path).then(function () {
          if (!(path in data)) throw new Error("not-found");
          data[path] = Object.assign({}, data[path], clone(v)); notify();
        });
      },
      delete: function () {
        return wait(path).then(function () { delete data[path]; notify(); });
      },
      collection: function (name) { return collection(path + "/" + name); },
      onSnapshot: function (cb) {
        var l = { cb: cb, make: function () { return snap(path); } };
        snapListeners.push(l);
        setTimeout(function () { try { cb(snap(path)); } catch (e) {} }, 0);
        return function () { snapListeners = snapListeners.filter(function (x) { return x !== l; }); };
      }
    };
  }
  function querySnap(colPath, q) {
    var prefix = colPath + "/";
    var rows = Object.keys(data)
      .filter(function (p) { return p.indexOf(prefix) === 0 && p.slice(prefix.length).indexOf("/") < 0; })
      .map(function (p) { return { p: p, v: data[p] }; });
    q.wheres.forEach(function (w) {
      rows = rows.filter(function (r) {
        if (w[1] === "==") return r.v[w[0]] === w[2];
        if (w[1] === "<") return r.v[w[0]] < w[2];
        if (w[1] === ">") return r.v[w[0]] > w[2];
        return true;
      });
    });
    if (q.order) {
      var f = q.order[0], dir = q.order[1] === "desc" ? -1 : 1;
      rows.sort(function (a, b) { return ((a.v[f] || 0) - (b.v[f] || 0)) * dir; });
    }
    if (q.after !== null && q.order) {
      var af = q.order[0];
      rows = rows.filter(function (r) {
        return q.order[1] === "desc" ? r.v[af] < q.after : r.v[af] > q.after;
      });
    }
    if (q.lim !== Infinity) rows = rows.slice(0, q.lim);
    var docs = rows.map(function (r) { return snap(r.p); });
    return { docs: docs, empty: docs.length === 0, size: docs.length,
      forEach: function (fn) { docs.forEach(fn); } };
  }
  function makeQuery(colPath, q) {
    q = q || { wheres: [], order: null, lim: Infinity, after: null };
    return {
      where: function (f, op, v) { q.wheres.push([f, op, v]); return makeQuery(colPath, q); },
      orderBy: function (f, dir) { q.order = [f, dir || "asc"]; return makeQuery(colPath, q); },
      limit: function (n) { q.lim = n; return makeQuery(colPath, q); },
      startAfter: function (s) {
        q.after = s && s.data ? s.data()[q.order[0]] : s;
        return makeQuery(colPath, q);
      },
      get: function () { return wait(colPath).then(function () { return querySnap(colPath, q); }); },
      onSnapshot: function (cb) {
        var l = { cb: cb, make: function () { return querySnap(colPath, q); } };
        snapListeners.push(l);
        setTimeout(function () { try { cb(querySnap(colPath, q)); } catch (e) {} }, 0);
        return function () { snapListeners = snapListeners.filter(function (x) { return x !== l; }); };
      }
    };
  }
  function collection(path) {
    var base = makeQuery(path);
    base.doc = function (id) { return docRef(path + "/" + (id === undefined ? "auto" + (++autoId) : id)); };
    base.add = function (v) {
      var ref = base.doc();
      return ref.set(v).then(function () { return ref; });
    };
    return base;
  }
  var db = {
    collection: collection,
    runTransaction: function (fn) {
      var writes = [];
      var tx = {
        get: function (ref) { return wait(ref.path).then(function () { return snap(ref.path); }); },
        create: function (ref, v) { writes.push(function () {
          if (ref.path in data) throw new Error("already-exists");
          data[ref.path] = clone(v);
        }); },
        set: function (ref, v, opts) { writes.push(function () { applySet(ref.path, v, opts); }); },
        update: function (ref, v) { writes.push(function () {
          if (!(ref.path in data)) throw new Error("not-found");
          data[ref.path] = Object.assign({}, data[ref.path], clone(v));
        }); },
        delete: function (ref) { writes.push(function () { delete data[ref.path]; }); }
      };
      return Promise.resolve().then(function () { return fn(tx); }).then(function (result) {
        writes.forEach(function (w) { w(); });
        notify();
        return result;
      });
    }
  };
  var heldAuth = [];
  var auth = {
    get currentUser() { return currentUser; },
    onAuthStateChanged: function (cb) {
      listeners.push(cb);
      var fire = function () { try { cb(currentUser); } catch (e) {} };
      if (cfg.authHold) heldAuth.push(fire); else setTimeout(fire, 0); /* authHold：由測試 releaseAuth() 放行，不靠時間差 */
      return function () { listeners = listeners.filter(function (x) { return x !== cb; }); };
    },
    signOut: function () { window.__fake.setUser(null); return Promise.resolve(); },
    signInWithPopup: function () { return Promise.reject(new Error("mock")); },
    signInWithRedirect: function () { return Promise.resolve(); },
    getRedirectResult: function () { return Promise.resolve(null); }
  };
  function firestoreFn() { return db; }
  firestoreFn.FieldValue = { serverTimestamp: function () { return Date.now(); } };
  function authFn() { return auth; }
  authFn.GoogleAuthProvider = function () {};
  window.firebase = {
    apps: [],
    initializeApp: function () { if (!window.firebase.apps.length) window.firebase.apps.push({}); },
    auth: authFn,
    firestore: firestoreFn
  };
  window.__fake = {
    data: data,
    seed: function (path, v) { data[path] = clone(v); notify(); },
    remove: function (path) { delete data[path]; notify(); },
    get: function (path) { return clone(data[path]); },
    setUser: function (user) {
      currentUser = user;
      listeners.slice().forEach(function (cb) {
        setTimeout(function () { try { cb(currentUser); } catch (e) {} }, 0);
      });
    },
    delay: function (prefix, ms) { delays[prefix] = ms; },
    clearDelays: function () { delays = {}; },
    releaseAuth: function () { heldAuth.splice(0).forEach(function (f) { f(); }); },
    gateNext: function (prefix) {
      var release;
      gates[prefix] = { promise: new Promise(function (r) { release = r; }) };
      gates[prefix].release = release;
    },
    releaseGate: function (prefix) {
      if (gates[prefix]) gates[prefix].release();
    },
    failNextSet: function (path) { failSets[path] = (failSets[path] || 0) + 1; }
  };
  try {
    if (!sessionStorage.getItem("__clSeeded")) {
      sessionStorage.setItem("__clSeeded", "1");
      localStorage.clear();
      Object.keys(cfg.local || {}).forEach(function (k) { localStorage.setItem(k, cfg.local[k]); });
    }
  } catch (e) {}
}

/* global MutationObserver */
/* 固定日誌檔：v1.0.1…v1.0.n，seq 1…n；只有最新一筆可帶通知。 */
function logs(env, n, popupLatest) {
  return Array.from({ length: n }, (_, i) => ({ env, version: "v1.0." + (i + 1), seq: i + 1,
    popup: i + 1 === n && !!popupLatest, date: "2026-12-2" + i, title: "標題" + (i + 1),
    items: [{ category: "新增", text: "項目" + (i + 1) }] })).reverse();
}
const jsonJs = (entries) => "window.ChangelogHistoryData=" + JSON.stringify(entries) + ";";
/* cfg.entries 省略時使用網站真正的日誌檔；cfg.noFirebase 模擬 Firebase 載入失敗。 */
async function open(page, cfg, url) {
  await page.route("**gstatic.com/**", (r) => r.abort());
  await page.unroute("**/shared/changelog-history-data.js*");
  if (cfg.entries) await page.route("**/shared/changelog-history-data.js*", (r) =>
    r.fulfill({ contentType: "text/javascript; charset=utf-8", body: jsonJs(cfg.entries) }));
  if (!cfg.noFirebase) await page.addInitScript(fakeInit, cfg);
  await page.goto(url);
}
const state = (page) => page.evaluate(() => window.Changelog && window.Changelog.getState());
const fakeGet = (page, path) => page.evaluate((p) => window.__fake.get(p), path);
const ls = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const popup = (page) => page.locator(".changelog-overlay .changelog-dialog");
const channel = (page) => page.locator("#changelog-channel");
const dot = (page) => page.locator("#changelog-entry .changelog-dot");
const A = { uid: "userA", email: "a@example.com" }, B = { uid: "userB", email: "b@example.com" };

for (const SITE of SITES) test.describe(SITE.name, () => {
const HOME = SITE.base, CHANNEL_PAGE = SITE.base + encodeURIComponent("更新日誌") + "/";
const L = (n, p) => logs(SITE.env, n, p);
const settled = (page) => expect.poll(async () => { const s = await state(page); return !!s && s.authKnown && !!s.meta; }).toBe(true);

test("首次使用只通知最新版一次：關閉後換頁不再跳、紅點保留，進詳細才已讀", async ({ page }) => {
  await open(page, { entries: L(3, true), user: null }, HOME);
  await expect(popup(page)).toContainText("更新通知");
  await expect(popup(page)).toContainText("v1.0.3 標題3");
  await expect(popup(page)).not.toContainText("項目3"); /* 只通知，不顯示完整內容 */
  await expect(dot(page)).toBeVisible();
  await popup(page).getByRole("button", { name: "關閉" }).click();
  await expect(popup(page)).toHaveCount(0);
  await expect(dot(page)).toBeVisible();
  expect(await ls(page, SITE.read)).toBeNull();
  await page.goto(SITE.base + encodeURIComponent("星痕計算機") + "/");
  await settled(page);
  await expect(dot(page)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(popup(page)).toHaveCount(0); /* 同一台裝置同一版只跳一次 */
  await page.click("#changelog-entry");
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await expect(dot(page)).toBeVisible(); /* 只看列表不標已讀 */
  await channel(page).locator(".cl-card").first().click();
  await expect(page).toHaveURL(/\/v1\/$/);
  await expect.poll(() => ls(page, SITE.read)).toBe("3");
  await expect(dot(page)).toBeHidden();
});

test("關閉舊版通知後，發新版會再通知一次", async ({ page }) => {
  await open(page, { entries: L(2, true), user: null, local: { [SITE.read]: "1" } }, HOME);
  await popup(page).getByRole("button", { name: "關閉" }).click();
  await open(page, { entries: L(3, true), user: null }, HOME);
  await expect(popup(page)).toContainText("v1.0.3");
});

test("不需通知的更新只亮紅點，進詳細後消除", async ({ page }) => {
  await open(page, { entries: L(2, false), user: null, local: { [SITE.read]: "1" } }, HOME);
  await expect(dot(page)).toBeVisible();
  await expect(popup(page)).toHaveCount(0);
  await page.click("#changelog-entry");
  await channel(page).locator(".cl-card").first().click();
  await expect(channel(page)).toContainText("項目2");
  await expect(channel(page)).toContainText("項目1");
  await expect(dot(page)).toBeHidden();
  expect((await state(page)).readSeq).toBe(2);
  await page.keyboard.press("Escape"); /* 頻道頁 Esc 不關閉 */
  await expect(channel(page)).toBeVisible();
});

test("新訪客遇到不需通知的更新：不亮紅點並以此版為基準", async ({ page }) => {
  await open(page, { entries: L(2, false), user: null }, HOME);
  await expect.poll(() => ls(page, SITE.read)).toBe("2");
  await expect(dot(page)).toBeHidden();
  await expect(popup(page)).toHaveCount(0);
});

test("前往更新日誌：直達該版詳細並標已讀", async ({ page }) => {
  await open(page, { entries: L(2, true), user: null, local: { [SITE.read]: "1" } }, HOME);
  await popup(page).getByRole("button", { name: "前往更新日誌" }).click();
  await expect(page).toHaveURL(/\/v1\/$/);
  await expect(channel(page)).toContainText("項目2");
  await expect.poll(() => ls(page, SITE.read)).toBe("2");
  await expect(popup(page)).toHaveCount(0); /* 頻道頁內不跳通知 */
});

test("問題回報面板開啟中通知延後，關閉後再跳", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => document.body.classList.add("pr-open"));
  });
  await open(page, { entries: L(2, true), user: null, local: { [SITE.read]: "1" } }, HOME);
  await settled(page);
  await page.waitForTimeout(1200);
  await expect(popup(page)).toHaveCount(0);
  await page.evaluate(() => document.body.classList.remove("pr-open"));
  await expect(popup(page)).toBeVisible({ timeout: 4000 });
});

test("Esc 只關通知，不標已讀", async ({ page }) => {
  await open(page, { entries: L(2, true), user: null, local: { [SITE.read]: "1" } }, HOME);
  await expect(popup(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popup(page)).toHaveCount(0);
  expect((await state(page)).readSeq).toBe(1);
  await expect(dot(page)).toBeVisible();
});

test("已在別台讀過的登入者：身分確認前不得先跳通知", async ({ page }) => {
  await page.addInitScript(() => {
    window.__popupSeen = 0;
    new MutationObserver(() => { if (document.querySelector(".changelog-overlay")) window.__popupSeen++; })
      .observe(document, { childList: true, subtree: true });
  });
  await open(page, { entries: L(2, true), user: A, authHold: true,
    data: { [SITE.users + "userA"]: { changelogReadSeq: 2 } } }, HOME);
  await expect.poll(async () => !!(await state(page))).toBe(true); /* 日誌程式已載入、身分仍未確認 */
  await page.waitForTimeout(400);
  expect((await state(page)).authKnown).toBe(false);
  expect(await page.evaluate(() => window.__popupSeen)).toBe(0);
  await page.evaluate(() => window.__fake.releaseAuth());
  await settled(page);
  await expect(dot(page)).toBeHidden();
  expect(await page.evaluate(() => window.__popupSeen)).toBe(0);
});

test("雲端已讀讀取失敗：無從判斷時不亮紅點也不跳通知", async ({ page }) => {
  await open(page, { entries: L(2, true), user: A, failGets: { [SITE.users + "userA"]: true } }, HOME);
  await expect.poll(async () => (await state(page)).uid).toBe("userA");
  await page.waitForTimeout(500);
  await expect(popup(page)).toHaveCount(0);
  await expect(dot(page)).toBeHidden();
});

test("帳號切換 A→B（通知開啟中）：關舊通知、不把 A 的狀態寫入 B", async ({ page }) => {
  const kept = { changelogReadSeq: 2, keep: [{ id: "b" }] };
  await open(page, { entries: L(2, true), user: A, data: {
    [SITE.users + "userA"]: { changelogReadSeq: 1 }, [SITE.users + "userB"]: kept } }, HOME);
  await expect(popup(page)).toContainText("v1.0.2");
  await page.evaluate((u) => window.__fake.setUser(u), B);
  await expect.poll(async () => (await state(page)).uid).toBe("userB");
  await expect(popup(page)).toHaveCount(0);
  await expect.poll(async () => (await state(page)).readSeq).toBe(2);
  await expect(dot(page)).toBeHidden();
  expect(await fakeGet(page, SITE.users + "userB")).toEqual(kept);
  expect((await fakeGet(page, SITE.users + "userA")).changelogReadSeq).toBe(1);
});

test("同步進行中切換帳號：舊帳號的延遲回應丟棄", async ({ page }) => {
  await page.addInitScript((p) => {
    const iv = setInterval(() => {
      if (window.__fake) { window.__fake.delay(p, 900); clearInterval(iv); }
    }, 5);
  }, SITE.users + "userA");
  await open(page, { entries: L(2, false), user: A, data: {
    [SITE.users + "userA"]: { changelogReadSeq: 2 }, [SITE.users + "userB"]: { changelogReadSeq: 0 } } }, HOME);
  await expect.poll(async () => (await state(page)).uid).toBe("userA");
  await page.evaluate((u) => window.__fake.setUser(u), B);
  await expect.poll(async () => (await state(page)).uid).toBe("userB");
  await page.waitForTimeout(1100);
  expect((await state(page)).readSeq).toBe(0);
  await expect(dot(page)).toBeVisible();
});

test("訪客→登入→登出：已讀不沿用前一身分", async ({ page }) => {
  await open(page, { entries: L(2, false), user: null, local: { [SITE.read]: "0" },
    data: { [SITE.users + "userA"]: { changelogReadSeq: 2 } } }, HOME);
  await expect(dot(page)).toBeVisible();
  await page.evaluate((u) => window.__fake.setUser(u), A);
  await expect.poll(async () => (await state(page)).readSeq).toBe(2);
  await expect(dot(page)).toBeHidden();
  await page.evaluate(() => window.__fake.setUser(null));
  await expect.poll(async () => (await state(page)).uid).toBeNull();
  await expect(dot(page)).toBeVisible();
  expect((await state(page)).readSeq).toBe(0);
});

test("離線已讀佇列：雲端寫入失敗後，重新連線補寫", async ({ page }) => {
  const doc = SITE.users + "userA";
  await open(page, { entries: L(2, false), user: A, authHold: true,
    data: { [doc]: { changelogReadSeq: 1, keep: 1 } } }, CHANNEL_PAGE + "v1/");
  await page.evaluate((p) => window.__fake.failNextSet(p), doc);
  await page.evaluate(() => window.__fake.releaseAuth());
  await expect.poll(() => ls(page, SITE.read + ":userA")).toBe("2"); /* 排入待寫 */
  expect((await fakeGet(page, doc)).changelogReadSeq).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(async () => (await fakeGet(page, doc)).changelogReadSeq).toBe(2);
  expect((await fakeGet(page, doc)).keep).toBe(1); /* 其他欄位不動 */
  await expect.poll(() => ls(page, SITE.read + ":userA")).toBeNull();
});

test("詳細渲染失敗保留未讀與列表", async ({ page }) => {
  const bad = L(2, false); bad[0].items = "壞資料";
  await open(page, { entries: bad, user: null, local: { [SITE.read]: "1" } }, CHANNEL_PAGE + "v1/");
  await expect(channel(page)).toContainText("未讀狀態保留");
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await settled(page);
  expect((await state(page)).readSeq).toBe(1);
  await expect(dot(page)).toBeVisible();
});

test("Firebase 載入失敗：日誌照常可看，不跳通知、不報錯", async ({ page }) => {
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await open(page, { entries: L(2, true), noFirebase: true }, HOME);
  await page.click("#changelog-entry");
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await expect(popup(page)).toHaveCount(0);
  await channel(page).locator(".cl-card").first().click();
  await expect(channel(page)).toContainText("項目2");
  expect(errors).toEqual([]);
});

test("日誌檔載入失敗：頻道頁說明原因，不跳通知", async ({ page }) => {
  await page.addInitScript(fakeInit, { user: null });
  await page.route("**gstatic.com/**", (r) => r.abort());
  await page.route("**/shared/changelog-history-data.js*", (r) => r.abort());
  await page.goto(CHANNEL_PAGE);
  await expect(channel(page)).toContainText("載入失敗");
  await expect(popup(page)).toHaveCount(0);
});

test("入口在匯入下面、管理員上面，三種身分都看得到，且沒有日誌管理入口", async ({ page }) => {
  await open(page, { user: { uid: "admin1", email: OWNER },
    data: { [SITE.users + "admin1"]: { changelogReadSeq: 999 } } }, HOME);
  await expect(page.locator('#sidebar a.admin-only').first()).toBeVisible();
  await expect(page.locator("#sidebar a", { hasText: "更新日誌管理" })).toHaveCount(0); // 逐個選項看：「更新日誌」後面就是「管理員」，整段文字會連在一起
  for (const user of [undefined, A, null]) {
    if (user !== undefined) await page.evaluate((u) => window.__fake.setUser(u), user);
    await expect(page.locator("#changelog-entry")).toHaveCount(1);
    await expect(page.locator("#changelog-entry")).toBeVisible();
    await expect(page.locator("#changelog-entry")).toContainText("更新日誌");
  }
  expect(await page.evaluate(() => [document.querySelector("#sidebar .brand").nextElementSibling.textContent.trim(), document.getElementById("changelog-entry").nextElementSibling.textContent.trim()])).toEqual(["目錄", "管理員"]); // 目錄最上面、日誌在匯入下面、管理員上面（宇澤 2026-12-30）
  await page.keyboard.press("Escape");
  await page.click("#sidebar .test-badge"); /* 版本標籤也可點 */
  await expect(channel(page)).toBeVisible();
});

test("真實日誌：圖鑑、搜尋、直達網址、重新整理與返回", async ({ page }) => {
  await open(page, { user: null, local: { [SITE.read]: "999" } }, CHANNEL_PAGE);
  await expect(channel(page).locator(".cl-card-ver")).toHaveText(SITE.mains);
  await expect(channel(page)).not.toContainText("管理員");
  await channel(page).locator(".cl-search").fill("v39.1");
  await expect(channel(page)).toContainText("查無符合的更新紀錄"); /* 不認內部舊版號 */
  await channel(page).locator(".cl-search").fill("裝備");
  await expect(channel(page).locator(".cl-card")).toHaveCount(1);
  await channel(page).locator(".cl-search").fill("");
  await channel(page).locator(".cl-card").first().click();
  await expect(page).toHaveURL(new RegExp("/" + SITE.mains[0] + "/$"));
  await expect(channel(page)).toContainText("新增裝備計算機");
  await expect(channel(page)).toContainText("🟢 新增");
  const heads = await channel(page).locator(".cl-ver").allTextContents();
  expect(new Set(heads).size).toBe(heads.length);
  await page.reload();
  await expect(channel(page)).toContainText("新增裝備計算機");
  await channel(page).locator(".cl-back").click();
  await expect(page).toHaveURL(CHANNEL_PAGE);
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp("/" + SITE.mains[0] + "/$"));
});

test("實體目錄全部可直達、無 404，返回時恢復捲動位置", async ({ page }) => {
  const bad = [];
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith("http://127.0.0.1")) bad.push(r.status() + " " + r.url());
  });
  await page.setViewportSize({ width: 390, height: 420 });
  await open(page, { user: null, local: { [SITE.read]: "999" } }, CHANNEL_PAGE);
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
  await channel(page).locator(".cl-card").last().click();
  await expect(channel(page).locator(".cl-back")).toBeVisible();
  await channel(page).locator(".cl-back").click();
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
  for (const rel of SITE.mains.map((v) => v + "/").concat(SITE.dirs)) {
    await page.goto(CHANNEL_PAGE + encodeURI(rel));
    await expect(channel(page).locator(".cl-card, .cl-back").first()).toBeVisible();
    await expect(channel(page)).not.toContainText("查無此主版本");
    expect(page.url()).not.toContain("?");
  }
  expect(bad).toEqual([]);
});

/* 已讀標記與方案同在 users 文件：帳號只有標記、沒有方案時，計算機不得把本機方案當成該清掉。 */
for (const c of [["刷怪計算機", "shuaguai"], ["萬妖果計算機", "wanyaoguo"], ["星痕計算機", "xinghen"], ["寵物計算機", "chongwu"], ["裝備計算機", "zhuangbei"]])
  test("雲端只有已讀標記時，" + c[0] + "本機方案保留", async ({ page }) => {
    const key = SITE.ls + "userA:" + c[1] + ".presets.v1";
    const preset = [{ id: 987654321, name: "我的方案", state: {}, updated_at: 1700000000000 }];
    await open(page, { entries: L(2, false), user: A, data: { [SITE.users + "userA"]: { changelogReadSeq: 1 } },
      local: { [SITE.ls + "currentUid"]: "userA", [key]: JSON.stringify(preset), [SITE.read]: "1" } }, SITE.base + encodeURIComponent(c[0]) + "/");
    await settled(page);
    await page.waitForTimeout(1500);
    const after = JSON.parse(await ls(page, key));
    expect(after.map((p) => p.name)).toEqual(["我的方案"]);
    expect((await fakeGet(page, SITE.users + "userA")).changelogReadSeq).toBe(1);
  });

test("側欄獨立捲動：實際滾輪/觸控捲到底、主頁不跟著捲、底部主題鈕可操作", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1280, height: 260 }); /* 側欄會跟著視窗縮小，要矮到連最小都放不下才會捲 */
  await open(page, { entries: L(1, false), user: null, local: { [SITE.read]: "1" } }, HOME);
  const side = page.locator("#sidebar");
  await expect(side).toBeVisible();
  const box = await side.boundingBox();
  const mainBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 600);
  await expect.poll(() => side.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect.poll(() => side.evaluate((el) =>
    el.scrollTop + el.clientHeight >= el.scrollHeight - 2)).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(mainBefore);
  const themeBefore = await page.evaluate(() =>
    document.documentElement.getAttribute("data-theme"));
  await page.locator("#sidebar .btn-theme").click();
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.getAttribute("data-theme"))).not.toBe(themeBefore);

  /* 手機觸控：Chromium 以 CDP 真實觸控輸入滑動；其他瀏覽器驗證觸控捲動樣式
     （-webkit-overflow-scrolling/overscroll）與入口可操作，觸控滑動由 Chromium 每輪覆蓋。 */
  await page.setViewportSize({ width: 390, height: 360 });
  await page.goto(HOME);
  await page.locator("#btn-menu").click();
  await expect(side).toBeVisible();
  await page.waitForTimeout(300); /* 側欄滑入動畫 */
  if (browserName === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    const swipe = async () => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart",
        touchPoints: [{ x: 110, y: 300, id: 1 }] });
      for (let y = 280; y >= 80; y -= 40)
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
          touchPoints: [{ x: 110, y, id: 1 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    for (let i = 0; i < 6; i++) {
      await swipe();
      const atBottom = await side.evaluate((el) =>
        el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
      if (atBottom) break;
    }
    await expect.poll(() => side.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect.poll(() => side.evaluate((el) =>
      el.scrollTop + el.clientHeight >= el.scrollHeight - 2)).toBe(true);
  } else {
    const css = await side.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { overflowY: cs.overflowY, overscroll: cs.overscrollBehaviorY || cs.overscrollBehavior };
    });
    expect(css.overflowY).toBe("auto");
    expect(css.overscroll).toContain("contain");
    await side.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  }
  const theme2 = await page.evaluate(() =>
    document.documentElement.getAttribute("data-theme"));
  await page.locator("#sidebar .btn-theme").click();
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.getAttribute("data-theme"))).not.toBe(theme2);
});
});

test("測試版：可切換看正式版紀錄，看正式版不影響測試版已讀", async ({ page }) => {
  const S = SITES[0], CH = S.base + encodeURIComponent("更新日誌") + "/";
  await open(page, { user: null, local: { [S.read]: "1" } }, CH);
  await channel(page).getByRole("button", { name: "正式版" }).click();
  await expect(page).toHaveURL(CH + encodeURIComponent("正式版") + "/");
  await expect(channel(page).locator(".cl-card-ver")).toHaveText(["v3", "v2", "v1"]);
  await channel(page).locator(".cl-card").first().click();
  await expect(page).toHaveURL(CH + encodeURIComponent("正式版") + "/v3/");
  await expect(channel(page)).toContainText("v3.0.0");
  await expect(channel(page)).not.toContainText("v5.1.0");
  await page.waitForTimeout(300);
  expect(await ls(page, S.read)).toBe("1");
  await channel(page).locator(".cl-back").click();
  await channel(page).getByRole("button", { name: "測試版" }).click();
  await expect(page).toHaveURL(CH);
});

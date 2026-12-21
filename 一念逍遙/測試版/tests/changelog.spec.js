// v39 B-011 更新日誌 Playwright 整合回歸：route mock 擋 gstatic、注入假 firebase
// （記憶體 Firestore/Auth compat 介面），真測發布/草稿/預覽/紅點/已讀/彈窗互斥/
// Esc 逐層/帳號切換競態/管理員分頁。不連線上 Firebase、無憑證。
// 執行（tests/ 目錄）：npx playwright test changelog.spec.js --project=chromium
"use strict";
const { test, expect } = require("@playwright/test");

const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" +
  encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const CHANNEL_PAGE = BASE + encodeURIComponent("更新日誌") + "/";
const ADMIN_PAGE = BASE + encodeURIComponent("管理員") + "/" + encodeURIComponent("更新日誌管理") + "/";
const OWNER = "jerry10655156@gmail.com";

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
      get: function () { return wait(path).then(function () { return snap(path); }); },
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
  var auth = {
    get currentUser() { return currentUser; },
    onAuthStateChanged: function (cb) {
      listeners.push(cb);
      setTimeout(function () { try { cb(currentUser); } catch (e) {} }, 0);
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

function entry(seq, popup) {
  return { seq, version: "v" + seq, title: "標題" + seq,
    items: [{ category: "新增", text: "項目" + seq }], popup: !!popup,
    publishedAt: 1700000000000 + seq, updatedAt: 1700000000000 + seq };
}
function seedEntries(n, popupLatest) {
  const data = {};
  for (let s = 1; s <= n; s++) data["changelog-test/" + s] = entry(s, s === n && popupLatest);
  data["public/changelog-test-meta"] = { maxSeq: n, latestSeq: n, latestVersion: "v" + n,
    latestPopup: !!popupLatest, revision: 10, updatedAt: 1 };
  return data;
}
async function open(page, cfg, url) {
  await page.route("**gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, cfg);
  await page.goto(url || BASE);
}
const state = (page) => page.evaluate(() => window.Changelog && window.Changelog.getState());
const fakeGet = (page, path) => page.evaluate((p) => window.__fake.get(p), path);
const popup = (page) => page.locator(".changelog-overlay .changelog-dialog");
const channel = (page) => page.locator("#changelog-channel");
const dot = (page) => page.locator("#changelog-entry .changelog-dot");

test("首次使用只彈最新版通知，關閉不消失、進詳細才已讀", async ({ page }) => {
  await open(page, { data: seedEntries(3, true), user: null });
  await expect(popup(page)).toBeVisible();
  await expect(popup(page)).toContainText("更新通知");
  await expect(popup(page)).toContainText("v1.0.2");
  await expect(popup(page)).not.toContainText("項目3"); /* 彈窗僅通知，不顯示完整內容 */
  await expect(dot(page)).toBeVisible();
  await popup(page).getByRole("button", { name: "關閉" }).click();
  await expect(popup(page)).toHaveCount(0);
  await expect(dot(page)).toBeVisible(); /* 關閉不消失：紅點保留 */
  expect(await page.evaluate(() => localStorage.getItem("changelogRead:test"))).toBeNull();
  await page.click("#changelog-entry"); /* 永久入口進獨立頻道頁 */
  await expect(channel(page)).toBeVisible();
  await expect(channel(page)).toContainText("v5");
  await expect(dot(page)).toBeVisible(); /* 只看列表不標已讀 */
  await channel(page).locator(".cl-card").filter({ hasText: "從刷怪到四大計算機" }).click();
  await expect(page).toHaveURL(/\/v1\/$/);
  await expect(channel(page).locator(".cl-back")).toBeVisible(); /* 詳細成功渲染 */
  await expect.poll(() => page.evaluate(() => localStorage.getItem("changelogRead:test"))).toBe("3");
  await expect(dot(page)).toBeHidden(); /* 進詳細才標 */
});

test("popup=false 未讀亮紅點不彈窗，進詳細後消除", async ({ page }) => {
  await open(page, { data: seedEntries(2, false), user: null,
    local: { "changelogRead:test": "1" } });
  await expect(dot(page)).toBeVisible();
  await expect(popup(page)).toHaveCount(0);
  await page.click("#changelog-entry");
  await expect(channel(page)).toBeVisible();
  await channel(page).locator(".cl-card").filter({ hasText: "從刷怪到四大計算機" }).click();
  await expect(channel(page)).toContainText("標題2");
  await expect(channel(page)).toContainText("標題1");
  await expect(dot(page)).toBeHidden();
  expect((await state(page)).readSeq).toBe(2);
  await page.keyboard.press("Escape"); /* 頻道頁 Esc 不關閉移除 */
  await expect(channel(page)).toBeVisible();
});

test("彈窗通知期間發布新版：關閉不標已讀，紅點保留", async ({ page }) => {
  await open(page, { data: seedEntries(2, true), user: null,
    local: { "changelogRead:test": "1" } });
  await expect(popup(page)).toContainText("v1.0.1");
  /* 閱讀期間他裝置發布 seq3 並重同步（meta 已更新、彈窗仍顯示 v2） */
  await page.evaluate(() => {
    window.__fake.seed("changelog-test/3", { seq: 3, version: "v3", title: "標題3",
      items: [{ category: "修正", text: "項目3" }], popup: true, publishedAt: 3, updatedAt: 3 });
    window.__fake.seed("public/changelog-test-meta", { maxSeq: 3, latestSeq: 3,
      latestVersion: "v3", latestPopup: true, revision: 11, updatedAt: 2 });
    return window.Changelog.sync(true);
  });
  await expect.poll(async () => (await state(page)).meta.latestSeq).toBe(3);
  await expect(popup(page)).toContainText("v1.0.1");
  await popup(page).getByRole("button", { name: "關閉" }).click();
  await expect(popup(page)).toHaveCount(0);
  expect((await state(page)).readSeq).toBe(1); /* 關閉不標已讀 */
  expect(await page.evaluate(() => localStorage.getItem("changelogRead:test"))).toBe("1");
  await expect(dot(page)).toBeVisible();
});

test("前往更新日誌：跳頻道詳細且只標實際通知版，不誤標新版", async ({ page }) => {
  await open(page, { data: seedEntries(2, true), user: null,
    local: { "changelogRead:test": "1" } });
  await expect(popup(page)).toContainText("v1.0.1");
  /* meta 已指向 seq3 但條目已被刪除（歷史實際只渲染到 v2） */
  await page.evaluate(() => {
    window.__fake.seed("public/changelog-test-meta", { maxSeq: 3, latestSeq: 3,
      latestVersion: "v3", latestPopup: true, revision: 11, updatedAt: 2 });
    return window.Changelog.sync(true);
  });
  await popup(page).getByRole("button", { name: "前往更新日誌" }).click();
  await expect(channel(page)).toBeVisible();
  await expect(channel(page)).toContainText("標題2"); /* 直達 v2 所屬主版本詳細 */
  await expect.poll(async () => (await state(page)).readSeq).toBe(2);
  expect(await page.evaluate(() => localStorage.getItem("changelogRead:test"))).toBe("2");
});

test("問題回報面板開啟中彈窗延後，關閉後再彈（互斥）", async ({ page }) => {
  const cfg = { data: seedEntries(2, true), user: null,
    local: { "changelogRead:test": "1" } };
  await page.route("**gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, cfg);
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => document.body.classList.add("pr-open"));
  });
  await page.goto(BASE);
  await page.waitForTimeout(1500);
  await expect(popup(page)).toHaveCount(0);
  await page.evaluate(() => document.body.classList.remove("pr-open"));
  await expect(popup(page)).toBeVisible({ timeout: 4000 });
  await expect(popup(page)).toContainText("v1.0.1");
});

test("Esc 逐層：彈窗 Esc 只關通知不標已讀，頻道頁 Esc 不移除", async ({ page }) => {
  await open(page, { data: seedEntries(2, true), user: null,
    local: { "changelogRead:test": "1" } });
  await expect(popup(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popup(page)).toHaveCount(0);
  expect((await state(page)).readSeq).toBe(1);
  await expect(dot(page)).toBeVisible();
  await page.click("#changelog-entry");
  await expect(channel(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(channel(page)).toBeVisible();
  await expect(page.locator("#sidebar")).toBeVisible();
});

test("帳號切換 A→B（彈窗開啟中）：關舊彈窗、不把 A 已讀寫入 B", async ({ page }) => {
  const data = seedEntries(2, true);
  data["users-test/userA"] = { changelogReadSeq: 1 };
  data["users-test/userB"] = { changelogReadSeq: 2, testPresets: [{ id: "b" }] };
  await open(page, { data, user: { uid: "userA", email: "a@example.com" },
    local: { "changelogRead:test": "1" } });
  await expect(popup(page)).toContainText("v1.0.1");
  await page.evaluate(() =>
    window.__fake.setUser({ uid: "userB", email: "b@example.com" }));
  await expect.poll(async () => (await state(page)).uid).toBe("userB");
  await expect(popup(page)).toHaveCount(0);
  await expect(dot(page)).toBeHidden();
  expect((await state(page)).readSeq).toBe(2);
  expect(await fakeGet(page, "users-test/userB"))
    .toEqual({ changelogReadSeq: 2, testPresets: [{ id: "b" }] });
  expect((await fakeGet(page, "users-test/userA")).changelogReadSeq).toBe(1);
});

test("同步進行中切換帳號：舊延遲回應丟棄並排隊重同步 B", async ({ page }) => {
  const data = seedEntries(2, false);
  data["users-test/userA"] = { changelogReadSeq: 2 };
  data["users-test/userB"] = { changelogReadSeq: 0 };
  await page.route("**gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, { data,
    user: { uid: "userA", email: "a@example.com" },
    local: { "changelogRead:test": "0" } });
  await page.addInitScript(() => {
    /* A 的已讀雲端回應延遲，切換發生在同步進行中 */
    const iv = setInterval(() => {
      if (window.__fake) { window.__fake.delay("users-test/userA", 900); clearInterval(iv); }
    }, 5);
  });
  await page.goto(BASE);
  await page.waitForTimeout(250);
  await page.evaluate(() =>
    window.__fake.setUser({ uid: "userB", email: "b@example.com" }));
  await expect.poll(async () => (await state(page)).uid, { timeout: 6000 }).toBe("userB");
  await expect.poll(async () => (await state(page)).readSeq, { timeout: 6000 }).toBe(0);
  await expect(dot(page)).toBeVisible();
});

test("訪客→登入與登入→登出：已讀不沿用前一身分", async ({ page }) => {
  const data = seedEntries(2, false);
  data["users-test/userA"] = { changelogReadSeq: 2 };
  await open(page, { data, user: null, local: { "changelogRead:test": "0" } });
  await expect(dot(page)).toBeVisible();
  await page.evaluate(() =>
    window.__fake.setUser({ uid: "userA", email: "a@example.com" }));
  await expect.poll(async () => (await state(page)).uid).toBe("userA");
  await expect(dot(page)).toBeHidden();
  await page.evaluate(() => window.__fake.setUser(null));
  await expect.poll(async () => (await state(page)).uid).toBeNull();
  await expect(dot(page)).toBeVisible();
  expect((await state(page)).readSeq).toBe(0);
});

test("離線已讀佇列：online 事件重同步並寫回雲端", async ({ page }) => {
  const data = seedEntries(2, true);
  data["users-test/userA"] = { changelogReadSeq: 1 };
  await open(page, { data, user: { uid: "userA", email: "a@example.com" },
    local: { "changelogRead:test": "1" } });
  await expect(popup(page)).toContainText("v1.0.1");
  await page.evaluate(() => window.__fake.failNextSet("users-test/userA"));
  await popup(page).getByRole("button", { name: "前往更新日誌" }).click();
  await expect(channel(page)).toBeVisible();
  /* 前往時已讀佇列寫入 pending，頻道頁同步成功後清除並寫回雲端 */
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(async () =>
    (await fakeGet(page, "users-test/userA")).changelogReadSeq).toBe(2);
});

test("管理員：草稿/預覽/發布，草稿不進已發布清單", async ({ page }) => {
  const data = seedEntries(1, false);
  data["users-test/admin1"] = { changelogReadSeq: 1 };
  await open(page, { data, user: { uid: "admin1", email: OWNER },
    local: { "changelogRead:test": "1" } }, ADMIN_PAGE);
  await expect(page.locator("#admin-main")).toBeVisible();
  await expect(page.locator("#cl-entries")).toContainText("v1");
  await expect(page.locator("#admin-main")).toContainText("步驟 1：版本與標題");
  await expect(page.locator("#admin-main")).toContainText("步驟 2：整篇貼上");
  await expect(page.locator("#admin-main")).toContainText("步驟 3：預覽與發布");
  await page.fill("#cl-version", "v2");
  await page.fill("#cl-title", "第二版標題");
  await page.fill("#cl-paste", "新增：\n- 新功能項目\n其他：\n- 請留意");
  await page.click("#cl-parse");
  await expect(page.locator("#cl-advanced")).toHaveJSProperty("open", true);
  await page.check("#cl-popup");
  await page.click("#cl-preview-btn");
  await expect(page.locator("#cl-preview")).toContainText("第二版標題");
  await expect(page.locator("#cl-preview")).toContainText("🟢 新增");
  await expect(page.locator("#cl-preview")).toContainText("⚪ 其他");
  await expect(page.locator("#cl-preview")).toContainText("新功能項目");
  page.once("dialog", (d) => d.dismiss());
  await page.click("#cl-reset"); /* 未儲存提醒：取消清空保留內容 */
  await expect(page.locator("#cl-version")).toHaveValue("v2");
  await page.click("#cl-save-draft");
  await expect(page.locator("#cl-drafts")).toContainText("v2");
  await expect(page.locator("#cl-entries")).not.toContainText("第二版標題");
  await page.click("#cl-publish");
  await expect(page.locator("#cl-publish")).toHaveText("確認發布");
  await page.click("#cl-publish");
  await expect(page.locator("#cl-entries")).toContainText("第二版標題");
  await expect(page.locator("#cl-meta-info")).toContainText("latestSeq 2");
  expect((await fakeGet(page, "changelog-test/2")).title).toBe("第二版標題");
  await expect(page.locator("#cl-drafts")).not.toContainText("v2");
});

test("管理員已發布 >20 筆分頁：載入更多後編輯/開關/刪除保留已載入深度", async ({ page }) => {
  const data = seedEntries(25, false);
  data["users-test/admin1"] = { changelogReadSeq: 25 };
  await open(page, { data, user: { uid: "admin1", email: OWNER },
    local: { "changelogRead:test": "25" } }, ADMIN_PAGE);
  await expect(page.locator("#admin-main")).toBeVisible();
  const rows = page.locator("#cl-entries .row");
  await expect(rows).toHaveCount(20);
  await expect(page.locator("#cl-entries-more")).toBeVisible();
  await page.click("#cl-entries-more");
  await expect(rows).toHaveCount(25);
  await expect(page.locator("#cl-entries")).toContainText("seq 1・");
  await expect(page.locator("#cl-entries-more")).toBeHidden();
  /* 編輯最舊一筆（第 2 頁）後清單仍保留 25 筆深度 */
  const row1 = rows.filter({ hasText: "seq 1・" }).first();
  await row1.getByRole("button", { name: "編輯" }).click();
  await page.fill("#cl-title", "最舊版已編輯");
  await page.click("#cl-publish");
  await expect(page.locator("#cl-entries")).toContainText("最舊版已編輯");
  await expect(rows).toHaveCount(25);
  /* 開關彈窗（seq 2）後深度保留 */
  const row2 = rows.filter({ hasText: "seq 2・" }).first();
  await row2.getByRole("button", { name: "開啟彈窗" }).click();
  await expect(rows.filter({ hasText: "seq 2・" }).first()).toContainText("彈窗開啟");
  await expect(rows).toHaveCount(25);
  /* 刪除 seq 3 後深度保留（24 筆全顯示，不退回第一頁 20 筆） */
  const row3 = rows.filter({ hasText: "seq 3・" }).first();
  await row3.getByRole("button", { name: "刪除" }).click();
  await row3.getByRole("button", { name: "確認刪除" }).click();
  await expect(rows).toHaveCount(24);
  await expect(page.locator("#cl-entries")).toContainText("seq 1・");
  expect(await fakeGet(page, "changelog-test/3")).toBeUndefined();
});


test("已讀僅進詳細：列表瀏覽不標，點卡進詳細才標", async ({ page }) => {
  await open(page, { data: seedEntries(2, false), user: null,
    local: { "changelogRead:test": "1" } });
  await page.click("#changelog-entry");
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await page.waitForTimeout(500);
  expect((await state(page)).readSeq).toBe(1); /* 列表不標 */
  await channel(page).locator(".cl-card").filter({ hasText: "從刷怪到四大計算機" }).click();
  await expect(channel(page).locator(".cl-back")).toBeVisible();
  await expect.poll(async () => (await state(page)).readSeq).toBe(2); /* 詳細才標 */
});

test("補登與動態同版本別名合併：保留seq，進詳細紅點消除", async ({ page }) => {
  const data = seedEntries(1, false);
  data["changelog-test/2"] = { seq: 2, version: "v39.1.0", title: "動態版",
    items: [{ category: "新增", text: "動態項目" }], popup: false,
    publishedAt: 1700000000002, updatedAt: 1700000000002 };
  data["public/changelog-test-meta"] = { maxSeq: 2, latestSeq: 2, latestVersion: "v39.1.0",
    latestPopup: false, revision: 11, updatedAt: 2 };
  data["changelog-test-history/test-v39.1"] = { env: "test", version: "v39.1",
    date: "2026-12-22", title: "補登版", items: [{ category: "新增", text: "補登項目" }],
    historical: true, popup: false };
  await open(page, { data, user: null, local: { "changelogRead:test": "1" } });
  await expect(dot(page)).toBeVisible();
  await page.click("#changelog-entry");
  await channel(page).locator(".cl-card").first().click(); /* v5 詳細 */
  await expect(channel(page)).toContainText("補登項目"); /* 補登內容優先 */
  await expect.poll(async () => (await state(page)).readSeq).toBe(2); /* seq 未被補登覆蓋 */
  await expect(dot(page)).toBeHidden(); /* 紅點消除 */
});

test("詳細渲染失敗保留未讀與列表，不先行標已讀", async ({ page }) => {
  const data = seedEntries(2, false);
  data["changelog-test/2"].items = "壞資料"; /* renderEntry 將拋錯 */
  await open(page, { data, user: null, local: { "changelogRead:test": "1" } });
  await expect(dot(page)).toBeVisible();
  await page.click("#changelog-entry");
  await channel(page).locator(".cl-card").filter({ hasText: "從刷怪到四大計算機" }).click();
  await expect(channel(page)).toContainText("未讀狀態保留");
  await expect(channel(page).locator(".cl-card").first()).toBeVisible(); /* 列表未切換 */
  expect((await state(page)).readSeq).toBe(1);
  await expect(dot(page)).toBeVisible(); /* 紅點保留 */
});

test("永久入口：訪客版本標籤下更新日誌進頻道頁，主版本圖鑑搜尋與正式測試切換", async ({ page }) => {
  await open(page, { data: seedEntries(2, false), user: null,
    local: { "changelogRead:test": "2" } });
  const entryLink = page.locator("#changelog-entry");
  await expect(entryLink).toBeVisible();
  await expect(page.locator("#changelog-entry")).toHaveCount(1);
  const order = await page.evaluate(() => {
    const brand = document.querySelector("#sidebar .brand");
    const link = document.getElementById("changelog-entry");
    return brand.nextElementSibling === link;
  });
  expect(order).toBe(true);
  await expect(dot(page)).toBeHidden(); /* 已讀紅點消失、入口保留 */
  await expect(entryLink).toContainText("📖 更新日誌");
  await page.click("#sidebar .test-badge"); /* 標籤可點進頻道頁 */
  await expect(channel(page)).toBeVisible();
  await expect(popup(page)).toHaveCount(0); /* 非彈窗 */
  const vers = await channel(page).locator(".cl-card-ver").allTextContents();
  expect(vers).toEqual(["v5", "v4", "v3", "v2", "v1"]); /* 主版本最新置頂 */
  await channel(page).locator(".cl-card").first().click(); /* 點卡進獨立 URL 主版本頁（非 modal） */
  await expect(page).toHaveURL(/\/v5\/$/); expect(page.url()).not.toContain("?");
  await expect(popup(page)).toHaveCount(0);
  await expect(channel(page).locator(".cl-back")).toBeVisible();
  await expect(channel(page)).toContainText("v5.1.0");
  await expect(channel(page)).not.toContainText("原 v39.1");
  await expect(channel(page)).not.toContainText("管理員");
  await expect(channel(page)).toContainText("🟢 新增");
  await channel(page).locator(".cl-back").click();
  await expect(channel(page).locator(".cl-card-ver").first()).toHaveText("v5");
  await channel(page).locator(".cl-search").fill("v39.1");
  await expect(channel(page)).toContainText("查無符合的更新紀錄"); /* 公開搜尋不認原版號 */
  await channel(page).locator(".cl-search").fill("v5.1.0");
  await expect(channel(page)).toContainText("v5");
  await channel(page).locator(".cl-search").fill("");
  await channel(page).getByRole("button", { name: "正式版" }).click();
  await expect(page).toHaveURL(/%E6%AD%A3%E5%BC%8F%E7%89%88\/$/); expect(page.url()).not.toContain("?");
  await expect(channel(page)).toContainText("v3");
  await channel(page).locator(".cl-card").first().click();
  await expect(page).toHaveURL(/%E6%AD%A3%E5%BC%8F%E7%89%88\/v3\/$/); expect(page.url()).not.toContain("?");
  await expect(channel(page)).toContainText("v3.0.0");
  await expect(channel(page)).not.toContainText("原 v38");
  await expect(channel(page)).not.toContainText("v5.1.0");
  await channel(page).locator(".cl-back").click();
  await entryLink.click(); /* 入口保留可重進 */
  await expect(channel(page)).toContainText("更新日誌");
});

test("版本圖鑑分頁：第一批進詳細返回恢復載入更多，再載入無重複且無更多保持隱藏", async ({ page }) => {
  await open(page, { data: seedEntries(25, false), user: null,
    local: { "changelogRead:test": "25" } });
  await page.click("#changelog-entry");
  const dialog = channel(page);
  const more = dialog.locator("button").filter({ hasText: /^載入更多$/ });
  const card = (id) => dialog.locator(".cl-card").filter({
    has: page.locator(".cl-card-ver", { hasText: new RegExp("^" + id + "$") })
  });
  await expect(card("v5")).toBeVisible();
  await expect(more).toBeVisible();
  await expect(more).toBeEnabled();

  await card("v5").click();
  await expect(dialog.locator(".cl-back")).toBeVisible();
  await expect(more).toBeHidden();
  await dialog.locator(".cl-back").click();
  await expect(card("v5")).toBeVisible();
  await expect(more).toBeVisible(); /* 返回依分頁狀態恢復，不得永久消失 */
  await expect(more).toBeEnabled();

  await more.click();
  await expect(more).toBeHidden(); /* 第二批 seq 5–1 已載完 */
  await card("v1").click();
  await expect(dialog).toContainText("標題5");
  await expect(dialog).toContainText("標題1");
  const heads = await dialog.locator(".cl-ver").allTextContents();
  expect(new Set(heads).size).toBe(heads.length); /* 子版本無重複 */
  await dialog.locator(".cl-back").click(); /* 獨立頁返回圖鑑：分頁回到第一批 */
  await expect(page).toHaveURL(/%E6%9B%B4%E6%96%B0%E6%97%A5%E8%AA%8C\/$/); expect(page.url()).not.toContain("?");
  await expect(card("v1")).toBeVisible();
  await expect(more).toBeVisible();
  await more.click();
  await expect(more).toBeHidden(); /* 第二批載完後隱藏 */
});

test("主版本獨立URL：直達分享、重新整理保留、瀏覽器返回圖鑑", async ({ page }) => {
  await open(page, { data: seedEntries(2, false), user: null,
    local: { "changelogRead:test": "2" } }, CHANNEL_PAGE + "v5/");
  await expect(channel(page)).toContainText("v5 寵物養成與跨版本匯入");
  await expect(channel(page)).toContainText("v5.1.0");
  await expect(channel(page)).not.toContainText("原 v39.1");
  await expect(popup(page)).toHaveCount(0); /* 非 modal */
  await page.reload();
  await expect(channel(page)).toContainText("v5 寵物養成與跨版本匯入");
  await channel(page).locator(".cl-back").click();
  await expect(page).toHaveURL(/%E6%9B%B4%E6%96%B0%E6%97%A5%E8%AA%8C\/$/); expect(page.url()).not.toContain("?");
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await page.goBack(); /* 瀏覽器上一頁回主版本頁 */
  await expect(page).toHaveURL(/\/v5\/$/);
  await expect(channel(page)).toContainText("v5.1.0");
});

test("管理員歷史補登：預覽與儲存不觸發彈窗紅點", async ({ page }) => {
  const data = seedEntries(1, false);
  data["users-test/admin1"] = { changelogReadSeq: 1 };
  await open(page, { data, user: { uid: "admin1", email: OWNER },
    local: { "changelogRead:test": "1" } }, ADMIN_PAGE);
  await expect(page.locator("#admin-main")).toBeVisible();
  await page.fill("#cl-hist-version", "v20");
  await page.fill("#cl-hist-date", "2026-12-19");
  await page.fill("#cl-hist-title", "補登標題");
  await page.fill("#cl-hist-paste", "新增：\n- 補登項目");
  await page.click("#cl-hist-preview-btn");
  await expect(page.locator("#cl-hist-preview")).toContainText("補登項目");
  await page.click("#cl-hist-save");
  await expect(page.locator("#cl-hist-notice")).toContainText("不觸發彈窗");
  expect((await fakeGet(page, "changelog-test-history/test-v20")).popup).toBe(false);
  expect((await fakeGet(page, "public/changelog-test-meta")).latestSeq).toBe(1);
});

test("側欄獨立捲動：實際滾輪/觸控捲到底、主頁不跟著捲、底部主題鈕可操作", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1280, height: 360 });
  await open(page, { data: seedEntries(1, false), user: null,
    local: { "changelogRead:test": "1" } });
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
  await page.goto(BASE);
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

test("三身分閱讀入口與管理入口並存：訪客/一般/管理員皆有更新日誌，管理僅管理員", async ({ page }) => {
  for (const user of [null, { uid: "alice1", email: "alice@example.test" }]) {
    await open(page, { data: seedEntries(1, false), user,
      local: { "changelogRead:test": "1" } });
    await expect(page.locator("#changelog-entry")).toHaveCount(1);
    await expect(page.locator("#changelog-entry")).toBeVisible();
    const adminLink = page.locator('#sidebar a[data-order-id="changelog-admin"]');
    await expect(adminLink).toBeHidden();
    await page.click("#changelog-entry");
    await expect(channel(page)).toContainText("更新日誌");
    await page.goto(BASE);
  }
});

test("管理員身分：閱讀入口與更新日誌管理並存", async ({ page }) => {
  const data = seedEntries(1, false);
  data["users-test/admin1"] = { changelogReadSeq: 1 };
  await open(page, { data, user: { uid: "admin1", email: OWNER },
    local: { "changelogRead:test": "1" } }, ADMIN_PAGE);
  await expect(page.locator("#changelog-entry")).toHaveCount(1);
  await expect(page.locator("#changelog-entry")).toBeVisible();
  await expect(page.locator('#sidebar a[data-order-id="changelog-admin"]')).toBeVisible();
  await page.click("#changelog-entry");
  await expect(channel(page)).toContainText("更新日誌");
});

test("實體別名目錄：乾淨網址不轉址、無404、捲動恢復、已讀證據", async ({ page }) => {
  const bad = [];
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith("http://127.0.0.1")) bad.push(r.status() + " " + r.url());
  });
  await page.setViewportSize({ width: 390, height: 600 });
  await open(page, { data: seedEntries(3, false), user: null,
    local: { "changelogRead:test": "1" } }, CHANNEL_PAGE);
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("changelogRead:test"))).toBe("1"); /* 列表不標 */
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const y0 = await page.evaluate(() => window.scrollY);
  expect(y0).toBeGreaterThan(50);
  await channel(page).locator(".cl-card").filter({ hasText: "從刷怪到四大計算機" }).click();
  await expect(page).toHaveURL(/\/v1\/$/); /* 乾淨網址、無 query、不轉址 */
  expect(page.url()).not.toContain("?");
  await expect(channel(page).locator(".cl-back")).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("changelogRead:test"))).toBe("3"); /* 詳細成功才標 */
  await channel(page).locator(".cl-back").click();
  await expect(channel(page).locator(".cl-card").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50); /* 捲動恢復 */
  for (const rel of ["v1/","v2/","v3/","v4/","v5/",
      encodeURIComponent("正式版") + "/",
      encodeURIComponent("正式版") + "/v1/",
      encodeURIComponent("正式版") + "/v2/",
      encodeURIComponent("正式版") + "/v3/"]) {
    await page.goto(CHANNEL_PAGE + rel);
    await expect(channel(page)).toBeVisible();
    expect(page.url()).not.toContain("?");
    await page.reload();
    await expect(channel(page)).toBeVisible();
  }
  expect(bad).toEqual([]); /* 同源資源零 404 */
});

// 方案匯入 Playwright（宇澤 2026-12-23 定案）：側欄入口->勾選->警告->匯入->還原。
// 假 firebase，不連線上、無憑證；管理員身分為合成資料。
"use strict";
const { test, expect } = require("@playwright/test");
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" +
  encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL = new URL("../", BASE).href;

function fakeInit(cfg) {
  if (window.__fakeDI) return;
  if (window.parent !== window && window.parent.__fakeDI) {
    var top = window.parent.__fakeDI, cbs = [];
    var own = function (v) { /* 真的 Firestore 會拒收別的頁面建立的物件 */
      if (v === null || typeof v !== "object") return;
      if (Object.getPrototypeOf(v) !== (Array.isArray(v) ? Array.prototype : Object.prototype)) throw new Error("custom Object object");
      Object.keys(v).forEach(function (k) { own(v[k]); });
    };
    var fauth = function () { return { get currentUser() { return top.formalUser(); }, onAuthStateChanged: function (cb) { cbs.push(cb); setTimeout(function () { cb(top.formalUser()); }, 0); return function () {}; } }; };
    window.firebase = { apps: [{}], initializeApp: function (c) { top.formalProject = c.projectId; }, auth: fauth,
      firestore: function () { return { collection: top.db.collection, runTransaction: function (fn) {
        return top.db.runTransaction(function (tx) { return fn({ get: tx.get,
          set: function (a, v, o) { own(v); tx.set(a, v, o); }, update: function (a, v) { own(v); tx.update(a, v); } }); }); } }; } };
    window.__fakeDI = { inner: true };
    return;
  }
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
      onSnapshot: function (o, cb) { /* 頁面以 (選項, 回呼) 呼叫 */
        var fn = typeof o === "function" ? o : cb;
        setTimeout(function () { fn(Object.assign(snap(path), { metadata: { fromCache: false, hasPendingWrites: false } })); }, 0);
        return function () {}; },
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
  var formalUser = cfg.formalUser === undefined ? user : cfg.formalUser;
  window.__fakeDI = { get: function (p) { return clone(data[p]); }, db: db, formalUser: function () { return formalUser; }, setFormalUser: function (u) { formalUser = u; } };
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
async function setup(page, data, local, user, url, formalUser) {
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  await page.addInitScript(fakeInit, {
    user: user === undefined ? ADMIN_USER : user, formalUser,
    data, local: Object.assign({ "changelogPopupSeen:test": "999", "changelogPopupSeen": "999" }, local)
  });
  await page.goto(url || BASE);
}

const P = (id, name, state, at) => ({ id, name, state, updated_at: at });
const seed = () => ({
  "users-test/u1": { changelogReadSeq: 9,
    testZhuangbeiPresets: [P(1, "主力", { "cur-lv": "90" }, 10), P(2, "備用", { "cur-lv": "50" }, 10)],
    testPresets: [P(3, "掛機", { crit: 5 }, 10)] },
  "users/u1": { zhuangbeiPresets: [P(11, "主力", { "cur-lv": "10" }, 10), P(12, "留著", { "cur-lv": "20" }, 10)],
    zhuangbeiSettings: { "cur-lv": "33" }, settings: { crit: 1 }, updatedAt: 10 } });
const doc = (page, path) => page.evaluate((q) => window.__fakeDI.get(q), path);
const pick = (page, id) => page.locator('.di-pick input[value="' + id + '"]');
async function openEntry(page) {
  const entry = page.locator(".di-entry");
  await expect(entry).toHaveCount(1, { timeout: 8000 });
  await entry.evaluate((e) => e.click());
  await expect(page.locator(".di-pick")).toHaveCount(6);
}

test("測試版入口為匯入正式版：自選、警告、覆蓋、還原", async ({ page }) => {
  await setup(page, seed());
  await expect(page.locator(".di-entry")).toHaveText("匯入正式版", { timeout: 8000 });
  await openEntry(page);
  await expect(page.locator(".di-next")).toBeDisabled();
  await expect(page.locator(".di-pick", { hasText: "裝備計算機" })).toContainText("已選 0／2");
  await expect(page.locator(".di-preset", { hasText: "主力" })).toContainText("同名會覆蓋");
  await expect(page.locator(".di-preset", { hasText: "備用" })).toContainText("新增");
  await expect(page.locator(".di-preset", { hasText: "掛機" })).toContainText("新增");
  await expect(pick(page, "chongwu")).toBeDisabled();
  await pick(page, "zhuangbei").check();
  await page.locator(".di-next").click();
  await expect(page.locator(".di-warn")).toContainText("正式版有 1 個同名方案會被覆蓋");
  await expect(page.locator(".di-warn li")).toHaveText(["主力"]);
  await expect(page.locator(".di-box")).toContainText("備用");
  expect(await doc(page, "users/u1")).toEqual(seed()["users/u1"]); /* 按確認前完全沒寫入 */
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已覆蓋 1 個、新增 1 個方案");
  let after = await doc(page, "users/u1");
  expect(after.zhuangbeiPresets.map((p) => [p.id, p.name, p.state["cur-lv"]])).toEqual([[11, "主力", "90"], [12, "留著", "20"], [2, "備用", "50"]]);
  expect(after.zhuangbeiSettings).toEqual({ "cur-lv": "33" });
  expect(after.presets).toBeUndefined(); /* 沒勾選刷怪 */
  expect(await doc(page, "users-test/u1")).toEqual(seed()["users-test/u1"]);
  await page.locator(".di-back").click();
  await expect(page.locator(".di-pick", { hasText: "裝備計算機" })).toContainText("沒有需要匯入的");
  await page.locator(".di-restore").click();
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已還原 2 個方案");
  after = await doc(page, "users/u1");
  expect(after.zhuangbeiPresets.map((p) => [p.id, p.state["cur-lv"]])).toEqual([[11, "10"], [12, "20"]]);
  await page.locator(".di-back").click();
  await expect(page.locator(".di-pick")).toHaveCount(6);
  await expect(page.locator(".di-restore")).toHaveCount(0);
});

test("匯入視窗和問題回報視窗同一套外觀（亮暗都一樣，宇澤 2026-12-25）", async ({ page }) => {
  await setup(page, seed());
  const look = (sel, keys) => page.locator(sel).first().evaluate((e, k) => { const c = getComputedStyle(e); return k.map((x) => c[x] || c["webkit" + x[0].toUpperCase() + x.slice(1)]); }, keys);
  const PANEL = ["borderTopLeftRadius", "borderTopColor", "borderTopWidth"], VEIL = ["backgroundColor", "backdropFilter"];
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute("data-theme") || "dark")).toBe(scheme); /* 頁面收到系統切換後才量，Safari 會慢一點 */
    await openEntry(page);
    const mine = [await look(".di-box", PANEL), await look(".di-overlay", VEIL), await look(".di-close", ["borderTopColor"]), await look(".di-box h2", ["fontFamily"])];
    expect(await page.evaluate(() => document.querySelector(".di-box").scrollWidth <= document.querySelector(".di-box").clientWidth)).toBe(true);
    await page.locator(".di-close").click(); await page.locator("#pr-btn").click(); await expect(page.locator("#pr-panel")).toBeVisible();
    const ref = [await look("#pr-panel", PANEL), await look("#pr-overlay", VEIL), await look("#pr-panel", ["borderTopColor"]), await look("#pr-panel", ["fontFamily"])];
    expect(mine, scheme).toEqual(ref); expect(mine[1][1], scheme).toContain("blur(");
    await page.keyboard.press("Escape"); await expect(page.locator("#pr-panel")).toBeHidden();
  }
});

/* 手機的 vh 是網址列收起時的高度；網址列和工具列都在時看得到的比較矮。這裡把遮罩縮短來模擬，視窗要跟著變矮（宇澤 2026-12-26） */
test("匯入視窗很長時上下都留空間，標題、關閉和最後的按鈕都碰得到", async ({ page }) => {
  const many = seed(); many["users-test/u1"].testPresets = Array.from({ length: 14 }, (_, i) => P(100 + i, "方案" + i, { crit: i + 1 }, 10));
  await setup(page, many); await openEntry(page);
  for (const [w, h, bars, gap] of [[360, 720, 0, 24], [360, 720, 78, 24], [320, 568, 90, 24], [740, 340, 40, 10], [1280, 800, 0, 24]]) {
    const name = w + "x" + h + " 工具列" + bars;
    await page.setViewportSize({ width: w, height: h });
    const m = await page.evaluate((b) => {
      const o = document.querySelector(".di-overlay"), x = document.querySelector(".di-box"), rect = (e) => e.getBoundingClientRect();
      o.style.bottom = b + "px"; x.scrollTop = 0;
      const seen = rect(o), box = rect(x), close = rect(x.querySelector(".di-close")).top; x.scrollTop = x.scrollHeight;
      const buttons = x.querySelectorAll(".di-actions button");
      return { top: box.top - seen.top, bottom: seen.bottom - box.bottom, long: x.scrollHeight > x.clientHeight, close: close - box.top, last: box.bottom - rect(buttons[buttons.length - 1]).bottom };
    }, bars);
    expect(m.long, name).toBe(true);
    expect(m.top, name).toBeGreaterThanOrEqual(gap - 0.5); expect(m.bottom, name).toBeGreaterThanOrEqual(gap - 0.5);
    expect(m.close, name).toBeGreaterThan(0); expect(m.last, name).toBeGreaterThan(0);
  }
});

test("每個方案標示空白／同名，空白不蓋掉有內容的", async ({ page }) => {
  const empty = { "in-main-realm": "化神", "in-progress": "", "in-top": "否" };
  await setup(page, {
    "users-test/u1": { testWanyaoguoPresets: [P(1, "123", empty, 10), P(2, "456", empty, 10)],
      testZhuangbeiPresets: [P(3, "一樣", { "cur-lv": "7" }, 10)] },
    "users/u1": { wanyaoguoPresets: [P(9, "456", { "in-progress": "30" }, 10)], zhuangbeiPresets: [P(8, "一樣", { "cur-lv": "7" }, 5)] } });
  await openEntry(page);
  const line = (n) => page.locator(".di-preset", { hasText: n });
  await expect(line("123").locator("span")).toHaveText("空白新增");
  await expect(line("456").locator("span")).toHaveText("空白同名不會覆蓋");
  await expect(line("456").locator("input")).toBeDisabled();
  await expect(line("一樣").locator("span")).toHaveText("同名內容相同");
  await expect(line("一樣").locator("input")).toBeDisabled();
  await pick(page, "wanyaoguo").check(); /* 全選只會選到能匯入的 */
  await expect(page.locator(".di-next")).toHaveText("下一步（已選 1 個）");
  await page.locator(".di-next").click();
  await expect(page.locator(".di-box")).toContainText("123（空白）");
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已覆蓋 0 個、新增 1 個方案");
  const after = await doc(page, "users/u1");
  expect(after.wanyaoguoPresets.map((p) => [p.name, p.state["in-progress"]])).toEqual([["456", "30"], ["123", ""]]);
});

test("只勾一個方案：只有它被匯入，計算機勾選框跟著連動", async ({ page }) => {
  await setup(page, seed());
  await openEntry(page);
  const box = (n) => page.locator(".di-preset", { hasText: n }).locator("input");
  await box("備用").check();
  expect(await pick(page, "zhuangbei").evaluate((e) => [e.checked, e.indeterminate])).toEqual([false, true]);
  await box("主力").check();
  await expect(pick(page, "zhuangbei")).toBeChecked();
  await box("主力").uncheck();
  await page.locator(".di-next").click();
  await expect(page.locator(".di-warn")).toHaveCount(0);
  await page.locator(".di-cancel").click();
  await expect(box("備用")).toBeChecked(); /* 取消回來保留勾選 */
  await expect(box("主力")).not.toBeChecked();
  await page.locator(".di-next").click();
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已覆蓋 0 個、新增 1 個方案");
  const after = await doc(page, "users/u1");
  expect(after.zhuangbeiPresets.map((p) => [p.name, p.state["cur-lv"]])).toEqual([["主力", "10"], ["留著", "20"], ["備用", "50"]]);
  expect(after.presets).toBeUndefined();
});

test("警告畫面按取消不寫入，Esc 可關閉", async ({ page }) => {
  await setup(page, seed());
  await openEntry(page);
  await pick(page, "zhuangbei").check();
  await page.locator(".di-next").click();
  await page.locator(".di-cancel").click();
  await expect(page.locator(".di-pick")).toHaveCount(6);
  await page.keyboard.press("Escape");
  await expect(page.locator(".di-overlay")).toBeHidden();
  expect(await doc(page, "users/u1")).toEqual(seed()["users/u1"]);
});

test("停在警告畫面時資料變了：不寫入並請玩家重看", async ({ page }) => {
  await setup(page, seed());
  await openEntry(page);
  await pick(page, "zhuangbei").check();
  await page.locator(".di-next").click();
  await page.evaluate(() => firebase.firestore().collection("users").doc("u1").set(
    { zhuangbeiPresets: [{ id: 11, name: "主力", state: { "cur-lv": "11" }, updated_at: 20 }] }, { merge: true }));
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("方案剛剛有變動");
  expect((await doc(page, "users/u1")).zhuangbeiPresets[0].state["cur-lv"]).toBe("11");
});

test("備份存不進本機就不匯入", async ({ page }) => {
  await setup(page, seed());
  await openEntry(page);
  await pick(page, "zhuangbei").check();
  await page.locator(".di-next").click();
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k).indexOf("presetImport.backups:") === 0) throw new Error("QuotaExceededError");
      return orig.call(this, k, v);
    };
  });
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("備份存不進這台裝置");
  expect(await doc(page, "users/u1")).toEqual(seed()["users/u1"]);
});

test("方案名稱含 HTML 只當文字顯示", async ({ page }) => {
  const data = seed(); data["users-test/u1"].testZhuangbeiPresets[1].name = "<img src=x onerror=window.__xss=1>";
  await setup(page, data);
  await openEntry(page);
  await pick(page, "zhuangbei").check();
  await page.locator(".di-next").click();
  await expect(page.locator(".di-box")).toContainText("<img src=x");
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test("一般玩家看得到入口並能匯入自己的方案", async ({ page }) => {
  await setup(page, seed(), {}, PLAYER_USER);
  await openEntry(page);
  await pick(page, "zhuangbei").check();
  await page.locator(".di-next").click();
  await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已覆蓋 1 個、新增 1 個方案");
  /* 入口在管理員區之前 */
  expect(await page.evaluate(() => {
    const a = document.querySelector(".di-entry"), b = document.querySelector("#sidebar a.admin-only");
    return !!(a.compareDocumentPosition(b) & 4); /* 4＝在後面 */
  })).toBe(true);
});

/* 正式、測試分兩個 Project 後，同一個人兩邊 uid 不同 */
const FORMAL_USER = { uid: "f9", email: "Player@example.com", emailVerified: true };
const split = () => { const d = seed(); d["users/f9"] = d["users/u1"]; d["users/u1"] = { zhuangbeiPresets: [P(77, "別人的", { "cur-lv": "1" }, 1)] }; return d; };
test("兩個 Project：寫到正式版自己的 uid，備份與還原也用正式版 uid", async ({ page }) => {
  await setup(page, split(), {}, PLAYER_USER, undefined, FORMAL_USER);
  await openEntry(page);
  expect(await page.evaluate(() => window.__fakeDI.formalProject)).toBe("yinian-765f5");
  await pick(page, "zhuangbei").check(); await page.locator(".di-next").click(); await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已覆蓋 1 個、新增 1 個方案");
  expect((await doc(page, "users/f9")).zhuangbeiPresets.map((p) => [p.id, p.name, p.state["cur-lv"]])).toEqual([[11, "主力", "90"], [12, "留著", "20"], [2, "備用", "50"]]);
  expect(await doc(page, "users/u1")).toEqual(split()["users/u1"]); expect(await doc(page, "users-test/u1")).toEqual(split()["users-test/u1"]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("presetImport.backups:")))).toEqual(["presetImport.backups:f9"]);
  await page.locator(".di-back").click(); await page.locator(".di-restore").click(); await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已還原 2 個方案");
  expect((await doc(page, "users/f9")).zhuangbeiPresets.map((p) => [p.id, p.state["cur-lv"]])).toEqual([[11, "10"], [12, "20"]]);
  await page.locator(".di-close").click(); await expect(page.locator("iframe")).toHaveCount(0); /* 關掉視窗就斷開正式版連線 */
});

test("拆開前的匯入備份（以正式版 uid 記）仍列得出來、可還原", async ({ page }) => {
  const d = split(), T0 = 1700000000000; d["users/f9"].zhuangbeiPresets[0] = P(11, "主力", { "cur-lv": "88" }, T0);
  await setup(page, d, { "presetImport.backups:f9": JSON.stringify([{ v: 1, id: "b1", uid: "f9", env: "formal", at: T0, status: "done",
    calcs: [{ id: "zhuangbei", items: [{ type: "overwrite", name: "主力", id: 11, stamp: T0, old: P(11, "主力", { "cur-lv": "10" }, 10) }] }] }]) }, PLAYER_USER, undefined, FORMAL_USER);
  await openEntry(page); await page.locator(".di-restore").click(); await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已還原 1 個方案");
  expect((await doc(page, "users/f9")).zhuangbeiPresets[0].state["cur-lv"]).toBe("10");
});

test("正式版還沒登入：請玩家去登入，登入後再讀一次就能用", async ({ page }) => {
  await setup(page, split(), {}, PLAYER_USER, undefined, null);
  const entry = page.locator(".di-entry"); await expect(entry).toHaveCount(1, { timeout: 8000 }); await entry.evaluate((e) => e.click());
  await expect(page.locator(".di-msg")).toContainText("還沒登入正式版");
  expect(decodeURIComponent(await page.locator(".di-link").evaluate((e) => e.href))).toBe(decodeURIComponent(FORMAL));
  await page.evaluate((u) => window.__fakeDI.setFormalUser(u), FORMAL_USER); await page.locator(".di-retry").click();
  await expect(page.locator(".di-pick")).toHaveCount(6);
});

test("正式版登入的是別人：不顯示資料也不寫入，直接呼叫也被拒", async ({ page }) => {
  const other = { uid: "u1", email: "other@example.com", emailVerified: true };
  await setup(page, split(), {}, PLAYER_USER, undefined, other);
  const entry = page.locator(".di-entry"); await expect(entry).toHaveCount(1, { timeout: 8000 }); await entry.evaluate((e) => e.click());
  await expect(page.locator(".di-msg")).toContainText("另一個帳號"); await expect(page.locator(".di-pick")).toHaveCount(0);
  const code = await page.evaluate(async (o) => { try { await window.__dataImport.executeImport(firebase.firestore(), { uid: "u1", dstUid: o.uid, dstUser: o,
    srcEnv: "test", dstEnv: "formal", calcs: ["zhuangbei"], signature: "", storage: localStorage }); return "not-rejected"; } catch (e) { return e.code; } }, other);
  expect(code).toBe("access-denied"); expect(await doc(page, "users/u1")).toEqual(split()["users/u1"]);
});

test("確認畫面停著時正式版換了帳號：不寫入", async ({ page }) => {
  await setup(page, split(), {}, PLAYER_USER, undefined, FORMAL_USER);
  await openEntry(page); await pick(page, "zhuangbei").check(); await page.locator(".di-next").click();
  await page.evaluate(() => { document.querySelector("iframe").contentWindow.__bridge.user = { uid: "x", email: "other@example.com", emailVerified: true }; });
  await page.locator(".di-go").click(); await expect(page.locator(".di-msg")).toContainText("不是同一個帳號");
  expect(await doc(page, "users/f9")).toEqual(split()["users/f9"]);
});

test("訪客點入口提示登入，直接呼叫被拒", async ({ page }) => {
  await setup(page, seed(), {}, null);
  const entry = page.locator(".di-entry");
  await expect(entry).toHaveCount(1, { timeout: 8000 });
  await entry.evaluate((e) => e.click());
  await expect(page.locator(".di-msg")).toContainText("請先登入 Google 帳號");
  const code = await page.evaluate(async (admin) => {
    try {
      await window.__dataImport.executeImport(firebase.firestore(), { uid: "u1", user: admin,
        srcEnv: "test", dstEnv: "formal", calcs: ["zhuangbei"], signature: "", storage: localStorage });
      return "not-rejected";
    } catch (e) { return e.code; }
  }, ADMIN_USER);
  expect(code).toBe("access-denied");
  expect(await doc(page, "users/u1")).toEqual(seed()["users/u1"]);
});

/* 正式版裝置還留著舊方案：匯入結果要顯示、還原後要回到舊內容，不受本機舊資料影響 */
const CALCS = [
  { id: "shuaguai", dir: "刷怪計算機", key: "shuaguai", sp: "testPresets", dp: "presets", at: "updatedAt", dev: "deviceId", set: "settings", f: "crit", num: true },
  { id: "wanyaoguo", dir: "萬妖果計算機", key: "wanyaoguo", sp: "testWanyaoguoPresets", dp: "wanyaoguoPresets", at: "wanyaoguoUpdatedAt", dev: "wanyaoguoDeviceId", set: "wanyaoguoSettings", f: "in-progress" },
  { id: "xinghen", dir: "星痕計算機", key: "xinghen", sp: "testXinghenPresets", dp: "xinghenPresets", at: "xinghenUpdatedAt", dev: "xinghenDeviceId", set: "xinghenSettings", f: "xh-attr-0" },
  { id: "chongwu", dir: "寵物計算機", key: "chongwu", sp: "testChongwuPresets", dp: "chongwuPresets", at: "chongwuUpdatedAt", dev: "chongwuDeviceId", set: "chongwuSettings", f: "pet1-cur-lv0" },
  { id: "zhuangbei", dir: "裝備計算機", key: "zhuangbei", sp: "testZhuangbeiPresets", dp: "zhuangbeiPresets", at: "zhuangbeiUpdatedAt", dev: "zhuangbeiDeviceId", set: "zhuangbeiSettings", f: "cur-lv" },
  { id: "libao", dir: "禮包計算機", key: "libao", sp: "testLibaoPresets", dp: "libaoPresets", at: "libaoUpdatedAt", dev: "libaoDeviceId", set: "libaoSettings", f: "in-coin" },
];
for (const c of CALCS) {
  test("匯入與還原後打開正式版" + c.dir + "，舊裝置不會把舊方案蓋回來", async ({ page, browser }) => {
    const v = (n) => c.num ? n : String(n), T = 1700000000000;
    const S = (n) => Object.assign(c.num ? { version: 1 } : {}, { [c.f]: v(n) });
    const old = [P(11, "主力", S(10), T), P(12, "留著", S(20), T)];
    /* 雲端更新時間＝這台裝置的時間、但最後寫入的是別台裝置：刷怪頁最容易漏接的情況 */
    const dst = { [c.dp]: old, [c.at]: T, [c.dev]: "other-device", [c.set]: S(33) };
    await setup(page, { "users/u1": dst, "users-test/u1": { [c.sp]: [P(1, "主力", S(90), T), P(2, "備用", S(50), T)] } });
    await openEntry(page);
    await pick(page, c.id).check();
    await page.locator(".di-next").click();
    await page.locator(".di-go").click();
    await expect(page.locator(".di-msg")).toContainText("已覆蓋 1 個、新增 1 個方案");
    const imported = await doc(page, "users/u1");
    await page.locator(".di-back").click();
    await page.locator(".di-restore").click();
    await page.locator(".di-go").click();
    await expect(page.locator(".di-msg")).toContainText("已還原 2 個方案");
    const restored = await doc(page, "users/u1");

    const K = "u1:" + c.key + ".";
    async function visit(cloud, presets, at, want) {
      const context = await browser.newContext(), p2 = await context.newPage();
      await setup(p2, { "users/u1": cloud }, { currentUid: "u1", [K + "presets.v1"]: JSON.stringify(presets),
        [K + "presetsBackup.v1"]: JSON.stringify(presets), [K + "updatedAt.v1"]: String(at), [K + "deviceId.v1"]: "this-device" },
        ADMIN_USER, FORMAL + encodeURIComponent(c.dir) + "/");
      const read = () => p2.evaluate(([k, f]) => JSON.parse(localStorage.getItem(k + "presets.v1") || "[]")
        .map((q) => q.name + "=" + q.state[f]).sort(), [K, c.f]);
      await expect.poll(read, { timeout: 8000 }).toEqual(want);
      await p2.waitForTimeout(1200); /* 等回寫完成，雲端也要正確 */
      expect((await doc(p2, "users/u1"))[c.dp].map((q) => q.name + "=" + q.state[c.f]).sort()).toEqual(want);
      await context.close();
    }
    await visit(imported, old, T, ["主力=90", "備用=50", "留著=20"].sort());
    await visit(restored, imported[c.dp], imported[c.at], ["主力=10", "留著=20"].sort());
  });
}

/* ===== 正式版的「匯入測試版」（宇澤 2026-12-26）：只有這台裝置用同一個信箱登入過測試版的人看得到 ===== */
const TESTER = { uid: "t9", email: "player@example.com", emailVerified: true }; /* 同一個人在測試版的 uid */
const SEEN = { "test:seenAccounts.v1": JSON.stringify(["player@example.com"]) };
const TEST_LINK = 'a.admin-only[href$="測試版/"]';
const both = () => ({
  "users/u1": { changelogReadSeq: 999, settings: { crit: 1 }, updatedAt: 10, zhuangbeiPresets: [P(1, "主力", { "cur-lv": "90" }, 10), P(2, "備用", { "cur-lv": "50" }, 10)] },
  "users-test/t9": { changelogReadSeq: 5, testZhuangbeiSettings: { "cur-lv": "7" }, testZhuangbeiPresets: [P(11, "主力", { "cur-lv": "10" }, 10), P(12, "留著", { "cur-lv": "20" }, 10)] } });
const menu = async (page) => ({ entry: await page.locator(".di-entry").count(), link: await page.locator(TEST_LINK).evaluate((e) => !e.hidden) });
const seps = (page) => page.locator("#sidebar .side-sep").count();
const settledMenu = (page) => page.waitForFunction(() => window.__sideAuthReady === true && !!window.__dataImport);

for (const [name, user, local, want] of [
  ["沒登入過測試版的玩家：什麼都不會多", PLAYER_USER, {}, { entry: 0, link: false }],
  ["登入過的是別的信箱：看不到", PLAYER_USER, { "test:seenAccounts.v1": '["other@example.com"]', "test:x:shuaguai.authEmail.v1": "other@example.com" }, { entry: 0, link: false }],
  ["紀錄壞掉當作沒登入過，頁面照常", PLAYER_USER, { "test:seenAccounts.v1": "{壞掉", "test:carryAccounts.v1": "5" }, { entry: 0, link: false }],
  ["登入過測試版的玩家：看得到匯入和前往測試版", PLAYER_USER, SEEN, { entry: 1, link: true }],
  ["以前登入過、信箱大小寫不同也認得", PLAYER_USER, { "test:t9:shuaguai.authEmail.v1": "Player@Example.com" }, { entry: 1, link: true }],
  ["分成兩個資料庫之前登入過也認得", PLAYER_USER, { "test:carryAccounts.v1": '[{"uid":"o1","email":"player@example.com"}]' }, { entry: 1, link: true }],
  ["信箱沒驗證：看不到", { uid: "u1", email: "player@example.com", emailVerified: false }, SEEN, { entry: 0, link: false }],
  ["正式版沒登入：看不到", null, SEEN, { entry: 0, link: false }],
  ["管理員沒登入過測試版：只有前往測試版", ADMIN_USER, {}, { entry: 0, link: true }],
  ["管理員選項和側欄其他管理員連結同一個條件，不會少一項", { uid: "u1", email: ADMIN_USER.email }, {}, { entry: 0, link: true }],
]) test("正式版側欄｜" + name, async ({ page }) => {
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await setup(page, both(), local, user, FORMAL, TESTER); await settledMenu(page);
  expect(await menu(page)).toEqual(want);
  await page.waitForTimeout(1300); expect(await menu(page)).toEqual(want); /* 之後的輪詢不會改變結果 */
  expect(await seps(page)).toBe(want.link ? 1 : 0); /* 看得到前往測試版的人才有分隔線 */
  if (want.entry) await expect(page.locator(".di-entry")).toHaveText("匯入測試版");
  expect(errors).toEqual([]);
});

/* 目錄排序程式會重排計算機，和這支程式誰先跑不一定，順序都要一樣 */
test("正式版側欄排法和測試版一樣：計算機、分隔線、前往測試版、匯入測試版、管理員，每頁一致，有自己的圖示", async ({ page }) => {
  const six = ["刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機", "禮包計算機"], email = ADMIN_USER.email;
  await setup(page, both(), { "test:seenAccounts.v1": JSON.stringify([email]) }, ADMIN_USER, FORMAL, Object.assign({}, TESTER, { email }));
  for (const dir of ["", "更新日誌", "刷怪計算機", "禮包計算機", "管理員", ""]) {
    await page.goto(FORMAL + (dir ? encodeURIComponent(dir) + "/" : "")); await settledMenu(page); await expect(page.locator(".di-entry")).toHaveCount(1);
    await page.waitForTimeout(500);
    const names = await page.evaluate(() => [...document.querySelectorAll("#sidebar a, #sidebar .side-sep")].filter((a) => !a.hidden && !a.classList.contains("changelog-entry")).map((a) => a.textContent.trim() || "——"));
    expect(names, dir || "目錄").toEqual(["目錄", ...six, "——", "前往測試版 ↗", "匯入測試版", "管理員", "公告設定", "問題回報管理"]);
  }
  /* 分隔線要真的看得到，而且和測試版那條一樣 */
  const line = () => page.locator("#sidebar .side-sep").evaluate((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return [c.borderTopWidth, c.borderTopStyle, c.borderTopColor, c.backgroundColor, c.margin, Math.round(r.width), r.height]; });
  await page.setViewportSize({ width: 1280, height: 900 }); const formalLine = await line();
  expect(formalLine[6]).toBeGreaterThanOrEqual(1); expect(formalLine[5]).toBeGreaterThan(100);
  await page.goto(BASE); expect(await line()).toEqual(formalLine); await page.goto(FORMAL); await expect(page.locator(".di-entry")).toHaveCount(1);
  const icon = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).getPropertyValue("--ic"));
  expect(await icon(".di-entry")).not.toBe(await icon('#sidebar a:not([class*="sub"]):not(.changelog-entry)'));
});

test("管理員沒登入過測試版：前往測試版也在同一個位置，換頁時一開始就排好、不會跳", async ({ page }) => {
  await setup(page, both(), {}, ADMIN_USER, FORMAL, null); await settledMenu(page);
  const list = () => page.evaluate(() => [...document.querySelectorAll("#sidebar a, #sidebar .side-sep")].filter((a) => getComputedStyle(a).display !== "none" && !a.classList.contains("changelog-entry")).map((a) => a.textContent.trim() || "——"));
  const want = ["目錄", "刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機", "禮包計算機", "——", "前往測試版 ↗", "管理員", "公告設定", "問題回報管理"];
  for (const dir of ["", "更新日誌", "刷怪計算機"]) { await page.goto(FORMAL + (dir ? encodeURIComponent(dir) + "/" : "")); await settledMenu(page); await page.waitForTimeout(500); expect(await list(), dir || "目錄").toEqual(want); }
  /* 登入狀態還沒確認前就在定位 */
  await page.addInitScript(() => { firebase.auth().onAuthStateChanged = () => () => {}; });
  await page.goto(FORMAL); await page.waitForFunction(() => !!window.__dataImport); await page.waitForTimeout(500);
  expect(await page.evaluate(() => !!window.__sideAuthReady)).toBe(false); expect(await list()).toEqual(want);
});

test("登入測試版後回到正式版，選單就會出現；換頁時不會晚一步，換成別的帳號就收起", async ({ page }) => {
  await setup(page, both(), {}, PLAYER_USER, FORMAL, TESTER); await settledMenu(page);
  expect(await menu(page)).toEqual({ entry: 0, link: false });
  await page.goto(BASE); await expect.poll(() => page.evaluate(() => localStorage.getItem("test:seenAccounts.v1")), { timeout: 8000 }).toBe('["player@example.com"]');
  await page.goto(FORMAL + encodeURIComponent("星痕計算機") + "/"); await settledMenu(page);
  expect(await menu(page)).toEqual({ entry: 1, link: true });
  /* 登入狀態還沒確認前就先顯示：把確認擋住再開一頁 */
  await page.addInitScript(() => { const f = window.firebase; f.auth().onAuthStateChanged = (cb) => { window.__late = (window.__late || []).concat(cb); return () => {}; }; });
  await page.goto(FORMAL); await expect(page.locator(".di-entry")).toHaveCount(1); expect((await menu(page)).link).toBe(true);
  expect(await page.evaluate(() => !!window.__sideAuthReady)).toBe(false);
  await page.evaluate(() => { Object.defineProperty(firebase.auth(), "currentUser", { get: () => ({ uid: "z", email: "z@example.com", emailVerified: true }) }); window.__late.forEach((cb) => cb(firebase.auth().currentUser)); });
  await expect(page.locator(".di-entry")).toHaveCount(0); expect((await menu(page)).link).toBe(false); expect(await seps(page)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("shuaguai.testerMenu.v1"))).toBeNull();
});

test("正式版匯入測試版：寫到測試版自己的 uid，正式版不動，可還原", async ({ page }) => {
  await setup(page, both(), SEEN, PLAYER_USER, FORMAL, TESTER);
  await openEntry(page);
  await expect(page.locator(".di-box")).toContainText("把正式版儲存的方案帶到測試版");
  expect(await page.evaluate(() => window.__fakeDI.formalProject)).toBe("yinian-test"); /* 隱藏小頁連的是測試版資料庫 */
  await pick(page, "zhuangbei").check(); await page.locator(".di-next").click();
  await expect(page.locator(".di-warn")).toContainText("測試版有 1 個同名方案會被覆蓋"); await expect(page.locator(".di-warn")).toContainText("主力");
  await page.locator(".di-cancel").click(); await expect(page.locator(".di-pick")).toHaveCount(6); expect(await doc(page, "users-test/t9")).toEqual(both()["users-test/t9"]);
  await page.locator(".di-next").click(); await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已覆蓋 1 個、新增 1 個方案。打開測試版的計算機就看得到");
  const after = await doc(page, "users-test/t9");
  expect(after.testZhuangbeiPresets.map((p) => [p.id, p.name, p.state["cur-lv"]])).toEqual([[11, "主力", "90"], [12, "留著", "20"], [2, "備用", "50"]]);
  expect([after.changelogReadSeq, after.testZhuangbeiSettings, Object.keys(after).sort()]).toEqual([5, { "cur-lv": "7" }, ["changelogReadSeq", "testImportLog", "testZhuangbeiPresets", "testZhuangbeiSettings"]]);
  expect(await doc(page, "users/u1")).toEqual(both()["users/u1"]); expect(await doc(page, "users-test/u1")).toBeUndefined(); expect(await doc(page, "users/t9")).toBeUndefined();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("presetImport.backups:")))).toEqual(["presetImport.backups:t9"]);
  await page.locator(".di-back").click(); await page.locator(".di-restore").click(); await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已還原 2 個方案");
  expect((await doc(page, "users-test/t9")).testZhuangbeiPresets.map((p) => [p.id, p.state["cur-lv"]])).toEqual([[11, "10"], [12, "20"]]);
  await page.locator(".di-close").click(); await expect(page.locator("iframe")).toHaveCount(0);
});

test("正式版匯入測試版：測試版登出了就請玩家去登入；登入的是別人就不寫", async ({ page }) => {
  await setup(page, both(), SEEN, PLAYER_USER, FORMAL + encodeURIComponent("更新日誌") + "/", null);
  const entry = page.locator(".di-entry"); await expect(entry).toHaveCount(1, { timeout: 8000 }); await entry.evaluate((e) => e.click());
  await expect(page.locator(".di-msg")).toContainText("還沒登入測試版");
  expect(decodeURIComponent(await page.locator(".di-link").evaluate((e) => e.href))).toBe(decodeURIComponent(BASE));
  await page.evaluate(() => window.__fakeDI.setFormalUser({ uid: "t9", email: "other@example.com", emailVerified: true })); await page.locator(".di-retry").click();
  await expect(page.locator(".di-msg")).toContainText("測試版目前登入的是另一個帳號"); await expect(page.locator(".di-pick")).toHaveCount(0);
  const code = await page.evaluate(async () => { const o = window.__fakeDI.formalUser(); try { await window.__dataImport.executeImport(firebase.firestore(), { uid: "u1", dstUid: o.uid, dstUser: o,
    srcEnv: "formal", dstEnv: "test", calcs: ["zhuangbei"], signature: "", storage: localStorage }); return "not-rejected"; } catch (e) { return e.code; } });
  expect(code).toBe("access-denied"); expect(await doc(page, "users-test/t9")).toEqual(both()["users-test/t9"]);
  await page.evaluate((u) => window.__fakeDI.setFormalUser(u), TESTER); await page.locator(".di-retry").click(); await expect(page.locator(".di-pick")).toHaveCount(6);
});

test("測試版還沒有任何資料的帳號也能匯入", async ({ page }) => {
  const d = both(); delete d["users-test/t9"]; await setup(page, d, SEEN, PLAYER_USER, FORMAL, TESTER);
  await openEntry(page); await pick(page, "zhuangbei").check(); await page.locator(".di-next").click(); await expect(page.locator(".di-warn")).toHaveCount(0); await page.locator(".di-go").click();
  await expect(page.locator(".di-msg")).toContainText("已覆蓋 0 個、新增 2 個方案"); expect((await doc(page, "users-test/t9")).testZhuangbeiPresets.map((p) => p.name)).toEqual(["主力", "備用"]);
});

for (const c of CALCS) {
  test("從正式版匯入與還原後打開測試版" + c.dir + "，舊裝置不會把舊方案蓋回來", async ({ page, browser }) => {
    const v = (n) => c.num ? n : String(n), T = 1700000000000;
    const S = (n) => Object.assign(c.num ? { version: 1 } : {}, { [c.f]: v(n) });
    const base = c.sp.replace("Presets", ""), old = [P(11, "主力", S(10), T), P(12, "留著", S(20), T)];
    const dst = { [c.sp]: old, [base + "UpdatedAt"]: T, [base + "DeviceId"]: "other-device", [base + "Settings"]: S(33) };
    await setup(page, { "users-test/u1": dst, "users/u1": { [c.dp]: [P(1, "主力", S(90), T), P(2, "備用", S(50), T)] } }, SEEN, PLAYER_USER, FORMAL);
    await openEntry(page); await pick(page, c.id).check(); await page.locator(".di-next").click(); await page.locator(".di-go").click();
    await expect(page.locator(".di-msg")).toContainText("已覆蓋 1 個、新增 1 個方案");
    const imported = await doc(page, "users-test/u1");
    await page.locator(".di-back").click(); await page.locator(".di-restore").click(); await page.locator(".di-go").click();
    await expect(page.locator(".di-msg")).toContainText("已還原 2 個方案");
    const restored = await doc(page, "users-test/u1"), K = "test:u1:" + c.key + ".";
    async function visit(cloud, presets, at, want) {
      const context = await browser.newContext(), p2 = await context.newPage();
      await setup(p2, { "users-test/u1": cloud }, { "test:firebaseProject": "yinian-test", "test:currentUid": "u1", [K + "presets.v1"]: JSON.stringify(presets),
        [K + "presetsBackup.v1"]: JSON.stringify(presets), [K + "updatedAt.v1"]: String(at), [K + "deviceId.v1"]: "this-device" }, PLAYER_USER, BASE + encodeURIComponent(c.dir) + "/");
      const read = () => p2.evaluate(([k, f]) => JSON.parse(localStorage.getItem(k + "presets.v1") || "[]").map((q) => q.name + "=" + q.state[f]).sort(), [K, c.f]);
      await expect.poll(read, { timeout: 8000 }).toEqual(want);
      await p2.waitForTimeout(1200);
      expect((await doc(p2, "users-test/u1"))[c.sp].map((q) => q.name + "=" + q.state[c.f]).sort()).toEqual(want);
      await context.close();
    }
    await visit(imported, old, T, ["主力=90", "備用=50", "留著=20"].sort());
    await visit(restored, imported[c.sp], imported[base + "UpdatedAt"], ["主力=10", "留著=20"].sort());
  });
}

/* ===== 匯入後的提醒與方案標記（宇澤 2026-12-26）：打開被匯入的那一站，登入後跳一次；方案清單標「○○匯入」 ===== */
const NOTICE_TITLE = "有方案匯入進來了";
const notice = (page) => page.locator(".di-box", { hasText: NOTICE_TITLE });
const FT = 1700000000000;
const batch = (id, at, from, calcs) => ({ id, at, from, calcs });
/* side：被匯入的那一站 */
const SIDES = [
  { name: "正式版", home: FORMAL, coll: "users", log: "importLog", seen: "importSeenAt", from: "test", src: "測試版", pre: (c) => c.dp, key: (c) => "u1:" + c.key + ".", local: { currentUid: "u1" } },
  { name: "測試版", home: BASE, coll: "users-test", log: "testImportLog", seen: "testImportSeenAt", from: "formal", src: "正式版", pre: (c) => c.sp, key: (c) => "test:u1:" + c.key + ".", local: { "test:firebaseProject": "yinian-test", "test:currentUid": "u1" } },
];
for (const S of SIDES) test.describe("被匯入的" + S.name, () => {
  const state = (c, n) => Object.assign(c.num ? { version: 1 } : {}, { [c.f]: c.num ? n : String(n) });
  const base = (c) => S.pre(c).replace(/Presets$/, "").replace(/^presets$/, "");
  const cloud = (c, extra) => Object.assign({ changelogReadSeq: 999, [S.pre(c)]: [P(2, "帶來的", state(c, 50), FT), P(12, "原本的", state(c, 20), FT - 5)],
    [base(c) ? base(c) + "UpdatedAt" : "updatedAt"]: FT, [S.log]: [batch("b1", FT, S.from, [{ id: c.id, items: [{ id: 2, name: "帶來的", stamp: FT, over: true }] }])] }, extra);
  const at = (c) => S.home + encodeURIComponent(c.dir) + "/";
  const tags = (page) => page.evaluate(() => [...document.querySelectorAll("#preset-list .preset-row")].map((r) => [r.querySelector(".pname").firstChild.textContent.replace("（目前方案）", ""), (r.querySelector(".import-tag") || {}).textContent || ""]));

  test("登入後跳一次提醒，按知道了就記在帳號裡，重開和別台都不再跳", async ({ page, browser }) => {
    const c = CALCS[4], path = S.coll + "/u1";
    await setup(page, { [path]: cloud(c) }, S.local, PLAYER_USER, S.home);
    await expect(notice(page)).toBeVisible({ timeout: 8000 });
    await expect(notice(page)).toContainText("從" + S.src + "帶來了 1 個方案"); await expect(notice(page)).toContainText("帶來的（取代原本同名的）"); await expect(notice(page)).toContainText("標「" + S.src + "匯入」");
    expect(decodeURIComponent(await notice(page).locator(".di-link").evaluate((e) => e.href))).toBe(decodeURIComponent(at(c)));
    expect((await doc(page, path))[S.seen]).toBeUndefined();
    await page.locator(".di-ok").click(); await expect(notice(page)).toHaveCount(1); await expect(notice(page)).toBeHidden();
    await expect.poll(async () => (await doc(page, path))[S.seen]).toBe(FT);
    const after = await doc(page, path); delete after[S.seen]; expect(after).toEqual(cloud(c)); /* 只多了看過的時間 */
    await page.waitForTimeout(1500); await expect(notice(page)).toBeHidden();
    await page.reload(); await page.waitForFunction(() => !!window.__playerDoc); await page.waitForTimeout(1500); await expect(notice(page)).toHaveCount(0);
    const context = await browser.newContext(), p2 = await context.newPage(); /* 別台裝置：本機什麼都沒有，雲端說看過了 */
    await setup(p2, { [path]: cloud(c, { [S.seen]: FT }) }, S.local, PLAYER_USER, S.home); await p2.waitForFunction(() => !!window.__playerDoc); await p2.waitForTimeout(1500);
    await expect(notice(p2)).toHaveCount(0); await context.close();
  });

  test("沒登入、沒匯入過、別人的紀錄、紀錄壞掉都不跳，也不出錯", async ({ browser }) => {
    const c = CALCS[4];
    for (const [data, user] of [[{ "x/x": {} }, null], [{ [S.coll + "/u1"]: { changelogReadSeq: 999 } }, PLAYER_USER], [{ [S.coll + "/u2"]: cloud(c), [S.coll + "/u1"]: { changelogReadSeq: 999 } }, PLAYER_USER],
      [{ [S.coll + "/u1"]: { changelogReadSeq: 999, [S.log]: [null, 5, { id: 1 }, { id: "x", at: "y", calcs: 3 }, batch("b", FT, "mars", []), batch("b2", FT, S.from, [{ id: "zhuangbei", items: "?" }])] } }, PLAYER_USER]]) {
      const context = await browser.newContext(), page = await context.newPage(), errors = []; page.on("pageerror", (e) => errors.push(String(e)));
      await setup(page, data, S.local, user, S.home); await page.waitForTimeout(2500); await expect(notice(page)).toHaveCount(0); expect(errors).toEqual([]); await context.close();
    }
  });

  test("問題回報開著時先不跳，關掉後才跳；Esc 也算看過", async ({ page }) => {
    const c = CALCS[4], path = S.coll + "/u1"; await setup(page, { [path]: { changelogReadSeq: 999 } }, S.local, PLAYER_USER, S.home);
    await page.waitForFunction(() => !!window.__playerDoc); await page.locator("#pr-btn").click(); await expect(page.locator("#pr-panel")).toBeVisible();
    await page.evaluate(([k, v]) => { localStorage.setItem(k, v); }, ["presetImport.log:u1", JSON.stringify({ list: cloud(c)[S.log].map((b) => Object.assign(b, { at: Date.now() })), seen: 0 })]);
    await page.waitForTimeout(1800); await expect(notice(page)).toHaveCount(0);
    await page.keyboard.press("Escape"); await expect(notice(page)).toBeVisible({ timeout: 5000 });
    await page.keyboard.press("Escape"); await expect(notice(page)).toBeHidden(); await expect.poll(async () => !!(await doc(page, path))[S.seen]).toBe(true);
  });

  for (const c of CALCS) test(c.dir + "：只有匯入的方案有標記，重新儲存或改名後就不標", async ({ page }) => {
    await setup(page, { [S.coll + "/u1"]: cloud(c, { [S.seen]: FT }) }, S.local, PLAYER_USER, at(c));
    const label = S.src + "匯入", open = async () => { if (await page.locator("#preset-body").isHidden()) await page.locator("#preset-toggle").click(); };
    await open(); await expect.poll(() => tags(page), { timeout: 8000 }).toEqual([["帶來的", label], ["原本的", ""]]);
    const row = (n) => page.locator("#preset-list .preset-row", { hasText: n });
    await row("帶來的").getByRole("button", { name: /^改名/ }).click(); await page.locator("#preset-list input.rename").fill("新名字"); await page.getByRole("button", { name: /^確認改名/ }).click();
    await expect.poll(() => tags(page)).toEqual([["新名字", ""], ["原本的", ""]]);
  });

  test("用目前設定重新儲存後不標；載入不影響標記", async ({ page }) => {
    const c = CALCS[4]; await setup(page, { [S.coll + "/u1"]: cloud(c, { [S.seen]: FT }) }, S.local, PLAYER_USER, at(c)); await page.locator("#preset-toggle").click();
    await expect.poll(() => tags(page), { timeout: 8000 }).toEqual([["帶來的", S.src + "匯入"], ["原本的", ""]]);
    const row = page.locator("#preset-list .preset-row", { hasText: "帶來的" });
    for (let i = 0; i < 3 && !(await row.evaluate((e) => e.classList.contains("current"))); i++) await row.locator(".btn-small").nth(0).click();
    await expect(row).toHaveClass(/current/); await expect(row.locator(".import-tag")).toHaveText(S.src + "匯入");
    await row.locator(".btn-small").nth(1).click(); await row.locator(".btn-small").nth(1).click(); await expect(row.locator(".import-tag")).toHaveCount(0);
  });
});

test("另一個分頁剛匯入：開著的正式版馬上跳提醒、方案出現後有標記；還原後都沒有", async ({ context }) => {
  const imp = await context.newPage(), formal = await context.newPage();
  await setup(formal, { "users/u1": { changelogReadSeq: 999 } }, S0(), PLAYER_USER, FORMAL); await formal.waitForFunction(() => !!window.__playerDoc);
  await setup(imp, seed(), {}, PLAYER_USER, BASE); await openEntry(imp); await pick(imp, "zhuangbei").check(); await imp.locator(".di-next").click(); await imp.locator(".di-go").click();
  await expect(imp.locator(".di-msg")).toContainText("已覆蓋 1 個、新增 1 個方案");
  const d = await doc(imp, "users/u1"); expect(d.importLog).toHaveLength(1);
  expect(d.importLog[0].calcs).toEqual([{ id: "zhuangbei", items: d.zhuangbeiPresets.filter((p) => p.name !== "留著").map((p) => ({ id: p.id, name: p.name, stamp: p.updated_at, over: p.name === "主力" })) }]);
  await expect(notice(formal)).toBeVisible({ timeout: 5000 }); await expect(notice(formal)).toContainText("從測試版帶來了 2 個方案");
  await imp.locator(".di-back").click(); await imp.locator(".di-restore").click(); await imp.locator(".di-go").click(); await expect(imp.locator(".di-msg")).toContainText("已還原 2 個方案");
  expect((await doc(imp, "users/u1")).importLog).toEqual([]);
  expect(await imp.evaluate(() => JSON.parse(localStorage.getItem("presetImport.log:u1")).list)).toEqual([]);
});
function S0() { return { currentUid: "u1" }; }

test("日誌分組渲染順序顏色標籤空隱藏", async ({ page }) => {
  await setup(page, seed());
  const heads = await page.evaluate(() => {
    const box = document.createElement("div");
    document.body.appendChild(box);
    window.Changelog.renderEntry(box, { version: "v39.1", title: "測試", items: [
      { category: "修正", text: "修1" }, { category: "新增", text: "新1" },
      { category: "優化", text: "優1" }, { category: "修正", text: "修2" }] });
    return Array.from(box.querySelectorAll(".cl-cat-head")).map(h => ({
      text: h.textContent, color: getComputedStyle(h).color, weight: getComputedStyle(h).fontWeight }));
  });
  expect(heads.map(h => h.text)).toEqual(["🟢 新增", "🟣 優化", "🟠 修正"]);
  expect(heads[0].color).not.toBe(heads[1].color);
});

/* 空白判斷用的預設寫在 data-import.js，頁面的預設改了這裡會擋 */
for (const [label, base] of [["測試版", BASE], ["正式版", FORMAL]]) test(label + "禮包計算機：剛打開的樣子算空白，改任何一格就不算", async ({ page }) => {
  await setup(page, {}, {}, null, base + encodeURIComponent("禮包計算機") + "/"); await page.waitForFunction(() => !!window.__dataImport && !!window.__gift);
  const r = await page.evaluate(() => { const c = window.__dataImport.CALCS.find((x) => x.id === "libao"), s = {}, blank = (o) => window.__dataImport.isBlankPreset(c, { state: o }); window.__lbFields.forEach((id) => { s[id] = document.getElementById(id).value; });
    return { n: Object.keys(s).length, start: blank(s), missed: Object.keys(s).filter((k) => blank(Object.assign({}, s, { [k]: s[k] === "9" ? "8" : "9" }))), zero: Object.keys(s).filter((k) => s[k] !== "0" && blank(Object.assign({}, s, { [k]: "0" }))), extra: Object.keys(c.start).filter((k) => !(k in s)) }; });
  expect(r.n).toBeGreaterThan(140); expect(r).toMatchObject({ start: true, missed: [], zero: [], extra: [] });
});

for (const [label, base, env] of [["測試版", BASE, "test:"], ["正式版", FORMAL, ""]]) {
  test(label + "萬妖果最高境界：新使用者預設是、是在上，已存的否不變（宇澤 2026-12-23）", async ({ page, browser }) => {
    const url = base + encodeURIComponent("萬妖果計算機") + "/";
    await setup(page, {}, {}, null, url);
    expect(await page.locator("#in-top option").allTextContents()).toEqual(["是", "否"]);
    await expect(page.locator("#in-top")).toHaveValue("是");
    await page.evaluate(() => window.__setAuthUid("brand-new-user")); /* 切到全新帳號，回到預設 */
    await expect(page.locator("#in-top")).toHaveValue("是");
    const context = await browser.newContext(), p2 = await context.newPage();
    await setup(p2, {}, { [env + "guest:wanyaoguo.state.v1"]: JSON.stringify({ "in-top": "否", "in-progress": "30" }) }, null, url);
    await expect(p2.locator("#in-progress")).toHaveValue("30");
    await expect(p2.locator("#in-top")).toHaveValue("否");
    await context.close();
  });

  test(label + "寵物目前與目標的顏色和裝備相同（深淺色）", async ({ page }) => {
    const read = () => page.evaluate(() => [".field.cur", ".field.tgt"].map((s) => {
      const f = document.querySelector(s);
      return [getComputedStyle(f.querySelector("label")).color, getComputedStyle(f.querySelector("select")).borderTopColor];
    }));
    const got = {};
    await setup(page, {}, {}, null, base + encodeURIComponent("寵物計算機") + "/");
    for (const dir of ["寵物計算機", "裝備計算機"]) {
      await page.goto(base + encodeURIComponent(dir) + "/");
      /* 空白寵物卡會自動收合；WebKit 不更新未顯示元素的計算樣式，所以要量看得到的欄位 */
      const label = page.locator(".field.cur label").first();
      if (dir === "寵物計算機") {
        await expect(page.locator("#pet1-toggle")).toHaveAttribute("aria-expanded", "false");
        await page.click("#pet1-toggle");
      }
      await expect(label).toBeVisible();
      for (const theme of ["light", "dark"]) {
        await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
        await page.waitForTimeout(400);
        got[dir + theme] = await read();
      }
    }
    expect(got["寵物計算機light"]).toEqual(got["裝備計算機light"]);
    expect(got["寵物計算機dark"]).toEqual(got["裝備計算機dark"]);
    expect(got["寵物計算機light"]).not.toEqual(got["寵物計算機dark"]);
  });
}

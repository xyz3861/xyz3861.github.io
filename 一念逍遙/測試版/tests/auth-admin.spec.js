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

/* 登入過的人數：假的 Firestore 記下讀寫；總數查詢用攔截網址回應 */
const SITES = { 測試版: { base: BASE, coll: "members-test", key: "test:loginCounted.v1.u1", project: "yinian-test", base0: 0 }, 正式版: { base: new URL("../", BASE).href, coll: "members", key: "loginCounted.v1.u1", project: "yinian-765f5", base0: 14 } };
async function openCount(page, site, cfg, url) {
  cfg = { ...cfg, ...SITES[site] };
  await page.addInitScript((c) => {
    const L = window.__L = { gets: 0, sets: [], mode: c.mode };
    localStorage.setItem("changelogPopupSeen:test", "999999"); localStorage.setItem("changelogPopupSeen", "999999"); /* 新版通知由 changelog.spec.js 測，這裡不讓它擋住按鈕 */
    if (c.counted) localStorage.setItem(c.key, "1");
    const user = c.email && { uid: "u1", email: c.email, emailVerified: true, metadata: { creationTime: c.created || "Sat, 26 Dec 2026 12:00:00 GMT" }, getIdToken: () => Promise.resolve("idtok") };
    const other = { get: () => Promise.resolve({ exists: false, data: () => ({}) }), set: () => Promise.resolve(), onSnapshot: () => () => {}, collection: () => coll("x") };
    const member = { get: (o) => { L.gets++; L.src = o && o.source; return L.mode === "denied" ? Promise.reject(Object.assign(new Error("x"), { code: "permission-denied" })) : Promise.resolve({ exists: L.mode === "exists" }); },
      set: (d) => { L.sets.push(d); return Promise.resolve(); } };
    const coll = (name) => ({ doc: () => name === c.coll ? member : other, where() { return this; }, orderBy() { return this; }, limit() { return this; }, onSnapshot: () => () => {} });
    const firestore = () => ({ collection: coll });
    firestore.FieldValue = { serverTimestamp: () => "SERVER_TIME", delete: () => ({}) };
    const auth = () => ({ currentUser: user || null, getRedirectResult: () => Promise.resolve({}), signOut: () => Promise.resolve(), onAuthStateChanged: (cb) => { setTimeout(() => cb(user || null), 0); return () => {}; } });
    auth.GoogleAuthProvider = function () {};
    Object.defineProperty(window, "firebase", { value: { apps: [{}], initializeApp: () => ({}), app: () => ({ options: { projectId: c.project } }), auth, firestore }, configurable: true });
  }, cfg);
  const hits = [];
  await page.route("https://firestore.googleapis.com/**", (r) => { hits.push({ url: decodeURIComponent(r.request().url()), auth: r.request().headers().authorization, body: r.request().postDataJSON() });
    const a = cfg.replies ? cfg.replies[Math.min(hits.length, cfg.replies.length) - 1] : 1234;
    return a === "net" ? r.abort() : typeof a === "string" ? r.fulfill({ status: Number(a), headers: { "access-control-allow-origin": "*" }, json: { error: {} } })
      : r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: [{ result: { aggregateFields: { n: { integerValue: String(a) } } } }] }); });
  await page.goto(cfg.base + url);
  return hits;
}
const ADMIN_URL = encodeURIComponent("管理員") + "/";

for (const site of ["測試版", "正式版"]) test(site + " 登入人數：玩家第一次登入記一筆、只有時間；之後同裝置不再讀寫，別台記過就不重複", async ({ page }) => {
  const hits = await openCount(page, site, { email: "p@example.test", mode: "new" }, encodeURIComponent("刷怪計算機") + "/");
  await expect.poll(() => page.evaluate(() => window.__L.sets)).toEqual([{ firstAt: "SERVER_TIME" }]);
  expect(await page.evaluate(() => window.__L.src)).toBe("server");
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), SITES[site].key)).toBe("1");
  await page.reload(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => [window.__L.gets, window.__L.sets.length])).toEqual([0, 0]);
  await page.evaluate((k) => localStorage.removeItem(k), SITES[site].key);
  await page.addInitScript(() => { window.__L.mode = "exists"; });
  await page.reload();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), SITES[site].key)).toBe("1");
  expect(await page.evaluate(() => window.__L.sets.length)).toBe(0);
  expect(hits.length).toBe(0);
});

for (const site of ["測試版", "正式版"]) test(site + " 登入人數：Rules 還沒開放時玩家看不到任何錯誤，下次開網頁會再試；沒登入不記", async ({ page }) => {
  await openCount(page, site, { email: "p@example.test", mode: "denied" }, "");
  await expect.poll(() => page.evaluate(() => window.__L.gets)).toBe(1);
  await page.waitForTimeout(300);
  expect(await page.evaluate((k) => [window.__L.sets.length, localStorage.getItem(k), !!document.querySelector("#save-error-tip:not([hidden])")], SITES[site].key)).toEqual([0, null, false]);
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__L.gets)).toBe(1);
  const p2 = await page.context().newPage();
  await openCount(p2, site, { mode: "new" }, ""); await p2.waitForTimeout(500);
  expect(await p2.evaluate(() => window.__L.gets)).toBe(0);
});

for (const site of ["測試版", "正式版"]) test(site + " 登入人數：管理員看得到總數、只查筆數不下載名單；失敗會講原因、可再試；非管理員看不到也不查", async ({ page }) => {
  await page.setViewportSize({ width: 411, height: 900 });
  const hits = await openCount(page, site, { email: OWNER, mode: "new", replies: ["403", "net", 1234] }, ADMIN_URL);
  const box = page.locator("#login-count"), num = box.locator(".lc-num"), note = box.locator(".lc-note"), btn = box.getByRole("button");
  await expect(note).toHaveText("資料庫還沒開放這項統計（Rules 尚未更新）。"); await expect(num).toHaveText("—");
  await expect(note).toHaveClass(/kind-error/);
  await btn.click(); await expect(note).toHaveText("讀取失敗，請確認網路後再試一次。");
  await btn.click(); await expect(num).toHaveText((1234 + SITES[site].base0).toLocaleString("zh-TW") + " 人");
  await expect(note).toHaveText("累計登入過的帳號，不是在線人數。"); await expect(note).not.toHaveClass(/kind-error/);
  await expect(btn).toHaveText("重新整理");
  const [a, b] = [await btn.boundingBox(), await note.boundingBox()];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  { /* 公告和人數卡片不貼在一起（宇澤 2026-12-25，兩站都要） */
    const gap = await page.evaluate(() => { const a = document.getElementById("announce"); a.hidden = false; document.getElementById("announce-text").textContent = "公告"; return document.getElementById("login-count").getBoundingClientRect().top - a.getBoundingClientRect().bottom; });
    expect(gap).toBeGreaterThanOrEqual(16);
  }
  expect(hits.every((h) => h.auth === "Bearer idtok" && h.url.endsWith("/projects/" + SITES[site].project + "/databases/(default)/documents:runAggregationQuery"))).toBe(true);
  expect(hits[0].body.structuredAggregationQuery.structuredQuery).toEqual({ from: [{ collectionId: SITES[site].coll }] });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  const p2 = await page.context().newPage();
  const h2 = await openCount(p2, site, { email: "p@example.test", mode: "exists" }, ADMIN_URL);
  await p2.waitForTimeout(500);
  await expect(p2.locator("#login-count")).toBeHidden(); expect(h2.length).toBe(0);
});

test("正式版 登入人數：起點之前建立的帳號已算在 14 人裡，不重複記；剛好在起點和之後建立的才記", async ({ page }) => {
  await openCount(page, "正式版", { email: "p@example.test", mode: "new", created: "Fri, 25 Dec 2026 07:39:32 GMT" }, "");
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), SITES.正式版.key)).toBe("1");
  expect(await page.evaluate(() => [window.__L.gets, window.__L.sets.length])).toEqual([0, 0]);
  for (const created of ["Fri, 25 Dec 2026 07:39:33 GMT", "Fri, 25 Dec 2026 07:39:34 GMT"]) {
    const p = await page.context().newPage();
    await p.addInitScript((k) => { if (!sessionStorage.getItem("x")) { sessionStorage.setItem("x", "1"); localStorage.removeItem(k); } }, SITES.正式版.key);
    await openCount(p, "正式版", { email: "p@example.test", mode: "new", created }, "");
    await expect.poll(() => p.evaluate(() => window.__L.sets.length), { message: created }).toBe(1);
    await p.close();
  }
});

for (const site of ["測試版", "正式版"]) test(site + " 公告設定：編輯框填滿畫面，發布、清除按鈕不用捲就看得到；有公告、有提示時也不蓋到", async ({ page }) => {
  const url = site === "測試版" ? BASE : new URL("../", BASE).href; await page.route(/gstatic\.com\/firebasejs\//, (r) => r.abort());
  for (const [w, h] of [[1920, 950], [1280, 800], [1000, 600], [390, 844], [360, 640]]) {
    await page.setViewportSize({ width: w, height: h }); await page.goto(url + encodeURI("管理員/公告設定/"));
    await expect(page.locator("#announce-edit")).toBeHidden(); /* 不是管理員還是看不到 */
    await page.evaluate(() => { document.getElementById("announce-edit").hidden = false; }); const at = site + w + "x" + h;
    const read = () => page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), t = r("#announce-input"), b = r("#btn-announce-publish"), c = r("#btn-announce-clear"), n = document.getElementById("announce-notice"); return { fixed: [...document.querySelectorAll("button")].filter((e) => e.offsetWidth && getComputedStyle(e).position === "fixed" && !/^(btn-menu|side-toggle)$/.test(e.id)).length, h: t.height, w: t.width, gap: b.top - t.bottom, end: Math.max(b.bottom, c.bottom), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, tall: document.documentElement.scrollHeight - window.innerHeight, note: n.hidden ? null : n.getBoundingClientRect().top - b.bottom, hit: [...document.querySelectorAll("button")].filter((e) => e.offsetWidth && getComputedStyle(e).position === "fixed" && !/^(btn-menu|side-toggle)$/.test(e.id)).map((e) => e.getBoundingClientRect()).some((q) => q.top < c.bottom && q.bottom > c.top && q.left < c.right && q.right > c.left) }; });
    const x = await read(); expect(x.h, at + JSON.stringify(x)).toBeGreaterThan(h * 0.42); expect(x.end, at).toBeLessThanOrEqual(h); expect(x.gap, at).toBeGreaterThanOrEqual(6); expect(x.over, at).toBe(0); expect(x.tall, at).toBeLessThanOrEqual(0); expect(x.fixed, at).toBeGreaterThan(0); expect(x.hit, at).toBe(false); /* 右下角的回報按鈕 */ if (w > 1400) expect(x.w, at).toBeGreaterThan(1050);
    await page.evaluate(() => { document.getElementById("announce").hidden = false; document.getElementById("announce-text").textContent = "今晚更新".repeat(12); const n = document.getElementById("announce-notice"); n.hidden = false; n.textContent = "已發布"; });
    const y = await read(); expect(y.h, at).toBeGreaterThanOrEqual(180); expect(y.gap, at).toBeGreaterThanOrEqual(6); expect(y.note, at).toBeGreaterThanOrEqual(0); expect(y.over, at).toBe(0);
  }
});

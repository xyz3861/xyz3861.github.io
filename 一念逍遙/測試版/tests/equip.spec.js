// 裝備計算機瀏覽器回歸：操作、上限、個別修改、方案、帳號隔離、雲端合併。
// 假 Firebase（不連線上）；執行：npx playwright test equip.spec.js
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
isolateOnline(test);
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL_BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(BASE) ? new URL("../", BASE).href : BASE;
for (const SITE of [{ name: "測試版", base: BASE, ns: "test:", users: "users-test/", f: "testZhuangbei" }, { name: "正式版", base: FORMAL_BASE, ns: "", users: "users/", f: "zhuangbei" }]) {
test.describe(SITE.name, () => {
const URL_EQ = SITE.base + encodeURIComponent("裝備計算機") + "/";

async function open(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  await page.goto(URL_EQ);
  await expect(page.locator("#out-summary .stat")).toHaveCount(4);
  return errors;
}
async function pick(page, id, text) {
  if (/-xianmo$/.test(id)) return page.locator(`.xm-btn[data-xianmo=${id.slice(0, 3)}]`).filter({ hasText: new RegExp("^" + text) }).click();
  await page.click("#" + id);
  await page.locator(`#${id}-cs-list .cs-option`).filter({ hasText: new RegExp("^" + text) }).first().click();
}
const state = (page, uid = "guest") => page.evaluate((u) => JSON.parse(localStorage.getItem(u + ":zhuangbei.state.v1")), SITE.ns + uid);

test("預設全空、結果全部足夠", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#out-summary .v")).toHaveText(["足夠", "足夠", "足夠", "足夠"]);
  await expect(page.locator("#btn-clear-items")).toBeDisabled();
  expect(errors).toEqual([]);
});

test("缺、多、補天玉自動合成玉髓與計算明細", async ({ page }) => {
  await open(page);
  // 標準答案「多的玉合成髓（少量髓）」：金仙精5 230級仙魔3 → 太乙精1 120級
  await pick(page, "cur-realm", "金仙"); await pick(page, "cur-star", "5"); await page.fill("#cur-lv", "230"); await pick(page, "cur-xianmo", "3 件");
  await pick(page, "tar-realm", "太乙"); await pick(page, "tar-star", "1"); await page.fill("#tar-lv", "120");
  const z = require("./equipment-cases.json").scenarios.find((s) => s.name === "多的玉合成髓（少量髓）");
  const f = (v) => (v > 0 ? "尚缺 " : v < 0 ? "多 " : "") + (v ? Math.abs(v).toLocaleString("zh-TW") : "足夠");
  await expect(page.locator("#out-summary .v")).toHaveText(z.diff.map(f));
  await expect(page.locator("#out-jade")).toContainText(z.marrowMadeFromJade.toLocaleString("zh-TW") + " 補天玉髓");
  await expect(page.locator("#out-have")).toBeHidden();
  await page.click("#result-details summary");
  await expect(page.locator("#out-have .v")).toHaveText(z.have.map((v) => v.toLocaleString("zh-TW")));
  await expect(page.locator("#out-need .v")).toHaveText(z.need.map((v) => v.toLocaleString("zh-TW")));
});

test("超過上限直接存上限，之後調高不會跳回；最高精煉依境界", async ({ page }) => {
  await open(page);
  await page.fill("#cur-lv", "999");
  await expect(page.locator("#cur-lv")).toHaveValue("120");
  await expect(page.locator("#cur-lv-max")).toHaveText("已達上限 120");
  await page.fill("#s0-cur-lv", "500");
  await expect(page.locator("#s0-cur-lv")).toHaveValue("120");
  await pick(page, "cur-star", "5");
  await expect(page.locator("#cur-lv")).toHaveValue("120");
  await expect(page.locator("#cur-lv-max")).toHaveText("上限 170");
  await expect(page.locator("#s0-cur-lv")).toHaveValue("120");
  // 太乙有精煉 6，換回真仙會壓到 5
  await expect(page.locator("#cur-star-cs-list .cs-option")).toHaveCount(6);
  await pick(page, "cur-realm", "太乙"); await pick(page, "cur-star", "6"); await page.fill("#cur-lv", "260");
  await pick(page, "cur-realm", "真仙");
  await expect(page.locator("#cur-star")).toHaveValue("5");
  await expect(page.locator("#cur-lv")).toHaveValue("220");
  const s = await state(page);
  expect([s["cur-star"], s["cur-lv"], s["s0-cur-lv"]]).toEqual(["5", "220", "120"]);
});

test("個別修改：與整套同值也保留、清空等級恢復跟隨、清除後全部跟隨", async ({ page }) => {
  await open(page);
  await page.fill("#cur-lv", "100");
  await expect(page.locator("#s1-cur-lv")).toHaveAttribute("placeholder", "100");
  await page.fill("#s0-cur-lv", "100");
  await pick(page, "s3-tar-star", "2");
  await expect(page.locator(".eq-cell.edited")).toHaveCount(2);
  await page.fill("#cur-lv", "110");
  await expect(page.locator("#s0-cur-lv")).toHaveValue("100");
  await expect(page.locator("#s1-cur-lv")).toHaveAttribute("placeholder", "110");
  await page.reload();
  await expect(page.locator("#s0-cur-lv")).toHaveValue("100");
  await expect(page.locator("#s3-tar-star")).toHaveValue("2");
  await page.fill("#s0-cur-lv", "");
  await expect(page.locator("#s0")).not.toHaveClass(/edited/);
  await page.click("#btn-clear-items");
  await expect(page.locator(".eq-cell.edited")).toHaveCount(0);
  const s = await state(page);
  expect(Object.keys(s)).toHaveLength(46);
  expect(Object.keys(s).filter((k) => /^s\d/.test(k)).every((k) => s[k] === "")).toBe(true);
  expect(s["cur-lv"]).toBe("110");
});

test("仙魔標示依數量套在法寶第一排", async ({ page }) => {
  await open(page);
  await pick(page, "cur-xianmo", "1 件"); await pick(page, "tar-xianmo", "3 件");
  await expect(page.locator(".eq-tag.cur:visible")).toHaveCount(1);
  await expect(page.locator(".eq-tag.tar:visible")).toHaveCount(3);
  await expect(page.locator("#s3-cur-xianmo")).toBeVisible();
  await expect(page.locator("#s6-tar-xianmo")).toBeHidden();
  // 目前仙魔在藍排上方、目標仙魔在橘排下方；第一排三格的藍橘兩排互相對齊且在格子正中間
  const top = (id) => page.evaluate((x) => document.getElementById(x).getBoundingClientRect().top, id);
  expect(await top("s3-cur-xianmo")).toBeLessThan(await top("s3-cur-lv"));
  expect(await top("s3-tar-xianmo")).toBeGreaterThan(await top("s3-tar-lv"));
  const mids = await page.evaluate(() => ["s3", "s4", "s5"].map((id) => {
    const c = document.getElementById(id).getBoundingClientRect(), m = document.querySelector("#" + id + " .eq-mid").getBoundingClientRect();
    return [m.top, (m.top + m.bottom) / 2 - (c.top + c.bottom) / 2];
  }));
  for (const [y, off] of mids) { expect(Math.abs(y - mids[0][0])).toBeLessThan(1); expect(Math.abs(off)).toBeLessThan(1); }
  // 標籤顏色跟著目前藍、目標橘
  const color = (sel) => page.evaluate((x) => getComputedStyle(document.querySelector(x)).color, sel);
  expect(await color("#s3-cur-xianmo")).toBe(await color("label[for=cur-gubao]"));
  expect(await color("#s3-tar-xianmo")).toBe(await color("label[for=tar-gubao]"));
  expect(await color("#s3-cur-xianmo")).not.toBe(await color("#s3-tar-xianmo"));
});

test("仙魔件數按鈕：點了就選、只有一顆亮，重新整理後還在", async ({ page }) => {
  await open(page);
  const on = (side) => page.locator(`.xm-btn[data-xianmo=${side}][aria-pressed=true]`);
  await expect(on("cur")).toHaveText("無"); await expect(on("tar")).toHaveText("無");
  await pick(page, "cur-xianmo", "2 件"); await pick(page, "tar-xianmo", "3 件"); await pick(page, "tar-xianmo", "1 件");
  await expect(on("cur")).toHaveText("2 件"); await expect(on("tar")).toHaveText("1 件");
  const s = await state(page);
  expect([s["cur-xianmo"], s["tar-xianmo"]]).toEqual(["2", "1"]);
  await page.reload();
  await expect(on("cur")).toHaveText("2 件"); await expect(on("tar")).toHaveText("1 件");
  await page.click("#btn-reset"); await page.click("#btn-reset");
  await expect(on("cur")).toHaveText("無"); await expect(on("tar")).toHaveText("無");
});

test("一鍵設定含仙魔與古寶：電腦藍色整組在上、橘色整組在下；手機件數各一排、古寶藍左橘右", async ({ page }) => {
  await open(page);
  await expect(page.locator("h2", { hasText: "仙魔法寶" })).toHaveCount(0);
  const pos = () => page.evaluate(() => Object.fromEntries(Object.entries({ cr: "#cur-realm", cx: ".xm-btn[data-xianmo=cur]", cg: "#cur-gubao",
    tr: "#tar-realm", tx: ".xm-btn[data-xianmo=tar]", tg: "#tar-gubao" }).map(([k, q]) => {
    const r = document.querySelector(q).getBoundingClientRect(); return [k, { x: r.left, y: r.top, mid: (r.top + r.bottom) / 2 }];
  })));
  await page.setViewportSize({ width: 1280, height: 900 });
  let p = await pos();
  expect(p.cr.y).toBeLessThan(p.cx.y); expect(p.cx.y).toBeLessThan(p.tr.y); expect(p.tr.y).toBeLessThan(p.tx.y);
  for (const [x, g] of [[p.cx, p.cg], [p.tx, p.tg]]) { expect(Math.abs(x.mid - g.mid)).toBeLessThan(2); expect(x.x).toBeLessThan(g.x); }
  await page.setViewportSize({ width: 390, height: 844 });
  p = await pos();
  expect(p.cx.y).toBeLessThan(p.tx.y); expect(p.cx.x).toBe(p.tx.x); expect(p.tx.y).toBeLessThan(p.cg.y);
  expect(p.cg.y).toBe(p.tg.y); expect(p.cg.x).toBeLessThan(p.tg.x);
  const h = await page.locator(".xm-btn").evaluateAll((els) => els.map((e) => [e.getBoundingClientRect().height, e.scrollWidth - e.clientWidth]));
  for (const [hh, over] of h) { expect(hh).toBeGreaterThanOrEqual(38); expect(over).toBeLessThanOrEqual(0); }
});

test("清空設定要按兩次，已儲存方案不變、可再載入", async ({ page }) => {
  await open(page);
  await page.click("#preset-toggle");
  await page.fill("#cur-lv", "88"); await page.fill("#s8-tar-lv", "77");
  await page.fill("#preset-name", "我的裝備"); await page.click("#btn-save-preset");
  await page.click("#btn-reset");
  await expect(page.locator("#cur-lv")).toHaveValue("88");
  await page.click("#btn-reset");
  await expect(page.locator("#cur-lv")).toHaveValue("");
  await expect(page.locator("#s8-tar-lv")).toHaveValue("");
  const row = page.locator(".preset-row", { hasText: "我的裝備" });
  await row.getByRole("button", { name: "載入方案" }).click();
  await row.getByRole("button", { name: "確認載入方案" }).click();
  await expect(page.locator("#cur-lv")).toHaveValue("88");
  await expect(page.locator("#s8-tar-lv")).toHaveValue("77");
});

for (const width of [320, 360, 390, 768, 1280]) {
  test(`${width}px 不橫向捲動、九格不超出卡片`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    await page.fill("#cur-lv", "999"); await pick(page, "tar-xianmo", "3 件");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const bad = await page.evaluate(() => {
      const c = document.getElementById("sec-items").getBoundingClientRect();
      return [...document.querySelectorAll(".eq-cell,.eq-row input,.eq-row select")].filter((e) => {
        const r = e.getBoundingClientRect(); return r.left < c.left || r.right > c.right || e.scrollWidth > e.clientWidth + 1;
      }).length;
    });
    expect(bad).toBe(0);
  });
}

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
  window.__login = (uid) => { user = uid ? { uid, email: uid + "@example.test", emailVerified: true } : null; localStorage.setItem("__fakeUser", JSON.stringify(user)); authCbs.forEach((cb) => cb(user)); };
  window.firebase = { apps: [], initializeApp() { this.apps.push({}); return {}; }, app() { if (!this.apps.length) throw new Error("no-app"); return this.apps[0]; }, auth, firestore: fs };
})();`;
async function fakeCloud(page) {
  await page.route(/gstatic\.com\/firebasejs\/.*\.js/, (r) => r.fulfill({ contentType: "application/javascript", body: r.request().url().includes("firebase-app-compat") ? SDK : "" }));
}
const cloud = (page, uid) => page.evaluate((u) => (JSON.parse(localStorage.getItem("__fakeCloud") || "{}"))[u], SITE.users + uid);
const ready = (page, uid) => expect.poll(() => page.evaluate(() => [window.__authUid, window.__cloudLocked].join())).toBe(uid + ",false");

test("切換帳號：A 的裝備資料不會出現在 B，切回 A 仍在", async ({ page }) => {
  await fakeCloud(page);
  const errors = await open(page);
  await page.evaluate(() => window.__login("uA")); await ready(page, "uA");
  await page.fill("#cur-lv", "66"); await page.fill("#s2-cur-lv", "55");
  await expect.poll(async () => ((await cloud(page, "uA")) || {})[SITE.f + "Settings"]?.["s2-cur-lv"]).toBe("55");
  await page.evaluate(() => window.__login("uB")); await ready(page, "uB");
  await expect(page.locator("#cur-lv")).toHaveValue(""); await expect(page.locator("#s2-cur-lv")).toHaveValue("");
  expect(((await cloud(page, "uB")) || {})[SITE.f + "Settings"]?.["cur-lv"] || "").toBe("");
  await page.evaluate(() => window.__login("uA")); await ready(page, "uA");
  await expect(page.locator("#cur-lv")).toHaveValue("66"); await expect(page.locator("#s2-cur-lv")).toHaveValue("55");
  expect(errors).toEqual([]);
});

test("雲端：清除的個別修改寫成空字串，另一台裝置不會復活；只寫自己的欄位", async ({ page }) => {
  await fakeCloud(page);
  await open(page);
  await page.evaluate((u) => { localStorage.setItem("__fakeCloud", JSON.stringify({ [u]: { otherCalcSettings: { "bag-di": "7" }, other: 1 } })); window.__login("uA"); }, SITE.users + "uA");
  await ready(page, "uA");
  await page.fill("#cur-lv", "100"); await page.fill("#s0-cur-lv", "90");
  await expect.poll(async () => ((await cloud(page, "uA")) || {})[SITE.f + "Settings"]?.["s0-cur-lv"]).toBe("90");
  await page.click("#btn-clear-items");
  await expect.poll(async () => (await cloud(page, "uA"))[SITE.f + "Settings"]["s0-cur-lv"]).toBe("");
  const doc = await cloud(page, "uA");
  expect(Object.keys(doc[SITE.f + "Settings"])).toHaveLength(46);
  expect(doc.otherCalcSettings).toEqual({ "bag-di": "7" }); expect(doc.other).toBe(1);
  // 模擬另一台裝置：清掉本機，只留雲端
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("zhuangbei")).forEach((k) => localStorage.removeItem(k)));
  await page.reload(); await ready(page, "uA");
  await expect(page.locator("#cur-lv")).toHaveValue("100");
  await expect(page.locator("#s0-cur-lv")).toHaveValue("");
});

test("空白裝置登入不會蓋掉雲端既有設定與方案", async ({ page }) => {
  await fakeCloud(page);
  await open(page);
  const preset = { id: 1, name: "雲端方案", state: { "cur-lv": "50" }, updated_at: 1700000000000 };
  await page.evaluate(([p, u, f]) => { localStorage.setItem("__fakeCloud", JSON.stringify({ [u]: { [f + "Settings"]: { "cur-realm": "4", "cur-star": "3", "cur-lv": "180" }, [f + "Presets"]: [p], [f + "UpdatedAt"]: 1700000000000, [f + "DeviceId"]: "other" } })); window.__login("uA"); }, [preset, SITE.users + "uA", SITE.f]);
  await ready(page, "uA");
  await expect(page.locator("#cur-lv")).toHaveValue("180");
  await page.waitForTimeout(1200);
  const doc = await cloud(page, "uA");
  expect([doc[SITE.f + "Settings"]["cur-realm"], doc[SITE.f + "Settings"]["cur-lv"]]).toEqual(["4", "180"]);
  expect(doc[SITE.f + "Presets"].map((p) => p.name)).toEqual(["雲端方案"]);
});

/* ---- 分享連結 ---- */
const SHARE = "4-4-179-7-1-5-4-200-0-2_0cl199_3ts1";
test("分享：按鈕複製的連結打開後，看得到原本、改成多少與缺多少", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }));
  await open(page);
  await page.click("#btn-share");
  await expect(page.locator("#share-banner")).toContainText("還沒有填任何設定");
  await pick(page, "cur-realm", "真仙"); await pick(page, "tar-realm", "金仙"); await pick(page, "cur-star", "4"); await pick(page, "tar-star", "4");
  await page.fill("#cur-lv", "179"); await page.fill("#tar-lv", "200"); await page.fill("#s0-cur-lv", "199");
  const want = await page.locator("#out-summary .v").allTextContents();
  await page.click("#btn-share");
  await expect(page.locator("#share-banner")).toContainText("分享連結已複製");
  const link = await page.evaluate(() => window.__copied);
  expect(link).toMatch(/#e=[0-9a-z_-]+$/);
  await page.goto("about:blank"); await page.goto(link);
  await expect(page.locator("#sec-share")).toBeVisible();
  await expect(page.locator("#share-main .v").first()).toHaveText("真仙 → 金仙");
  await expect(page.locator("#share-items0 .eq-cell").first()).toContainText("199 → 200");
  await expect(page.locator("#share-items1 .eq-cell")).toHaveCount(6);
  await expect(page.locator("#share-summary .v")).toHaveText(want);
});

test("分享：打開不動到自己的資料，回到我的計算機後照舊", async ({ page }) => {
  const errors = await open(page);
  await page.fill("#cur-lv", "50");
  const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes("zhuangbei")).sort()));
  await page.evaluate((c) => { location.hash = "e=" + c; }, SHARE);
  await expect(page.locator("#sec-share")).toBeVisible();
  await expect(page.locator("#btn-reset")).toBeHidden(); await expect(page.locator("#sec-items")).toBeHidden();
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes("zhuangbei")).sort()))).toBe(before);
  await page.click("#btn-share-close");
  await expect(page.locator("#sec-share")).toBeHidden();
  await expect(page.locator("#cur-lv")).toHaveValue("50");
  expect(new URL(page.url()).hash).toBe("");
  expect(errors).toEqual([]);
});

test("分享：套用要確認一次，套用後才存成自己的設定", async ({ page }) => {
  await page.goto(URL_EQ + "#e=" + SHARE);
  await page.click("#btn-share-apply");
  await expect(page.locator("#sec-share")).toBeVisible();
  expect((await state(page))?.["cur-realm"] || "0").toBe("0");
  await page.click("#btn-share-apply");
  await expect(page.locator("#sec-share")).toBeHidden();
  await expect(page.locator("#s0-cur-lv")).toHaveValue("199"); await expect(page.locator("#s3-tar-star")).toHaveValue("1");
  const s = await state(page);
  expect([s["cur-realm"], s["cur-lv"], s["tar-xianmo"], s["s0-cur-lv"], s["s1-cur-lv"]]).toEqual(["4", "179", "2", "199", ""]);
});

test("分享：壞掉的連結只提示，不顯示錯誤結果", async ({ page }) => {
  await page.goto(URL_EQ + "#e=4-4-179");
  await expect(page.locator("#share-banner")).toContainText("不完整或已損壞");
  await expect(page.locator("#sec-share")).toBeHidden();
  await expect(page.locator("#sec-items")).toBeVisible();
});

test("分享：登入中打開不寫雲端", async ({ page }) => {
  await fakeCloud(page);
  await open(page);
  await page.evaluate(() => window.__login("uA")); await ready(page, "uA");
  await page.fill("#cur-lv", "66");
  await expect.poll(async () => ((await cloud(page, "uA")) || {})[SITE.f + "Settings"]?.["cur-lv"]).toBe("66");
  await page.goto("about:blank"); await page.goto(URL_EQ + "#e=" + SHARE); await ready(page, "uA");
  await expect(page.locator("#sec-share")).toBeVisible();
  await page.waitForTimeout(1200);
  expect((await cloud(page, "uA"))[SITE.f + "Settings"]["cur-lv"]).toBe("66");
  await page.click("#btn-share-close");
  await expect(page.locator("#cur-lv")).toHaveValue("66");
});

test("分享頁 320px 不橫向捲動", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(URL_EQ + "#e=7-6-280-7-3-7-5-270-6-1_0cl280_0tl100");
  await expect(page.locator("#sec-share")).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll("#sec-share .eq-cell,#sec-share .stat")].map((e) => e.scrollWidth - e.clientWidth)].map((v, i) => (i ? v <= 1 : v <= 320)).every(Boolean))).toBe(true);
});
});
}

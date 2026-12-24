// 測試版換到自己的 Firebase Project（宇澤 2026-12-24）：設定只有一份、舊帳號的本機方案帶到新帳號、不覆蓋不外洩。
// 假 Firebase，不連線上、無憑證。
"use strict";
const { test, expect } = require("@playwright/test");
const { fakeCloud } = require("./fake-cloud");
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const MAIL = "me@example.test", T0 = 1700000000000;
const CALCS = [
  { dir: "刷怪計算機", ns: "shuaguai", save: "autosave", cloud: "testPresets", state: { version: 1, crit: 77 } },
  { dir: "萬妖果計算機", ns: "wanyaoguo", save: "state", cloud: "testWanyaoguoPresets", state: { "in-progress": "42" } },
  { dir: "星痕計算機", ns: "xinghen", save: "state", cloud: "testXinghenPresets", state: { "xh-attr-0": "123" } },
  { dir: "寵物計算機", ns: "chongwu", save: "state", cloud: "testChongwuPresets", state: { "pet1-cur-grade": "藍" } },
  { dir: "裝備計算機", ns: "zhuangbei", save: "state", cloud: "testZhuangbeiPresets", state: { "cur-lv": "40" } },
];
const url = (dir) => BASE + (dir ? encodeURIComponent(dir) + "/" : "");
const preset = (c, name, id) => ({ id: id || 5, name, state: c.state, updated_at: T0 });
/* 拆開前的樣子：舊 uid 登入中，五台都有方案與填到一半的內容 */
function oldDevice(extra) {
  const l = { "test:currentUid": "old1", "test:old1:shuaguai.authEmail.v1": MAIL, "changelogPopupSeen:test": "999999", "changelogRead:test": "999999" };
  for (const c of CALCS) Object.assign(l, { ["test:old1:" + c.ns + ".presets.v1"]: JSON.stringify([preset(c, "舊" + c.ns)]),
    ["test:old1:" + c.ns + "." + c.save + ".v1"]: JSON.stringify(c.state), ["test:old1:" + c.ns + ".updatedAt.v1"]: String(T0), ["test:old1:" + c.ns + ".deviceId.v1"]: "舊裝置" });
  return Object.assign(l, extra);
}
async function start(page, local, dir) {
  await fakeCloud(page);
  await page.addInitScript((l) => { if (sessionStorage.getItem("__seeded")) return; sessionStorage.setItem("__seeded", "1"); localStorage.clear(); for (const k in l) localStorage.setItem(k, l[k]); }, local);
  await page.goto(url(dir));
}
const ls = (page, k) => page.evaluate((x) => localStorage.getItem(x), k);
const cloud = (page, id) => page.evaluate((x) => (JSON.parse(localStorage.getItem("__fakeCloud") || "{}"))[x], id);
const names = async (page, k) => JSON.parse((await ls(page, k)) || "[]").map((p) => p.name);

test("連線設定只有一份、指向 yinian-test；正式版設定不變", async ({ page, request }) => {
  await start(page, {}, ""); expect(await page.evaluate(() => window.__FIREBASE_CONFIG.projectId)).toBe("yinian-test");
  for (const dir of ["", ...CALCS.map((c) => c.dir), "更新日誌", "管理員", "管理員/公告設定", "管理員/接收的回饋"]) {
    const html = await (await request.get(BASE + (dir ? encodeURI(dir) + "/" : ""))).text();
    expect(html, dir).not.toContain("yinian-765f5"); expect(html, dir).toContain("firebase-config.js"); expect(html, dir).toContain("initializeApp(window.__FIREBASE_CONFIG)");
  }
  const formal = await (await request.get(new URL("../", BASE).href)).text(); expect(formal).toContain('projectId: "yinian-765f5"'); expect(formal).not.toContain("yinian-test");
});

test("換資料庫後第一次打開：變成訪客、提醒重新登入，舊資料一筆不少", async ({ page }) => {
  const local = oldDevice(); await start(page, local, "");
  await expect(page.locator("#carry-notice")).toContainText("重新登入一次"); expect(await ls(page, "test:currentUid")).toBe("guest");
  for (const k of Object.keys(local).filter((x) => x.startsWith("test:old1:"))) expect(await ls(page, k), k).toBe(local[k]);
  await page.locator("#carry-notice button").click(); await page.reload(); await expect(page.locator("#btn-menu")).toBeAttached(); await expect(page.locator("#carry-notice")).toHaveCount(0);
});

test("新裝置沒登入過：不顯示提醒", async ({ page }) => { await start(page, {}, ""); await page.waitForTimeout(300); await expect(page.locator("#carry-notice")).toHaveCount(0); });

for (const c of CALCS) test(c.dir + "：同信箱登入新帳號，舊方案自動出現並送上新雲端", async ({ page }) => {
  await start(page, oldDevice(), c.dir); await expect(page.locator("#carry-notice")).toBeVisible();
  await expect(page.locator("#preset-toggle")).toBeVisible(); await page.waitForTimeout(700); /* 等頁面掛好登入監聽 */
  await page.evaluate((m) => window.__login("new9", m), "Me@Example.test"); /* 大小寫不同也算同一個信箱 */
  await expect(page.locator("#carry-notice")).toContainText("已經帶過來了");
  expect(await names(page, "test:new9:" + c.ns + ".presets.v1")).toEqual(["舊" + c.ns]);
  if ((await page.locator("#preset-toggle").getAttribute("aria-expanded")) !== "true") await page.click("#preset-toggle");
  await expect(page.locator(".preset-row")).toContainText("舊" + c.ns);
  await expect.poll(async () => ((await cloud(page, "users-test/new9")) || {})[c.cloud]?.map((p) => p.name), { timeout: 8000 }).toEqual(["舊" + c.ns]);
  expect(await cloud(page, "users-test/old1")).toBeUndefined(); expect(await names(page, "test:old1:" + c.ns + ".presets.v1")).toEqual(["舊" + c.ns]);
  expect(await ls(page, "test:new9:" + c.ns + ".deviceId.v1")).not.toBe("舊裝置");
  for (const o of CALCS) expect(await names(page, "test:new9:" + o.ns + ".presets.v1"), o.ns).toEqual(["舊" + o.ns]); /* 其他計算機也一起帶到 */
});

test("另一台裝置先帶過、雲端已有較新內容：合併，不蓋掉較新的", async ({ page }) => {
  const c = CALCS[4], newer = { id: 5, name: "改過名", state: { "cur-lv": "99" }, updated_at: T0 + 9e6 };
  await start(page, oldDevice({ "test:old1:zhuangbei.presets.v1": JSON.stringify([preset(c, "舊名"), preset(c, "只在這台", 6)]),
    __fakeCloud: JSON.stringify({ "users-test/new9": { testZhuangbeiPresets: [newer], testZhuangbeiSettings: { "cur-lv": "99" }, testZhuangbeiUpdatedAt: T0 + 9e6, testZhuangbeiDeviceId: "別台" } }) }), c.dir);
  await page.waitForTimeout(700); await page.evaluate((m) => window.__login("new9", m), MAIL);
  await expect.poll(async () => (await cloud(page, "users-test/new9")).testZhuangbeiPresets.map((p) => p.name + p.state["cur-lv"]).sort(), { timeout: 8000 }).toEqual(["改過名99", "只在這台40"].sort());
  await expect(page.locator("#cur-lv")).toHaveValue("99");
});

test("不同信箱、未驗證信箱都不帶；訪客也不帶", async ({ page }) => {
  await start(page, oldDevice(), ""); await page.waitForTimeout(700);
  await page.evaluate(() => window.__login("someone", "other@example.test")); await expect.poll(() => ls(page, "test:currentUid")).toBe("someone");
  const mine = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /^test:(someone|new9|guest):.*presets/.test(k)));
  expect(await mine()).toEqual([]); await expect(page.locator("#carry-notice")).toBeHidden();
  expect(await page.evaluate((m) => [window.__carryTest.carry("guest", m), window.__carryTest.carry("new9", null), window.__carryTest.carry("new9", "")], MAIL)).toEqual([0, 0, 0]); expect(await mine()).toEqual([]);
});

test("新帳號已有某台資料就不動那台，其他台照帶；空間不足整台退回、下次可再帶", async ({ page }) => {
  await start(page, oldDevice({ "test:new9:zhuangbei.presets.v1": "[]", "test:new9:zhuangbei.deviceId.v1": "x" }), "");
  const run = () => page.evaluate((m) => window.__carryTest.carry("new9", m), MAIL);
  await page.evaluate(() => { const o = Storage.prototype.setItem; window.__restore = () => { Storage.prototype.setItem = o; };
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith("test:new9:chongwu.updatedAt")) throw new Error("QuotaExceededError"); return o.call(this, k, v); }; });
  expect(await run()).toBe(3); expect(await ls(page, "test:new9:zhuangbei.presets.v1")).toBe("[]"); /* 空白清單也是使用者自己的狀態 */
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("test:new9:chongwu")))).toEqual([]);
  await page.evaluate(() => window.__restore()); expect(await run()).toBe(1); expect(await names(page, "test:new9:chongwu.presets.v1")).toEqual(["舊chongwu"]); expect(await run()).toBe(0);
});

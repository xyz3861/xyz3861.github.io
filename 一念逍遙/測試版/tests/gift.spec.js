// 禮包計算機瀏覽器測試（只有測試版）：分頁、排行、單價、獸潮、清空、方案、帳號隔離、雲端、分享、存圖。
// 假 Firebase（不連線上）；公式本身由 gift.test.js 和試算表比對。
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
const { fakeCloud } = require("./fake-cloud");
isolateOnline(test);
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const URL_G = BASE + encodeURIComponent("禮包計算機") + "/", CLOUD = "users-test/";
async function open(page, hash) {
  const errors = []; page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  await page.addInitScript(() => { try { localStorage.setItem("changelogPopupSeen:test", "999"); } catch (e) { /* 不能存就算了 */ } });
  await page.goto(URL_G + (hash || "")); await expect(page.locator("#rank .gp").first()).toBeAttached();
  return errors;
}
const state = (page, uid = "guest") => page.evaluate((u) => JSON.parse(localStorage.getItem("test:" + u + ":libao.state.v1")), uid);
const cloud = (page, uid) => page.evaluate((k) => JSON.parse(localStorage.getItem("__fakeCloud") || "{}")[k], CLOUD + uid);
const set = (page, id, v) => page.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event("input", { bubbles: true })); }, [id, v]);
const price = async (page, name) => page.evaluate((n) => { const l = [...document.querySelectorAll("#price label")].find((x) => x.textContent === n); return document.getElementById(l.htmlFor).placeholder; }, name);
/* 試算表 2026-12-27 的獸潮範例：預設只有免費和 300 機緣，其他要自己選 */
const SAMPLE = { a3: 1, b1: 2, b2: 1, c1: 1, c3: 3, d3: 1, e1: 1, p33: 1, p170: 1, p330: 1 };
const sample = async (page) => { for (const k in SAMPLE) await set(page, "td-" + k, String(SAMPLE[k])); };
const row = (page) => page.evaluate(() => window.__gift.state().rows);
const ready = (page, uid) => expect.poll(() => page.evaluate((u) => window.__authUid === u && !window.__cloudLocked, uid)).toBe(true);
const other = (page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes("libao")).sort()));
async function login(page, uid) { await page.evaluate((u) => window.__login(u), uid); await ready(page, uid); }
async function presetOpen(page) { if ((await page.locator("#preset-toggle").getAttribute("aria-expanded")) !== "true") await page.click("#preset-toggle"); }

test("打開就有結果：預設照試算表，禮包先 10 筆、每次再 10 筆，可收合", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#out-coin")).toHaveText("20.67 代金"); await expect(page.locator("#rank .gp")).toHaveCount(10);
  await expect(page.locator("#btn-more")).toHaveText("再看 10 筆"); await page.click("#btn-more"); await expect(page.locator("#rank .gp")).toHaveCount(20);
  const head = page.locator("#sec-rank .collapse-head"); await head.click(); await expect(page.locator("#rank-body")).toBeHidden(); await head.click(); await expect(page.locator("#rank-body")).toBeVisible();
  await page.fill("#in-find", "引靈書"); await expect(page.locator("#rank-count")).toContainText("共 15 筆");
  await page.fill("#in-find", "沒有這種東西"); await expect(page.locator("#rank .none")).toBeVisible();
  expect(await state(page)).toBeNull(); /* 只看不改：不存設定，也就不會動到雲端 */
  expect(errors).toEqual([]);
});

test("兩個分頁：獸潮不放設定區，跟著禮包的設定；重新整理留在原分頁", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#sec-prog")).toBeVisible(); await expect(page.locator("#sec-tide")).toBeHidden();
  await page.click("#tab-tide"); for (const id of ["sec-cash", "sec-prog", "sec-price", "sec-rank"]) await expect(page.locator("#" + id)).toBeHidden();
  /* 預設：免費 7 次、300 機緣 1 次買滿，其他禮包和每層次數都是 0，仙術已開（宇澤 2026-12-27） */
  const chosen = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#sec-tide select,#sec-tide-pack select")].filter((e) => e.value !== "0").map((e) => [e.id, e.value])));
  expect(await chosen()).toEqual({ "td-xian": "1", "td-free": "7", "td-j300": "1" }); await expect(page.locator("#tide-none")).toBeVisible();
  expect(await page.evaluate(() => ["td-free", "td-j300"].map((i) => { const o = document.getElementById(i).options; return o[o.length - 1].value; }))).toEqual(["7", "1"]); /* 就是買滿 */
  await sample(page);
  const res = page.locator("#tide-res"); for (const s of ["669 隻", "1,590 顆", "第 4 輪", "2,250 個", "514,266 機緣", "68.77 機緣", "4.39 元"]) await expect(res).toContainText(s);
  await expect(res.locator("h3")).toHaveText(["輪次獎勵", "性價比"]);
  await expect(res.locator("tr", { hasText: "天罡木" })).toContainText("355");
  await page.reload(); await expect(page.locator("#sec-tide")).toBeVisible();
  await page.locator("#tab-tide").press("ArrowLeft"); await expect(page.locator("#sec-rank")).toBeVisible(); await page.fill("#in-twd", "2900");
  await page.click("#tab-tide"); await expect(res).toContainText("3.87 元"); expect(errors).toEqual([]);
});

test("獸潮：上一層沒換，下一層就鎖住；仙術改未開，超過次數自動降到上限", async ({ page }) => {
  const errors = await open(page); await page.click("#tab-tide"); await sample(page);
  await set(page, "td-c2", "5"); await set(page, "td-xian", "0"); await expect(page.locator("#td-c2-n")).toHaveText("3 玉衡"); await expect(page.locator("#td-c2")).toHaveValue("2");
  await set(page, "td-a3", "0"); await expect(page.locator("#td-lock-1")).toBeVisible(); await expect(page.locator("#td-layer-1")).toBeHidden(); await expect(page.locator("#tide-none")).toBeVisible();
  expect((await state(page))["td-c2"]).toBe("2"); expect(errors).toEqual([]);
});

test("單價：改一種會帶動推算的道具；星塵只能填 0～1500；清除個別修改要按兩次、有取消", async ({ page }) => {
  await open(page); await page.click("#sec-prog .collapse-head"); await page.click("#sec-price .collapse-head");
  const base = Number(await price(page, "中品星塵")); await page.fill("#in-kmq", "750"); expect(Number(await price(page, "中品星塵"))).toBeCloseTo(base * 2, 2);
  await page.fill("#in-kmq", "9999"); await expect(page.locator("#in-kmq")).toHaveValue("1500"); await expect(page.locator("#btn-clear-price")).toBeHidden();
  const id = await page.evaluate(() => [...document.querySelectorAll("#price label")].find((x) => x.textContent === "下品星塵").htmlFor);
  await page.fill("#" + id, "1"); expect(await price(page, "中品星塵")).toBe("6");
  const btn = page.locator("#btn-clear-price"); await btn.click(); await expect(btn).toHaveText("確認清除個別修改");
  await page.locator("#sec-price .cancel-key").click(); await expect(btn).toHaveText("清除個別修改"); await expect(page.locator("#" + id)).toHaveValue("1");
  await btn.click(); await btn.click(); await expect(page.locator("#" + id)).toHaveValue(""); await expect(btn).toBeHidden();
});

test("清空設定：兩個分頁全部回預設，自己算一包也清掉，方案不動", async ({ page }) => {
  const errors = await open(page); await page.evaluate(() => { window.__gift.state().pick.AI9 = [2]; }); await set(page, "td-a3", "3"); await page.fill("#in-twd", "2000"); await set(page, "st-kunmo", "4");
  await set(page, "ow-0", "0"); await page.fill("#oq-0", "7"); await page.click("#btn-add"); await expect(page.locator(".own-row")).toHaveCount(2);
  await presetOpen(page); await page.fill("#preset-name", "甲"); await page.click("#btn-save-preset"); await expect(page.locator(".preset-row.current")).toContainText("甲");
  await page.click("#btn-reset"); await expect(page.locator("#reset-notice")).toContainText("再按一次"); await expect(page.locator(".top-bar .cancel-key")).toBeVisible(); await expect(page.locator("#in-twd")).toHaveValue("2000");
  await page.click("#btn-reset"); await expect(page.locator("#in-twd")).toHaveValue(""); await expect(page.locator("#td-a3")).toHaveValue("0"); await expect(page.locator("#td-free")).toHaveValue("7"); await expect(page.locator("#st-kunmo")).toHaveValue("0"); await expect(page.locator("#sp-AI9-0")).toHaveValue("1");
  await expect(page.locator(".own-row")).toHaveCount(1); await expect(page.locator("#oq-0")).toHaveValue(""); await expect(page.locator(".preset-row")).toHaveCount(1); await expect(page.locator(".preset-row.current")).toHaveCount(0);
  /* 載回方案：兩個分頁、自選、自己算一包都回來 */
  await page.getByRole("button", { name: "載入方案 甲" }).click(); await page.getByRole("button", { name: "確認載入方案 甲" }).click();
  await expect(page.locator("#in-twd")).toHaveValue("2000"); await expect(page.locator("#td-a3")).toHaveValue("3"); await expect(page.locator("#sp-AI9-0")).toHaveValue("2"); await expect(page.locator(".own-row")).toHaveCount(2); await expect(page.locator("#oq-0")).toHaveValue("7");
  await page.reload(); await expect(page.locator("#td-a3")).toHaveValue("3"); await expect(page.locator("#oq-0")).toHaveValue("7"); await expect(page.locator(".preset-row.current")).toContainText("甲"); expect(errors).toEqual([]);
});

test("換過預設後：沒存過設定的裝置用新預設，舊的比對基準不會誤報；存過的照舊", async ({ page }) => {
  await open(page); const k = "test:guest:libao.", old = await page.evaluate(() => { const s = {}; window.__lbFields.forEach((i) => { s[i] = document.getElementById(i).value; }); s["td-a3"] = "1"; s["td-p33"] = "1"; return JSON.stringify(s); });
  await page.evaluate(([a, s]) => localStorage.setItem(a, s), [k + "baselineState.v1", old]); await page.reload(); await expect(page.locator("#td-a3")).toHaveValue("0");
  expect(await page.evaluate((a) => JSON.parse(localStorage.getItem(a))["td-a3"], k + "baselineState.v1")).toBe("0");
  await page.evaluate(([a, s]) => localStorage.setItem(a, s), [k + "state.v1", old]); await page.reload(); await expect(page.locator("#td-a3")).toHaveValue("1"); await expect(page.locator("#td-p33")).toHaveValue("1");
});

test("自選禮包：選了哪個會記住，方案和重新整理都在", async ({ page }) => {
  await open(page); await page.fill("#in-find", "引靈書"); const gp = page.locator('#rank .gp[data-id="AI9"]'); await gp.locator("summary").click();
  await set(page, "pk-AI9-0", "3"); expect((await state(page))["sp-AI9-0"]).toBe("3"); await expect(gp).toHaveAttribute("open", "");
  const v = await gp.locator(".r b").textContent(); await page.reload(); await expect(page.locator('#rank .gp[data-id="AI9"] .r b')).toHaveText(v); await expect(page.locator("#pk-AI9-0")).toHaveValue("3");
});

test("換帳號：各自的設定分開，自己算一包也不外流", async ({ page }) => {
  await fakeCloud(page); const errors = await open(page); await login(page, "uA");
  await page.fill("#in-twd", "2000"); await set(page, "ow-0", "3"); await page.fill("#oq-0", "9");
  await expect.poll(async () => ((await cloud(page, "uA")) || {}).testLibaoSettings?.["ps-more"] || "").toContain('"9"');
  await login(page, "uB"); await expect(page.locator("#in-twd")).toHaveValue(""); await expect(page.locator("#oq-0")).toHaveValue(""); expect(await row(page)).toEqual([{ i: "", q: "" }]);
  await page.waitForTimeout(1200); const b = (await cloud(page, "uB") || {}).testLibaoSettings; if (b) { expect(b["in-twd"]).toBe(""); expect(b["ps-more"]).not.toContain('"9"'); }
  await login(page, "uA"); await expect(page.locator("#in-twd")).toHaveValue("2000"); await expect(page.locator("#oq-0")).toHaveValue("9"); expect(errors).toEqual([]);
});

test("雲端：只寫自己的欄位；另一台裝置拿得到設定與方案；空白裝置不會蓋掉", async ({ page }) => {
  await fakeCloud(page); const errors = await open(page);
  await page.evaluate((k) => localStorage.setItem("__fakeCloud", JSON.stringify({ [k]: { testXinghenSettings: { a: "1" }, other: 1 } })), CLOUD + "uA");
  await login(page, "uA"); await page.fill("#in-twd", "2100"); await set(page, "td-a1", "2");
  await presetOpen(page); await page.fill("#preset-name", "雲"); await page.click("#btn-save-preset");
  await expect.poll(async () => ((await cloud(page, "uA")).testLibaoPresets || []).map((p) => p.name)).toEqual(["雲"]);
  const d = await cloud(page, "uA"); expect(d.testXinghenSettings).toEqual({ a: "1" }); expect(d.other).toBe(1); expect(d.testLibaoSettings["td-a1"]).toBe("2");
  expect(Object.keys(d).filter((k) => !/^testLibao|^testXinghenSettings$|^other$|^changelog/.test(k))).toEqual([]);
  /* 另一台：清掉本機，只留雲端 */
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("libao")).forEach((k) => localStorage.removeItem(k)));
  await page.reload(); await ready(page, "uA"); await expect(page.locator("#in-twd")).toHaveValue("2100"); await expect(page.locator("#td-a1")).toHaveValue("2"); await expect(page.locator(".preset-row")).toHaveCount(1);
  await page.waitForTimeout(1200); expect((await cloud(page, "uA")).testLibaoSettings["in-twd"]).toBe("2100"); expect((await cloud(page, "uA")).testLibaoPresets).toHaveLength(1); expect(errors).toEqual([]);
});

test("離線改的欄位：重新連線後只蓋自己改過的，雲端其他內容保留", async ({ page }) => {
  await fakeCloud(page); await open(page); await login(page, "uA"); await page.fill("#in-twd", "2100"); await expect.poll(async () => ((await cloud(page, "uA")) || {}).testLibaoSettings?.["in-twd"]).toBe("2100");
  await page.evaluate(() => window.dispatchEvent(new Event("offline"))); await set(page, "ow-0", "3"); await page.fill("#oq-0", "8");
  expect(await page.evaluate(() => Object.keys(window.__offlineEditedFields))).toContain("ps-more");
  await page.evaluate(() => window.dispatchEvent(new Event("online"))); await expect.poll(async () => (await cloud(page, "uA")).testLibaoSettings["ps-more"]).toContain('"8"'); expect((await cloud(page, "uA")).testLibaoSettings["in-twd"]).toBe("2100");
});

/* 固定的舊連結：順序一改就會解錯，這裡會失敗 */
const CODE = "1__2900___0_0_0_1_2_1_0_1_0_3_0_0_1_1_0_0_7_1_1_1_1_0_0_0_0_4_4_4_3_3_1_3_0_0_1_1_1_1_1_1_0_0_0_0_0_0_1_0_1_1_0_1_0_1_0_0_2_0_1_0_0_0_0_0_0_0___________2";
test("分享：對方看得到設定和結果，不動自己的資料；套用要按兩次", async ({ page }) => {
  const errors = await open(page); await page.fill("#in-twd", "2500"); await set(page, "ow-0", "3"); await page.fill("#oq-0", "5"); const mine = await other(page), top = await page.locator("#rank .gp .r b").first().textContent();
  await page.evaluate((c) => { location.hash = "e=" + c; }, CODE); const s = page.locator("#sec-share"); await expect(s).toBeVisible();
  for (const x of ["23.45 代金", "750 機緣", "自訂單價", "天機石", "獸潮結果", "性價比", "1,590 顆", "3.87 元"]) await expect(s).toContainText(x);
  for (const id of ["sec-rank", "sec-cash", "top-bar .reset-row"]) await expect(page.locator("#" + id)).toBeHidden();
  expect(await other(page)).toBe(mine);
  await page.click("#btn-share-close"); await expect(page.locator("#in-twd")).toHaveValue("2500"); await expect(page.locator("#rank .gp .r b").first()).toHaveText(top); expect(await other(page)).toBe(mine);
  await page.evaluate((c) => { location.hash = "e=" + c; }, CODE); await page.click("#btn-share-apply"); await expect(s).toBeVisible(); await page.click("#btn-share-apply"); await expect(s).toBeHidden();
  await expect(page.locator("#in-twd")).toHaveValue("2900"); await expect(page.locator("#st-kunmo")).toHaveValue("3"); await expect(page.locator("#oq-0")).toHaveValue("5"); expect((await state(page))["in-twd"]).toBe("2900");
  expect(await page.evaluate((c) => window.CalcTools.encode(Object.fromEntries(window.__gift.share.map((i) => [i, document.getElementById(i).value])), window.CalcTools.specs) === c, CODE)).toBe(true); expect(errors).toEqual([]);
});

test("分享：還沒改就提示；壞掉的連結不顯示結果；仙術未開時連結編號不變", async ({ page }) => {
  await open(page); await page.click("#btn-share"); await expect(page.locator("#share-banner")).toContainText("還沒有填任何設定");
  await page.evaluate(() => { location.hash = "e=1_x"; }); await expect(page.locator("#share-banner")).toContainText("不完整或已損壞"); await expect(page.locator("#sec-share")).toBeHidden();
  await set(page, "td-xian", "0"); await page.reload(); await expect(page.locator("#td-xian")).toHaveValue("0");
  await page.goto("about:blank"); await page.goto(URL_G + "#e=" + CODE); await expect(page.locator("#sec-share")).toContainText("獸潮兌換（仙術已開）"); await expect(page.locator("#sec-share")).toContainText("1,590 顆");
});

test("存成圖片：第一下預覽、第二下才存；不改欄位", async ({ page }) => {
  const errors = await open(page); await sample(page); await page.fill("#in-twd", "2900"); const mine = await other(page), btn = page.locator("#btn-own-png");
  await btn.click(); await expect(page.locator("#own-png img")).toBeVisible(); await expect(btn).toHaveText("確認儲存"); expect(await other(page)).toBe(mine);
  const size = await page.locator("#own-png img").evaluate((i) => [i.naturalWidth, i.naturalHeight]); expect(size[0]).toBeGreaterThan(900); expect(size[1]).toBeGreaterThan(1500);
  await Promise.all([page.waitForEvent("download"), btn.click()]); await expect(btn).toHaveText("存成圖片"); expect(await other(page)).toBe(mine); expect(errors).toEqual([]);
});

test("手機：不左右滑、跳轉只列目前分頁、收起來的跳過去會打開；獸潮每層一排三個", async ({ page }) => {
  const errors = await open(page);
  for (const w of [320, 390, 844]) { await page.setViewportSize({ width: w, height: 800 }); for (const t of ["gift", "tide"]) { await page.click("#tab-" + t); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), w + t).toBeLessThanOrEqual(0); } }
  await page.setViewportSize({ width: 390, height: 800 }); expect(await page.evaluate(() => new Set([...document.querySelectorAll("#td-layer-0 .field")].map((e) => Math.round(e.getBoundingClientRect().top))).size)).toBe(1);
  await page.click("#jump-btn"); await expect(page.locator("#jump-menu button:visible")).toHaveText(["儲存方案", "兌換次數", "獸潮禮包", "獸潮結果"]); await page.keyboard.press("Escape");
  await page.click("#tab-gift"); await page.click("#jump-btn"); await expect(page.locator("#jump-menu button:visible")).toHaveCount(8); await page.locator('[data-jump="sec-price"]').click(); await expect(page.locator("#price-body")).toBeVisible(); expect(errors).toEqual([]);
});

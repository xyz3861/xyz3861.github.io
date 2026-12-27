// 禮包計算機瀏覽器測試（兩站都跑）：分頁、排行、單價、獸潮、清空、方案、帳號隔離、雲端、分享、存圖。
// 假 Firebase（不連線上）；公式本身由 gift.test.js 和試算表比對。
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
const { fakeCloud } = require("./fake-cloud");
isolateOnline(test);
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL_BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(BASE) ? new URL("../", BASE).href : BASE;
/* ns 本機鍵開頭、cloud 雲端集合、f 雲端欄位開頭、skip 切換方案時有沒有「不儲存，直接載入」（正式版還沒有） */
const SITES = [{ name: "測試版", base: BASE, ns: "test:", cloud: "users-test/", f: "testLibao", skip: true }, { name: "正式版", base: FORMAL_BASE, ns: "", cloud: "users/", f: "libao", skip: false }];
for (const SITE of SITES) test.describe(SITE.name, () => {
const URL_G = SITE.base + encodeURIComponent("禮包計算機") + "/", CLOUD = SITE.cloud, SET = SITE.f + "Settings", PRE = SITE.f + "Presets";
async function open(page, hash) {
  const errors = []; page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  await page.addInitScript(() => { try { localStorage.setItem("changelogPopupSeen:test", "999"); localStorage.setItem("changelogPopupSeen", "999"); } catch (e) { /* 不能存就算了 */ } });
  await page.goto(URL_G + (hash || "")); await expect(page.locator("#rank .gp").first()).toBeAttached();
  return errors;
}
const state = (page, uid = "guest") => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SITE.ns + uid + ":libao.state.v1");
const cloud = (page, uid) => page.evaluate((k) => JSON.parse(localStorage.getItem("__fakeCloud") || "{}")[k], CLOUD + uid);
const set = (page, id, v) => page.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event("input", { bubbles: true })); }, [id, v]);
const price = async (page, name) => page.evaluate((n) => { const l = [...document.querySelectorAll("#price label")].find((x) => x.textContent === n); return document.getElementById(l.htmlFor).placeholder; }, name);
/* 試算表 2026-12-27 的獸潮範例：預設只有免費和 300 機緣，其他要自己選 */
const SAMPLE = { a3: 1, b1: 2, b2: 1, c1: 1, c3: 3, d3: 1, e1: 1, p33: 1, p170: 1, p330: 1 };
const sample = async (page) => { for (const k in SAMPLE) await set(page, "td-" + k, String(SAMPLE[k])); };
const openSet = async (page) => { if (!(await page.locator("#set-body").isVisible())) await page.click("#sec-set .collapse-head"); };
const openFold = async (page, id) => { const h = page.locator("#" + id + " .collapse-head"); if ((await h.getAttribute("aria-expanded")) !== "true") await h.click(); };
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
  await expect(page.locator("#sec-set")).toBeVisible(); await expect(page.locator("#sec-tide")).toBeHidden();
  await page.click("#tab-tide"); for (const id of ["sec-set", "sec-rank"]) await expect(page.locator("#" + id)).toBeHidden();
  /* 預設：免費 7 次、300 機緣 1 次買滿，其他禮包和每層次數都是 0，仙術已開（宇澤 2026-12-27） */
  const chosen = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#sec-tide select,#sec-tide-pack select")].filter((e) => e.value !== "0").map((e) => [e.id, e.value])));
  expect(await chosen()).toEqual({ "td-xian": "1", "td-free": "7", "td-j300": "1" }); await expect(page.locator("#tide-none")).toBeVisible();
  expect(await page.evaluate(() => ["td-free", "td-j300"].map((i) => { const o = document.getElementById(i).options; return o[o.length - 1].value; }))).toEqual(["7", "1"]); /* 就是買滿 */
  await sample(page);
  const res = page.locator("#tide-res"); for (const s of ["669 隻", "1,590 顆", "第 4 輪", "2,250 個", "514,266 機緣", "68.77 機緣", "4.39 元"]) await expect(res).toContainText(s);
  await expect(res.locator("h3")).toHaveText(["輪次獎勵", "性價比"]);
  await expect(res.locator("tr", { hasText: "天罡木" })).toContainText("355");
  await page.reload(); await expect(page.locator("#sec-tide")).toBeVisible();
  await page.locator("#tab-tide").press("ArrowLeft"); await expect(page.locator("#sec-rank")).toBeVisible(); await openSet(page); await page.fill("#in-twd", "2900");
  await page.click("#tab-tide"); await expect(res).toContainText("3.87 元"); expect(errors).toEqual([]);
});

test("獸潮：上一層沒換，下一層就鎖住；仙術改未開，超過次數自動降到上限", async ({ page }) => {
  const errors = await open(page); await page.click("#tab-tide"); await sample(page);
  await set(page, "td-c2", "5"); await set(page, "td-xian", "0"); await expect(page.locator("#td-c2-n")).toHaveText("3 玉衡"); await expect(page.locator("#td-c2")).toHaveValue("2");
  await set(page, "td-a3", "0"); await expect(page.locator("#td-lock-1")).toBeVisible(); await expect(page.locator("#td-layer-1")).toBeHidden(); await expect(page.locator("#tide-none")).toBeVisible();
  expect((await state(page))["td-c2"]).toBe("2"); expect(errors).toEqual([]);
});

test("單價：改一種會帶動推算的道具；星塵只能填 0～1500；清除個別修改要按兩次、有取消", async ({ page }) => {
  await open(page); await openSet(page); await page.click("#btn-price-all");
  const base = Number(await price(page, "中品星塵")); await page.fill("#in-kmq", "750"); expect(Number(await price(page, "中品星塵"))).toBeCloseTo(base * 2, 2);
  await page.fill("#in-kmq", "9999"); await expect(page.locator("#in-kmq")).toHaveValue("1500"); await expect(page.locator("#btn-clear-price")).toBeHidden();
  const id = await page.evaluate(() => [...document.querySelectorAll("#price label")].find((x) => x.textContent === "下品星塵").htmlFor);
  await page.fill("#" + id, "1"); expect(await price(page, "中品星塵")).toBe("6");
  const btn = page.locator("#btn-clear-price"); await btn.click(); await expect(btn).toHaveText("確認清除個別修改");
  await page.locator("#sec-set .cancel-key").click(); await expect(btn).toHaveText("清除個別修改"); await expect(page.locator("#" + id)).toHaveValue("1");
  await btn.click(); await btn.click(); await expect(page.locator("#" + id)).toHaveValue(""); await expect(btn).toBeHidden();
});

test("清空設定：兩個分頁全部回預設，自己算一包也清掉，方案不動", async ({ page }) => {
  const errors = await open(page); await page.evaluate(() => { window.__gift.state().pick.AI9 = [2]; }); await set(page, "td-a3", "3"); await openSet(page); await page.fill("#in-twd", "2000"); await set(page, "st-kunmo", "4");
  await set(page, "ow-0", "0"); await openFold(page, "sec-own"); await page.fill("#oq-0", "7"); await page.click("#btn-add"); await expect(page.locator(".own-row")).toHaveCount(2);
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
  await open(page); const k = SITE.ns + "guest:libao.", old = await page.evaluate(() => { const s = {}; window.__lbFields.forEach((i) => { s[i] = document.getElementById(i).value; }); s["td-a3"] = "1"; s["td-p33"] = "1"; return JSON.stringify(s); });
  await page.evaluate(([a, s]) => localStorage.setItem(a, s), [k + "baselineState.v1", old]); await page.reload(); await expect(page.locator("#td-a3")).toHaveValue("0");
  expect(await page.evaluate((a) => JSON.parse(localStorage.getItem(a))["td-a3"], k + "baselineState.v1")).toBe("0");
  await page.evaluate(([a, s]) => localStorage.setItem(a, s), [k + "state.v1", old]); await page.reload(); await expect(page.locator("#td-a3")).toHaveValue("1"); await expect(page.locator("#td-p33")).toHaveValue("1");
});

test("版面：設定（含更多設定）、禮包排行（含篩選）預設打開，自己算一包和天命換算預設收起；手機、電腦一樣，也都能收合", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); const errors = await open(page);
  for (const id of ["set-body", "prog-more", "rank-body", "rank-filter"]) await expect(page.locator("#" + id)).toBeVisible(); for (const id of ["shop-body", "own-body", "tm-body"]) await expect(page.locator("#" + id)).toBeHidden();
  for (const [h, b] of [["#btn-prog-more", "#prog-more"], ["#sec-set .collapse-head", "#set-body"], ["#sec-rank .collapse-head", "#rank-body"]]) { const e = page.locator(h); await expect(e).toHaveAttribute("aria-expanded", "true"); await expect(e.locator(".chev")).toHaveText("▲"); await e.click(); await expect(page.locator(b)).toBeHidden(); await e.click(); await expect(page.locator(b)).toBeVisible(); }
  await expect(page.locator("#set-line")).toHaveText("68,000 代金＝3,290 元");
  await openSet(page); expect(await page.$$eval("#prog label", (l) => l.map((x) => x.textContent))).toEqual(["鑄器石買到幾折", "靈塵買到幾折", "升星石買到幾折", "100 功法點買到多少機緣", "福靈幣拿來做什麼"]);
  expect(await page.locator("#prog select, #prog-more select").count()).toBe(24); /* 23 項＋天地真言 */
  await set(page, "st-zhu", "1"); await set(page, "st-she", "0"); await expect(page.locator("#set-line")).toContainText("改過 2 項設定"); await expect(page.locator("#prog-more-label")).toHaveText("更多設定（改過 1 項）");
  await page.setViewportSize({ width: 1280, height: 800 }); await page.reload(); for (const id of ["set-body", "prog-more", "rank-body", "rank-filter"]) await expect(page.locator("#" + id)).toBeVisible(); expect(errors).toEqual([]);
});

test("道具單價：平常只列改過的，搜尋才出現其他；清空單價時那一格不會突然消失", async ({ page }) => {
  await open(page); await openSet(page); const seen = page.locator("#price .field:visible label"), i = await page.evaluate(() => window.GIFT.IT.indexOf("引靈書"));
  await expect(seen).toHaveCount(0); await expect(page.locator("#price-none")).toHaveText("還沒有改過單價。");
  await page.fill("#in-price-find", "引靈"); await expect(seen).toHaveText(["引靈書"]); await page.fill("#pr-" + i, "90"); await page.fill("#in-price-find", ""); await expect(seen).toHaveText(["引靈書"]); await expect(page.locator("#set-line")).toContainText("自訂 1 種單價");
  await page.fill("#pr-" + i, ""); await expect(page.locator("#pr-" + i)).toBeVisible(); await page.fill("#in-price-find", "沒有這個"); await expect(page.locator("#price-none")).toContainText("沒有這種道具");
  await page.fill("#in-price-find", ""); await page.click("#btn-price-all"); await expect(seen).toHaveCount(74); await page.click("#btn-price-all"); await expect(seen).toHaveCount(0);
});

test("隱藏不要的禮包：排行不出現、名次往前補；整類隱藏、全部放回要按兩次；方案各自一份", async ({ page }) => {
  const errors = await open(page), ids = () => page.$$eval("#rank [data-id],#rank [data-mark]", (l) => l.map((e) => e.dataset.id || e.dataset.mark)), was = await ids(), mark = page.locator("#btn-mark");
  await mark.click(); await expect(mark).toHaveText("完成"); await expect(page.locator("#mark-msg")).toContainText("就不會出現在排行"); const b = page.locator("#rank [data-mark]"); await b.nth(0).click(); await b.nth(2).click();
  await expect(b.nth(0)).toHaveAttribute("aria-pressed", "true"); expect(await ids()).toEqual(was); /* 勾的時候位置不跳 */
  await mark.click(); await expect(mark).toHaveText("隱藏不要的禮包（2）"); await expect(page.locator("#rank-count")).toContainText("共 200 筆"); await expect(page.locator("#rank-count")).toContainText("另外隱藏 2 筆");
  const now = await ids(); expect(now.slice(0, 8)).toEqual(was.filter((_, i) => i !== 0 && i !== 2)); await expect(page.locator("#rank .gp .no").first()).toHaveText("1");
  /* 存成方案，另一個方案沒有隱藏，互不影響；重新整理還在 */
  await presetOpen(page); await page.fill("#preset-name", "甲"); await page.click("#btn-save-preset"); await page.reload(); expect(await ids()).toEqual(now);
  /* 整類 */
  await mark.click(); await expect(page.locator("#btn-mark-all")).toBeHidden(); await set(page, "in-cat", "小本命"); await expect(page.locator("#btn-mark-all")).toHaveText("這 4 筆全部隱藏"); await page.click("#btn-mark-all"); await expect(page.locator("#btn-mark-all")).toHaveText("這 4 筆全部放回"); await expect(b).toHaveCount(4);
  await mark.click(); await expect(page.locator("#rank .none")).toContainText("這裡的 4 筆都隱藏了"); await set(page, "in-cat", ""); await page.fill("#preset-name", "乙"); await page.click("#btn-save-preset");
  /* 全部放回：兩次、有取消 */
  await mark.click(); const c = page.locator("#btn-mark-clear"); await c.click(); await expect(c).toHaveText("確認全部放回"); await page.locator("#sec-rank .cancel-key").click(); await expect(c).toHaveText("全部放回排行"); await expect(page.locator("#mark-msg")).toContainText("點一下");
  await c.click(); await c.click(); await expect(c).toBeHidden(); await expect(page.locator("#mark-msg")).toHaveText("已全部放回排行。"); await mark.click(); expect(await ids()).toEqual(was);
  await page.getByRole("button", { name: "載入方案 甲" }).click(); if (SITE.skip) await page.getByRole("button", { name: "不儲存目前更動，直接載入方案 甲" }).click(); else { await expect(page.locator(".skip-key")).toHaveCount(0); for (let i = 0; i < 3 && JSON.stringify(await ids()) !== JSON.stringify(now); i++) await page.getByRole("button", { name: /^(確認)?載入方案 甲$/ }).click(); } expect(await ids()).toEqual(now);
  expect(errors).toEqual([]);
});

/* 和上面分開：合在一起在慢的機器會超過 30 秒 */
test("隱藏不要的禮包：分享內容不受自己隱藏的影響，清空設定會全部放回", async ({ page }) => {
  const errors = await open(page), ids = () => page.$$eval("#rank [data-id],#rank [data-mark]", (l) => l.map((e) => e.dataset.id || e.dataset.mark)), was = await ids(), mark = page.locator("#btn-mark");
  await mark.click(); await page.locator("#rank [data-mark]").nth(0).click(); await page.locator("#rank [data-mark]").nth(2).click(); await mark.click(); const now = await ids(); expect(now).not.toEqual(was);
  await page.evaluate((x) => { location.hash = "e=" + x; }, CODE); await expect(page.locator("#sec-share .rew").first().locator("tr")).toHaveCount(10); await expect(page.locator("#sec-share .rew").first()).toContainText("內丹小月卡"); await page.click("#btn-share-close"); expect(await ids()).toEqual(now);
  await page.click("#btn-reset"); await page.click("#btn-reset"); expect(await ids()).toEqual(was); expect(errors).toEqual([]);
});

test("藍本命升滿：積分商店不顯示、和更多設定同步，改回來會回到原本的星數；重新整理還在", async ({ page }) => {
  const errors = await open(page); await openFold(page, "sec-shop"); const lan = page.locator("#shop .nm", { hasText: "藍本命" }); await expect(lan).toHaveCount(1); await set(page, "st-lan", "3");
  await set(page, "sh-lan", "1"); await expect(lan).toHaveCount(0); await expect(page.locator("#shop .gp")).toHaveCount(19); await expect(page.locator("#st-lan")).toHaveValue("6"); await expect(page.locator("#shop h3")).toHaveCount(3);
  await page.reload(); await expect(page.locator("#sh-lan")).toHaveValue("1"); await expect(lan).toHaveCount(0); await openFold(page, "sec-shop");
  await set(page, "st-lan", "2"); await expect(page.locator("#sh-lan")).toHaveValue("0"); await expect(lan).toHaveCount(1); await set(page, "sh-lan", "1"); await set(page, "sh-lan", "0"); await expect(page.locator("#st-lan")).toHaveValue("2"); expect(errors).toEqual([]);
});

test("用色：禮包種類、名次、道具品質、獸潮有選的才亮；亮暗版字都夠清楚", async ({ page }) => {
  const errors = await open(page);
  const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const theme of ["dark", "light"]) {
    await page.evaluate((x) => document.documentElement.setAttribute("data-theme", x), theme);
    const got = await page.evaluate(() => { const rgb = (v) => { const e = document.createElement("i"); e.style.color = "var(" + v + ")"; document.body.append(e); const c = getComputedStyle(e).color.match(/[\d.]+/g).slice(0, 3).map(Number); e.remove(); return c; }; return Object.fromEntries(["g", "p", "b", "n", "o", "r", "s"].map((k) => [k, rgb("--c-" + k)]).concat([["badge", rgb("--badge")]])); });
    /* 底色取最不利的情況：該色 15% 疊在卡片底上 */
    const base = theme === "dark" ? [18, 24, 52] : [238, 243, 250];
    for (const k of ["g", "p", "b", "n", "o", "r"]) expect(ratio(got[k], base.map((v, i) => v * 0.85 + got[k][i] * 0.15)), theme + k).toBeGreaterThan(4.5);
    for (const k of ["g", "s", "o"]) expect(ratio(got[k], got.badge), theme + "名次" + k).toBeGreaterThan(4.5);
  }
  await expect(page.locator("#rank .gp .no i")).toHaveText(["1", "2", "3"]); await expect(page.locator("#rank .gp .r.hi")).toHaveCount(10);
  const kinds = await page.evaluate(() => { const o = {}; window.GIFT.packs.forEach((p) => { const d = document.createElement("div"); d.innerHTML = window.__gift.row(p, 9, false); const k = d.firstChild.className.match(/k-\w/)[0]; (o[k] = o[k] || new Set()).add(p.c); }); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v]])); });
  expect(Object.keys(kinds).sort()).toEqual(["k-b", "k-g", "k-n", "k-o", "k-p"]); expect(kinds["k-b"].sort()).toEqual(["日禮包", "週禮包"].sort()); expect(kinds["k-o"].every((c) => c.startsWith("限時"))).toBe(true);
  await page.click("#tab-tide"); const on = () => page.$$eval("#main-tide .field.on select", (l) => l.map((e) => e.id)); expect(await on()).toEqual(["td-free", "td-j300"]); await set(page, "td-a2", "1"); expect(await on()).toEqual(["td-a2", "td-free", "td-j300"]); await set(page, "td-a2", "0"); expect(await on()).toEqual(["td-free", "td-j300"]);
  expect(errors).toEqual([]);
});

test("名稱看得懂；舊存檔（沒有隱藏清單）照常讀", async ({ page }) => {
  await open(page); const name = (at) => page.evaluate((a) => { const d = document.createElement("div"); d.innerHTML = window.__gift.row(window.GIFT.packs.find((p) => p.at === a), 1, false); return d.querySelector(".nm").textContent; }, at);
  for (const [at, x] of [["W20", "12 積分檔：買 33 元"], ["W27", "36 積分檔：買 1,690 元 ×2"], ["W33", "20 積分檔：買玉令 33 元＋符玉 33 元"], ["W21", "戰令 870 元（後四次）"], ["W24", "單買 330 元"], ["W68", "永久限購 170 元"], ["W61", "機緣戰令升到 490 元（已有 200，再補 290）"], ["AB46", "15仙蠱藍珀＋20仙蠱碎片"], ["AB41", "2中級星塵寶箱"], ["W2", "月卡類"]]) expect(await name(at), at).toContain(x);
  const shop = await page.$$eval("#shop .nm", (l) => l.map((x) => x.textContent).join("｜")); expect(shop).not.toContain("不用換"); expect(shop).toContain("仙魔石"); expect(shop).toContain("25藍本命"); expect(shop).toContain("祭煉古堡(40金碎)"); /* 備註拿掉，內容說明留著 */
  await openFold(page, "sec-own"); await page.fill("#oq-0", "6"); await page.evaluate((ns) => { const k = ns + "guest:libao.state.v1", s = JSON.parse(localStorage.getItem(k)), m = JSON.parse(s["ps-more"]); m.pop(); s["ps-more"] = JSON.stringify(m); localStorage.setItem(k, JSON.stringify(s)); }, SITE.ns);
  await page.reload(); await expect(page.locator("#oq-0")).toHaveValue("6"); expect(await page.evaluate(() => window.__gift.state().gone)).toEqual([]);
});

test("自選禮包：選了哪個會記住，方案和重新整理都在", async ({ page }) => {
  await open(page); await page.fill("#in-find", "引靈書"); const gp = page.locator('#rank .gp[data-id="AI9"]'); await gp.locator("summary").click();
  await set(page, "pk-AI9-0", "3"); expect((await state(page))["sp-AI9-0"]).toBe("3"); await expect(gp).toHaveAttribute("open", "");
  const v = await gp.locator(".r b").textContent(); await page.reload(); await expect(page.locator('#rank .gp[data-id="AI9"] .r b')).toHaveText(v); await expect(page.locator("#pk-AI9-0")).toHaveValue("3");
});

test("數字一樣就同名次：1 1 1 4；禮包排行、積分商店、自己算一包都一樣", async ({ page }) => {
  const errors = await open(page); await openFold(page, "sec-shop");
  const list = (box) => page.$$eval(box, (l) => l.map((e) => [Number(e.querySelector(".no").textContent), e.querySelector(".r b").textContent]));
  const want = (l) => l.map((x) => [l.findIndex((y) => y[1] === x[1]) + 1, x[1]]); /* 同數字的都拿第一個出現的位置 */
  const shops = () => page.$$eval('#shop > div[id^="shop-"]', (l) => l.map((e) => "#" + e.id + " .gp").concat("#free .gp"));
  for (let ties = 0, k = 0; k < 2; k++) { for (const s of await shops()) { const l = await list(s); expect(l).toEqual(want(l)); ties += l.length - new Set(l.map((x) => x[1])).size; } expect(ties).toBeGreaterThan(3); await set(page, "sh-lan", "1"); }
  /* 論道商店：預設有一整排 0.50 */
  const ludao = await page.evaluate(() => "#" + [...document.querySelectorAll("#shop h3")].find((e) => e.textContent === "論道商店").parentElement.nextElementSibling.id + " .gp"), l = await list(ludao), i = l.findIndex((x) => x[1] === "0.50"), m = l.filter((x) => x[1] === "0.50").length;
  expect(m).toBeGreaterThan(2); expect(l.slice(i, i + m).map((x) => x[0])).toEqual(Array(m).fill(i + 1)); if (l[i + m]) expect(l[i + m][0]).toBe(i + m + 1);
  await page.evaluate(() => { const b = document.getElementById("btn-more"); for (let k = 0; k < 40 && !b.hidden; k++) b.click(); }); const all = await list("#rank .gp"); expect(all).toHaveLength(202); expect(all).toEqual(want(all)); expect(new Set(all.map((x) => x[1])).size).toBeLessThan(202);
  /* 顏色照名次：前 20 名金、前 100 名綠 */
  expect(await page.$$eval("#rank .gp", (r) => r.every((e) => { const n = Number(e.querySelector(".no").textContent), c = e.querySelector(".r").classList; return c.contains("hi") === n <= 20 && c.contains("mid") === (n > 20 && n <= 100); }))).toBe(true);
  /* 前三名同分：名次牌一起給；照價錢排就是單純的順序 */
  await page.evaluate(() => { const D = window.GIFT, p = D.packs.find((x) => x.at === document.querySelectorAll("#rank .gp")[1].dataset.id), q = D.packs.find((x) => x.at === document.querySelectorAll("#rank .gp")[2].dataset.id); q.k = p.k; q.t = p.t; q.s = p.s; q.p = p.p; q.d = p.d; }); await set(page, "in-find", "x"); await set(page, "sh-lan", "0"); await set(page, "in-find", "");
  expect((await list("#rank .gp")).slice(0, 4).map((x) => x[0])).toEqual([1, 2, 2, 4]); await expect(page.locator("#rank .gp .no i")).toHaveText(["1", "2", "2"]);
  await set(page, "in-sort", "cheap"); expect((await list("#rank .gp")).slice(0, 5).map((x) => x[0])).toEqual([1, 2, 3, 4, 5]); expect(errors).toEqual([]);
});

test("價值 0 標紅：積分兌換、禮包排行、明細都是；有價值的照名次上色", async ({ page }) => {
  const errors = await open(page); await openFold(page, "sec-shop"); const red = (l) => l.evaluate((e) => { const i = document.createElement("i"); i.style.color = "var(--c-r)"; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return getComputedStyle(e).color === c; });
  const r = (box, id) => page.locator(box + ' .gp[data-id="' + id + '"] .r b'), reds = () => page.$$eval("#rank .gp .r, #shop .gp .r", (l) => l.filter((e) => e.classList.contains("nil")).length); expect(await reds()).toBe(0); /* 預設沒有 0 */
  await set(page, "sh-zhenyan", "1"); await expect(r("#shop", "R49")).toHaveText("0.00"); expect(await red(r("#shop", "R49"))).toBe(true); expect(await red(r("#shop", "R48"))).toBe(false); expect(await reds()).toBe(1);
  await page.locator('#shop .gp[data-id="R49"] summary').click(); await expect(page.locator('#shop .gp[data-id="R49"] td.nil')).toHaveText(["0", "0"]); expect(await red(page.locator('#shop .gp[data-id="R49"] td.nil').first())).toBe(true); await set(page, "sh-zhenyan", "0"); expect(await reds()).toBe(0);
  /* 禮包：30000 靈塵，靈塵不買＝0 */
  await page.fill("#in-find", "30000靈塵"); const g = r("#rank", "R42"); await expect(g).not.toHaveText("0.00"); await page.evaluate(() => { const e = document.getElementById("st-chen"); e.value = [...e.options].find((o) => o.text === "不買").value; e.dispatchEvent(new Event("input", { bubbles: true })); });
  for (const t of ["dark", "light"]) { await page.evaluate((x) => document.documentElement.setAttribute("data-theme", x), t); await expect(g).toHaveText("0.00"); expect(await red(g), t).toBe(true); } expect(errors).toEqual([]);
});

test("用機緣或天命換的三筆在禮包排行那張卡，跟著種類、找道具篩；積分商店只剩積分和妖魂幣", async ({ page }) => {
  const errors = await open(page); await openFold(page, "sec-shop"); const ids = (b) => page.$$eval(b + " .gp", (l) => l.map((e) => e.dataset.id));
  expect(await ids("#free")).toEqual(["R2", "W11", "W12"]); expect(await page.locator("#rank-body #free").count()).toBe(1); await expect(page.locator("#free-box h3")).toHaveText("用機緣或天命換"); await expect(page.locator("#shop .gp")).toHaveCount(20); expect(await page.$$eval("#shop h3", (l) => l.map((e) => e.textContent))).toEqual(["論道商店", "仙魔決", "追獵商店"]);
  await expect(page.locator("#rank-count")).toContainText("共 202 筆"); expect(await page.$$eval("#free .r small", (l) => l.map((e) => e.textContent))).toEqual(["機緣／機緣", "機緣／天命", "機緣／機緣"]);
  await page.fill("#in-find", "歷練點"); expect(await ids("#free")).toEqual(["W11", "W12"]); await page.fill("#in-find", "沒有這個"); await expect(page.locator("#free-box")).toBeHidden(); await page.fill("#in-find", ""); await set(page, "in-cat", "週禮包"); await expect(page.locator("#free-box")).toBeHidden(); await set(page, "in-cat", "奇緣商店"); expect(await ids("#free")).toEqual(["W11", "W12"]); await set(page, "in-cat", ""); expect(await ids("#free")).toHaveLength(3);
  await page.locator('#free .gp[data-id="R2"] summary').click(); await expect(page.locator('#free .gp[data-id="R2"]')).toHaveAttribute("open", ""); expect(errors).toEqual([]);
});

test("積分商店可以隱藏價值 0 的：沒有 0 就不放按鈕，記在這台裝置，論道商店的選單留著", async ({ page }) => {
  const errors = await open(page); await openFold(page, "sec-shop"); const btn = page.locator("#btn-zero"), items = page.locator("#shop .gp"), off = (id) => page.evaluate((i) => { const e = document.getElementById(i); e.value = [...e.options].find((o) => o.text === "不買").value; e.dispatchEvent(new Event("input", { bubbles: true })); }, id);
  await expect(btn).toBeHidden(); await off("st-zhu"); await off("st-chen"); await set(page, "sh-zhenyan", "1"); await expect(btn).toHaveText("隱藏價值 0 的"); await expect(items).toHaveCount(20); await expect(page.locator("#shop .r.nil")).toHaveCount(3);
  await btn.click(); await expect(btn).toHaveText("顯示價值 0 的"); await expect(btn).toHaveAttribute("aria-pressed", "true"); await expect(items).toHaveCount(17); await expect(page.locator("#shop .r.nil")).toHaveCount(0); await expect(page.locator("#zero-msg")).toHaveText("已隱藏 3 項。");
  const [a, b] = [await btn.boundingBox(), await page.locator("#zero-msg").boundingBox()]; expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1); /* 提醒文字在按鈕下面 */
  await page.reload(); await openFold(page, "sec-shop"); await expect(items).toHaveCount(17); /* 名次照剩下的排 */ expect(await page.$$eval("#shop > div[id] .gp:first-child .no", (l) => l.map((e) => e.textContent))).toEqual(["1", "1", "1"]);
  await page.evaluate(() => { const I = window.GIFT.IT; [...new Set(window.GIFT.shops.filter((p) => p.c === "論道商店").flatMap((p) => p.t.map((x) => I[x[0]])))].forEach((n) => { const e = document.getElementById("pr-" + I.indexOf(n)); if (e.closest("#price")) { e.value = "0"; e.dispatchEvent(new Event("input", { bubbles: true })); } }); }); await expect(page.locator("#shop h3", { hasText: "論道商店" })).toBeVisible(); await expect(page.locator("#sh-lan")).toBeAttached();
  await btn.click(); await expect(items).toHaveCount(20); expect(errors).toEqual([]);
});

test("剛點開就馬上改自選內容，禮包不會自己收起來；再點一次照樣收起", async ({ page }) => {
  await open(page); await page.fill("#in-find", "引靈書"); const gp = page.locator('#rank .gp[data-id="AI9"]');
  /* 同一個動作裡做完點開和改內容：這時瀏覽器還沒通知「已展開」 */
  await page.evaluate(() => { document.querySelector('#rank .gp[data-id="AI9"] summary').click(); const e = document.getElementById("pk-AI9-0"); e.value = "3"; for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); });
  await expect(gp).toHaveAttribute("open", ""); await expect(page.locator("#pk-AI9-0")).toHaveValue("3");
  await gp.locator("summary").click(); await expect(gp).not.toHaveAttribute("open"); await page.fill("#in-find", "引靈"); await expect(gp).not.toHaveAttribute("open");
});

test("天地真言：在更多設定的溢出那組；溢出時論道商店和獸潮不算價值，分享、方案都記得，不混進自訂單價", async ({ page }) => {
  const errors = await open(page); await openSet(page); await openFold(page, "sec-shop"); const pick = page.locator("#sh-zhenyan"), shop = page.locator('#shop .gp[data-id="R49"] .r b'), share = () => page.evaluate(() => window.CalcTools.encode(Object.fromEntries(window.__gift.share.map((i) => [i, document.getElementById(i).value])), window.CalcTools.specs));
  expect(await page.evaluate(() => [...document.getElementById("sh-zhenyan").closest(".grid").querySelectorAll("label")].map((e) => e.textContent))).toEqual(["造化至寶進度", "蛇", "仙魔器殿", "龍髓", "龍血", "歷練點", "紫丹", "天地真言"]); expect(await page.$$eval("#prog-more h4", (l) => l.map((e) => e.textContent))).toEqual(["商店買到幾折", "其他", "本命"]); expect(await page.evaluate(() => [...document.getElementById("sh-zhenyan").options].map((o) => o.text))).toEqual(["溢出", "未溢出"]);
  await expect(pick).toHaveValue("0"); await expect(shop).toHaveText("0.50"); const before = await share(), plain = await page.evaluate(() => Object.fromEntries(window.__lbFields.map((i) => [i, document.getElementById(i).value])));
  /* 仙術未開、換 20 天地真言：總價值差 4,000 */
  const total = () => page.evaluate(() => Number(document.querySelector("#tide-pay").textContent.match(/總價值\s*([\d,]+)/)[1].replace(/,/g, ""))); await set(page, "td-xian", "0"); for (const k of ["a2", "b1", "c1"]) await set(page, "td-" + k, "1"); const full = await total();
  await set(page, "sh-zhenyan", "1"); await expect(shop).toHaveText("0.00"); expect(full - (await total())).toBe(4000); await expect(page.locator("#set-line")).toHaveText("68,000 代金＝3,290 元・改過 1 項設定"); await expect(page.locator("#prog-more-label")).toHaveText("更多設定（改過 1 項）");
  /* 不是自訂單價：清單不列、清除個別修改不會動到它 */
  await expect(page.locator("#btn-clear-price")).toBeHidden(); await page.fill("#in-price-find", "天地"); await expect(page.locator("#price-none")).toContainText("沒有這種道具"); await page.fill("#in-price-find", "引靈書"); await page.locator("#price .field:visible input").fill("90"); await page.fill("#in-price-find", "");
  await page.click("#btn-clear-price"); await page.click("#btn-clear-price"); await expect(page.locator("#btn-clear-price")).toBeHidden(); await expect(pick).toHaveValue("1"); await page.reload(); await expect(pick).toHaveValue("1"); expect(await share()).not.toBe(before);
  /* 分享：對方看得到；沒溢出的連結和以前一樣長 */
  const code = await share(); await page.evaluate((c) => { location.hash = "e=" + c; }, code); await expect(page.locator("#sec-share")).toContainText("天地真言"); await expect(page.locator("#sec-share")).toContainText("溢出"); await expect(page.locator("#sec-share")).not.toContainText("自訂單價"); await page.click("#btn-share-close");
  /* 以前存的方案沒有這一項：載入就回到未溢出，也不會誤報「已更動」 */
  await page.evaluate(([s, ns]) => { delete s["pr-74"]; localStorage.setItem(ns + "guest:libao.presets.v1", JSON.stringify([{ id: 5, name: "以前的", state: s, updated_at: 1700000000000 }, { id: 6, name: "別的", state: Object.assign({}, s, { "in-twd": "2900" }), updated_at: 1700000000000 }])); }, [plain, SITE.ns]); await page.reload(); await presetOpen(page);
  const load = async (n) => { await page.getByRole("button", { name: "載入方案 " + n, exact: true }).click(); const y = page.getByRole("button", { name: "確認載入方案 " + n }); if (await y.count()) await y.click(); };
  await load("以前的"); if ((await pick.inputValue()) !== "0") await load("以前的"); await expect(pick).toHaveValue("0"); await expect(shop).toHaveText("0.50");
  await page.getByRole("button", { name: "載入方案 別的", exact: true }).click(); await expect(page.locator("#preset-notice")).not.toContainText("已更動"); await page.click("#btn-reset"); await page.click("#btn-reset"); await expect(pick).toHaveValue("0"); expect(errors).toEqual([]);
});

test("自選禮包預設價值最高的搭配，跟著設定換；自己選了就照選的，也能換回自動", async ({ page }) => {
  const errors = await open(page); const code = () => page.evaluate(() => window.CalcTools.encode(Object.fromEntries(window.__gift.share.map((i) => [i, document.getElementById(i).value])), window.CalcTools.specs)), before = await code();
  /* 畫面上每一包的價值＝所有搭配裡最高的 */
  const top = () => page.evaluate(() => { const D = window.GIFT, G = window.GiftCalc, s = window.__gift.state(), E = G.prices(s.sel, s.own, s.kmq).E; return D.packs.filter((p) => p.s).map((p) => { const d = document.createElement("div"); d.innerHTML = window.__gift.row(p, 1, false); const max = G.value(p, E, D.IT) + p.s.reduce((a, x) => a + Math.max(...x[1].map((o) => G.value({ k: o[1], t: o[2] }, E, D.IT))), 0); return [p.at, d.querySelector(".r b").textContent.replace(/,/g, ""), (max / G.cost(p, 3290 / 68000)).toFixed(2), d.querySelectorAll("select").length === p.s.length && [...d.querySelectorAll("select")].every((x) => x.value === "auto" && x.selectedOptions[0].textContent.startsWith("自動選最高："))]; }); });
  const list = await top(); expect(list).toHaveLength(11); for (const x of list) { expect(x[1], x[0]).toBe(x[2]); expect(x[3], x[0]).toBe(true); }
  /* 170 元限時自選：龍丹＋紫碎；龍丹變便宜就自動換成引靈書 */
  await page.fill("#in-find", "引靈書"); const gp = page.locator('#rank .gp[data-id="AI9"]'), nm = gp.locator(".nm"), item = (n, v) => page.evaluate(([a, b]) => { const e = document.getElementById("pr-" + window.GIFT.IT.indexOf(a)); e.value = b; e.dispatchEvent(new Event("input", { bubbles: true })); }, [n, v]);
  await expect(nm).toContainText("3龍丹"); await expect(nm).toContainText("60紫碎"); await item("龍丹", "1"); await expect(nm).toContainText("16引靈書"); await item("龍丹", ""); await expect(nm).toContainText("3龍丹"); expect(await code()).toBe(before);
  /* 自己選：試算表原本那項（引靈書）也能指定，重新整理還在，單價變了也不會被換掉；另一項仍是自動 */
  await gp.locator("summary").click(); await set(page, "pk-AI9-0", "1"); await expect(nm).toContainText("16引靈書"); expect(await state(page)).toMatchObject({ "sp-AI9-0": "k", "sp-AI9-1": "0" }); await item("引靈書", "1"); await expect(nm).toContainText("16引靈書"); await item("引靈書", "");
  await page.reload(); await expect(nm).toContainText("16引靈書"); await expect(page.locator("#pk-AI9-0")).toHaveValue("1"); await expect(page.locator("#pk-AI9-1")).toHaveValue("auto"); const mine = await code(); expect(mine).not.toBe(before);
  await set(page, "pk-AI9-0", "auto"); await expect(nm).toContainText("3龍丹"); expect(await code()).toBe(before);
  await page.evaluate((c) => { location.hash = "e=" + c; }, mine); await page.click("#btn-share-apply"); await page.click("#btn-share-apply"); await expect(nm).toContainText("16引靈書"); expect(errors).toEqual([]);
});

test("仙崽夢園「2蛇/鹿」可以選蛇或鹿：預設價值高的那個；方案、重新整理、分享都記得，以前的方案沒有這一欄也能用", async ({ page }) => {
  const errors = await open(page); await page.fill("#in-find", "鹿"); const gp = page.locator('#rank .gp[data-id="R74"]'), nm = gp.locator(".nm"), code = () => page.evaluate(() => window.CalcTools.encode(Object.fromEntries(window.__gift.share.map((i) => [i, document.getElementById(i).value])), window.CalcTools.specs));
  /* 沒養蛇：鹿比較高；有養蛇：蛇比較高 */
  await expect(gp).toHaveCount(1); await expect(nm).toContainText("2鹿"); await expect(gp).toContainText("可自選"); const before = await code(), plain = await page.evaluate(() => Object.fromEntries(window.__lbFields.map((i) => [i, document.getElementById(i).value])));
  await set(page, "st-she", "0"); await expect(nm).toContainText("2蛇"); await set(page, "st-she", "1"); await expect(nm).toContainText("2鹿");
  await gp.locator("summary").click(); expect(await page.$$eval("#pk-R74-0 option", (l) => l.map((o) => o.textContent.replace(/（.*/, "")))).toEqual(["自動選最高：2鹿", "2蛇", "2鹿"]); await set(page, "pk-R74-0", "0"); await expect(nm).toContainText("2蛇"); await expect(nm).not.toContainText("鹿"); await expect(gp).toHaveAttribute("open", "");
  await page.reload(); await expect(nm).toContainText("2蛇"); const now = await code(); expect(now).not.toBe(before);
  await set(page, "pk-R74-0", "auto"); await expect(nm).toContainText("2鹿"); expect(await code()).toBe(before); await page.evaluate((c) => { location.hash = "e=" + c; }, now); await page.click("#btn-share-apply"); await page.click("#btn-share-apply"); await expect(nm).toContainText("2蛇");
  await page.evaluate(([s, ns]) => { delete s["sp-R74-0"]; delete s["pr-74"]; localStorage.setItem(ns + "guest:libao.presets.v1", JSON.stringify([{ id: 5, name: "以前的", state: s, updated_at: 1700000000000 }])); }, [plain, SITE.ns]); await page.reload(); await presetOpen(page); await expect(nm).toContainText("2蛇");
  for (let i = 0; i < 3 && !/2鹿/.test(await nm.textContent()); i++) await page.locator(".preset-row", { hasText: "以前的" }).getByRole("button", { name: /^(確認)?載入方案 以前的$/ }).click(); await expect(nm).toContainText("2鹿"); expect(errors).toEqual([]);
});

test("換帳號：各自的設定分開，自己算一包也不外流", async ({ page }) => {
  await fakeCloud(page); const errors = await open(page); await login(page, "uA");
  await openSet(page); await page.fill("#in-twd", "2000"); await set(page, "ow-0", "3"); await openFold(page, "sec-own"); await page.fill("#oq-0", "9");
  await expect.poll(async () => ((await cloud(page, "uA")) || {})?.[SET]?.["ps-more"] || "").toContain('"9"');
  await login(page, "uB"); await expect(page.locator("#in-twd")).toHaveValue(""); await expect(page.locator("#oq-0")).toHaveValue(""); expect(await row(page)).toEqual([{ i: "", q: "" }]);
  await page.waitForTimeout(1200); const b = (await cloud(page, "uB") || {})[SET]; if (b) { expect(b["in-twd"]).toBe(""); expect(b["ps-more"]).not.toContain('"9"'); }
  await login(page, "uA"); await expect(page.locator("#in-twd")).toHaveValue("2000"); await expect(page.locator("#oq-0")).toHaveValue("9"); expect(errors).toEqual([]);
});

test("雲端：只寫自己的欄位；另一台裝置拿得到設定與方案；空白裝置不會蓋掉", async ({ page }) => {
  await fakeCloud(page); const errors = await open(page);
  await page.evaluate((k) => localStorage.setItem("__fakeCloud", JSON.stringify({ [k]: { testXinghenSettings: { a: "1" }, other: 1 } })), CLOUD + "uA");
  await login(page, "uA"); await openSet(page); await page.fill("#in-twd", "2100"); await set(page, "td-a1", "2");
  await presetOpen(page); await page.fill("#preset-name", "雲"); await page.click("#btn-save-preset");
  await expect.poll(async () => ((await cloud(page, "uA"))[PRE] || []).map((p) => p.name)).toEqual(["雲"]);
  const d = await cloud(page, "uA"); expect(d.testXinghenSettings).toEqual({ a: "1" }); expect(d.other).toBe(1); expect(d[SET]["td-a1"]).toBe("2");
  expect(Object.keys(d).filter((k) => !new RegExp("^" + SITE.f + "|^testXinghenSettings$|^other$|^changelog").test(k))).toEqual([]);
  /* 另一台：清掉本機，只留雲端 */
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("libao")).forEach((k) => localStorage.removeItem(k)));
  await page.reload(); await ready(page, "uA"); await expect(page.locator("#in-twd")).toHaveValue("2100"); await expect(page.locator("#td-a1")).toHaveValue("2"); await expect(page.locator(".preset-row")).toHaveCount(1);
  await page.waitForTimeout(1200); expect((await cloud(page, "uA"))[SET]["in-twd"]).toBe("2100"); expect((await cloud(page, "uA"))[PRE]).toHaveLength(1); expect(errors).toEqual([]);
});

test("離線改的欄位：重新連線後只蓋自己改過的，雲端其他內容保留", async ({ page }) => {
  await fakeCloud(page); await open(page); await login(page, "uA"); await openSet(page); await page.fill("#in-twd", "2100"); await expect.poll(async () => ((await cloud(page, "uA")) || {})?.[SET]?.["in-twd"]).toBe("2100");
  await page.evaluate(() => window.dispatchEvent(new Event("offline"))); await set(page, "ow-0", "3"); await openFold(page, "sec-own"); await page.fill("#oq-0", "8");
  expect(await page.evaluate(() => Object.keys(window.__offlineEditedFields))).toContain("ps-more");
  await page.evaluate(() => window.dispatchEvent(new Event("online"))); await expect.poll(async () => (await cloud(page, "uA"))[SET]["ps-more"]).toContain('"8"'); expect((await cloud(page, "uA"))[SET]["in-twd"]).toBe("2100");
});

/* 固定的舊連結：順序一改就會解錯，這裡會失敗 */
const CODE = "1__2900___0_0_0_1_2_1_0_1_0_3_0_0_1_1_0_0_7_1_1_1_1_0_0_0_0_4_4_4_3_3_1_3_0_0_1_1_1_1_1_1_0_0_0_0_0_0_1_0_1_1_0_1_0_1_0_0_2_0_1_0_0_0_0_0_0_0___________2";
test("分享：對方看得到設定和結果，不動自己的資料；套用要按兩次", async ({ page }) => {
  const errors = await open(page); await openSet(page); await page.fill("#in-twd", "2500"); await set(page, "ow-0", "3"); await openFold(page, "sec-own"); await page.fill("#oq-0", "5"); const mine = await other(page), top = await page.locator("#rank .gp .r b").first().textContent();
  await page.evaluate((c) => { location.hash = "e=" + c; }, CODE); const s = page.locator("#sec-share"); await expect(s).toBeVisible();
  for (const x of ["23.45 代金", "750 機緣", "自訂單價", "天機石", "獸潮結果", "性價比", "1,590 顆", "3.87 元"]) await expect(s).toContainText(x);
  for (const id of ["sec-rank", "sec-set", "top-bar .reset-row"]) await expect(page.locator("#" + id)).toBeHidden();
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
  const errors = await open(page); await sample(page); await openSet(page); await page.fill("#in-twd", "2900"); const mine = await other(page), btn = page.locator("#btn-own-png");
  await btn.click(); await expect(page.locator("#own-png img")).toBeVisible(); await expect(btn).toHaveText("確認儲存"); expect(await other(page)).toBe(mine);
  const size = await page.locator("#own-png img").evaluate((i) => [i.naturalWidth, i.naturalHeight]); expect(size[0]).toBeGreaterThan(900); expect(size[1]).toBeGreaterThan(1500);
  await Promise.all([page.waitForEvent("download"), btn.click()]); await expect(btn).toHaveText("存成圖片"); expect(await other(page)).toBe(mine); expect(errors).toEqual([]);
});

test("手機：不左右滑、跳轉只列目前分頁、收起來的跳過去會打開；獸潮每層一排三個", async ({ page }) => {
  const errors = await open(page);
  for (const w of [320, 390, 844]) { await page.setViewportSize({ width: w, height: 800 }); for (const t of ["gift", "tide"]) { await page.click("#tab-" + t); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), w + t).toBeLessThanOrEqual(0); } }
  await page.setViewportSize({ width: 390, height: 800 }); expect(await page.evaluate(() => new Set([...document.querySelectorAll("#td-layer-0 .field")].map((e) => Math.round(e.getBoundingClientRect().top))).size)).toBe(1);
  await page.click("#jump-btn"); await expect(page.locator("#jump-menu button:visible")).toHaveText(["儲存方案", "兌換次數", "獸潮禮包", "獸潮結果"]); await page.keyboard.press("Escape");
  await page.click("#tab-gift"); await page.click("#jump-btn"); await expect(page.locator("#jump-menu button:visible")).toHaveText(["儲存方案", "設定", "禮包排行", "積分商店", "自己算一包", "天命換算"]); await page.locator('[data-jump="sec-set"]').click(); await expect(page.locator("#set-body")).toBeVisible(); expect(errors).toEqual([]);
});
});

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
  await open(page); await openSet(page); await page.click("#btn-prog-more"); await page.click("#btn-price-all");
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
  await open(page); const k = "test:guest:libao.", old = await page.evaluate(() => { const s = {}; window.__lbFields.forEach((i) => { s[i] = document.getElementById(i).value; }); s["td-a3"] = "1"; s["td-p33"] = "1"; return JSON.stringify(s); });
  await page.evaluate(([a, s]) => localStorage.setItem(a, s), [k + "baselineState.v1", old]); await page.reload(); await expect(page.locator("#td-a3")).toHaveValue("0");
  expect(await page.evaluate((a) => JSON.parse(localStorage.getItem(a))["td-a3"], k + "baselineState.v1")).toBe("0");
  await page.evaluate(([a, s]) => localStorage.setItem(a, s), [k + "state.v1", old]); await page.reload(); await expect(page.locator("#td-a3")).toHaveValue("1"); await expect(page.locator("#td-p33")).toHaveValue("1");
});

test("簡化版面：設定收成一張卡、常用 5 項在外面、自己算一包和天命換算預設收起；手機一打開就看到第一筆", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); const errors = await open(page);
  for (const id of ["set-body", "own-body", "tm-body", "rank-filter"]) await expect(page.locator("#" + id)).toBeHidden();
  expect((await page.locator("#rank .gp").first().boundingBox()).y).toBeLessThan(760); await expect(page.locator("#set-line")).toHaveText("68,000 代金＝3,290 元");
  await openSet(page); expect(await page.$$eval("#prog label", (l) => l.map((x) => x.textContent))).toEqual(["鑄器石買到幾折", "靈塵買到幾折", "升星石買到幾折", "100 功法點買到多少機緣", "福靈幣拿來做什麼"]);
  await expect(page.locator("#prog-more")).toBeHidden(); expect(await page.locator("#prog select, #prog-more select").count()).toBe(23);
  await set(page, "st-zhu", "1"); await set(page, "st-she", "0"); await expect(page.locator("#set-line")).toContainText("改過 2 項設定"); await expect(page.locator("#prog-more-label")).toHaveText("更多設定（改過 1 項）");
  await page.setViewportSize({ width: 1280, height: 800 }); await page.reload(); await expect(page.locator("#rank-filter")).toBeVisible(); expect(errors).toEqual([]);
});

test("道具單價：平常只列改過的，搜尋才出現其他；清空單價時那一格不會突然消失", async ({ page }) => {
  await open(page); await openSet(page); const seen = page.locator("#price .field:visible label"), i = await page.evaluate(() => window.GIFT.IT.indexOf("引靈書"));
  await expect(seen).toHaveCount(0); await expect(page.locator("#price-none")).toHaveText("還沒有改過單價。");
  await page.fill("#in-price-find", "引靈"); await expect(seen).toHaveText(["引靈書"]); await page.fill("#pr-" + i, "90"); await page.fill("#in-price-find", ""); await expect(seen).toHaveText(["引靈書"]); await expect(page.locator("#set-line")).toContainText("自訂 1 種單價");
  await page.fill("#pr-" + i, ""); await expect(page.locator("#pr-" + i)).toBeVisible(); await page.fill("#in-price-find", "沒有這個"); await expect(page.locator("#price-none")).toContainText("沒有這種道具");
  await page.fill("#in-price-find", ""); await page.click("#btn-price-all"); await expect(seen).toHaveCount(74); await page.click("#btn-price-all"); await expect(seen).toHaveCount(0);
});

test("隱藏不要的禮包：排行不出現、名次往前補；整類隱藏、全部放回要按兩次；方案各自一份，分享不帶", async ({ page }) => {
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
  await page.getByRole("button", { name: "載入方案 甲" }).click(); await page.getByRole("button", { name: "不儲存目前更動，直接載入方案 甲" }).click(); expect(await ids()).toEqual(now);
  /* 分享內容不受自己隱藏的影響 */
  await page.evaluate((x) => { location.hash = "e=" + x; }, CODE); await expect(page.locator("#sec-share .rew").first().locator("tr")).toHaveCount(10); await expect(page.locator("#sec-share .rew").first()).toContainText("內丹小月卡"); await page.click("#btn-share-close"); expect(await ids()).toEqual(now);
  await page.click("#btn-reset"); await page.click("#btn-reset"); expect(await ids()).toEqual(was); expect(errors).toEqual([]);
});

test("藍本命升滿：積分商店不顯示、和更多設定同步，改回來會回到原本的星數；重新整理還在", async ({ page }) => {
  const errors = await open(page); await openFold(page, "sec-shop"); const lan = page.locator("#shop .nm", { hasText: "藍本命" }); await expect(lan).toHaveCount(1); await set(page, "st-lan", "3");
  await set(page, "sh-lan", "1"); await expect(lan).toHaveCount(0); await expect(page.locator("#shop .gp")).toHaveCount(22); await expect(page.locator("#st-lan")).toHaveValue("6"); await expect(page.locator("#shop h3")).toHaveCount(4);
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
  await openFold(page, "sec-own"); await page.fill("#oq-0", "6"); await page.evaluate(() => { const k = "test:guest:libao.state.v1", s = JSON.parse(localStorage.getItem(k)), m = JSON.parse(s["ps-more"]); m.pop(); s["ps-more"] = JSON.stringify(m); localStorage.setItem(k, JSON.stringify(s)); });
  await page.reload(); await expect(page.locator("#oq-0")).toHaveValue("6"); expect(await page.evaluate(() => window.__gift.state().gone)).toEqual([]);
});

test("自選禮包：選了哪個會記住，方案和重新整理都在", async ({ page }) => {
  await open(page); await page.fill("#in-find", "引靈書"); const gp = page.locator('#rank .gp[data-id="AI9"]'); await gp.locator("summary").click();
  await set(page, "pk-AI9-0", "3"); expect((await state(page))["sp-AI9-0"]).toBe("3"); await expect(gp).toHaveAttribute("open", "");
  const v = await gp.locator(".r b").textContent(); await page.reload(); await expect(page.locator('#rank .gp[data-id="AI9"] .r b')).toHaveText(v); await expect(page.locator("#pk-AI9-0")).toHaveValue("3");
});

test("價值 0 的禮包和積分兌換都不顯示，改回來就出現；整家都是 0 標題也收", async ({ page }) => {
  const errors = await open(page); await openFold(page, "sec-shop");
  const pickOff = (id) => page.evaluate((i) => { const e = document.getElementById(i), o = [...e.options].find((x) => /不買|溢出/.test(x.text) && !/未溢出/.test(x.text)); const was = e.value; e.value = o.value; e.dispatchEvent(new Event("input", { bubbles: true })); return was; }, id);
  const names = () => page.$$eval("#shop .gp", (l) => l.map((e) => e.dataset.id)), count = page.locator("#rank-count"), note = page.locator("#shop-zero"), zeros = () => page.$$eval("#rank .gp .r b,#shop .gp .r b", (l) => l.filter((e) => Number(e.textContent.replace(/,/g, "")) === 0).length);
  /* 預設沒有價值 0 的，一筆都不少 */
  await expect(count).toHaveText("共 202 筆，先顯示前 10 筆"); await expect(page.locator("#shop .gp")).toHaveCount(23); await expect(note).toHaveText("");
  /* 鑄器石、靈塵都不買：芸丫兩筆、日禮包一筆、仙魔決兩筆變 0 */
  const a = await pickOff("st-zhu"), b = await pickOff("st-chen"); await expect(count).toHaveText("共 200 筆，先顯示前 10 筆，價值 0 的 2 筆不顯示"); await expect(note).toHaveText("照你的設定，價值 0 的 3 項不顯示。");
  const left = await names(); expect(left).toHaveLength(20); for (const x of ["R2", "R62", "R63"]) expect(left).not.toContain(x);
  expect(await zeros()).toBe(0);
  await page.fill("#in-find", "鑄器石"); expect(await page.$$eval("#rank .gp", (l) => l.map((e) => e.dataset.id))).not.toContain("R38"); await page.fill("#in-find", "");
  await page.reload(); await expect(count).toContainText("價值 0 的 2 筆不顯示"); await openFold(page, "sec-shop"); expect(await names()).toEqual(left); /* 重新整理還是一樣 */
  await set(page, "st-zhu", a); await set(page, "st-chen", b); await expect(count).toHaveText("共 202 筆，先顯示前 10 筆"); await expect(page.locator("#shop .gp")).toHaveCount(23);
  /* 整家店都是 0：標題一起收；論道商店的標題留著，藍本命選單在那裡 */
  const zero = (list) => page.evaluate((l) => l.forEach((x) => { const e = document.getElementById("pr-" + x); e.value = "0"; e.dispatchEvent(new Event("input", { bubbles: true })); }), list), items = (c) => page.evaluate((x) => [...new Set(window.GIFT.shops.filter((p) => x.includes(p.c)).flatMap((p) => p.t.map((y) => y[0])))], c);
  const head = (t) => page.locator("#shop h3", { hasText: t }); await expect(head("用機緣或天命換")).toBeVisible(); await zero(await items(["日禮包", "奇緣商店"])); await expect(head("用機緣或天命換")).toHaveCount(1); await expect(head("用機緣或天命換")).toBeHidden();
  await zero(await items(["論道商店"])); await expect(head("論道商店")).toBeVisible(); await expect(page.locator("#sh-lan")).toBeAttached(); expect((await names()).some((x) => ["R46", "R48", "R52", "R54"].includes(x))).toBe(false); expect(await zeros()).toBe(0); expect(errors).toEqual([]);
});

test("自選禮包選到價值 0 的那項還留著（不然改不回來）；每一項都是 0 才不顯示", async ({ page }) => {
  await open(page); await page.fill("#in-find", "25金本命"); const gp = page.locator('#rank .gp[data-id="AI5"]'), val = gp.locator(".r b"); /* 固定送的＋三選一 */
  const ids = await page.evaluate(() => { const p = window.GIFT.packs.find((x) => x.at === "AI5"); return p.k === 0 && p.s.length === 1 ? p.s[0][1].map((o) => o[2].map((x) => x[0])).concat([p.t.map((x) => x[0])]) : []; }); expect(ids).toHaveLength(4);
  const own = (l, v) => page.evaluate(([a, x]) => a.forEach((k) => { const e = document.getElementById("pr-" + k); e.value = x; e.dispatchEvent(new Event("input", { bubbles: true })); }), [l, v]);
  await gp.locator("summary").click(); await set(page, "pk-AI5-0", "0"); await own(ids[0].concat(ids[3]), "0"); await expect(gp).toHaveCount(1); await expect(val).toHaveText("0.00"); await expect(page.locator("#rank-count")).not.toContainText("價值 0");
  await set(page, "pk-AI5-0", "1"); await expect(val).not.toHaveText("0.00"); await own(ids.flat(), "0"); await expect(gp).toHaveCount(0); await expect(page.locator("#rank .none")).toHaveText("符合的 2 筆照你的設定價值都是 0，所以不顯示。");
  await own(ids[1], ""); await expect(gp).toHaveCount(1); await expect(page.locator("#pk-AI5-0")).toHaveValue("1");
});

test("剛點開就馬上改自選內容，禮包不會自己收起來；再點一次照樣收起", async ({ page }) => {
  await open(page); await page.fill("#in-find", "引靈書"); const gp = page.locator('#rank .gp[data-id="AI9"]');
  /* 同一個動作裡做完點開和改內容：這時瀏覽器還沒通知「已展開」 */
  await page.evaluate(() => { document.querySelector('#rank .gp[data-id="AI9"] summary').click(); const e = document.getElementById("pk-AI9-0"); e.value = "3"; for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); });
  await expect(gp).toHaveAttribute("open", ""); await expect(page.locator("#pk-AI9-0")).toHaveValue("3");
  await gp.locator("summary").click(); await expect(gp).not.toHaveAttribute("open"); await page.fill("#in-find", "引靈"); await expect(gp).not.toHaveAttribute("open");
});

test("換帳號：各自的設定分開，自己算一包也不外流", async ({ page }) => {
  await fakeCloud(page); const errors = await open(page); await login(page, "uA");
  await openSet(page); await page.fill("#in-twd", "2000"); await set(page, "ow-0", "3"); await openFold(page, "sec-own"); await page.fill("#oq-0", "9");
  await expect.poll(async () => ((await cloud(page, "uA")) || {}).testLibaoSettings?.["ps-more"] || "").toContain('"9"');
  await login(page, "uB"); await expect(page.locator("#in-twd")).toHaveValue(""); await expect(page.locator("#oq-0")).toHaveValue(""); expect(await row(page)).toEqual([{ i: "", q: "" }]);
  await page.waitForTimeout(1200); const b = (await cloud(page, "uB") || {}).testLibaoSettings; if (b) { expect(b["in-twd"]).toBe(""); expect(b["ps-more"]).not.toContain('"9"'); }
  await login(page, "uA"); await expect(page.locator("#in-twd")).toHaveValue("2000"); await expect(page.locator("#oq-0")).toHaveValue("9"); expect(errors).toEqual([]);
});

test("雲端：只寫自己的欄位；另一台裝置拿得到設定與方案；空白裝置不會蓋掉", async ({ page }) => {
  await fakeCloud(page); const errors = await open(page);
  await page.evaluate((k) => localStorage.setItem("__fakeCloud", JSON.stringify({ [k]: { testXinghenSettings: { a: "1" }, other: 1 } })), CLOUD + "uA");
  await login(page, "uA"); await openSet(page); await page.fill("#in-twd", "2100"); await set(page, "td-a1", "2");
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
  await fakeCloud(page); await open(page); await login(page, "uA"); await openSet(page); await page.fill("#in-twd", "2100"); await expect.poll(async () => ((await cloud(page, "uA")) || {}).testLibaoSettings?.["in-twd"]).toBe("2100");
  await page.evaluate(() => window.dispatchEvent(new Event("offline"))); await set(page, "ow-0", "3"); await openFold(page, "sec-own"); await page.fill("#oq-0", "8");
  expect(await page.evaluate(() => Object.keys(window.__offlineEditedFields))).toContain("ps-more");
  await page.evaluate(() => window.dispatchEvent(new Event("online"))); await expect.poll(async () => (await cloud(page, "uA")).testLibaoSettings["ps-more"]).toContain('"8"'); expect((await cloud(page, "uA")).testLibaoSettings["in-twd"]).toBe("2100");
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

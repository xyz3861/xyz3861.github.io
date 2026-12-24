// 電腦側欄（測試版 v5.5.0、正式版 v3.5.0）：收合、滑鼠浮出、拖曳調寬、換頁保留、手機不受影響。不連線上。
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
isolateOnline(test);
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL_BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(BASE) ? new URL("../", BASE).href : BASE;
for (const SITE of [{ name: "測試版", base: BASE, ns: "test:", log: "更新日誌/正式版/v3" }, { name: "正式版", base: FORMAL_BASE, ns: "", log: "更新日誌/v3" }]) test.describe(SITE.name, () => {
const url = (dir) => SITE.base + (dir ? dir.split("/").map(encodeURIComponent).join("/") + "/" : "");
const KEY = SITE.ns + "shuaguai.sideLayout.v1";
async function open(page, dir = "寵物計算機", layout) {
  await page.addInitScript(([k, v]) => { localStorage.setItem("changelogPopupSeen:test", "999"); localStorage.setItem("changelogPopupSeen", "999"); if (v && !sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(k, v); } }, [KEY, layout ? JSON.stringify(layout) : ""]);
  await page.goto(url(dir));
}
const m = (page) => page.evaluate(() => { const s = document.getElementById("sidebar"), r = s.getBoundingClientRect(); return { left: Math.round(r.left), width: Math.round(r.width), pad: parseInt(getComputedStyle(document.body).paddingLeft, 10),
  vis: getComputedStyle(s).visibility, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const settle = (page, want) => expect.poll(async () => { const x = await m(page); return Object.fromEntries(Object.keys(want).map((k) => [k, x[k]])); }).toEqual(want);
async function drag(page, to) {
  const b = await page.locator("#side-resizer").boundingBox(), x = b.x + b.width / 2;
  await page.mouse.move(x, 400); await page.mouse.down(); await page.mouse.move((x + to) / 2, 405, { steps: 4 }); await page.mouse.move(to, 410, { steps: 4 }); await page.mouse.up();
}
test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1280, height: 800 }); });

test("預設展開 220；按圖示收合、再按展開，重新整理與換頁都保留", async ({ page }) => {
  await open(page); await settle(page, { left: 0, width: 220, pad: 220 });
  const btn = page.locator("#side-toggle");
  await expect(btn).toHaveAttribute("aria-expanded", "true"); await expect(btn).toHaveAttribute("aria-label", "收合側欄");
  await btn.click(); await settle(page, { left: -220, pad: 60, vis: "hidden", over: 0 });
  await expect(btn).toHaveAttribute("aria-expanded", "false"); expect(await saved(page)).toEqual({ closed: true, w: 220 });
  await page.mouse.move(700, 500); /* 滑鼠停在圖示上時重新整理，Firefox 會視為移入而浮出（正確行為） */
  await page.reload(); await settle(page, { left: -220, pad: 60, vis: "hidden" });
  for (const dir of ["", "更新日誌", SITE.log, "裝備計算機"]) { await page.goto(url(dir)); await settle(page, { left: -220, pad: 60, over: 0 }); }
  await page.mouse.move(700, 500); await btn.focus(); await page.keyboard.press("Enter"); await settle(page, { left: 0, width: 220, pad: 220, vis: "visible" });
  expect(await saved(page)).toEqual({ closed: false, w: 220 });
});

test("收合時：滑鼠移到圖示浮出、內容不位移、移開收回；浮出後按圖示就固定展開", async ({ page }) => {
  await open(page, "寵物計算機", { closed: true, w: 260 }); await settle(page, { left: -260, pad: 60 });
  const b = await page.locator("#side-toggle").boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  await page.mouse.move(cx, cy); await settle(page, { left: 0, width: 260, pad: 60, vis: "visible" });
  await page.mouse.move(150, 300); await page.waitForTimeout(400); await settle(page, { left: 0 }); /* 在側欄上不會收 */
  await page.mouse.move(800, 400); await settle(page, { left: -260, vis: "hidden" });
  await page.mouse.move(cx, cy); await settle(page, { left: 0 }); await page.mouse.click(cx, cy);
  await settle(page, { left: 0, width: 260, pad: 260 }); await page.mouse.move(800, 400); await page.waitForTimeout(400); await settle(page, { left: 0, pad: 260 });
  /* 浮出時連結可以直接點 */
  await page.mouse.click(cx, cy); await page.mouse.move(800, 400); await settle(page, { left: -260 }); await page.mouse.move(cx, cy); await settle(page, { left: 0 });
  await page.locator("#sidebar a", { hasText: "星痕計算機" }).click(); await expect(page).toHaveURL(/%E6%98%9F%E7%97%95/); await page.waitForLoadState("load"); await page.mouse.move(800, 400); await settle(page, { left: -260 });
});

test("拖邊線調寬：範圍 180–360，拖到左邊收合，從左緣拖出展開；雙擊還原", async ({ page }) => {
  await open(page);
  await drag(page, 300); await settle(page, { width: 300, pad: 300, over: 0 }); expect(await saved(page)).toEqual({ closed: false, w: 300 });
  await drag(page, 700); await settle(page, { width: 360, pad: 360 });
  await drag(page, 150); await settle(page, { width: 180, pad: 180 });
  await drag(page, 280); await drag(page, 30); await settle(page, { left: -280, pad: 60 }); expect(await saved(page)).toEqual({ closed: true, w: 280 }); /* 收合記得原寬度 */
  await drag(page, 250); await settle(page, { left: 0, width: 250, pad: 250 });
  await page.locator("#side-resizer").dblclick(); await settle(page, { width: 220, pad: 220 });
  const h = page.locator("#side-resizer"); await h.focus(); await page.keyboard.press("ArrowRight"); await settle(page, { width: 230 }); await expect(h).toHaveAttribute("aria-valuenow", "230");
  await page.keyboard.press("Home"); await settle(page, { left: -230 }); await page.keyboard.press("End"); await settle(page, { left: 0, width: 360 });
  expect(await page.evaluate(() => document.documentElement.classList.contains("side-resizing"))).toBe(false);
});

test("壞掉的存檔與超出範圍的寬度不影響畫面", async ({ page }) => {
  for (const bad of ["{", "null", '{"w":9999}', '{"w":"abc","closed":"yes"}', "[]"]) {
    await page.goto(url("")); await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, bad]); await page.reload();
    await settle(page, { left: 0, width: 220, pad: 220 });
  }
});

for (const w of [900, 1024, 1440]) test("寬度 " + w + " 收合／最寬都不橫向捲動、圖示不蓋到標題", async ({ page }) => { /* 一種寬度一個測試：合在一起要開 84 次頁面，慢的機器會超過 30 秒 */
  for (const layout of [{ closed: true, w: 220 }, { closed: false, w: 360 }]) for (const dir of ["", "刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機", "更新日誌"]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.goto(url("")); await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, layout]); await page.goto(url(dir));
    const x = await page.evaluate(() => { const t = document.getElementById("side-toggle").getBoundingClientRect(), h = document.querySelector(".wrap h1, header h1, h1").getBoundingClientRect(); return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, hit: h.left < t.right && h.right > t.left && h.top < t.bottom && h.bottom > t.top }; });
    expect(x, [w, JSON.stringify(layout), dir].join(" ")).toEqual({ over: 0, hit: false });
  }
});

test("手機與平板直向不受影響：沒有圖示與拖曳線，漢堡抽屜照舊", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "寵物計算機", { closed: true, w: 300 });
  await expect(page.locator("#side-toggle")).toBeHidden(); await expect(page.locator("#side-resizer")).toBeHidden();
  await page.click("#btn-menu"); await settle(page, { left: 0, width: 220, vis: "visible" });
  await page.locator("#side-backdrop").click({ position: { x: 370, y: 600 } }); await settle(page, { left: -220 });
  await page.setViewportSize({ width: 899, height: 800 }); await expect(page.locator("#btn-menu")).toBeVisible(); await expect(page.locator("#side-toggle")).toBeHidden();
  await page.setViewportSize({ width: 900, height: 800 }); await expect(page.locator("#btn-menu")).toBeHidden(); await expect(page.locator("#side-toggle")).toBeVisible(); await settle(page, { left: -300 });
});

test("另一站的側欄設定互不影響", async ({ page }) => {
  await page.addInitScript(([k]) => localStorage.setItem(k, JSON.stringify({ closed: true, w: 300 })), [(SITE.ns ? "" : "test:") + "shuaguai.sideLayout.v1"]);
  await open(page); await settle(page, { left: 0, width: 220, pad: 220 });
});
});

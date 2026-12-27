// 登入才能儲存方案（宇澤 2026-12-27，測試版六台；正式版還是不用登入）。假 Firebase，不連線上。
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
const { fakeCloud } = require("./fake-cloud");
isolateOnline(test);
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL_BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(BASE) ? new URL("../", BASE).href : BASE;
const CALCS = [["刷怪計算機", "shuaguai", "in-pearl", "11", "testPresets"], ["萬妖果計算機", "wanyaoguo", "in-count", "7", "testWanyaoguoPresets"], ["星痕計算機", "xinghen", "xh-attr-0", "4.5", "testXinghenPresets"],
  ["寵物計算機", "chongwu", "pet1-cur-grade", "綠", "testChongwuPresets"], ["裝備計算機", "zhuangbei", "cur-lv", "12", "testZhuangbeiPresets"], ["禮包計算機", "libao", "in-twd", "2900", "testLibaoPresets"]];
const set = (page, id, v) => page.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); }, [id, v]);
async function open(page, base, dir) {
  const errors = []; page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  await page.addInitScript(() => { delete window.__PRESET_LOGIN; }); await fakeCloud(page); await page.goto(base + encodeURIComponent(dir) + "/");
  if ((await page.locator("#preset-toggle").getAttribute("aria-expanded")) !== "true") await page.click("#preset-toggle"); return errors;
}
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]").map((p) => p.name), key);
const ready = (page, uid) => expect.poll(() => page.evaluate((u) => window.__authUid === u && !window.__cloudLocked, uid)).toBe(true);

for (const [dir, ns, field, value, cloud] of CALCS) test(dir + "：沒登入不能儲存，以前的方案留著；登入就能存，登出又收起", async ({ page }) => {
  const errors = await open(page, BASE, dir), row = page.locator("#preset-body .preset-save"), gate = page.locator("#preset-login"), key = "test:guest:" + ns + ".presets.v1";
  await expect(row).toBeHidden(); await expect(gate).toBeVisible(); await expect(gate.locator("button")).toHaveText("使用 Google 登入"); await expect(gate).toContainText("登入後才能儲存方案");
  const [b, n] = [await gate.locator("button").boundingBox(), await gate.locator(".notice").boundingBox()]; expect(n.y).toBeGreaterThanOrEqual(b.y + b.height - 1); expect(b.height).toBeGreaterThanOrEqual(44);
  /* 就算硬按也存不進去 */
  await page.evaluate(() => { document.getElementById("preset-name").value = "偷存"; document.getElementById("btn-save-preset").click(); }); expect(await saved(page, key)).toEqual([]);
  /* 以前沒登入時存的方案：還在、能載入、改名、刪除，只是沒有「儲存」 */
  const state = await page.evaluate(([k]) => JSON.parse(localStorage.getItem(k) || "{}"), ["test:guest:" + ns + (ns === "shuaguai" ? ".autosave.v1" : ".state.v1")]);
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify([{ id: 5, name: "以前的", state: s, settings: s, updated_at: 1700000000000 }])), [key, state]); await page.reload();
  const old = page.locator(".preset-row", { hasText: "以前的" }); await expect(old).toBeVisible(); await expect(old.locator("button")).toHaveText(["載入", "改名", "刪除"]);
  await set(page, field, value); await old.getByRole("button", { name: "載入方案 以前的" }).click(); await expect(page.locator("#preset-notice")).not.toContainText("會先儲存到"); await expect(old.locator(".cancel-key")).toBeVisible();
  await old.locator(".cancel-key").click(); expect(await saved(page, key)).toEqual(["以前的"]);
  /* 登入：能存、會上雲端 */
  await page.evaluate(() => window.__login("uA")); await ready(page, "uA"); await expect(row).toBeVisible(); await expect(gate).toBeHidden();
  await set(page, field, value); await page.fill("#preset-name", "登入後"); await page.click("#btn-save-preset"); const mine = page.locator(".preset-row", { hasText: "登入後" });
  await expect(mine.locator("button")).toHaveText(["載入", "儲存", "改名", "刪除"]);
  await expect.poll(async () => page.evaluate((c) => ((JSON.parse(localStorage.getItem("__fakeCloud") || "{}")["users-test/uA"] || {})[c] || []).map((p) => p.name), cloud)).toEqual(["登入後"]);
  /* 登出：收起儲存；那台裝置以前的方案還在，帳號的方案不外流 */
  await page.evaluate(() => window.__login(null)); await expect(gate).toBeVisible(); await expect(row).toBeHidden(); await expect(page.locator(".preset-row")).toHaveCount(1); await expect(old).toBeVisible();
  expect(errors).toEqual([]);
});

test("登入按鈕就是上方那顆登入；欄位照樣自動記住", async ({ page }) => {
  await open(page, BASE, "禮包計算機"); await page.evaluate(() => { window.__hit = 0; document.getElementById("btn-head-login").addEventListener("click", (e) => { window.__hit++; e.stopImmediatePropagation(); }, true); });
  await page.click("#btn-preset-login"); expect(await page.evaluate(() => window.__hit)).toBe(1); await page.fill("#in-twd", "2500"); await page.reload(); await expect(page.locator("#in-twd")).toHaveValue("2500");
});

test("正式版不變：沒登入也能儲存方案", async ({ page }) => {
  await open(page, FORMAL_BASE, "裝備計算機"); await expect(page.locator("#preset-login")).toHaveCount(0); await page.fill("#cur-lv", "12"); await page.fill("#preset-name", "照舊"); await page.click("#btn-save-preset");
  await expect(page.locator(".preset-row", { hasText: "照舊" })).toBeVisible(); expect(await saved(page, "guest:zhuangbei.presets.v1")).toEqual(["照舊"]);
});

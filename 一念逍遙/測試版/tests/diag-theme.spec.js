"use strict";
const { test } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
isolateOnline(test);
const BASE = "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/" + encodeURIComponent("寵物計算機") + "/";
for (const twice of [true, false]) test("twice=" + twice, async ({ page }) => {
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  const nav = []; const t0 = Date.now();
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) nav.push(Date.now() - t0); });
  const snap = () => page.evaluate(() => ({ o: Math.round(performance.timeOrigin), th: document.documentElement.getAttribute("data-theme"),
    c: getComputedStyle(document.querySelector(".field.cur label")).color, v: getComputedStyle(document.documentElement).getPropertyValue("--cur"), rs: document.readyState }));
  if (twice) await page.goto(BASE);
  await page.goto(BASE); const g = Date.now() - t0;
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light")); await page.waitForTimeout(400); const a = await snap();
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark")); const b0 = await snap(); await page.waitForTimeout(400); const b = await snap();
  const bad = b.c !== "rgb(116, 192, 245)"; let later = null;
  if (bad) { await page.waitForTimeout(1500); later = await snap(); }
  console.log("DIAG", JSON.stringify({ twice, bad, g, nav, a, b0, b, later }));
});

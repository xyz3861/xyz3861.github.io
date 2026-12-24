"use strict";
const { test } = require("@playwright/test");
test("DIAG", async ({ page }) => {
  await page.addInitScript(() => { for (const k of ["changelogPopupSeen", "changelogRead"]) localStorage.setItem(k, "9999"); });
  await page.goto("http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("萬妖果計算機") + "/");
  await page.evaluate(() => { window.__l = []; for (const t of ["mousedown", "mouseup", "click", "input", "change", "blur", "focus"]) window.addEventListener(t, (e) => window.__l.push(t + ":" + (e.target.id || e.target.tagName)), true); });
  await page.fill("#in-count", "99"); await page.click("#btn-own-png"); await page.waitForTimeout(300);
  console.log("DIAG fill ", await page.evaluate(() => window.__l.splice(0).join(" ") + " | " + document.getElementById("btn-own-png").textContent));
  await page.click("#in-count"); await page.keyboard.type("5"); await page.click("#btn-own-png"); await page.waitForTimeout(300);
  console.log("DIAG type ", await page.evaluate(() => window.__l.splice(0).join(" ") + " | " + document.getElementById("btn-own-png").textContent));
});

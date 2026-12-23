"use strict";
const { test } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
isolateOnline(test);
const ROOT = "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/";
for (const v of ["open", "closed", "closedThenOpen"]) test(v, async ({ page }) => {
  await page.route("**www.gstatic.com/**", (r) => r.abort());
  await page.addInitScript(() => { localStorage.setItem("test:shuaguai.theme.v1", "light"); localStorage.setItem("changelogPopupSeen:test", "999"); });
  await page.goto(ROOT + encodeURIComponent("寵物計算機") + "/");
  await page.waitForTimeout(600);
  const want = v === "open";
  const vis = () => page.evaluate(() => document.querySelector(".field.cur label").getClientRects().length > 0);
  if (await vis() !== want) await page.click("#pet1-toggle");
  const read = () => page.evaluate(() => { const l = document.querySelector(".field.cur label"), t = document.querySelector(".field.tgt select"); return { vis: l.getClientRects().length > 0, c: getComputedStyle(l).color, t: getComputedStyle(t).borderTopColor }; });
  const before = await read();
  await page.evaluate(() => document.getElementById("btn-theme").click());
  await page.waitForTimeout(300);
  const mid = await read();
  if (v === "closedThenOpen") { await page.click("#pet1-toggle"); await page.waitForTimeout(200); }
  const after = await read();
  console.log("DIAG", JSON.stringify({ dir: v, v: "vis=" + after.vis, stuck: after.c !== "rgb(116, 192, 245)" || after.t !== "rgb(255, 171, 102)" ? ["yes"] : [], paint: mid.c !== "rgb(116, 192, 245)", before, mid, after }));
});

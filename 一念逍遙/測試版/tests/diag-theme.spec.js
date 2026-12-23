"use strict";
const { test } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
isolateOnline(test);
const ROOT = "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/";
const DARKFIX = ':root[data-theme="dark"]{--cur:#74c0f5;--tar:#ffab66}';
const NOTRANS = "*{transition:none!important}";
for (const dir of ["寵物計算機", "裝備計算機", "刷怪計算機"]) for (const v of ["attr", "click", "clickDarkRule", "clickNoRead"]) {
  test(dir + v, async ({ page }) => {
    await page.route("**www.gstatic.com/**", (r) => r.abort());
    await page.addInitScript(() => { localStorage.setItem("test:shuaguai.theme.v1", "light"); localStorage.setItem("changelogPopupSeen:test", "999"); });
    await page.goto(ROOT + encodeURIComponent(dir) + "/");
    if (v === "clickDarkRule") await page.addStyleTag({ content: DARKFIX });
    await page.waitForTimeout(400);
    const read = () => page.evaluate(() => { const g = (s, p) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[p] : null; };
      return { th: document.documentElement.getAttribute("data-theme"), root: getComputedStyle(document.documentElement).getPropertyValue("--ink").trim(), rootMuted: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(),
        lab: g(".field.cur label", "color"), anyLab: g(".field label", "color"), sel: g(".field select", "color"), h2: g(".card h2", "color"), hint: g(".hint", "color"), card: g(".card", "backgroundColor"), body: g("body", "color") }; });
    const l = v === "clickNoRead" ? null : await read();
    if (v === "attr") await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    else await page.evaluate(() => document.getElementById("btn-theme").click());
    await page.waitForTimeout(400);
    const el = page.locator(".card .field label").first(); await el.scrollIntoViewIfNeeded();
    const s1 = await el.screenshot();
    const d = await read();
    await page.evaluate(() => { document.body.style.display = "none"; void document.body.offsetHeight; document.body.style.display = ""; });
    await page.waitForTimeout(100); await el.scrollIntoViewIfNeeded();
    const f = await read(); const s2 = await el.screenshot();
    const stuck = Object.keys(d).filter((k) => d[k] !== f[k]);
    console.log("DIAG", JSON.stringify({ dir, v, stuck, paint: Buffer.compare(s1, s2) !== 0, l: l && l.lab, d: d.lab, f: f.lab, ad: d.anyLab, af: f.anyLab }));
  });
}

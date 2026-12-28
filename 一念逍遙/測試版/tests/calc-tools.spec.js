// 五個計算機共用功能：手機跳轉、清空設定、分享連結（唯讀）。假 Firebase，不連線上。
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
/* WebKit 剛啟動的第一頁偶爾數秒不畫畫面（連 scroll 事件都不發），先等它畫出下一格再檢查；說明見 calc-ui.spec.js */
const drawn = (page) => page.evaluate(() => new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => done()))));
const { fakeCloud } = require("./fake-cloud");
isolateOnline(test);
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL_BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(BASE) ? new URL("../", BASE).href : BASE;
const JUMP = {
  刷怪計算機: 6, 萬妖果計算機: 5, 星痕計算機: 9, 寵物計算機: 5, 裝備計算機: 4,
};
/* code 是固定的舊連結：選項順序一改就會解錯，這裡會失敗 */
const CASES = {
  萬妖果計算機: { key: "wanyaoguo", 
    code: "1_8_9_1_10.4_1_12_8_6_0_5",
    fill: { "in-main-realm": "大羅", "in-calc-realm": "大羅", "in-stage": "中期", "in-progress": "10.4", "in-top": "否", "in-lv-exp": "12", "in-lv-qual": "8", "in-lv-surge": "6", "in-count": "5" },
    outs: ["out-current-stage", "out-per-fruit", "out-gain", "out-reach", "out-reach-pct"], sees: ["大羅中期", "10.4 %", "5 顆"] },
  星痕計算機: { key: "xinghen", code: "1_5.6_2__0__0_15.3_3__0__0__0__0",
    fill: { "xh-attr-0": "5.6", "xh-star-0": "二星", "xh-attr-3": "15.3", "xh-star-3": "三星" }, outs: [], sees: ["鬼金羊", "二星 5.6", "角木蛟", "三星 15.3"], not: ["女士蝠"] },
  寵物計算機: { key: "chongwu",
    code: "1_10_3_0_0_12_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0",
    fill: { "pet1-cur-grade": "靈品", "pet1-cur-lv0": "3", "pet1-tgt-grade": "靈品+1" }, outs: ["out-summary"], sees: ["靈獸一", "人靈", "3", "靈獸一本體", "滌靈精魄", "尚缺"], not: ["背包", "天靈", "禁止計算"] },
};
async function open(page, base, dir, hash) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  await page.addInitScript(() => { try { localStorage.setItem("changelogPopupSeen:test", "999"); localStorage.setItem("changelogPopupSeen", "999"); } catch (e) {} });
  await page.goto(base + encodeURIComponent(dir) + "/" + (hash || ""));
  return errors;
}
async function fill(page, values) {
  await page.evaluate((v) => {
    for (const id of Object.keys(v)) document.getElementById(id).value = v[id];
    document.getElementById(Object.keys(v)[0]).dispatchEvent(new Event("input", { bubbles: true }));
  }, values);
}
const values = (page, ids) => page.evaluate((l) => Object.fromEntries(l.map((id) => [id, document.getElementById(id).value])), ids);
const stored = (page, ns, key) => page.evaluate(([n, k]) => Object.keys(localStorage).filter((x) => x.startsWith(n + "guest:" + k + ".") && !/baseline|deviceId/.test(x)).sort().map((x) => [x, localStorage.getItem(x)]), [ns, key]);
/* 存成圖片：第一下只有預覽、不下載；第二下才存 */
async function savePng(page, id) {
  let files = 0; const count = () => { files++; }; page.on("download", count);
  const btn = page.locator("#btn-" + id), note = page.locator("#btn-" + id).locator("xpath=..").locator(".png-note"), key = btn.locator("xpath=..").locator(".cancel-key");
  await expect(btn).toHaveText("存成圖片"); await btn.click(); await expect(page.locator("#" + id + " img")).toBeVisible();
  await expect(btn).toHaveText("確認儲存"); await expect(btn).toBeEnabled(); await expect(note).toContainText("這是預覽"); await page.waitForTimeout(250); expect(files, "第一下不能下載").toBe(0);
  const [file] = await Promise.all([page.waitForEvent("download"), btn.click()]); page.off("download", count);
  await expect(btn).toHaveText("存成圖片"); await expect(note).toContainText("圖片已存到"); await expect(key).toHaveText("關閉圖片"); await expect(page.locator("#" + id + " img")).toBeVisible(); return file;
}
async function share(page) {
  await page.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); });
  await page.click("#btn-share");
  await expect(page.locator("#share-banner-text")).toContainText("已複製");
  return page.evaluate(() => window.__copied);
}

for (const SITE of [{ name: "測試版", base: BASE, ns: "test:" }, { name: "正式版", base: FORMAL_BASE, ns: "" }]) test.describe(SITE.name, () => {
  for (const [dir, n] of Object.entries(JUMP)) test(dir + " 手機跳轉：每一項都到得了，電腦不顯示", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await open(page, SITE.base, dir);
    await expect(page.locator(".jump-btn")).toHaveCount(1);
    const items = page.locator("#jump-menu [data-jump]");
    await expect(items).toHaveCount(n);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (let i = 0; i < n; i++) {
      await page.click("#jump-btn"); await expect(page.locator("#jump-menu")).toBeVisible();
      const id = await items.nth(i).getAttribute("data-jump");
      await items.nth(i).click(); await expect(page.locator("#jump-menu")).toBeHidden();
      /* 停在固定的按鈕列下方（刷怪的列有兩排，比較高）；最後幾項頁面已到底時，看得到即可 */
      await expect.poll(() => page.evaluate(([x, max]) => {
        const w = window, r = document.getElementById(x).getBoundingClientRect(), end = w.innerHeight + w.scrollY >= document.documentElement.scrollHeight - 2;
        const top = w.scrollY < 2 && r.top < w.innerHeight / 2; /* 本來就在頁首 */
        return r.height > 0 && r.top >= 56 && (r.top <= max || top || (end && r.top < w.innerHeight));
      }, [id, dir === "刷怪計算機" ? 170 : 90])).toBe(true);
    }
    await page.click("#jump-btn"); await page.mouse.click(20, 400); await expect(page.locator("#jump-menu")).toBeHidden();
    const box = await page.evaluate(() => ["jump-btn", "pr-btn"].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.top, r.bottom]; }));
    expect(box[0][1]).toBeLessThanOrEqual(box[1][0]); /* 不蓋到問題回報 */
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator("#jump-btn")).toBeHidden();
    expect(errors).toEqual([]);
  });

  for (const dir of Object.keys(CASES)) test(dir + " 清空：要按兩次，方案不動、可再載入，不再標為目前方案", async ({ page }) => {
    const c = CASES[dir], ids = Object.keys(c.fill), errors = await open(page, SITE.base, dir);
    const blank = await values(page, ids);
    await fill(page, c.fill);
    await page.click("#preset-toggle"); await page.fill("#preset-name", "我的方案"); await page.click("#btn-save-preset");
    const row = page.locator(".preset-row", { hasText: "我的方案" });
    await expect(row).toHaveClass(/current/);
    await page.click("#btn-reset");
    await expect(page.locator("#btn-reset")).toHaveText("確認清空"); expect(await values(page, ids)).toEqual(c.fill);
    await page.click("#preset-toggle"); await expect(page.locator("#btn-reset")).toHaveText("清空設定"); /* 按別處就取消 */
    await page.click("#preset-toggle");
    await page.click("#btn-reset"); await page.click("#btn-reset");
    expect(await values(page, ids)).toEqual(blank);
    await expect(page.locator("#reset-notice")).toContainText("方案未變更");
    await expect(row).not.toHaveClass(/current/);
    await page.reload(); expect(await values(page, ids)).toEqual(blank);
    if (await page.locator("#preset-body").isHidden()) await page.click("#preset-toggle");
    await row.getByRole("button", { name: "載入方案" }).click(); await row.getByRole("button", { name: "確認載入方案" }).click();
    expect(await values(page, ids)).toEqual(c.fill);
    expect(errors).toEqual([]);
  });

  for (const [dir, c] of Object.entries(CASES)) {
    test(dir + " 分享：對方看到同樣結果，自己的資料不動；確認套用才寫入", async ({ page, context }) => {
      const ids = Object.keys(c.fill), errors = await open(page, SITE.base, dir);
      await page.click("#btn-share"); await expect(page.locator("#share-banner-text")).toContainText("還沒有填任何設定");
      await fill(page, c.fill);
      const before = await stored(page, SITE.ns, c.key);
      const url = await share(page), outs = await page.evaluate((l) => l.map((i) => document.getElementById(i).innerText), c.outs);
      expect(url.split("#e=")[1]).toBe(c.code); expect(await stored(page, SITE.ns, c.key)).toEqual(before);
      const other = await context.browser().newContext(), p2 = await other.newPage();
      await p2.route("**gstatic.com/**", (r) => r.abort()); /* 新 context 不吃 isolateOnline：不擋會讀到線上公告，畫面被往下推 */
      const e2 = await open(p2, SITE.base, dir);
      const mine = { [ids[0]]: c.fill[ids[0]] }; await fill(p2, mine);
      const mineAll = await values(p2, ids), mineStored = await stored(p2, SITE.ns, c.key);
      expect(decodeURIComponent(url)).toContain(dir + "/分享.html#e="); /* 預覽標題寫明是分享；打開後轉到計算機 */
      const go = async () => { await p2.goto(url); await p2.waitForURL((u) => !/%E5%88%86%E4%BA%AB\.html/.test(u.href) && u.hash.startsWith("#e=")); };
      await go(); await p2.reload();
      await expect(p2.locator("#sec-share")).toBeVisible(); await expect(p2.locator("#sec-presets")).toBeHidden(); await expect(p2.locator("#btn-reset")).toBeHidden();
      const body = p2.locator("#share-body");
      for (const s of c.sees) await expect(body).toContainText(s);
      for (const s of c.not || []) await expect(body).not.toContainText(s);
      const flat = (await body.innerText()).replace(/\s+/g, "");
      for (const o of outs) expect(flat).toContain(o.replace(/\s+/g, ""));
      expect(await p2.evaluate(() => { const l = [...document.querySelectorAll("[id]")].map((e) => e.id); return l.length - new Set(l).size; })).toBe(0);
      expect(await stored(p2, SITE.ns, c.key)).toEqual(mineStored); expect(await values(p2, ids)).toEqual(mineAll);
      for (const w of [320, 390, 1280]) { await p2.setViewportSize({ width: w, height: 800 }); expect(await p2.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w); }
      await p2.click("#btn-share-close"); await expect(p2.locator("#sec-share")).toBeHidden(); expect(p2.url()).not.toContain("#e=");
      expect(await values(p2, ids)).toEqual(mineAll);
      await go(); await expect(p2.locator("#sec-share")).toBeVisible();
      await p2.click("#btn-share-apply"); await expect(p2.locator("#btn-share-apply")).toHaveText("確認套用"); expect(await stored(p2, SITE.ns, c.key)).toEqual(mineStored);
      await p2.click("#btn-share-apply"); await expect(p2.locator("#sec-share")).toBeHidden();
      expect(await values(p2, ids)).toEqual(c.fill);
      await p2.reload(); expect(await values(p2, ids)).toEqual(c.fill);
      expect([errors, e2]).toEqual([[], []]);
      await other.close();
    });
    test(dir + " 分享：壞掉的連結只提示", async ({ page }) => {
      for (const bad of ["1_", "2_0", "abc", "1_999", "1_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0_0", "1_<b>"]) {
        await open(page, SITE.base, dir, "?x=" + encodeURIComponent(bad) + "#e=" + bad);
        await expect(page.locator("#share-banner-text")).toContainText("不完整或已損壞"); await expect(page.locator("#sec-share")).toBeHidden();
      }
    });
  }

  for (const [dir, c] of Object.entries(CASES)) test(dir + " 登入中：打開分享不寫雲端；套用才同步；清空不動雲端方案", async ({ page }) => {
    const F = (SITE.ns ? "test" + c.key[0].toUpperCase() + c.key.slice(1) : c.key), uid = SITE.ns ? "users-test/uA" : "users/uA", ids = Object.keys(c.fill), url = "#e=" + c.code;
    const cloud = () => page.evaluate((u) => JSON.parse(localStorage.getItem("__fakeCloud") || "{}")[u] || {}, uid);
    const ready = () => expect.poll(() => page.evaluate(() => [window.__authUid, window.__cloudLocked].join())).toBe("uA,false");
    const pick = (o) => Object.fromEntries(ids.map((id) => [id, (o || {})[id]]));
    await fakeCloud(page); await open(page, SITE.base, dir);
    const blank = await values(page, ids), mine = Object.assign({}, blank, { [ids[0]]: c.fill[ids[0]] });
    await page.evaluate(() => window.__login("uA")); await ready();
    await fill(page, { [ids[0]]: mine[ids[0]] });
    await page.click("#preset-toggle"); await page.fill("#preset-name", "雲端方案"); await page.click("#btn-save-preset");
    await expect.poll(async () => pick((await cloud())[F + "Settings"])).toEqual(mine);
    await expect.poll(async () => ((await cloud())[F + "Presets"] || []).length).toBe(1);
    const at = (await cloud())[F + "UpdatedAt"];
    await page.goto("about:blank"); await open(page, SITE.base, dir, url); await ready();
    await expect(page.locator("#sec-share")).toBeVisible();
    await page.waitForTimeout(1200); /* 雲端寫入延遲 0.8 秒 */
    expect(pick((await cloud())[F + "Settings"])).toEqual(mine); expect((await cloud())[F + "UpdatedAt"]).toBe(at);
    await page.click("#btn-share-apply"); await page.click("#btn-share-apply");
    await expect.poll(async () => pick((await cloud())[F + "Settings"])).toEqual(c.fill);
    await page.click("#btn-reset"); await page.click("#btn-reset");
    await expect.poll(async () => pick((await cloud())[F + "Settings"])).toEqual(blank);
    expect((await cloud())[F + "Presets"].map((p) => p.name)).toEqual(["雲端方案"]);
  });

  test("萬妖果：計算境界沒改就跟著主修境界，改過變粗體，可清除；舊設定照舊", async ({ page }) => {
    await open(page, SITE.base, "萬妖果計算機");
    const text = () => page.$eval("#in-calc-realm", (s) => s.options[s.selectedIndex].textContent), out = () => page.locator("#out-reach").textContent();
    const base = { "in-main-realm": "大羅", "in-stage": "中期", "in-progress": "10.4", "in-count": "5" };
    await fill(page, base);
    expect(await text()).toBe("大羅"); await expect(page.locator("#in-calc-realm")).toHaveClass(/is-follow/); await expect(page.locator("#btn-clear-items")).toBeDisabled();
    const follow = await out(); await fill(page, { "in-calc-realm": "大羅" }); expect(await out()).toBe(follow); /* 跟隨與明選同值結果相同 */
    await fill(page, { "in-calc-realm": "化神" }); await expect(page.locator("#in-calc-realm")).toHaveClass(/is-edited/); expect(await out()).not.toBe(follow);
    await fill(page, { "in-main-realm": "化神" }); await fill(page, { "in-main-realm": "大羅" }); await expect(page.locator("#in-calc-realm")).toHaveValue("化神");
    await page.reload(); await expect(page.locator("#in-calc-realm")).toHaveValue("化神");
    await page.click("#btn-clear-items"); await page.click("#btn-clear-items"); expect(await text()).toBe("大羅"); expect(await out()).toBe(follow);
    await page.reload(); expect(await text()).toBe("大羅"); expect(await out()).toBe(follow);
  });

  for (const dir of Object.keys(JUMP)) test(dir + " 存成圖片的提醒和取消，與清空設定同一個位置；沒有 ✕", async ({ page }) => {
    for (const w of [360, 1280]) {
      await page.setViewportSize({ width: w, height: 800 }); await page.goto("about:blank"); await open(page, SITE.base, dir);
      if (dir === "刷怪計算機") await fillSg(page); else if (CASES[dir]) await fill(page, CASES[dir].fill); else await fill(page, { "tar-lv": "20" });
      const at = (n) => page.evaluate((q) => { const r = (e) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return [Math.round(b.left), Math.round(b.width), c.color, c.fontSize, c.fontWeight, c.textAlign]; };
        const row = document.querySelector("#top-bar .reset-row"), n = document.querySelector(q), k = row.querySelector(".cancel-key"), low = Math.max(...[...row.querySelectorAll(".reset")].map((e) => e.getBoundingClientRect().bottom));
        return { note: r(n), key: r(k), gaps: [n.getBoundingClientRect().top - low, k.getBoundingClientRect().top - n.getBoundingClientRect().bottom].map(Math.round), last: row.lastElementChild === k }; }, n);
      await page.click("#btn-reset"); await page.mouse.move(0, 0); await page.waitForTimeout(250); const clear = await at("#reset-notice");
      await page.click("#btn-own-png"); await expect(page.locator("#own-png img")).toBeVisible(); await page.mouse.move(0, 0); await page.waitForTimeout(250); const png = await at("#top-bar .png-note");
      expect(png, dir + w).toEqual(clear); expect(png.last).toBe(true); expect(png.gaps[0]).toBeGreaterThanOrEqual(0); expect(png.gaps[1]).toBeGreaterThanOrEqual(0);
      await expect(page.locator("#top-bar .cancel-key")).toHaveCount(1); await expect(page.locator("#own-png button")).toHaveCount(0);
    }
  });

  test("刷怪：欄位不能填負數；舊資料有負數就顯示 0，結果不變", async ({ page }) => {
    const errors = await open(page, SITE.base, "刷怪計算機"); await page.click("#tab-yanxi"); await page.click("#tab-panel");
    const ids = await page.evaluate(() => [...document.querySelectorAll("#main-panel input[type=number], #main-yanxi input[type=number]")].map((e) => [e.id, e.min]));
    expect(ids.length).toBe(16); for (const [id, min] of ids) expect(min, id).toBe(id === "in-yx-hits" ? "1" : "0");
    const f = page.locator("#in-pearl"); await f.click(); await page.keyboard.type("-5"); await expect(f).toHaveValue("5"); await f.fill("-7"); await expect(f).toHaveValue("0");
    await f.fill("12.5"); await expect(f).toHaveValue("12.5"); await f.press("ArrowDown"); await expect(f).not.toHaveValue(/^-/); await f.fill("0"); await f.press("ArrowDown"); await expect(f).toHaveValue("0");
    await page.waitForTimeout(500); const eff = await page.textContent("#out-spawn");
    await page.addInitScript((k) => { const s = JSON.parse(localStorage.getItem(k)); window.__was = s.pearl; s.pearl = -30; localStorage.setItem(k, JSON.stringify(s)); }, SITE.ns + "guest:shuaguai.autosave.v1");
    await page.reload(); expect(await page.evaluate(() => window.__was)).toBe(0); await expect(f).toHaveValue("0"); expect(await page.textContent("#out-spawn")).toBe(eff); expect(errors).toEqual([]);
  });

  test("刷怪：引怪機率上限照試算表（引魔珠 48、萬界 140、古路 40）；載入的舊數字不改", async ({ page }) => {
    const errors = await open(page, SITE.base, "刷怪計算機");
    for (const [id, max] of [["in-pearl", "48"], ["in-wanjie-lure", "140"], ["in-gulu", "40"]]) { const f = page.locator("#" + id);
      await f.fill("999"); await expect(f).toHaveValue(max); await f.fill(max); await expect(f).toHaveValue(max); await f.fill("0"); await expect(f).toHaveValue("0"); await f.fill("30.5"); await expect(f).toHaveValue("30.5"); }
    await page.waitForTimeout(500);
    /* 離開頁面時會再存一次，所以舊資料要在新頁面載入前才放進去 */
    await page.addInitScript((k) => { const s = JSON.parse(localStorage.getItem(k)); s.pearl = 77; localStorage.setItem(k, JSON.stringify(s)); }, SITE.ns + "guest:shuaguai.autosave.v1");
    await page.reload(); await expect(page.locator("#in-pearl")).toHaveValue("77"); await expect(page.locator("#in-gulu")).toHaveValue("30.5"); expect(errors).toEqual([]);
  });

  test("星痕：可填零星最低 -1 到三星最高 +1；換算後不可能的星數寫不合理，不顯示離譜數字", async ({ page }) => {
    const errors = await open(page, SITE.base, "星痕計算機"); await page.setViewportSize({ width: 1280, height: 800 });
    const min = ["2.9", "2.0", "5.6", "10.5", "2.0", "7.2", "6.9", "10.5"], max = ["8.2", "8.0", "13.1", "22.1", "8.0", "16.1", "15.4", "22.1"]; /* 手算 */
    const prev = (i) => page.evaluate((x) => [0, 1, 2, 3].map((k) => document.querySelectorAll(".xh-table tbody tr")[2 + k].children[x + 1].textContent), i);
    const star = (i, v) => page.evaluate(([x, s]) => { const e = document.getElementById("xh-star-" + x); e.value = s; e.dispatchEvent(new Event("input", { bubbles: true })); }, [i, v]);
    for (let i = 0; i < 8; i++) { const f = page.locator("#xh-attr-" + i);
      await f.fill("999"); await expect(f).toHaveValue(max[i]);
      await f.fill("1"); await f.blur(); await expect.poll(async () => Number(await f.inputValue())).toBe(Number(min[i])); expect(await prev(i), String(i)).not.toContain("不合理"); }
    await page.fill("#xh-attr-3", "22.1"); expect(await prev(3)).toEqual(["不合理", "不合理", "不合理", "不合理"]); /* 22.1 不可能是零星 */
    await star(3, "三星"); expect(await prev(3)).toEqual(["16.3", "17.5", "19.4", "22.1"]);
    /* 每一顆：零星最高 +1 換到三星剛好是三星最高 +1；再多 0.1 就不合理 */
    for (let i = 0; i < 8; i++) { const top = Number(await page.evaluate((x) => document.querySelectorAll(".xh-table tbody tr")[7].children[x + 1].textContent, i)) + 1;
      await star(i, "零星");
      await page.fill("#xh-attr-" + i, top.toFixed(1)); expect(await prev(i), String(i)).not.toContain("不合理"); expect(Number((await prev(i))[3])).toBeCloseTo(Number(max[i]), 1);
      await page.fill("#xh-attr-" + i, (top + 0.1).toFixed(1)); expect(await prev(i), String(i)).toEqual(["不合理", "不合理", "不合理", "不合理"]); }
    await page.locator("#xh-attr-0").click(); await page.fill("#xh-attr-0", ""); await page.keyboard.type("-3"); await expect(page.locator("#xh-attr-0")).toHaveValue("3");
    await page.setViewportSize({ width: 390, height: 800 }); await page.fill("#xh-m-attr-3", "50"); await expect(page.locator("#xh-m-attr-3")).toHaveValue("22.1"); await expect(page.locator("#xh-attr-3")).toHaveValue("22.1"); await expect(page.locator("#xh-m-prev-3-0")).toHaveText("零星 不合理");
    expect(errors).toEqual([]);
  });

  test("刷怪：後六名預設不出現，按了才列第七到十二名；清怪效率只算前六名，分享與圖片不帶後六名", async ({ page }) => {
    const errors = await open(page, SITE.base, "刷怪計算機"), btn = page.locator("#btn-skill-more"), more = page.locator("#skill-more .skill"), all = () => page.evaluate(() => ["out-skill-eff", "out-rate", "out-verdict"].map((i) => document.getElementById(i).textContent));
    await expect(btn).toBeHidden(); /* 沒有第七名就沒有按鈕 */
    await fillSg(page); await page.evaluate(() => { for (const f of ["法", "鬼", "儒", "體", "劍", "血"]) { const s = document.getElementById("flow-realm-" + f); s.value = "大羅"; s.dispatchEvent(new Event("change", { bubbles: true })); const c = document.getElementById("flow-on-" + f); if (!c.checked) c.click(); } const a = document.getElementById("in-matk"); a.value = "120"; a.dispatchEvent(new Event("input", { bubbles: true })); });
    await expect(page.locator("#skill-list .skill")).toHaveCount(6); await expect(more).toHaveCount(0); await expect(btn).toHaveText("顯示後六名"); await expect(btn).toHaveAttribute("aria-expanded", "false");
    const before = await all(), sum = (sel) => page.locator(sel + " .num").allTextContents().then((l) => l.reduce((a, x) => a + Number(x), 0)); expect(Number(before[0])).toBeCloseTo(await sum("#skill-list"), 0);
    await btn.click(); await expect(more).toHaveCount(6); await expect(btn).toHaveText("收合後六名"); expect(await page.evaluate(() => document.getElementById("skill-more").getBoundingClientRect().bottom <= document.getElementById("btn-skill-more").getBoundingClientRect().top)).toBe(true); expect(await more.locator(".rank").allTextContents()).toEqual(["7", "8", "9", "10", "11", "12"]); expect(await all()).toEqual(before);
    const eff = (await more.locator(".num").allTextContents()).map(Number), first = (await page.locator("#skill-list .num").allTextContents()).map(Number); for (let i = 1; i < 6; i++) expect(eff[i]).toBeLessThanOrEqual(eff[i - 1]); expect(eff[0]).toBeLessThanOrEqual(Math.max(...first));
    const names = [...(await page.locator("#skill-list .sname").allTextContents()), ...(await more.locator(".sname").allTextContents())]; expect(new Set(names).size).toBe(12);
    await more.first().click(); await expect(more.first().locator(".detail")).toBeVisible();
    const [b, m] = await page.evaluate(() => ["btn-skill-more", "skill-more-msg"].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.top, r.bottom]; })); expect(m[0]).toBeGreaterThanOrEqual(b[1]);
    for (const w of [320, 390, 1280]) { await page.setViewportSize({ width: w, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w); }
    const url = await share(page), p2 = await page.context().newPage(); await p2.goto(url); await expect(p2.locator("#share-body .skill")).toHaveCount(6); await expect(p2.locator("#btn-skill-more")).toBeHidden(); await p2.close();
    await btn.click(); await expect(more).toHaveCount(0); await btn.click(); await page.reload(); await expect(page.locator("#skill-list .skill")).toHaveCount(6); await expect(more).toHaveCount(0); expect(errors).toEqual([]);
  });

  test("寵物分享：上到下是血脈、人靈、地靈、天靈，和計算機欄位同順序，數值沒有對錯", async ({ page, context }) => {
    await open(page, SITE.base, "寵物計算機");
    const v = {};
    for (const i of [1, 2, 3]) Object.assign(v, { ["pet" + i + "-cur-grade"]: "靈品+5", ["pet" + i + "-cur-lv0"]: "7", ["pet" + i + "-cur-lv1"]: "3", ["pet" + i + "-cur-lv2"]: "2", ["pet" + i + "-tgt-grade"]: "仙品+2", ["pet" + i + "-tgt-lv0"]: "10", ["pet" + i + "-tgt-lv1"]: "11", ["pet" + i + "-tgt-lv2"]: "12" });
    await fill(page, v);
    const fields = await page.evaluate(() => [...document.querySelectorAll("#pet1-body .field.cur label")].map((x) => x.textContent.replace("目前", "")));
    const url = await share(page), p2 = await context.newPage();
    await p2.goto(url); await expect(p2.locator("#share-body .share-item")).toHaveCount(3);
    const rows = await p2.evaluate(() => [...document.querySelectorAll("#share-body .share-item")].map((x) => [...x.querySelectorAll("p")].map((r) => [...r.children].map((c) => c.textContent))));
    for (const r of rows) expect(r).toEqual([["血脈", "靈品+5 → 仙品+2"], ["人靈", "7 → 10"], ["地靈", "3 → 11"], ["天靈", "2 → 12"]]);
    expect(rows[0].map((r) => r[0])).toEqual(fields.map((x) => x.includes("血脈") ? "血脈" : x));
  });

  test("寵物：背包拿掉；本體三隻分開、精魄合計；舊存檔與舊方案有背包也照常使用", async ({ page }) => {
    await open(page, SITE.base, "寵物計算機");
    await fill(page, { "pet1-cur-grade": "白", "pet1-tgt-grade": "紫+2", "pet2-cur-grade": "紫+2", "pet2-tgt-grade": "白" });
    const tiles = () => page.locator("#out-summary .stat").evaluateAll((l) => l.map((e) => [e.querySelector(".k").textContent, e.querySelector(".v").textContent]));
    const a = await tiles();
    expect(a.map((x) => x[0])).toEqual(["靈獸一本體", "靈獸二本體", "靈獸三本體", "滌靈精魄", "紫色精魄", "藍色精魄", "綠色精魄"]);
    expect(a[0][1]).toMatch(/^尚缺 \d+ 隻$/); expect(a.slice(1).map((x) => x[1])).toEqual(["足夠", "—", "—", "足夠", "足夠", "足夠"]); /* 靈獸三沒用到；滌靈精魄目前和目標都用不到 */
    await expect(page.locator("body")).not.toContainText("平替"); await expect(page.locator("body")).not.toContainText("背包"); await expect(page.locator("[id^=bag-]")).toHaveCount(0);
    /* 舊存檔、舊方案仍帶背包：結果一樣、方案能載入 */
    await page.evaluate(([ns]) => { const k = ns + "guest:chongwu.", st = Object.assign(JSON.parse(localStorage.getItem(k + "state.v1")), { "bag-body": "99", "bag-purple-jin": "9999" });
      localStorage.setItem(k + "state.v1", JSON.stringify(st)); localStorage.setItem(k + "presets.v1", JSON.stringify([{ id: 1, name: "舊方案", state: st, updated_at: 1700000000000 }])); }, [SITE.ns]);
    await page.reload(); expect(await tiles()).toEqual(a);
    await fill(page, { "pet1-tgt-grade": "藍" }); expect(await tiles()).not.toEqual(a);
    await page.click("#preset-toggle"); const row = page.locator(".preset-row", { hasText: "舊方案" });
    await row.getByRole("button", { name: "載入方案" }).click(); await row.getByRole("button", { name: "確認載入方案" }).click();
    expect(await tiles()).toEqual(a);
  });

  test("寵物：手動換血脈，天地人超過上限自動降到上限、靈品以下歸 0；載入舊資料不偷改", async ({ page }) => {
    const lv = (g) => values(page, [0, 1, 2].map((j) => `pet1-${g}-lv${j}`)).then((o) => Object.values(o).join());
    const shown = (g) => page.evaluate((x) => [0, 1, 2].map((j) => { const e = document.getElementById(`pet1-${x}-lv${j}`); return e.options[e.selectedIndex].textContent; }).join(), g);
    const choose = (id, v) => page.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); }, [id, v]);
    await open(page, SITE.base, "寵物計算機");
    const base = { "pet1-cur-grade": "仙品+3", "pet1-cur-lv0": "20", "pet1-cur-lv1": "20", "pet1-cur-lv2": "20", "pet1-tgt-grade": "仙品+3" };
    await fill(page, base);
    if (await page.locator("#pet1-body").isHidden()) await page.click("#pet1-toggle");
    /* 真的點下拉選單 */
    await page.click("#pet1-cur-grade"); await page.locator("#pet1-cur-grade-cs-list .cs-option").filter({ hasText: /^中品$/ }).click();
    expect(await lv("cur")).toBe("未啟動,未啟動,未啟動"); expect(await lv("tgt")).toBe("維持原狀,維持原狀,維持原狀"); expect(await shown("tgt")).toBe("10,10,10"); /* 目標仙品至少 10 */
    await expect(page.locator("#out-summary")).not.toContainText("禁止計算"); await expect(page.locator("#pet1-errors")).toBeHidden();
    await expect(page.locator("#pet1-msg")).toContainText("已依血脈自動調整");
    /* 目標改成靈品以下：目前的等級不動，目標歸 0 */
    await fill(page, base); await choose("pet1-tgt-grade", "綠");
    expect(await lv("cur")).toBe("20,20,20"); expect(await shown("tgt")).toBe("未啟動,未啟動,未啟動");
    await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
    /* 目標血脈維持原狀、天地人另外指定：目前降級後一起歸 0 */
    await fill(page, Object.assign({}, base, { "pet1-tgt-grade": "維持原狀", "pet1-tgt-lv0": "30", "pet1-tgt-lv1": "維持原狀", "pet1-tgt-lv2": "維持原狀" })); await choose("pet1-cur-grade", "無寵物");
    expect(await lv("cur")).toBe("未啟動,未啟動,未啟動"); await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
    /* 仙品+2 化3 → 仙品+1 變 20 → 靈品變 10；升回去不會自動加 */
    const top = Object.assign({}, base, { "pet1-cur-grade": "仙品+2", "pet1-cur-lv0": "30", "pet1-cur-lv1": "30", "pet1-cur-lv2": "30", "pet1-tgt-grade": "仙品+3", "pet1-tgt-lv0": "維持原狀", "pet1-tgt-lv1": "維持原狀", "pet1-tgt-lv2": "維持原狀" });
    await fill(page, top); await choose("pet1-cur-grade", "仙品+1"); expect(await lv("cur")).toBe("20,20,20");
    await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
    await choose("pet1-cur-grade", "靈品+5"); expect(await lv("cur")).toBe("10,10,10"); await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
    await choose("pet1-cur-grade", "仙品+2"); expect(await lv("cur")).toBe("10,10,10");
    /* 只降超過的；目標比目前低時，目標降到目標上限、目前不動 */
    await fill(page, Object.assign({}, top, { "pet1-cur-lv0": "25", "pet1-cur-lv1": "20", "pet1-cur-lv2": "20" })); await choose("pet1-cur-grade", "仙品"); expect(await lv("cur")).toBe("20,20,20");
    await fill(page, top); await choose("pet1-tgt-grade", "仙品"); expect(await lv("cur")).toBe("30,30,30"); expect(await shown("tgt")).toBe("20,20,20");
    await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
    /* 靈品變仙品：不足 10 的補到 10，已超過的不動；目標也一樣 */
    await fill(page, { "pet1-cur-grade": "靈品+5", "pet1-cur-lv0": "未啟動", "pet1-cur-lv1": "6", "pet1-cur-lv2": "10", "pet1-tgt-grade": "靈品+5", "pet1-tgt-lv0": "維持原狀", "pet1-tgt-lv1": "8", "pet1-tgt-lv2": "維持原狀" });
    await choose("pet1-tgt-grade", "仙品"); expect(await lv("cur")).toBe("未啟動,6,10"); expect(await lv("tgt")).toBe("維持原狀,10,維持原狀"); expect(await shown("tgt")).toBe("10,10,10");
    await choose("pet1-cur-grade", "仙品"); expect(await lv("cur")).toBe("10,10,10"); await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
    /* 目標跟著目前：灰字顯示實際會算的值，目前怎麼改都跟著；自己改的不動，清除後恢復 */
    await fill(page, { "pet1-cur-grade": "靈品+5", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10", "pet1-tgt-grade": "仙品", "pet1-tgt-lv0": "維持原狀", "pet1-tgt-lv1": "維持原狀", "pet1-tgt-lv2": "維持原狀" });
    await choose("pet1-cur-lv0", "9"); expect(await shown("tgt")).toBe("10,10,10"); expect(await lv("tgt")).toBe("維持原狀,維持原狀,維持原狀");
    await choose("pet1-cur-grade", "仙品"); await choose("pet1-cur-lv0", "18"); expect(await shown("tgt")).toBe("18,10,10");
    await choose("pet1-tgt-lv1", "15"); await choose("pet1-cur-lv1", "12"); expect(await shown("tgt")).toBe("18,15,10");
    const look = (id) => page.evaluate((x) => { const c = getComputedStyle(document.getElementById(x)); return [c.color, c.fontWeight]; }, id);
    expect(await look("pet1-tgt-lv0")).not.toEqual(await look("pet1-tgt-lv1")); expect((await look("pet1-tgt-lv1"))[1]).toBe("900");
    await expect(page.locator("#pet2-clear-tgt")).toBeDisabled();
    await page.click("#pet1-clear-tgt"); await page.click("#pet1-clear-tgt"); await expect(page.locator("#pet1-clear-tgt")).toBeDisabled(); await expect(page.locator("#pet1-msg")).toContainText("跟著目前");
    expect(await shown("tgt")).toBe("18,12,10"); expect(await page.locator("#out-summary").innerText()).not.toContain("尚缺");
    await page.click("#pet1-tgt-grade"); await expect(page.locator("#pet1-tgt-grade-cs-list")).not.toContainText("維持原狀"); await page.keyboard.press("Escape");
    await fill(page, { "pet1-cur-grade": "仙品", "pet1-tgt-grade": "靈品+5" });
    const off = () => page.evaluate(() => [...document.getElementById("pet1-tgt-lv0").options].filter((o) => o.disabled).map((o) => o.value));
    await choose("pet1-tgt-grade", "仙品"); expect(await off()).toEqual(["未啟動", "1", "2", "3", "4", "5", "6", "7", "8", "9", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30"]);
    await choose("pet1-tgt-grade", "靈品"); expect((await off())[0]).toBe("11");
    /* 舊存檔不合法：照舊保留並提示 */
    await fill(page, Object.assign({}, base, { "pet1-cur-grade": "綠" })); await page.reload();
    expect(await lv("cur")).toBe("20,20,20"); await expect(page.locator("#pet1-errors")).toContainText("需修正");
  });

  if (SITE.ns) test("星痕：星數選單往上或往下開都完整看得到、點得到，表格不溢出", async ({ page }) => {
    for (const [w, h] of [[1280, 800], [1280, 460], [900, 460], [720, 460]]) {
      await page.setViewportSize({ width: w, height: h });
      await open(page, SITE.base, "星痕計算機");
      expect(await page.evaluate(() => { const b = document.querySelector(".xh-scroll"); return [b.scrollWidth - b.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth]; })).toEqual([0, 0]);
      for (const place of ["end", "center"]) {
        await page.evaluate((b) => document.getElementById("xh-star-2").scrollIntoView({ block: b }), place);
        await page.click("#xh-star-2");
        const opts = page.locator("#xh-star-2-cs-list .cs-option");
        await expect(opts).toHaveCount(4);
        /* 文字不折行、四項一次看得到不用捲 */
        expect(await page.locator("#xh-star-2-cs-list").evaluate((l) => [l.scrollHeight - l.clientHeight, ...[...l.children].map((o) => o.offsetHeight > 48)]), w + "x" + h + " " + place).toEqual([0, false, false, false, false]);
        const bad = await opts.evaluateAll((l) => l.filter((o) => {
          o.scrollIntoView({ block: "nearest" });
          const r = o.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !(e && (e === o || o.contains(e)));
        }).map((o) => o.textContent));
        expect(bad, w + "x" + h + " " + place).toEqual([]);
        await opts.nth(1).click(); await expect(page.locator("#xh-star-2")).toHaveValue("一星");
      }
    }
  });

  test("刷怪、裝備的分享連結也走分享入口，舊連結照用", async ({ page }) => {
    for (const [dir, id, v, key] of [["刷怪計算機", "in-pearl", "11", "s"], ["裝備計算機", "cur-lv", "66", "e"]]) {
      await open(page, SITE.base, dir); await page.fill("#" + id, v); const link = await share(page);
      expect(decodeURIComponent(link)).toContain(dir + "/分享.html#" + key + "=");
      for (const u of [link, link.replace(encodeURIComponent("分享.html"), "")]) {
        await page.goto("about:blank"); await page.goto(u); await page.waitForURL((x) => !/\.html/.test(x.href) && x.pathname.endsWith("/"));
        if (key === "e") await expect(page.locator("#share-items0 .eq-cell").first()).toContainText("66 → 0"); else await expect(page.locator("#share-body")).toContainText("引魔珠引怪機率11 %");
      }
    }
  });

  test("裝備：沒有仙魔就收起古寶，選了再出現且保留原選擇，結果不變", async ({ page }) => {
    await open(page, SITE.base, "裝備計算機");
    const cur = page.locator("#cur-gubao-field"), tar = page.locator("#tar-gubao-field");
    await expect(cur).toBeHidden(); await expect(tar).toBeHidden();
    await page.click('.xm-btn[data-xianmo=cur][data-value="2"]');
    await expect(cur).toBeVisible(); await expect(tar).toBeHidden();
    await fill(page, { "cur-gubao": "7", "cur-lv": "100", "tar-lv": "110" });
    await page.click('.xm-btn[data-xianmo=cur][data-value="0"]'); await expect(cur).toBeHidden();
    const a = await page.locator("#out-summary").innerText();
    await fill(page, { "cur-gubao": "0" }); expect(await page.locator("#out-summary").innerText()).toBe(a);
    await fill(page, { "cur-gubao": "7" });
    await page.click('.xm-btn[data-xianmo=cur][data-value="1"]');
    await expect(cur).toBeVisible(); await expect(page.locator("#cur-gubao")).toHaveValue("7");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('.xm-btn[data-xianmo=cur][data-value="0"]'); await page.click('.xm-btn[data-xianmo=tar][data-value="1"]');
    expect(await tar.evaluate((e) => e.getBoundingClientRect().left)).toBeGreaterThan(180); /* 目標維持在右邊 */
  });

  const SG = { "in-crit": "5000", "in-critmult": "900", "in-matk": "120", "in-patk": "90", "in-mbase": "10", "in-pbase": "8", "in-pearl": "11" };
  async function fillSg(page) {
    await page.evaluate((v) => { const set = (id, x, ev) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = x; else e.value = x; e.dispatchEvent(new Event(ev, { bubbles: true })); };
      set("in-realm", "大乘", "change"); set("in-map", "二圖", "change"); set("flow-on-體", true, "change"); set("flow-realm-體", "大羅", "change");
      for (const id of Object.keys(v)) set(id, v[id], "input"); }, SG);
    await page.waitForTimeout(500); /* 自動儲存延遲 0.3 秒 */
  }
  const sgIds = ["in-realm", "in-map", "flow-realm-體", ...Object.keys(SG)];
  const autosave = (page) => page.evaluate((k) => localStorage.getItem(k), SITE.ns + "guest:shuaguai.autosave.v1");

  test("刷怪 清空：要按兩次，方案區收合也看得到完成提示，方案不動", async ({ page }) => {
    const errors = await open(page, SITE.base, "刷怪計算機"), blank = await values(page, sgIds);
    await fillSg(page); const filled = await values(page, sgIds), saved = await autosave(page);
    await page.click("#preset-toggle"); await page.fill("#preset-name", "我的方案"); await page.click("#btn-save-preset"); await page.click("#preset-toggle");
    const note = page.locator("#reset-notice");
    await page.click("#btn-reset"); await expect(page.locator("#btn-reset")).toHaveText("確認清空"); await expect(note).toContainText("再按一次");
    expect(await values(page, sgIds)).toEqual(filled); expect(await autosave(page)).toBe(saved);
    await page.click("#preset-toggle"); await expect(page.locator("#btn-reset")).toHaveText("清空設定"); await expect(note).toBeHidden(); await page.click("#preset-toggle");
    await page.click("#btn-reset"); await page.click("#btn-reset");
    expect(await values(page, sgIds)).toEqual(blank); await expect(note).toBeVisible(); await expect(note).toHaveText("已清空目前輸入，方案未變更。");
    await page.fill("#in-pearl", "5"); await expect(note).toBeHidden();
    await page.click("#preset-toggle"); await expect(page.locator(".preset-row", { hasText: "我的方案" })).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test("刷怪 分享：唯讀查看、結果相同、自己的資料不動；確認套用才寫入", async ({ page, context }) => {
    const errors = await open(page, SITE.base, "刷怪計算機");
    await page.click("#btn-share"); await expect(page.locator("#share-banner-text")).toContainText("還沒有填任何設定");
    await fillSg(page); const filled = await values(page, sgIds), url = await share(page);
    const outs = await page.evaluate(() => ["out-hp", "out-resist", "out-crate", "out-m-crit", "out-p-direct", "out-spawn", "out-theory", "out-skill-eff", "out-need-eff", "out-rate", "out-convert", "out-verdict"].map((i) => document.getElementById(i).innerText));
    const names = await page.locator("#skill-list .sname").allInnerTexts(); expect(names.length).toBeGreaterThan(0);
    const other = await context.browser().newContext(), p2 = await other.newPage(); await p2.route("**gstatic.com/**", (r) => r.abort());
    const e2 = await open(p2, SITE.base, "刷怪計算機"); await p2.fill("#in-pearl", "44"); await p2.waitForTimeout(500);
    const mine = await values(p2, sgIds), mineSaved = await autosave(p2);
    const go = async () => { await p2.goto(url); await p2.waitForURL((u) => !/%E5%88%86%E4%BA%AB\.html/.test(u.href) && u.hash.startsWith("#s=")); await expect(p2.locator("#sec-share")).toBeVisible(); };
    await go();
    for (const id of ["#sec-presets", "#main-panel", "#main-yanxi", "#btn-reset", "#btn-share", "#tab-panel"]) await expect(p2.locator(id)).toBeHidden();
    const body = p2.locator("#share-body"), flat = (await body.innerText()).replace(/\s+/g, "");
    for (const x of ["大乘", "二圖", "120億", "11%", "體大羅", ...outs, ...names]) expect(flat).toContain(x.replace(/\s+/g, ""));
    await expect(body.locator("input,select")).toHaveCount(0);
    expect(await p2.evaluate(() => { const l = [...document.querySelectorAll("[id]")].map((e) => e.id); return l.length - new Set(l).size; })).toBe(0);
    await body.locator(".skill").first().click(); await expect(body.locator(".skill").first().locator(".detail")).toBeVisible();
    for (const w of [320, 390, 1280]) { await p2.setViewportSize({ width: w, height: 800 }); expect(await p2.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w); }
    expect(await values(p2, sgIds)).toEqual(mine); expect(await autosave(p2)).toBe(mineSaved);
    await p2.click("#btn-share-close"); await expect(p2.locator("#sec-share")).toBeHidden(); await expect(p2.locator("#main-panel")).toBeVisible(); expect(p2.url()).not.toContain("#s=");
    await p2.fill("#in-gulu", "3"); await p2.waitForTimeout(500); expect((await values(p2, ["in-pearl"]))["in-pearl"]).toBe("44"); await p2.fill("#in-gulu", ""); await p2.waitForTimeout(500);
    await go(); await p2.click("#btn-share-apply"); await expect(p2.locator("#btn-share-apply")).toHaveText("確認套用"); expect(JSON.parse(await autosave(p2))).toEqual(JSON.parse(mineSaved));
    await p2.click("#btn-share-apply"); await expect(p2.locator("#sec-share")).toBeHidden(); expect(await values(p2, sgIds)).toEqual(filled);
    await p2.waitForTimeout(500); await p2.reload(); expect(await values(p2, sgIds)).toEqual(filled);
    for (const bad of ["#s=", "#s=%3Cb%3E", "#s=" + "A".repeat(40)]) { await p2.goto("about:blank"); await open(p2, SITE.base, "刷怪計算機", bad);
      await expect(p2.locator("#share-banner-text")).toContainText("不完整或已損壞"); await expect(p2.locator("#sec-share")).toBeHidden(); expect(await values(p2, sgIds)).toEqual(filled); }
    await p2.goto("about:blank"); await open(p2, SITE.base, "刷怪計算機", "#s=Abc234"); await expect(p2.locator("#share-banner-text")).toContainText("連不到雲端");
    expect([errors, e2]).toEqual([[], []]); await other.close();
  });

  test("刷怪 登入中：短碼分享只看不寫雲端；套用才同步", async ({ page }) => {
    const uid = SITE.ns ? "users-test/uA" : "users/uA", S = SITE.ns ? "testSettings" : "settings";
    const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("__fakeCloud") || "{}"));
    const ready = () => expect.poll(() => page.evaluate(() => [window.__authUid, window.__cloudLocked].join())).toBe("uA,false");
    await fakeCloud(page); await open(page, SITE.base, "刷怪計算機"); await page.evaluate(() => window.__login("uA")); await ready();
    await fillSg(page); const filled = await values(page, sgIds), url = await share(page); expect(url).toMatch(/#s=[A-Za-z0-9]{6}$/);
    await page.fill("#in-pearl", "44"); await expect.poll(async () => ((await db())[uid] || {})[S]?.pearl).toBe(44);
    const before = (await db())[uid];
    await page.goto("about:blank"); await open(page, SITE.base, "刷怪計算機", "#" + url.split("#")[1]); await ready();
    await expect(page.locator("#sec-share")).toBeVisible(); await expect(page.locator("#share-body")).toContainText("大乘");
    await page.waitForTimeout(1500); expect((await db())[uid]).toEqual(before);
    await page.click("#btn-share-apply"); await page.click("#btn-share-apply"); expect(await values(page, sgIds)).toEqual(filled);
    await expect.poll(async () => (await db())[uid][S].pearl).toBe(11);
    await page.goto("about:blank"); await open(page, SITE.base, "刷怪計算機", "#s=zzzz99"); await expect(page.locator("#share-banner-text")).toContainText("不完整或已損壞");
  });

  test("亮暗跟著系統：沒手動選過時全站一致，開著時切換也跟；手動選過以手動為準", async ({ page }) => {
    const bright = () => page.evaluate(() => { const m = getComputedStyle(document.body).color.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300 ? "light" : "dark"; });
    const dirs = ["", ...Object.keys(JUMP).map((d) => encodeURIComponent(d) + "/"), encodeURIComponent("更新日誌") + "/"];
    for (const scheme of ["light", "dark"]) { await page.emulateMedia({ colorScheme: scheme });
      const accents = new Set();
      for (const d of dirs) { await page.goto(SITE.base + d); expect(await bright(), scheme + " " + decodeURIComponent(d)).toBe(scheme);
        accents.add(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())); }
      /* 自己按成暗／亮，配色要和跟著系統的一樣 */
      const other = scheme === "light" ? "dark" : "light"; await page.emulateMedia({ colorScheme: other });
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SITE.ns + "shuaguai.theme.v1", scheme]);
      for (const d of dirs) { await page.goto(SITE.base + d); expect(await bright()).toBe(scheme); accents.add(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())); }
      await page.evaluate((k) => localStorage.removeItem(k), SITE.ns + "shuaguai.theme.v1"); await page.emulateMedia({ colorScheme: scheme });
      expect([...accents]).toEqual([scheme === "light" ? "#5a3f04" : "#d9b45b"]); } /* 每一頁同一套配色 */
    await open(page, SITE.base, "裝備計算機");
    for (const scheme of ["light", "dark", "light"]) { await page.emulateMedia({ colorScheme: scheme }); await expect.poll(bright).toBe(scheme); await expect(page.locator("#btn-theme")).toHaveText(scheme === "light" ? "🌙" : "☀️"); }
    await page.click("#btn-theme"); expect(await bright()).toBe("dark"); await page.emulateMedia({ colorScheme: "dark" }); await page.emulateMedia({ colorScheme: "light" });
    expect(await bright()).toBe("dark"); await page.goto(SITE.base + encodeURIComponent("刷怪計算機") + "/"); expect(await bright()).toBe("dark");
  });

  /* 宇澤 2026-12-28：方塊裡面展開的內容，收合按鈕一律在打開後的最後；收合後畫面留在原處 */
  for (const [dir, head] of [["萬妖果計算機", "#result-details"], ["寵物計算機", "#result-details"], ["裝備計算機", "#result-details"], ["禮包計算機", "#rank details.gp:nth-child(4)"]]) test(dir + "：展開的內容最後有「收合」，按了收起來、標題留在畫面上，之後照樣能再打開", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 }); const errors = await open(page, SITE.base, dir), box = page.locator(head), title = box.locator("summary"), end = box.locator("[data-fold-end]"); await expect(end).toBeHidden();
    for (let k = 0; k < 2; k++) {
      await title.click(); await expect(end).toBeVisible(); await expect(end).toHaveText("收合"); await expect(box.locator("[data-fold-end]")).toHaveCount(1);
      expect(await box.evaluate((d) => { const b = d.querySelector("[data-fold-end]").getBoundingClientRect(); return [...d.querySelectorAll("*")].filter((e) => e.getClientRects().length && !e.hasAttribute("data-fold-end")).every((e) => e.getBoundingClientRect().bottom <= b.top + 0.5); })).toBe(true); /* 真的排在最後 */
      expect((await end.boundingBox()).height).toBeGreaterThanOrEqual(40); await end.scrollIntoViewIfNeeded(); await end.click(); await expect(end).toBeHidden(); await expect(box).not.toHaveAttribute("open", /.*/); await page.waitForTimeout(120);
      const [y, h, bar] = await title.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom, document.getElementById("top-bar").getBoundingClientRect().bottom]; }); expect(y).toBeGreaterThanOrEqual(Math.max(0, bar) - 1); expect(h).toBeLessThanOrEqual(601); await expect(title).toBeFocused();
    }
    await page.reload(); await expect(end).toBeHidden(); expect(errors).toEqual([]);
  });

  test("禮包：篩選與排序、列出全部的按鈕在內容後面；打開畫面不跳，收合後按鈕留在原處", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 }); const errors = await open(page, SITE.base, "禮包計算機"), y = () => page.evaluate(() => window.scrollY), top = (l) => l.evaluate((e) => e.getBoundingClientRect().top);
    for (const [id, body, shut, opened] of [["#btn-filter", "#rank-filter", "篩選與排序 ▼", "收合篩選 ▲"], ["#btn-price-all", "#price", "列出全部 74 種", "只列改過的"]]) {
      const b = page.locator(id); if ((await b.getAttribute("aria-expanded")) === "true") await b.click(); await expect(b).toHaveText(shut); await b.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 300)); await page.waitForTimeout(80);
      const y0 = await y(); await b.click(); await expect(b).toHaveText(opened); await page.waitForTimeout(120); expect(Math.abs((await y()) - y0)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(([i, c]) => document.querySelector(c).getBoundingClientRect().bottom <= document.querySelector(i).getBoundingClientRect().top, [id, body])).toBe(true);
      await b.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 400)); await page.waitForTimeout(80); const t0 = await top(b); await b.click(); await expect(b).toHaveText(shut); await page.waitForTimeout(120); expect(Math.abs((await top(b)) - t0)).toBeLessThanOrEqual(2);
    }
    expect(errors).toEqual([]);
  });

  test("萬妖果：計算結果獨立一張卡，明細和結果對得起來；還沒填顯示「—」", async ({ page }) => {
    await open(page, SITE.base, "萬妖果計算機"); await page.click("#result-details summary");
    const v = (id) => page.locator("#" + id + " .v").allInnerTexts();
    for (const id of ["out-eat", "out-have", "out-after"]) expect(await v(id)).toEqual(["—", "—", "—"]);
    await fill(page, Object.assign({}, CASES["萬妖果計算機"].fill, { "in-count": "5000" })); /* 數量大一點，畫面兩位小數才比得準 */
    const n = (s) => parseFloat(s) * (/億/.test(s) ? 1e8 : /萬/.test(s) ? 1e4 : 1), near = (a, b) => expect(Math.abs(a - b) / b).toBeLessThan(0.01);
    const [eat, have, after] = [await v("out-eat"), await v("out-have"), await v("out-after")];
    expect(eat[0]).toBe(await page.locator("#out-per-fruit").innerText()); expect(eat[1]).toBe("5,000 顆"); near(n(eat[2]), n(eat[0]) * 5000);
    expect(have[0]).toBe("大羅中期"); near(n(have[2]), n(have[1]) * 0.104);
    near(n(eat[2]) / n(have[1]) * 100, parseFloat(await page.locator("#out-gain").innerText()));
    near(n(after[0]), n(have[2]) + n(eat[2])); expect(after.slice(1)).toEqual([await page.locator("#out-reach").innerText(), await page.locator("#out-reach-pct").innerText()]);
  });

  test("寵物：還沒填顯示「—」，填了才顯示足夠或尚缺", async ({ page }) => {
    await open(page, SITE.base, "寵物計算機"); const v = () => page.locator("#out-summary .v").allInnerTexts();
    expect(await v()).toEqual(Array(7).fill("—"));
    await fill(page, { "pet2-cur-grade": "白" }); expect(await v()).toEqual(["—", "足夠", "—", "—", "—", "—", "—"]); /* 白色血脈用不到任何精魄 */
  });

  test("刷怪、萬妖果、星痕：下拉用網站樣式，選了會重新計算並存下來；分頁可用方向鍵", async ({ page }) => {
    for (const [dir, id, pick] of [["刷怪計算機", "in-realm", "大乘"], ["萬妖果計算機", "in-main-realm", "大羅"], ["星痕計算機", "xh-star-1", "二星"]]) {
      const errors = await open(page, SITE.base, dir);
      expect(await page.evaluate(() => [...document.querySelectorAll("main select")].every((x) => x.hasAttribute("data-custom-select")))).toBe(true);
      await page.click("#" + id); await expect(page.locator("#" + id + "-cs-list")).toBeVisible();
      await page.locator("#" + id + "-cs-list .cs-option").filter({ hasText: new RegExp("^" + pick + "$") }).click();
      await expect(page.locator("#" + id)).toHaveValue(pick); await page.waitForTimeout(500);
      await page.reload(); await expect(page.locator("#" + id)).toHaveValue(pick); expect(errors).toEqual([]);
    }
    await open(page, SITE.base, "刷怪計算機"); await page.focus("#tab-panel"); await page.keyboard.press("ArrowRight");
    await expect(page.locator("#tab-yanxi")).toBeFocused(); await expect(page.locator("#main-yanxi")).toBeVisible(); await expect(page.locator("#main-panel")).toBeHidden();
    await page.keyboard.press("Home"); await expect(page.locator("#main-panel")).toBeVisible();
  });

  test("文字對比：亮暗兩版主要文字色在各種底色上都清楚", async ({ page }) => {
    for (const scheme of ["light", "dark"]) { await page.emulateMedia({ colorScheme: scheme });
      for (const d of ["", ...Object.keys(JUMP).map((x) => encodeURIComponent(x) + "/"), encodeURIComponent("更新日誌") + "/"]) {
        await page.goto(SITE.base + d);
        const low = await page.evaluate((light) => {
          const v = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), base = light ? [213, 218, 227] : [17, 24, 50];
          const rgb = (c) => { const e = document.createElement("i"); e.style.color = c; document.body.appendChild(e); const m = getComputedStyle(e).color.match(/[\d.]+/g).map(Number); e.remove(); return m; };
          const over = (c) => { const m = rgb(c), a = m[3] === undefined ? 1 : m[3]; return base.map((b, i) => m[i] * a + b * (1 - a)); };
          const lum = (c) => { const l = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
          const out = [];
          for (const f of ["--ink", "--muted", "--gold", "--accent", "--cur", "--tar"]) for (const b of ["page", "--surface", "--surface-2", "--gold-soft", "--cur-soft", "--tar-soft"]) {
            if (!v(f) || (b !== "page" && !v(b))) continue;
            if ((/soft/.test(b) && f !== "--muted" && f !== "--ink" && b.slice(2, 5) !== f.slice(2, 5))) continue; /* 只比真的會放在一起的 */
            const p = lum(rgb(v(f)).slice(0, 3)), q = lum(b === "page" ? base : over(v(b))), r = (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
            if (r < 6.5) out.push([f, b, r.toFixed(2)]);
          }
          return out;
        }, scheme === "light");
        expect(low, scheme + " " + decodeURIComponent(d)).toEqual([]);
      } }
  });

  test("按鈕旁的提示：五台都在按鈕下面自己一排，按鈕不換排、不變窄", async ({ page }) => {
    for (const w of [360, 1280]) for (const dir of Object.keys(JUMP)) {
      await page.setViewportSize({ width: w, height: 800 }); await page.goto("about:blank"); await open(page, SITE.base, dir);
      const note = page.locator("#reset-notice"), ids = ["btn-share", "btn-own-png", "btn-reset"];
      const box = () => page.evaluate((l) => l.map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width), Math.round(r.top + window.scrollY)]; }), ids);
      const before = await box(), same = async () => { const now = await box(), n = await note.boundingBox(); expect(now.map((x) => x.slice(0, 2)), dir + w).toEqual(before.map((x) => x.slice(0, 2)));
        expect(new Set(now.map((x) => x[2])).size, dir + w + " 按鈕同一排").toBe(new Set(before.map((x) => x[2])).size); expect(n.y, dir + w + " 提示在下面").toBeGreaterThanOrEqual((await page.locator("#btn-reset").boundingBox()).y + 30); };
      await page.click("#btn-reset"); await expect(note).toContainText("再按一次「確認清空」"); await same();
      await page.click("#btn-reset"); await expect(note).toHaveText("已清空目前輸入，方案未變更。"); await same();
      if (dir === "萬妖果計算機") { const top = (id) => page.evaluate((x) => document.getElementById(x).getBoundingClientRect().top + window.scrollY, id); await page.click("#btn-altar-max"); await expect(page.locator("#btn-altar-max")).toBeHidden(); /* 已升滿按不了，收起 */ await expect(page.locator("#altar-msg")).toBeVisible(); expect(await top("altar-msg"), "一鍵升滿的提示仍在化靈台四欄下面").toBeGreaterThan(await top("in-quality") + 30); }
    }
  });

  for (const dir of Object.keys(JUMP)) test(dir + " 按鈕列往下滑固定在最上面：提示跟著看得到，跳轉不被蓋住，存圖帶過去看、關掉回原位", async ({ page }) => {
    for (const [w, h] of [[360, 640], [412, 700], [1280, 600]]) {
      const at = dir + w; await page.setViewportSize({ width: w, height: h }); await page.goto("about:blank"); await open(page, SITE.base, dir); if (dir !== "刷怪計算機" && CASES[dir]) await fill(page, CASES[dir].fill); else if (dir === "刷怪計算機") await fillSg(page);
      const bar = page.locator("#top-bar"), tall = (await bar.boundingBox()).height; await expect(bar).not.toHaveClass(/stuck/);
      await page.evaluate(() => window.scrollTo({ top: 700, behavior: "instant" })); await drawn(page); await expect(bar, at).toHaveClass(/stuck/); const y = await page.evaluate(() => window.scrollY); expect(y, at).toBeGreaterThan(150);
      const b = await bar.boundingBox(); expect(Math.abs(b.y), at).toBeLessThan(1); expect(Math.abs(b.height - tall), at + " 固定時高度不跳").toBeLessThan(2); expect(b.height, at).toBeLessThan(125);
      const hit = await page.evaluate(() => ["btn-share", "btn-own-png", "btn-reset"].map((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + 3, r.top + r.height / 2) === e && r.left >= 0 && r.right <= window.innerWidth; }));
      expect(hit, at + " 按鈕沒被目錄鈕或卡片蓋住").toEqual([true, true, true]); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), at).toBe(true);
      await page.click("#btn-reset"); const note = page.locator("#reset-notice"); await expect(note).toBeInViewport(); expect((await note.boundingBox()).x, at).toBeGreaterThanOrEqual(w < 900 ? 56 : 0);
      if (dir === "裝備計算機") await page.click("#btn-share"); else await share(page); /* 裝備這裡沒填，會提示先填 */
      await expect(page.locator("#share-banner")).toBeInViewport(); await expect(note).toBeHidden(); /* 改按別的就取消清空 */
      if (dir !== "裝備計算機") { await page.click("#share-banner-close"); await page.waitForTimeout(150); const from = await page.evaluate(() => window.scrollY);
        const r = await page.locator("#btn-own-png").boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); /* 用座標點：page.click 會先自己捲動固定列 */
        await expect(page.locator("#top-bar .cancel-key")).toBeInViewport(); await expect(page.locator("#top-bar .png-note")).toBeInViewport(); expect(await page.evaluate(() => document.getElementById("own-png").getBoundingClientRect().top - document.getElementById("top-bar").getBoundingClientRect().bottom), at + " 圖沒被固定列蓋住").toBeGreaterThanOrEqual(-1); await page.click("#top-bar .cancel-key"); await expect(page.locator("#own-png")).toBeHidden(); await page.waitForTimeout(150); expect(Math.abs((await page.evaluate(() => window.scrollY)) - from), at + " 關掉回原位").toBeLessThan(3); }
      if (w < 720) { await page.click("#jump-btn"); await page.locator("#jump-menu button").nth(1).click(); await page.waitForTimeout(700); const gap = await page.evaluate(() => { const id = document.querySelectorAll("#jump-menu button")[1].getAttribute("data-jump"), t = document.getElementById(id).getBoundingClientRect().top; return t - document.getElementById("top-bar").getBoundingClientRect().bottom; }); expect(gap, at + " 跳轉不被蓋住").toBeGreaterThanOrEqual(0); }
    }
  });

  /* 宇澤 2026-12-24：改名畫面與上方按鈕列「沒有統一」 */
  /* 每台各自和第一台比，五台就全部相同；一個測試跑五台在慢的 Safari 機器會超過 30 秒，所以拆開，檢查內容不變 */
  for (const w of [360, 411, 1280]) for (const other of Object.keys(JUMP).slice(1)) test("改名畫面與上方按鈕列（寬 " + w + "，" + other + "）：五台排法、寬度相同；改名時只留名稱、確認改名、取消，改完按鈕回來", async ({ page }) => {
      const seen = [];
      for (const dir of [Object.keys(JUMP)[0], other]) {
        await page.setViewportSize({ width: w, height: 800 }); await page.goto("about:blank"); await open(page, SITE.base, dir);
        if (!(await page.locator("#preset-name").isVisible())) await page.click("#preset-toggle");
        const row = page.locator(".preset-row").first(), shown = () => row.locator("button:visible").allTextContents();
        if (!(await row.count())) { await page.fill("#preset-name", "甲"); await page.click("#btn-save-preset"); }
        expect(await shown(), dir + w).toEqual(["載入", "儲存", "改名", "刪除"]); await page.mouse.move(0, 0);
        const normal = () => row.locator("button").evaluateAll((l) => l.map((e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.borderTopColor, c.borderRadius, c.paddingTop, e.offsetHeight].join("|"); }));
        seen.normal = seen.normal || (await normal()); await expect.poll(normal, dir + w).toEqual(seen.normal);
        await row.getByRole("button", { name: /^改名/ }).click(); await expect(row.locator("input")).toBeFocused();
        expect(await shown(), dir + w).toEqual(["確認改名", "取消"]); await expect(row.locator(".pname, .pmeta, .ptime").filter({ visible: true })).toHaveCount(0);
        await page.mouse.move(0, 0); await page.waitForTimeout(300); seen.push([dir, await page.evaluate((phone) => { const r = (e) => { const b = e.getBoundingClientRect(); const c = getComputedStyle(e); return [b.x, b.width, b.height].map(Math.round).join("/") + "/" + [c.color, c.backgroundColor, c.borderTopColor, c.borderRadius].join("|"); };
          const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetWidth).map(r); return { row: q(".preset-row input, .preset-row button"), top: phone ? q("#top-bar .reset") : [], over: document.documentElement.scrollWidth > window.innerWidth }; }, w < 720)]);
        await row.locator("input").fill("乙"); await row.getByRole("button", { name: /^確認改名/ }).click();
        await expect(row.locator(".pname")).toContainText("乙"); expect(await shown(), dir + w).toEqual(["載入", "儲存", "改名", "刪除"]);
        await row.getByRole("button", { name: /^改名/ }).click(); await row.getByRole("button", { name: /^取消/ }).click(); expect(await shown(), dir + w).toEqual(["載入", "儲存", "改名", "刪除"]);
      }
      expect(seen[0][1].over).toBe(false); if (w < 720) expect(new Set(seen[0][1].top.map((x) => x.split("/")[1])).size).toBeLessThanOrEqual(2);
      expect(seen.length).toBe(2);
      for (const [dir, v] of seen) expect(v, dir + w).toEqual(seen[0][1]);
  });
  test("按鈕提示：五台與首頁的字型、大小、粗細、顏色全部相同；失敗訊息是紅色；亮暗都夠清楚", async ({ page }) => {
    const L = [".reset-row .notice", ".share-actions .notice", ".pet-actions .notice", "#share-banner-text", ".png-head .hint", ".preset-notice", "#preset-notice", "#notice", "#preset-error", ".menu-order-status", ".pr-conv-note", "#pr-note"];
    const lum = (c) => { const v = c.match(/\d+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    for (const scheme of ["light", "dark"]) { const seen = new Set(); let total = 0, err = "";
      await page.emulateMedia({ colorScheme: scheme });
      for (const dir of [...Object.keys(JUMP), ""]) { await page.goto("about:blank"); if (dir) await open(page, SITE.base, dir); else await page.goto(SITE.base);
        const got = await page.evaluate((l) => { const f = (e) => { const g = getComputedStyle(e); return [g.fontSize, g.fontWeight, g.fontStyle, g.color, g.fontFamily].join("|"); }, all = [...document.querySelectorAll(l.join(","))].filter((e) => !e.classList.contains("kind-error"));
          const n = document.querySelector("#preset-notice"); let bad = ""; if (n) { const keep = n.className; n.className = "kind-error"; bad = getComputedStyle(n).color; n.className = keep; for (const k of ["success", "warning", "info"]) { n.className = "kind-" + k; all.push(n); } } const r = all.map(f); if (n) { for (const k of ["success", "warning", "info"]) { n.className = "kind-" + k; r.push(f(n)); } n.className = ""; } return [r, bad]; }, L);
        got[0].forEach((x) => seen.add(x)); total += got[0].length; if (got[1]) err = got[1]; }
      expect([...seen], scheme).toHaveLength(1); expect(total).toBeGreaterThan(25); const color = [...seen][0].split("|")[3]; expect(err).not.toBe(color);
      const bg = scheme === "light" ? "rgb(228, 233, 245)" : "rgb(27, 33, 66)"; for (const c of [color, err]) { const a = lum(c), b = lum(bg); expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), scheme + c).toBeGreaterThan(6); } }
  });

  test("萬妖果化靈台一鍵升滿：品質紅、三項等級 30、其他欄位不動、結果和手動選一樣、重新整理還在", async ({ page }) => {
    const errors = await open(page, SITE.base, "萬妖果計算機"), L = ["in-quality", "in-lv-exp", "in-lv-qual", "in-lv-surge"], OUT = CASES["萬妖果計算機"].outs, btn = page.locator("#btn-altar-max"), msg = page.locator("#altar-msg");
    const rest = ["in-main-realm", "in-calc-realm", "in-stage", "in-progress", "in-top", "in-count"], out = () => page.evaluate((l) => l.map((id) => document.getElementById(id).textContent), OUT);
    await fill(page, { ...CASES["萬妖果計算機"].fill, "in-quality": "金" }); const before = await values(page, rest), low = await out();
    await expect(btn).toBeEnabled(); await btn.click(); expect(Object.values(await values(page, L))).toEqual(["紅", "30", "30", "30"]); expect(await values(page, rest)).toEqual(before);
    await expect(msg).toHaveText("已升滿：品質紅，三項等級都是 30。"); await expect(btn).toBeDisabled(); const max = await out(); expect(max).not.toEqual(low); expect(max.join()).not.toContain("—");
    await page.click("#in-lv-surge"); await expect(page.locator("#sec-altar .cs-option[aria-selected=true]:visible")).toHaveText("30"); await page.keyboard.press("Escape"); /* 打開選單也停在 30 */
    await page.reload(); expect(Object.values(await values(page, L))).toEqual(["紅", "30", "30", "30"]); expect(await out()).toEqual(max); await expect(btn).toBeDisabled();
    await fill(page, { "in-lv-qual": "29" }); await expect(btn).toBeEnabled(); await expect(msg).toHaveText(""); expect(await out()).not.toEqual(max);
    await fill(page, { "in-lv-qual": "30" }); await expect(btn).toBeDisabled(); await fill(page, { "in-quality": "金" }); await expect(btn).toBeEnabled(); expect(await out()).not.toEqual(max); await fill(page, { "in-quality": "紅" }); expect(await out()).toEqual(max); expect(errors).toEqual([]); /* 和手動選到 30 相同 */
  });

  test("存成圖片預覽後：改欄位、按取消、按別的按鈕都取消，下一次重新預覽新內容；分享畫面短螢幕看得到按鈕和圖", async ({ page }) => {
    let files = 0; page.on("download", () => { files++; });
    await open(page, SITE.base, "萬妖果計算機"); await fill(page, CASES["萬妖果計算機"].fill);
    const btn = page.locator("#btn-own-png"), out = page.locator("#own-png"), src = () => page.locator("#own-png img").getAttribute("src");
    const preview = async () => { await btn.click(); await expect(btn).toHaveText("確認儲存"); await expect(out).toBeVisible(); return src(); };
    const first = await preview(); await page.fill("#in-count", "99");
    /* 按下瞬間來的 change 不能換掉按鈕文字，否則 Safari 會吃掉點擊 */
    expect(await page.evaluate(() => { const b = document.getElementById("btn-own-png"), node = b.firstChild; document.getElementById("in-count").dispatchEvent(new Event("change", { bubbles: true })); return b.firstChild === node; })).toBe(true); await expect(out).toBeHidden(); await expect(btn).toHaveText("存成圖片");
    expect(await preview()).not.toBe(first);
    await page.evaluate(() => { for (const t of ["input", "change"]) document.getElementById("in-count").dispatchEvent(new Event(t, { bubbles: true })); }); await expect(out).toBeVisible(); await expect(btn).toHaveText("確認儲存"); /* 值沒變的事件不收預覽 */
    await page.click("#top-bar .cancel-key"); await expect(btn).toHaveText("存成圖片");
    await preview(); await page.click("#btn-reset"); await expect(out).toBeHidden(); await expect(btn).toHaveText("存成圖片"); expect(files).toBe(0);
    await page.setViewportSize({ width: 360, height: 520 }); const code = (await share(page)).split("#")[1]; await page.goto("about:blank"); await open(page, SITE.base, "萬妖果計算機", "#" + code);
    await page.click("#btn-share-png"); await expect(page.locator("#btn-share-png")).toHaveText("確認儲存"); await expect(page.locator("#btn-share-png")).toBeInViewport(); await expect(page.locator("#share-png img")).toBeInViewport(); expect(files).toBe(0);
  });

  test("存成圖片：瀏覽器一直沒回報字型載好、也不回應非同步轉圖，都不會卡住", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(document, "fonts", { configurable: true, value: { ready: new Promise(() => {}) } }));
    await page.addInitScript(() => { window.HTMLCanvasElement.prototype.toBlob = () => {}; });
    await open(page, SITE.base, "萬妖果計算機"); await fill(page, CASES["萬妖果計算機"].fill);
    await savePng(page, "own-png");
  });

  test("圖片版面：沒填的不列、整段沒填連標題也不留、字不超出框；存完畫面還原", async ({ page }) => {
    await open(page, SITE.base, "寵物計算機");
    const spy = () => page.evaluate(() => { const p = window.CanvasRenderingContext2D.prototype, go = p.fillRect; p.fillRect = function () { if (!window.__shot) { const sec = document.getElementById("sec-share"), seen = (x) => x.offsetHeight > 0;
      window.__shot = { width: sec.offsetWidth, heads: [...sec.querySelectorAll("h3")].filter(seen).map((x) => x.textContent), stats: [...sec.querySelectorAll(".stat")].filter(seen).map((x) => x.textContent),
        over: [...sec.querySelectorAll(".stat,.share-item,.share-item p,.skill,.skill .title,.eq-cell,.share-line,.thr")].filter((x) => seen(x) && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) }; } return go.apply(this, arguments); }; });
    const shot = async () => { await spy(); await page.click("#btn-own-png"); await expect(page.locator("#own-png img")).toBeVisible(); return page.evaluate(() => window.__shot); };
    await fill(page, { "pet1-cur-grade": "紫+1", "pet1-tgt-grade": await page.locator("#pet1-tgt-grade option").last().getAttribute("value"), "pet2-cur-grade": "白" }); await page.setViewportSize({ width: 360, height: 700 });
    let s = await shot(); expect(s.width).toBe(480); expect(s.over).toEqual([]); expect(s.stats.length).toBe(6); expect(s.stats.join()).not.toContain("—"); /* 靈獸三沒用，不列 */
    await open(page, SITE.base, "刷怪計算機"); await fillSg(page); await page.evaluate(() => window.scrollTo(0, 0)); s = await shot();
    expect(s.width).toBe(480); expect(s.over).toEqual([]); expect(s.stats.join()).not.toMatch(/未填|不開|關閉|—/); expect(s.heads).toContain("刷怪神通排行"); expect(s.heads).not.toContain("研習倍率");
    expect(await page.evaluate(() => [document.querySelectorAll(".png-mode,.png-skip,.png-thirds").length, document.documentElement.scrollWidth <= window.innerWidth])).toEqual([0, true]);
  });

  /* 圖裡真的有字：數文字色與底色的明暗轉換（整張空白會是 0）。Safari 核心的 decode() 偶爾提早回報完成，
     當下畫出來是空的、半秒內就正常（檔案本身完整，2026-12-24 重複 400 多次確認），所以呼叫端用 poll 等它顯示好 */
  const strokes = (page, id) => page.evaluate(async (id) => { const im = document.querySelector("#" + id + " img"); await im.decode(); const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0, was = null; for (let k = 0; k < d.length; k += 4) { const on = d[k] + d[k + 1] + d[k + 2] > 380; if (was !== null && on !== was) n++; was = on; } return n; }, id);
  for (const [i, dir] of Object.keys(JUMP).entries()) {
    test(dir + " 自己的方案存成圖片：和分享畫面同一張，不動資料、不留在分享畫面", async ({ page }) => {
      await page.emulateMedia({ colorScheme: i % 2 ? "dark" : "light" }); await page.setViewportSize({ width: i % 2 ? 1280 : 390, height: 800 });
      await page.goto("about:blank"); const errors = await open(page, SITE.base, dir); await page.evaluate(() => localStorage.clear()); await page.reload();
      await page.click("#btn-own-png"); await expect(page.locator("#share-banner")).toContainText("填好再存圖"); await expect(page.locator("#own-png")).toBeHidden(); await page.click("#share-banner-close");
      if (dir === "刷怪計算機") await fillSg(page);
      else if (dir === "裝備計算機") { await page.goto("about:blank"); await open(page, SITE.base, dir, "#e=4-4-179-7-1-5-4-200-0-2_0cl199_3ts1"); await page.click("#btn-share-apply"); await page.click("#btn-share-apply"); await page.click("#share-banner-close"); }
      else await fill(page, CASES[dir].fill);
      await page.waitForTimeout(900);
      const all = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), before = await all(), main = () => page.locator("main").innerText(), text = await main();
      await page.evaluate(() => { const go = window.HTMLAnchorElement.prototype.click; window.HTMLAnchorElement.prototype.click = function () { window.__saved = this.download; return go.call(this); }; });
      await page.evaluate(() => { const p = window.CanvasRenderingContext2D.prototype, go = p.fillText; window.__marks = []; p.fillText = function (t) { if (t === "一念逍遙計算機") window.__marks.push(this.globalAlpha); return go.apply(this, arguments); }; });
      const drawn = () => page.evaluate(() => { const p = window.CanvasRenderingContext2D.prototype, go = p.fillText, box = p.stroke; window.__drawn = []; p.fillText = function (t, x, y) { window.__drawn.push([t, x, y, this.font, String(this.fillStyle)]); return go.apply(this, arguments); }; p.stroke = function () { window.__drawn.push(["框", this.lineWidth, 0, "", String(this.strokeStyle)]); return box.apply(this, arguments); }; });
      const size = (id) => page.locator("#" + id + " img").evaluate((e) => [e.naturalWidth, e.naturalHeight]); await drawn();
      await savePng(page, "own-png");
      const marks = await page.evaluate(() => window.__marks); expect(marks.length).toBeGreaterThan(5); expect(Math.max(...marks)).toBeLessThan(0.2); /* 有浮水印，而且夠淡 */
      expect(await page.evaluate(() => window.__saved)).toMatch(new RegExp("^" + dir + "_我的設定_\\d{8}-\\d{4}\\.png$"));
      const mine = await page.evaluate(() => window.__drawn), mySize = await size("own-png"); await expect.poll(() => strokes(page, "own-png"), { timeout: 5000 }).toBeGreaterThan(3000);
      await expect(page.locator("#sec-share")).toBeHidden(); expect(await page.evaluate(() => document.body.classList.contains("share-view"))).toBe(false);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.click("#top-bar .cancel-key"); await expect(page.locator("#own-png")).toBeHidden(); await expect(page.locator("#top-bar .png-note")).toBeHidden(); await expect(page.locator("#top-bar .cancel-key")).toHaveCount(0); await expect(page.locator("#btn-own-png")).toBeFocused(); /* 關閉圖片後可以再存 */
      await savePng(page, "own-png");
      const code = (await share(page)).split("#")[1]; await expect(page.locator("#own-png")).toBeHidden(); /* 按了別的按鈕，舊圖收起 */
      await page.click("#share-banner-close"); expect(await main()).toBe(text); expect(await all()).toBe(before);
      await page.goto("about:blank"); await open(page, SITE.base, dir, "#" + code); await expect(page.locator("#sec-share")).toBeVisible(); await drawn();
      await savePng(page, "share-png");
      /* 兩張圖要一樣：同尺寸，畫上去的每個字、每個框、順序、字型、顏色都相同，位置差不到 1 點（比程式畫了什麼，不受瀏覽器反鋸齒影響） */
      await expect(page.locator("#share-png img")).toHaveJSProperty("complete", true);
      const other = await page.evaluate(() => window.__drawn), look = (l) => l.map((x) => [x[0], x[3], x[4]]); expect(mine.length).toBeGreaterThan(50); expect(await size("share-png")).toEqual(mySize);
      expect(look(other)).toEqual(look(mine)); expect(Math.max(...mine.map((x, k) => Math.max(Math.abs(x[1] - other[k][1]), Math.abs(x[2] - other[k][2]))))).toBeLessThan(1);
      await page.click("#sec-share .cancel-key"); await expect(page.locator("#share-png")).toBeHidden(); await expect(page.locator("#sec-share")).toBeVisible(); expect(errors).toEqual([]);
    });
  }

  test("分享畫面存成圖片：五台都能存，檔名正確、有內容、不動資料；按鈕不進圖", async ({ page }) => {
    const codes = Object.assign(Object.fromEntries(Object.entries(CASES).map(([d, c]) => [d, "#e=" + c.code])), { 裝備計算機: "#e=4-4-179-7-1-5-4-200-0-2_0cl199_3ts1" });
    await open(page, SITE.base, "刷怪計算機"); await fillSg(page); codes["刷怪計算機"] = "#" + (await share(page)).split("#")[1]; await page.evaluate(() => localStorage.clear());
    for (const [i, dir] of Object.keys(JUMP).entries()) {
      await page.emulateMedia({ colorScheme: i % 2 ? "dark" : "light" }); await page.setViewportSize({ width: i % 2 ? 390 : 1280, height: 800 });
      await page.goto("about:blank"); const errors = await open(page, SITE.base, dir, codes[dir]); await expect(page.locator("#sec-share")).toBeVisible();
      const all = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), before = await all();
      const html = await page.locator("#share-body, #share-main").first().innerHTML();
      /* 直接記下程式給的檔名：沒設中文語系的測試機，瀏覽器會把中文檔名改成 download */
      await page.evaluate(() => { const go = window.HTMLAnchorElement.prototype.click; window.HTMLAnchorElement.prototype.click = function () { window.__saved = this.download; return go.call(this); }; });
      const file = await savePng(page, "share-png");
      expect(await page.evaluate(() => window.__saved)).toMatch(new RegExp("^" + dir + "_分享設定_\\d{8}-\\d{4}\\.png$"));
      const buf = require("fs").readFileSync(await file.path());
      expect(buf.subarray(1, 4).toString()).toBe("PNG"); expect(buf.readUInt32BE(16)).toBe(1008); expect(buf.readUInt32BE(20)).toBeLessThan(1008 * 2.4); /* 手機、電腦同寬；最長的刷怪也不超過寬的 2.4 倍 */
      await expect(page.locator("#sec-share .png-note")).toContainText("已存到"); await expect(page.locator("#share-png img")).toBeVisible();
      await expect.poll(() => strokes(page, "share-png"), { timeout: 5000 }).toBeGreaterThan(3000);
      expect(await page.locator("#sec-share").getAttribute("class")).toBe("card"); await expect(page.locator("#btn-share-apply")).toBeVisible();
      expect(await page.locator("#share-body, #share-main").first().innerHTML()).toBe(html); expect(await all()).toBe(before);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.click("#btn-share-close"); await expect(page.locator("#share-png")).toBeHidden(); expect(errors).toEqual([]);
    }
  });

  test("寵物：不能選的等級不列出來；目前與目標都一樣，分享碼不受影響", async ({ page }) => {
    await open(page, SITE.base, "寵物計算機");
    const choose = (id, v) => page.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); }, [id, v]);
    const list = async (id) => { await page.click("#" + id); const o = page.locator("#" + id + "-cs-list .cs-option"); await expect(o.first()).toBeVisible(); const t = await o.allTextContents(); expect(await page.locator("#" + id + "-cs-list .cs-option.disabled").count()).toBe(0); await page.keyboard.press("Escape"); return t.map((x) => x.trim()); };
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
    if (await page.locator("#pet1-body").isHidden()) await page.click("#pet1-toggle");
    await choose("pet1-cur-grade", "仙品");
    for (const g of ["cur", "tgt"]) for (const j of [0, 1, 2]) expect(await list("pet1-" + g + "-lv" + j)).toEqual(range(10, 20));
    await choose("pet1-cur-grade", "靈品"); expect(await list("pet1-cur-lv0")).toEqual(["未啟動", ...range(1, 10)]);
    await choose("pet1-tgt-grade", "仙品+2"); expect(await list("pet1-tgt-lv0")).toEqual(range(10, 30)); expect(await list("pet1-cur-lv0")).toEqual(["未啟動", ...range(1, 10)]);
    /* 仙品+2：化形全部達 20 才出現 21 以上，並有提示 */
    await choose("pet1-cur-grade", "仙品+2"); expect(await list("pet1-cur-lv0")).toEqual(range(10, 20)); await expect(page.locator("#hint-pet1")).toContainText("才能選 21 以上");
    for (const j of [0, 1, 2]) await choose("pet1-cur-lv" + j, "20");
    expect(await list("pet1-cur-lv0")).toEqual(range(10, 30)); await expect(page.locator("#hint-pet1")).not.toContainText("才能選 21 以上");
    await page.click("#pet1-cur-lv0"); await page.locator("#pet1-cur-lv0-cs-list .cs-option").filter({ hasText: /^25$/ }).click(); await expect(page.locator("#pet1-cur-lv0")).toHaveValue("25");
    expect(await list("pet1-cur-lv1")).toEqual(range(20, 30)); /* 有一靈超過 20，其他不能低於 20 */
    /* 選項藏起來時重新整理再分享，編號仍以完整清單為準 */
    await page.reload(); const code = (await share(page)).split("#e=")[1]; expect(code.split("_").slice(1, 5)).toEqual(["18", "25", "20", "20"]);
    await page.evaluate(() => localStorage.clear()); await page.goto("about:blank"); await open(page, SITE.base, "寵物計算機", "#e=" + code);
    await page.click("#btn-share-apply"); await page.click("#btn-share-apply"); expect(Object.values(await values(page, ["pet1-cur-grade", "pet1-cur-lv0", "pet1-cur-lv1", "pet1-tgt-grade"]))).toEqual(["仙品+2", "25", "20", "仙品+2"]);
  });
});

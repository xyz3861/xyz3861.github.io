// 五台共用畫面（shared/calc-ui.js）的實際操作：兩站 × 五台走同一套檢查。
"use strict";
const { test, expect } = require("@playwright/test");
require("./isolate-online").isolateOnline(test);
/* WebKit 剛啟動的第一頁偶爾數秒不畫畫面（連 scroll 事件都不發，12-28 實測 180 次出現 6 次），先等它畫出下一格再檢查 */
const drawn = (page) => page.evaluate(() => new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => done()))));
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL_BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(BASE) ? new URL("../", BASE).href : BASE;
/* ns 儲存鍵開頭、field 一個可填的欄位、other 另一個值、stateKey 目前輸入的儲存鍵 */
const CALCS = {
  "刷怪計算機": { ns: "shuaguai", field: "in-pearl", a: "5", b: "7", stateKey: "autosave" },
  "萬妖果計算機": { ns: "wanyaoguo", field: "in-count", a: "5", b: "7", stateKey: "state" },
  "星痕計算機": { ns: "xinghen", field: "xh-attr-0", a: "5", b: "7", stateKey: "state" },
  "寵物計算機": { ns: "chongwu", field: "pet1-cur-grade", a: "紫", b: "靈品", stateKey: "state" },
  "裝備計算機": { ns: "zhuangbei", field: "cur-lv", a: "5", b: "7", stateKey: "state" },
};
for (const SITE of [{ name: "測試版", base: BASE, pre: "test:guest:" }, { name: "正式版", base: FORMAL_BASE, pre: "guest:" }]) test.describe(SITE.name, () => {
  const setField = (page, c, v) => page.evaluate(([id, x]) => { const e = document.getElementById(id); e.value = x; ["input", "change"].forEach((t) => e.dispatchEvent(new Event(t, { bubbles: true }))); }, [c.field, v]);
  const field = (page, c) => page.evaluate((id) => document.getElementById(id).value, c.field);
  const row = (page, name) => page.locator(".preset-row", { has: page.locator(".pname", { hasText: name }) });
  const press = (page, name, word) => row(page, name).getByRole("button", { name: new RegExp("^" + word) }).click();
  const note = (page) => page.locator("#preset-notice");
  /* 方案相關的儲存內容（不含目前輸入與更新時間） */
  const keys = (page, c) => page.evaluate((p) => ["presets", "presetsBackup", "deletedPresets", "activePresetId", "baselineState"].map((k) => localStorage.getItem(p + "." + k + ".v1")), SITE.pre + c.ns);
  async function open(page, dir) {
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));

    await page.addInitScript(() => { const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (window.__failKey && new RegExp("\\." + window.__failKey + "\\.v1$").test(k)) throw new window.DOMException("quota", "QuotaExceededError"); return set.call(this, k, v); }; });
    await page.goto(SITE.base + encodeURIComponent(dir) + "/");
    if (!(await page.locator("#preset-name").isVisible())) await page.click("#preset-toggle");
    return errors;
  }
  const save = async (page, name) => { await page.fill("#preset-name", name); await page.click("#btn-save-preset"); };

  for (const [dir, c] of Object.entries(CALCS)) {
    test(dir + "：任何一步寫入失敗都完整還原、不顯示成功，之後照常可用", async ({ page }) => {
      const errors = await open(page, dir);
      await setField(page, c, c.a); await save(page, "甲"); await expect(note(page)).toHaveText("已儲存方案「甲」。");
      await setField(page, c, c.b); await save(page, "乙"); await expect(row(page, "乙")).toHaveClass(/current/);
      const before = await keys(page, c);
      const fail = (k) => page.evaluate((x) => { window.__failKey = x; }, k);
      const bad = async (what) => { await expect(note(page), what).toContainText("本機儲存失敗"); await expect(note(page)).toHaveClass(/kind-error/); expect(await keys(page, c), what).toEqual(before); await fail(""); };
      for (const k of ["presets", "presetsBackup", "deletedPresets", "activePresetId", "baselineState"]) {
        await fail(k); await save(page, "丙"); await bad("新增 " + k); await expect(page.locator("#preset-name")).toHaveValue("丙"); await expect(page.locator(".preset-row")).toHaveCount(2); await page.fill("#preset-name", "");
      }
      await press(page, "乙", "以目前設定儲存"); await fail("presets"); await press(page, "乙", "確認以目前設定儲存"); await bad("覆蓋");
      await press(page, "甲", "刪除"); await fail("deletedPresets"); await press(page, "甲", "確認刪除"); await bad("刪除"); await expect(page.locator(".preset-row")).toHaveCount(2);
      await press(page, "甲", "載入"); await fail("baselineState"); await press(page, "甲", "確認載入"); await bad("載入"); expect(await field(page, c)).toBe(c.b);
      await press(page, "甲", "改名"); await page.fill("input.rename", "丁"); await fail("presets"); await page.getByRole("button", { name: "確認改名" }).click(); await bad("改名"); await expect(page.locator("input.rename")).toHaveValue("丁");
      /* 恢復後同一個畫面直接再做，用的是還原後的資料 */
      await page.getByRole("button", { name: "確認改名" }).click(); await expect(note(page)).toHaveText("已改名為「丁」。");
      await press(page, "丁", "載入"); await press(page, "丁", "確認載入"); await expect(note(page)).toHaveText("已載入方案「丁」。"); expect(await field(page, c)).toBe(c.a);
      await press(page, "乙", "刪除"); await press(page, "乙", "確認刪除"); await expect(page.locator(".preset-row")).toHaveCount(1);
      await page.reload(); await expect(page.locator(".preset-row")).toHaveCount(1); expect(await field(page, c)).toBe(c.a);
      expect(errors).toEqual([]);
    });

    test(dir + "：同名要按兩次才取代；切換方案前先提醒並存好；Esc、別的按鈕、改欄位會取消清空", async ({ page }) => {
      await open(page, dir);
      await setField(page, c, c.a); await save(page, "甲"); await save(page, "乙"); await setField(page, c, c.b);
      const old = (await keys(page, c))[0];
      await save(page, "甲"); await expect(note(page)).toContainText("已有同名方案"); expect((await keys(page, c))[0]).toBe(old);
      await press(page, "甲", "載入"); await expect(note(page)).toContainText("還未儲存到方案「乙」");
      await press(page, "甲", "載入"); await expect(note(page)).toContainText("已先儲存到目前方案");
      await press(page, "甲", "確認載入"); expect(await field(page, c)).toBe(c.a);
      await press(page, "乙", "載入"); await press(page, "乙", "確認載入"); expect(await field(page, c)).toBe(c.b); /* 剛剛的更動真的存進乙 */
      await save(page, "甲"); await page.click("#btn-save-preset"); await expect(note(page)).toHaveText("已儲存方案「甲」。"); await expect(page.locator(".preset-row")).toHaveCount(2);
      const reset = page.locator("#btn-reset"), presets = (await keys(page, c))[0];
      await reset.click(); await expect(reset).toHaveText("確認清空"); await reset.press("Escape"); await expect(reset).toHaveText("清空設定"); await expect(page.locator("#reset-notice")).toBeHidden();
      await reset.click(); await page.click("#preset-toggle"); await expect(reset).toHaveText("清空設定"); await page.click("#preset-toggle");
      await reset.click(); await setField(page, c, c.a); await expect(reset).toHaveText("清空設定"); expect(await field(page, c)).toBe(c.a);
      await reset.click(); await expect(page.locator("#reset-notice")).toContainText("目前" + dir + "輸入將回到空白"); await reset.click();
      await expect(page.locator("#reset-notice")).toHaveText("已清空目前輸入，方案未變更。"); expect(await field(page, c)).not.toBe(c.a);
      expect((await keys(page, c))[0]).toBe(presets); await expect(page.locator(".preset-row.current")).toHaveCount(0);
    });

    test(dir + "：正在改名時雲端把它改名或刪除，草稿保留並提醒，確認後照自己的", async ({ page }) => {
      await open(page, dir); await setField(page, c, c.a); await save(page, "甲");
      const merge = (list, deleted) => page.evaluate(([l, d, f]) => { const s = ["__wyPresets", "__xhPresets", "__cwPresets", "__zbPresets"].map((k) => window[k]).filter(Boolean)[0];
        if (s) { s.merge(l, l, d); return; }
        const b = window.__shuaguaiSyncBridge, now = b.getData(); b.applyRemote({ [f[0]]: now.settings, [f[1]]: l, [f[2]]: d }, Date.now()); },
      [list, deleted, SITE.pre.startsWith("test") ? ["testSettings", "testPresets", "testDeletedPresets"] : ["settings", "presets", "deletedPresets"]]);
      const me = JSON.parse((await keys(page, c))[0])[0], ok = page.getByRole("button", { name: "確認改名" });
      await press(page, "甲", "改名"); await page.fill("input.rename", "我的"); await merge([{ ...me, name: "別台改的", updated_at: me.updated_at + 1000 }], []);
      await expect(note(page)).toContainText("名稱已在雲端改為「別台改的」"); await expect(page.locator("input.rename")).toHaveValue("我的");
      await ok.click(); await expect(note(page)).toContainText("已在雲端被修改"); await ok.click(); await expect(row(page, "我的")).toHaveCount(1);
      await press(page, "我的", "改名"); await page.fill("input.rename", "救回來"); await merge([], [{ id: me.id, at: Date.now() }]);
      await expect(note(page)).toContainText("已在雲端被刪除"); await page.waitForTimeout(5);
      await ok.click(); await expect(note(page)).toContainText("重新建立"); await ok.click(); await expect(row(page, "救回來")).toHaveCount(1);
      await page.reload(); await expect(row(page, "救回來")).toHaveCount(1);
    });
  }

  test("刷怪：沒有自動儲存狀態行；自動儲存失敗才提醒，恢復後提醒消失", async ({ page }) => {
    await open(page, "刷怪計算機"); await page.fill("#in-pearl", "5"); await page.waitForTimeout(500);
    await expect(page.locator("#sec-presets")).not.toContainText(/已自動儲存|已載入上次|自動儲存中/);
    await page.evaluate(() => { window.__failKey = "autosave"; }); await page.fill("#in-pearl", "6"); await expect(note(page)).toContainText("自動儲存失敗"); await expect(note(page)).toHaveClass(/kind-error/);
    await page.evaluate(() => { window.__failKey = ""; }); await page.fill("#in-pearl", "7"); await expect(note(page)).toBeHidden();
  });

  test("裝備：清除目前、清除目標各動各的，顏色和欄位一致", async ({ page }) => {
    await open(page, "裝備計算機"); const cur = page.locator("#items-clear-cur"), tgt = page.locator("#items-clear-tgt");
    await page.fill("#cur-lv", "50"); await page.fill("#tar-lv", "80"); await expect(cur).toBeDisabled(); await expect(tgt).toBeDisabled();
    await page.fill("#s0-cur-lv", "30"); await expect(cur).toBeEnabled(); await expect(tgt).toBeDisabled(); await page.fill("#s4-tar-lv", "60"); await expect(tgt).toBeEnabled();
    const color = (s) => page.locator(s).first().evaluate((e) => getComputedStyle(e).color);
    expect(await color("#items-clear-cur")).toBe(await color(".field.cur label")); expect(await color("#items-clear-tgt")).toBe(await color(".field.tgt label")); expect(await color("#items-clear-cur")).not.toBe(await color("#items-clear-tgt"));
    await cur.click(); await cur.click(); await expect(page.locator("#s0-cur-lv")).toHaveValue(""); await expect(page.locator("#s4-tar-lv")).toHaveValue("60"); await expect(cur).toBeDisabled(); await expect(tgt).toBeEnabled(); await expect(page.locator("#items-msg")).toContainText("已清除目前");
    await page.fill("#s0-cur-lv", "30"); await tgt.click(); await tgt.click(); await expect(page.locator("#s4-tar-lv")).toHaveValue(""); await expect(page.locator("#s0-cur-lv")).toHaveValue("30"); await expect(tgt).toBeDisabled(); await expect(page.locator("#items-msg")).toContainText("已清除目標");
    await page.reload(); await expect(page.locator("#s0-cur-lv")).toHaveValue("30"); await expect(page.locator("#s4-tar-lv")).toHaveValue(""); await expect(page.locator("#cur-lv")).toHaveValue("50");
  });

  test("寵物：清除目前要按兩次、只動那一隻的目前；清除目標回到跟著目前", async ({ page }) => {
    await open(page, "寵物計算機"); const v = (id) => page.evaluate((x) => document.getElementById(x).value, id);
    const set = (id, x) => page.evaluate(([i, y]) => { const e = document.getElementById(i); e.value = y; ["input", "change"].forEach((t) => e.dispatchEvent(new Event(t, { bubbles: true }))); }, [id, x]);
    const cur = page.locator("#pet1-clear-cur"), tgt = page.locator("#pet1-clear-tgt"); await page.click("#pet1-toggle"); await expect(cur).toBeDisabled(); await expect(tgt).toBeDisabled();
    await set("pet1-cur-grade", "仙品"); await set("pet1-tgt-grade", "仙品+1"); await set("pet2-cur-grade", "紫"); await expect(cur).toBeEnabled(); await expect(tgt).toBeEnabled();
    await cur.click(); await expect(cur).toHaveText("確認清除目前"); expect(await v("pet1-cur-grade")).toBe("仙品"); await tgt.click(); await expect(cur).toHaveText("清除目前"); await expect(tgt).toHaveText("確認清除目標"); await tgt.click();
    expect(await v("pet1-tgt-grade")).toBe("維持原狀"); expect(await v("pet1-cur-grade")).toBe("仙品"); await expect(page.locator("#pet1-msg")).toContainText("目標跟著目前");
    await set("pet1-tgt-grade", "仙品+1"); await cur.click(); await cur.click();
    expect(await v("pet1-cur-grade")).toBe("無寵物"); expect(await v("pet1-cur-lv0")).toBe("未啟動"); expect(await v("pet1-tgt-grade")).toBe("仙品+1"); expect(await v("pet2-cur-grade")).toBe("紫");
    await expect(cur).toBeDisabled(); await expect(page.locator("#pet1-msg")).toContainText("已清除靈獸一的目前");
  });

  test("寵物圖片：三隻本體同一排，數字很大也不超出框", async ({ page }) => {
    await open(page, "寵物計算機");
    const at = await page.evaluate(() => { const d = document.createElement("section"); d.className = "card png-mode"; d.style.display = "block";
      d.innerHTML = '<div class="stats pet-body">' + ["足夠", "尚缺 10 隻", "尚缺 12,345 隻"].map((x, i) => '<div class="stat"><div class="k">靈獸' + "一二三"[i] + '本體</div><div class="v">' + x + "</div></div>").join("") + "</div>"; document.body.appendChild(d);
      const r = [...d.querySelectorAll(".stat")].map((e) => { const b = e.getBoundingClientRect(); return { y: b.y, w: Math.round(b.width), h: b.height, fit: e.scrollWidth <= e.clientWidth }; }); d.remove(); return r; });
    expect(new Set(at.map((x) => x.y)).size).toBe(1); expect(Math.max(...at.map((x) => x.w)) - Math.min(...at.map((x) => x.w))).toBeLessThanOrEqual(1); expect(at.every((x) => x.fit && x.h < 60)).toBe(true);
  });

  test("側欄金框：更新日誌每一頁只有「更新日誌」、目錄和計算機只有自己", async ({ page }) => {
    const logs = SITE.name === "測試版" ? ["", "v1/", "v5/", "正式版/", "正式版/v3/"] : ["", "v1/", "v2/", "v3/"];
    const want = [...logs.map((x) => ["更新日誌/" + x, "更新日誌"]), ["", "目錄"], ...Object.keys(CALCS).map((x) => [x + "/", x])];
    for (const [path, name] of want) { await page.goto(SITE.base + encodeURI(path)); await expect(page.locator("#changelog-entry")).toHaveCount(1); await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#sidebar a")].filter((e) => !e.hidden).map((e) => e.textContent.trim())), { message: path }).toEqual(["目錄", "刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機", "禮包計算機", ...(SITE.name === "測試版" ? ["返回正式版 ↗", "匯入正式版"] : []), "更新日誌"]);
      const on = page.locator("#sidebar a.active"); await expect(on, path).toHaveCount(1); await expect(on, path).toContainText(name);
      const c = await page.evaluate(() => [...document.querySelectorAll("#sidebar a")].map((a) => [a.classList.contains("active"), getComputedStyle(a).borderTopColor])); const gold = c.find((x) => x[0])[1];
      expect(c.every((x) => x[0] || x[1] !== gold), path).toBe(true); }
  });

  test("更新日誌：每個主版本都是有外框的卡片，寫明可以點，點卡片任何地方都進得去", async ({ page }) => {
    for (const width of [360, 1200]) { await page.setViewportSize({ width, height: 800 }); await page.goto(SITE.base + encodeURI("更新日誌/")); await page.locator(".cl-card").first().waitFor();
      const cards = await page.locator(".cl-card").evaluateAll((l) => l.map((e) => { const c = getComputedStyle(e); return { border: parseFloat(c.borderTopWidth), left: parseFloat(c.borderLeftWidth), cursor: c.cursor, go: e.querySelector(".cl-card-go").textContent, fit: e.getBoundingClientRect().right <= window.innerWidth }; }));
      expect(cards.length).toBeGreaterThanOrEqual(3); for (const c of cards) { expect(c.border).toBeGreaterThanOrEqual(1); expect(c.left).toBeGreaterThanOrEqual(1); expect(c.cursor).toBe("pointer"); expect(c.go).toBe("查看完整內容 →"); expect(c.fit).toBe(true); }
      const b = await page.locator(".cl-card").last().boundingBox(); await page.locator(".cl-card").last().click({ position: { x: b.width - 6, y: b.height - 6 } }); await expect(page.locator(".cl-back")).toBeVisible(); }
  });

  test("手機往下滑時，固定列按鈕和左上角 ☰ 齊平同高", async ({ page }) => {
    for (const width of [320, 360, 430]) for (const dir of ["刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機"]) {
      await page.setViewportSize({ width, height: 760 }); await page.goto(SITE.base + encodeURI(dir + "/")); await page.locator("#btn-share").waitFor();
      await page.evaluate(() => window.scrollTo(0, 600)); await drawn(page); await expect(page.locator("#top-bar")).toHaveClass(/stuck/);
      const m = await page.locator("#btn-menu").boundingBox(), b = await page.locator("#btn-reset").boundingBox();
      const first = await page.locator("#top-bar .reset-row button").evaluateAll((l) => Math.min(...l.filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().top)));
      expect(Math.abs(first - m.y), dir + width).toBeLessThanOrEqual(1);
      if (dir !== "刷怪計算機") expect(Math.abs(b.height - m.height), dir + width + " 高度").toBeLessThanOrEqual(1);
    }
  });

  test("二次確認都有「取消」，按了什麼都不動", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    for (const dir of ["刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機"]) {
      await page.goto(SITE.base + encodeURI(dir + "/")); await page.locator("#btn-reset").waitFor();
      const key = page.locator(".cancel-key");
      await expect(key, dir).toHaveCount(0); await page.click("#btn-reset"); await expect(page.locator("#btn-reset")).toHaveText("確認清空"); await expect(key).toBeVisible();
      expect((await key.boundingBox()).y, dir).toBeGreaterThan((await page.locator("#reset-notice").boundingBox()).y);
      await key.click(); await expect(page.locator("#btn-reset")).toHaveText("清空設定"); await expect(key).toHaveCount(0); await expect(page.locator("#reset-notice")).toBeHidden();
      await page.click("#preset-toggle"); await page.fill("#preset-name", "甲"); await page.click("#btn-save-preset");
      const row = page.locator(".preset-row"); await row.getByRole("button", { name: "刪除方案 甲" }).click(); await expect(row.getByRole("button", { name: "取消刪除" })).toBeVisible();
      await row.getByRole("button", { name: "取消刪除" }).click(); await expect(row).toHaveCount(1); await expect(key).toHaveCount(0);
      await expect(row.getByRole("button", { name: "刪除方案 甲" })).toHaveText("刪除");
      await page.evaluate(() => localStorage.clear());
    }
  });
  test("清除目前、清除目標都要按兩次，取消不會清掉", async ({ page }) => {
    await open(page, "裝備計算機"); await page.selectOption("#s0-cur-star", "1"); await page.selectOption("#s0-tar-star", "2").catch(() => {});
    await page.fill("#s0-cur-lv", "5"); await page.fill("#s0-tar-lv", "6");
    for (const [side, id] of [["cur", "#items-clear-cur"], ["tar", "#items-clear-tgt"]]) {
      const v = await page.inputValue("#s0-" + side + "-lv"); await page.click(id); await expect(page.locator(id)).toContainText("確認清除");
      await expect(page.locator("#s0-" + side + "-lv")).toHaveValue(v); await page.locator(".cancel-key").click(); await expect(page.locator(id)).not.toContainText("確認"); await expect(page.locator("#s0-" + side + "-lv")).toHaveValue(v);
      await page.click(id); await page.click(id); await expect(page.locator("#s0-" + side + "-lv")).toHaveValue(""); await expect(page.locator(".cancel-key")).toHaveCount(0);
    }
  });

  /* 以下四項：宇澤 2026-12-26「檢查更多問題」全站掃描後修的 */
  test("手機下拉清單每一項都點得到：右下角的跳轉、問題回報先收起來，關掉就回來", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 700 }); await page.goto(SITE.base + encodeURI("裝備計算機/"));
    const sel = page.locator("#s8-tar-star"), opts = page.locator("#s8-tar-star-cs-list .cs-option");
    /* 捲到清單會往下開、剛好疊到右下角按鈕的位置 */
    await sel.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + window.scrollY - 330, behavior: "instant" }));
    await expect(page.locator("#jump-btn")).toBeVisible(); await sel.click(); await expect(opts.first()).toBeVisible();
    const hit = await opts.evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.right - 6, r.top + r.height / 2); return h === e || e.contains(h); }));
    expect(hit.length).toBeGreaterThan(3); expect(hit).toEqual(hit.map(() => true));
    await expect(page.locator("#jump-btn")).toBeHidden(); await expect(page.locator("#pr-btn")).toBeHidden();
    await page.keyboard.press("Escape"); await expect(opts.first()).toBeHidden(); await expect(page.locator("#jump-btn")).toBeVisible(); await expect(page.locator("#pr-btn")).toBeVisible();
    await sel.click(); await opts.nth(2).click(); await expect(sel).not.toHaveValue("無"); await expect(page.locator("#jump-btn")).toBeVisible();
  });

  test("按 Esc 關得掉跳轉清單和手機側欄，焦點回到按鈕", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 760 });
    for (const dir of Object.keys(CALCS)) { await page.goto(SITE.base + encodeURI(dir + "/"));
      await page.click("#jump-btn"); await expect(page.locator("#jump-menu"), dir).toBeVisible(); await page.keyboard.press("Escape");
      await expect(page.locator("#jump-menu"), dir).toBeHidden(); await expect(page.locator(".jump-scrim"), dir).toBeHidden(); await expect(page.locator("#jump-btn"), dir).toBeFocused();
      await page.click("#jump-btn"); await expect(page.locator("#jump-menu"), dir).toBeVisible(); await page.click("#jump-btn"); }
    for (const p of ["星痕計算機/", "", "更新日誌/"]) { await page.goto(SITE.base + encodeURI(p)); await page.click("#btn-menu"); await expect(page.locator("#sidebar"), p).toHaveClass(/open/);
      await page.keyboard.press("Escape"); await expect(page.locator("#sidebar"), p).not.toHaveClass(/open/); await expect(page.locator("#btn-menu"), p).toBeFocused(); }
  });

  test("方案名稱和改名欄位跟其他欄位同樣的小圓角（五台）", async ({ page }) => {
    const radius = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
    for (const dir of Object.keys(CALCS)) { await open(page, dir); await save(page, "甲"); expect(await radius("#preset-name"), dir).toBe("3px");
      await press(page, "甲", "改名"); expect(await radius("input.rename"), dir).toBe("3px"); await page.evaluate(() => localStorage.clear()); }
  });

  test("上方按鈕任何寬度都不疊在一起；手機橫放確認清空時不佔掉半個畫面", async ({ page }) => {
    const overlap = () => page.evaluate(() => { const b = [...document.querySelectorAll(".top-bar button")].filter((e) => e.offsetWidth).map((e) => [e.textContent.trim(), e.getBoundingClientRect(), e.scrollWidth > e.clientWidth + 1]), o = [];
      b.forEach(([n, p, cut], i) => { if (cut) o.push("字超出 " + n); b.slice(i + 1).forEach(([m, q]) => { if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) o.push(n + "／" + m); }); }); return o; });
    for (const dir of ["刷怪計算機", "裝備計算機"]) {
      await page.goto(SITE.base + encodeURI(dir + "/"));
      for (const width of [320, 360, 412, 570, 640, 710, 740, 915, 1280]) { await page.setViewportSize({ width, height: 800 }); expect(await overlap(), dir + width).toEqual([]); }
      for (const [width, height] of [[640, 360], [740, 340], [915, 412]]) { await page.setViewportSize({ width, height }); await page.click("#btn-reset"); await expect(page.locator(".cancel-key")).toBeVisible();
        expect(await overlap(), dir + width + "x" + height).toEqual([]); expect((await page.locator("#top-bar").boundingBox()).height, dir + width + "x" + height).toBeLessThan(height * 0.4);
        const [n, c] = [await page.locator("#reset-notice").boundingBox(), await page.locator(".cancel-key").boundingBox()]; expect(n.x + n.width).toBeLessThanOrEqual(c.x + 1); await page.click(".cancel-key"); }
    }
  });

  test("公告的 ✕ 手指按得到；刷怪「怪物種類」和「怪點」不再同名", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 }); await page.goto(SITE.base + encodeURI("刷怪計算機/"));
    await expect(page.locator('label[for="in-monster"]')).toHaveText("怪物種類"); await expect(page.locator('label[for="in-spots"]')).toHaveText("怪點");
    await page.evaluate(() => { document.getElementById("announce").hidden = false; document.getElementById("announce-text").textContent = "這是一則比較長的公告，用來看手機上會不會跑版"; });
    const x = await page.locator("#announce-close").boundingBox(), bar = await page.locator("#announce").boundingBox();
    expect(x.width).toBeGreaterThanOrEqual(44); expect(x.height).toBeGreaterThanOrEqual(44); expect(x.x + x.width).toBeLessThanOrEqual(360); expect(bar.height).toBeLessThan(50);
    /* 關閉的動作要連上 Firebase 才接上，這裡只看手指按的位置：四個角落都要算按到 ✕ */
    expect(await page.evaluate((r) => [[3, 3], [r.width - 3, 3], [3, r.height - 3], [r.width - 3, r.height - 3]].map(([dx, dy]) => (document.elementFromPoint(r.x + dx, r.y + dy) || {}).id), x)).toEqual(Array(4).fill("announce-close"));
  });

  test("手機上寵物本體的數字換行時，不會只剩「隻」在下一行", async ({ page }) => {
    await open(page, "寵物計算機"); await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => { for (const [i, v] of [["pet1-cur-grade", "仙品"], ["pet1-tgt-grade", "仙品+2"]]) { const e = document.getElementById(i); e.value = v; for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); } });
    const v = page.locator("#out-summary-body .v").first(); await expect(v).toContainText("尚缺");
    const last = await v.evaluate((e) => { const t = e.firstChild, r = document.createRange(), lines = []; for (let i = 0; i < t.length; i++) { if (!t.data[i].trim()) continue; r.setStart(t, i); r.setEnd(t, i + 1); const y = Math.round(r.getBoundingClientRect().top / 8); if (!lines.length || lines[lines.length - 1][0] !== y) lines.push([y, ""]); lines[lines.length - 1][1] += t.data[i]; } return lines.map((x) => x[1]); });
    expect(last.length === 1 || last[last.length - 1].length > 1, last.join("／")).toBe(true);
  });

  test("萬妖果：畫面一律寫返虛；存檔代號不變，以前存的方案照樣讀得到（宇澤 2026-12-26）", async ({ page }) => {
    const errors = await open(page, "萬妖果計算機"), $ = (id) => page.locator("#" + id), seen = () => page.evaluate(() => document.querySelector("main").innerText + [...document.querySelectorAll("main option")].map((o) => o.textContent).join());
    expect(await seen()).not.toContain("反虛"); await expect($("in-main-realm").locator("option").nth(1)).toHaveText("返虛");
    /* 以前存的內容是「反虛」：載入後顯示返虛，存回去的代號一樣 */
    await page.evaluate((k) => { const id = "in-main-realm", e = document.getElementById(id); e.value = "反虛"; e.dispatchEvent(new Event("change", { bubbles: true })); }, "");
    for (const [id, v] of [["in-progress", "50"], ["in-count", "1000"]]) await $(id).fill(v);
    for (const id of ["in-lv-exp", "in-lv-qual", "in-lv-surge"]) await $(id).evaluate((e) => { e.value = e.options[e.options.length - 1].value; e.dispatchEvent(new Event("change", { bubbles: true })); });
    await expect($("in-main-realm")).toHaveValue("反虛"); await expect($("out-current-stage")).toHaveText(/^返虛/); await expect($("out-reach")).toHaveText(/^(返虛|合體|大乘)/);
    await expect($("in-calc-realm").locator("option").first()).toHaveText("返虛");
    expect(await seen()).not.toContain("反虛");
    const at = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k))["in-main-realm"], SITE.pre + "wanyaoguo.state.v1");
    await expect.poll(at).toBe("反虛"); await page.reload(); await expect($("in-main-realm")).toHaveValue("反虛"); await expect($("out-current-stage")).toHaveText(/^返虛/); expect(await at()).toBe("反虛");
    expect(errors).toEqual([]);
  });

  test("刷怪：流派沒打開不能選境界，打開才出現，選過的會記著（宇澤 2026-12-26）", async ({ page }) => {
    await open(page, "刷怪計算機"); const sel = page.locator("#flow-realm-鬼"), on = page.locator("#flow-on-鬼"), high = () => page.locator("#flow-鬼").evaluate((e) => e.getBoundingClientRect().height);
    for (const f of ["法", "鬼", "儒", "體", "劍", "血"]) { await expect(page.locator("#flow-on-" + f)).not.toBeChecked(); await expect(page.locator("#flow-realm-" + f), f).toBeHidden(); }
    /* 鍵盤也停不到收起來的選單 */
    await on.focus(); await page.keyboard.press("Tab"); expect(await page.evaluate(() => document.activeElement.id)).not.toBe("flow-realm-鬼");
    const before = await high(); await on.check(); await expect(sel).toBeVisible(); await expect(page.locator("#flow-realm-法")).toBeHidden(); expect(await high()).toBe(before);
    await sel.click(); await page.locator("#flow-realm-鬼-cs-list .cs-option").filter({ hasText: /^大乘$/ }).click(); await expect(sel).toHaveValue("大乘");
    await on.uncheck(); await expect(sel).toBeHidden(); expect(await high()).toBe(before);
    await page.reload(); await expect(sel).toBeHidden(); await on.check(); await expect(sel).toBeVisible(); await expect(sel).toHaveValue("大乘");
  });

  for (const dir of ["刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機"]) test("跳轉打開時背景點不到，點背景只收起清單｜" + dir, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 760 });
    await page.goto(SITE.base + encodeURI(dir + "/")); const menu = page.locator("#jump-menu"), sc = page.locator(".jump-scrim");
    await expect(sc, dir).toBeHidden(); await page.click("#jump-btn"); await expect(menu).toBeVisible(); await expect(sc).toBeVisible();
    const b = await page.locator("#btn-reset").boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(menu, dir).toBeHidden(); await expect(sc).toBeHidden(); await expect(page.locator("#btn-reset")).toHaveText("清空設定");
    await page.click("#jump-btn"); await page.click("#jump-btn"); await expect(sc).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, 200)); await page.click("#jump-btn"); const y = await page.evaluate(() => window.scrollY);
    for (const sel of ["#jump-btn", "#jump-menu", ".jump-scrim"]) { const r = await page.locator(sel).boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + Math.min(r.height / 2, 60)); await page.mouse.wheel(0, 400); await page.waitForTimeout(150); expect(await page.evaluate(() => window.scrollY), dir + sel).toBe(y); }
    await page.click("#jump-btn"); await page.mouse.move(100, 400); await page.mouse.wheel(0, 300); await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y);
  });

  test("完全用不到的材料顯示「—」，不寫「足夠」", async ({ page }) => {
    await open(page, "裝備計算機"); await page.fill("#cur-lv", "0"); await page.fill("#tar-lv", "20");
    const v = (name) => page.locator("#out-summary .stat", { has: page.getByText(name, { exact: true }) }).locator(".v");
    await expect(v("靈塵")).toContainText("尚缺"); await expect(v("補天玉髓")).toHaveText("—"); await expect(v("補天玉")).toHaveText("—"); await expect(v("補天玉髓")).not.toHaveClass(/ok/);
  });

  test("沒東西可清時，清除按鈕不顯示；有改過那一邊才出現", async ({ page }) => {
    await open(page, "裝備計算機"); const cur = page.locator("#items-clear-cur"), tgt = page.locator("#items-clear-tgt");
    await expect(cur).toBeHidden(); await expect(tgt).toBeHidden();
    await page.fill("#s0-tar-lv", "20"); await expect(tgt).toBeVisible(); await expect(cur).toBeHidden();
    await tgt.click(); await tgt.click(); await expect(tgt).toBeHidden(); await expect(page.locator("#items-msg")).toContainText("已清除目標");
  });

  test("手機標題和版本標籤不會碰到 ☰ 與登入鈕", async ({ page }) => {
    for (const width of [320, 360, 390, 411, 430]) { await page.setViewportSize({ width, height: 760 });
      for (const dir of ["", "刷怪計算機/", "萬妖果計算機/", "星痕計算機/", "寵物計算機/", "裝備計算機/", "更新日誌/"]) { await page.goto(SITE.base + encodeURI(dir)); await page.locator(".page-head h1, header h1").first().waitFor();
        expect(await page.evaluate(() => { const h = document.querySelector(".page-head h1, header h1"), hit = [], w = document.createTreeWalker(h, 4); let n; while ((n = w.nextNode())) { if (!n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n);
          for (const a of r.getClientRects()) for (const e of document.querySelectorAll(".head-auth button, .btn-menu")) { const q = e.getBoundingClientRect(); if (q.width && Math.min(a.right, q.right) - Math.max(a.left, q.left) > 0 && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 2) hit.push(n.textContent); } } return hit; }), dir + width).toEqual([]); } }
  });

  test("刷怪流派：電腦左法鬼儒、右體劍血；手機由上到下法鬼儒體劍血", async ({ page }) => {
    const order = () => page.locator("#flows .flow").evaluateAll((l) => l.map((e) => { const b = e.getBoundingClientRect(); return { n: e.querySelector(".name").textContent, x: Math.round(b.x), y: Math.round(b.y) }; }));
    await page.setViewportSize({ width: 1280, height: 900 }); await open(page, "刷怪計算機"); let l = await order(); const xs = [...new Set(l.map((e) => e.x))].sort((a, b) => a - b); expect(xs.length).toBe(2);
    const col = (x) => l.filter((e) => e.x === x).sort((a, b) => a.y - b.y).map((e) => e.n).join(""); expect([col(xs[0]), col(xs[1])]).toEqual(["法鬼儒", "體劍血"]);
    await page.setViewportSize({ width: 411, height: 900 }); l = await order(); expect(new Set(l.map((e) => e.x)).size).toBe(1); expect(l.sort((a, b) => a.y - b.y).map((e) => e.n).join("")).toBe("法鬼儒體劍血");
  });

  test("問題回報的下拉和計算機欄位同一種圓角", async ({ page }) => {
    await open(page, "刷怪計算機"); await page.click("#pr-btn"); const r = (id) => page.locator(id).evaluate((e) => getComputedStyle(e).borderRadius);
    expect(await r("#pr-type")).toBe(await r("#in-realm")); expect(await r("#pr-text")).toBe(await r("#in-realm"));
  });

  test("沒有停不下來的動畫：頁面放著不動時不重畫，手機不耗電", async ({ page }) => {
    for (const dir of ["", "刷怪計算機/", "裝備計算機/", "更新日誌/"]) { await page.goto(SITE.base + encodeURI(dir)); await page.locator(".page-head, header").first().waitFor();
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a.effect.getTiming().iterations === Infinity).map((a) => a.animationName || "?")), dir).toEqual([]); }
  });

  test("目錄標題有版本號，和側欄一樣；手機、電腦都不被登入按鈕蓋到、不超出畫面", async ({ page }) => {
    for (const width of [320, 360, 390, 760, 1200]) { await page.setViewportSize({ width, height: 800 }); await page.goto(SITE.base);
      const badge = page.locator("h1 .test-badge"); await expect(badge).toHaveText(new RegExp("^" + SITE.name + " v\\d+\\.\\d+\\.\\d+$")); await expect(page.locator("h1")).toContainText("一念逍遙");
      expect(await badge.textContent()).toBe(await page.locator("#sidebar .test-badge").textContent());
      const r = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), x = b("h1 .test-badge"), y = b(".head-auth"); return { hit: x.right > y.left && x.left < y.right && x.bottom > y.top && x.top < y.bottom, over: document.documentElement.scrollWidth > window.innerWidth }; });
      expect(r, "寬 " + width).toEqual({ hit: false, over: false }); }
  });

  test("目錄自動縮放：電腦各種視窗都一頁看到全部、不用捲、不被回報按鈕蓋到，有公告、排序中也一樣；手機不硬塞，平常大小用滑的（宇澤 2026-12-27）", async ({ page }) => {
    const errors = []; page.on("pageerror", (e) => errors.push(e.message)); await page.goto(SITE.base);
    const read = () => page.evaluate(() => { const m = document.querySelector("main.home"), r = [...m.querySelectorAll(".list .tool")].map((e) => e.getBoundingClientRect()), b = document.getElementById("pr-btn").getBoundingClientRect(), hit = (x) => x.right > b.left && x.left < b.right && x.bottom > b.top && x.top < b.bottom;
      return { n: r.length, scroll: document.documentElement.scrollHeight - window.innerHeight, side: document.documentElement.scrollWidth - document.documentElement.clientWidth, seen: r.every((x) => x.top >= 0 && x.bottom <= window.innerHeight), hit: r.some(hit), apart: r.every((x, i) => r.every((y, j) => i === j || x.right <= y.left + 0.5 || y.right <= x.left + 0.5 || x.bottom <= y.top + 0.5 || y.bottom <= x.top + 0.5)),
        font: Math.min(...[...m.querySelectorAll(".tool p")].map((e) => parseFloat(getComputedStyle(e).fontSize))), cut: [...m.querySelectorAll(".tool h2, .tool p, .tool .go")].some((e) => { const c = e.closest(".tool").getBoundingClientRect(), x = e.getBoundingClientRect(); return x.bottom > c.bottom + 0.5 || x.right > c.right + 0.5; }), fit: m.dataset.fit, k: Number(m.style.getPropertyValue("--k")) }; });
    const good = (x, at) => { expect(x, at + JSON.stringify(x)).toMatchObject({ n: 6, side: 0, seen: true, hit: false, apart: true, cut: false }); expect(x.scroll, at).toBeLessThanOrEqual(0); expect(x.font, at).toBeGreaterThanOrEqual(12); };
    for (const [width, height] of [[1273, 560], [1280, 720], [1440, 800], [1920, 950], [1024, 600], [900, 700]]) { await page.setViewportSize({ width, height }); await expect.poll(async () => (await read()).scroll, { message: width + "x" + height }).toBeLessThanOrEqual(0); good(await read(), width + "x" + height); }
    /* 夠大就是平常的大小 */
    await page.setViewportSize({ width: 1440, height: 900 }); await expect.poll(async () => { const x = await read(); return [x.fit, x.k]; }).toEqual(["a", 1]);
    /* 跳出公告、打開排序：自己重算 */
    await page.setViewportSize({ width: 1273, height: 640 }); await page.evaluate(() => { document.getElementById("announce").hidden = false; document.getElementById("announce-text").textContent = "今晚十點更新"; }); await expect.poll(async () => (await read()).scroll).toBeLessThanOrEqual(0); good(await read(), "有公告");
    await page.locator("#menu-order-bar button").first().click(); await expect(page.locator("body")).toHaveClass(/menu-sorting/); await expect.poll(async () => (await read()).scroll).toBeLessThanOrEqual(0); good(await read(), "排序中");
    await page.evaluate(() => { document.getElementById("announce").hidden = true; }); for (const [width, height] of [[1024, 640], [1440, 800]]) { await page.setViewportSize({ width, height }); await expect.poll(async () => (await read()).scroll, { message: "排序中 " + width }).toBeLessThanOrEqual(0); good(await read(), "排序中 " + width); }
    await page.setViewportSize({ width: 1024, height: 640 }); await page.locator("#menu-order-bar button:visible", { hasText: "取消" }).click(); await expect(page.locator("body")).not.toHaveClass(/menu-sorting/); await expect.poll(async () => (await read()).scroll).toBeLessThanOrEqual(0); good(await read(), "離開排序"); await page.locator("#menu-order-bar button").first().click(); await expect(page.locator("body")).toHaveClass(/menu-sorting/); await expect.poll(async () => (await read()).scroll).toBeLessThanOrEqual(0); good(await read(), "再進排序"); await page.locator("#menu-order-bar button:visible", { hasText: "取消" }).click();
    /* 手機、很矮的視窗：平常大小，能捲到最後一張，捲到底時不被回報按鈕蓋到 */
    for (const [width, height] of [[412, 915], [390, 844], [360, 640], [1000, 300]]) { await page.setViewportSize({ width, height }); await expect.poll(async () => { const x = await read(); return [x.fit, x.k, x.scroll > 0]; }, { message: width + "x" + height }).toEqual(["a", 1, true]);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await expect(page.locator(".list .tool").last(), width + "x" + height).toBeInViewport();
      const y = await page.evaluate(() => [window.scrollY, window.__homeFit(), window.scrollY]); expect(y[0], width + "x" + height).toBeGreaterThan(0); expect(y[2], width + "x" + height).toBe(y[0]); /* 重算大小不能把捲動位置弄掉 */
      const x = await read(); expect([x.side, x.apart, x.cut, x.font > 14], width + "x" + height).toEqual([0, true, false, true]); if (width < 900) expect(x.hit, width + "x" + height).toBe(false); }
    expect(errors).toEqual([]);
  });

  test("側欄：每一項都有外框，目前這一頁的框顏色不同；亮暗、手機都不透出後面的字", async ({ page }) => {
    for (const scheme of ["light", "dark"]) for (const width of [390, 1200]) {
      await page.emulateMedia({ colorScheme: scheme }); await page.setViewportSize({ width, height: 844 }); await open(page, "星痕計算機"); if (width < 900) await page.click("#btn-menu");
      const s = await page.evaluate(() => { const links = [...document.querySelectorAll("#sidebar a")].filter((a) => a.offsetWidth), g = (a) => { const c = getComputedStyle(a); return { w: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth].every((x) => parseFloat(x) >= 1), color: c.borderTopColor, on: a.classList.contains("active") }; };
        const r = links.map((a) => a.getBoundingClientRect()); return { items: links.map(g), gap: r.slice(1).every((b, i) => b.top - r[i].bottom >= 6), bg: getComputedStyle(document.getElementById("sidebar")).backgroundColor }; });
      expect(s.items.length).toBeGreaterThanOrEqual(7); expect(s.items.every((x) => x.w)).toBe(true); expect(s.gap).toBe(true); expect(s.bg, scheme + width).toMatch(/^rgb\(/);
      const on = s.items.filter((x) => x.on); expect(on).toHaveLength(1); expect(s.items.filter((x) => !x.on).every((x) => x.color !== on[0].color)).toBe(true);
    }
  });
});

for (const [site, home] of [["測試版", BASE], ["正式版", FORMAL_BASE]]) test("加到主畫面（" + site + "）：設定檔與圖示都讀得到；狀態列顏色跟著亮暗版換", async ({ page }) => {
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme }); await page.goto(home);
    const color = () => page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), want = { light: "#dfe7f2", dark: "#0a1024" };
    await expect.poll(color).toBe(want[scheme]);
    await page.evaluate((v) => document.documentElement.setAttribute("data-theme", v), scheme === "light" ? "dark" : "light");
    await expect.poll(color).toBe(want[scheme === "light" ? "dark" : "light"]);
  }
  const got = await page.evaluate(async () => {
    const at = document.querySelector('link[rel="manifest"]').href, m = await (await fetch(at)).json();
    return { start: new URL(m.start_url, at).href, ok: await Promise.all(m.icons.map(async (i) => (await fetch(new URL(i.src, at))).ok)) };
  });
  expect(got.start).toBe(page.url()); expect(got.ok).toEqual([true, true, true, true]);
});

const UA = { android: "Mozilla/5.0 (Linux; Android 14; SM-S936B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36", iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", line: "Mozilla/5.0 (Linux; Android 14; SM-S936B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36 Line/14.0", pc: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36" };
const useUa = (page, ua) => page.addInitScript((v) => { Object.defineProperty(navigator, "userAgent", { get: () => v }); Object.defineProperty(navigator, "maxTouchPoints", { get: () => /Mobile/.test(v) ? 5 : 0 }); }, ua);
const offer = (page, outcome) => page.evaluate((o) => { const e = new Event("beforeinstallprompt", { cancelable: true }); e.prompt = () => { window.__asked = (window.__asked || 0) + 1; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: o }); window.dispatchEvent(e); return e.defaultPrevented; }, outcome);

for (const [site, home, app] of [["測試版", BASE, "一念測試版"], ["正式版", FORMAL_BASE, "一念計算機"]]) {
  test("安裝 App（" + site + "目錄）：手機看得到，還不能直接跳就在按鈕下面寫步驟、再按收起；不超出畫面、和自訂排序同一排", async ({ browser }) => {
    for (const [kind, words] of [["android", ["選單", "加到主畫面", app]], ["iphone", ["分享", "加入主畫面", app]], ["line", ["這裡不能安裝", "瀏覽器"]]]) for (const width of [320, 412]) {
      const page = await browser.newPage({ viewport: { width, height: 780 } }); await page.route("**gstatic.com/**", (r) => r.abort()); await useUa(page, UA[kind]); await page.goto(home);
      const btn = page.locator("#btn-install"), note = page.locator("#install-note"), at = kind + width; await expect(btn, at).toBeVisible(); await expect(note, at).toBeHidden();
      await btn.click(); for (const w of words) await expect(note, at).toContainText(w);
      const r = await page.evaluate(() => { const b = (i) => document.getElementById(i).getBoundingClientRect(), x = b("menu-order-start"), y = b("btn-install"), n = b("install-note"); return { row: Math.abs(x.top - y.top) < 1 && Math.abs(x.height - y.height) < 1, below: n.top >= y.bottom, over: document.documentElement.scrollWidth > window.innerWidth }; });
      expect(r, at).toEqual({ row: true, below: true, over: false });
      await btn.click(); await expect(note, at).toBeHidden(); await page.close();
    }
  });

  test("安裝 App（" + site + "目錄）：能直接跳就跳安裝視窗；取消、裝好各有提示；排序中不顯示", async ({ page }) => {
    await useUa(page, UA.android); await page.goto(home); const btn = page.locator("#btn-install"), note = page.locator("#install-note");
    await btn.click(); await expect(note).toContainText("選單"); expect(await offer(page, "dismissed")).toBe(true); await expect(note).toContainText("現在可以直接裝了");
    await btn.click(); await expect(note).toContainText("沒有安裝"); expect(await page.evaluate(() => window.__asked)).toBe(1); await expect(btn).toBeVisible();
    await page.locator("#menu-order-start").click(); await expect(btn).toBeHidden(); await expect(note).toBeHidden(); await page.locator("#menu-order-cancel").click(); await expect(btn).toBeVisible();
    await offer(page, "accepted"); await btn.click(); await expect(note).toContainText("安裝中"); expect(await page.evaluate(() => window.__asked)).toBe(2);
    await page.evaluate(() => window.dispatchEvent(new Event("appinstalled"))); await expect(note).toContainText("裝好了"); await expect(btn).toBeHidden();
  });

  test("安裝 App（" + site + "目錄）：電腦瀏覽器能裝才顯示，跳出提示後目錄照樣一頁看完；已經在 App 裡不顯示", async ({ page }) => {
    await useUa(page, UA.pc); await page.setViewportSize({ width: 1280, height: 720 }); await page.goto(home); const btn = page.locator("#btn-install");
    await expect(btn).toBeAttached(); await expect(btn).toBeHidden(); await offer(page, "dismissed"); await expect(btn).toBeVisible();
    await btn.click(); await expect(page.locator("#install-note")).toContainText("重新整理"); await expect(btn).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
    await page.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); }); await page.goto(home); await expect(btn).toBeAttached(); await offer(page, "dismissed"); await expect(btn).toBeHidden();
  });
}

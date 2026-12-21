// v39 寵物計算機 Playwright 回歸（B-028～B-031、B-033）。
// 以 file:// 載入測試版寵物頁，localStorage 種子模擬本機/舊資料；不連 Firebase 帳號。
// 執行：npx playwright test pet-v39.spec.js（需自備 config 或 --config 指向含 testMatch 的設定）
"use strict";
const { test, expect } = require("@playwright/test");
const path = require("path");
const { pathToFileURL } = require("url");

const PAGE = pathToFileURL(path.join(__dirname, "..", "寵物計算機", "index.html")).href;
const STATE_KEY = "test:guest:chongwu.state.v1";
const PRESETS_KEY = "test:guest:chongwu.presets.v1";

async function open(page, state, presets) {
  await page.addInitScript(([sk, pk, st, pr]) => {
    // addInitScript 每次導航（含 reload）都會執行；只種子一次，
    // 否則 reload 驗證會被舊種子覆寫回初始狀態
    try {
      if (sessionStorage.getItem("__petV39Seeded")) return;
      sessionStorage.setItem("__petV39Seeded", "1");
    } catch (e) {}
    localStorage.clear();
    if (st) localStorage.setItem(sk, JSON.stringify(st));
    if (pr) localStorage.setItem(pk, JSON.stringify(pr));
  }, [STATE_KEY, PRESETS_KEY, state || null, presets || null]);
  await page.goto(PAGE);
}

test("預設：未用卡片自動收合、下拉新名與自訂元件標記", async ({ page }) => {
  await open(page);
  await expect(page.locator("#pet1-body")).toBeHidden();
  await expect(page.locator("#pet1-summary")).toContainText("未使用");
  await page.click("#pet1-toggle");
  await expect(page.locator("#pet1-body")).toBeVisible();
  const selects = page.locator("select[data-custom-select]");
  await expect(selects).toHaveCount(24);
  const gradeTexts = await page.$$eval("#pet1-cur-grade option", (os) => os.map((o) => o.textContent));
  expect(gradeTexts).toContain("下品");
  expect(gradeTexts).toContain("珍品+2");
  expect(gradeTexts).not.toContain("未培養");
  expect(gradeTexts).not.toContain("白");
  // 未達靈品：天地人欄位與快捷隱藏、解鎖提示顯示
  await expect(page.locator("#pet1-cur-lv0-field")).toBeHidden();
  await expect(page.locator("#pet1-cur-shortcuts")).toBeHidden();
  await expect(page.locator("#pet1-cur-unlock")).toContainText("無寵物時天地人上限 0");
});

test("仙品+2 30/20/20：不得單降19、快捷一次完整操作", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "仙品+2", "pet1-cur-lv2": "30", "pet1-cur-lv1": "20", "pet1-cur-lv0": "20",
  });
  await expect(page.locator("#pet1-body")).toBeVisible();
  const disabled = async (id, v) => page.$eval(`#${id} option[value="${v}"]`, (o) => o.disabled);
  expect(await disabled("pet1-cur-lv0", "19")).toBe(true); // 人靈
  expect(await disabled("pet1-cur-lv1", "19")).toBe(true); // 地靈
  expect(await disabled("pet1-cur-lv2", "19")).toBe(false); // 天靈可降
  const btns = page.locator("#pet1-cur-shortcuts .shortcut-btn");
  await expect(btns).toHaveCount(3);
  const before = await page.evaluate(() => window.__petV39.renderCount());
  await btns.filter({ hasText: /^10$/ }).click();
  const after = await page.evaluate(() => window.__petV39.renderCount());
  expect(after - before).toBe(1); // 中間狀態不計算
  for (const id of ["pet1-cur-lv0", "pet1-cur-lv1", "pet1-cur-lv2"]) {
    await expect(page.locator("#" + id)).toHaveValue("10");
  }
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  expect(saved["pet1-cur-lv0"]).toBe("10");
});

test("清空設定：二次確認、僅清目前與背包、方案不動、重新整理維持", async ({ page }) => {
  const presets = [{ id: 1, name: "舊方案", state: { "pet1-cur-grade": "仙品" }, updated_at: 1 }];
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet1-tgt-grade": "仙品+2", "pet1-tgt-lv0": "20", "bag-body": "5", "bag-di": "3",
  }, presets);
  const presetBefore = await page.evaluate((k) => localStorage.getItem(k), PRESETS_KEY);
  await page.click("#btn-reset");
  await expect(page.locator("#btn-reset")).toHaveText("確認清空");
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("仙品"); // 按一次不清
  await page.click("#btn-reset");
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet1-cur-lv0")).toHaveValue("未啟動");
  await expect(page.locator("#bag-body")).toHaveValue("");
  await expect(page.locator("#pet1-tgt-grade")).toHaveValue("仙品+2"); // 目標維持原狀
  await expect(page.locator("#reset-notice")).toContainText("已清空設定，所有欄位回到空白。");
  expect(await page.evaluate((k) => localStorage.getItem(k), PRESETS_KEY)).toBe(presetBefore);
  await page.reload();
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#bag-body")).toHaveValue("");
});

test("目前非法舊資料：保留原始、標示該隻、暫停整體計算", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv2": "10", "pet1-cur-lv1": "10", "pet1-cur-lv0": "9",
  });
  await expect(page.locator("#pet1-body")).toBeVisible();
  await expect(page.locator("#pet1-summary")).toContainText("需修正");
  await expect(page.locator("#pet1-errors")).toContainText("突破仙品須天地人全部達 10 級");
  await expect(page.locator("#out-summary")).toContainText("禁止計算");
  await expect(page.locator("#out-summary")).not.toContainText("尚缺");
  await expect(page.locator("#pet1-cur-lv0")).toHaveValue("9"); // 原始值未被改寫
});

test("未達靈品舊靈脈：隱藏欄位＋設0二次確認修正入口", async ({ page }) => {
  await open(page, { "pet1-cur-grade": "紫", "pet1-cur-lv2": "5" });
  await expect(page.locator("#pet1-cur-lv2-field")).toBeHidden();
  await expect(page.locator("#pet1-cur-fix0")).toBeVisible();
  await expect(page.locator("#out-summary")).toContainText("禁止計算");
  await page.click("#pet1-cur-fix0");
  await expect(page.locator("#pet1-cur-fix0")).toHaveText("確認將天地人設為 0");
  await expect(page.locator("#pet1-cur-lv2")).toHaveValue("5");
  await page.click("#pet1-cur-fix0");
  await expect(page.locator("#pet1-cur-lv2")).toHaveValue("未啟動");
  await expect(page.locator("#out-summary")).not.toContainText("禁止計算");
});

test("目標補齊明細與化形依有效等級（案例A）", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "靈品+5", "pet1-cur-lv2": "6", "pet1-cur-lv1": "7", "pet1-cur-lv0": "8",
    "pet1-tgt-grade": "仙品", "pet1-tgt-lv2": "6", "pet1-tgt-lv1": "7", "pet1-tgt-lv0": "8",
  });
  await expect(page.locator("#hint-pet1")).toContainText("一階化形");
  await page.click("#result-details summary");
  await expect(page.locator("#out-supplement")).toContainText("已包含於總需求，請勿重複加總");
  await expect(page.locator("#out-supplement")).toContainText("寵物本體 17");
  await expect(page.locator("#out-summary")).toContainText("尚缺");
});

test("一鍵複製目前至目標、背包空白不回寫、未培養舊值顯示下品", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "靈品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet2-cur-grade": "未培養",
  });
  await page.click("#pet1-copy");
  await expect(page.locator("#pet1-tgt-grade")).toHaveValue("靈品");
  await expect(page.locator("#pet1-tgt-lv0")).toHaveValue("10");
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  expect(saved["bag-body"]).toBe(""); // 空白視0但不回寫0
  expect(saved["pet2-cur-grade"]).toBe("未培養"); // 原始代碼保留
  await page.click("#pet2-toggle");
  const shown = await page.$eval("#pet2-cur-grade", (s) => s.options[s.selectedIndex].textContent);
  expect(shown).toBe("下品");
  // hidden 舊值選項不進自訂清單：下品恰一項，選它對應原始「白」不偏移
  if (await page.locator("#pet2-body").evaluate((el) => el.hidden)) {
    await page.click("#pet2-toggle");
  }
  await expect(page.locator("#pet2-body")).toBeVisible();
  await page.locator("#pet2-cur-grade").dispatchEvent("mousedown");
  const opts = page.locator("#pet2-cur-grade-cs-list .cs-option");
  await expect(opts.filter({ hasText: "下品" })).toHaveCount(1);
  await opts.filter({ hasText: "下品" }).click();
  await expect(page.locator("#pet2-cur-grade")).toHaveValue("白");
});

// 正式版寵物計算機升級 Playwright 回歸（v3.1.0 第 4 項，Claude 複審明列）：
// 直接開正式版檔案驗證舊存檔開啟／儲存／重載、新舊版互開值域、清空與複製。
// 以本機 HTTP 靜態伺服器載入正式版寵物頁，localStorage 種子模擬 v38 舊資料；
// 不連 Firebase（isolateOnline 阻擋 gstatic）、無憑證。
// 執行：npx playwright test formal-pet.spec.js
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
isolateOnline(test);
// CI 的 BASE_URL 指向測試版目錄；本檔要測正式版，所以一律取上一層。
const ENV_BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/").replace(/\/?$/, "/");
const BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(ENV_BASE) ? new URL("../", ENV_BASE).href : ENV_BASE;
const PAGE = BASE + encodeURIComponent("寵物計算機") + "/";
const STATE_KEY = "guest:chongwu.state.v1";
const PRESETS_KEY = "guest:chongwu.presets.v1";

// v38（移植前正式版）選項值域：新版存入的每個值都必須能在 v38 頁面開啟
const V38_GRADES = ["無寵物", "未培養", "白", "綠", "綠+1", "藍", "藍+1", "藍+2", "紫", "紫+1", "紫+2", "靈品", "靈品+1", "靈品+2", "靈品+3", "靈品+4", "靈品+5", "仙品", "仙品+1", "仙品+2", "仙品+3", "仙品+4", "仙品+5", "仙品+5（全滿）"];
const V38_LVS = ["未啟動", ...Array.from({ length: 30 }, (_, i) => String(i + 1))];

async function open(page, state, presets) {
  await page.addInitScript(([sk, pk, st, pr]) => {
    // 同 pet-v39.spec：種子只執行一次且 fail-closed，避免 reload 被舊種子覆寫
    try {
      if (sessionStorage.getItem("__formalPetSeeded")) return;
      sessionStorage.setItem("__formalPetSeeded", "1");
      if (sessionStorage.getItem("__formalPetSeeded") !== "1") return;
    } catch (e) { return; }
    localStorage.clear();
    if (st) localStorage.setItem(sk, JSON.stringify(st));
    if (pr) localStorage.setItem(pk, JSON.stringify(pr));
  }, [STATE_KEY, PRESETS_KEY, state || null, presets || null]);
  await page.goto(PAGE);
  // 防呆：開錯到測試版頁面時直接指出原因
  await expect(page.locator(".test-badge").first()).toContainText("正式版");
}

test("預設：未用卡片自動收合、下拉新名與自訂元件標記", async ({ page }) => {
  await open(page);
  await expect(page.locator("#pet1-body")).toBeHidden();
  await expect(page.locator("#pet1-summary")).toContainText("未使用");
  await page.click("#pet1-toggle");
  await expect(page.locator("#pet1-body")).toBeVisible();
  await expect(page.locator("select[data-custom-select]")).toHaveCount(24);
  const gradeTexts = await page.$$eval("#pet1-cur-grade option", (os) => os.map((o) => o.textContent));
  expect(gradeTexts).toContain("下品");
  expect(gradeTexts).toContain("珍品+2");
  expect(gradeTexts).not.toContain("未培養");
  expect(gradeTexts).not.toContain("白");
  await expect(page.locator("#pet1-cur-lv0-field")).toBeHidden();
  await expect(page.locator("#pet1-cur-shortcuts")).toBeHidden();
  await expect(page.locator("#pet1-cur-unlock")).toContainText("無寵物時天地人上限 0");
});

test("v38 舊存檔開啟：未培養顯示下品、原值不被改寫、儲存重載維持", async ({ page }) => {
  const seed = {
    "pet1-cur-grade": "仙品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet2-cur-grade": "未培養", "bag-body": "2", "bag-di": "7",
  };
  await open(page, seed);
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("仙品");
  await expect(page.locator("#pet2-cur-grade")).toHaveValue("未培養");
  const shown = await page.$eval("#pet2-cur-grade", (s) => s.options[s.selectedIndex].textContent);
  expect(shown).toBe("下品");
  // 開啟不得自動改寫：localStorage 中未培養與其他原值逐字保留
  let saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  expect(saved["pet2-cur-grade"]).toBe("未培養");
  // 儲存→重載：改其他欄位後，背包已移除，不再存背包欄位
  await page.evaluate(() => { const e = document.getElementById("pet3-cur-grade"); e.value = "藍"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  expect([Object.keys(saved).filter((k) => /^bag-/.test(k)).length, saved["pet3-cur-grade"]]).toEqual([0, "藍"]);
  await page.reload();
  await expect(page.locator("#pet3-cur-grade")).toHaveValue("藍");
  await expect(page.locator("#pet2-cur-grade")).toHaveValue("未培養");
});

test("超限舊存檔：保留原始值、禁止計算、不自動修正", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv2": "10", "pet1-cur-lv1": "10", "pet1-cur-lv0": "9",
  });
  await expect(page.locator("#pet1-body")).toBeVisible();
  await expect(page.locator("#pet1-summary")).toContainText("需修正");
  await expect(page.locator("#pet1-errors")).toContainText("突破仙品須天地人全部達 10 級");
  await expect(page.locator("#out-summary")).toContainText("禁止計算");
  await expect(page.locator("#pet1-cur-lv0")).toHaveValue("9");
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  expect(saved["pet1-cur-lv0"]).toBe("9"); // 未被自動補滿或截斷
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

test("清空設定：二次確認、目前與目標都恢復預設、方案不動、重新整理維持", async ({ page }) => {
  const presets = [{ id: 1, name: "舊方案", state: { "pet1-cur-grade": "仙品" }, updated_at: 1 }];
  await open(page, {
    "pet1-cur-grade": "仙品", "pet1-cur-lv0": "10", "pet1-cur-lv1": "10", "pet1-cur-lv2": "10",
    "pet1-tgt-grade": "仙品+2", "pet1-tgt-lv0": "20", "pet3-cur-grade": "藍",
  }, presets);
  const presetBefore = await page.evaluate((k) => localStorage.getItem(k), PRESETS_KEY);
  await page.click("#btn-reset");
  await expect(page.locator("#btn-reset")).toHaveText("確認清空");
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("仙品");
  await page.click("#btn-reset");
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet3-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet1-tgt-grade")).toHaveValue("維持原狀");
  await expect(page.locator("#reset-notice")).toContainText("已清空目前輸入，方案未變更。");
  expect(await page.evaluate((k) => localStorage.getItem(k), PRESETS_KEY)).toBe(presetBefore);
  await page.reload();
  await expect(page.locator("#pet1-cur-grade")).toHaveValue("無寵物");
  await expect(page.locator("#pet1-tgt-grade")).toHaveValue("維持原狀");
});

test("清除個別修改（案例A）＋新版存檔值域", async ({ page }) => {
  await open(page, {
    "pet1-cur-grade": "靈品+5", "pet1-cur-lv2": "6", "pet1-cur-lv1": "7", "pet1-cur-lv0": "8",
    "pet1-tgt-grade": "仙品", "pet1-tgt-lv2": "6", "pet1-tgt-lv1": "7", "pet1-tgt-lv0": "8",
  });
  await expect(page.locator("#hint-pet1")).toContainText("一階化形");
  await page.click("#result-details summary");
  await expect(page.locator("#out-summary")).toContainText("尚缺");
  await page.click("#pet1-clear-tgt");
  await page.click("#pet1-clear-tgt");
  await expect(page.locator("#pet1-tgt-grade")).toHaveValue("維持原狀");
  expect(await page.$eval("#pet1-tgt-grade", (s) => s.options[s.selectedIndex].textContent)).toBe("靈品+5");
  await expect(page.locator("#pet1-clear-tgt")).toBeDisabled();
  // 新版存入的值必須全部落在 v38 值域（舊分頁／回滾開啟相容）
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STATE_KEY);
  for (const [k, v] of Object.entries(saved)) {
    if (/-grade$/.test(k)) {
      const allowed = k.includes("-tgt-") ? ["維持原狀", ...V38_GRADES] : V38_GRADES;
      expect(allowed, k + "=" + v).toContain(v);
    } else if (/-lv\d$/.test(k)) {
      const allowed = k.includes("-tgt-") ? ["維持原狀", ...V38_LVS] : V38_LVS;
      expect(allowed, k + "=" + v).toContain(v);
    }
  }
});

// 第二批複審必修：.cs-listbox 底色不得半透明（淺色 --surface 為 rgba .86，
// 須以 linear-gradient 疊在不透明 --bg 上合成不透明底色，後方文字不得透出）。
async function listboxBgAlpha(page) {
  const list = page.locator("#pet1-cur-grade-cs-list");
  await expect(list).toBeVisible();
  return list.evaluate((el) => {
    const c = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
    if (!c) return -1;
    const parts = c[1].split(",").map((s) => parseFloat(s));
    return parts.length === 4 ? parts[3] : 1;
  });
}

test("下拉清單底色不透明：淺色主題", async ({ page }) => {
  await open(page);
  await page.evaluate(() => localStorage.setItem("shuaguai.theme.v1", "light"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  if (await page.locator("#pet1-body").evaluate((el) => el.hidden)) {
    await page.click("#pet1-toggle");
  }
  await expect(page.locator("#pet1-body")).toBeVisible();
  await page.locator("#pet1-cur-grade").dispatchEvent("mousedown");
  expect(await listboxBgAlpha(page)).toBe(1);
});

test.describe("跟隨系統深色", () => {
  test.use({ colorScheme: "dark" });
  test("下拉清單底色不透明：跟隨系統深色（未手動選主題）", async ({ page }) => {
    await open(page);
    const hasTheme = await page.evaluate(() => document.documentElement.hasAttribute("data-theme"));
    expect(hasTheme).toBe(false);
    if (await page.locator("#pet1-body").evaluate((el) => el.hidden)) {
      await page.click("#pet1-toggle");
    }
    await expect(page.locator("#pet1-body")).toBeVisible();
    await page.locator("#pet1-cur-grade").dispatchEvent("mousedown");
    expect(await listboxBgAlpha(page)).toBe(1);
  });
});

test("計算明細：三隻靈獸的本體同一排、不超出框（宇澤 2026-12-25）", async ({ page }) => {
  await open(page, { "pet1-cur-grade": "白", "pet1-tgt-grade": "靈品+5", "pet2-cur-grade": "紫+2", "pet2-tgt-grade": "白" });
  await page.click("#result-details summary");
  for (const width of [320, 360, 411, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    const at = await page.locator("#out-body .stat").evaluateAll((l) => l.map((e) => ({ y: Math.round(e.getBoundingClientRect().y), fit: e.scrollWidth <= e.clientWidth, lines: e.querySelector(".v").innerText.split("\n").length })));
    expect(at.length).toBe(3); expect(new Set(at.map((x) => x.y)).size).toBe(1); expect(at.every((x) => x.fit && x.lines === 3)).toBe(true);
  }
});

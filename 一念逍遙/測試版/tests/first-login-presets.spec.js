// P-BUG-005 回歸（v3.1.1）：新裝置／新帳號首次登入時，方案「載入／儲存」按了沒反應，
// 重新整理後才正常。根因：test-auth-changed 處理器把 baseline 設成 null（新帳號尚無
// baselineState），之後 isDirty() 讀 baseline[id] 丟錯，點擊在改動資料前就中斷。
// 修法（Claude review-v310-final.md 規格）：處理器改 baseline=lsGet(…,null)||getState()。
// 本檔模擬首次登入：以 __setAuthUid 切到從未用過的帳號（該帳號 scope 只有方案、
// 沒有 baselineState），解除雲端載入鎖定後，不重新整理直接點載入／儲存。
// 刷怪頁一併查核：其 resetForAuth 本有 if(!baselineState) fallback，結論為不受影響，
// 本檔留一條查核測試防回歸。
// 不連 Firebase（isolateOnline 阻擋 gstatic）、無憑證。
// 執行：npx playwright test first-login-presets.spec.js
"use strict";
const { test, expect } = require("@playwright/test");
const { isolateOnline } = require("./isolate-online");
isolateOnline(test);

const TEST_BASE = (process.env.BASE_URL || "http://127.0.0.1:4173/" + encodeURIComponent("一念逍遙") + "/" + encodeURIComponent("測試版") + "/").replace(/\/?$/, "/");
const FORMAL_BASE = /\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\/$/i.test(TEST_BASE) ? new URL("../", TEST_BASE).href : TEST_BASE;
const UID = "u-pbug005-first";
const PRESET_NAME = "首登方案";

// 三頁共用同一方案模組寫法：prefix 為儲存鍵前綴，field 為可斷言的欄位。
const CALCS = [
  { label: "寵物", dir: "寵物計算機", prefix: "chongwu", field: "pet1-cur-grade", seed: "藍", changed: "紫" },
  { label: "萬妖果", dir: "萬妖果計算機", prefix: "wanyaoguo", field: "in-progress", seed: "42", changed: "43" },
  { label: "星痕", dir: "星痕計算機", prefix: "xinghen", field: "xh-attr-0", seed: "12345", changed: "6.2" },
  { label: "裝備", dir: "裝備計算機", prefix: "zhuangbei", field: "cur-lv", seed: "40", changed: "41" },
  { label: "禮包", dir: "禮包計算機", prefix: "libao", field: "in-twd", seed: "2900", changed: "3000", testOnly: true },
];

function pageUrl(base, dir) { return base + encodeURIComponent(dir) + "/"; }

async function openFresh(page, url) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  await page.addInitScript(() => {
    try {
      if (sessionStorage.getItem("__pbug005Seeded")) return;
      sessionStorage.setItem("__pbug005Seeded", "1");
      if (sessionStorage.getItem("__pbug005Seeded") !== "1") return;
    } catch (e) { return; }
    localStorage.clear();
  });
  await page.goto(url);
  return errors;
}

// 方案區預設收合，先展開（同 ui-playwright.spec.js 的 openCalc 做法）。
async function expandPresets(page) {
  const toggle = page.locator("#preset-toggle");
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(page.locator("#preset-body")).toBeVisible();
}

// 種入新帳號 scope 的方案（只有 presets，故意不種 baselineState），再模擬首次登入。
// 測試版頁面的儲存鍵另有環境前綴 test:（env），正式版為空字串。
async function simulateFirstLogin(page, env, prefix, field, seedValue) {
  const preset = { id: 987654321, name: PRESET_NAME, state: { [field]: seedValue }, updated_at: 1700000000000 };
  await page.evaluate(([envP, uid, pfx, p]) => {
    localStorage.setItem(envP + uid + ":" + pfx + ".presets.v1", JSON.stringify([p]));
    localStorage.removeItem(envP + uid + ":" + pfx + ".baselineState.v1");
    window.__setAuthUid(uid);
    if (window.__cloudInitDone) window.__cloudInitDone();
  }, [env, UID, prefix, preset]);
}

async function storedPresets(page, env, prefix) {
  return page.evaluate(([envP, uid, pfx]) => {
    const raw = localStorage.getItem(envP + uid + ":" + pfx + ".presets.v1");
    return raw ? JSON.parse(raw) : null;
  }, [env, UID, prefix]);
}

for (const base of [{ name: "正式版", url: FORMAL_BASE, env: "" }, { name: "測試版", url: TEST_BASE, env: "test:" }]) {
  for (const calc of CALCS) {
    if (calc.testOnly && !base.env) continue;
    test(`P-BUG-005 ${base.name}${calc.label}：首次登入不重新整理即可載入方案`, async ({ page }) => {
      const errors = await openFresh(page, pageUrl(base.url, calc.dir));
      await expandPresets(page);
      await simulateFirstLogin(page, base.env, calc.prefix, calc.field, calc.seed);
      const row = page.locator("#preset-list .preset-row", { hasText: PRESET_NAME });
      await expect(row).toHaveCount(1);
      await row.getByRole("button", { name: "載入方案 " + PRESET_NAME }).click();
      await row.getByRole("button", { name: "確認載入方案 " + PRESET_NAME }).click();
      await expect(page.locator("#" + calc.field)).toHaveValue(calc.seed);
      expect(errors).toEqual([]);
    });

    test(`P-BUG-005 ${base.name}${calc.label}：首次登入不重新整理即可儲存方案`, async ({ page }) => {
      const errors = await openFresh(page, pageUrl(base.url, calc.dir));
      await expandPresets(page);
      await simulateFirstLogin(page, base.env, calc.prefix, calc.field, calc.seed);
      const row = page.locator("#preset-list .preset-row", { hasText: PRESET_NAME });
      await expect(row).toHaveCount(1);
      await row.getByRole("button", { name: "載入方案 " + PRESET_NAME }).click();
      await row.getByRole("button", { name: "確認載入方案 " + PRESET_NAME }).click();
      await expect(page.locator("#" + calc.field)).toHaveValue(calc.seed);
      // 改欄位後按該方案的「儲存」：第一次確認、第二次寫入目前設定
      const el = page.locator("#" + calc.field);
      if (calc.prefix === "libao" && await el.isHidden()) await page.click("#sec-set .collapse-head"); // 禮包的買代金收在「設定」卡片裡
      if (await el.evaluate((e) => e.tagName === "SELECT")) await el.selectOption(calc.changed); else await el.fill(calc.changed);
      await page.dispatchEvent("#" + calc.field, "input");
      await row.getByRole("button", { name: "以目前設定儲存方案 " + PRESET_NAME }).click();
      await row.getByRole("button", { name: "確認以目前設定儲存方案 " + PRESET_NAME }).click();
      const presets = await storedPresets(page, base.env, calc.prefix);
      expect(presets).toHaveLength(1);
      expect(String(presets[0].state[calc.field])).toBe(calc.changed);
      expect(errors).toEqual([]);
    });
  }

  // 刷怪查核：resetForAuth 對 baselineState 有 fallback，首次登入儲存／載入應正常。
  test(`P-BUG-005 查核 ${base.name}刷怪：首次登入儲存／載入正常（不受影響）`, async ({ page }) => {
    const errors = await openFresh(page, pageUrl(base.url, "刷怪計算機"));
    await expandPresets(page);
    await page.evaluate(([envP, uid]) => {
      localStorage.removeItem(envP + uid + ":shuaguai.baselineState.v1");
      localStorage.removeItem(envP + uid + ":shuaguai.presets.v1");
      window.__setAuthUid(uid);
      // 線上由 __onAuthSwitch 呼叫 bridge.resetForAuth；測試環境 Firebase 被隔離，直接呼叫模擬同一路徑
      if (window.__shuaguaiSyncBridge && window.__shuaguaiSyncBridge.resetForAuth) window.__shuaguaiSyncBridge.resetForAuth();
      if (window.__cloudInitDone) window.__cloudInitDone();
    }, [base.env, UID]);
    await page.fill("#preset-name", PRESET_NAME);
    await page.click("#btn-save-preset");
    const presets = await page.evaluate(([envP, uid]) => {
      const raw = localStorage.getItem(envP + uid + ":shuaguai.presets.v1");
      return raw ? JSON.parse(raw) : null;
    }, [base.env, UID]);
    expect(presets).toHaveLength(1);
    expect(presets[0].name).toBe(PRESET_NAME);
    const row = page.locator("#preset-list .preset-row", { hasText: PRESET_NAME });
    await expect(row).toHaveCount(1);
    await row.getByRole("button", { name: "載入方案 " + PRESET_NAME }).click();
    await expect(row).toHaveClass(/current/);
    expect(errors).toEqual([]);
  });
}

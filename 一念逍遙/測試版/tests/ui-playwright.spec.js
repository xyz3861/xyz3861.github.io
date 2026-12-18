// v11 瀏覽器回歸測試（Playwright，真實渲染 + computed style）
//
// 執行方式（在 tests/ 目錄）：
//   npm install            # 安裝 @playwright/test（devDependency）
//   npx playwright install chromium
//   BASE_URL=https://xyz3861.github.io/一念逍遙/測試版/ npx playwright test ui-playwright.spec.js
// 本機靜態伺服器亦可：先在測試版目錄起 server，再把 BASE_URL 指過去。
// 注意：以訪客（未登入）身分操作，方案只存本機 test:guest 命名空間，不碰雲端資料。
const { test, expect } = require('@playwright/test');

const BASE = (process.env.BASE_URL || 'https://xyz3861.github.io/一念逍遙/測試版/').replace(/\/?$/, '/');
const CALCS = ['刷怪計算機', '萬妖果計算機', '星痕計算機', '寵物計算機'];
const SPECIAL_NAMES = ['錯誤', '失敗', '無效', '請輸入', '再按一次', '確認取代', '一般中文', 'English', '123', '😀🎉'];

// 亮色 / 深色提示顏色（shared/common.css 定義）
const COLOR = {
  light: { success: 'rgb(20, 113, 63)', warning: 'rgb(154, 98, 0)', error: 'rgb(180, 35, 24)' },
  dark: { success: 'rgb(95, 213, 152)', warning: 'rgb(255, 198, 92)', error: 'rgb(255, 154, 143)' },
};

function noticeLocator(page, calc) {
  // 刷怪成功/警告在 #notice、錯誤在 #preset-error；其餘三頁共用 #preset-notice
  return calc === '刷怪計算機'
    ? page.locator('#notice:not([hidden]), #preset-error:not([hidden])').first()
    : page.locator('#preset-notice');
}

async function openCalc(page, calc, theme) {
  if (theme) {
    await page.addInitScript(t => {
      try { localStorage.setItem('test:shuaguai.theme.v1', t); } catch (e) {}
    }, theme);
  }
  await page.goto(BASE + encodeURIComponent(calc) + '/');
  const toggle = page.locator('#preset-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(page.locator('#preset-body')).toBeVisible();
  await expect(page.locator('#preset-chev')).toHaveText('▲');
}

async function createPreset(page, name) {
  await page.fill('#preset-name', name);
  await page.click('#btn-save-preset');
}

function rowByName(page, name) {
  return page.locator('.preset-row', { has: page.locator('.pname', { hasText: name }) }).first();
}

async function expectNotice(page, calc, kind, color) {
  const n = noticeLocator(page, calc);
  await expect(n).toBeVisible();
  await expect(n).toHaveClass(new RegExp('kind-' + kind));
  const actual = await n.evaluate(el => getComputedStyle(el).color);
  expect(actual).toBe(color);
}

for (const calc of CALCS) {
  test.describe(calc, () => {
    test('特殊名稱成功提示為綠、目前方案標記與切換、錯誤/警告顏色', async ({ page }) => {
      await openCalc(page, calc, 'light');

      // 空白名稱 → 紅色 error
      await page.fill('#preset-name', '');
      await page.click('#btn-save-preset');
      await expectNotice(page, calc, 'error', COLOR.light.error);

      // 建立特殊名稱方案「錯誤」→ 成功提示必須是綠色（v11 明確狀態優先）
      await createPreset(page, '錯誤');
      await expectNotice(page, calc, 'success', COLOR.light.success);
      await expect(page.locator('.preset-row.current')).toHaveCount(1);
      await expect(rowByName(page, '錯誤')).toHaveClass(/current/);
      const cur = rowByName(page, '錯誤');
      const border = await cur.evaluate(el => getComputedStyle(el).borderTopColor);
      expect(border).toBe(COLOR.light.success);
      const pnameColor = await cur.locator('.pname').evaluate(el => getComputedStyle(el).color);
      expect(pnameColor).toBe(COLOR.light.success);

      // 第二個方案 → current 跟著切換，仍恰一張
      await createPreset(page, '一般方案');
      await expectNotice(page, calc, 'success', COLOR.light.success);
      await expect(page.locator('.preset-row.current')).toHaveCount(1);
      await expect(rowByName(page, '一般方案')).toHaveClass(/current/);

      // 載入「錯誤」→ 警告橘黃（確認步驟）後成功綠色，current 切回
      const row = rowByName(page, '錯誤');
      await row.getByRole('button', { name: /^載入/ }).click();
      await expectNotice(page, calc, 'warning', COLOR.light.warning);
      for (let i = 0; i < 3; i++) {
        const confirm = rowByName(page, '錯誤').getByRole('button', { name: /確認|載入/ }).first();
        if (await page.locator('.preset-row.current .pname', { hasText: '錯誤' }).count()) break;
        await confirm.click();
      }
      await expectNotice(page, calc, 'success', COLOR.light.success);
      await expect(page.locator('.preset-row.current')).toHaveCount(1);
      await expect(rowByName(page, '錯誤')).toHaveClass(/current/);

      // 刪除第一按 → 橘黃警告；重新整理後方案與 current 保留、警告清除
      await rowByName(page, '一般方案').getByRole('button', { name: /^刪除/ }).click();
      await expectNotice(page, calc, 'warning', COLOR.light.warning);
      await page.reload();
      const toggle = page.locator('#preset-toggle');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
      await expect(page.locator('.preset-row')).toHaveCount(2);
      await expect(page.locator('.preset-row.current')).toHaveCount(1);
      await expect(rowByName(page, '錯誤')).toHaveClass(/current/);
    });

    test('改名取消恢復、改名為特殊名稱成功為綠', async ({ page }) => {
      await openCalc(page, calc, 'light');
      await createPreset(page, '原名');
      const row = rowByName(page, '原名');
      await row.getByRole('button', { name: /^改名/ }).click();
      await expect(page.locator(calc === '刷怪計算機' ? 'input.rename-input' : 'input.rename')).toBeVisible();
      await page.getByRole('button', { name: calc === '刷怪計算機' ? '取消改名' : '取消', exact: true }).click();
      await expect(page.locator(calc === '刷怪計算機' ? 'input.rename-input' : 'input.rename')).toHaveCount(0);
      await expect(rowByName(page, '原名')).toBeVisible();

      await rowByName(page, '原名').getByRole('button', { name: /^改名/ }).click();
      await page.fill(calc === '刷怪計算機' ? 'input.rename-input' : 'input.rename', '失敗');
      await page.getByRole('button', { name: '確認改名' }).click();
      await expectNotice(page, calc, 'success', COLOR.light.success);
      await expect(rowByName(page, '失敗')).toHaveClass(/current/);
    });

    test('深色模式提示與目前方案顏色', async ({ page }) => {
      await openCalc(page, calc, 'dark');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await createPreset(page, '無效');
      await expectNotice(page, calc, 'success', COLOR.dark.success);
      const border = await page.locator('.preset-row.current')
        .evaluate(el => getComputedStyle(el).borderTopColor);
      expect(border).toBe(COLOR.dark.success);
      await page.fill('#preset-name', '');
      await page.click('#btn-save-preset');
      await expectNotice(page, calc, 'error', COLOR.dark.error);
    });

    test('手機寬度方案列不重疊', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openCalc(page, calc, 'light');
      await createPreset(page, '手機方案');
      const box = await page.locator('.preset-row.current').boundingBox();
      expect(box.width).toBeLessThanOrEqual(390);
      const buttons = page.locator('.preset-row.current button');
      const count = await buttons.count();
      expect(count).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < count; i++) {
        const b = await buttons.nth(i).boundingBox();
        expect(b.x + b.width).toBeLessThanOrEqual(391);
      }
    });
  });
}

test('特殊名稱逐一建立成功提示皆為綠（萬妖果代表頁）', async ({ page }) => {
  await openCalc(page, '萬妖果計算機', 'light');
  for (const name of SPECIAL_NAMES) {
    await createPreset(page, name);
    await expectNotice(page, '萬妖果計算機', 'success', COLOR.light.success);
    await expect(page.locator('.preset-row.current')).toHaveCount(1);
  }
});

// ---- v12 新增 ----
for (const calc of CALCS) {
  test(calc + ' 本機儲存容量不足：不顯示成功、草稿保留、重新整理不殘留', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (window.__quotaFail && /presets|deletedPresets|baselineState|activePresetId/.test(k)) {
          const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
        }
        return orig.call(this, k, v);
      };
    });
    await openCalc(page, calc, 'light');
    await createPreset(page, '原有方案');
    await expectNotice(page, calc, 'success', COLOR.light.success);
    await page.evaluate(() => { window.__quotaFail = true; });
    await createPreset(page, '存不進去');
    await expectNotice(page, calc, 'error', COLOR.light.error);
    await expect(page.locator('#preset-name')).toHaveValue('存不進去'); // 草稿保留
    await page.reload();
    const toggle = page.locator('#preset-toggle');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await expect(page.locator('.preset-row')).toHaveCount(1); // 失敗的新增不殘留、原方案保留
    await expect(rowByName(page, '原有方案')).toBeVisible();
  });
}

test('刷怪 320~1920px 八種寬度無水平溢出', async ({ page }) => {
  for (const w of [320, 360, 390, 412, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.goto(BASE + encodeURIComponent('刷怪計算機') + '/');
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw, 'width ' + w).toBeLessThanOrEqual(w + 1);
  }
});

for (const calc of CALCS) {
  for (const theme of ['light', 'dark']) {
    test(calc + ' ' + theme + ' 全部特殊名稱成功為綠', async ({ page }) => {
      await openCalc(page, calc, theme);
      for (const name of SPECIAL_NAMES) {
        await createPreset(page, name);
        await expectNotice(page, calc, 'success', COLOR[theme].success);
      }
    });
  }
}

// 刪除紀錄多裝置同步需 Firebase Emulator/雙帳號環境，瀏覽器訪客模式無法驗證；
// 邏輯回歸見 preset-sync.test.js 情境7~9。此處明確 skip，不標示通過。
test.skip('刪除紀錄多裝置同步（需 Emulator）', async () => {});

// ---- v13 新增：逐鍵寫入失敗完整還原（Ghost 復活情境）----
const PREFIX = { '刷怪計算機': 'shuaguai', '萬妖果計算機': 'wanyaoguo', '星痕計算機': 'xinghen', '寵物計算機': 'chongwu' };
const FAIL_KEYS = ['presets.v1', 'presetsBackup.v1', 'deletedPresets.v1', 'activePresetId.v1', 'baselineState.v1'];
async function presetKeysSnapshot(page, calc) {
  return page.evaluate(prefix => {
    const o = {};
    for (const suf of ['presets.v1','presetsBackup.v1','deletedPresets.v1','activePresetId.v1','baselineState.v1']) {
      o[suf] = localStorage.getItem('test:guest:' + prefix + '.' + suf);
    }
    return o;
  }, PREFIX[calc]);
}
for (const calc of CALCS) {
  for (const failKey of FAIL_KEYS) {
    test(calc + ' 首次新增於 ' + failKey + ' 寫入失敗：全鍵還原、重新整理無 Ghost', async ({ page }) => {
      await page.addInitScript(() => {
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (window.__failSuffix && k.endsWith(window.__failSuffix)) {
            const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
          }
          return orig.call(this, k, v);
        };
      });
      await openCalc(page, calc, 'light');
      const before = await presetKeysSnapshot(page, calc);
      await page.evaluate(suf => { window.__failSuffix = suf; }, '.' + failKey);
      await createPreset(page, 'Ghost');
      await expectNotice(page, calc, 'error', COLOR.light.error);
      await expect(page.locator('#preset-name')).toHaveValue('Ghost'); // 草稿保留
      expect(await presetKeysSnapshot(page, calc)).toEqual(before); // 完整原始值比對
      await page.reload();
      const toggle = page.locator('#preset-toggle');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
      await expect(page.locator('.preset-row')).toHaveCount(0); // 合併後不復活
      const after = await presetKeysSnapshot(page, calc);
      expect(after['presetsBackup.v1'] || '').not.toContain('Ghost');
    });
  }
  test(calc + ' 已有方案時 activePresetId 失敗新增：原方案與全鍵保留', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (window.__failSuffix && k.endsWith(window.__failSuffix)) {
          const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
        }
        return orig.call(this, k, v);
      };
    });
    await openCalc(page, calc, 'light');
    await createPreset(page, '原有方案');
    await expectNotice(page, calc, 'success', COLOR.light.success);
    const before = await presetKeysSnapshot(page, calc);
    await page.evaluate(() => { window.__failSuffix = '.activePresetId.v1'; });
    await createPreset(page, 'Ghost');
    await expectNotice(page, calc, 'error', COLOR.light.error);
    expect(await presetKeysSnapshot(page, calc)).toEqual(before);
    await page.reload();
    const toggle = page.locator('#preset-toggle');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await expect(page.locator('.preset-row')).toHaveCount(1);
    await expect(rowByName(page, '原有方案')).toHaveClass(/current/);
  });
}

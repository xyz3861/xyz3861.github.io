// v11 瀏覽器回歸測試（Playwright，真實渲染 + computed style）
//
// 執行方式（在 tests/ 目錄）：
//   npm install            # 安裝 @playwright/test（devDependency）
//   npx playwright install chromium
//   npx playwright test ui-playwright.spec.js（playwright.config.js 自動起本機靜態伺服器測本次 checkout）
// 如需測線上站，可另設 BASE_URL=https://xyz3861.github.io/一念逍遙/測試版/
// 注意：以訪客（未登入）身分操作，方案只存本機 test:guest 命名空間，不碰雲端資料。
const { test, expect } = require('@playwright/test');
const { isolateOnline } = require('./isolate-online');
isolateOnline(test);

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4173/' + encodeURIComponent('一念逍遙') + '/' + encodeURIComponent('測試版') + '/').replace(/\/?$/, '/');
const CALCS = ['刷怪計算機', '萬妖果計算機', '星痕計算機', '寵物計算機', '裝備計算機', '禮包計算機'];
const SPECIAL_NAMES = ['錯誤', '失敗', '無效', '請輸入', '再按一次', '確認取代', '一般中文', 'English', '123', '😀🎉'];

// 亮色 / 深色提示顏色（shared/common.css 定義）
const COLOR = {
  /* 2026-12-24 宇澤：按鈕提示全站同一個顏色（金），只有失敗用紅色；current 是「目前方案」那一列的綠框 */
  light: { success: 'rgb(87, 64, 0)', warning: 'rgb(87, 64, 0)', error: 'rgb(138, 24, 16)', current: 'rgb(11, 82, 48)' },
  dark: { success: 'rgb(227, 200, 120)', warning: 'rgb(227, 200, 120)', error: 'rgb(255, 154, 143)', current: 'rgb(95, 213, 152)' },
};

function noticeLocator(page, calc) {
  return page.locator('#preset-notice'); /* 五台同一個位置（shared/calc-ui.js） */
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
    test('特殊名稱成功提示為金、目前方案標記與切換、錯誤/警告顏色', async ({ page }) => {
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
      expect(border).toBe(COLOR.light.current);
      const pnameColor = await cur.locator('.pname').evaluate(el => getComputedStyle(el).color);
      expect(pnameColor).toBe(COLOR.light.current);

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

    test('改名取消恢復、改名為特殊名稱成功為金', async ({ page }) => {
      await openCalc(page, calc, 'light');
      await createPreset(page, '原名');
      const row = rowByName(page, '原名');
      await row.getByRole('button', { name: /^改名/ }).click();
      await expect(page.locator('input.rename')).toBeVisible();
      await page.getByRole('button', { name: '取消改名', exact: true }).click();
      await expect(page.locator('input.rename')).toHaveCount(0);
      await expect(rowByName(page, '原名')).toBeVisible();

      await rowByName(page, '原名').getByRole('button', { name: /^改名/ }).click();
      await page.fill('input.rename', '失敗');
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
      expect(border).toBe(COLOR.dark.current);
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

test('特殊名稱逐一建立成功提示皆為金（萬妖果代表頁）', async ({ page }) => {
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
    test(calc + ' ' + theme + ' 全部特殊名稱成功為金', async ({ page }) => {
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
const PREFIX = { '刷怪計算機': 'shuaguai', '萬妖果計算機': 'wanyaoguo', '星痕計算機': 'xinghen', '寵物計算機': 'chongwu', '裝備計算機': 'zhuangbei', '禮包計算機': 'libao' };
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

// ---- v16 新增：目錄排序帳號隔離/雲端確認/失敗保護（假 Firebase，不碰真實資料）----
const MENU_IDS = { '刷怪計算機': 'shuaguai', '萬妖果計算機': 'wanyaoguo', '星痕計算機': 'xinghen', '寵物計算機': 'chongwu', '裝備計算機': 'zhuangbei', '禮包計算機': 'libao' };
async function installMenuFake(page, seed) {
  await page.addInitScript(s => {
    try {
      localStorage.setItem('test:firebaseProject', 'yinian-test'); /* 已換過資料庫、登入中的裝置；第一次換由 dual-project.spec.js 驗證 */
      localStorage.setItem('test:currentUid', s.uid);
      Object.keys(s.orders || {}).forEach(uid => {
        const key = 'test:' + uid + ':shuaguai.menuOrder.v1';
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, JSON.stringify({ order: s.orders[uid][0], updatedAt: s.orders[uid][1] }));
        }
      });
    } catch (e) {}
  }, seed);
  await page.route(/gstatic\.com\/firebasejs\/.*\.js/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      if (!window.__fakeFirebaseInstalled) {
        window.__fakeFirebaseInstalled = true;
        var initialUid = 'guest';
        try { initialUid = localStorage.getItem('test:currentUid') || 'guest'; } catch (e) {}
        var state = window.__fakeFirebase = {
          authCbs: [], subs: {}, writes: [], writeFailures: 0,
          currentUser: initialUid === 'guest' ? null : { uid: initialUid, email: initialUid + '@example.test' }
        };
        var authObj = {
          get currentUser() { return state.currentUser; },
          onAuthStateChanged: function (cb) {
            state.authCbs.push(cb);
            queueMicrotask(function () { cb(state.currentUser); });
            return function () { state.authCbs = state.authCbs.filter(function (x) { return x !== cb; }); };
          },
          getRedirectResult: function () { return Promise.resolve(null); },
          signOut: function () { window.__fakeEmitAuth('guest'); return Promise.resolve(); },
          signInWithPopup: function () { return Promise.resolve(); },
          signInWithRedirect: function () { return Promise.resolve(); }
        };
        function makeDoc(collection, id) {
          var ref = {
            set: function (data) {
              if (collection === 'users-test') state.writes.push({ uid: id, data: JSON.parse(JSON.stringify(data)) });
              var fail = state.writeFailures > 0;
              if (fail) state.writeFailures--;
              var delay = state.writeDelayMs || 0;
              var settle = function () {
                if (fail) { var err = new Error('unavailable'); err.code = 'unavailable'; throw err; }
              };
              if (delay) return new Promise(function (res, rej) {
                setTimeout(function () { try { settle(); res(); } catch (e) { rej(e); } }, delay);
              });
              try { settle(); } catch (e) { return Promise.reject(e); }
              return Promise.resolve();
            },
            update: function () { return Promise.resolve(); },
            delete: function () { return Promise.resolve(); },
            onSnapshot: function () {
              var args = Array.prototype.slice.call(arguments);
              var cb = args.filter(function (x) { return typeof x === 'function'; })[0];
              var errCb = args.filter(function (x) { return typeof x === 'function'; })[1];
              var key = collection + '/' + id;
              var entry = { cb: cb, errCb: errCb };
              (state.subs[key] = state.subs[key] || []).push(entry);
              return function () { state.subs[key] = (state.subs[key] || []).filter(function (x) { return x !== entry; }); };
            }
          };
          ref.ref = ref;
          return ref;
        }
        function makeCollection(name) {
          var q = {
            doc: function (id) { return makeDoc(name, id); },
            orderBy: function () { return q; },
            where: function () { return q; },
            limit: function () { return q; },
            add: function () { return Promise.resolve({ id: 'fake' }); },
            onSnapshot: function (cb) {
              cb({ empty: true, forEach: function () {} });
              return function () {};
            }
          };
          return q;
        }
        var firestoreObj = { collection: function (name) { return makeCollection(name); } };
        window.firebase = {
          apps: [],
          initializeApp: function () { this.apps = [{}]; return {}; },
          auth: function () { return authObj; },
          firestore: function () { return firestoreObj; }
        };
        window.firebase.auth.GoogleAuthProvider = function () {};
        window.__fakeEmitAuth = function (uid) {
          state.currentUser = uid === 'guest' ? null : { uid: uid, email: uid + '@example.test' };
          state.authCbs.slice().forEach(function (cb) { cb(state.currentUser); });
        };
        window.__fakeEmitDoc = function (collection, id, data, fromCache, hasPendingWrites) {
          var key = collection + '/' + id;
          (state.subs[key] || []).slice().forEach(function (entry) {
            entry.cb({
              exists: !!data,
              data: function () { return data; },
              metadata: { fromCache: !!fromCache, hasPendingWrites: !!hasPendingWrites }
            });
          });
        };
        window.__fakeSubCount = function (collection, id) {
          return (state.subs[collection + '/' + id] || []).length;
        };
      }
    `
  }));
}
async function cardOrder(page) {
  const hrefs = await page.locator('.list a.tool').evaluateAll(els => els.map(a => decodeURIComponent(a.getAttribute('href') || '')));
  return hrefs.map(h => Object.keys(MENU_IDS).find(name => h.includes(name))).map(name => MENU_IDS[name]);
}
async function sidebarOrder(page) {
  const hrefs = await page.locator('#sidebar a.sub:not(.admin-only)').evaluateAll(els => els.map(a => decodeURIComponent(a.getAttribute('href') || '')));
  return hrefs.map(h => Object.keys(MENU_IDS).find(name => h.includes(name))).filter(Boolean).map(name => MENU_IDS[name]);
}
async function waitMenuSub(page, uid) {
  await page.waitForFunction(u => window.__fakeSubCount && window.__fakeSubCount('users-test', u) > 0, uid);
}
async function emitMenuSnapshot(page, uid, order, updatedAt, fromCache, hasPendingWrites) {
  await page.evaluate(({ uid, order, updatedAt, fromCache, hasPendingWrites }) => {
    window.__fakeEmitDoc('users-test', uid,
      order ? { testMenuOrder: order, testMenuOrderUpdatedAt: updatedAt } : null, fromCache, hasPendingWrites);
  }, { uid, order, updatedAt, fromCache, hasPendingWrites });
}

test('v16 目錄排序期間切換帳號與登出：取消草稿並載入新帳號順序', async ({ page }) => {
  const reverse = ['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao'];
  const guestOrder = ['xinghen', 'shuaguai', 'wanyaoguo', 'chongwu', 'zhuangbei', 'libao'];
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100],
    uidB: [reverse, 100],
    guest: [guestOrder, 100]
  }});
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  expect(await cardOrder(page)).toEqual(['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  await page.evaluate(() => window.__fakeEmitAuth('uidB'));
  await expect(page.locator('#menu-order-start')).toBeVisible();
  await expect(page.locator('#menu-order-done')).toBeHidden();
  await expect.poll(() => cardOrder(page)).toEqual(reverse);
  expect(await sidebarOrder(page)).toEqual(reverse);
  expect(await page.evaluate(() => window.__fakeFirebase.writes.filter(w => w.uid === 'uidB').length)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('test:uidB:shuaguai.menuOrder.v1')).order)).toEqual(reverse);

  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.evaluate(() => window.__fakeEmitAuth('guest'));
  await expect(page.locator('#menu-order-start')).toBeVisible();
  await expect(page.locator('#menu-order-done')).toBeHidden();
  await expect.poll(() => cardOrder(page)).toEqual(guestOrder);
});

test('v16 空白快取不回寫，伺服器既有排序確認後採用', async ({ page }) => {
  const reverse = ['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao'];
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', null, 0, true);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__fakeFirebase.writes.length)).toBe(0);
  await emitMenuSnapshot(page, 'uidA', reverse, 200, false);
  await expect.poll(() => cardOrder(page)).toEqual(reverse);
  expect(await page.evaluate(() => window.__fakeFirebase.writes.length)).toBe(0);
});

test('v16 本機較新排序等伺服器確認後才回寫', async ({ page }) => {
  const reverse = ['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao'];
  await installMenuFake(page, { uid: 'uidA', orders: { uidA: [reverse, 300] } });
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', null, 0, true);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__fakeFirebase.writes.length)).toBe(0);
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 200, false);
  await expect.poll(() => page.evaluate(() => window.__fakeFirebase.writes.length)).toBe(1);
  expect(await page.evaluate(() => window.__fakeFirebase.writes[0].data.testMenuOrder)).toEqual(reverse);
});

test('v16 目錄排序本機儲存失敗保留草稿，修正後可完成', async ({ page }) => {
  await installMenuFake(page, { uid: 'guest', orders: {
    guest: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await page.addInitScript(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (window.__failMenuOrder && k.includes('shuaguai.menuOrder.v1')) {
        const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
      }
      return orig.call(this, k, v);
    };
  });
  await page.goto(BASE);
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  const draft = ['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao'];
  expect(await cardOrder(page)).toEqual(draft);
  await page.evaluate(() => { window.__failMenuOrder = true; });
  await page.click('#menu-order-done');
  await expect(page.locator('#menu-order-done')).toBeVisible();
  await expect(page.locator('#menu-order-status')).toContainText('草稿已保留');
  expect(await cardOrder(page)).toEqual(draft);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('test:guest:shuaguai.menuOrder.v1')).order))
    .toEqual(['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  await page.evaluate(() => { window.__failMenuOrder = false; });
  await page.click('#menu-order-done');
  await expect(page.locator('#menu-order-start')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('test:guest:shuaguai.menuOrder.v1')).order)).toEqual(draft);
});

test('v16 目錄排序雲端寫入失敗顯示狀態並自動重試', async ({ page }) => {
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await page.evaluate(() => { window.__fakeFirebase.writeFailures = 1; });
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.click('#menu-order-done');
  await expect(page.locator('#menu-order-status')).toContainText('同步失敗');
  await expect(page.locator('#menu-order-status')).toContainText('自動重試');
  await expect.poll(() => page.evaluate(() => window.__fakeFirebase.writes.length), { timeout: 5000 }).toBe(2);
  await expect(page.locator('#menu-order-status')).toBeHidden();
});

test('v16 編輯中遠端排序更新保留草稿，取消後套用雲端', async ({ page }) => {
  const reverse = ['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao'];
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  const draft = ['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao'];
  await emitMenuSnapshot(page, 'uidA', reverse, 200, false);
  expect(await cardOrder(page)).toEqual(draft);
  await expect(page.locator('#menu-order-status')).toContainText('草稿已保留');
  await page.click('#menu-order-cancel');
  await expect.poll(() => cardOrder(page)).toEqual(reverse);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('test:uidA:shuaguai.menuOrder.v1')).order)).toEqual(reverse);
  expect(await page.evaluate(() => window.__fakeFirebase.writes.length)).toBe(0);
});


// ---- v17 新增：首頁雲端同步圖示（假 Firebase，驗圖示/提示/時間/帳號切換）----
async function syncIconState(page) {
  return page.evaluate(() => {
    const btn = document.getElementById('sync-status');
    const wrap = document.getElementById('sync-status-wrap');
    return {
      state: btn ? btn.dataset.state : null,
      label: btn ? btn.getAttribute('aria-label') : null,
      hidden: wrap ? wrap.hidden : null
    };
  });
}
async function lastSyncAt(page, uid) {
  return page.evaluate(u => Number(localStorage.getItem('test:shuaguai.lastSyncAt.home.' + u)) || 0, uid);
}
async function seedLastSync(page, uid, at) {
  await page.addInitScript(({ uid, at }) => {
    try { localStorage.setItem('test:shuaguai.lastSyncAt.home.' + uid, String(at)); } catch (e) {}
  }, { uid, at });
}

test('v17 首頁圖示：等待伺服器同步中、快取不標已同步、確認一致後已同步並更新時間', async ({ page }) => {
  const oldAt = Date.now() - 86400000;
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await seedLastSync(page, 'uidA', oldAt);
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await expect.poll(async () => (await syncIconState(page)).state).toBe('syncing');
  expect((await syncIconState(page)).label).toContain('同步中');
  // 快取快照：仍同步中，時間不更新
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, true);
  await page.waitForTimeout(150);
  expect((await syncIconState(page)).state).toBe('syncing');
  expect(await lastSyncAt(page, 'uidA')).toBe(oldAt);
  // 伺服器確認一致：已同步，時間更新，提示顯示已同步與今天時間
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  expect((await syncIconState(page)).label).toContain('已同步');
  expect(await lastSyncAt(page, 'uidA')).toBeGreaterThan(oldAt);
  await page.click('#sync-status');
  await expect(page.locator('#sync-popover')).toBeVisible();
  await expect(page.locator('#sync-popover')).toContainText('已同步');
  await expect(page.locator('#sync-popover')).toContainText('今天');
  // 離線顯示離線，重新連線先同步中、伺服器再確認後已同步
  await page.context().setOffline(true);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('offline');
  await page.context().setOffline(false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('syncing');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
});

test('v17 排序寫入失敗不更新時間、重試成功後已同步並更新時間', async ({ page }) => {
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  const syncedAt = await lastSyncAt(page, 'uidA');
  expect(syncedAt).toBeGreaterThan(0);
  await page.evaluate(() => { window.__fakeFirebase.writeFailures = 1; });
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.click('#menu-order-done');
  await expect.poll(async () => (await syncIconState(page)).state).toBe('failed');
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
  await expect.poll(async () => (await syncIconState(page)).state, { timeout: 5000 }).toBe('synced');
  expect(await lastSyncAt(page, 'uidA')).toBeGreaterThan(syncedAt);
});

test('v17 帳號切換時間隔離、舊帳號延遲寫入不污染、登出隱藏圖示', async ({ page }) => {
  const reverse = ['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao'];
  const oldB = Date.now() - 86400000;
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100],
    uidB: [reverse, 100]
  }});
  await seedLastSync(page, 'uidB', oldB);
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  const atA = await lastSyncAt(page, 'uidA');
  // A 的排序寫入延遲中切換到 B：A 寫入完成不得標 B 已同步或更新 B 時間
  await page.evaluate(() => { window.__fakeFirebase.writeDelayMs = 800; });
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.click('#menu-order-done');
  await expect.poll(async () => (await syncIconState(page)).state).toBe('syncing');
  await page.evaluate(() => window.__fakeEmitAuth('uidB'));
  await waitMenuSub(page, 'uidB');
  await expect.poll(async () => (await syncIconState(page)).state).toBe('syncing');
  await page.waitForTimeout(1100);
  expect((await syncIconState(page)).state).toBe('syncing');
  expect(await lastSyncAt(page, 'uidB')).toBe(oldB);
  // 舊帳號快照也不污染
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await page.waitForTimeout(150);
  expect((await syncIconState(page)).state).toBe('syncing');
  expect(await lastSyncAt(page, 'uidB')).toBe(oldB);
  // B 伺服器確認一致：B 已同步並更新 B 時間，A 時間不變
  await page.evaluate(() => { window.__fakeFirebase.writeDelayMs = 0; });
  await emitMenuSnapshot(page, 'uidB', reverse, 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  expect(await lastSyncAt(page, 'uidB')).toBeGreaterThan(oldB);
  expect(await lastSyncAt(page, 'uidA')).toBe(atA);
  // 登出：圖示隱藏
  await page.evaluate(() => window.__fakeEmitAuth('guest'));
  await expect.poll(async () => (await syncIconState(page)).hidden).toBe(true);
});

test('v17 編輯衝突圖示不標已同步、取消套用雲端後已同步', async ({ page }) => {
  const reverse = ['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao'];
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  const syncedAt = await lastSyncAt(page, 'uidA');
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await emitMenuSnapshot(page, 'uidA', reverse, 200, false);
  await expect(page.locator('#menu-order-status')).toContainText('草稿已保留');
  expect((await syncIconState(page)).state).toBe('syncing');
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
  await page.click('#sync-status');
  await expect(page.locator('#sync-popover')).toContainText('同步衝突');
  await page.click('#menu-order-cancel');
  await expect.poll(() => cardOrder(page)).toEqual(reverse);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
});

// ---- v18 新增：hasPendingWrites 未確認快照 ----
test('v18 未確認快照不標已同步，寫入拒絕保留舊時間', async ({ page }) => {
  const order = ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'];
  const draft = ['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao'];
  await installMenuFake(page, { uid: 'uidA', orders: { uidA: [order, 100] } });
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', order, 100, false, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  const syncedAt = await lastSyncAt(page, 'uidA');
  await page.evaluate(() => { window.__fakeFirebase.writeFailures = 1; window.__fakeFirebase.writeDelayMs = 600; });
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.click('#menu-order-done');
  const local = await page.evaluate(() => JSON.parse(localStorage.getItem('test:uidA:shuaguai.menuOrder.v1')));
  await emitMenuSnapshot(page, 'uidA', draft, local.updatedAt, false, true);
  await page.waitForTimeout(150);
  expect((await syncIconState(page)).state).toBe('syncing');
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
  await expect.poll(async () => (await syncIconState(page)).state, { timeout: 5000 }).toBe('failed');
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
});

test('v18 未確認快照後寫入成功才標已同步並更新時間', async ({ page }) => {
  const order = ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'];
  const draft = ['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao'];
  await installMenuFake(page, { uid: 'uidA', orders: { uidA: [order, 100] } });
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', order, 100, false, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  const syncedAt = await lastSyncAt(page, 'uidA');
  await page.evaluate(() => { window.__fakeFirebase.writeDelayMs = 600; });
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.click('#menu-order-done');
  const local = await page.evaluate(() => JSON.parse(localStorage.getItem('test:uidA:shuaguai.menuOrder.v1')));
  await emitMenuSnapshot(page, 'uidA', draft, local.updatedAt, false, true);
  await page.waitForTimeout(150);
  expect((await syncIconState(page)).state).toBe('syncing');
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
  await expect.poll(async () => (await syncIconState(page)).state, { timeout: 5000 }).toBe('synced');
  expect(await lastSyncAt(page, 'uidA')).toBeGreaterThan(syncedAt);
});

test('v19 離線取消排序不標已同步不更新時間、連線取消亦然、重連重新確認', async ({ page }) => {
  await installMenuFake(page, { uid: 'uidA', orders: {
    uidA: [['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100]
  }});
  await page.goto(BASE);
  await waitMenuSub(page, 'uidA');
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  const syncedAt = await lastSyncAt(page, 'uidA');
  // 連線時取消：不更新時間
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.click('#menu-order-cancel');
  await page.waitForTimeout(150);
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
  // 離線後進入排序再取消：顯示離線，不得已同步、不得更新時間
  await page.context().setOffline(true);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('offline');
  await page.click('#menu-order-start');
  await page.locator('.list .menu-order-item').first().locator('.menu-order-move').nth(2).click();
  await page.click('#menu-order-cancel');
  await page.waitForTimeout(150);
  expect((await syncIconState(page)).state).toBe('offline');
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
  // 重連：先同步中，伺服器重新確認後才已同步並更新時間
  await page.context().setOffline(false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('syncing');
  expect(await lastSyncAt(page, 'uidA')).toBe(syncedAt);
  await emitMenuSnapshot(page, 'uidA', ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'], 100, false);
  await expect.poll(async () => (await syncIconState(page)).state).toBe('synced');
  expect(await lastSyncAt(page, 'uidA')).toBeGreaterThan(syncedAt);
});

test('問題回報實際操作：首次直接create、連點防重複、失敗重試沿用ID、獨立回報新ID、未登入提示', async ({ page }) => {
  await page.goto(BASE);
  await page.click('#pr-btn');
  await expect(page.locator('#pr-panel')).toBeVisible();
  await page.selectOption('#pr-type', '計算結果錯誤');
  await page.fill('#pr-text', '測試回報內容');
  await page.evaluate(() => {
    window.__prCalls = []; window.__prGets = 0; window.__prFailFirst = true;
    window.firebase = { apps: [{}], auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u1' } }),
      firestore: Object.assign(() => ({ collection: name => ({ doc: id => ({
        get: opts => { if (name === 'feedback-test') { window.__prGets++; window.__prGetOpts = opts; }
          const c = window.__prCalls.find(x => x.id === id && x.ok);
          return Promise.resolve(c ? { exists: true, data: () => c.d } : { exists: false, data: () => ({}) }); },
        set: d => { const rec = { id, d, ok: false }; window.__prCalls.push(rec);
          return new Promise((res, rej) => setTimeout(() => {
            if (window.__prFailFirst) { window.__prFailFirst = false; rej(new Error('net')); }
            else { rec.ok = true; res(); }
          }, 200)); }
      }) }) }), { FieldValue: { serverTimestamp: () => ({ __serverTimestamp: true }) } }) };
  });
  // 首次：直接 set 不先 get；連點只一筆；失敗後 verifyServer 查無
  await page.evaluate(() => { const b = document.querySelector('#pr-send'); b.click(); b.click(); });
  await expect(page.locator('#pr-note')).toContainText('送出失敗');
  expect(await page.evaluate(() => window.__prCalls.length)).toBe(1);
  const first = await page.evaluate(() => window.__prCalls[0]);
  expect(first.d.messageSeq).toBe(0); expect(first.d.userUnreadCount).toBe(0);
  expect(first.d.adminUnreadCount).toBe(1); expect(first.d.statusSeq).toBe(0);
  expect(first.d.userStatusUnread).toBe(false); expect(first.d.sortAt).toEqual({ __serverTimestamp: true });
  // 重試同原文：沿用原 ID/payload/createdAt，先 server get 確認再 set
  const sendingState = await page.evaluate(() => { document.querySelector('#pr-send').click();
    return { text: document.querySelector('#pr-text').disabled, type: document.querySelector('#pr-type').disabled }; });
  expect(sendingState).toEqual({ text: true, type: true });
  await expect.poll(() => page.evaluate(() => window.__prCalls.filter(x=>x.ok).length)).toBe(1);
  await expect(page.locator('#pr-send')).toBeEnabled(); await expect(page.locator('#pr-text')).toBeEnabled();
  await expect(page.locator('#pr-note')).toHaveText('已送出，謝謝回報！');
  const calls = await page.evaluate(() => window.__prCalls);
  expect(calls.length).toBe(2); expect(calls[1].id).toBe(first.id);
  expect(calls[1].d).toEqual(first.d);
  expect(await page.evaluate(() => window.__prGetOpts)).toEqual({ source: 'server' });
  // 成功後同內容再送 = 獨立回報，新 ID
  await page.fill('#pr-text', '測試回報內容'); await page.click('#pr-send');
  await expect.poll(() => page.evaluate(() => window.__prCalls.length)).toBe(3);
  await expect(page.locator('#pr-send')).toBeEnabled();
  await expect(page.locator('#pr-note')).toHaveText('已送出，謝謝回報！');
  const calls2 = await page.evaluate(() => window.__prCalls);
  expect(calls2.length).toBe(3); expect(calls2[2].id).not.toBe(first.id);
  // 多筆待確認：A失敗未確認 -> B成功 -> 重試A沿用A ID，B不遺失不重複
  await page.evaluate(() => { window.__prFailFirst = true; });
  await page.fill('#pr-text', 'A回報'); await page.click('#pr-send');
  await expect(page.locator('#pr-note')).toContainText('送出失敗'); await expect(page.locator('#pr-send')).toBeEnabled();
  const aCall = await page.evaluate(() => window.__prCalls[window.__prCalls.length-1]);
  await page.fill('#pr-text', 'B回報'); await page.click('#pr-send');
  await expect.poll(() => page.evaluate(() => window.__prCalls.filter(x=>x.ok).length)).toBe(3);
  await expect(page.locator('#pr-send')).toBeEnabled();
  await page.fill('#pr-text', 'A回報'); await page.click('#pr-send');
  await expect.poll(() => page.evaluate(() => window.__prCalls.filter(x=>x.ok).length)).toBe(4);
  await expect(page.locator('#pr-send')).toBeEnabled();
  const all = await page.evaluate(() => window.__prCalls);
  expect(all[all.length-1].id).toBe(aCall.id); expect(all[all.length-1].d).toEqual(aCall.d);
  expect(new Set(all.filter(x=>x.ok).map(x=>x.id)).size).toBe(4);
  await page.evaluate(() => { window.firebase.auth = () => ({ currentUser: null }); });
  await page.fill('#pr-text', '另一則'); await page.click('#pr-send');
  await expect(page.locator('#pr-note')).toHaveText('請先登入才能送出問題回報。');
});

test('v29 我的回報：未讀優先、分頁不誤標已讀、登出重設徽章', async ({ page }) => {
  await page.addInitScript(() => {
    const items = [];
    for (let i = 0; i < 25; i++) items.push({ id: 'r' + i, text: '回報' + i, createdAt: 1000 + i, email: 'a@example.test', reply: i === 0 ? '舊回覆' : '', replyAt: i === 0 ? 5000 : 0 });
    window.__authCb = null; window.__snapCb = null; window.__whereCalls = 0;
    const mock = { apps: [{}],
      auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u29' }, onAuthStateChanged: cb => { (window.__authCbs = window.__authCbs || []).push(cb); window.__authCb = u => window.__authCbs.forEach(f => f(u)); cb({ email: 'a@example.test', uid: 'u29' }); return () => {}; } }),
      firestore: () => ({ collection: () => ({ where: () => { window.__whereCalls++; return { orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => items.forEach(d => f({ id: d.id, data: () => ({ ...d }) })) }); return () => {}; } }) }), limit: () => ({ onSnapshot: cb => { window.__snapCb = cb; cb({ forEach: f => items.forEach(d => f({ id: d.id, data: () => ({ ...d }) })) }); return () => {}; } }) }; } }) }) };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto(BASE);
  await expect(page.locator('#pr-badge')).toHaveText('1');
  await expect(page.locator('#pr-btn')).toHaveAttribute('aria-label', /1 則未讀/);
  await page.click('#pr-btn');
  // v37 預設新增回報分頁：未實際顯示我的回報前不標已讀，未讀數顯示於分頁
  await expect(page.locator('#pr-tab-new')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#pr-pane-new')).toBeVisible();
  await expect(page.locator('#pr-pane-my')).toBeHidden();
  await expect(page.locator('#pr-tab-badge')).toHaveText('1');
  await expect(page.locator('#pr-badge')).toHaveText('1');
  await page.click('#pr-tab-my');
  // 未讀的最舊回報 r0 排第一且可見
  await expect(page.locator('.pr-my-item').first()).toHaveAttribute('data-report-id', 'r0');
  await expect(page.locator('.pr-my-item')).toHaveCount(20);
  await expect(page.locator('#pr-my-more')).toBeVisible();
  const seen = await page.evaluate(() => JSON.parse(localStorage.getItem('test:problemReport.seen.v2:u29') || '{}'));
  expect(seen.r0).toBe(5000);
  expect(Object.keys(seen).length).toBeLessThanOrEqual(20);
  await expect(page.locator('#pr-badge')).toBeHidden();
  await page.click('#pr-my-more');
  await expect(page.locator('.pr-my-item')).toHaveCount(25);
  await expect(page.locator('.pr-my-item').first()).toHaveAttribute('data-report-id', 'r0');
  // 登出：徽章與 aria-label 完整重設
  await page.evaluate(() => window.__authCb(null));
  await expect(page.locator('#pr-badge')).toBeHidden();
  await expect(page.locator('#pr-badge')).toHaveText('');
  await expect(page.locator('#pr-btn')).toHaveAttribute('aria-label', '問題回報');
  expect(await page.locator('#feedback-my-replies').count()).toBe(0);
});

// ---- UI併入回歸：問題回報收合 / 三角形顏色 / 版本徽章 / 收合按鈕 / 手機側欄手勢 ----
async function swipe(page, x1, y1, x2, y2, opts) {
  opts = opts || {};
  await page.evaluate(async ({ x1, y1, x2, y2, sel, delay }) => {
    const target = sel ? document.querySelector(sel) : (document.elementFromPoint(x1, y1) || document.body);
    const fire = (type, x, y) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      const t = { identifier: 1, clientX: x, clientY: y, target };
      e.touches = type === 'touchend' || type === 'touchcancel' ? [] : [t];
      e.changedTouches = [t];
      target.dispatchEvent(e);
    };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    fire('touchstart', x1, y1);
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      if (delay) await sleep(delay);
      fire('touchmove', x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps);
    }
    fire('touchend', x2, y2);
  }, { x1, y1, x2, y2, sel: opts.sel || null, delay: opts.delay || 0 });
  await page.waitForTimeout(320); // 等開合動畫與拖曳後 click 抑制窗結束
}

test('UI併入 問題回報面板：點外/再點按鈕/Esc收合、內部不誤觸、保留草稿類型、不誤送不誤標已讀（電腦+手機）', async ({ page }) => {
  await page.addInitScript(() => {
    const items = [];
    for (let i = 0; i < 25; i++) items.push({ id: 'r' + i, text: '回報' + i, createdAt: 1000 + i, email: 'a@example.test', reply: i === 0 ? '舊回覆' : '', replyAt: i === 0 ? 5000 : 0 });
    const mock = { apps: [{}],
      auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u-ui' }, onAuthStateChanged: cb => { cb({ email: 'a@example.test', uid: 'u-ui' }); return () => {}; } }),
      firestore: () => ({ collection: () => ({ where: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => items.forEach(d => f({ id: d.id, data: () => ({ ...d }) })) }); return () => {}; } }), orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => items.forEach(d => f({ id: d.id, data: () => ({ ...d }) })) }); return () => {}; } }) }) }) }) }) };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await page.goto(BASE);
    await page.evaluate(() => localStorage.removeItem('test:problemReport.seen.v2:u-ui'));
    await page.reload();
    await expect(page.locator('#pr-badge')).toHaveText('1');
    await page.click('#pr-btn');
    await expect(page.locator('#pr-panel')).toBeVisible();
    await expect(page.locator('#pr-btn')).toHaveAttribute('aria-expanded', 'true');
    await page.selectOption('#pr-type', '帳號或登入問題');
    await page.fill('#pr-text', '草稿不要消失');
    // 內部點擊不誤觸收合（含會重繪的顯示更多）
    await page.click('#pr-panel h3');
    await page.click('#pr-text');
    // v37 分頁切換保留新增草稿/類型，顯示更多重繪不誤觸收合
    await page.click('#pr-tab-my');
    await page.click('#pr-my-more');
    await expect(page.locator('#pr-panel')).toBeVisible();
    await page.click('#pr-tab-new');
    await expect(page.locator('#pr-text')).toHaveValue('草稿不要消失');
    await expect(page.locator('#pr-type')).toHaveValue('帳號或登入問題');
    const seenBefore = await page.evaluate(() => localStorage.getItem('test:problemReport.seen.v2:u-ui'));
    // 點外收合：草稿/類型保留、不送出、不清除、不多標已讀
    await expect(page.locator('#pr-overlay')).toBeVisible();
    await page.mouse.click(20, 20);
    await expect(page.locator('#pr-panel')).toBeHidden();
    await expect(page.locator('#pr-overlay')).toBeHidden();
    await expect(page.locator('#pr-btn')).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => localStorage.getItem('test:problemReport.seen.v2:u-ui'))).toBe(seenBefore);
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('problemReport.pending')))).toEqual([]);
    await page.click('#pr-btn');
    await expect(page.locator('#pr-panel')).toBeVisible();
    await expect(page.locator('#pr-text')).toHaveValue('草稿不要消失');
    await expect(page.locator('#pr-type')).toHaveValue('帳號或登入問題');
    await expect(page.locator('#pr-note')).toHaveText('');
    // Esc 收合，草稿仍在
    await page.keyboard.press('Escape');
    await expect(page.locator('#pr-panel')).toBeHidden();
    await page.click('#pr-btn');
    await expect(page.locator('#pr-text')).toHaveValue('草稿不要消失');
    // 再點按鈕收合
    await page.click('#pr-btn');
    await expect(page.locator('#pr-panel')).toBeHidden();
    await page.click('#pr-btn');
    await expect(page.locator('#pr-text')).toHaveValue('草稿不要消失');
    await expect(page.locator('#pr-type')).toHaveValue('帳號或登入問題');
  }
});

test('UI併入 三角形紅色（亮#B91C1C/暗#F87171）、版本徽章在標題下方金色完整、v37電腦側欄永久展開無收合箭頭899/900邊界', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [theme, rgb] of [['light', 'rgb(185, 28, 28)'], ['dark', 'rgb(248, 113, 113)']]) {
    await page.goto(BASE);
    await page.evaluate(t => localStorage.setItem('test:shuaguai.theme.v1', t), theme);
    await page.reload();
    const warn = await page.locator('#pr-btn .pr-warn').evaluate(el => getComputedStyle(el).color);
    expect(warn).toBe(rgb);
    await expect(page.locator('#pr-btn')).toContainText('問題回報');
  }
  for (const url of [BASE, BASE + encodeURIComponent('刷怪計算機') + '/']) {
    await page.goto(url);
    const m = await page.evaluate(() => {
      const brand = document.querySelector('.sidebar .brand');
      const badge = brand.querySelector('.test-badge');
      const range = document.createRange();
      range.selectNodeContents(brand.firstChild);
      const sb = document.getElementById('sidebar').getBoundingClientRect();
      return { titleBottom: range.getBoundingClientRect().bottom, badgeTop: badge.getBoundingClientRect().top,
        badgeText: badge.textContent.trim(), badgeColor: getComputedStyle(badge).color, brandColor: getComputedStyle(brand).color,
        collapseCount: document.querySelectorAll('#btn-collapse,.btn-collapse').length,
        sidebarLeft: sb.left, sidebarWidth: sb.width,
        menuDisplay: getComputedStyle(document.getElementById('btn-menu')).display };
    });
    expect(m.badgeTop).toBeGreaterThanOrEqual(m.titleBottom - 1);
    expect(m.badgeText).toMatch(/^測試版 v\d+\.\d+\.\d+$/);
    expect(m.badgeColor).toBe(m.brandColor); // 與金色標題同色
    expect(m.collapseCount).toBe(0);
    expect(m.sidebarLeft).toBe(0); expect(m.sidebarWidth).toBe(220);
    expect(m.menuDisplay).toBe('none');
  }
  // 舊 collapsed 值載入即展開；899 手機漢堡、900 電腦永久展開
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('shuaguai.sidebar.v1', 'collapsed'));
  await page.setViewportSize({ width: 900, height: 800 });
  await page.reload();
  await expect(page.locator('#btn-collapse')).toHaveCount(0);
  await expect(page.locator('#btn-menu')).toBeHidden();
  expect(await page.locator('#sidebar').evaluate(el => el.getBoundingClientRect().left)).toBe(0);
  expect(await page.evaluate(() => document.body.classList.contains('side-collapsed'))).toBe(false);
  await page.setViewportSize({ width: 899, height: 800 });
  await expect(page.locator('#btn-menu')).toBeVisible();
  await expect.poll(() => page.locator('#sidebar').evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(1);
  await page.click('#btn-menu');
  await expect(page.locator('#sidebar')).toHaveClass(/open/);
});

test('UI併入 手機側欄：左緣右滑開、左滑關、遮罩關、漢堡保留、防垂直/中段/滑桿/輸入/橫滑表格誤觸；桌面不變', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE);
  const sidebar = page.locator('#sidebar'), backdrop = page.locator('#side-backdrop');
  await expect(sidebar).not.toHaveClass(/open/);
  await expect(page.locator('#btn-menu')).toBeVisible();
  // 垂直滑動不開
  await swipe(page, 10, 300, 34, 540);
  await expect(sidebar).not.toHaveClass(/open/);
  // 非左緣右滑不開
  await swipe(page, 200, 300, 350, 300);
  await expect(sidebar).not.toHaveClass(/open/);
  // 左緣起手在滑桿/輸入/可橫滑表格容器上不開
  await page.evaluate(() => {
    const mk = (tag, id, css) => { const el = document.createElement(tag); el.id = id; el.style.cssText = css; document.body.appendChild(el); return el; };
    mk('input', 'ui-range', 'position:fixed;left:0;top:300px;width:120px;z-index:999').type = 'range';
    mk('input', 'ui-text', 'position:fixed;left:0;top:360px;width:120px;z-index:999').type = 'text';
    const box = mk('div', 'ui-hscroll', 'position:fixed;left:0;top:420px;width:160px;height:60px;overflow-x:auto;z-index:999');
    box.innerHTML = '<div style="width:600px;height:40px"></div>';
  });
  await swipe(page, 10, 308, 170, 308, { sel: '#ui-range' });
  await expect(sidebar).not.toHaveClass(/open/);
  await swipe(page, 10, 368, 170, 368, { sel: '#ui-text' });
  await expect(sidebar).not.toHaveClass(/open/);
  await swipe(page, 10, 440, 170, 440, { sel: '#ui-hscroll' });
  await expect(sidebar).not.toHaveClass(/open/);
  await page.evaluate(() => ['ui-range', 'ui-text', 'ui-hscroll'].forEach(id => document.getElementById(id).remove()));
  // 慢速小幅右滑回彈不開
  await swipe(page, 8, 300, 42, 302, { delay: 60 });
  await expect(sidebar).not.toHaveClass(/open/);
  // 左緣右滑開
  await swipe(page, 8, 300, 190, 306);
  await expect(sidebar).toHaveClass(/open/);
  await expect(backdrop).toHaveClass(/show/);
  await expect(page.locator('#btn-menu')).toHaveAttribute('aria-expanded', 'true');
  // 開啟時慢速小幅左滑回彈不關
  await swipe(page, 180, 300, 148, 302, { delay: 60 });
  await expect(sidebar).toHaveClass(/open/);
  // 左滑關（起手在連結區也不得誤觸導航）
  const urlBefore = page.url();
  await swipe(page, 180, 300, 24, 306);
  await expect(sidebar).not.toHaveClass(/open/);
  await expect(backdrop).not.toHaveClass(/show/);
  expect(page.url()).toBe(urlBefore);
  // 拖曳後的 click 抑制不得吞掉緊接著的漢堡點擊（Actions #41/#42 競態回歸）
  await page.evaluate(() => document.getElementById('btn-menu').click());
  await expect(sidebar).toHaveClass(/open/);
  await page.mouse.click(362, 420);
  await expect(sidebar).not.toHaveClass(/open/);
  // 漢堡開、遮罩關
  await page.click('#btn-menu');
  await expect(sidebar).toHaveClass(/open/);
  await page.mouse.click(362, 420);
  await expect(sidebar).not.toHaveClass(/open/);
  // 漢堡再點關
  await page.click('#btn-menu');
  await expect(sidebar).toHaveClass(/open/);
  await page.evaluate(() => document.getElementById('btn-menu').click());
  await expect(sidebar).not.toHaveClass(/open/);
  // Run #92 回歸：對角線垂直占優只捲動不關、水平占優左滑關；
  // Chromium 以 CDP 真實觸控序列驗證，Firefox/WebKit 以合成手勢驗證方向鎖定。
  await page.setViewportSize({ width: 390, height: 360 });
  await page.click('#btn-menu');
  await expect(sidebar).toHaveClass(/open/);
  const scrollable = await sidebar.evaluate(el => el.scrollHeight > el.clientHeight);
  expect(scrollable).toBe(true);
  const browserName = page.context().browser().browserType().name();
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    // 真實手勢：多步移動（非單步大位移）；先等開啟動畫結束（rect 穩定），
    // 診斷快照含 touch-action/scrollHeight/clientHeight/scrollTop/目標元素。
    const diag = () => sidebar.evaluate(el => ({
      open: el.classList.contains('open'), scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight, clientHeight: el.clientHeight,
      touchAction: getComputedStyle(el).touchAction,
      rectLeft: el.getBoundingClientRect().left,
      target: (document.elementFromPoint(110, 300) || {}).tagName,
    }));
    await expect.poll(async () => (await diag()).rectLeft).toBe(0);
    const before = await diag();
    expect(before.scrollHeight, JSON.stringify(before)).toBeGreaterThan(before.clientHeight);
    expect(before.touchAction, JSON.stringify(before)).toContain('pan-y');
    await touch('touchStart', 110, 300);
    for (let i = 1; i <= 8; i++) await touch('touchMove', 110 - i * 1.5, 300 - i * 20);
    await touch('touchEnd', 98, 140);
    await expect(sidebar).toHaveClass(/open/);
    await expect.poll(async () => (await diag()).scrollTop,
      { message: '垂直觸控後 scrollTop 應 >0，診斷=' + JSON.stringify(await diag()) }).toBeGreaterThan(0);
    await sidebar.evaluate(el => { el.scrollTop = 0; });
    await touch('touchStart', 190, 220);
    for (let i = 1; i <= 8; i++) await touch('touchMove', 190 - i * 17.5, 220 + i * 3);
    await touch('touchEnd', 50, 244);
    await expect(sidebar).not.toHaveClass(/open/);
  } else {
    await swipe(page, 110, 300, 98, 140);
    await expect(sidebar).toHaveClass(/open/);
    await swipe(page, 190, 220, 50, 244);
    await expect(sidebar).not.toHaveClass(/open/);
  }
  // modal 開啟時側欄手勢不得在遮罩後作用（日誌彈窗覆蓋情境）
  await page.click('#btn-menu');
  await expect(sidebar).toHaveClass(/open/);
  await page.evaluate(() => {
    const o = document.createElement('div');
    o.className = 'changelog-overlay'; o.id = 'ui-modal-guard';
    o.style.cssText = 'position:fixed;inset:0;z-index:90';
    document.body.appendChild(o);
  });
  await swipe(page, 180, 220, 24, 226, { sel: '#ui-modal-guard' });
  await expect(sidebar).toHaveClass(/open/);
  await page.evaluate(() => document.getElementById('ui-modal-guard').remove());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.mouse.click(362, 420);
  await expect(sidebar).not.toHaveClass(/open/);
  // 桌面：手勢不作用、側欄常駐、無遮罩
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE);
  await swipe(page, 8, 300, 190, 306);
  await expect(sidebar).not.toHaveClass(/open/);
  await expect(backdrop).not.toHaveClass(/show/);
  const tx = await sidebar.evaluate(el => el.getBoundingClientRect().left);
  expect(tx).toBe(0);
});


for (const [site, base] of [['測試版', BASE], ['正式版', new URL('../', BASE).href]]) test(site + ' 問題類型清單只列能選的七項：亮起的、鍵盤選的、點到的都是同一項（宇澤 2026-12-26）', async ({ page }) => {
  const TYPES = ['計算結果錯誤','資料或數值錯誤','儲存或同步異常','畫面或操作問題','帳號或登入問題','功能建議','其他問題'];
  await page.goto(base); await page.click('#pr-btn');
  const sel = page.locator('#pr-type'), opt = page.locator('#pr-type-list .pr-option'), on = page.locator('#pr-type-list .pr-option.active');
  await expect(sel).toHaveValue(''); expect(await sel.evaluate((e) => e.selectedOptions[0].textContent)).toBe('請選擇問題類型');
  await page.click('#pr-type'); await expect(opt).toHaveText(TYPES); await expect(on).toHaveText('計算結果錯誤');
  /* 清單不透明：後面的「取消」「送出」不能透出來 */
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    const alpha = await page.locator('#pr-type-list').evaluate((e) => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return m.length > 3 ? m[3] : 1; });
    expect(alpha, theme).toBe(1);
  }
  await page.keyboard.press('End'); await expect(on).toHaveText('其他問題'); await page.keyboard.press('ArrowDown'); await expect(on).toHaveText('計算結果錯誤');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await expect(sel).toHaveValue('資料或數值錯誤');
  await page.click('#pr-type'); await expect(on).toHaveText('資料或數值錯誤'); await expect(page.locator('#pr-type-list [aria-selected="true"]')).toHaveText(['資料或數值錯誤']);
  for (const [i, name] of TYPES.entries()) { if (!(await opt.first().isVisible())) await page.click('#pr-type'); await opt.nth(i).click(); await expect(sel).toHaveValue(name); }
});

test('v31 問題類型七項預設請選擇、未選不得送出、透明遮罩阻擋背景連結、共用下拉樣式', async ({ page }) => {
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await page.goto(BASE);
    const before = page.url();
    await page.click('#pr-btn');
    await expect(page.locator('#pr-overlay')).toBeVisible();
    const opts = await page.locator('#pr-type option').allTextContents();
    expect(opts).toEqual(['請選擇問題類型','計算結果錯誤','資料或數值錯誤','儲存或同步異常','畫面或操作問題','帳號或登入問題','功能建議','其他問題']);
    await expect(page.locator('#pr-type')).toHaveValue('');
    await expect(page.locator('#pr-type')).toHaveClass(/pr-select/);
    const style = await page.locator('#pr-type').evaluate(el => { const c = getComputedStyle(el); return { radius: c.borderRadius, appearance: c.appearance, cursor: c.cursor }; });
    expect(style.radius).toBe('3px'); /* v5.10.0 科技風：欄位一律 3px（原 10px） */ expect(style.appearance).toBe('none'); expect(style.cursor).toBe('pointer');
    // v37 共用下拉展開：清單只列七分類（提示只在框裡，宇澤 2026-12-26）、鍵盤/點選、Esc與外部點擊只關下拉
    await page.click('#pr-type');
    await expect(page.locator('#pr-type-list')).toBeVisible();
    await expect(page.locator('#pr-type')).toHaveAttribute('aria-expanded', 'true');
    const ddOpts = await page.locator('#pr-type-list .pr-option').allTextContents();
    expect(ddOpts).toEqual(['計算結果錯誤','資料或數值錯誤','儲存或同步異常','畫面或操作問題','帳號或登入問題','功能建議','其他問題']);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    await expect(page.locator('#pr-type')).toHaveAttribute('aria-activedescendant', 'pr-type-opt-2');
    await page.keyboard.press('Escape');
    await expect(page.locator('#pr-type-list')).toBeHidden();
    await expect(page.locator('#pr-panel')).toBeVisible();
    await expect(page.locator('#pr-type')).toHaveValue('');
    await page.click('#pr-type');
    await page.locator('#pr-type-opt-3').click();
    await expect(page.locator('#pr-type')).toHaveValue('畫面或操作問題');
    await expect(page.locator('#pr-type-list')).toBeHidden();
    await page.click('#pr-type');
    await expect(page.locator('#pr-type-list')).toBeVisible();
    await page.mouse.click(20, 20);
    await expect(page.locator('#pr-type-list')).toBeHidden();
    await expect(page.locator('#pr-panel')).toBeVisible();
    await page.selectOption('#pr-type', '');
    await page.fill('#pr-text', '未選類型草稿');
    await page.click('#pr-send');
    await expect(page.locator('#pr-note')).toHaveText('請先選擇問題類型。');
    await expect(page.locator('#pr-panel')).toBeVisible();
    await expect(page.locator('#pr-type-list')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#pr-type-list')).toBeHidden();
    await expect(page.locator('#pr-panel')).toBeVisible();
    // 點背景第一張工具卡位置：只關閉，不跳轉、不觸發連結
    const card = page.locator('.list a.tool').first();
    const box = await card.boundingBox();
    await page.mouse.click(box.x + Math.min(30, box.width / 2), box.y + Math.min(20, box.height / 2));
    await expect(page.locator('#pr-panel')).toBeHidden();
    expect(page.url()).toBe(before);
    await page.click('#pr-btn');
    await expect(page.locator('#pr-text')).toHaveValue('未選類型草稿');
    await page.keyboard.press('Escape');
    await expect(page.locator('#pr-panel')).toBeHidden();
  }
  // 深淺色下拉 color-scheme
  for (const theme of ['light', 'dark']) {
    await page.goto(BASE);
    await page.evaluate(t => localStorage.setItem('test:shuaguai.theme.v1', t), theme);
    await page.reload();
    await page.click('#pr-btn');
    expect(await page.locator('#pr-type').evaluate(el => getComputedStyle(el).colorScheme)).toBe(theme);
    await page.keyboard.press('Escape');
  }
});


// 根因（Firefox 偶發 boundingBox null）：原單測每路徑 goto+reload 共 32 次
// 導航，完整套件並行負載下 39.3s 超過 30s timeout，逾時中斷導航中
// boundingBox 回 null（log 同時有 Test timeout 與 null height；單獨重跑
// 21s 通過）。pr-btn 建立後不重新渲染、不移除，非元素消失或版面競態。
// 修正：主題存 localStorage 同源跨頁保留，每主題只設定+reload 一次、其餘
// 路徑直接 goto（導航 32→18 次），並依主題×路徑半拆為四測使每測
// 導航再減半；不延長等待/重試、不放寬斷言。UI 總數 114→117。
for (const theme of ['light', 'dark']) {
for (const chunk of [0, 1]) {
test('v32 右下角浮動按鈕：全頁不重疊、刷怪垂直間距12px、安全距離、' + theme + '-' + (chunk + 1) + (theme === 'light' && chunk === 1 ? '與桌面' : ''), async ({ page }) => {
  const paths = ['', '刷怪計算機/', '萬妖果計算機/', '星痕計算機/', '寵物計算機/', '裝備計算機/', '禮包計算機/', '管理員/', '管理員/公告設定/', '管理員/接收的回饋/'].slice(chunk * 5, chunk * 5 + 5);
  const overlap = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE);
    await page.evaluate(t => localStorage.setItem('test:shuaguai.theme.v1', t), theme);
    await page.reload();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
    for (const path of paths) {
      await page.goto(BASE + path.split('/').map(encodeURIComponent).join('/'));
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('#pr-btn')).toBeVisible();
      const pr = await page.locator('#pr-btn').boundingBox();
      expect(pr, path + ' pr box').not.toBeNull();
      expect(Math.round(pr.height), path + ' pr height').toBe(40);
      expect(Math.round(390 - pr.x - pr.width), path + ' pr right').toBe(12);
      expect(Math.round(844 - pr.y - pr.height), path + ' pr bottom').toBe(12);
      const jump = page.locator('#jump-btn');
      if (/計算機\/$/.test(path)) { /* v5.4.0 起五個計算機都有跳轉 */
        await expect(jump).toBeVisible();
        const jb = await jump.boundingBox();
        expect(jb, 'jump box').not.toBeNull();
        expect(Math.round(jb.height)).toBe(40);
        expect(Math.round(390 - jb.x - jb.width)).toBe(12);
        expect(Math.round(pr.y - (jb.y + jb.height)), 'jump/pr gap').toBe(12);
        expect(overlap(pr, jb)).toBe(false);
        await jump.click();
        await expect(page.locator('#jump-menu')).toBeVisible();
        const menu = await page.locator('#jump-menu').boundingBox();
        expect(menu, 'menu box').not.toBeNull();
        expect(Math.round(jb.y - (menu.y + menu.height)), 'menu/jump gap').toBe(12);
        expect(overlap(menu, jb)).toBe(false);
        expect(overlap(menu, pr)).toBe(false);
        await jump.click(); /* 跳轉開著時後面點不到（宇澤 2026-12-24），先收起再開問題回報 */
        await expect(page.locator('#jump-menu')).toBeHidden();
        await page.click('#pr-btn');
        await expect(page.locator('#pr-panel')).toBeVisible();
        const panel = await page.locator('#pr-panel').boundingBox();
        expect(panel, 'panel box').not.toBeNull();
        expect(Math.round(jb.y - (panel.y + panel.height)), 'panel/jump gap').toBe(12);
        await page.keyboard.press('Escape');
      } else {
        await expect(jump).toHaveCount(0);
      }
    }
  }
  if (theme !== 'light' || chunk !== 1) return;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE + encodeURIComponent('刷怪計算機') + '/');
  await expect(page.locator('#jump-btn')).toBeHidden();
  await expect(page.locator('#pr-btn')).toBeVisible();
  const pr = await page.locator('#pr-btn').boundingBox();
  expect(pr, 'desktop pr box').not.toBeNull();
  expect(Math.round(1280 - pr.x - pr.width)).toBe(12);
  expect(Math.round(800 - pr.y - pr.height)).toBe(12);
});
}
}

test('v33 回報開啟禁側欄手勢/背景捲動/鍵盤；568x320面板不裁切', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE + encodeURIComponent('刷怪計算機') + '/');
  await page.click('#pr-btn');
  await expect(page.locator('#pr-panel')).toBeVisible();
  await page.fill('#pr-text', '草稿保留測試');
  const locked = await page.evaluate(() => ({
    cls: document.body.classList.contains('pr-open'),
    overflow: document.documentElement.style.overflow,
  }));
  expect(locked).toEqual({ cls: true, overflow: 'hidden' });
  // 左緣右滑不得開啟側欄
  await page.evaluate(() => {
    const fire = (type, x) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      const t = { identifier: 1, clientX: x, clientY: 400 };
      e.touches = type === 'touchend' ? [] : [t];
      e.changedTouches = [t];
      document.dispatchEvent(e);
    };
    fire('touchstart', 10); fire('touchmove', 80); fire('touchmove', 160); fire('touchend', 160);
  });
  await expect(page.locator('#sidebar')).not.toHaveClass(/open/);
  await expect(page.locator('#pr-panel')).toBeVisible();
  // 背景鍵盤操作被擋：聚焦背景輸入框打字不生效
  const bg = page.locator('main input[type="number"], main input:not([type])').first();
  await bg.evaluate(el => el.focus());
  await page.keyboard.press('9');
  await expect(bg).toHaveValue('');
  await expect(page.locator('#pr-panel')).toBeVisible();
  // 點遮罩只收起、保留草稿、恢復捲動
  await page.mouse.click(30, 120);
  await expect(page.locator('#pr-panel')).toBeHidden();
  const restored = await page.evaluate(() => document.documentElement.style.overflow);
  expect(restored).toBe('');
  await page.click('#pr-btn');
  await expect(page.locator('#pr-text')).toHaveValue('草稿保留測試');
  await page.keyboard.press('Escape');
  await expect(page.locator('#pr-panel')).toBeHidden();
  // 568x320 橫向：面板頂部不裁切
  await page.setViewportSize({ width: 568, height: 320 });
  await page.click('#pr-btn');
  await expect(page.locator('#pr-panel')).toBeVisible();
  const box = await page.locator('#pr-panel').boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(8);
  expect(box.y + box.height).toBeLessThanOrEqual(320);
  await page.click('#pr-type');
  await expect(page.locator('#pr-type-list')).toBeVisible();
  const dd = await page.locator('#pr-type-list').boundingBox();
  expect(dd.y).toBeGreaterThanOrEqual(0);
  expect(dd.y + dd.height).toBeLessThanOrEqual(320);
  expect(dd.x).toBeGreaterThanOrEqual(0);
  expect(dd.x + dd.width).toBeLessThanOrEqual(568);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pr-panel')).toBeVisible();
});

test('v33 舊分類登入問題映射帳號或登入問題、管理篩選僅七項', async ({ page }) => {
  await page.goto(BASE + encodeURIComponent('管理員') + '/' + encodeURIComponent('接收的回饋') + '/');
  const opts = await page.locator('#pr-f-type option').allTextContents();
  expect(opts).toEqual(['全部類型','計算結果錯誤','資料或數值錯誤','儲存或同步異常','畫面或操作問題','帳號或登入問題','功能建議','其他問題']);
  const parsed = await page.evaluate(() => {
    const legacy = window.__problemReport.parse('[問題回報|登入問題|/測試版/|v29|Chrome|手機|2026-12-19T00:00:00.000Z]\n舊回報內容');
    const current = window.__problemReport.parse('[問題回報|帳號或登入問題|/測試版/|v33|Chrome|手機|2026-12-19T00:00:00.000Z]\n新回報內容');
    return { legacyType: legacy.type, legacyBody: legacy.body, currentType: current.type, types: window.__problemReport.types };
  });
  expect(parsed.legacyType).toBe('帳號或登入問題');
  expect(parsed.legacyBody).toBe('舊回報內容');
  expect(parsed.currentType).toBe('帳號或登入問題');
  expect(parsed.types).toHaveLength(7);
  expect(parsed.types).not.toContain('登入問題');
});


test('v34 新回報舊Rules降級：完整欄位被拒後fallback舊三欄位成功', async ({ page }) => {
  await page.goto(BASE);
  await page.click('#pr-btn');
  await page.selectOption('#pr-type', '其他問題');
  await page.fill('#pr-text', '降級回報');
  await page.evaluate(() => {
    window.__calls = [];
    window.firebase = { apps: [{}], auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u34' } }),
      firestore: Object.assign(() => ({ collection: () => ({ doc: id => ({
        get: () => { const e = new Error('denied'); e.code = 'permission-denied'; return Promise.reject(e); },
        set: d => { window.__calls.push({ id, d }); 
          if ('messageSeq' in d) { const e = new Error('denied'); e.code = 'permission-denied'; return Promise.reject(e); }
          return Promise.resolve(); }
      }) }) }), { FieldValue: { serverTimestamp: () => ({ __serverTimestamp: true }) } }) };
  });
  await page.click('#pr-send');
  await expect(page.locator('#pr-note')).toHaveText('已送出，謝謝回報！');
  const calls = await page.evaluate(() => window.__calls);
  expect(calls.length).toBe(2);
  expect(calls[0].id).toBe(calls[1].id);
  expect(Object.keys(calls[1].d).sort()).toEqual(['createdAt', 'email', 'text']);
});

test('v34 使用者對話：雲端未讀徽章、歷史合併、展開已讀歸零、已修復申請重新開啟送訊息', async ({ page }) => {
  await page.addInitScript(() => {
    const item = { id: 'c1', text: '[問題回報|計算結果錯誤|/測試版/|v34|Chrome|電腦|2026-12-19T00:00:00.000Z]\n原始問題', createdAt: 1000, email: 'a@example.test', status: '已修復', fixVersion: 'v33', reply: '舊回覆', replyAt: 2000, messageSeq: 2, userUnreadCount: 2, adminUnreadCount: 0, statusSeq: 1, userStatusUnread: true, sortAt: { toMillis: () => 8000 } };
    const msgs = [
      { id: 'm2', role: 'admin', senderUid: 'admin', text: '管理員訊息二', seq: 2, createdAt: { toMillis: () => 7000 } },
      { id: 'm1', role: 'admin', senderUid: 'admin', text: '管理員訊息一', seq: 1, createdAt: { toMillis: () => 6000 } },
    ];
    window.__calls = [];
    const docRef = id => ({
      path: 'feedback-test/' + id,
      update: u => { window.__calls.push({ kind: 'update', path: 'feedback-test/' + id, data: u }); return Promise.resolve(); },
      get: () => Promise.resolve({ exists: true, data: () => ({ ...item }) }),
      collection: sub => sub === 'messages' ? {
        orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => msgs.forEach(d => f({ id: d.id, data: () => ({ ...d }) })) }); return () => {}; } }) }),
        doc: mid => ({ path: 'messages/' + mid, get: () => Promise.resolve({ exists: false, data: () => ({}) }) }),
      } : { doc: party => ({ path: 'reads/' + party, get: () => Promise.resolve({ exists: true, data: () => ({ lastReadSeq: 0 }) }) }) },
    });
    const firestore = () => ({
      collection: () => ({ where: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => f({ id: item.id, data: () => ({ ...item }) }) }); return () => {}; } }), orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => f({ id: item.id, data: () => ({ ...item }) }) }); return () => {}; } }) }) }), doc: docRef }),
      batch: () => { const ops = []; return {
        set: (ref, data) => ops.push({ kind: 'batch-set', path: ref.path, data }),
        update: (ref, data) => ops.push({ kind: 'batch-update', path: ref.path, data }),
        commit: () => { window.__calls.push(...ops); return Promise.resolve(); },
      }; },
    });
    firestore.FieldValue = { serverTimestamp: () => ({ __serverTimestamp: true }) };
    const mock = { apps: [{}],
      auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u34c' }, onAuthStateChanged: cb => { cb({ email: 'a@example.test', uid: 'u34c' }); return () => {}; } }),
      firestore };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto(BASE);
  await expect(page.locator('#pr-badge')).toHaveText('3'); // userUnreadCount 2 + 狀態提醒 1
  await page.click('#pr-btn');
  await expect(page.locator('#pr-tab-badge')).toHaveText('3');
  expect(await page.evaluate(() => window.__calls.filter(c => c.kind === 'update' && c.data.userStatusUnread === false).length)).toBe(0);
  await page.click('#pr-tab-my');
  await expect(page.locator('.pr-my-item')).toContainText('未讀 3');
  await expect(page.locator('.pr-my-item .pr-meta-line').first()).toContainText('時間：');
  // 狀態實際顯示後清除提醒（綁 statusSeq）
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'update' && c.data.userStatusUnread === false && c.data.userStatusReadSeq === 1).length)).toBe(1);
  await page.click('.pr-conv-toggle');
  const conv = page.locator('.pr-conv');
  await expect(conv).toContainText('原始問題');
  await expect(conv).toContainText('舊回覆');
  await expect(conv).toContainText('管理員訊息一');
  await expect(conv).toContainText('管理員訊息二');
  await expect(conv).toContainText('申請重新開啟');
  const texts = await conv.locator('.pr-conv-msg').allTextContents();
  expect(texts.findIndex(t => t.includes('管理員訊息一'))).toBeLessThan(texts.findIndex(t => t.includes('管理員訊息二')));
  // 展開讀到最新：reads 推進到 2 且同批次歸零
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-set' && c.path === 'reads/user' && c.data.lastReadSeq === 2).length)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-update' && c.data.userUnreadCount === 0).length)).toBe(1);
  await page.fill('.pr-conv-text', '還是有問題');
  await page.click('.pr-conv-send');
  await expect(conv.locator('.pr-conv-note').last()).toHaveText('訊息已送出。');
  await expect(page.locator('.pr-conv-text')).toHaveValue('');
  const sent = await page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-set' && c.path.startsWith('messages/')));
  expect(sent.length).toBe(1);
  expect(sent[0].data.role).toBe('user'); expect(sent[0].data.seq).toBe(3); expect(sent[0].data.text).toBe('還是有問題');
  const upd = await page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-update' && c.data.lastSenderRole === 'user'));
  expect(upd.length).toBe(1);
  expect(upd[0].data.messageSeq).toBe(3); expect(upd[0].data.adminUnreadCount).toBe(1);
  expect(upd[0].data.userUnreadCount).toBe(2); expect(upd[0].data.reopenRequested).toBe(true);
});

test('v34 對話未啟用降級：展開與送訊息顯示等待Rules部署、草稿保留不假裝成功', async ({ page }) => {
  await page.addInitScript(() => {
    const item = { id: 'old1', text: '舊回報內容', createdAt: 1000, email: 'a@example.test' };
    const denied = () => { const e = new Error('denied'); e.code = 'permission-denied'; return e; };
    const docRef = id => ({
      path: 'feedback-test/' + id,
      update: () => Promise.reject(denied()),
      get: () => Promise.resolve({ exists: true, data: () => ({ ...item }) }),
      collection: sub => sub === 'messages' ? {
        orderBy: () => ({ limit: () => ({ onSnapshot: (cb, errCb) => { errCb(denied()); return () => {}; } }) }),
        doc: mid => ({ path: 'messages/' + mid, get: () => Promise.reject(denied()) }),
      } : { doc: party => ({ path: 'reads/' + party, get: () => Promise.reject(denied()) }) },
    });
    const firestore = () => ({
      collection: () => ({ where: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => f({ id: item.id, data: () => ({ ...item }) }) }); return () => {}; } }), orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => f({ id: item.id, data: () => ({ ...item }) }) }); return () => {}; } }) }) }), doc: docRef }),
      batch: () => ({ set: () => {}, update: () => {}, commit: () => Promise.reject(denied()) }),
    });
    firestore.FieldValue = { serverTimestamp: () => ({ __serverTimestamp: true }) };
    const mock = { apps: [{}],
      auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u34d' }, onAuthStateChanged: cb => { cb({ email: 'a@example.test', uid: 'u34d' }); return () => {}; } }),
      firestore };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto(BASE);
  await page.click('#pr-btn');
  await page.click('#pr-tab-my');
  await page.click('.pr-conv-toggle');
  await expect(page.locator('.pr-conv')).toContainText('舊回報內容');
  await expect(page.locator('.pr-conv')).toContainText('雙向對話尚未啟用（等待 Rules 部署）');
  await page.fill('.pr-conv-text', '草稿保留');
  await page.click('.pr-conv-send');
  await expect(page.locator('.pr-conv-note').last()).toContainText('雙向對話尚未啟用（等待 Rules 部署），草稿已保留，未送出。');
  await expect(page.locator('.pr-conv-text')).toHaveValue('草稿保留');
});

test('v34 管理員對話：未讀/重新開啟標記、送訊息、狀態新欄位、刪除墓碑全流程', async ({ page }) => {
  await page.addInitScript(() => {
    const item = { id: 'a1', text: '[問題回報|其他問題|/測試版/|v34|Chrome|電腦|2026-12-19T00:00:00.000Z]\n管理員看的問題', createdAt: 1000, email: 'a@example.test', status: '處理中', messageSeq: 2, userUnreadCount: 0, adminUnreadCount: 2, statusSeq: 1, userStatusUnread: false, reopenRequested: true };
    const msgs = [{ id: 'm2', role: 'user', senderUid: 'u1', text: '使用者補充二', seq: 2, createdAt: { toMillis: () => 5500 } }, { id: 'm1', role: 'user', senderUid: 'u1', text: '使用者補充', seq: 1, createdAt: { toMillis: () => 5000 } }];
    window.__calls = [];
    const subDoc = path => ({ path, get: () => Promise.resolve({ exists: true, data: () => path.endsWith('admin/private') ? { adminNote: '私人備註內容', updatedAt: 1 } : { lastReadSeq: 0 } }) });
    const docRef = id => ({
      path: 'feedback-test/' + id,
      update: u => { window.__calls.push({ kind: 'update', path: 'feedback-test/' + id, data: u }); return Promise.resolve(); },
      delete: () => { window.__calls.push({ kind: 'delete', path: 'feedback-test/' + id }); return Promise.resolve(); },
      get: () => Promise.resolve({ exists: true, data: () => ({ ...item }) }),
      collection: sub => ({
        doc: name => subDoc('feedback-test/' + id + '/' + sub + '/' + name),
        orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => msgs.forEach(d => f({ id: d.id, data: () => ({ ...d }) })) }); return () => {}; } }) }),
        get: () => Promise.resolve({ forEach: f => msgs.forEach(d => f({ id: d.id, ref: subDoc('feedback-test/' + id + '/messages/' + d.id) })) }),
      }),
    });
    const firestore = () => ({
      collection: name => name === 'public' ? { doc: () => ({ onSnapshot: cb => { cb({ exists: false, data: () => ({}) }); return () => {}; } }) }
        : name === 'feedback-test-deleted' ? { doc: id => ({ path: 'feedback-test-deleted/' + id, set: d => { window.__calls.push({ kind: 'deleted-record', path: 'feedback-test-deleted/' + id, data: d }); return Promise.resolve(); }, get: () => Promise.resolve({ exists: true, data: () => ({}) }) }) }
        : { orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => f({ id: item.id, ref: docRef(item.id), data: () => ({ ...item }) }) }); return () => {}; } }) }),
            where: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }),
            doc: docRef },
      batch: () => { const ops = []; return {
        set: (ref, data) => ops.push({ kind: 'batch-set', path: ref.path, data }),
        update: (ref, data) => ops.push({ kind: 'batch-update', path: ref.path, data }),
        delete: ref => ops.push({ kind: 'batch-delete', path: ref.path }),
        commit: () => { window.__calls.push(...ops); return Promise.resolve(); },
      }; },
    });
    firestore.FieldValue = { serverTimestamp: () => ({ __serverTimestamp: true }), delete: () => ({ __delete: true }) };
    const user = { email: 'jerry10655156@gmail.com', uid: 'admin34' };
    const mock = { apps: [{}], initializeApp: () => ({}),
      auth: () => ({ currentUser: user, getRedirectResult: () => Promise.resolve({}), onAuthStateChanged: cb => { cb(user); return () => {}; }, signOut: () => Promise.resolve() }),
      firestore };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto(BASE + encodeURIComponent('管理員') + '/' + encodeURIComponent('接收的回饋') + '/');
  const row = page.locator('.pr-row[data-report-id="a1"]');
  await expect(row).toContainText('未讀 2');
  await expect(row).toContainText('申請重新開啟');
  await row.locator('.pr-conv-toggle').click();
  await expect(row.locator('.pr-conv')).toContainText('管理員看的問題');
  await expect(row.locator('.pr-conv')).toContainText('使用者補充');
  // 展開讀到最新歸零 adminUnreadCount
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-update' && c.data.adminUnreadCount === 0).length)).toBe(1);
  await row.locator('.pr-conv-text').fill('管理員回覆訊息');
  await row.locator('.pr-conv-send').click();
  await expect(row.locator('.pr-conv-note').last()).toHaveText('訊息已送出。');
  const sent = await page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-set' && c.path.includes('/messages/')));
  expect(sent.length).toBe(1); expect(sent[0].data.role).toBe('admin'); expect(sent[0].data.seq).toBe(3);
  const upd = await page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-update' && c.data.lastSenderRole === 'admin'));
  expect(upd[0].data.userUnreadCount).toBe(1); expect(upd[0].data.adminUnreadCount).toBe(2);
  // 狀態改變帶新欄位 + 私人備註同批次
  await expect(row.locator('input[aria-label="管理員私人備註"]')).toBeEnabled();
  await row.locator('select[aria-label="處理狀態"]').selectOption('已修復');
  await row.getByRole('button', { name: '儲存處理狀態' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-update' && c.data.status === '已修復').length)).toBe(1);
  const st = await page.evaluate(() => window.__calls.find(c => c.kind === 'batch-update' && c.data.status === '已修復'));
  expect(st.data.statusSeq).toBe(2); expect(st.data.userStatusUnread).toBe(true); expect(st.data.reopenRequested).toBe(false);
  expect(st.data.sortAt).toEqual({ __serverTimestamp: true }); expect(st.data.lastStatusAt).toEqual({ __serverTimestamp: true });
  // 刪除墓碑全流程
  await row.getByRole('button', { name: '刪除', exact: true }).click();
  await row.getByRole('button', { name: '確認刪除' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'delete' && c.path === 'feedback-test/a1').length)).toBe(1);
  const kinds = await page.evaluate(() => window.__calls.map(c => c.kind + ':' + c.path));
  expect(kinds).toContain('update:feedback-test/a1');
  expect(kinds).toContain('deleted-record:feedback-test-deleted/a1');
  expect(kinds).toContain('batch-delete:feedback-test/a1/messages/m1');
  expect(kinds).toContain('batch-delete:feedback-test/a1/reads/user');
  expect(kinds).toContain('batch-delete:feedback-test/a1/reads/admin');
  expect(kinds).toContain('batch-delete:feedback-test/a1/admin/private');
  const tomb = await page.evaluate(() => window.__calls.find(c => c.kind === 'update' && c.data.deleting === true));
  expect(tomb).toBeTruthy();
});


test('v35 舊Rules我的回報：sortAt缺索引失敗仍顯示主查詢紀錄、雙路失敗顯示讀取失敗非沒有紀錄', async ({ page }) => {
  await page.addInitScript(() => {
    const item = { id: 'x111', text: '[問題回報|其他問題|/測試版/|v35|Chrome|電腦|2026-12-20T00:00:00.000Z]\n111', createdAt: 2000, email: 'a@example.test' };
    const noIndex = () => { const e = new Error('index'); e.code = 'failed-precondition'; return e; };
    window.__failMain = false;
    const firestore = () => ({ collection: () => ({ where: () => ({
      limit: () => ({ onSnapshot: (cb, errCb) => { if (window.__failMain) errCb(noIndex()); else cb({ forEach: f => f({ id: item.id, data: () => ({ ...item }) }) }); return () => {}; } }),
      orderBy: () => ({ limit: () => ({ onSnapshot: (cb, errCb) => { errCb(noIndex()); return () => {}; } }) }),
    }) }) });
    firestore.FieldValue = { serverTimestamp: () => ({ __serverTimestamp: true }) };
    const mock = { apps: [{}], auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u35x' }, onAuthStateChanged: cb => { (window.__authCbs35 = window.__authCbs35 || []).push(cb); window.__authCb35 = u => window.__authCbs35.forEach(f => f(u)); cb({ email: 'a@example.test', uid: 'u35x' }); return () => {}; } }), firestore };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto(BASE);
  await page.click('#pr-btn');
  await page.click('#pr-tab-my');
  await expect(page.locator('.pr-my-item')).toContainText('111');
  await expect(page.locator('#pr-my-list')).not.toContainText('目前沒有回報紀錄');
  // 雙路皆失敗：必須顯示讀取失敗，不得誤報沒有紀錄
  await page.evaluate(() => { window.__failMain = true; window.__authCb35({ email: 'a@example.test', uid: 'u35x' }); });
  await expect(page.locator('#pr-my-list')).toContainText('讀取自己的回報失敗');
  await expect(page.locator('#pr-my-list')).not.toContainText('目前沒有回報紀錄');
});

test('v35修正 使用者：messageSeq=0未讀歸零、草稿依report隔離切換不沿用', async ({ page }) => {
  await page.addInitScript(() => {
    const items = [
      { id: 's1', text: '首筆問題', createdAt: 2000, email: 'a@example.test', messageSeq: 0, userUnreadCount: 1, adminUnreadCount: 0, statusSeq: 0, userStatusUnread: false },
      { id: 's2', text: '第二筆問題', createdAt: 1000, email: 'a@example.test', messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false },
    ];
    window.__calls = [];
    const docRef = id => ({ path: 'feedback-test/' + id,
      update: u => { window.__calls.push({ kind: 'update', path: id, data: u }); return Promise.resolve(); },
      get: () => Promise.resolve({ exists: true, data: () => ({ ...items.find(x => x.id === id) }) }),
      collection: sub => sub === 'messages'
        ? { orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }), doc: mid => ({ path: 'messages/' + mid, get: () => Promise.resolve({ exists: false, data: () => ({}) }) }) }
        : { doc: party => ({ path: 'reads/' + party, get: () => Promise.resolve({ exists: false, data: () => ({}) }) }) } });
    const firestore = () => ({ collection: () => ({ where: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => items.forEach(d => f({ id: d.id, data: () => ({ ...d }) })) }); return () => {}; } }), orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }) }), doc: docRef }),
      batch: () => { const ops = []; return { set: (r, d) => ops.push({ kind: 'batch-set', path: r.path, data: d }), update: (r, d) => ops.push({ kind: 'batch-update', path: r.path, data: d }), commit: () => { window.__calls.push(...ops); return Promise.resolve(); } }; } });
    firestore.FieldValue = { serverTimestamp: () => ({ __serverTimestamp: true }) };
    const mock = { apps: [{}], auth: () => ({ currentUser: { email: 'a@example.test', uid: 'u35s' }, onAuthStateChanged: cb => { cb({ email: 'a@example.test', uid: 'u35s' }); return () => {}; } }), firestore };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto(BASE); await page.click('#pr-btn'); await page.click('#pr-tab-my');
  const r1 = page.locator('.pr-my-item[data-report-id="s1"]'), r2 = page.locator('.pr-my-item[data-report-id="s2"]');
  await r1.locator('.pr-conv-toggle').click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-update' && c.path === 'feedback-test/s1' && c.data.userUnreadCount === 0).length)).toBe(1);
  await r1.locator('.pr-conv-text').fill('草稿一');
  await r2.locator('.pr-conv-toggle').click();
  await expect(r2.locator('.pr-conv-text')).toHaveValue('');
  await r2.locator('.pr-conv-text').fill('草稿二');
  await r1.locator('.pr-conv-toggle').click();
  await expect(r1.locator('.pr-conv-text')).toHaveValue('草稿一');
});

test('v35修正 管理員：messageSeq=0未讀歸零、草稿隔離/非當前送出不誤清、私人備註並存不遺失', async ({ page }) => {
  await page.addInitScript(() => {
    const items = [
      { id: 'a1', text: '首筆', createdAt: 2000, email: 'a@example.test', status: '待處理', messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false, adminNote: '舊備註一' },
      { id: 'a2', text: '第二筆', createdAt: 1000, email: 'a@example.test', status: '待處理', messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 1, statusSeq: 0, userStatusUnread: false, adminNote: '舊備註二' },
      { id: 'a3', text: '第三筆', createdAt: 500, email: 'a@example.test', status: '待處理', messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 0, statusSeq: 0, userStatusUnread: false },
    ];
    const priv = { a1: '', a2: '新備註二', a3: '備註三' };
    window.__noteFailOnce = true;
    window.__calls = []; window.__release = null;
    const subDoc = path => ({ path, get: () => {
      if (path === 'feedback-test/a3/admin/private' && window.__noteFailOnce) { window.__noteFailOnce = false; const e = new Error('net'); e.code = 'unavailable'; return Promise.reject(e); }
      return Promise.resolve({ exists: true, data: () => path.endsWith('admin/private') ? { adminNote: priv[path.split('/')[1]], updatedAt: 1 } : { lastReadSeq: 0 } });
    } });
    const docRef = id => ({ path: 'feedback-test/' + id,
      update: u => { window.__calls.push({ kind: 'update', path: 'feedback-test/' + id, data: u }); return Promise.resolve(); },
      delete: () => Promise.resolve(),
      get: () => Promise.resolve({ exists: true, data: () => ({ ...items.find(x => x.id === id) }) }),
      collection: sub => ({ doc: name => subDoc('feedback-test/' + id + '/' + sub + '/' + name),
        orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }),
        get: () => Promise.resolve({ forEach: () => {} }) }) });
    const firestore = () => ({ collection: name => name === 'public' ? { doc: () => ({ onSnapshot: cb => { cb({ exists: false, data: () => ({}) }); return () => {}; } }) }
        : { orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: f => items.forEach(d => f({ id: d.id, ref: docRef(d.id), data: () => ({ ...d }) })) }); return () => {}; } }) }),
            where: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }), doc: docRef },
      batch: () => { const ops = []; return { set: (r, d) => ops.push({ kind: 'batch-set', path: r.path, data: d }), update: (r, d) => ops.push({ kind: 'batch-update', path: r.path, data: d }), delete: r => ops.push({ kind: 'batch-delete', path: r.path }),
        commit: () => { window.__calls.push(...ops); if (ops.some(o => o.path.includes('/messages/')) && !window.__released) return new Promise(res => { window.__release = () => { window.__released = true; res(); }; }); return Promise.resolve(); } }; } });
    firestore.FieldValue = { serverTimestamp: () => ({ __serverTimestamp: true }), delete: () => ({ __delete: true }) };
    const user = { email: 'jerry10655156@gmail.com', uid: 'admin35' };
    const mock = { apps: [{}], initializeApp: () => ({}), auth: () => ({ currentUser: user, getRedirectResult: () => Promise.resolve({}), onAuthStateChanged: cb => { cb(user); return () => {}; }, signOut: () => Promise.resolve() }), firestore };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto(BASE + encodeURIComponent('管理員') + '/' + encodeURIComponent('接收的回饋') + '/');
  const r1 = page.locator('.pr-row[data-report-id="a1"]'), r2 = page.locator('.pr-row[data-report-id="a2"]');
  // 新備註空+舊備註存在：顯示舊備註；兩者不同：合併顯示
  await expect(r1.locator('input[aria-label="管理員私人備註"]')).toHaveValue('舊備註一');
  await expect(r2.locator('input[aria-label="管理員私人備註"]')).toHaveValue(/新備註二[\s\S]*舊備註二/);
  await r1.locator('.pr-conv-toggle').click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-update' && c.path === 'feedback-test/a1' && c.data.adminUnreadCount === 0).length)).toBe(1);
  await r1.locator('.pr-conv-text').fill('回覆一');
  await r1.locator('.pr-conv-send').click();
  await r2.locator('.pr-conv-toggle').click();
  await expect(r2.locator('.pr-conv-text')).toHaveValue('');
  await r2.locator('.pr-conv-text').fill('草稿二');
  await page.evaluate(() => window.__release && window.__release());
  await page.waitForTimeout(300);
  await expect(r2.locator('.pr-conv-text')).toHaveValue('草稿二');
  // 清空備註輸入後儲存，舊備註仍保留進私人備註（不遺失）
  await r1.locator('input[aria-label="管理員私人備註"]').fill('');
  await r1.getByRole('button', { name: '儲存處理狀態' }).click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-set' && c.path === 'feedback-test/a1/admin/private').length)).toBeGreaterThan(0);
  const saved = await page.evaluate(() => window.__calls.filter(c => c.kind === 'batch-set' && c.path === 'feedback-test/a1/admin/private').pop());
  expect(saved.data.adminNote).toContain('舊備註一');
  // v37 私人備註讀取失敗：禁止儲存覆蓋、明確提示；重試成功才恢復；回報資訊分行
  const r3 = page.locator('.pr-row[data-report-id="a3"]');
  await expect(r3.locator('.pr-meta-line')).toHaveCount(5);
  await expect(r3.locator('.pr-meta-line').first()).toContainText('回報者：');
  await expect(r3.locator('input[aria-label="管理員私人備註"]')).toBeDisabled();
  await expect(r3.getByRole('button', { name: '儲存處理狀態' })).toBeDisabled();
  await expect(r3).toContainText('私人備註讀取失敗，已禁止儲存以免覆蓋既有備註');
  await r3.getByRole('button', { name: '重新讀取私人備註' }).click();
  await expect(r3.locator('input[aria-label="管理員私人備註"]')).toHaveValue('備註三');
  await expect(r3.locator('input[aria-label="管理員私人備註"]')).toBeEnabled();
  await expect(r3.getByRole('button', { name: '儲存處理狀態' })).toBeEnabled();
});

/* 管理員私人備註偶爾沒存到：模擬真正 Firestore 的行為——送出當下本機快照先重畫，之後伺服器才確認 */
async function openNoteAdmin(page, site) {
  await page.addInitScript(() => {
    const item = { id: 'n1', text: '回報', createdAt: 2000, email: 'a@example.test', status: '待處理', messageSeq: 0, userUnreadCount: 0, adminUnreadCount: 0, statusSeq: 0, userStatusUnread: false };
    const S = window.__S = { item, priv: '原本備註', subs: [], commits: [], hold: false, release: null, fail: false };
    const snap = () => ({ forEach: f => f({ id: 'n1', ref: docRef(), data: () => ({ ...S.item }) }) });
    S.emit = () => S.subs.forEach(cb => cb(snap()));
    const privRef = { path: 'admin/private', get: () => Promise.resolve({ exists: true, data: () => ({ adminNote: S.priv, updatedAt: 1 }) }) };
    const docRef = () => ({ path: 'main', get: () => Promise.resolve({ exists: true, data: () => ({ ...S.item }) }),
      update: () => { S.deleting = true; S.emit(); return new Promise((_, no) => { S.failDelete = () => no(Object.assign(new Error('net'), { code: 'unavailable' })); }); },
      collection: sub => ({ orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }), doc: name => sub === 'admin' ? privRef : { path: sub + '/' + name, get: () => Promise.resolve({ exists: false }) } }) });
    const firestore = () => ({ collection: name => name === 'public' ? { doc: () => ({ onSnapshot: cb => { cb({ exists: false, data: () => ({}) }); return () => {}; } }) }
        : { orderBy: () => ({ limit: () => ({ onSnapshot: cb => { S.subs.push(cb); cb(snap()); return () => {}; } }) }),
            where: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }), doc: docRef },
      batch: () => { const ops = []; return { set: (r, d) => ops.push({ path: r.path, data: d }), update: (r, d) => ops.push({ path: r.path, data: d }), delete: () => {},
        commit: () => {
          const before = { ...S.item };
          ops.filter(o => o.path === 'main').forEach(o => Object.keys(o.data).forEach(k => { if (typeof o.data[k] !== 'object') S.item[k] = o.data[k]; }));
          S.emit();
          const done = () => { if (S.fail) { S.item = before; S.emit(); const e = new Error('net'); e.code = 'unavailable'; throw e; }
            ops.filter(o => o.path === 'admin/private').forEach(o => { S.priv = o.data.adminNote; }); S.commits.push(ops); S.emit(); };
          return S.hold ? new Promise(r => { S.release = r; }).then(done) : Promise.resolve().then(done);
        } }; } });
    firestore.FieldValue = { serverTimestamp: () => ({ ts: true }), delete: () => ({ del: true }) };
    const user = { email: 'jerry10655156@gmail.com', uid: 'adminN' };
    const mock = { apps: [{}], initializeApp: () => ({}), auth: () => ({ currentUser: user, getRedirectResult: () => Promise.resolve({}), onAuthStateChanged: cb => { cb(user); return () => {}; }, signOut: () => Promise.resolve() }), firestore };
    Object.defineProperty(window, 'firebase', { value: mock, writable: false, configurable: true });
  });
  await page.goto((site === '正式版' ? new URL('../', BASE).href : BASE) + encodeURIComponent('管理員') + '/' + encodeURIComponent('接收的回饋') + '/');
  const row = page.locator('.pr-row[data-report-id="n1"]');
  const note = row.locator('input[aria-label="管理員私人備註"]'), save = row.getByRole('button', { name: '儲存處理狀態' });
  await expect(note).toHaveValue('原本備註');
  return { row, note, save, msg: row.locator('.pr-save-note') };
}

for (const site of ['測試版', '正式版']) test(site + ' 私人備註：儲存途中繼續打的字不會被清掉，再存一次就完整', async ({ page }) => {
  const { row, note, save, msg } = await openNoteAdmin(page, site);
  await page.evaluate(() => { window.__S.hold = true; });
  await note.fill('第一段'); await expect(msg).toContainText('還沒儲存');
  await save.click();
  await expect.poll(() => page.evaluate(() => !!window.__S.release)).toBe(true);
  await expect(save).toBeDisabled(); await expect(msg).toContainText('儲存中');
  await note.fill('第一段加第二段');
  await row.locator('input[aria-label="修復版本"]').fill('v9');
  await page.evaluate(() => { window.__S.hold = false; window.__S.release(); });
  await expect(msg).toContainText('還沒儲存');
  await page.evaluate(() => window.__S.emit());
  await expect(note).toHaveValue('第一段加第二段');
  await expect(row.locator('input[aria-label="修復版本"]')).toHaveValue('v9');
  await save.click();
  await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => [window.__S.priv, window.__S.item.fixVersion])).toEqual(['第一段加第二段', 'v9']);
});

for (const site of ['測試版', '正式版']) test(site + ' 私人備註：打字時畫面更新不會打斷輸入，選字中不重畫', async ({ page }) => {
  const { note } = await openNoteAdmin(page, site);
  await note.fill(''); await note.focus();
  await page.keyboard.type('ab'); await page.keyboard.press('ArrowLeft');
  await page.evaluate(() => window.__S.emit());
  await expect(note).toBeFocused();
  await page.keyboard.type('X');
  await expect(note).toHaveValue('aXb');
  const r = await note.evaluate(async el => {
    el.dispatchEvent(new window.CompositionEvent('compositionstart', { bubbles: true }));
    window.__S.item.status = '處理中'; window.__S.emit();
    const during = document.contains(el);
    el.value = 'aX中b'; el.dispatchEvent(new window.Event('input', { bubbles: true }));
    el.dispatchEvent(new window.CompositionEvent('compositionend', { bubbles: true }));
    await new Promise(res => setTimeout(res, 50));
    return { during, after: document.contains(el) };
  });
  expect(r).toEqual({ during: true, after: false });
  await expect(note).toHaveValue('aX中b');
  await expect(page.locator('.pr-row[data-report-id="n1"]')).toContainText('狀態：處理中');
});

for (const site of ['測試版', '正式版']) test(site + ' 私人備註：另一台裝置改過時，只改狀態不蓋掉；兩邊都改就合併並要求再按一次', async ({ page }) => {
  const { row, note, save, msg } = await openNoteAdmin(page, site);
  await page.evaluate(() => { window.__S.priv = '電腦寫的'; });
  await row.locator('input[aria-label="修復版本"]').fill('v1');
  await save.click();
  await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => window.__S.priv)).toBe('電腦寫的');
  await expect(note).toHaveValue('電腦寫的');
  await note.fill('手機寫的');
  await page.evaluate(() => { window.__S.priv = '電腦又改了'; });
  await save.click();
  await expect(msg).toContainText('另一台裝置');
  expect(await page.evaluate(() => [window.__S.priv, window.__S.commits.length])).toEqual(['電腦又改了', 1]);
  await expect(note).toHaveValue(/電腦又改了.*手機寫的/);
  await save.click();
  await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => window.__S.priv)).toMatch(/電腦又改了[\s\S]*手機寫的/);
});

for (const site of ['測試版', '正式版']) test(site + ' 私人備註：存失敗後重試、或存的途中才打字，都不會蓋掉另一台剛寫的', async ({ page }) => {
  const { row, note, save, msg } = await openNoteAdmin(page, site);
  await page.evaluate(() => { window.__S.priv = '電腦寫的'; window.__S.fail = true; });
  await row.locator('input[aria-label="修復版本"]').fill('v1');
  await save.click(); await expect(msg).toContainText('沒有存到');
  await page.evaluate(() => { window.__S.fail = false; });
  await save.click(); await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => window.__S.priv)).toBe('電腦寫的');
  await page.evaluate(() => { window.__S.priv = '電腦第二次'; });
  await row.locator('input[aria-label="修復版本"]').fill('v2');
  await page.evaluate(() => { window.__S.hold = true; });
  await note.evaluate((el, b) => { [...document.querySelectorAll('.pr-btn')].find(x => x.textContent === b).click(); el.value = '手機途中寫的'; el.dispatchEvent(new window.Event('input', { bubbles: true })); }, '儲存處理狀態');
  await expect.poll(() => page.evaluate(() => !!window.__S.release)).toBe(true);
  await page.evaluate(() => { window.__S.hold = false; window.__S.release(); });
  await expect(msg).toContainText('後來改的還沒儲存');
  expect(await page.evaluate(() => window.__S.priv)).toBe('電腦第二次');
  await save.click(); await expect(msg).toContainText('另一台裝置');
  await expect(note).toHaveValue(/電腦第二次.*手機途中寫的/);
});

for (const site of ['測試版', '正式版']) test(site + ' 私人備註：沒存到會明講、字還在；提醒在按鈕下面', async ({ page }) => {
  const { note, save, msg } = await openNoteAdmin(page, site);
  await page.evaluate(() => { window.__S.fail = true; });
  await note.fill('重要備註'); await save.click();
  await expect(msg).toContainText('沒有存到');
  await expect(note).toHaveValue('重要備註'); await expect(save).toBeEnabled();
  /* 同一瞬間量兩個位置：分兩次量，中間列表剛好重畫就會量不到 */
  const gap = await page.evaluate(() => { const r = document.querySelector('.pr-row[data-report-id="n1"]'), at = (q) => r.querySelector(q).getBoundingClientRect(); return { h: at('.pr-save-note').height, d: at('.pr-save-note').top - at('.pr-actions').bottom }; });
  expect(gap.h).toBeGreaterThan(0); expect(gap.d).toBeGreaterThanOrEqual(-1);
  await page.evaluate(() => { window.__S.fail = false; });
  await save.click();
  await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => window.__S.priv)).toBe('重要備註');
});

/* 回報列表點了沒反應：按下去的瞬間剛好重畫，按鈕被換掉，那一下就沒了 */
async function pressWhile(page, btn, during) {
  await btn.scrollIntoViewIfNeeded();
  const r = await btn.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await during();
  await page.mouse.up();
}
const redraw = page => page.evaluate(() => { window.__S.item.fixVersion = 'v' + (window.__n = (window.__n || 0) + 1); window.__S.emit(); return window.__S.item.fixVersion; });

for (const site of ['測試版', '正式版']) test(site + ' 回報管理：按下時剛好重畫，儲存、對話、刪除都不會漏掉，放開後列表是最新的', async ({ page }) => {
  const { row, note, save, msg } = await openNoteAdmin(page, site);
  let v;
  await note.fill('按著時重畫');
  await pressWhile(page, save, async () => { v = await redraw(page); });
  await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => window.__S.priv)).toBe('按著時重畫');
  await expect(row).toContainText(v);
  await pressWhile(page, row.locator('.pr-conv-toggle'), async () => { v = await redraw(page); });
  await expect(row.locator('.pr-conv-toggle')).toHaveText('收合對話');
  await expect(row).toContainText(v);
  await pressWhile(page, row.getByRole('button', { name: '刪除', exact: true }), async () => { v = await redraw(page); });
  await expect(row.getByRole('button', { name: '確認刪除' })).toBeVisible();
  await expect(row).toContainText(v);
  /* 按了又滑開：不觸發，但畫面照樣補上 */
  await row.getByRole('button', { name: '取消' }).click();
  await pressWhile(page, row.locator('.pr-conv-toggle'), async () => { v = await redraw(page); await page.mouse.move(2, 2); });
  await expect(row).toContainText(v);
  await expect(row.locator('.pr-conv-toggle')).toHaveText('收合對話');
  /* 鍵盤空白鍵同樣算按著 */
  await row.locator('.pr-conv-toggle').focus();
  await page.keyboard.down(' '); v = await redraw(page); await page.keyboard.up(' ');
  await expect(row.locator('.pr-conv-toggle')).toHaveText('對話');
  await expect(row).toContainText(v);
});

for (const site of ['測試版', '正式版']) test(site + ' 回報管理：狀態選單開著時不重畫；別台改過狀態，沒動過的狀態不會被存回舊的', async ({ page }) => {
  const { row, note, save, msg } = await openNoteAdmin(page, site);
  const st = row.locator('select[aria-label="處理狀態"]');
  /* 這頁用系統原生選單：點開後節點不能被換掉，否則選單會自己關上 */
  const same = await st.evaluateHandle(el => el);
  await st.dispatchEvent('pointerdown', { bubbles: true }); await st.dispatchEvent('pointerup', { bubbles: true }); await st.dispatchEvent('click', { bubbles: true });
  const v = await redraw(page);
  await page.waitForTimeout(400);
  expect(await same.evaluate(el => document.contains(el))).toBe(true);
  await expect(row).not.toContainText(v);
  await st.selectOption('處理中');
  await expect(st).toHaveValue('處理中');
  await expect(row).toContainText(v);
  await save.click(); await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => window.__S.item.status)).toBe('處理中');
  /* 點開又點別處：不選也會補畫 */
  await st.dispatchEvent('pointerdown', { bubbles: true }); await st.dispatchEvent('pointerup', { bubbles: true }); await st.dispatchEvent('click', { bubbles: true });
  const v2 = await redraw(page);
  await page.mouse.click(2, 2);
  await expect(row).toContainText(v2);
  await note.fill('只改備註');
  await pressWhile(page, save, () => page.evaluate(() => { window.__S.item.status = '已修復'; window.__S.item.fixVersion = 'v99'; window.__S.emit(); }));
  await expect(msg).toHaveText('已儲存。');
  expect(await page.evaluate(() => [window.__S.item.status, window.__S.item.fixVersion, window.__S.priv])).toEqual(['已修復', 'v99', '只改備註']);
});

for (const site of ['測試版', '正式版']) test(site + ' 回報管理：確認刪除重畫後還在、有取消鍵、按別的按鈕就取消；刪除中不能重複按', async ({ page }) => {
  const { row } = await openNoteAdmin(page, site);
  const del = row.getByRole('button', { name: '刪除', exact: true }), sure = row.getByRole('button', { name: '確認刪除' }), cancel = row.getByRole('button', { name: '取消' });
  await expect(cancel).toHaveCount(0);
  await del.click(); await redraw(page);
  await expect(sure).toBeVisible(); await expect(cancel).toBeVisible();
  await cancel.click(); await expect(del).toBeVisible(); await expect(cancel).toHaveCount(0);
  await del.click(); await row.locator('.pr-conv-toggle').click();
  await expect(del).toBeVisible();
  await del.click(); await sure.click();
  const doing = row.getByRole('button', { name: '刪除中…' });
  await expect(doing).toBeDisabled(); await redraw(page); await expect(doing).toBeDisabled();
  await page.evaluate(() => window.__S.failDelete());
  await expect(sure).toBeEnabled(); await expect(cancel).toBeVisible();
});

for (const site of ['測試版', '正式版']) test(site + ' 我的問題回報：按下「對話」時剛好重畫，不會漏掉', async ({ page }) => {
  await page.addInitScript(() => {
    const item = { id: 'p1', text: '我的回報', createdAt: 1000, email: 'a@example.test', status: '待處理' };
    const subs = [];
    const snap = () => ({ forEach: f => f({ id: item.id, data: () => ({ ...item }) }) });
    window.__P = { item, emit: () => subs.forEach(cb => cb(snap())) };
    const on = () => ({ onSnapshot: cb => { subs.push(cb); cb(snap()); return () => {}; } });
    const docRef = () => ({ get: () => Promise.resolve({ exists: true, data: () => ({ ...item }) }), update: () => Promise.resolve(),
      collection: () => ({ orderBy: () => ({ limit: () => ({ onSnapshot: cb => { cb({ forEach: () => {} }); return () => {}; } }) }), doc: () => ({ get: () => Promise.resolve({ exists: false }) }) }) });
    const firestore = () => ({ collection: () => ({ where: () => ({ limit: on, orderBy: () => ({ limit: on }) }), doc: docRef }),
      batch: () => ({ set: () => {}, update: () => {}, commit: () => Promise.resolve() }) });
    firestore.FieldValue = { serverTimestamp: () => ({}) };
    const user = { email: 'a@example.test', uid: 'p1u' };
    Object.defineProperty(window, 'firebase', { value: { apps: [{}], auth: () => ({ currentUser: user, onAuthStateChanged: cb => { cb(user); return () => {}; } }), firestore }, writable: false, configurable: true });
  });
  await page.goto(site === '正式版' ? new URL('../', BASE).href : BASE);
  await page.click('#pr-btn'); await page.click('#pr-tab-my');
  const toggle = page.locator('#pr-my-list .pr-conv-toggle');
  await pressWhile(page, toggle, () => page.evaluate(() => { window.__P.item.status = '處理中'; window.__P.emit(); }));
  await expect(toggle).toHaveText('收合對話');
  await expect(page.locator('#pr-my-list')).toContainText('狀態：處理中');
  await page.fill('.pr-conv-text', '草稿');
  await pressWhile(page, toggle, () => page.evaluate(() => window.__P.emit()));
  await expect(toggle).toHaveText('對話');
});

/* UI-001（P2）：寵物目標血脈下拉展開後不得被下一張卡片遮擋。
   根因：.card{backdrop-filter} 建立 stacking context，清單（z-index:90）
   被困在所屬卡片層級內，遭 DOM 在後的下一張卡片覆蓋；
   共用元件 custom-select.js 展開時提升祖先層級、關閉還原。 */
test('UI-001 寵物下拉清單不被下一張卡片遮擋', async ({ page }) => {
  await page.goto(BASE + encodeURIComponent('寵物計算機') + '/');
  const sel = page.locator('#pet1-tgt-grade');
  if (!(await page.locator('#pet1-body').isVisible())) await page.click('#pet1-toggle');
  await expect(sel).toBeVisible();
  await sel.evaluate(el => {
    const r = el.getBoundingClientRect();
    window.scrollBy(0, r.top - 120); // 讓清單向下展開、跨到下一張卡片上方
  });
  await sel.dispatchEvent('mousedown');
  const list = page.locator('#pet1-tgt-grade-cs-list');
  await expect(list).toBeVisible();
  const covered = await page.evaluate(() => {
    const l = document.querySelector('#pet1-tgt-grade-cs-list');
    const r = l.getBoundingClientRect();
    const pts = [
      [r.left + r.width / 2, r.bottom - 6],
      [r.left + 8, r.bottom - 6],
      [r.right - 8, r.bottom - 6],
      [r.left + r.width / 2, r.top + r.height / 2]
    ];
    return pts.some(([x, y]) => {
      const top = document.elementFromPoint(x, y);
      return !(top && (top === l || l.contains(top)));
    });
  });
  expect(covered).toBe(false);
});

/* UI-002（P2）：星痕表格（固定版面九欄）星等下拉的二字標籤不得截斷：
   可用文字寬（欄寬−左右內距−邊框）須 >= 以 computed font 量測的標籤寬。 */
test('UI-002 星痕表格星等下拉文字不截斷', async ({ page }) => {
  await page.goto(BASE + encodeURIComponent('星痕計算機') + '/');
  const m = await page.evaluate(() => {
    const sel = document.querySelector('#xh-star-0');
    const cs = getComputedStyle(sel);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const need = Math.max.apply(null, ['零星', '一星', '二星', '三星'].map(s => ctx.measureText(s).width));
    const avail = sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      - (parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth));
    return { need, avail };
  });
  expect(m.avail).toBeGreaterThanOrEqual(m.need);
});


// v39 B-032/B-001/B-007/B-029 瀏覽器回歸（Playwright 實際拖曳，非只查按鈕存在）
// 執行（tests/ 目錄）：npx playwright test menu-order-drag.spec.js --config=playwright.config.js
// 注意：playwright.config.js 的 testMatch 僅 ui-playwright.spec.js 時，
// 以 `npx playwright test menu-order-drag.spec.js` 需 config 允許；本檔亦可由
// BASE_URL 指向本機靜態站。訪客/假管理員身分操作，只寫本機 test: 命名空間。
const { test, expect } = require('@playwright/test');
const { isolateOnline } = require('./isolate-online');
isolateOnline(test);

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4173/' +
  encodeURIComponent('一念逍遙') + '/' + encodeURIComponent('測試版') + '/').replace(/\/?$/, '/');
const OWNER = 'jerry10655156@gmail.com';

async function cardIds(page) {
  return page.locator('.list .menu-order-item').evaluateAll(
    els => els.map(el => el.getAttribute('data-order-id')));
}
async function sidebarIds(page, group) {
  const ids = group === 'admin'
    ? ['announcement', 'feedback']
    : ['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao'];
  return page.locator('#sidebar a.sub[data-order-id]').evaluateAll(
    (els, want) => els.map(el => el.getAttribute('data-order-id')).filter(id => want.includes(id)), ids);
}
async function seed(page, entries) {
  await page.addInitScript(es => {
    try { es.forEach(([k, v]) => localStorage.setItem(k, v)); } catch (e) {}
  }, entries);
}
async function dragHandle(page, itemIndex, dy) {
  /* 其他卡片換位有 0.17 秒滑動，等它停好再量座標 */
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.list .menu-order-item')].reduce((n, e) => n + e.getAnimations().length, 0))).toBe(0);
  const handle = page.locator('.list .menu-order-item').nth(itemIndex).locator('.menu-order-handle');
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 8 });
  await page.mouse.move(x, y + dy, { steps: 8 });
  await page.mouse.up();
}

test('目錄滑鼠拖曳跨位：DOM/側欄/保存一致，拖曳後不跳頁', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 900 });
  await page.goto(BASE);
  await expect(page.locator('#menu-order-start')).toBeVisible();
  expect(await cardIds(page)).toEqual(['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  await page.click('#menu-order-start');
  const first = page.locator('.list .menu-order-item').first();
  const h = (await first.boundingBox()).height;
  await dragHandle(page, 0, h * 2 + 24);
  const after = await cardIds(page);
  expect(after[2]).toBe('shuaguai');
  expect(decodeURIComponent(page.url())).toBe(decodeURIComponent(BASE));
  await page.click('#menu-order-done');
  expect(await sidebarIds(page, 'calc')).toEqual(after);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('test:guest:shuaguai.menuOrder.v1')).order);
  expect(saved).toEqual(after);
  await page.reload();
  expect(await cardIds(page)).toEqual(after);
});

test('目錄觸控拖曳（pointer 序列）＋取消還原', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE);
  await page.click('#menu-order-start');
  const handle = page.locator('.list .menu-order-item').first().locator('.menu-order-handle');
  const box = await handle.boundingBox();
  const itemH = (await page.locator('.list .menu-order-item').first().boundingBox()).height;
  await page.evaluate(({ x, y, dy }) => {
    const el = document.querySelector('.list .menu-order-item .menu-order-handle');
    const opts = yy => ({
      pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true,
      clientX: x, clientY: yy
    });
    el.dispatchEvent(new window.PointerEvent('pointerdown', opts(y)));
    el.dispatchEvent(new window.PointerEvent('pointermove', opts(y + dy / 2)));
    el.dispatchEvent(new window.PointerEvent('pointermove', opts(y + dy)));
    el.dispatchEvent(new window.PointerEvent('pointerup', opts(y + dy)));
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2, dy: itemH + 20 });
  expect((await cardIds(page))[0]).toBe('wanyaoguo');
  await page.click('#menu-order-cancel');
  expect(await cardIds(page)).toEqual(['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  expect(await sidebarIds(page, 'calc')).toEqual(['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
});

/* 宇澤 2026-12-24 錄影：電腦一排兩張時，往右拖會跳到第二排、拖過一格就卡住、放開後還黏著 */
test('電腦兩排：抓卡片任何地方都能拖，卡片跟著滑鼠，連續拖過每一格都落在對的位置', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BASE); await page.click('#menu-order-start');
  const items = page.locator('.list .menu-order-item'), ids = () => cardIds(page);
  const slots = await items.evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  expect(Math.abs(slots[0].y - slots[1].y)).toBeLessThan(2); // 確定是一排兩張
  const grab = { x: slots[0].x - 60, y: slots[0].y - 10 }; // 不是把手的位置
  const to = async i => { await page.mouse.move(grab.x + slots[i].x - slots[0].x, grab.y + slots[i].y - slots[0].y, { steps: 10 }); };
  await page.mouse.move(grab.x, grab.y); await page.mouse.down();
  for (const i of [1, 3, 2, 4, 0, 1]) {
    await to(i);
    expect((await ids()).indexOf('shuaguai'), '拖到第 ' + (i + 1) + ' 格').toBe(i);
    const g = await page.locator('.menu-order-ghost').boundingBox();
    expect(Math.abs(g.x + g.width / 2 - slots[i].x)).toBeLessThan(3);
    expect(Math.abs(g.y + g.height / 2 - slots[i].y)).toBeLessThan(3);
  }
  await page.mouse.up();
  await expect(page.locator('.menu-order-ghost')).toHaveCount(0);
  await expect(page.locator('.menu-dragging')).toHaveCount(0);
  expect(await ids()).toEqual(['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  await page.mouse.move(slots[4].x, slots[4].y, { steps: 5 }); // 放開後再移動，不能還黏著
  expect(await ids()).toEqual(['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  await page.click('#menu-order-done');
  expect(await sidebarIds(page, 'calc')).toEqual(['wanyaoguo', 'shuaguai', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  expect(decodeURIComponent(page.url())).toBe(decodeURIComponent(BASE));
});

test('排序按鈕不蓋到卡片標題和說明；上下鈕照常能用', async ({ page }) => {
  for (const width of [390, 820, 1280]) {
    await page.setViewportSize({ width, height: 900 }); await page.goto(BASE); await page.click('#menu-order-start');
    const hit = await page.locator('.list .menu-order-item').evaluateAll(l => l.flatMap(e => {
      const text = [...e.querySelectorAll('h2, p')].flatMap(n => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()]; });
      return [...e.querySelectorAll('.menu-order-move')].filter(b => { const c = b.getBoundingClientRect(); return c.width < 36 || text.some(h => Math.min(c.right, h.right) > Math.max(c.left, h.left) + 1 && Math.min(c.bottom, h.bottom) > Math.max(c.top, h.top) + 1); }).map(b => b.getAttribute('aria-label')); }).length);
    expect(hit, 'width ' + width).toBe(0);
  }
  await page.locator('.list .menu-order-item').first().getByRole('button', { name: /下移/ }).click();
  expect((await cardIds(page)).slice(0, 2)).toEqual(['wanyaoguo', 'shuaguai']);
});

test('拖曳中斷（pointercancel）還原本次前且保留排序模式', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 900 });
  await page.goto(BASE);
  await page.click('#menu-order-start');
  const itemH = (await page.locator('.list .menu-order-item').first().boundingBox()).height;
  await page.evaluate(dy => {
    const el = document.querySelector('.list .menu-order-item .menu-order-handle');
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const opts = yy => ({
      pointerId: 9, pointerType: 'mouse', button: 0, bubbles: true, clientX: x, clientY: yy
    });
    el.dispatchEvent(new window.PointerEvent('pointerdown', opts(y)));
    el.dispatchEvent(new window.PointerEvent('pointermove', opts(y + dy)));
    el.dispatchEvent(new window.PointerEvent('pointercancel', opts(y + dy)));
  }, itemH + 20);
  expect(await cardIds(page)).toEqual(['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  await expect(page.locator('#menu-order-done')).toBeVisible();
});

test('恢復預設免確認、完成才存、取消還原', async ({ page }) => {
  await seed(page, [[
    'test:guest:shuaguai.menuOrder.v1',
    JSON.stringify({ order: ['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao'], updatedAt: 100 })
  ]]);
  await page.goto(BASE);
  expect(await cardIds(page)).toEqual(['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao']);
  await page.click('#menu-order-start');
  await page.click('#menu-order-reset');
  expect(await cardIds(page)).toEqual(['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
  // 完成前未儲存
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('test:guest:shuaguai.menuOrder.v1')).order))
    .toEqual(['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao']);
  await page.click('#menu-order-cancel');
  expect(await cardIds(page)).toEqual(['chongwu', 'xinghen', 'wanyaoguo', 'shuaguai', 'zhuangbei', 'libao']);
  await page.click('#menu-order-start');
  await page.click('#menu-order-reset');
  await page.click('#menu-order-done');
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('test:guest:shuaguai.menuOrder.v1')).order))
    .toEqual(['shuaguai', 'wanyaoguo', 'xinghen', 'chongwu', 'zhuangbei', 'libao']);
});

test('舊資料注入含已移除/跨組 id 不重現、有效序保留', async ({ page }) => {
  await seed(page, [
    ['test:guest:shuaguai.menuOrder.v1',
      JSON.stringify({ order: ['return-formal', 'chongwu', 'announcement', 'shuaguai'], updatedAt: 100 })],
    ['test:guest:shuaguai.menuOrder.testAdmin.v1',
      JSON.stringify({ order: ['shuaguai', 'feedback', 'return-formal'], updatedAt: 100 })]
  ]);
  await page.goto(BASE);
  expect(await cardIds(page)).toEqual(['chongwu', 'shuaguai', 'wanyaoguo', 'xinghen', 'zhuangbei', 'libao']);
  expect(await sidebarIds(page, 'admin')).toEqual(['announcement', 'feedback']); // 管理員固定順序
  await expect(page.locator('#sidebar a.return-formal')).toHaveCount(1);
  await expect(page.locator('#sidebar a.return-formal')).toBeVisible();
});

test('返回正式版固定五計算機後管理員區前、訪客可見、另開分頁', async ({ page }) => {
  await page.goto(BASE);
  const order = await page.locator('#sidebar > *').evaluateAll(els => els.map(el =>
    el.getAttribute('data-order-id') || el.className || el.textContent.trim()));
  const ret = order.findIndex(x => String(x).includes('return-formal'));
  expect(ret).toBeGreaterThan(order.indexOf('zhuangbei'));
  const link = page.locator('#sidebar a.return-formal');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('href', '../');
  await expect(page.locator('#sidebar a.admin-only:not([hidden])')).toHaveCount(0);
});

function fakeFirebaseInit(ownerEmail) {
  if (window.__fakeAuth) return;
  var user = { uid: 'u-owner', email: ownerEmail };
  function coll() {
    return { doc: function () { return docRef(); },
      where: function () { return this; }, orderBy: function () { return this; },
      limit: function () { return this; },
      get: function () { return Promise.resolve({ docs: [], empty: true, size: 0, forEach: function () {} }); },
      onSnapshot: function (cb) {
        setTimeout(function () { cb({ docs: [], empty: true, size: 0, forEach: function () {} }); }, 0);
        return function () {};
      } };
  }
  function docRef() {
    return { get: function () { return Promise.resolve({ exists: false, data: function () { return undefined; } }); },
      set: function () { return Promise.resolve(); },
      update: function () { return Promise.resolve(); },
      delete: function () { return Promise.resolve(); },
      onSnapshot: function (cb) {
        setTimeout(function () { cb({ exists: false, data: function () { return undefined; } }); }, 0);
        return function () {};
      },
      collection: function () { return coll(); } };
  }
  function firestoreFn() { return { collection: coll,
    runTransaction: function (fn) { return Promise.resolve().then(function () { return fn({ get: function () { return Promise.resolve({ exists: false, data: function () { return undefined; } }); }, set: function () {}, update: function () {} }); }); } }; }
  firestoreFn.FieldValue = { serverTimestamp: function () { return Date.now(); },
    delete: function () { return { __delete: true }; } };
  var auth = { get currentUser() { return user; },
    onAuthStateChanged: function (cb) {
      setTimeout(function () { cb(user); }, 0);
      return function () {};
    },
    signOut: function () { return Promise.resolve(); },
    signInWithPopup: function () { return Promise.reject(new Error('mock')); },
    signInWithRedirect: function () { return Promise.resolve(); },
    getRedirectResult: function () { return Promise.resolve(null); } };
  function authFn() { return auth; }
  authFn.GoogleAuthProvider = function () {};
  window.firebase = { apps: [{}], initializeApp: function () {},
    auth: authFn, firestore: firestoreFn };
  window.__fakeAuth = true;
}

test('管理員選單固定順序、不能調整；舊的管理員排序不再套用', async ({ page }) => {
  await page.route('**://www.gstatic.com/**', route => route.abort());
  await page.addInitScript(fakeFirebaseInit, OWNER);
  await seed(page, [['test:u-owner:shuaguai.menuOrder.testAdmin.v1', JSON.stringify({ order: ['feedback', 'announcement'], updatedAt: 100 })]]);
  for (const base of [BASE, new URL('../', BASE).href]) {
    await page.goto(base + encodeURIComponent('管理員') + '/');
    await expect(page.locator('.list a.tool h2')).toHaveText(['公告設定', '問題回報管理']);
    await page.waitForTimeout(300);
    await expect(page.locator('#menu-order-bar')).toHaveCount(0);
    await expect(page.locator('.list .menu-order-handle')).toHaveCount(0);
    const side = await page.locator('#sidebar a.sub.admin-only').allTextContents();
    expect(side.findIndex(x => x.includes('公告設定'))).toBeLessThan(side.findIndex(x => x.includes('問題回報管理')));
  }
  expect(await page.evaluate(() => localStorage.getItem('test:u-owner:shuaguai.menuOrder.testAdmin.v1'))).toContain('"updatedAt":100'); // 舊資料不動
});

test('正式版：手機觸控與滑鼠都能拖曳，存進正式版自己的排序', async ({ page }) => {
  const F = new URL('../', BASE).href;
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(F);
  await page.click('#menu-order-start');
  const h = (await page.locator('.list .menu-order-item').first().boundingBox()).height;
  await page.evaluate(dy => {
    const el = document.querySelector('.menu-order-handle'), r = el.getBoundingClientRect(), x = r.left + 5, y = r.top + 5;
    const fire = (t, yy) => el.dispatchEvent(new window.PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x, clientY: yy }));
    fire('pointerdown', y); fire('pointermove', y + dy / 2); fire('pointermove', y + dy); fire('pointerup', y + dy);
  }, h + 20);
  expect((await cardIds(page))[0]).toBe('wanyaoguo');
  await dragHandle(page, 0, h * 2 + 24);
  const after = await cardIds(page);
  expect(after[2]).toBe('wanyaoguo');
  await page.click('#menu-order-done');
  const read = () => page.evaluate(() => [JSON.parse(localStorage.getItem('guest:shuaguai.menuOrder.v1')).order, localStorage.getItem('test:guest:shuaguai.menuOrder.v1')]);
  expect(await read()).toEqual([after, null]);
  await page.reload();
  expect(await cardIds(page)).toEqual(after);
  const side = (await page.locator('#sidebar a.sub:not(.admin-only)').allTextContents()).map(x => x.trim());
  expect(side).toEqual((await page.locator('.list a.tool h2').allTextContents()).map(x => x.trim()));
});

test('Esc 逐層：下拉→彈窗→手機側欄，每次一層', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE);
  await page.evaluate(() => {
    const sel = document.createElement('select');
    sel.id = 'esc-test-select';
    sel.setAttribute('data-custom-select', '');
    sel.innerHTML = '<option value="a">甲</option><option value="b">乙</option>';
    document.querySelector('.wrap').appendChild(sel);
    window.CustomSelect.enhance(sel);
    const modal = document.createElement('div');
    modal.id = 'esc-test-modal';
    modal.setAttribute('data-esc-modal', '');
    modal.innerHTML = '<button type="button" id="esc-test-close">關閉</button>';
    modal.setAttribute('data-esc-close', '#esc-test-close');
    document.body.appendChild(modal);
    document.getElementById('esc-test-close')
      .addEventListener('click', () => { modal.hidden = true; });
  });
  await page.click('#btn-menu');
  await expect(page.locator('#sidebar')).toHaveClass(/open/);
  await page.locator('#esc-test-select').dispatchEvent('mousedown');
  await expect(page.locator('.cs-listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cs-listbox')).toBeHidden();
  await expect(page.locator('#esc-test-modal')).toBeVisible();
  await expect(page.locator('#sidebar')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#esc-test-modal')).toBeHidden();
  await expect(page.locator('#sidebar')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebar')).not.toHaveClass(/open/);
});

test('自訂下拉：選擇觸發 change、程式化設值 refresh 同步、鍵盤操作', async ({ page }) => {
  await page.goto(BASE);
  await page.evaluate(() => {
    const sel = document.createElement('select');
    sel.id = 'cs-test-select';
    sel.setAttribute('data-custom-select', '');
    sel.setAttribute('aria-label', '測試下拉');
    sel.innerHTML = '<option value="a">甲</option><option value="b" disabled>乙</option>' +
      '<option value="c">丙</option>';
    document.querySelector('.wrap').appendChild(sel);
    window.__csChanges = [];
    sel.addEventListener('change', () => window.__csChanges.push(sel.value));
    window.CustomSelect.enhance(sel);
  });
  const sel = page.locator('#cs-test-select');
  await sel.dispatchEvent('mousedown');
  await expect(page.locator('.cs-listbox [role="option"]')).toHaveCount(3);
  await page.locator('.cs-option', { hasText: '丙' }).click();
  expect(await sel.inputValue()).toBe('c');
  expect(await page.evaluate(() => window.__csChanges)).toEqual(['c']);
  await page.evaluate(() => {
    const s = document.getElementById('cs-test-select');
    s.value = 'a';
    window.CustomSelect.refresh(s);
  });
  await sel.dispatchEvent('mousedown');
  await expect(page.locator('.cs-option[aria-selected="true"]')).toHaveText('甲');
  await page.keyboard.press('ArrowDown'); // 跳過 disabled 乙 → 丙
  await page.keyboard.press('Enter');
  expect(await sel.inputValue()).toBe('c');
  expect(await page.evaluate(() => window.__csChanges)).toEqual(['c', 'c']);
});

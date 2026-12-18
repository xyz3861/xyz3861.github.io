// v20 跨瀏覽器整合測試：真實測試版網站程式 + Firebase SDK(compat) +
// Authentication Emulator + Firestore Emulator + Playwright 雙 Browser Context。
//
// 執行（在 tests/ 目錄）：npm run test:cross
//   run.sh 會以 firebase emulators:exec 啟動 demo 專案後執行本檔。
// 安全邊界：
//   - 只連本機 Emulator（127.0.0.1:19099 / 18080）與 demo-yinian-test，
//     攔截 HTML 把網站設定改寫為 demo 專案並注入 useEmulator，
//     任何請求都不會連到正式 Firebase；虛擬帳號僅存在 Emulator。
//   - Firebase SDK 由 node_modules 本機檔案提供（攔截 gstatic CDN），離線可跑。
// 每項驗證同時比對三處：實際畫面（方案列/排序/同步圖示）、
// 本機 localStorage（test:UID: 命名空間）、Emulator 資料庫文件。
const { test, expect } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const path = require('path');

const AUTH = 'http://127.0.0.1:19099';
const FS = 'http://127.0.0.1:18080';
const PROJECT = 'demo-yinian-test';
// SITE_ROOT = 測試版目錄；其父層（一念逍遙/）為靜態根，../bg.css 才解析得到。
const SITE_ROOT = process.env.SITE_ROOT || path.resolve(__dirname, '..', '..');
const STATIC_ROOT = path.dirname(SITE_ROOT);
const SITE_NAME = path.basename(SITE_ROOT);
const SDK_DIR = path.resolve(__dirname, '..', 'node_modules', 'firebase');

const CALCS = [
  { name: '刷怪計算機', prefix: 'shuaguai', field: 'testPresets', deleted: 'testDeletedPresets' },
  { name: '萬妖果計算機', prefix: 'wanyaoguo', field: 'testWanyaoguoPresets', deleted: 'testWanyaoguoDeletedPresets' },
  { name: '星痕計算機', prefix: 'xinghen', field: 'testXinghenPresets', deleted: 'testXinghenDeletedPresets' },
  { name: '寵物計算機', prefix: 'chongwu', field: 'testChongwuPresets', deleted: 'testChongwuDeletedPresets' },
];

// Chrome Private Network Access 會擋 127.0.0.1 不同 port 的 loopback 請求，測試需放行。
test.setTimeout(180000);
test.use({ launchOptions: { args: [
  '--disable-features=BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,LocalNetworkAccessChecks',
] } });

let server, base;
test.beforeAll(async () => {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(STATIC_ROOT, p);
    if (!file.startsWith(STATIC_ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('nf');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/${encodeURIComponent(SITE_NAME)}/`;
});
test.afterAll(async () => { if (server) await new Promise(r => server.close(r)); });

async function clearEmulators() {
  await fetch(`${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
}
async function makeUser(email) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'test-password-1', returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.localId) throw new Error('建立 Emulator 帳號失敗: ' + JSON.stringify(j));
  return { email, password: 'test-password-1', uid: j.localId };
}
function decodeValue(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  return undefined;
}
function decodeFields(fields) {
  const o = {};
  for (const [k, v] of Object.entries(fields)) o[k] = decodeValue(v);
  return o;
}
async function emuDoc(uid) {
  const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/users-test/${uid}`,
    { headers: { Authorization: 'Bearer owner' } });
  if (r.status === 404) return null;
  const j = await r.json();
  return j.fields ? decodeFields(j.fields) : null;
}
async function waitEmu(uid, pred, msg) {
  await expect.poll(async () => {
    const d = await emuDoc(uid);
    return d && pred(d) ? 'ok' : JSON.stringify(d && Object.keys(d));
  }, { timeout: 20000, message: msg }).toBe('ok');
  return emuDoc(uid);
}

// 攔截：HTML 改寫為 demo 專案 + 注入 useEmulator；SDK 改本機檔案。
async function wireEmulator(context) {
  await context.route('https://www.gstatic.com/firebasejs/**', route => {
    const file = path.join(SDK_DIR, path.basename(new URL(route.request().url()).pathname));
    route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(file) });
  });
  await context.route('**/*.html', async route => {
    const res = await route.fetch();
    let html = await res.text();
    html = html
      .replace(/apiKey:\s*"[^"]*"/g, 'apiKey: "fake-api-key"')
      .replace(/authDomain:\s*"[^"]*"/g, 'authDomain: "127.0.0.1"')
      .replace(/projectId:\s*"[^"]*"/g, `projectId: "${PROJECT}"`)
      .replace(/(firebase-firestore-compat\.js"><\/script>)/,
        '$1<script>(function(){var o=firebase.initializeApp.bind(firebase);' +
        'firebase.initializeApp=function(c,n){var app=o(c,n);' +
        'try{firebase.auth().useEmulator("' + AUTH + '",{disableWarnings:true});}catch(e){}' +
        'try{firebase.firestore().useEmulator("127.0.0.1",18080);}catch(e){}return app;};})();</script>');
    route.fulfill({ response: res, body: html, contentType: 'text/html; charset=utf-8' });
  });
  // 目錄頁路徑以 / 結尾（無 .html），同樣攔截文件請求
  await context.route('**/', async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    let html = await res.text();
    if (!html.includes('firebase-firestore-compat')) return route.fulfill({ response: res, body: html });
    html = html
      .replace(/apiKey:\s*"[^"]*"/g, 'apiKey: "fake-api-key"')
      .replace(/authDomain:\s*"[^"]*"/g, 'authDomain: "127.0.0.1"')
      .replace(/projectId:\s*"[^"]*"/g, `projectId: "${PROJECT}"`)
      .replace(/(firebase-firestore-compat\.js"><\/script>)/,
        '$1<script>(function(){var o=firebase.initializeApp.bind(firebase);' +
        'firebase.initializeApp=function(c,n){var app=o(c,n);' +
        'try{firebase.auth().useEmulator("' + AUTH + '",{disableWarnings:true});}catch(e){}' +
        'try{firebase.firestore().useEmulator("127.0.0.1",18080);}catch(e){}return app;};})();</script>');
    route.fulfill({ response: res, body: html, contentType: 'text/html; charset=utf-8' });
  });
}

async function newDevice(browser) {
  const context = await browser.newContext();
  await wireEmulator(context);
  return { context, page: await context.newPage() };
}
async function signIn(page, user) {
  await page.evaluate(async u => {
    await firebase.auth().signInWithEmailAndPassword(u.email, u.password);
  }, user);
  await expect.poll(() => page.evaluate(() => window.__authUid), { timeout: 15000 }).toBe(user.uid);
}
async function openCalc(page, calc) {
  await page.goto(base + encodeURIComponent(calc.name) + '/');
  const toggle = page.locator('#preset-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(page.locator('#preset-body')).toBeVisible();
}
function rowByName(page, name) {
  return page.locator('.preset-row', { has: page.locator('.pname', { hasText: name }) }).first();
}
async function createPreset(page, name) {
  await page.fill('#preset-name', name);
  await page.click('#btn-save-preset');
  await expect(rowByName(page, name)).toBeVisible();
}
async function localPresets(page, uid, calc) {
  return page.evaluate(([u, p]) => {
    const raw = localStorage.getItem(`test:${u}:${p}.presets.v1`);
    return raw ? JSON.parse(raw).map(x => x.name) : null;
  }, [uid, calc.prefix]);
}
async function expectThreeWay(page, uid, calc, names) {
  // 畫面
  await expect(page.locator('.preset-row .pname')).toHaveCount(names.length);
  for (const n of names) await expect(rowByName(page, n)).toBeVisible();
  // 本機
  expect((await localPresets(page, uid, calc)).sort()).toEqual([...names].sort());
  // Emulator
  const doc = await waitEmu(uid, d =>
    JSON.stringify((d[calc.field] || []).map(x => x.name).sort()) === JSON.stringify([...names].sort()),
    calc.name + ' Emulator 方案一致');
  expect(doc[calc.field].map(x => x.name).sort()).toEqual([...names].sort());
}

test.beforeEach(async () => { await clearEmulators(); });

for (const calc of CALCS) {
  test(`${calc.name} 同帳號雙裝置：新增/改名/刪除同步，三處一致`, async ({ browser }) => {
    const user = await makeUser('alice@example.test');
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await openCalc(a.page, calc); await signIn(a.page, user);
    await openCalc(b.page, calc); await signIn(b.page, user);

    // A 新增 → B 畫面/本機/Emulator 同步
    await createPreset(a.page, '跨裝置方案');
    await expect(rowByName(b.page, '跨裝置方案')).toBeVisible({ timeout: 20000 });
    await expectThreeWay(b.page, user.uid, calc, ['跨裝置方案']);

    // B 改名 → A 同步
    await rowByName(b.page, '跨裝置方案').getByRole('button', { name: /^改名/ }).click();
    await b.page.fill(calc.name === '刷怪計算機' ? 'input.rename-input' : 'input.rename', '改名後方案');
    await b.page.getByRole('button', { name: '確認改名' }).click();
    await expect(rowByName(a.page, '改名後方案')).toBeVisible({ timeout: 20000 });
    await expectThreeWay(a.page, user.uid, calc, ['改名後方案']);

    // A 刪除（兩段確認）→ B 同步消失且不復活
    const row = rowByName(a.page, '改名後方案');
    await row.getByRole('button', { name: /^刪除/ }).click();
    await rowByName(a.page, '改名後方案').getByRole('button', { name: /確認|刪除/ }).first().click();
    await expect(a.page.locator('.preset-row')).toHaveCount(0);
    await expect(b.page.locator('.preset-row')).toHaveCount(0, { timeout: 20000 });
    const doc = await waitEmu(user.uid, d => (d[calc.field] || []).length === 0 &&
      (d[calc.deleted] || []).length >= 1, calc.name + ' 刪除紀錄寫入 Emulator');
    expect(doc[calc.deleted].length).toBeGreaterThanOrEqual(1);
    // B 重新整理不得復活
    await openCalc(b.page, calc);
    await expect(b.page.locator('.preset-row')).toHaveCount(0);
    await a.context.close(); await b.context.close();
  });
}

test('不同帳號隔離：B 看不到 A 的方案與排序', async ({ browser }) => {
  const alice = await makeUser('alice@example.test');
  const bob = await makeUser('bob@example.test');
  const calc = CALCS[0];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, alice);
  await createPreset(a.page, 'Alice 專屬');
  await waitEmu(alice.uid, d => (d[calc.field] || []).length === 1, 'alice 方案入庫');
  await openCalc(b.page, calc); await signIn(b.page, bob);
  await b.page.waitForTimeout(3000);
  await expect(b.page.locator('.preset-row')).toHaveCount(0);
  expect(await localPresets(b.page, bob.uid, calc) || []).toEqual([]);
  const bobDoc = await emuDoc(bob.uid);
  expect((bobDoc && bobDoc[calc.field]) || []).toEqual([]);
  await a.context.close(); await b.context.close();
});

test('同時修改衝突：雙裝置各新增一方案，最終合併不遺失', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const calc = CALCS[2];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await openCalc(b.page, calc); await signIn(b.page, user);
  await Promise.all([createPreset(a.page, 'A 同時'), createPreset(b.page, 'B 同時')]);
  await expect(rowByName(a.page, 'B 同時')).toBeVisible({ timeout: 20000 });
  await expect(rowByName(b.page, 'A 同時')).toBeVisible({ timeout: 20000 });
  await expectThreeWay(a.page, user.uid, calc, ['A 同時', 'B 同時']);
  await a.context.close(); await b.context.close();
});

test('離線新增後重連：同步至另一裝置且不遺失', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const calc = CALCS[1];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await openCalc(b.page, calc); await signIn(b.page, user);
  await a.context.setOffline(true);
  await createPreset(a.page, '離線方案');
  await a.page.waitForTimeout(2500);
  await expect(b.page.locator('.preset-row')).toHaveCount(0);
  await a.context.setOffline(false);
  await expect(rowByName(b.page, '離線方案')).toBeVisible({ timeout: 30000 });
  await expectThreeWay(b.page, user.uid, calc, ['離線方案']);
  await a.context.close(); await b.context.close();
});

test('快速帳號切換 A→B→A：不串帳、不遺失', async ({ browser }) => {
  const alice = await makeUser('alice@example.test');
  const bob = await makeUser('bob@example.test');
  const calc = CALCS[3];
  const d = await newDevice(browser);
  await openCalc(d.page, calc); await signIn(d.page, alice);
  await createPreset(d.page, 'Alice 方案');
  await waitEmu(alice.uid, x => (x[calc.field] || []).length === 1, 'alice 入庫');
  await d.page.evaluate(async () => { await firebase.auth().signOut(); });
  await signIn(d.page, bob);
  await d.page.waitForTimeout(2500);
  await expect(d.page.locator('.preset-row')).toHaveCount(0);
  await createPreset(d.page, 'Bob 方案');
  await waitEmu(bob.uid, x => (x[calc.field] || []).some(p => p.name === 'Bob 方案'), 'bob 入庫');
  await d.page.evaluate(async () => { await firebase.auth().signOut(); });
  await signIn(d.page, alice);
  await expect(rowByName(d.page, 'Alice 方案')).toBeVisible({ timeout: 20000 });
  await expect(rowByName(d.page, 'Bob 方案')).toHaveCount(0);
  const doc = await emuDoc(alice.uid);
  expect(doc[calc.field].map(p => p.name)).toEqual(['Alice 方案']);
  await d.context.close();
});

test('延遲寫入與寫入失敗：不誤標已同步，恢復後同步成功', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const calc = CALCS[0];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await openCalc(b.page, calc); await signIn(b.page, user);
  // 攔截 Firestore Write 通道：先全部失敗
  let mode = 'fail';
  await a.context.route('**/google.firestore.v1.Firestore/Write**', async route => {
    if (mode === 'fail') return route.abort('failed');
    if (mode === 'delay') await new Promise(r => setTimeout(r, 4000));
    return route.continue();
  });
  await createPreset(a.page, '失敗後方案');
  await a.page.waitForTimeout(4000);
  await expect(b.page.locator('.preset-row')).toHaveCount(0);
  const icon = a.page.locator('#sync-icon-btn, [id*="sync"] button').first();
  if (await icon.count()) {
    expect(await icon.getAttribute('data-state')).not.toBe('synced');
  }
  mode = 'delay';
  await createPreset(a.page, '延遲方案');
  await expect(rowByName(b.page, '失敗後方案')).toBeVisible({ timeout: 40000 });
  await expect(rowByName(b.page, '延遲方案')).toBeVisible({ timeout: 40000 });
  await a.context.close(); await b.context.close();
});

test('首頁目錄排序與同步狀態：雙裝置一致、三處一致', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await a.page.goto(base); await signIn(a.page, user);
  await a.page.click('#menu-order-start');
  // 把第一張卡下移
  const firstCard = a.page.locator('.list > a').first();
  const firstHref = await firstCard.getAttribute('href');
  await firstCard.getByRole('button', { name: '下移' }).click();
  await a.page.click('#menu-order-done');
  const orderA = await a.page.locator('.list > a').evaluateAll(els => els.map(e => e.getAttribute('href')));
  expect(orderA[1]).toBe(firstHref);
  // Emulator
  const doc = await waitEmu(user.uid, d => Array.isArray(d.testMenuOrder) && d.testMenuOrder.length === 4,
    '目錄排序入庫');
  // 本機
  const local = await a.page.evaluate(u =>
    JSON.parse(localStorage.getItem(`test:${u}:shuaguai.menuOrder.v1`) || 'null'), user.uid);
  expect(local).toEqual(doc.testMenuOrder);
  // 同步圖示已同步 + 時間紀錄
  await expect.poll(() => a.page.evaluate(u =>
    Number(localStorage.getItem(`test:shuaguai.lastSyncAt.home.${u}`)) || 0, user.uid),
    { timeout: 20000 }).toBeGreaterThan(0);
  // B 裝置畫面順序一致
  await b.page.goto(base); await signIn(b.page, user);
  await expect.poll(async () =>
    b.page.locator('.list > a').evaluateAll(els => els.map(e => e.getAttribute('href'))),
    { timeout: 20000 }).toEqual(orderA);
  await a.context.close(); await b.context.close();
});

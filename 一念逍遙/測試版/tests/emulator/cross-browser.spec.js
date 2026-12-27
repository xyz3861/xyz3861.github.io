// v20 跨瀏覽器整合測試：真實測試版網站程式 + Firebase SDK(compat) +
// Authentication Emulator + Firestore Emulator + Playwright 雙 Browser Context。
// 執行：npm run test:cross（run.sh 以 emulators:exec 啟動 demo 專案）
// 安全邊界：所有網路請求僅允許 127.0.0.1（靜態伺服器 + 兩台 Emulator）；
//   gstatic SDK 改本機檔案；其他外部請求一律中止並記錄，測試結束檢查
//   不得出現正式 Firebase 主機。Emulator 初始化失敗立即中止（beforeAll
//   健康檢查 + 頁面注入不吞錯誤），不略過、不假裝通過。
// 每項同時比對三處「內容」：實際畫面（方案列/欄位值/排序/同步圖示）、
// 本機 localStorage 完整物件、Emulator 文件完整欄位（id/name/state/updated_at）。
const { test, expect } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const path = require('path');

const AUTH = 'http://127.0.0.1:' + (process.env.EMU_AUTH_PORT || '19099');
const FS = 'http://127.0.0.1:' + (process.env.EMU_FS_PORT || '18080');
const PROJECT = process.env.EMU_PROJECT || 'demo-yinian-test';
const SITE_ROOT = process.env.SITE_ROOT || path.resolve(__dirname, '..', '..');
const STATIC_ROOT = path.dirname(SITE_ROOT);
const SITE_NAME = path.basename(SITE_ROOT);
const SDK_DIR = path.resolve(__dirname, '..', 'node_modules', 'firebase');

// probe：每計算機一個數值欄位，驗證方案 state 內容真的同步（不只名稱）
const CALCS = [
  { name: '刷怪計算機', prefix: 'shuaguai', field: 'testPresets', deleted: 'testDeletedPresets',
    probe: { input: '#in-pearl', key: 'pearl', v1: '11', v2: '22', v3: '33', v9: '44' } },
  { name: '萬妖果計算機', prefix: 'wanyaoguo', field: 'testWanyaoguoPresets', deleted: 'testWanyaoguoDeletedPresets',
    probe: { input: '#in-count', key: 'in-count', v1: '3', v2: '7', v3: '9', v9: '19' } },
  { name: '星痕計算機', prefix: 'xinghen', field: 'testXinghenPresets', deleted: 'testXinghenDeletedPresets',
    probe: { input: '#xh-attr-0', key: 'xh-attr-0', v1: '4.5', v2: '5.5', v3: '6.5', v9: '7.1' } },
  { name: '寵物計算機', prefix: 'chongwu', field: 'testChongwuPresets', deleted: 'testChongwuDeletedPresets',
    probe: { input: '#pet1-cur-grade', key: 'pet1-cur-grade', v1: '綠', v2: '藍', v3: '紫', v9: '靈品' } },
  { name: '裝備計算機', prefix: 'zhuangbei', field: 'testZhuangbeiPresets', deleted: 'testZhuangbeiDeletedPresets',
    probe: { input: '#cur-lv', key: 'cur-lv', v1: '11', v2: '22', v3: '33', v9: '99' } },
  { name: '禮包計算機', prefix: 'libao', field: 'testLibaoPresets', deleted: 'testLibaoDeletedPresets',
    probe: { input: '#in-twd', key: 'in-twd', v1: '11', v2: '22', v3: '33', v9: '99' } },
];

test.setTimeout(240000);
// Chromium 專屬 launch args 在 playwright.config.js 的 chromium project 設定，Firefox/WebKit 不套用。

let server, base;
const externalAttempts = [];

test.beforeAll(async () => {
  // Emulator 健康檢查：任一未啟動立即中止整組，不跳過
  for (const [label, url] of [['Auth Emulator', AUTH + '/'], ['Firestore Emulator', FS + '/']]) {
    let r;
    try { r = await fetch(url); } catch (e) {
      throw new Error(label + ' 未啟動（' + url + '）：' + e.message + '，中止跨瀏覽器測試');
    }
    if (!r.ok && r.status !== 404) throw new Error(label + ' 健康檢查異常 HTTP ' + r.status + '，中止');
  }
  for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) {
    if (!fs.existsSync(path.join(SDK_DIR, f))) throw new Error('本機 Firebase SDK 缺檔：' + f + '，中止');
  }
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
  server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = p.endsWith('/') ? p + 'index.html' : p;
    const file = path.join(STATIC_ROOT, rel);
    if (!file.startsWith(STATIC_ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('nf');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/${encodeURIComponent(SITE_NAME)}/`;
});
test.afterAll(async () => {
  if (server) await new Promise(r => server.close(r));
  const bad = externalAttempts.filter(u => /firestore\.googleapis|identitytoolkit|securetoken|firebaseio|yinian-765f5|yinian-test\.firebase/.test(u));
  expect(bad, '不得連線正式 Firebase：' + bad.join(', ')).toEqual([]);
});

async function clearEmulators() {
  const r1 = await fetch(`${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  const r2 = await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  if (!r1.ok || !r2.ok) throw new Error(`清除 Emulator 失敗 FS=${r1.status} AUTH=${r2.status}，中止`);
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
  if (!r.ok) throw new Error('讀 Emulator 文件失敗 HTTP ' + r.status);
  const j = await r.json();
  return j.fields ? decodeFields(j.fields) : null;
}
async function waitEmu(uid, pred, msg) {
  await expect.poll(async () => {
    const d = await emuDoc(uid);
    return d && pred(d) ? 'ok' : JSON.stringify(d);
  }, { timeout: 30000, message: msg }).toBe('ok');
  return emuDoc(uid);
}

// 攔截全部請求：僅 127.0.0.1 放行；SDK 本機檔案；HTML 改 demo + useEmulator（不吞錯）
function rewriteHtml(html) {
  if (!html.includes('firebase-firestore-compat')) {
    throw new Error('頁面未載入 firebase-firestore-compat，Emulator 注入失敗，中止');
  }
  const out = html
    .replace(/apiKey:\s*"[^"]*"/g, 'apiKey: "fake-api-key"')
    .replace(/authDomain:\s*"[^"]*"/g, 'authDomain: "127.0.0.1"')
    .replace(/projectId:\s*"[^"]*"/g, `projectId: "${PROJECT}"`)
    .replace(/yinian-765f5/g, PROJECT)
    .replace(/(firebase-firestore-compat\.js"><\/script>)/,
      '$1<script>(function(){var o=firebase.initializeApp.bind(firebase);' +
      'firebase.initializeApp=function(c,n){var app=o(c,n);' +
      'firebase.auth().useEmulator("' + AUTH + '",{disableWarnings:true});' +
      'firebase.firestore().useEmulator("127.0.0.1",' + (process.env.EMU_FS_PORT || '18080') + ');' +
      'window.__emuWired=app.options.projectId;return app;};})();</script>');
  if (!out.includes('__emuWired')) throw new Error('useEmulator 注入失敗，中止');
  return out;
}
async function wireEmulator(context) {
  await context.route('**/*', async route => {
    const url = route.request().url();
    const u = new URL(url);
    if (u.hostname === 'www.gstatic.com' && u.pathname.includes('/firebasejs/')) {
      const file = path.join(SDK_DIR, path.basename(u.pathname));
      return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(file) });
    }
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
      externalAttempts.push(url);
      return route.abort('blockedbyclient');
    }
    if (route.request().resourceType() === 'document') {
      const res = await route.fetch();
      const html = await res.text();
      return route.fulfill({ response: res, body: rewriteHtml(html), contentType: 'text/html; charset=utf-8' });
    }
    if (/\/shared\/firebase-config\.js$/.test(decodeURIComponent(u.pathname))) { /* 測試版連線設定集中在這個檔 */
      const js = await (await route.fetch()).text();
      const out = js.replace(/apiKey:\s*"[^"]*"/, 'apiKey: "fake-api-key"').replace(/authDomain:\s*"[^"]*"/, 'authDomain: "127.0.0.1"')
        .replace(/projectId:\s*"[^"]*"/, `projectId: "${PROJECT}"`);
      if (!out.includes(`projectId: "${PROJECT}"`)) throw new Error('連線設定改寫失敗，中止');
      return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: out });
    }
    return route.continue();
  });
}
async function newDevice(browser) {
  const context = await browser.newContext();
  // 新版本通知（每台裝置一次）由 changelog.spec.js 驗證；這裡是全新瀏覽器，先標為已通知，免得擋住點擊
  await context.addInitScript(() => {
    try {
      localStorage.setItem('changelogPopupSeen:test', '999999');
      localStorage.setItem('changelogPopupSeen', '999999');
    } catch (e) { /* 空白頁沒有 localStorage */ }
  });
  await wireEmulator(context);
  return { context, page: await context.newPage() };
}
async function assertEmuWired(page) {
  await expect.poll(() => page.evaluate(() => window.__emuWired || null),
    { timeout: 15000, message: 'Emulator 初始化未完成' }).toBe(PROJECT);
}
async function signIn(page, user) {
  await assertEmuWired(page);
  await page.evaluate(async u => {
    await firebase.auth().signInWithEmailAndPassword(u.email, u.password);
  }, user);
  await expect.poll(() => page.evaluate(() => window.__authUid), { timeout: 15000 }).toBe(user.uid);
}
async function openCalc(page, calc) {
  await page.goto(base + encodeURIComponent(calc.name) + '/');
  await assertEmuWired(page);
  const toggle = page.locator('#preset-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(page.locator('#preset-body')).toBeVisible();
}
function rowByName(page, name) {
  return page.locator('.preset-row', { has: page.locator('.pname', { hasText: name }) }).first();
}
async function setProbe(page, calc, value) {
  const el = page.locator(calc.probe.input);
  if (await el.evaluate((e) => e.tagName === 'SELECT')) {
    if (await el.isHidden()) await page.click('#pet1-toggle'); /* 空白的寵物卡會自動收合，先展開 */
    await el.selectOption(value);
  } else {
    if (await el.isHidden()) await page.click('#sec-set .collapse-head'); /* 禮包的買代金收在「設定」卡片裡，先展開 */
    await el.fill(value);
  }
  await expect(page.locator(calc.probe.input)).toHaveValue(value);
}
async function createPreset(page, name) {
  await page.fill('#preset-name', name);
  await page.click('#btn-save-preset');
  await expect(rowByName(page, name)).toBeVisible();
}
// 完整本機方案物件（非僅名稱）
async function localPresets(page, uid, calc) {
  return page.evaluate(([u, p]) => {
    const raw = localStorage.getItem(`test:${u}:${p}.presets.v1`);
    return raw ? JSON.parse(raw) : null;
  }, [uid, calc.prefix]);
}
function normalizePresets(list) {
  return (list || []).map(p => ({ id: p.id, name: p.name, state: p.state, updated_at: p.updated_at }))
    .sort((x, y) => String(x.id).localeCompare(String(y.id)));
}
// expected: [{name, probe}]；三處內容比對：畫面列、本機完整物件、Emulator 完整欄位
async function expectThreeWay(page, uid, calc, expected) {
  await expect(page.locator('.preset-row .pname')).toHaveCount(expected.length, { timeout: 30000 });
  for (const e of expected) await expect(rowByName(page, e.name)).toBeVisible();
  const doc = await waitEmu(uid, d => {
    const list = d[calc.field] || [];
    return list.length === expected.length && expected.every(e => {
      const p = list.find(x => x.name === e.name);
      return p && String(p.state[calc.probe.key]) === e.probe;
    });
  }, calc.name + ' Emulator 內容一致 ' + JSON.stringify(expected));
  // 本機與 Emulator 完整物件一致（含 id/state/updated_at）
  await expect.poll(async () =>
    JSON.stringify(normalizePresets(await localPresets(page, uid, calc))),
    { timeout: 30000, message: calc.name + ' 本機與 Emulator 完整內容一致' })
    .toBe(JSON.stringify(normalizePresets(doc[calc.field])));
  return doc;
}
// 同步圖示：元素必須存在（找不到即失敗），回傳 data-state
async function syncState(page) {
  const icon = page.locator('#sync-status');
  await expect(icon, '#sync-status 同步圖示必須存在').toHaveCount(1);
  return icon.getAttribute('data-state');
}
async function expectSyncState(page, state) {
  await expect(page.locator('#sync-status'), '#sync-status 同步圖示必須存在').toHaveCount(1);
  await expect.poll(() => page.locator('#sync-status').getAttribute('data-state'),
    { timeout: 30000, message: '同步圖示應為 ' + state }).toBe(state);
}

test.beforeEach(async () => { await clearEmulators(); });

for (const calc of CALCS) {
test(`${calc.name} 關閉頁面後重新登入：同裝置與新裝置資料皆保留`, async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await setProbe(a.page, calc, calc.probe.v1);
  await createPreset(a.page, '關閉保留方案');
  await expectThreeWay(a.page, user.uid, calc, [{ name: '關閉保留方案', probe: calc.probe.v1 }]);
  // 關閉頁面 → 同 context 重開 → 登出再登入
  await a.page.close();
  a.page = await a.context.newPage();
  await openCalc(a.page, calc);
  await a.page.evaluate(async () => { await firebase.auth().signOut(); });
  await signIn(a.page, user);
  await expectThreeWay(a.page, user.uid, calc, [{ name: '關閉保留方案', probe: calc.probe.v1 }]);
  // 全新裝置（無本機資料）登入，雲端資料保留
  await openCalc(b.page, calc); await signIn(b.page, user);
  await expectThreeWay(b.page, user.uid, calc, [{ name: '關閉保留方案', probe: calc.probe.v1 }]);
  await a.context.close(); await b.context.close();
});
}

for (const calc of CALCS) {
  test(`${calc.name} 雙裝置：新增/數值修改/載入/改名/離線刪除不復活，三處內容一致`, async ({ browser }) => {
    const user = await makeUser('alice@example.test');
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await openCalc(a.page, calc); await signIn(a.page, user);
    await openCalc(b.page, calc); await signIn(b.page, user);

    // A 以數值 v1 新增甲 → B 同步（畫面/本機/Emulator 內容，雙裝置都驗）
    await setProbe(a.page, calc, calc.probe.v1);
    await createPreset(a.page, '甲方案');
    await expectThreeWay(a.page, user.uid, calc, [{ name: '甲方案', probe: calc.probe.v1 }]);
    await expectThreeWay(b.page, user.uid, calc, [{ name: '甲方案', probe: calc.probe.v1 }]);

    // A 以數值 v2 新增乙 → B 同步
    await setProbe(a.page, calc, calc.probe.v2);
    await createPreset(a.page, '乙方案');
    const both = [{ name: '甲方案', probe: calc.probe.v1 }, { name: '乙方案', probe: calc.probe.v2 }];
    await expectThreeWay(b.page, user.uid, calc, both);

    // B 載入甲 → 畫面欄位回到 v1
    await rowByName(b.page, '甲方案').getByRole('button', { name: /^載入/ }).click();
    const loadConfirm = rowByName(b.page, '甲方案').getByRole('button', { name: /確認載入/ });
    if (await loadConfirm.count()) await loadConfirm.first().click();
    await expect(b.page.locator(calc.probe.input)).toHaveValue(calc.probe.v1, { timeout: 15000 });

    // B 數值修改 v3 存回甲 → A 同步到新內容
    await setProbe(b.page, calc, calc.probe.v3);
    await rowByName(b.page, '甲方案').getByRole('button', { name: /儲存/ }).first().click();
    const saveConfirm = rowByName(b.page, '甲方案').getByRole('button', { name: /確認.*儲存|確認儲存/ });
    if (await saveConfirm.count()) await saveConfirm.first().click();
    const modified = [{ name: '甲方案', probe: calc.probe.v3 }, { name: '乙方案', probe: calc.probe.v2 }];
    await expectThreeWay(a.page, user.uid, calc, modified);
    await expectThreeWay(b.page, user.uid, calc, modified);

    // A 改名乙 → B 同步，內容不變
    await rowByName(a.page, '乙方案').getByRole('button', { name: /^改名/ }).click();
    await a.page.fill('input.rename', '乙改名');
    await a.page.getByRole('button', { name: '確認改名' }).click();
    const renamed = [{ name: '甲方案', probe: calc.probe.v3 }, { name: '乙改名', probe: calc.probe.v2 }];
    await expectThreeWay(b.page, user.uid, calc, renamed);

    // 離線舊資料復活：B 離線（保有甲舊資料）→ A 刪除甲 → B 離線改欄位 → 重連，甲不得復活
    await b.context.setOffline(true);
    const row = rowByName(a.page, '甲方案');
    await row.getByRole('button', { name: /^刪除/ }).click();
    await rowByName(a.page, '甲方案').getByRole('button', { name: /確認|刪除/ }).first().click();
    await waitEmu(user.uid, d => (d[calc.field] || []).every(p => p.name !== '甲方案') &&
      (d[calc.deleted] || []).length >= 1, calc.name + ' 刪除紀錄入庫');
    await setProbe(b.page, calc, calc.probe.v9); // 離線觸發本機自動儲存/待同步
    await b.page.waitForTimeout(2000);
    await b.context.setOffline(false);
    const afterDelete = [{ name: '乙改名', probe: calc.probe.v2 }];
    await expectThreeWay(b.page, user.uid, calc, afterDelete);
    await expectThreeWay(a.page, user.uid, calc, afterDelete);
    await b.page.waitForTimeout(4000); // 給延遲回寫機會，仍不得復活
    const doc = await emuDoc(user.uid);
    expect((doc[calc.field] || []).map(p => p.name)).toEqual(['乙改名']);
    await openCalc(b.page, calc); // 重新整理不復活
    await expect(b.page.locator('.preset-row')).toHaveCount(1);
    await expect(rowByName(b.page, '甲方案')).toHaveCount(0);
    await a.context.close(); await b.context.close();
  });
}

test('不同帳號隔離：B 看不到 A 的方案內容', async ({ browser }) => {
  const alice = await makeUser('alice@example.test');
  const bob = await makeUser('bob@example.test');
  const calc = CALCS[0];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, alice);
  await setProbe(a.page, calc, calc.probe.v1);
  await createPreset(a.page, 'Alice 專屬');
  await expectThreeWay(a.page, alice.uid, calc, [{ name: 'Alice 專屬', probe: calc.probe.v1 }]);
  await openCalc(b.page, calc); await signIn(b.page, bob);
  await b.page.waitForTimeout(3000);
  await expect(b.page.locator('.preset-row')).toHaveCount(0);
  expect(await localPresets(b.page, bob.uid, calc) || []).toEqual([]);
  const bobDoc = await emuDoc(bob.uid);
  expect((bobDoc && bobDoc[calc.field]) || []).toEqual([]);
  await a.context.close(); await b.context.close();
});

test('同時修改衝突：雙裝置各新增一方案，合併不遺失且內容一致', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const calc = CALCS[2];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await openCalc(b.page, calc); await signIn(b.page, user);
  await setProbe(a.page, calc, calc.probe.v1);
  await setProbe(b.page, calc, calc.probe.v2);
  await Promise.all([createPreset(a.page, 'A 同時'), createPreset(b.page, 'B 同時')]);
  const expected = [{ name: 'A 同時', probe: calc.probe.v1 }, { name: 'B 同時', probe: calc.probe.v2 }];
  await expectThreeWay(a.page, user.uid, calc, expected);
  await expectThreeWay(b.page, user.uid, calc, expected);
  await a.context.close(); await b.context.close();
});

test('離線新增後重連：同步至另一裝置且內容一致', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const calc = CALCS[1];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await openCalc(b.page, calc); await signIn(b.page, user);
  await a.context.setOffline(true);
  await setProbe(a.page, calc, calc.probe.v1);
  await createPreset(a.page, '離線方案');
  await a.page.waitForTimeout(2500);
  await expect(b.page.locator('.preset-row')).toHaveCount(0);
  await a.context.setOffline(false);
  await expectThreeWay(b.page, user.uid, calc, [{ name: '離線方案', probe: calc.probe.v1 }]);
  await expectThreeWay(a.page, user.uid, calc, [{ name: '離線方案', probe: calc.probe.v1 }]);
  await a.context.close(); await b.context.close();
});

test('快速帳號切換 A→B→A：不串帳、不遺失、內容一致', async ({ browser }) => {
  const alice = await makeUser('alice@example.test');
  const bob = await makeUser('bob@example.test');
  const calc = CALCS[3];
  const d = await newDevice(browser);
  await openCalc(d.page, calc); await signIn(d.page, alice);
  await setProbe(d.page, calc, calc.probe.v1);
  await createPreset(d.page, 'Alice 方案');
  await expectThreeWay(d.page, alice.uid, calc, [{ name: 'Alice 方案', probe: calc.probe.v1 }]);
  await d.page.evaluate(async () => { await firebase.auth().signOut(); });
  await signIn(d.page, bob);
  await d.page.waitForTimeout(2500);
  await expect(d.page.locator('.preset-row')).toHaveCount(0);
  await setProbe(d.page, calc, calc.probe.v2);
  await createPreset(d.page, 'Bob 方案');
  await expectThreeWay(d.page, bob.uid, calc, [{ name: 'Bob 方案', probe: calc.probe.v2 }]);
  await d.page.evaluate(async () => { await firebase.auth().signOut(); });
  await signIn(d.page, alice);
  await expectThreeWay(d.page, alice.uid, calc, [{ name: 'Alice 方案', probe: calc.probe.v1 }]);
  await expect(rowByName(d.page, 'Bob 方案')).toHaveCount(0);
  await d.context.close();
});

test('延遲寫入與寫入失敗：#sync-status 不誤標已同步，恢復後已同步', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const calc = CALCS[0];
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await openCalc(b.page, calc); await signIn(b.page, user);
  await expectSyncState(a.page, 'synced'); // 圖示存在且初始同步完成
  let mode = 'fail';
  await a.context.route('**/google.firestore.v1.Firestore/Write**', async route => {
    if (mode === 'fail') return route.abort('failed');
    if (mode === 'delay') await new Promise(r => setTimeout(r, 4000));
    return route.continue();
  });
  await setProbe(a.page, calc, calc.probe.v1);
  await createPreset(a.page, '失敗後方案');
  await a.page.waitForTimeout(4000);
  await expect(b.page.locator('.preset-row')).toHaveCount(0);
  expect(await syncState(a.page), '寫入失敗不得顯示已同步').not.toBe('synced');
  mode = 'delay';
  await setProbe(a.page, calc, calc.probe.v2);
  await createPreset(a.page, '延遲方案');
  await a.page.waitForTimeout(1500);
  expect(await syncState(a.page), '延遲寫入未確認不得顯示已同步').not.toBe('synced');
  const expected = [{ name: '失敗後方案', probe: calc.probe.v1 }, { name: '延遲方案', probe: calc.probe.v2 }];
  await expectThreeWay(b.page, user.uid, calc, expected);
  await expectThreeWay(a.page, user.uid, calc, expected);
  await expectSyncState(a.page, 'synced');
  await a.context.close(); await b.context.close();
});

test('首頁目錄排序與同步狀態：雙裝置畫面/本機/Emulator 一致', async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await a.page.goto(base); await assertEmuWired(a.page); await signIn(a.page, user);
  await a.page.click('#menu-order-start');
  const firstCard = a.page.locator('.list .menu-order-item').first();
  const firstHref = await firstCard.locator('a.tool').getAttribute('href');
  await firstCard.getByRole('button', { name: '下移' }).click();
  await a.page.click('#menu-order-done');
  const hrefsA = await a.page.locator('.list .menu-order-item a.tool').evaluateAll(els => els.map(e => e.getAttribute('href')));
  expect(hrefsA[1]).toBe(firstHref);
  const doc = await waitEmu(user.uid, d => Array.isArray(d.testMenuOrder) && d.testMenuOrder.length === CALCS.length,
    '目錄排序入庫');
  // 本機物件的 order 與雲端陣列比對（非整個物件比陣列）
  const localA = await a.page.evaluate(u =>
    JSON.parse(localStorage.getItem(`test:${u}:shuaguai.menuOrder.v1`) || 'null'), user.uid);
  expect(localA, '本機排序物件必須存在').not.toBeNull();
  expect(localA.order).toEqual(doc.testMenuOrder);
  expect(localA.updatedAt).toBe(doc.testMenuOrderUpdatedAt);
  // 畫面順序對應同一組 id
  const idOf = h => CALCS.find(c => decodeURIComponent(h).includes(c.name)).prefix;
  expect(hrefsA.map(idOf)).toEqual(doc.testMenuOrder);
  // 同步圖示存在且已同步 + 時間紀錄
  await expectSyncState(a.page, 'synced');
  await expect.poll(() => a.page.evaluate(u =>
    Number(localStorage.getItem(`test:shuaguai.lastSyncAt.home.${u}`)) || 0, user.uid),
    { timeout: 20000 }).toBeGreaterThan(0);
  // B 裝置：畫面、本機 order、圖示皆一致
  await b.page.goto(base); await assertEmuWired(b.page); await signIn(b.page, user);
  await expect.poll(async () =>
    b.page.locator('.list .menu-order-item a.tool').evaluateAll(els => els.map(e => e.getAttribute('href'))),
    { timeout: 30000 }).toEqual(hrefsA);
  await expect.poll(async () => {
    const localB = await b.page.evaluate(u =>
      JSON.parse(localStorage.getItem(`test:${u}:shuaguai.menuOrder.v1`) || 'null'), user.uid);
    return localB && localB.order;
  }, { timeout: 30000 }).toEqual(doc.testMenuOrder);
  await expectSyncState(b.page, 'synced');
  await a.context.close(); await b.context.close();
});

// ---- 下一階段補測：離線重連回寫未確認 / 離線重新整理 / 關閉重登 ----
async function lastSyncAtCalc(page, uid, calc) {
  return page.evaluate(([u, p]) =>
    Number(localStorage.getItem(`test:shuaguai.lastSyncAt.${p}.${u}`)) || 0, [uid, calc.prefix]);
}

for (const calc of CALCS) {
  test(`${calc.name} 離線重連回寫未確認：不顯示已同步、不更新同步時間，確認後才已同步`, async ({ browser }) => {
    const user = await makeUser('alice@example.test');
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await openCalc(a.page, calc); await signIn(a.page, user);
    await openCalc(b.page, calc); await signIn(b.page, user);
    await setProbe(a.page, calc, calc.probe.v1);
    await createPreset(a.page, '基準方案');
    await expectThreeWay(b.page, user.uid, calc, [{ name: '基準方案', probe: calc.probe.v1 }]);
    await expectSyncState(a.page, 'synced');
    const syncedAt = await lastSyncAtCalc(a.page, user.uid, calc);
    expect(syncedAt).toBeGreaterThan(0);
    // 攔截回寫並延遲，模擬重連後伺服器尚未確認
    let delayWrite = false;
    await a.context.route('**/google.firestore.v1.Firestore/Write**', async route => {
      if (delayWrite) await new Promise(r => setTimeout(r, 6000));
      return route.continue();
    });
    await a.context.setOffline(true);
    await setProbe(a.page, calc, calc.probe.v2);
    await createPreset(a.page, '離線回寫方案');
    await a.page.waitForTimeout(2000);
    delayWrite = true;
    await a.context.setOffline(false);
    // 合併完成、回寫送出但未確認期間：不得已同步、時間不得更新、雲端尚無新方案
    await a.page.waitForTimeout(3000);
    expect(await syncState(a.page), '回寫未確認不得顯示已同步').not.toBe('synced');
    expect(await lastSyncAtCalc(a.page, user.uid, calc)).toBe(syncedAt);
    const docDuring = await emuDoc(user.uid);
    expect((docDuring[calc.field] || []).map(p => p.name)).toEqual(['基準方案']);
    // 伺服器確認後才已同步並更新時間，雙裝置三處一致
    const expected = [{ name: '基準方案', probe: calc.probe.v1 }, { name: '離線回寫方案', probe: calc.probe.v2 }];
    await expectThreeWay(b.page, user.uid, calc, expected);
    await expectThreeWay(a.page, user.uid, calc, expected);
    await expectSyncState(a.page, 'synced');
    await expect.poll(() => lastSyncAtCalc(a.page, user.uid, calc), { timeout: 20000 })
      .toBeGreaterThan(syncedAt);
    await a.context.close(); await b.context.close();
  });
}

for (const calc of CALCS) {
test(`${calc.name} 離線編輯後重新整理：本機資料保留，重連後同步至另一裝置`, async ({ browser }) => {
  const user = await makeUser('alice@example.test');
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  await openCalc(a.page, calc); await signIn(a.page, user);
  await openCalc(b.page, calc); await signIn(b.page, user);
  await setProbe(a.page, calc, calc.probe.v1);
  await createPreset(a.page, '整理前方案');
  await expectThreeWay(b.page, user.uid, calc, [{ name: '整理前方案', probe: calc.probe.v1 }]);
  await a.context.setOffline(true);
  await setProbe(a.page, calc, calc.probe.v2);
  await createPreset(a.page, '離線整理方案');
  await a.page.waitForTimeout(2000);
  const localBefore = await localPresets(a.page, user.uid, calc);
  expect((localBefore || []).map(p => p.name).sort()).toEqual(['整理前方案', '離線整理方案']);
  // 離線重新整理（頁面可能由快取載入或載入失敗，皆不得遺失本機資料）
  await a.page.reload({ waitUntil: 'commit', timeout: 15000 }).catch(() => {});
  await a.page.waitForTimeout(2000);
  await a.context.setOffline(false);
  await openCalc(a.page, calc);
  await signIn(a.page, user);
  const expected = [{ name: '整理前方案', probe: calc.probe.v1 }, { name: '離線整理方案', probe: calc.probe.v2 }];
  await expectThreeWay(a.page, user.uid, calc, expected);
  await expectThreeWay(b.page, user.uid, calc, expected);
  await a.context.close(); await b.context.close();
});
}

// v26 問題回報真實網站 + Emulator 整合：首次提交、重試沿用、帳號隔離、私人備註、批次刪除無孤立
async function verifyEmail(uid) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: uid, emailVerified: true }),
  });
  if (!r.ok) throw new Error('設定 emailVerified 失敗 HTTP ' + r.status + ' ' + await r.text());
}
async function emuFeedbackDocs() {
  const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/feedback-test?pageSize=50`,
    { headers: { Authorization: 'Bearer owner' } });
  if (!r.ok) throw new Error('列 feedback-test 失敗 HTTP ' + r.status);
  const j = await r.json();
  return (j.documents || []).map(d => ({ name: d.name, fields: decodeFields(d.fields || {}) }));
}
test('v26 問題回報 Emulator 整合：首次/重試/隔離/私人備註/批次刪除', async ({ browser }) => {
  const alice = await makeUser('alice@example.test'); await verifyEmail(alice.uid);
  const admin = await makeUser('jerry10655156@gmail.com'); await verifyEmail(admin.uid);
  const a = await newDevice(browser);
  await a.page.goto(base); await signIn(a.page, alice);
  await a.page.click('#pr-btn');
  await a.page.selectOption('#pr-type', '儲存或同步異常');
  await a.page.fill('#pr-text', 'v26整合回報');
  await a.page.click('#pr-send');
  await expect(a.page.locator('#pr-note')).toHaveText('已送出，謝謝回報！', { timeout: 30000 });
  let docs = await emuFeedbackDocs();
  expect(docs.length).toBe(1);
  expect(docs[0].fields.email).toBe('alice@example.test');
  expect(docs[0].fields.text).toContain('v26整合回報');
  const docId = docs[0].name.split('/').pop();
  expect(docId.startsWith(alice.uid + '-')).toBe(true);
  // 待提交已清除（uid 隔離 key）
  expect(await a.page.evaluate(u => localStorage.getItem('test:problemReport.pending.v2:' + u), alice.uid)).toBeNull();
  // 管理員：寫私人備註（批次）後批次刪除，主文件與子文件皆不存在
  const m = await newDevice(browser);
  await m.page.goto(base + encodeURIComponent('管理員') + '/' + encodeURIComponent('接收的回饋') + '/');
  await signIn(m.page, admin);
  await expect(m.page.locator('#feedback-list')).toContainText('v26整合回報', { timeout: 30000 });
  const noteInput = m.page.locator('#feedback-list input[aria-label="管理員私人備註"]').first();
  await expect(noteInput).toBeEnabled({ timeout: 30000 });
  await noteInput.fill('私人備註v26');
  await m.page.getByRole('button', { name: '儲存處理狀態' }).first().click();
  await expect.poll(async () => {
    const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/feedback-test/${docId}/admin/private`,
      { headers: { Authorization: 'Bearer owner' } });
    return r.status;
  }, { timeout: 30000 }).toBe(200);
  const delBtn = m.page.getByRole('button', { name: '刪除' }).first();
  await delBtn.click();
  await m.page.getByRole('button', { name: '確認刪除' }).first().click();
  await expect.poll(async () => (await emuFeedbackDocs()).length, { timeout: 30000 }).toBe(0);
  const orphan = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/feedback-test/${docId}/admin/private`,
    { headers: { Authorization: 'Bearer owner' } });
  expect(orphan.status).toBe(404);
  await a.context.close(); await m.context.close();
});

test('v29 我的回報 Emulator：25筆未讀優先分頁、登出重設', async ({ browser }) => {
  const user = await makeUser('v29@example.test'); await verifyEmail(user.uid);
  for (let i = 0; i < 25; i++) {
    const fields = { text: { stringValue: 'v29回報' + i }, createdAt: { integerValue: String(1000 + i) }, email: { stringValue: 'v29@example.test' } };
    if (i === 0) { fields.reply = { stringValue: '舊回覆' }; fields.replyAt = { integerValue: '5000' }; }
    const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/feedback-test?documentId=v29r${i}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
    if (!r.ok) throw new Error('seed 失敗 ' + r.status + ' ' + await r.text());
  }
  const a = await newDevice(browser);
  await a.page.goto(base); await signIn(a.page, user);
  await expect(a.page.locator('#pr-badge')).toHaveText('1', { timeout: 30000 });
  await a.page.click('#pr-btn');
  await a.page.click('#pr-tab-my');
  await expect(a.page.locator('.pr-my-item').first()).toHaveAttribute('data-report-id', 'v29r0');
  await expect(a.page.locator('.pr-my-item')).toHaveCount(20);
  await a.page.click('#pr-my-more');
  await expect(a.page.locator('.pr-my-item')).toHaveCount(25);
  await a.page.evaluate(async () => { await firebase.auth().signOut(); });
  await expect(a.page.locator('#pr-badge')).toBeHidden();
  await expect(a.page.locator('#pr-btn')).toHaveAttribute('aria-label', '問題回報');
  await a.context.close();
});

test('v34 對話降級 Emulator（舊Rules）：新回報fallback、展開歷史、送訊息尚未啟用保留草稿', async ({ browser }) => {
  const alice = await makeUser('v34@example.test'); await verifyEmail(alice.uid);
  const a = await newDevice(browser);
  await a.page.goto(base); await signIn(a.page, alice);
  await a.page.click('#pr-btn');
  await a.page.selectOption('#pr-type', '其他問題');
  await a.page.fill('#pr-text', 'v34降級回報');
  await a.page.click('#pr-send');
  await expect(a.page.locator('#pr-note')).toHaveText('已送出，謝謝回報！', { timeout: 30000 });
  const docs = await emuFeedbackDocs();
  const mine = docs.filter(d => d.fields.email === 'v34@example.test');
  expect(mine.length).toBe(1);
  expect(Object.keys(mine[0].fields).sort()).toEqual(['createdAt', 'email', 'text']);
  await a.page.click('#pr-tab-my');
  const item = a.page.locator('.pr-my-item').first();
  await expect(item).toContainText('v34降級回報', { timeout: 30000 });
  await item.locator('.pr-conv-toggle').click();
  await expect(item.locator('.pr-conv')).toContainText('v34降級回報');
  await expect(item.locator('.pr-conv')).toContainText('雙向對話尚未啟用（等待 Rules 部署）', { timeout: 30000 });
  await item.locator('.pr-conv-text').fill('降級草稿');
  await item.locator('.pr-conv-send').click();
  await expect(item.locator('.pr-conv-note').last()).toContainText('雙向對話尚未啟用（等待 Rules 部署），草稿已保留，未送出。', { timeout: 30000 });
  await expect(item.locator('.pr-conv-text')).toHaveValue('降級草稿');
  await a.context.close();
});

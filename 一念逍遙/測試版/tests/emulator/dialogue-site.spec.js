// v35 真實網站 + 新 Rules 草案 Emulator 整合：雙向對話、未讀、權限隔離。
// 由 run.sh 以 firebase-dialogue.json（firestore.rules.yinian-test，測試版新 Project 的 Rules）啟動 Emulator 執行；
// 與舊 Rules 的 cross-browser.spec.js 分開，兩者皆跑，不互相取代。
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
test.setTimeout(180000);
let server, base;
const externalAttempts = [];

test.beforeAll(async () => {
  for (const [label, url] of [['Auth', AUTH + '/'], ['Firestore', FS + '/']]) {
    let r;
    try { r = await fetch(url); } catch (e) { throw new Error(label + ' Emulator 未啟動，中止：' + e.message); }
    if (!r.ok && r.status !== 404) throw new Error(label + ' Emulator 健康檢查異常 HTTP ' + r.status);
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
  expect(bad, '不得連線正式 Firebase').toEqual([]);
});
async function clearEmulators() {
  const r1 = await fetch(`${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  const r2 = await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  if (!r1.ok || !r2.ok) throw new Error('清除 Emulator 失敗，中止');
}
async function makeUser(email) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'test-password-1', returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.localId) throw new Error('建立帳號失敗: ' + JSON.stringify(j));
  const v = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: j.localId, emailVerified: true }),
  });
  if (!v.ok) throw new Error('emailVerified 設定失敗 HTTP ' + v.status);
  return { email, password: 'test-password-1', uid: j.localId };
}
function rewriteHtml(html) {
  if (!html.includes('firebase-firestore-compat')) throw new Error('頁面未載入 firestore compat，中止');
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
async function newDevice(browser) {
  const context = await browser.newContext();
  // 新版本通知（每台裝置一次）由 changelog.spec.js 驗證；這裡是全新瀏覽器，先標為已通知，免得擋住點擊
  await context.addInitScript(() => {
    try {
      localStorage.setItem('changelogPopupSeen:test', '999999');
      localStorage.setItem('changelogPopupSeen', '999999');
    } catch (e) { /* 空白頁沒有 localStorage */ }
  });
  await context.route('**/*', async route => {
    const url = route.request().url();
    const u = new URL(url);
    if (u.hostname === 'www.gstatic.com' && u.pathname.includes('/firebasejs/')) {
      return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK_DIR, path.basename(u.pathname))) });
    }
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
      externalAttempts.push(url);
      return route.abort('blockedbyclient');
    }
    if (route.request().resourceType() === 'document') {
      const res = await route.fetch();
      return route.fulfill({ response: res, body: rewriteHtml(await res.text()), contentType: 'text/html; charset=utf-8' });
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
  return { context, page: await context.newPage() };
}
async function signIn(page, user) {
  await expect.poll(() => page.evaluate(() => window.__emuWired || null), { timeout: 15000 }).toBe(PROJECT);
  await page.evaluate(async u => { await firebase.auth().signInWithEmailAndPassword(u.email, u.password); }, user);
  await expect.poll(() => page.evaluate(() => window.__authUid), { timeout: 15000 }).toBe(user.uid);
}
test.beforeEach(async () => { await clearEmulators(); });

test('v35 新Rules真實網站：雙向對話/未讀歸零/他人permission-denied/私人備註隔離', async ({ browser }) => {
  const alice = await makeUser('alice35@example.test');
  const bob = await makeUser('bob35@example.test');
  const admin = await makeUser('jerry10655156@gmail.com');
  // 使用者建立完整欄位回報
  const a = await newDevice(browser);
  await a.page.goto(base); await signIn(a.page, alice);
  await a.page.click('#pr-btn');
  await a.page.selectOption('#pr-type', '計算結果錯誤');
  await a.page.fill('#pr-text', 'v35雙向回報');
  await a.page.click('#pr-send');
  await expect(a.page.locator('#pr-note')).toHaveText('已送出，謝謝回報！', { timeout: 30000 });
  await a.page.click('#pr-tab-my');
  const item = a.page.locator('.pr-my-item').first();
  await expect(item).toContainText('v35雙向回報', { timeout: 30000 });
  const docId = await item.getAttribute('data-report-id');
  expect(docId).toBeTruthy();
  // 管理員回覆 + 私人備註
  const m = await newDevice(browser);
  await m.page.goto(base + encodeURIComponent('管理員') + '/' + encodeURIComponent('接收的回饋') + '/');
  await signIn(m.page, admin);
  const row = m.page.locator(`.pr-row[data-report-id="${docId}"]`);
  await expect(row).toContainText('未讀 1', { timeout: 30000 });
  await row.locator('.pr-conv-toggle').click();
  await row.locator('.pr-conv-text').fill('管理員v35回覆');
  await expect(row.locator('.pr-conv-text')).toHaveValue('管理員v35回覆');
  await row.locator('.pr-conv-send').click();
  await expect(row.locator('.pr-conv')).toContainText('管理員v35回覆', { timeout: 30000 });
  const noteInput = row.locator('input[aria-label="管理員私人備註"]');
  await expect(noteInput).toBeEnabled({ timeout: 30000 });
  await noteInput.fill('v35私人備註');
  await row.getByRole('button', { name: '儲存處理狀態' }).click();
  await expect.poll(async () => {
    const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/feedback-test/${docId}/admin/private`,
      { headers: { Authorization: 'Bearer owner' } });
    return r.status;
  }, { timeout: 30000 }).toBe(200);
  // 使用者未讀徽章 1，展開看歷史並回覆，未讀歸零
  await expect(a.page.locator('#pr-badge')).toHaveText('1', { timeout: 30000 });
  await item.locator('.pr-conv-toggle').click();
  await expect(item.locator('.pr-conv')).toContainText('管理員v35回覆', { timeout: 30000 });
  await expect(item.locator('.pr-conv')).not.toContainText('v35私人備註');
  await item.locator('.pr-conv-text').fill('使用者v35接續');
  await expect(item.locator('.pr-conv-text')).toHaveValue('使用者v35接續');
  await item.locator('.pr-conv-send').click();
  await expect(item.locator('.pr-conv')).toContainText('使用者v35接續', { timeout: 30000 });
  await expect(a.page.locator('#pr-badge')).toBeHidden({ timeout: 30000 });
  // 他人：讀主文件、list 訊息、讀私人備註皆必須 permission-denied（不吞錯）
  const b = await newDevice(browser);
  await b.page.goto(base); await signIn(b.page, bob);
  const codes = await b.page.evaluate(async id => {
    const db = firebase.firestore();
    async function code(p) { try { await p; return 'allowed'; } catch (e) { return e.code || 'error'; } }
    return {
      doc: await code(db.collection('feedback-test').doc(id).get()),
      list: await code(db.collection('feedback-test').doc(id).collection('messages').get()),
      priv: await code(db.collection('feedback-test').doc(id).collection('admin').doc('private').get()),
    };
  }, docId);
  expect(codes).toEqual({ doc: 'permission-denied', list: 'permission-denied', priv: 'permission-denied' });
  await a.context.close(); await m.context.close(); await b.context.close();
});

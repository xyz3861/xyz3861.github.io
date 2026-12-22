// AUTH-001 回歸：管理員 UI 只能在 Firebase Auth 回呼確認身分後揭示，
// 本機快取 shuaguai.authEmail.v1 不得用於判斷管理員（僅供預填 Email 文字）。
// 執行：node tests/auth-admin.test.js
const fs = require('fs'), path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory()
      ? ((e.name === 'node_modules' || e.name === 'tests' || e.name.startsWith('test-results') || e.name.startsWith('playwright-report')) ? [] : walk(path.join(d, e.name)))
      : [path.join(d, e.name)]);
}
const OWNER = 'jerry10655156@gmail.com';
const srcFiles = walk(BASE).filter(f => /\.(html|js)$/.test(f));

// 1) 全站不得再出現「未登入時以快取信箱推定管理員」的三種舊寫法
const badPatterns = [
  "(!user&&cached==='" + OWNER + "')",
  '(!user && cachedEmail === "' + OWNER + '")',
  "(!u&&c==='" + OWNER + "')",
  'cached === OWNER_EMAIL'
];
for (const f of srcFiles) {
  const s = fs.readFileSync(f, 'utf8'), rel = path.relative(BASE, f);
  for (const pat of badPatterns)
    t(rel + ' 無快取推定管理員寫法 ' + pat.slice(0, 24), !s.includes(pat));
}

// 2) sidebar.js：已解析旗標把關，未解析一律隱藏
const sb = fs.readFileSync(path.join(BASE, 'shared/sidebar.js'), 'utf8');
t('sidebar 有 authResolved 旗標', sb.includes('var authResolved=false'));
t('sidebar isOwner 需 authResolved 且 Auth 使用者為管理員',
  sb.includes("authResolved&&user&&user.email==='" + OWNER + "'"));
t('sidebar onAuthStateChanged 回呼才設定 authResolved',
  sb.includes('onAuthStateChanged(function(user){authResolved=true;apply(user);})'));
t('sidebar 初始 apply(null) 維持隱藏', sb.includes('apply(null);init();'));
t('sidebar 不以快取判斷管理員', !sb.includes("cached==='" + OWNER + "'"));

// 3) menu-order.js：isAdmin 不讀快取信箱，只認 Firebase Auth 目前使用者與 sidebar 結果
const mo = fs.readFileSync(path.join(BASE, 'shared/menu-order.js'), 'utf8');
t('menu-order isAdmin 不讀 authEmail 快取', !mo.includes('getItem("shuaguai.authEmail.v1")'));
t('menu-order isAdmin 仍認 Auth 目前使用者', mo.includes('u.email === OWNER_EMAIL'));

// 4) 管理員頁 gate 仍由 sidebar apply 切換（元素存在於更新日誌管理頁）
const gate = fs.readFileSync(path.join(BASE, '管理員/更新日誌管理/index.html'), 'utf8');
t('更新日誌管理頁有 admin-gate', gate.includes('id="admin-gate"'));
t('更新日誌管理頁有 admin-main', gate.includes('id="admin-main"'));

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);

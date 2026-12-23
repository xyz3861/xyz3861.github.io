// v28 快取版本一致性自動檢測
// 十頁引用的每個 shared 資源：版本參數格式正確、同一檔案全站單一版本、檔案存在。
// 只計 href/src 屬性引用，註解（如 shared/changelog.js 說明）不誤匹配為無版本引用。
const fs = require('fs'), path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory()
      ? ((e.name === 'node_modules' || e.name.startsWith('test-results') || e.name.startsWith('playwright-report')) ? [] : walk(path.join(d, e.name)))
      : [path.join(d, e.name)]);
}
const pages = walk(BASE).filter(f => f.endsWith('index.html')).sort();
t('二十頁存在（十一頁＋九實體別名目錄）', pages.length === 20);
const versions = {}; // asset -> Map(version -> [pages])
for (const p of pages) {
  const rel = path.relative(BASE, p), s = fs.readFileSync(p, 'utf8');
  const refs = [...s.matchAll(/(?:href|src)="[^"]*shared\/([a-z0-9-]+\.(?:js|css))(?:\?v=([0-9a-z]+))?"/g)];
  t(rel + ' 有引用 shared 資源', refs.length > 0);
  for (const [, asset, ver] of refs) {
    t(rel + ' ' + asset + ' 有快取版本', !!ver && /^\d{8}[a-z]$/.test(ver));
    if (!versions[asset]) versions[asset] = new Map();
    if (!versions[asset].has(ver)) versions[asset].set(ver, []);
    versions[asset].get(ver).push(rel);
  }
}
for (const [asset, map] of Object.entries(versions)) {
  t('shared/' + asset + ' 全站單一快取版本', map.size === 1);
  t('shared/' + asset + ' 快取版本統一20261223d', [...map.keys()].every(v => v === '20261223d'));
  if (map.size > 1) failures.push(asset + ' 版本不一致: ' + [...map.entries()].map(([v, ps]) => v + '=[' + ps.join(',') + ']').join(' '));
  t('shared/' + asset + ' 檔案存在', fs.existsSync(path.join(BASE, 'shared', asset)));
}
// 全站共用資源應二十頁都有引用（preset-* 僅五計算機）
for (const asset of ['common.css', 'theme-init.js', 'announcement.js', 'sidebar.js', 'menu-order.js', 'problem-report.js', 'version.js', 'custom-select.js', 'changelog.js']) {
  const count = versions[asset] ? [...versions[asset].values()].flat().length : 0;
  t('shared/' + asset + ' 二十頁皆引用', count === 20);
}
// 版本號一致性：shared/version.js 為唯一來源，十頁不得寫死版本號
const versionJs = fs.readFileSync(path.join(BASE, 'shared/version.js'), 'utf8');
const vm = versionJs.match(/var V='(v\d+\.\d+\.\d+)'/);
t('version.js 有版本號', !!vm);
for (const p of pages) {
  const s = fs.readFileSync(p, 'utf8');
  t(path.relative(BASE, p) + ' 未寫死測試版版本號', !/測試版 v\d+/.test(s));
}
console.log('測試版版本: ' + (vm && vm[1]));
console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log('失敗項目:\n- ' + failures.join('\n- '));
process.exit(fail ? 1 : 0);


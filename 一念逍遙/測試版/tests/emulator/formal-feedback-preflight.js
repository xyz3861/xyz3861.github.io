/* 正式 feedback Emulator 執行前路徑及雜湊檢查（離線、唯讀）。
   最終 CI 配置：本檔與 formal-feedback-rules.test.js、兩份 Rules 草案、
   firebase-formal.json 同在 tests/emulator/（交付包 rules/emulator/）。
   全部以 __dirname 相對解析，不依賴工作目錄或包外檔案。
   任一檔案不存在或 SHA-256 與鎖定值不符即 exit 1 停止，不得續跑測試。
   用法：node emulator/formal-feedback-preflight.js（工作目錄 tests/ 或 rules/）
         或 node formal-feedback-preflight.js（工作目錄 emulator/） */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LOCKED = {
  'firestore.rules.formal-candidate':
    '1742897760382a06721402c19c208b0cd8b26d2d11e99883eb3c86a607a554de',
  'firestore.rules.formal-maintenance-candidate':
    '75f2c667032f126189e90aa7ae7779143f7417be22445e2727621c145e4e97f1',
};
let fail = 0;
function check(name, cond, extra) {
  if (cond) console.log('ok -', name);
  else { fail++; console.error('FAIL -', name, extra || ''); }
}
for (const [name, locked] of Object.entries(LOCKED)) {
  const p = path.join(__dirname, name);
  check(name + ' 存在於測試同目錄', fs.existsSync(p), p);
  if (fs.existsSync(p)) {
    const actual = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    check(name + ' SHA-256 符合鎖定值', actual === locked, actual);
  }
}
const testFile = path.join(__dirname, 'formal-feedback-rules.test.js');
check('formal-feedback-rules.test.js 存在於同目錄', fs.existsSync(testFile), testFile);
if (fs.existsSync(testFile)) {
  const src = fs.readFileSync(testFile, 'utf8');
  check('測試以 __dirname 同目錄讀正式候選',
    src.includes("path.join(__dirname, 'firestore.rules.formal-candidate')"));
  check('測試以 __dirname 同目錄讀正式凍結',
    src.includes("path.join(__dirname, 'firestore.rules.formal-maintenance-candidate')"));
  check('測試不再透過上層目錄讀 Rules',
    !src.includes("path.join(__dirname, '..', 'firestore.rules.formal"));
  // 斷言數量守衛：直接斷言（字界 t('）99 + await denied( 26 = 125。
  // 不得用裸 grep "t('" 計數，會誤計 authenticatedContext(' 與 digest('。
  const direct = (src.match(/(?<![\w$])t\('/g) || []).length;
  const deniedCount = (src.match(/await denied\(/g) || []).length;
  check('斷言數量 direct=99 且 denied=26（合計 125）',
    direct === 99 && deniedCount === 26,
    'direct=' + direct + ' denied=' + deniedCount);
  check('測試含 EXPECTED_TOTAL=125 執行期守衛',
    src.includes('const EXPECTED_TOTAL = 125'));
}
const configFile = path.join(__dirname, 'firebase-formal.json');
check('firebase-formal.json 存在於同目錄', fs.existsSync(configFile), configFile);
const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
if (fs.existsSync(configFile)) {
  let config;
  let parsed = true;
  try { config = JSON.parse(fs.readFileSync(configFile, 'utf8')); } catch (e) {
    parsed = false;
    check('firebase-formal.json 可解析', false, String(e));
  }
  if (parsed) {
    // 強制驗證設定物件結構：null/false/0/空字串/陣列等非物件一律失敗，
    // 不得因 falsy 跳過檢查而 exit 0（2026-12-20 複審負向測試）。
    check('config 為非 null 非陣列物件', isPlainObject(config),
      '實際型別 ' + (Array.isArray(config) ? 'array' : String(config)));
    const cfg = isPlainObject(config) ? config : {};
    check('config.firestore 為物件', isPlainObject(cfg.firestore));
    const firestore = isPlainObject(cfg.firestore) ? cfg.firestore : {};
    check('config.firestore.rules 為字串且等於同目錄正式候選檔名',
      firestore.rules === 'firestore.rules.formal-candidate',
      String(firestore.rules));
    if (typeof firestore.rules === 'string') {
      // firebase-tools 以設定檔所在目錄解析 rules 相對路徑（比照既有
      // emulator/firebase.json + firestore.rules 同目錄作法）。
      const rulesPath = path.resolve(path.dirname(configFile), firestore.rules);
      check('config firestore.rules 解析至同目錄正式候選',
        rulesPath === path.join(__dirname, 'firestore.rules.formal-candidate') &&
        fs.existsSync(rulesPath), rulesPath);
    }
    check('config.emulators 為物件', isPlainObject(cfg.emulators));
    const emulators = isPlainObject(cfg.emulators) ? cfg.emulators : {};
    check('config.emulators.firestore 為物件', isPlainObject(emulators.firestore));
    check('config.emulators.auth 為物件', isPlainObject(emulators.auth));
    const emuFs = isPlainObject(emulators.firestore) ? emulators.firestore : {};
    const emuAuth = isPlainObject(emulators.auth) ? emulators.auth : {};
    check('firestore host 127.0.0.1 / port 18280（數字）/ websocketPort 19400（數字）',
      emuFs.host === '127.0.0.1' && emuFs.port === 18280 &&
      emuFs.websocketPort === 19400);
    check('auth host 127.0.0.1 / port 19299（數字）',
      emuAuth.host === '127.0.0.1' && emuAuth.port === 19299);
    check('emulators.singleProjectMode 為 true、ui.enabled 為 false',
      emulators.singleProjectMode === true &&
      isPlainObject(emulators.ui) && emulators.ui.enabled === false);
  }
}
if (fail > 0) {
  console.error(`執行前檢查失敗 ${fail} 項，停止，不得續跑 Emulator 測試。`);
  process.exit(1);
}
console.log('執行前路徑及雜湊檢查全部通過。');

/* 正式 feedback Emulator 第四段卡死偵測：只認有效進度輸出
   （ok -/FAIL/=== 階段/JSON 總數/執行前檢查通過），無意義輸出不重置計時。
   連續 2 分鐘無有效進度警告、4 分鐘終止判定失敗、總上限 8 分鐘；
   保留最後成功案例、階段、錯誤與耗時；終止整個子程序群組。 */
const { spawn } = require('child_process');
const WARN_MS = Number(process.env.FF_WARN_MS || 120000);
const STUCK_MS = Number(process.env.FF_STUCK_MS || 240000);
const TOTAL_MS = Number(process.env.FF_TOTAL_MS || 480000);
const cmd = process.argv[2];
const args = process.argv.slice(3);
if (!cmd) { console.error('watchdog: 缺少要執行的指令'); process.exit(2); }
const started = Date.now();
let lastProgressAt = started;
let lastProgress = '(尚無有效進度)';
let stage = '(啟動)';
let warned = false;
let finished = false;
const child = spawn(cmd, args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
function isProgress(line) {
  return /^ok -/.test(line) || /^FAIL/.test(line) || /^===/.test(line) ||
    /^\{"total"/.test(line) || /執行前路徑及雜湊檢查全部通過/.test(line);
}
function onData(buf, out) {
  const text = buf.toString();
  out.write(text);
  for (const line of text.split(/\r?\n/)) {
    if (/^===/.test(line)) stage = line.trim();
    if (isProgress(line)) { lastProgressAt = Date.now(); lastProgress = line.trim(); warned = false; }
  }
}
child.stdout.on('data', (b) => onData(b, process.stdout));
child.stderr.on('data', (b) => onData(b, process.stderr));
function summary(reason) {
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.error(`[watchdog] ${reason}；階段=${stage}；最後有效進度=${lastProgress}；耗時=${elapsed}s`);
}
function killGroup(signal) {
  try { process.kill(-child.pid, signal); } catch (_) { try { child.kill(signal); } catch (_) { /* 已結束 */ } }
}
const timer = setInterval(() => {
  if (finished) return;
  const now = Date.now();
  if (now - started >= TOTAL_MS) {
    summary('第四段總耗時超過上限，終止判定失敗');
    finished = true; killGroup('SIGTERM');
    setTimeout(() => { killGroup('SIGKILL'); process.exit(124); }, 10000).unref();
    setTimeout(() => process.exit(124), 11000);
    return;
  }
  const idle = now - lastProgressAt;
  if (idle >= STUCK_MS) {
    summary('連續無有效測試進度超過上限，終止判定失敗');
    finished = true; killGroup('SIGTERM');
    setTimeout(() => { killGroup('SIGKILL'); process.exit(124); }, 10000).unref();
    setTimeout(() => process.exit(124), 11000);
  } else if (idle >= WARN_MS && !warned) {
    warned = true;
    summary('警告：連續無有效測試進度');
  }
}, 1000);
child.on('error', (err) => { clearInterval(timer); summary('子程序啟動錯誤: ' + err.message); process.exit(1); });
child.on('close', (code, signal) => {
  clearInterval(timer);
  if (finished) return; // 逾時路徑已處理退出碼
  finished = true;
  summary(`子程序結束 code=${code} signal=${signal || ''}`);
  process.exit(code === null ? 1 : code);
});

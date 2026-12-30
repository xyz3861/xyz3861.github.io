// 正式版 AUTH-001 回歸（v3.1.0 第 2 項，第一批複審要求新增）：
// 管理員 UI 只能在 Firebase Auth 回呼確認身分後揭示，
// 本機快取 shuaguai.authEmail.v1 不得用於判斷管理員（僅供預填 Email 文字）。
// 掃描對象為正式版目錄（一念逍遙/，排除測試版子目錄與 tests）。
// 執行：node tests/formal-auth.test.js
"use strict";
const fs = require("fs"), path = require("path");
const { readPage } = require("./page-source"); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const BASE = path.join(__dirname, "..", ".."); // 一念逍遙/
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
    if (e.isDirectory()) {
      if (e.name === "測試版" || e.name === "node_modules") return [];
      return walk(path.join(d, e.name));
    }
    return [path.join(d, e.name)];
  });
}
const OWNER = "jerry10655156@gmail.com";
const srcFiles = walk(BASE).filter(f => /\.(html|js)$/.test(f));
t("正式版 html/js 檔案共 41 個（v3.3.0 新增日誌 4 頁＋2 個共用檔、v3.4.0 新增 calc-tools.js、v3.5.1 新增 5 個分享入口、v3.9.0 新增 calc-ui.js、v3.11.0 新增 login-count.js、v3.14.0 新增 data-import.js 與 test-bridge.html、v3.16.0 新增禮包計算機 5 個、v3.18.0 新增 install-app.js）", srcFiles.length === 41);

// 1) 全站不得再出現「未登入時以快取信箱推定管理員」的舊寫法
const badPatterns = [
  "(!user&&cached==='" + OWNER + "')",
  '(!user && cachedEmail === "' + OWNER + '")',
  "(!u&&c==='" + OWNER + "')",
  "cached === OWNER_EMAIL"
];
for (const f of srcFiles) {
  const s = readPage(f), rel = path.relative(BASE, f);
  for (const pat of badPatterns)
    t(rel + " 無快取推定管理員寫法 " + pat.slice(0, 24), !s.includes(pat));
}

// 2) 正式版 sidebar.js：已解析旗標把關，未解析一律隱藏
const sb = fs.readFileSync(path.join(BASE, "shared/sidebar.js"), "utf8");
t("正式 sidebar 有 authResolved 旗標", sb.includes("var authResolved=false"));
t("正式 sidebar isOwner 需 authResolved 且 Auth 使用者為管理員",
  sb.includes("authResolved&&user&&user.email==='" + OWNER + "'"));
t("正式 sidebar onAuthStateChanged 回呼才設定 authResolved",
  sb.includes("onAuthStateChanged(function(user){authResolved=true;apply(user);})"));
t("正式 sidebar 初始 apply(null) 維持隱藏", sb.includes("apply(null);init();"));
t("正式 sidebar 不以快取判斷管理員", !sb.includes("cached==='" + OWNER + "'"));

// 3) 正式版 menu-order.js：無 isAdmin、完全不讀 authEmail 快取（第一批盤點結論）
const mo = fs.readFileSync(path.join(BASE, "shared/menu-order.js"), "utf8");
t("正式 menu-order 不讀 authEmail 快取", !mo.includes("shuaguai.authEmail.v1"));
t("正式 menu-order 無 isAdmin", !mo.includes("isAdmin"));

// 4) 管理員三頁仍保留 admin-only 元素，由 sidebar apply 切換顯示
for (const rel of ["管理員/index.html", "管理員/公告設定/index.html", "管理員/接收的回饋/index.html"]) {
  const s = readPage(path.join(BASE, rel));
  t(rel + " 有 admin-only 元素", s.includes("admin-only"));
}

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log("失敗項目:\n- " + failures.join("\n- "));
process.exit(fail ? 1 : 0);

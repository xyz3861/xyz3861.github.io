// 計算機共用工具（shared/calc-tools.js）：分享碼編解碼、兩站同檔、各頁接線。
"use strict";
const fs = require("fs"), path = require("path");
const BASE = path.join(__dirname, ".."), FORMAL = path.join(BASE, "..");
const T = require("../shared/calc-tools.js");
const { readPage } = require("./page-source"); /* 含 shared/calc-ui.js 展開後的版面與程式 */
let pass = 0, fail = 0;
function t(name, ok) { if (ok) pass++; else { fail++; console.log("✗ " + name); } }
const S = [{ id: "a", options: ["甲", "乙", "丙"], def: 0, alias: { 舊乙: "乙" } }, { id: "n", integer: true }, { id: "x" }, { id: "b", options: ["是", "否"], def: 0 }, { id: "z" }];
const st = (a, n, x, b, z) => ({ a, n, x, b, z });
t("編碼", T.encode(st("乙", "12", "10.4", "否", ""), S) === "1_1_12_10.4_1");
t("往返", JSON.stringify(T.decode("1_1_12_10.4_1", S)) === JSON.stringify(st("乙", "12", "10.4", "否", "")));
t("空白保留", JSON.stringify(T.decode("1_0___0", S)) === JSON.stringify(st("甲", "", "", "是", "")));
t("手動 0 與空白不同", T.decode("1_0_0__0", S).n === "0" && T.decode("1_0___0", S).n === "");
t("舊值等價換算", T.encode(st("舊乙", "", "", "是", ""), S) === "1_1___0");
t("不在選單的值退回預設", T.encode(st("丁", "", "", "是", ""), S) === "1_0___0");
t("負數、小數、科學記號、非數字", ["-3", "2.9", "1e3", "abc", "Infinity"].map((v) => T.normalize(st("甲", v, "", "是", ""), S).n).join() === "0,2,1000,,");
t("極大值有上限且能往返", (() => { const c = T.encode(st("甲", "9e99", "9e99", "是", "1"), S); return T.decode(c, S) !== null; })());
for (const bad of ["", "1", "1_", "2_1_12_10.4_1", "1_3_12_10.4_1", "1_1_1.5_10.4_1", "1_1_12_10.4_2", "1_1_12_10.4", "1_1_12_10.4_1_", "1_1_12_10.4_1_5_6", "1_01_12_10.4_1", "1_1_012_10.4_1", "1_1_-1_10.4_1", "1_1_12_<b>_1", "1_1_12_1e3_1", null, undefined])
  t("壞碼拒絕 " + bad, T.decode(bad, S) === null);
t("隨機往返 2000 組", (() => { for (let i = 0; i < 2000; i++) { const r = () => Math.random();
  const s = st(S[0].options[Math.floor(r() * 3)], r() < .3 ? "" : String(Math.floor(r() * 1e6)), r() < .3 ? "" : String(Number((r() * 1e4).toFixed(3))), r() < .5 ? "是" : "否", r() < .5 ? "" : "7");
  if (JSON.stringify(T.decode(T.encode(s, S), S)) !== JSON.stringify(s)) return false; } return true; })());
const js = fs.readFileSync(path.join(BASE, "shared/calc-tools.js"), "utf8");
t("兩站同一份程式", fs.readFileSync(path.join(FORMAL, "shared/calc-tools.js"), "utf8") === js);
/* 五台必須一樣的畫面只寫在 shared/calc-ui.js（宇澤 2026-12-24）：兩站同檔，各頁只呼叫、不留自己的一份 */
t("兩站同一份共用畫面", fs.readFileSync(path.join(FORMAL, "shared/calc-ui.js"), "utf8") === fs.readFileSync(path.join(BASE, "shared/calc-ui.js"), "utf8"));
for (const base of [BASE, FORMAL]) for (const c of ["刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機"]) {
  const h = fs.readFileSync(path.join(base, c, "index.html"), "utf8"), n = (base === BASE ? "測試版 " : "正式版 ") + c;
  t(n + " 按鈕列、方案卡各呼叫一次", h.split("<script>CalcUI.topBar(").length === 2 && h.split("<script>CalcUI.presetCard()</script>").length === 2);
  t(n + " 沒有自己的方案、改名、清空程式", !/id="(preset-|btn-save-preset|btn-share"|btn-reset|reset-notice)|"preset-row"|renameEdit|pendingConfirm|確認清空|確認改名/.test(h));
  t(n + " 方案流程用共用模組", (h.match(/CalcUI\.(fieldPresets|presetPanel)\(/g) || []).length === 1);
}
t("共用工具不碰雲端與儲存", !/firebase|firestore|localStorage|__store|fetch\(/.test(js));
const fieldsOf = (h) => (h.match(/var FIELDS = (\[[^\]]*\]);/) || [])[1];
for (const base of [BASE, FORMAL]) for (const c of ["萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機"]) {
  const h = readPage(path.join(base, c, "index.html")), n = (base === BASE ? "測試版 " : "正式版 ") + c;
  t(n + " 載入一次", (h.match(/shared\/calc-tools\.js\?v=/g) || []).length === 1);
  for (const id of ["btn-share", "btn-reset", "reset-notice", "share-banner"]) t(n + " 有 " + id, h.split('id="' + id + '"').length === 2);
  for (const m of h.matchAll(/\["(sec-[a-z0-9]+)", "/g)) t(n + " 跳轉目標 " + m[1], h.split('id="' + m[1] + '"').length === 2);
  if (c === "萬妖果計算機") t(n + " 分享欄位與儲存欄位一致", JSON.stringify(JSON.parse(h.match(/fields: (\["in-[^\]]*\])/)[1])) === JSON.stringify(JSON.parse(fieldsOf(h).replace(/\s+/g, ""))));
}
/* 用詞（宇澤 2026-12-24）：一律寫「化形」，不寫「三靈」。更新日誌裡當年的改名紀錄除外 */
(function () {
  const bad = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "tests" || e.name === "node_modules" || e.name === "changelog-history-data.js") continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else if (/\.(html|js|css)$/.test(e.name) && fs.readFileSync(p, "utf8").includes("三靈")) bad.push(p);
    }
  })(FORMAL);
  t("全站不出現「三靈」" + bad.join("、"), bad.length === 0);
})();
console.log("通過 " + pass + " / 失敗 " + fail + " / 總計 " + (pass + fail));
process.exit(fail ? 1 : 0);

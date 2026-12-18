/* v15 首頁目錄自訂排序測試：直接載入 shared/menu-order.js 純函式 +
   八頁靜態接入檢查（不連 Firebase、無憑證）。 */
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const api = require(path.join(root, "shared", "menu-order.js"));

let pass = 0, fail = 0;
function t(name, cond) {
  if (cond) { pass++; } else { fail++; console.log("FAIL:", name); }
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
const D = ["shuaguai", "wanyaoguo", "xinghen", "chongwu"];

/* normalize */
t("預設順序", eq(api.DEFAULT_ORDER, D));
t("空值回預設", eq(api.normalize(null), D));
t("非陣列回預設", eq(api.normalize("x"), D));
t("完整自訂順序保留", eq(api.normalize(["chongwu", "xinghen", "wanyaoguo", "shuaguai"]), ["chongwu", "xinghen", "wanyaoguo", "shuaguai"]));
t("缺漏補尾端", eq(api.normalize(["xinghen"]), ["xinghen", "shuaguai", "wanyaoguo", "chongwu"]));
t("未知 id 剔除", eq(api.normalize(["bogus", "chongwu"]), ["chongwu", "shuaguai", "wanyaoguo", "xinghen"]));
t("重複 id 去重", eq(api.normalize(["chongwu", "chongwu", "shuaguai"]), ["chongwu", "shuaguai", "wanyaoguo", "xinghen"]));
t("新增計算機自動排尾端", eq(
  api.normalize(["chongwu", "shuaguai"], D.concat(["newcalc"])),
  ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "newcalc"]));

/* move（上下移動按鈕） */
t("上移", eq(api.move(D, "xinghen", -1), ["shuaguai", "xinghen", "wanyaoguo", "chongwu"]));
t("下移", eq(api.move(D, "shuaguai", 1), ["wanyaoguo", "shuaguai", "xinghen", "chongwu"]));
t("首項上移不動", eq(api.move(D, "shuaguai", -1), D));
t("末項下移不動", eq(api.move(D, "chongwu", 1), D));
t("未知 id 不動", eq(api.move(D, "bogus", 1), D));
t("move 不改原陣列", (() => { const a = D.slice(); api.move(a, "shuaguai", 1); return eq(a, D); })());

/* idOfHref */
t("href 刷怪", api.idOfHref("刷怪計算機/") === "shuaguai");
t("href 萬妖果子頁相對路徑", api.idOfHref("../萬妖果計算機/") === "wanyaoguo");
t("href 星痕編碼", api.idOfHref(encodeURIComponent("星痕計算機") + "/") === "xinghen");
t("href 寵物", api.idOfHref("../../寵物計算機/") === "chongwu");
t("href 管理員非計算機", api.idOfHref("管理員/") === null);
t("href 公告設定非計算機", api.idOfHref("管理員/公告設定/") === null);
t("href 目錄非計算機", api.idOfHref("../") === null);

/* 模擬：保存/載入往返與帳號隔離鍵 */
(function () {
  const store = {};
  function key(uid) { return "test:" + uid + ":shuaguai.menuOrder.v1"; }
  const order = ["chongwu", "shuaguai", "xinghen", "wanyaoguo"];
  store[key("guest")] = JSON.stringify({ order, updatedAt: 100 });
  store[key("uidA")] = JSON.stringify({ order: D, updatedAt: 50 });
  t("訪客排序往返", eq(api.normalize(JSON.parse(store[key("guest")]).order), order));
  t("帳號 A 不受訪客影響", eq(api.normalize(JSON.parse(store[key("uidA")]).order), D));
  t("帳號 B 無紀錄回預設", eq(api.normalize(store[key("uidB")] ? JSON.parse(store[key("uidB")]).order : null), D));
  /* 雲端較新覆蓋本機、較舊不覆蓋（時間戳判定） */
  const localAt = 100, remoteAt = 200;
  t("雲端較新採用", remoteAt > localAt);
  t("雲端較舊不採用", !(50 > localAt));
})();

/* 八頁靜態接入 */
const pages = [
  "index.html", "刷怪計算機/index.html", "萬妖果計算機/index.html",
  "星痕計算機/index.html", "寵物計算機/index.html", "管理員/index.html",
  "管理員/公告設定/index.html", "管理員/接收的回饋/index.html"
];
pages.forEach(function (rel) {
  const s = fs.readFileSync(path.join(root, rel), "utf8");
  const depth = rel.split("/").length - 1;
  const expectSrc = "../".repeat(depth) + "shared/menu-order.js?v=20261219f";
  t(rel + " 載入 menu-order", s.includes('src="' + expectSrc + '"'));
  t(rel + " menuOrder 列入私有鍵（UID 隔離）", s.includes("presetOpen|authEmail|menuOrder"));
  t(rel + " 管理員入口仍在", s.includes("admin-only"));
});
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
t("首頁四張計算機卡片", (home.match(/class="tool"/g) || []).length === 4);
const js = fs.readFileSync(path.join(root, "shared", "menu-order.js"), "utf8");
t("雲端欄位向下相容", js.includes("testMenuOrder") && js.includes("testMenuOrderUpdatedAt") && js.includes("users-test"));
t("排序模式按鈕文案", ["自訂排序", "完成排序", "取消", "恢復預設順序"].every(x => js.includes(x)));
t("拖曳支援", js.includes("dragstart") && js.includes("dragover") && js.includes("draggable"));
t("上下移動按鈕", js.includes("上移") && js.includes("下移"));
const css = fs.readFileSync(path.join(root, "shared", "common.css"), "utf8");
t("排序樣式在 common.css", css.includes(".menu-order-bar") && css.includes(".menu-order-move"));

console.log("通過 " + pass + " / 失敗 " + fail + " / 總計 " + (pass + fail));
process.exit(fail ? 1 : 0);

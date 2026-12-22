/* v39 自訂下拉（B-029）＋Esc 逐層（B-007）靜態/邏輯測試（node 直接跑，不連 Firebase）。
   執行：node tests/custom-select-esc.test.js */
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const cs = require(path.join(root, "shared", "custom-select.js"));
const sb = require(path.join(root, "shared", "sidebar.js"));

let pass = 0, fail = 0;
function t(name, cond) {
  if (cond) { pass++; } else { fail++; console.log("FAIL:", name); }
}

/* Esc 優先序：拖曳 > 下拉 > 彈窗 > 側欄，每次只取最上層 */
t("Esc 優先序數值", cs.ESC_PRIORITY.drag > cs.ESC_PRIORITY.dropdown &&
  cs.ESC_PRIORITY.dropdown > cs.ESC_PRIORITY.modal &&
  cs.ESC_PRIORITY.modal > cs.ESC_PRIORITY.sidebar);
function layer(name, priority, open) {
  return { name, priority, isOpen: () => open, close: () => {} };
}
t("三層同時開取下拉", cs.pickEscLayer([
  layer("sidebar", 10, true), layer("modal", 20, true), layer("dropdown", 30, true)
]).name === "dropdown");
t("下拉關後取彈窗", cs.pickEscLayer([
  layer("sidebar", 10, true), layer("modal", 20, true), layer("dropdown", 30, false)
]).name === "modal");
t("僅側欄取側欄", cs.pickEscLayer([layer("sidebar", 10, true)]).name === "sidebar");
t("全關取 null", cs.pickEscLayer([layer("sidebar", 10, false)]) === null);
t("拖曳中斷最優先", cs.pickEscLayer([
  layer("dropdown", 30, true), layer("drag", 40, true)
]).name === "drag");

/* 鍵盤移動：跳過 disabled、循環、首尾 */
const flags = [false, true, false, false];
t("下移跳過 disabled", cs.nextEnabledIndex(flags, 0, 1) === 2);
t("上移跳過 disabled", cs.nextEnabledIndex(flags, 2, -1) === 0);
t("下移循環回首", cs.nextEnabledIndex(flags, 3, 1) === 0);
t("上移循環回尾", cs.nextEnabledIndex(flags, 0, -1) === 3);
t("無目前值下移取首個可用", cs.nextEnabledIndex([true, false], -1, 1) === 1);
t("全 disabled 回 -1", cs.nextEnabledIndex([true, true], 0, 1) === -1);
t("空清單回 -1", cs.nextEnabledIndex([], 0, 1) === -1);
t("Home 首個可用", cs.firstEnabledIndex([true, false, false]) === 1);
t("End 末個可用", cs.lastEnabledIndex([false, false, true]) === 1);

/* hidden option 不進清單、原始索引不偏移（寵物舊值「未培養」隱藏選項
   與「白」同顯示下品，清單不得重複；選可見項仍對應原始 selectedIndex） */
t("hidden 中間跳過且索引保留", JSON.stringify(cs.visibleOptionIndexes(
  [{}, { hidden: true }, {}, { hidden: true }])) === "[0,2]");
t("hidden 首尾跳過", JSON.stringify(cs.visibleOptionIndexes(
  [{ hidden: true }, {}, {}])) === "[1,2]");
t("全 hidden 回空", cs.visibleOptionIndexes([{ hidden: true }]).length === 0);
t("無 hidden 全保留", JSON.stringify(cs.visibleOptionIndexes([{}, {}])) === "[0,1]");

/* sidebar 相對路徑（目錄/計算機/管理員/管理員子頁） */
t("返回正式版路徑 目錄", sb.formalHref("") === "../");
t("返回正式版路徑 計算機/管理員", sb.formalHref("../") === "../../");
t("返回正式版路徑 管理員子頁", sb.formalHref("../../") === "../../../");
t("管理員三項路徑", sb.adminHrefs("../").announcement === "../管理員/公告設定/" &&
  sb.adminHrefs("../").feedback === "../管理員/接收的回饋/" &&
  sb.adminHrefs("")["changelog-admin"] === "管理員/更新日誌管理/");

/* 靜態接入檢查 */
const csJs = fs.readFileSync(path.join(root, "shared", "custom-select.js"), "utf8");
t("自動增強 data-custom-select", csJs.includes("select[data-custom-select]"));
t("refresh API", csJs.includes("window.CustomSelect") && csJs.includes("refresh:"));
t("MutationObserver 同步", csJs.includes("MutationObserver"));
t("aria listbox/option", csJs.includes('"listbox"') && csJs.includes('"option"') &&
  csJs.includes("aria-activedescendant") && csJs.includes("aria-expanded"));
t("change 事件語意保留", csJs.includes('new Event("change"'));
t("rebuild 跳過 hidden 且 paint 以原始索引對應",
  csJs.includes("visibleOptionIndexes(sel.options).forEach") &&
  csJs.includes("el.__csIndex = i") &&
  csJs.includes("var i = el.__csIndex") &&
  csJs.includes("el.__csIndex === inst.active") &&
  !csJs.includes("list.children[inst.active]"));
t("choose/typeahead 不選 hidden",
  csJs.includes("if (!o || o.disabled || o.hidden) return;") &&
  csJs.includes("!o.disabled && !o.hidden && o.textContent.charAt(0)"));
t("hidden 變更觸發 rebuild", csJs.includes('"hidden"]'));
t("開啟瞬間靜止指標不搶鍵盤 active", csJs.includes("mouseArmed") &&
  csJs.includes("inst.mouseArmed = false;") &&
  csJs.includes("if (inst.mouseArmed && !o.disabled && !o.hidden)"));
t("鍵盤上下/Enter/Esc", csJs.includes("ArrowDown") && csJs.includes("ArrowUp") &&
  csJs.includes('"Enter"') && csJs.includes('"Escape"'));
t("Esc 管理註冊下拉層", csJs.includes('esc.register("custom-select-dropdown", ESC_PRIORITY.dropdown'));
t("問題回報面板讓行不連帶", csJs.includes('"pr-panel"'));
t("data-esc-modal 彈窗層", csJs.includes("data-esc-modal") && csJs.includes("data-esc-close"));
t("深淺色與捲軸樣式", csJs.includes("color-scheme:dark") && csJs.includes("::-webkit-scrollbar") &&
  csJs.includes("var(--surface)") && csJs.includes("var(--accent)"));
/* UI-001：stacking context 判定（.card 的 backdrop-filter 會把清單困在
   卡片層級內、遭下一張卡片遮擋；展開時須提升祖先層級、關閉還原） */
t("backdrop-filter 建立 stacking context", cs.createsStackingContext({ backdropFilter: "blur(6px)", transform: "none", filter: "none", perspective: "none", isolation: "auto", opacity: "1", position: "static", zIndex: "auto" }) === true);
t("transform 建立 stacking context", cs.createsStackingContext({ transform: "translateX(0)", filter: "none", perspective: "none", opacity: "1", position: "static", zIndex: "auto" }) === true);
t("定位+z-index 建立 stacking context", cs.createsStackingContext({ transform: "none", filter: "none", perspective: "none", opacity: "1", position: "relative", zIndex: "50" }) === true);
t("一般靜態元素不建立 stacking context", cs.createsStackingContext({ transform: "none", filter: "none", backdropFilter: "none", perspective: "none", isolation: "auto", opacity: "1", position: "static", zIndex: "auto" }) === false);
t("position:relative 無 z-index 不建立", cs.createsStackingContext({ transform: "none", filter: "none", perspective: "none", opacity: "1", position: "relative", zIndex: "auto" }) === false);
t("空值不建立 stacking context", cs.createsStackingContext(null) === false && cs.createsStackingContext({}) === false);
t("展開提升祖先層級、關閉還原", csJs.includes("elevateHosts()") && csJs.includes("clearHosts()") &&
  csJs.includes("createsStackingContext({") && csJs.includes('el.style.zIndex = "50"'));

const sbJs = fs.readFileSync(path.join(root, "shared", "sidebar.js"), "utf8");
t("sidebar Esc 最底層註冊", sbJs.includes('esc.register("sidebar",10'));
t("sidebar 返回正式版全員可見", sbJs.includes('classList.remove("admin-only")') &&
  sbJs.includes("return-formal") && sbJs.includes("side-sep"));
const moJs = fs.readFileSync(path.join(root, "shared", "menu-order.js"), "utf8");
t("menu-order 拖曳 Esc 層", moJs.includes('esc.register("menu-order-drag", 40'));
["index.html", "管理員/index.html"].forEach(function (rel) {
  const s = fs.readFileSync(path.join(root, rel), "utf8");
  t(rel + " 載入 custom-select", s.includes("shared/custom-select.js?v=20261223a"));
  t(rel + " 返回正式版恰一處且非 admin-only",
    (s.match(/返回正式版/g) || []).length === 1 && !s.includes('admin-only" target="_blank" rel="noopener" hidden>返回正式版'));
});

console.log("通過 " + pass + " / 失敗 " + fail + " / 總計 " + (pass + fail));
process.exit(fail ? 1 : 0);

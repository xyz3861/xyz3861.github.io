/* v15/v16/v17 首頁目錄自訂排序測試：直接載入 shared/menu-order.js 純函式 +
   九頁靜態接入檢查（不連 Firebase、無憑證）。 */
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
const D = ["shuaguai", "wanyaoguo", "xinghen", "chongwu", "zhuangbei"];

/* normalize */
t("預設順序", eq(api.DEFAULT_ORDER, D));
t("空值回預設", eq(api.normalize(null), D));
t("非陣列回預設", eq(api.normalize("x"), D));
t("完整自訂順序保留", eq(api.normalize(["chongwu", "xinghen", "wanyaoguo", "shuaguai", "zhuangbei"]), ["chongwu", "xinghen", "wanyaoguo", "shuaguai", "zhuangbei"]));
t("缺漏補尾端", eq(api.normalize(["xinghen"]), ["xinghen", "shuaguai", "wanyaoguo", "chongwu", "zhuangbei"]));
t("未知 id 剔除", eq(api.normalize(["bogus", "chongwu"]), ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "zhuangbei"]));
t("重複 id 去重", eq(api.normalize(["chongwu", "chongwu", "shuaguai"]), ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "zhuangbei"]));
t("舊的四項自訂順序保留、裝備補在最後", eq(api.normalize("chongwu xinghen wanyaoguo shuaguai".split(" ")),
  ["chongwu", "xinghen", "wanyaoguo", "shuaguai", "zhuangbei"]));
t("新增計算機自動排尾端", eq(
  api.normalize(["chongwu", "shuaguai"], D.concat(["newcalc"])),
  ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "zhuangbei", "newcalc"]));

/* move（上下移動按鈕） */
t("上移", eq(api.move(D, "xinghen", -1), ["shuaguai", "xinghen", "wanyaoguo", "chongwu", "zhuangbei"]));
t("下移", eq(api.move(D, "shuaguai", 1), ["wanyaoguo", "shuaguai", "xinghen", "chongwu", "zhuangbei"]));
t("首項上移不動", eq(api.move(D, "shuaguai", -1), D));
t("末項下移不動", eq(api.move(D, "zhuangbei", 1), D));
t("未知 id 不動", eq(api.move(D, "bogus", 1), D));
t("move 不改原陣列", (() => { const a = D.slice(); api.move(a, "shuaguai", 1); return eq(a, D); })());

/* idOfHref */
t("href 刷怪", api.idOfHref("刷怪計算機/") === "shuaguai");
t("href 萬妖果子頁相對路徑", api.idOfHref("../萬妖果計算機/") === "wanyaoguo");
t("href 星痕編碼", api.idOfHref(encodeURIComponent("星痕計算機") + "/") === "xinghen");
t("href 寵物", api.idOfHref("../../寵物計算機/") === "chongwu");
t("href 裝備", api.idOfHref("../../裝備計算機/") === "zhuangbei");
t("href 管理員非計算機", api.idOfHref("管理員/") === null);
t("href 公告設定非計算機", api.idOfHref("管理員/公告設定/") === null);
t("href 目錄非計算機", api.idOfHref("../") === null);

/* 模擬：保存/載入往返與帳號隔離鍵 */
(function () {
  const store = {};
  function key(uid) { return "test:" + uid + ":shuaguai.menuOrder.v1"; }
  const order = ["chongwu", "shuaguai", "xinghen", "wanyaoguo", "zhuangbei"];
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


/* v16：快照決策、帳號切換分類、同步錯誤與重試（實際共用純函式） */
t("空白快取快照等待伺服器", api.decideSnapshot({ fromCache: true, localUpdatedAt: 100, remoteUpdatedAt: 0, sameOrder: false }) === "wait-server");
t("快取較新遠端也不先採用", api.decideSnapshot({ fromCache: true, localUpdatedAt: 100, remoteUpdatedAt: 200, sameOrder: false }) === "wait-server");
t("伺服器較新採用遠端", api.decideSnapshot({ fromCache: false, localUpdatedAt: 100, remoteUpdatedAt: 200, sameOrder: false }) === "adopt-remote");
t("伺服器確認後本機較新才回寫", api.decideSnapshot({ fromCache: false, localUpdatedAt: 300, remoteUpdatedAt: 200, sameOrder: false }) === "push-local");
t("編輯中遠端較新保留草稿衝突", api.decideSnapshot({ fromCache: false, sorting: true, localUpdatedAt: 100, remoteUpdatedAt: 200, sameOrder: false }) === "conflict");
t("編輯中遠端同順序較新也不打斷草稿", api.decideSnapshot({ fromCache: false, sorting: true, localUpdatedAt: 100, remoteUpdatedAt: 200, sameOrder: true }) === "conflict");
t("編輯中同時間不同順序衝突", api.decideSnapshot({ fromCache: false, sorting: true, localUpdatedAt: 100, remoteUpdatedAt: 100, sameOrder: false }) === "conflict");
t("同時間同順序無動作", api.decideSnapshot({ fromCache: false, localUpdatedAt: 100, remoteUpdatedAt: 100, sameOrder: true }) === "none");
t("同時間不同順序且待同步回寫", api.decideSnapshot({ fromCache: false, localUpdatedAt: 100, remoteUpdatedAt: 100, sameOrder: false, pendingPush: true }) === "push-local");
t("同時間不同順序無待同步採用伺服器", api.decideSnapshot({ fromCache: false, localUpdatedAt: 100, remoteUpdatedAt: 100, sameOrder: false, pendingPush: false }) === "adopt-remote");
t("帳號切換分類 switch", api.classifyAuthChange("uidA", 1, "uidB", 2) === "switch");
t("登出分類 switch", api.classifyAuthChange("uidA", 1, "guest", 2) === "switch");
t("同帳號 session 更新不誤判切換", api.classifyAuthChange("uidA", 1, "uidA", 2) === "session-only");
t("同帳號同 session", api.classifyAuthChange("uidA", 1, "uidA", 1) === "same");
t("權限錯誤不自動重試", api.isPermanentSyncError({ code: "permission-denied" }) === true);
t("網路錯誤可重試", api.isPermanentSyncError({ code: "unavailable" }) === false);
t("重試延遲遞增且有上限", api.retryDelayMs(1) === 1000 && api.retryDelayMs(2) === 2000 &&
  api.retryDelayMs(5) === 16000 && api.retryDelayMs(99) === 16000 && api.MAX_SYNC_RETRIES === 5);
t("sameOrder 正規化比較", api.sameOrder(["chongwu"], ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "zhuangbei"]));

/* 九頁靜態接入（含更新日誌管理） */
const pages = [
  "index.html", "刷怪計算機/index.html", "萬妖果計算機/index.html",
  "星痕計算機/index.html", "寵物計算機/index.html", "裝備計算機/index.html", "管理員/index.html",
  "管理員/公告設定/index.html", "管理員/接收的回饋/index.html",
  "管理員/更新日誌管理/index.html"
];
pages.forEach(function (rel) {
  const s = fs.readFileSync(path.join(root, rel), "utf8");
  const depth = rel.split("/").length - 1;
  const ver = "20261223b";
  const expectSrc = "../".repeat(depth) + "shared/menu-order.js?v=" + ver;
  t(rel + " 載入 menu-order", s.includes('src="' + expectSrc + '"'));
  t(rel + " menuOrder 列入私有鍵（UID 隔離）", s.includes("presetOpen|authEmail|menuOrder"));
  t(rel + " 管理員入口仍在", s.includes("admin-only"));
});
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
t("首頁五張計算機卡片", (home.match(/class="tool"/g) || []).length === 5);
const js = fs.readFileSync(path.join(root, "shared", "menu-order.js"), "utf8");
t("雲端欄位向下相容", js.includes("testMenuOrder") && js.includes("testMenuOrderUpdatedAt") && js.includes("users-test"));
t("排序模式按鈕文案", ["自訂排序", "完成排序", "取消", "恢復預設順序"].every(x => js.includes(x)));
t("拖曳支援 Pointer Events", js.includes("pointerdown") && js.includes("pointermove") && js.includes("pointercancel") && js.includes("setPointerCapture"));
t("上下移動按鈕", js.includes("上移") && js.includes("下移"));
const css = fs.readFileSync(path.join(root, "shared", "common.css"), "utf8");
t("排序樣式在 common.css", css.includes(".menu-order-bar") && css.includes(".menu-order-move"));

t("v16 快照含 metadata 監聽", js.includes("includeMetadataChanges: true") && js.includes("snap.metadata.fromCache"));
t("v16 帳號事件不因 sorting 略過", js.includes("cancelAllSorting(false)"));
t("v16 寫入核對 UID/session/generation", js.includes("authMatches(captured.uid, captured.generation, captured.session)"));
t("v16 同步失敗非空 catch", !js.includes('.catch(function () {})') && js.includes("schedulePushRetry"));
t("v16 本機失敗保留草稿文案", js.includes("草稿已保留") && js.includes("不要清除本站資料"));
t("v16 排序狀態提示樣式", css.includes(".menu-order-status.kind-error") && css.includes(".menu-order-status.kind-warning"));

/* v17：首頁同步圖示串接 */
t("v17 一致可標已同步", api.syncMarkForSnapshot("none", false) === "synced");
t("v17 採用遠端可標已同步", api.syncMarkForSnapshot("adopt-remote", false) === "synced");
t("v17 快取快照只同步中", api.syncMarkForSnapshot("wait-server", false) === "syncing");
t("v17 回寫中只同步中", api.syncMarkForSnapshot("push-local", false) === "syncing");
t("v17 衝突不標已同步", api.syncMarkForSnapshot("conflict", true) === null);
t("v17 編輯中一致不標已同步", api.syncMarkForSnapshot("none", true) === null);
t("v17 編輯中採用不標已同步", api.syncMarkForSnapshot("adopt-remote", true) === null);
t("v17 回報核對 captured 與 uid", js.includes("authMatches(captured.uid, captured.generation, captured.session)") &&
  js.includes("window.__syncStatus(text, state, activeUid)"));
t("v17 只首頁驅動圖示", js.includes("isHomePage()") && js.includes('path.indexOf("計算機") < 0'));
t("v17 寫入成功才已同步", js.includes("if (isLatest && !group.sorting) reportSynced(captured)"));
t("v17 離線狀態", js.includes('reportSync("offline"') && js.includes('addEventListener("offline"'));
t("v17 衝突狀態文案", js.includes("目錄排序同步衝突"));
pages.forEach(function (rel) {
  const s2 = fs.readFileSync(path.join(root, rel), "utf8");
  t(rel + " v17 圖示事件名正確", s2.includes("addEventListener('test-auth-changed'") &&
    !s2.includes("addEventListener('auth-changed'"));
  t(rel + " v17 __syncStatus 明確狀態+uid 防污染",
    s2.includes("window.__syncStatus=function(t,state,uid)") &&
    s2.includes("if(uid&&uid!==window.__authUid)return;") && s2.includes("if(state)next=state;"));
  t(rel + " v17 同步時間測試版+頁面+UID 隔離",
    s2.includes("'test:shuaguai.lastSyncAt.'+__syncCalcId()+'.'+(uid||'guest')"));
});
t("首頁 v17 等待伺服器先同步中", home.includes("__syncAwaiting()?'syncing'"));


/* v18：hasPendingWrites 未確認快照 */
t("v18 pending 一致也不標已同步", api.decideSnapshot({ fromCache: false, hasPendingWrites: true, localUpdatedAt: 100, remoteUpdatedAt: 100, sameOrder: true }) === "wait-server");
t("v18 pending 較新遠端不採用", api.decideSnapshot({ fromCache: false, hasPendingWrites: true, localUpdatedAt: 100, remoteUpdatedAt: 200, sameOrder: false }) === "wait-server");
t("v18 pending 編輯中不覆草稿", api.decideSnapshot({ fromCache: false, hasPendingWrites: true, sorting: true, localUpdatedAt: 100, remoteUpdatedAt: 200, sameOrder: false }) === "wait-server");
t("v18 無 pending 確認一致", api.decideSnapshot({ fromCache: false, hasPendingWrites: false, localUpdatedAt: 100, remoteUpdatedAt: 100, sameOrder: true }) === "none");
t("v18 handleSnapshot 讀 hasPendingWrites", js.includes("snap.metadata.hasPendingWrites"));
/* v19：離線取消不誤標已同步 */
t("v19 離線取消→offline", api.cancelSyncMark({ offline: true, pendingPush: false, serverConfirmed: true }) === "offline");
t("v19 離線+待推送取消→offline", api.cancelSyncMark({ offline: true, pendingPush: true, serverConfirmed: true }) === "offline");
t("v19 連線未確認取消→syncing", api.cancelSyncMark({ offline: false, pendingPush: false, serverConfirmed: false }) === "syncing");
t("v19 連線待推送取消→syncing", api.cancelSyncMark({ offline: false, pendingPush: true, serverConfirmed: true }) === "syncing");
t("v19 連線已確認取消→不更動", api.cancelSyncMark({ offline: false, pendingPush: false, serverConfirmed: true }) === null);
t("v19 取消永不 synced", [true,false].every(o=>[true,false].every(p=>[true,false].every(c=>api.cancelSyncMark({offline:o,pendingPush:p,serverConfirmed:c})!=="synced"))));
t("v19 cancel handler 不 reportSynced", !js.includes("else if (serverConfirmed && isLoggedIn(activeUid)) reportSynced()") && js.includes("cancelSyncMark({"));
t("v19 斷線清除伺服器確認", js.includes('addEventListener("offline", function () {\n      serverConfirmed = false;'));
t("v19 重連強制重新訂閱", js.includes("subscribeCloud(true)"));

/* v39 B-032：兩組獨立排序（calc/admin 本機鍵與雲端欄位、normalize 分組） */
const A = ["announcement", "feedback", "changelog-admin"];
t("v39 管理員預設序", eq(api.ADMIN_DEFAULT_ORDER, A));
t("v39 calc 本機鍵不變", api.GROUPS.calc.key === "shuaguai.menuOrder.v1");
t("v39 admin 獨立本機鍵", api.GROUPS.admin.key === "shuaguai.menuOrder.testAdmin.v1");
t("v39 雲端欄位分組", api.GROUPS.calc.cloudOrder === "testMenuOrder" &&
  api.GROUPS.admin.cloudOrder === "testAdminMenuOrder" &&
  api.GROUPS.admin.cloudAt === "testAdminMenuOrderUpdatedAt");
t("v39 admin normalize 缺漏補預設位", eq(api.normalizeGroup(["changelog-admin"], "admin"),
  ["changelog-admin", "announcement", "feedback"]));
t("v39 跨組 id 剔除（calc 混 admin）", eq(api.normalizeGroup(["announcement", "chongwu", "feedback"], "calc"),
  ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "zhuangbei"]));
t("v39 跨組 id 剔除（admin 混 calc）", eq(api.normalizeGroup(["shuaguai", "feedback", "chongwu"], "admin"),
  ["feedback", "announcement", "changelog-admin"]));
t("v39 已移除入口 id 不重現", eq(api.normalizeGroup(["return-formal", "feedback", "announcement"], "admin"),
  ["feedback", "announcement", "changelog-admin"]) &&
  eq(api.normalizeGroup(["return-formal", "chongwu"], "calc"),
  ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "zhuangbei"]));
t("v39 舊格式 {order,updatedAt} 視為 calc", eq(
  api.normalizeGroup(JSON.parse('{"order":["chongwu","shuaguai"],"updatedAt":5}').order, "calc"),
  ["chongwu", "shuaguai", "wanyaoguo", "xinghen", "zhuangbei"]));
t("v39 adminIdOfHref", api.adminIdOfHref("公告設定/") === "announcement" &&
  api.adminIdOfHref("接收的回饋/") === "feedback" &&
  api.adminIdOfHref("更新日誌管理/") === "changelog-admin" &&
  api.adminIdOfHref("../刷怪計算機/") === null);
t("v39 idOfCard data-order-id 優先且跨組拒絕",
  api.idOfCard("feedback", "公告設定/", "admin") === "feedback" &&
  api.idOfCard("feedback", "刷怪計算機/", "calc") === null &&
  api.idOfCard("return-formal", "../../", "admin") === null &&
  api.idOfCard(null, "更新日誌管理/", "admin") === "changelog-admin");
t("v39 sameOrder 分組", api.sameOrder(["feedback"], ["feedback", "announcement", "changelog-admin"], A));
t("v39 完成只寫該組欄位（merge 單組）",
  js.includes("payload[group.def.cloudOrder]") && js.includes("{ merge: true }") &&
  !js.includes("testAdminMenuOrder:") && !js.includes("adminMenuOrder"));
t("v39 把手＋上下鈕並存", js.includes("menu-order-handle") && js.includes("拖曳排序：") &&
  js.includes("上移：") && js.includes("下移："));
t("v39 touch-action 僅把手", js.includes(".menu-order-handle{touch-action:none"));
t("v39 拖曳中斷還原保留模式", js.includes("visibilitychange") && js.includes("endDrag(true)") &&
  js.includes('esc.register("menu-order-drag", 40'));
t("v39 排序模式攔截 click", js.includes("suppressClickUntil") && js.includes('closest(".menu-order-ctl")'));
t("v39 無可排序對象不顯示工具列", js.includes("if (!group) return;"));
t("v39 管理員排序僅管理員", js.includes('group.name === "admin" && !isAdmin()'));
t("v39 衝突提示完成本機取消雲端", js.includes("完成排序將以草稿為準，取消則套用雲端排序"));
t("v39 控制元件不巢狀於 a（wrapper）", js.includes("menu-order-item") && js.includes("item.appendChild(ctl)"));
const adminPage = fs.readFileSync(path.join(root, "管理員/index.html"), "utf8");
const adminCards = adminPage.slice(adminPage.indexOf('<nav class="list">'));
t("v39 管理員頁卡片序與標記", adminCards.indexOf('data-order-id="announcement"') <
  adminCards.indexOf('data-order-id="feedback"') &&
  adminCards.indexOf('data-order-id="feedback"') < adminCards.indexOf('data-order-id="changelog-admin"') &&
  (adminPage.match(/class="tool"/g) || []).length === 3);
t("v39 管理員頁無返回正式版卡片、側欄恰一處",
  (adminPage.match(/返回正式版/g) || []).length === 1 &&
  (home.match(/返回正式版/g) || []).length === 1);
t("v39 返回正式版全員可見固定位", home.includes('class="side-sep"') &&
  home.includes('<a href="../" class="sub return-formal" target="_blank" rel="noopener">返回正式版 ↗</a>') &&
  home.indexOf("return-formal") > home.indexOf('data-order-id="chongwu"') &&
  home.indexOf("return-formal") < home.indexOf(">管理員</a>"));
t("v39 首頁/管理員頁載入 custom-select 與新 cache",
  home.includes('shared/custom-select.js?v=20261223b') &&
  home.includes('shared/sidebar.js?v=20261223b') &&
  adminPage.includes('../shared/custom-select.js?v=20261223b') &&
  adminPage.includes('../shared/menu-order.js?v=20261223b') &&
  adminPage.includes('../shared/sidebar.js?v=20261223b'));
const sidebarJs = fs.readFileSync(path.join(root, "shared", "sidebar.js"), "utf8");
t("v39 sidebar 轉換冪等保底", sidebarJs.includes("return-formal") &&
  sidebarJs.includes("changelog-admin") && sidebarJs.includes('esc.register("sidebar",10'));

console.log("通過 " + pass + " / 失敗 " + fail + " / 總計 " + (pass + fail));
process.exit(fail ? 1 : 0);



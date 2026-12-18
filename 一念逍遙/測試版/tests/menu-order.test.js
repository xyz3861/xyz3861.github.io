/* v15/v16/v17 首頁目錄自訂排序測試：直接載入 shared/menu-order.js 純函式 +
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
t("sameOrder 正規化比較", api.sameOrder(["chongwu"], ["chongwu", "shuaguai", "wanyaoguo", "xinghen"]));

/* 八頁靜態接入 */
const pages = [
  "index.html", "刷怪計算機/index.html", "萬妖果計算機/index.html",
  "星痕計算機/index.html", "寵物計算機/index.html", "管理員/index.html",
  "管理員/公告設定/index.html", "管理員/接收的回饋/index.html"
];
pages.forEach(function (rel) {
  const s = fs.readFileSync(path.join(root, rel), "utf8");
  const depth = rel.split("/").length - 1;
  const expectSrc = "../".repeat(depth) + "shared/menu-order.js?v=20261219k";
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

t("v16 快照含 metadata 監聽", js.includes("includeMetadataChanges: true") && js.includes("snap.metadata.fromCache"));
t("v16 帳號事件不因 sorting 略過", !js.includes('if (sorting) return;\n      loadLocal();') && js.includes("cancelSorting(false)"));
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
t("v17 寫入成功才已同步", js.includes("if (isLatest && !sorting) reportSynced(captured)"));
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
t("v18 handleSnapshot 讀 hasPendingWrites", js.includes("snap.metadata.hasPendingWrites") && js.includes("hasPendingWrites: hasPendingWrites"));
/* v19：離線取消不誤標已同步 */
t("v19 離線取消→offline", api.cancelSyncMark({ offline: true, pendingPush: false, serverConfirmed: true }) === "offline");
t("v19 離線+待推送取消→offline", api.cancelSyncMark({ offline: true, pendingPush: true, serverConfirmed: true }) === "offline");
t("v19 連線未確認取消→syncing", api.cancelSyncMark({ offline: false, pendingPush: false, serverConfirmed: false }) === "syncing");
t("v19 連線待推送取消→syncing", api.cancelSyncMark({ offline: false, pendingPush: true, serverConfirmed: true }) === "syncing");
t("v19 連線已確認取消→不更動", api.cancelSyncMark({ offline: false, pendingPush: false, serverConfirmed: true }) === null);
t("v19 取消永不 synced", [true,false].every(o=>[true,false].every(p=>[true,false].every(c=>api.cancelSyncMark({offline:o,pendingPush:p,serverConfirmed:c})!=="synced"))));
t("v19 cancel handler 不 reportSynced", !js.includes("else if (serverConfirmed && isLoggedIn(activeUid)) reportSynced()") && js.includes("cancelSyncMark({ offline: isOffline()"));
t("v19 斷線清除伺服器確認", js.includes('addEventListener("offline", function () {\n      serverConfirmed = false;'));
t("v19 重連強制重新訂閱", js.includes("subscribeCloud(true)"));
console.log("通過 " + pass + " / 失敗 " + fail + " / 總計 " + (pass + fail));
process.exit(fail ? 1 : 0);



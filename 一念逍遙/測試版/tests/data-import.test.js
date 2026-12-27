/* 方案匯入（宇澤 2026-12-23 定案）單元測試：純邏輯＋假 Firestore 交易。
   另把各計算機頁面實際的合併規則搬來對照：匯入／還原後，目的端裝置的舊資料不得蓋回來。 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const di = require("../shared/data-import.js");
const { readPage } = require("./page-source"); /* 含 shared/calc-ui.js 展開後的版面與程式 */
let pass = 0, fail = 0;
function t(name, cond) { if (cond) pass++; else { fail++; console.log("FAIL -", name); } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (v) => JSON.parse(JSON.stringify(v));
const ADMIN = { uid: "u1", email: di.ADMIN_EMAIL, emailVerified: true };
const PLAYER = { uid: "u1", email: "p@example.com", emailVerified: true };
const NOW = 2000000;
const calc = (id) => di.CALCS.find((c) => c.id === id);
const STATE = { shuaguai: (n) => ({ version: 1, realm: "返虛", crit: n }), wanyaoguo: (n) => ({ "in-progress": String(n) }),
  xinghen: (n) => ({ "xh-attr-0": String(n) }), chongwu: (n) => ({ "pet1-cur-lv0": String(n) }), zhuangbei: (n) => ({ "cur-lv": String(n) }), libao: (n) => ({ "in-coin": String(n) }) };
const P = (id, name, n, at, c = "zhuangbei") => ({ id, name, state: STATE[c](n), updated_at: at });

/* 合併規則：由頁面原始碼抽出，不自己重寫 */
const TEST = path.join(__dirname, ".."), FORMAL = path.join(TEST, "..");
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(TEST, "shared/preset-compare.js"), "utf8"), ctx);
function cut(src, from, to) { const i = src.indexOf(from), j = src.indexOf(to, i); if (i < 0 || j < 0) throw new Error("找不到 " + from); return src.slice(i, j); }
function pageMerge(base, id) {
  const dir = { shuaguai: "刷怪", wanyaoguo: "萬妖果", xinghen: "星痕", chongwu: "寵物", zhuangbei: "裝備", libao: "禮包" }[id] + "計算機";
  const src = readPage(path.join(base, dir, "index.html"));
  if (id === "shuaguai") {
    const code = cut(src, "  function sanitizeDeletedPresets(", "  function loadDeletedPresets(") + cut(src, "  function mergePresets(", "  var state = loadInitialState");
    const fn = vm.runInContext("(function(){" + code + ";return mergePresets;})()", ctx);
    return (local, doc, f, backup) => fn(local.presets, (doc[f.presets] || []).concat(backup || []), local.deleted, doc[f.deleted] || []);
  }
  const body = "var byId = {}, dead = {};\n" + cut(src, '        [presets, remotePresets, remoteBackup, get("presetsBackup", [])]', "        panel.afterMerge(").replace('get("presetsBackup", [])', "[]");
  const fn = vm.runInContext("(function(presets,deleted,remotePresets,remoteBackup,remoteDeleted){" + body + ";return{presets:presets,deletedPresets:deleted};})", ctx);
  return (local, doc, f, backup) => fn(local.presets, local.deleted, doc[f.presets] || [], backup || [], doc[f.deleted] || []);
}

function store() {
  return { m: {}, failOn: null, getItem(k) { return k in this.m ? this.m[k] : null; },
    setItem(k, v) { if (this.failOn && this.failOn(k)) throw new Error("QuotaExceededError"); this.m[k] = String(v); } };
}
/* hooks.reruns：模擬 Firestore 重跑；hooks.lostAck：第一次其實已寫入但回應遺失 */
function fakeDb(data, hooks = {}) {
  const ref = (p) => ({ path: p, get: async () => ({ exists: p in data, data: () => clone(data[p]) }) });
  return { writes: 0, data, collection: (c) => ({ doc: (id) => ref(c + "/" + id) }),
    async runTransaction(fn) {
      for (let n = 0; ; n++) {
        const w = [];
        const res = await fn({ get: (r) => r.get(), update: (r, v) => w.push([r.path, v]),
          set: (r, v, o) => { if (!o || !o.merge) throw new Error("set 必須 merge"); w.push([r.path, v]); } });
        if (hooks.error && n === (hooks.errorAt || 0)) throw hooks.error;
        if (hooks.dropFirst && n === 0) { if (hooks.between) hooks.between(data); continue; }
        w.forEach(([p, v]) => { data[p] = Object.assign({}, data[p], clone(v)); this.writes++; });
        if (hooks.lostAck && n === 0) { if (hooks.between) hooks.between(data); continue; }
        return res;
      }
    } };
}
async function run(data, over = {}) {
  const o = Object.assign({ uid: "u1", user: ADMIN, srcEnv: "test", dstEnv: "formal", calcs: di.CALCS.map((c) => c.id), storage: store(), now: NOW }, over);
  if (!o.signature) o.signature = di.signature(di.buildPlan(data["users-test/u1"] && o.srcEnv === "test" ? data["users-test/u1"] : data["users/u1"] || {},
    (o.dstEnv === "formal" ? data["users/u1"] : data["users-test/u1"]) || {}, o.srcEnv, o.dstEnv, o.calcs, NOW));
  const db = o.db || fakeDb(data, o.hooks);
  let r = null, e = null;
  try { r = await di.executeImport(db, o); } catch (x) { e = x; }
  return { r, e, o, db, backups: () => di.readBackups(o.storage, "u1") };
}

(async () => {
  /* 開放狀態 */
  /* 正式版的匯入測試版（宇澤 2026-12-26）：兩站同一份程式、連線設定正確、每頁都掛上 */
  const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
  const mine = read(TEST, "shared/data-import.js"), theirs = read(FORMAL, "shared/data-import.js");
  t("兩站匯入程式只差目前所在的站", mine.split('  var CURRENT_ENV = "test";').length === 2 && mine.replace('  var CURRENT_ENV = "test";', '  var CURRENT_ENV = "formal";') === theirs);
  const cfg = (s, from) => vm.runInNewContext("(" + s.slice(s.indexOf("{", s.indexOf(from)), s.indexOf("}", s.indexOf(from)) + 1) + ")");
  const bridge = read(FORMAL, "shared/test-bridge.html"), back = read(TEST, "shared/formal-bridge.html");
  t("正式版的連線小頁用測試版資料庫，設定和測試版相同", eq(cfg(bridge, "initializeApp("), cfg(read(TEST, "shared/firebase-config.js"), "__FIREBASE_CONFIG =")) && cfg(bridge, "initializeApp(").projectId === "yinian-test" && !bridge.includes("yinian-765f5"));
  t("測試版的連線小頁用正式版資料庫", cfg(back, "initializeApp(").projectId === "yinian-765f5" && !back.includes("yinian-test"));
  t("兩個連線小頁除設定與說明外相同", eq(...[bridge, back].map((s) => s.slice(s.indexOf("<script>")).replace(/initializeApp\(\{[\s\S]*?\}\)/, ""))));
  const pages = (function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name === "測試版" || e.name === "shared" ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.name === "index.html" ? [path.join(d, e.name)] : []); })(FORMAL).filter((f) => read(f).includes('id="sidebar"'));
  t("正式版有側欄的 14 頁都掛上一次，並有前往測試版連結", pages.length === 14 && pages.every((f) => (read(f).match(/<script src="[^"]*shared\/data-import\.js\?v=/g) || []).length === 1 && /<a href="(\.\.\/)*測試版\/" class="sub admin-only" target="_blank" rel="noopener" hidden>/.test(read(f))));
  t("正式版側欄確認登入後會通知匯入選單", read(FORMAL, "shared/sidebar.js").includes("if(authResolved){window.__sideAuthReady=true;if(window.__dataImport)window.__dataImport.authReady();}"));
  const mem = (o) => { const m = new Map(Object.entries(o || {})); return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
  const box = mem(); di.rememberSeen(box, PLAYER); di.rememberSeen(box, Object.assign({}, PLAYER, { email: " P@Example.com " }));
  t("登入測試版會記一次信箱，不重複", box.getItem(di.SEEN_KEY) === '["p@example.com"]' && di.seenOnTest(box, "P@example.com"));
  di.rememberSeen(box, { uid: "x", email: "no@example.com", emailVerified: false }); di.rememberSeen(box, null);
  t("沒驗證的信箱與訪客不記", box.getItem(di.SEEN_KEY) === '["p@example.com"]' && !di.seenOnTest(box, "no@example.com"));
  for (let i = 0; i < 30; i++) di.rememberSeen(box, { uid: "u" + i, email: "a" + i + "@example.com", emailVerified: true });
  t("紀錄最多 20 個", JSON.parse(box.getItem(di.SEEN_KEY)).length === 20);
  t("沒有信箱、沒有儲存空間、正式版自己的紀錄都不算登入過", !di.seenOnTest(box, "") && !di.seenOnTest(box, undefined) && !di.seenOnTest(null, "p@example.com") &&
    !di.seenOnTest(mem({ "u1:shuaguai.authEmail.v1": "p@example.com", "guest:shuaguai.authEmail.v1": "p@example.com" }), "p@example.com"));
  t("本機儲存整個不能用時不出錯", di.seenOnTest({ get length() { throw new Error("x"); }, key() { throw new Error("x"); }, getItem() { throw new Error("x"); } }, "p@example.com") === false);
  /* 匯入紀錄（宇澤 2026-12-26） */
  const B = (id, at, items, from) => ({ id, at, from: from || "test", calcs: [{ id: "zhuangbei", items }] }), I = (id, name, stamp, over) => ({ id, name, stamp, over: !!over });
  t("紀錄最多 10 次，新的在前，同一次不重複", (() => { let l = []; for (let i = 1; i <= 12; i++) l = di.addLog(l, B("b" + i, i, [])); l = di.addLog(l, B("b12", 12, [])); return l.length === 10 && l[0].id === "b12" && l[9].id === "b3"; })());
  t("還原只拿掉那一次", eq(di.dropLog([B("a", 2, []), B("b", 1, [])], "a").map((b) => b.id), ["b"]));
  t("壞掉的紀錄略過", eq(di.cleanLog([null, 1, { id: "x" }, B("ok", 5, [I(1, "甲", 9), null, { id: 2 }]), Object.assign(B("m", 5, []), { from: "mars" })]), [B("ok", 5, [I(1, "甲", 9)])]) && eq(di.cleanLog("x"), []));
  t("雲端為準；剛匯入 5 分鐘內、雲端還沒讀到的先留", eq(di.mergeLog([B("a", 100, [])], [B("new", NOW - 1000, []), B("old", NOW - 400000, []), B("a", 100, [I(1, "舊", 1)])], NOW).map((b) => [b.id, b.calcs[0].items.length]), [["new", 0], ["a", 0]]));
  t("提醒只列沒看過的，同一方案只列最新一次", (() => { const u = di.unseenImports([B("a", 30, [I(1, "甲", 30)]), B("b", 20, [I(1, "甲舊", 20), I(2, "乙", 20, true)]), B("c", 10, [I(3, "丙", 10)])], 10);
    return u.total === 2 && u.at === 30 && u.times === 2 && u.from === "test" && eq(u.calcs[0].items.map((x) => [x.name, x.over]), [["甲", false], ["乙", true]]); })());
  t("全部看過就沒有提醒", di.unseenImports([B("a", 30, [I(1, "甲", 30)])], 30).total === 0 && di.unseenImports([], 0).total === 0);
  t("標記要 id 和更新時間都相同", di.importedFrom([B("a", 30, [I(1, "甲", 30)])], { id: 1, updated_at: 30 }) === "test" && !di.importedFrom([B("a", 30, [I(1, "甲", 30)])], { id: 1, updated_at: 31 }) && !di.importedFrom([B("a", 30, [I(1, "甲", 30)])], { id: 2, updated_at: 30 }) && !di.importedFrom(null, { id: 1 }) && !di.importedFrom([], null));
  t("兩站紀錄欄位不同名", eq([di.logFields("formal"), di.logFields("test")], [{ log: "importLog", seen: "importSeenAt" }, { log: "testImportLog", seen: "testImportSeenAt" }]));
  t("開放給所有已登入玩家，訪客不可", di.ACCESS_MODE === "ALL_USERS" && di.canUseImport(ADMIN) && di.canUseImport(PLAYER) && !di.canUseImport(null));
  t("僅管理員模式仍可切回", di.canUseImport(ADMIN, "ADMIN_ONLY") && !di.canUseImport(PLAYER, "ADMIN_ONLY"));
  t("管理員信箱未驗證不可用", !di.canUseImport({ uid: "u1", email: di.ADMIN_EMAIL, emailVerified: false }));
  t("全面開放：已驗證玩家可用、訪客不可", di.canUseImport(PLAYER, "ALL_USERS") && !di.canUseImport(null, "ALL_USERS") && !di.canUseImport({ uid: "x" }, "ALL_USERS"));
  t("名單模式與未知模式", di.canUseImport(PLAYER, "TEST_USERS", [PLAYER.email]) && !di.canUseImport(PLAYER, "TEST_USERS", []) && !di.canUseImport(PLAYER, "???"));

  /* 六個計算機、欄位名稱與頁面一致 */
  t("六個計算機", di.CALCS.length === 6);
  for (const c of di.CALCS) for (const [env, base] of [["formal", FORMAL], ["test", TEST]]) {
    const src = fs.readFileSync(path.join(base, c.label, "index.html"), "utf8"), f = di.fields(env, c);
    t(c.label + env + " 欄位存在於頁面", [f.presets, f.deleted, f.updatedAt].every((k) => new RegExp("\\b" + k + "\\s*:").test(src)));
  }

  /* 計畫 */
  for (const c of di.CALCS) for (const [s, d] of [["test", "formal"], ["formal", "test"]]) {
    const sf = di.fields(s, c), df = di.fields(d, c), tag = c.label + s + "→" + d + " ";
    const src = { [sf.presets]: [P(1, "甲", 9, 100, c.id), P(2, "乙", 5, 100, c.id), P(3, "丙", 7, 100, c.id)] };
    const dst = { [df.presets]: [P(11, "甲", 1, 999, c.id), P(12, "丙", 7, 50, c.id), P(13, "留", 3, 60, c.id)] };
    const plan = di.buildPlan(src, dst, s, d, [c.id], NOW)[0], by = (n) => plan.list.find((p) => p.name === n);
    t(tag + "同名覆蓋、沿用目的端編號、時間較新", by("甲").id === 11 && eq(by("甲").state, STATE[c.id](9)) && by("甲").updated_at === NOW);
    t(tag + "沒同名就新增", by("乙").id === 2 && by("乙").updated_at === NOW);
    t(tag + "內容相同不動", plan.rows.find((r) => r.name === "丙").kind === "same" && eq(by("丙"), dst[df.presets][1]));
    t(tag + "其他方案保留", eq(by("留"), dst[df.presets][2]) && plan.list.length === 4);
    t(tag + "清單標示正確", eq(plan.items.map((i) => i.type + i.name).sort(), ["add乙", "overwrite甲"]));
    /* 目的端裝置還留著舊資料，用頁面真正的合併規則同步 */
    const merge = pageMerge(d === "formal" ? FORMAL : TEST, c.id), local = { presets: clone(dst[df.presets]), deleted: [] };
    const doc = { [df.presets]: plan.list }, after = merge(local, doc, df, clone(dst[df.presets]));
    const got = after.presets.map((p) => p.name + JSON.stringify(p.state)).sort();
    t(tag + "舊裝置同步後仍是匯入結果", eq(got, plan.list.map((p) => p.name + JSON.stringify(p.state)).sort()));
    const bk = { env: d, calcs: [{ id: c.id, items: plan.items }] }, back = di.planRestore(bk, doc, NOW + 5);
    const undone = merge({ presets: clone(after.presets), deleted: clone(after.deletedPresets) }, Object.assign({}, doc, back.write), df, clone(plan.list));
    t(tag + "還原同步後回到原本方案", eq(undone.presets.map((p) => p.id + p.name + JSON.stringify(p.state)).sort(), dst[df.presets].map((p) => p.id + p.name + JSON.stringify(p.state)).sort()));
  }

  const one = (src, dst) => di.buildPlan({ testZhuangbeiPresets: src }, dst, "test", "formal", ["zhuangbei"], NOW)[0];
  let p = one([P(5, "新", 1, 1)], { zhuangbeiPresets: [P(5, "別的", 2, 1)] });
  t("編號撞到不同名方案：換新編號", p.items[0].type === "add" && p.items[0].id !== 5 && p.list.length === 2 && p.list[0].name === "別的");
  p = one([P(5, "新", 1, 1)], { zhuangbeiPresets: [], zhuangbeiDeletedPresets: [{ id: 5, at: NOW + 50 }] });
  t("目的端刪過同編號：時間要蓋過刪除紀錄", p.items[0].stamp === NOW + 51);
  p = one([P(1, "甲", 1, 1)], { zhuangbeiPresets: [P(9, "甲", 2, NOW + 100)] });
  t("目的端時間在未來：仍較新", p.items[0].stamp === NOW + 101);
  p = one([P(1, "甲", 1, 1)], { zhuangbeiPresets: [P(9, "甲", 2, 10)], zhuangbeiDeletedPresets: [{ id: 9, at: 10 }] });
  t("目的端已刪除的同名不算覆蓋", p.items[0].type === "add");
  p = one([P(1, "甲", 1, 1), P(2, "甲", 2, 5)], { zhuangbeiPresets: [P(9, "甲", 3, 10)] });
  t("來源兩個同名：最新的覆蓋、另一個新增", p.items.length === 2 && p.list.find((x) => x.id === 9).state["cur-lv"] === "2" && p.list.length === 2);
  p = di.buildPlan({ testZhuangbeiPresets: [P(1, "甲", 1, 1)], testZhuangbeiDeletedPresets: [{ id: 1, at: 1 }] }, {}, "test", "formal", ["zhuangbei"], NOW)[0];
  t("來源已刪除的方案不匯入", p.rows.length === 0 && p.items.length === 0);
  t("來源沒方案：不動", one([], { zhuangbeiPresets: [P(9, "甲", 3, 10)] }).items.length === 0);
  p = one([P(1, "甲", 1, 1)], { zhuangbeiPresets: [{ odd: true }, P(9, "乙", 3, 10)] });
  t("看不懂的項目原樣保留", eq(p.list[0], { odd: true }) && p.list.length === 3);
  let bad = null; try { one([P(1, "甲", 1, 1)], { zhuangbeiPresets: { a: 1 } }); } catch (e) { bad = e; }
  t("目的端格式不對就停止", bad && bad.code === "bad-data");
  const blank = { id: 1, name: "甲", state: { "cur-lv": "", "cur-star": "0" }, updated_at: 5 };
  p = one([blank], { zhuangbeiPresets: [P(9, "甲", 3, 1)] });
  t("空白方案不覆蓋有內容的", p.items.length === 0 && p.rows[0].kind === "keep" && p.rows[0].blank);
  p = one([blank], { zhuangbeiPresets: [P(9, "乙", 3, 1)] });
  t("空白方案沒有同名：照樣新增", p.items.length === 1 && p.items[0].type === "add" && p.rows[0].blank && p.list.length === 2);
  p = one([blank], { zhuangbeiPresets: [{ id: 9, name: "甲", state: { "cur-lv": "" }, updated_at: 1 }] });
  t("兩邊都空白但內容不同：可覆蓋", p.items.length === 1 && p.items[0].type === "overwrite");
  /* 單獨勾選方案 */
  const K = di.presetKey, picksOf = (...a) => ({ zhuangbei: a.map(K) });
  const src3 = [P(1, "甲", 9, 30), P(2, "乙", 5, 20), P(3, "丙", 6, 10)], dst3 = { zhuangbeiPresets: [P(11, "甲", 1, 1), P(12, "丙", 2, 1)] };
  const sel = (picks, s = src3, d = dst3) => di.buildPlan({ testZhuangbeiPresets: s }, d, "test", "formal", ["zhuangbei"], NOW, null, picks)[0];
  p = sel(picksOf(src3[0]));
  t("只選一個：只動那一個", eq(p.items.map((i) => i.name), ["甲"]) && p.list.length === 2 && eq(p.list[1], dst3.zhuangbeiPresets[1]));
  t("沒選的仍列在清單", eq(p.rows.map((r) => r.name + r.kind), ["甲overwrite", "乙add", "丙overwrite"]));
  t("一個都沒選：什麼都不動", sel(picksOf()).items.length === 0 && eq(sel(picksOf()).list, dst3.zhuangbeiPresets));
  t("選了不能匯入的方案也不會寫", sel(picksOf(P(1, "甲", 1, 1)), [P(1, "甲", 1, 30)]).items.length === 0);
  const twin = [P(1, "甲", 9, 30), P(2, "甲", 5, 20)];
  p = sel(picksOf(twin[1]), twin);
  t("來源兩個同名只選較舊的：與畫面顯示一致為新增，不改成覆蓋", eq(p.rows.map((r) => r.kind), ["overwrite", "add"]) && p.items.length === 1 && p.items[0].type === "add" && eq(p.list[0], dst3.zhuangbeiPresets[0]));
  t("0 以外的數字不算空白", !di.isBlankPreset(calc("zhuangbei"), P(1, "a", 1, 1)));
  t("刷怪空白判斷看面板數字", di.isBlankPreset(calc("shuaguai"), { state: { realm: "煉氣", crit: null } }) && !di.isBlankPreset(calc("shuaguai"), { state: { crit: 5 } }));
  const G = (o) => di.isBlankPreset(calc("libao"), { state: Object.assign({ "in-coin": "", "td-free": "7", "td-a1": "0", "st-zhu": "4", "st-kunmo": "0", "sp-AI2-0": "1", "sp-R74-0": "", "pr-3": "" }, o) });
  t("禮包計算機和預設一樣才算空白；改成 0 也算填過", G({}) && !G({ "in-coin": "68000" }) && !G({ "td-free": "0" }) && !G({ "td-a1": "2" }) && !G({ "st-zhu": "0" }) && !G({ "pr-3": "0" }) && !G({ "sp-AI2-0": "k" }) && !G({ "sp-R74-0": "0" }) && !G({ "ps-more": "[]" }));
  t("各計算機未填的方案算空白", di.isBlankPreset(calc("chongwu"), { state: { a: "無寵物", b: "未啟動", c: "維持原狀", d: "" } }) &&
    di.isBlankPreset(calc("xinghen"), { state: { a: "零星", b: "" } }) && di.isBlankPreset(calc("wanyaoguo"), { state: { a: "化神", b: "前期", c: "是", d: "0", e: "白", f: "否" } }) &&
    !di.isBlankPreset(calc("wanyaoguo"), { state: { a: "合體" } }));

  /* 執行 */
  const seed = () => ({
    "users-test/u1": { testZhuangbeiPresets: [P(1, "甲", 9, 1), P(2, "乙", 5, 1)], testPresets: [P(3, "刷", 8, 1, "shuaguai")], testZhuangbeiSettings: { "cur-lv": "77" } },
    "users/u1": { zhuangbeiPresets: [P(11, "甲", 1, 1)], zhuangbeiSettings: { "cur-lv": "33" }, zhuangbeiUpdatedAt: 500, zhuangbeiDeviceId: "d", presets: [], settings: { crit: 1 }, updatedAt: NOW + 7, deviceId: "d", menuOrder: ["x"], changelogReadSeq: 4 } });
  let d = seed(), x = await run(d);
  const u = d["users/u1"];
  t("匯入成功、寫入一次", x.r && !x.r.noop && x.db.writes === 1 && u.zhuangbeiPresets.length === 2 && u.presets.length === 1);
  t("不動填寫中的數字與其他欄位", eq(u.zhuangbeiSettings, { "cur-lv": "33" }) && eq(u.settings, { crit: 1 }) && eq(u.menuOrder, ["x"]) && u.changelogReadSeq === 4 && u.deviceId === "d");
  t("只有刷怪更新時間，且比原本新", u.updatedAt === NOW + 8 && u.zhuangbeiUpdatedAt === 500);
  t("來源完全沒動", eq(d["users-test/u1"], seed()["users-test/u1"]));
  t("備份完成、只記被動到的方案", x.backups().length === 1 && x.backups()[0].status === "done" && x.backups()[0].calcs.length === 2);
  let rr = await di.executeRestore(x.db, { uid: "u1", user: ADMIN, backupId: x.backups()[0].id, storage: x.o.storage, now: NOW + 100 });
  t("還原成功", rr.restored.length === 3 && !rr.skipped.length && u !== d["users/u1"] && eq(d["users/u1"].zhuangbeiPresets, [Object.assign(P(11, "甲", 1, 1), { updated_at: NOW + 100 })]) && d["users/u1"].presets.length === 0);
  t("還原新增的方案留刪除紀錄", eq(d["users/u1"].zhuangbeiDeletedPresets, [{ id: 2, at: NOW + 100 }]));
  t("還原不動設定、標記已還原", eq(d["users/u1"].zhuangbeiSettings, { "cur-lv": "33" }) && x.backups()[0].status === "restored");
  rr = await di.executeRestore(x.db, { uid: "u1", user: ADMIN, backupId: x.backups()[0].id, storage: x.o.storage, now: NOW + 200 });
  t("重複還原不會再改", rr.restored.length === 0 && rr.skipped.length === 3 && x.db.writes === 2);

  d = seed(); x = await run(d, { calcs: ["zhuangbei"] });
  t("沒勾選的計算機不動", d["users/u1"].presets.length === 0 && d["users/u1"].updatedAt === NOW + 7);
  d["users/u1"].zhuangbeiPresets.find((q) => q.name === "甲").updated_at += 1;
  rr = await di.executeRestore(x.db, { uid: "u1", user: ADMIN, backupId: x.backups()[0].id, storage: x.o.storage, now: NOW + 100 });
  t("匯入後改過的方案不還原", rr.restored.length === 1 && rr.skipped.length === 1 && d["users/u1"].zhuangbeiPresets[0].state["cur-lv"] === "9");
  x = await run(d, { calcs: ["zhuangbei"], storage: x.o.storage, now: NOW + 300 });
  x = await run(d, { calcs: ["zhuangbei"], storage: x.o.storage, now: NOW + 400 });
  t("再匯入一次：無變更不寫入、不多存備份", x.r.noop && x.db.writes === 0);

  d = { "users-test/u1": { testZhuangbeiPresets: [P(1, "甲", 9, 1)] } }; x = await run(d);
  t("目的端還沒有文件也能匯入", x.r && d["users/u1"].zhuangbeiPresets.length === 1 && eq(Object.keys(d["users/u1"]).sort(), ["importLog", "zhuangbeiPresets"]));
  t("匯入紀錄：編號、時間、從哪來、哪些方案都對", eq(d["users/u1"].importLog, [{ id: x.r.backupId, at: NOW, from: "test", calcs: [{ id: "zhuangbei", items: [{ id: d["users/u1"].zhuangbeiPresets[0].id, name: "甲", stamp: d["users/u1"].zhuangbeiPresets[0].updated_at, over: false }] }] }]) && di.importedFrom(d["users/u1"].importLog, d["users/u1"].zhuangbeiPresets[0]) === "test");
  const undo = await di.executeRestore(x.db, { uid: "u1", user: ADMIN, backupId: x.r.backupId, storage: x.o.storage, now: NOW + 9 });
  t("還原後紀錄一起拿掉", undo.restored.length === 1 && eq(d["users/u1"].importLog, []));

  d = seed(); const only = { zhuangbei: [di.presetKey(P(2, "乙", 5, 1))] };
  const sig = () => di.signature(di.buildPlan(d["users-test/u1"], d["users/u1"], "test", "formal", ["zhuangbei"], NOW, null, only));
  x = await run(d, { calcs: ["zhuangbei"], picks: only, signature: sig() });
  t("執行時只寫勾選的方案、備份也只記它", eq(d["users/u1"].zhuangbeiPresets.map((q) => q.name + q.state["cur-lv"]), ["甲1", "乙5"]) && x.backups()[0].calcs[0].items.length === 1);
  d = seed(); const s0 = sig(); d["users-test/u1"].testZhuangbeiPresets.pop();
  x = await run(d, { calcs: ["zhuangbei"], picks: only, signature: s0 });
  t("勾選的方案在確認期間被刪掉：停止", x.e && x.e.code === "changed" && x.db.writes === 0);
  d = seed(); x = await run(d, { signature: "舊畫面" });
  t("確認期間資料變了：停止", x.e && x.e.code === "changed" && x.db.writes === 0 && x.backups().length === 0);
  let s1 = di.signature(di.buildPlan(seed()["users-test/u1"], seed()["users/u1"], "test", "formal", ["zhuangbei"], NOW));
  const alt = seed(); alt["users/u1"].zhuangbeiPresets[0].state["cur-lv"] = "2";
  t("目的端內容改了，簽章就不同", s1 !== di.signature(di.buildPlan(alt["users-test/u1"], alt["users/u1"], "test", "formal", ["zhuangbei"], NOW)));

  const full = store(); full.failOn = () => true; d = seed(); x = await run(d, { storage: full });
  t("備份存不進去：不寫入", x.e && x.e.code === "backup-failed" && x.db.writes === 0);
  x = await run(seed(), { storage: null });
  t("沒有本機儲存：不寫入", x.e && x.e.code === "backup-failed" && x.db.writes === 0);
  const broken = store(); broken.m[di.backupKey("u1")] = "{壞"; x = await run(seed(), { storage: broken });
  t("備份紀錄損毀：原內容另存、照常匯入", x.r && broken.m[di.backupKey("u1") + ".broken"] === "{壞" && x.backups().length === 1);
  const many = store(); many.m[di.backupKey("u1")] = JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ id: "o" + i })));
  x = await run(seed(), { storage: many });
  t("備份最多十筆、新的在前", x.backups().length === di.MAX_BACKUPS && x.backups()[0].status === "done" && x.backups()[9].id === "o8");

  d = seed(); x = await run(d, { hooks: { lostAck: true } });
  t("寫入成功但回應遺失、自動重跑：算成功且備份還在", x.r && !x.r.noop && x.db.writes === 1 && x.backups()[0].status === "done");
  d = seed(); x = await run(d, { hooks: { dropFirst: true } });
  t("第一次沒寫入、重跑：只寫一次", x.r && x.db.writes === 1 && x.backups().length === 1 && d["users/u1"].zhuangbeiPresets.length === 2);
  d = seed(); x = await run(d, { hooks: { lostAck: true, between: (z) => { z["users/u1"].zhuangbeiPresets[0].updated_at++; } } });
  t("寫入後又被改、再重跑：停止但備份保留", x.e && x.e.code === "changed" && x.backups().length === 1);
  const err = (code) => Object.assign(new Error(code), { code });
  x = await run(seed(), { hooks: { dropFirst: true, errorAt: 1, error: err("permission-denied") } });
  t("重跑過才被拒：前一次可能已寫入，備份保留", x.e && x.backups().length === 1);
  x = await run(seed(), { hooks: { error: err("permission-denied") } });
  t("伺服器明確拒絕：移除沒用的備份", x.e && x.backups().length === 0);
  d = seed(); x = await run(d, { hooks: { error: err("unavailable") } });
  t("結果未明：備份保留為未確認", x.e && x.backups().length === 1 && x.backups()[0].status === "pending");
  const db3 = fakeDb(d);
  rr = await di.executeRestore(db3, { uid: "u1", user: ADMIN, backupId: x.backups()[0].id, storage: x.o.storage, now: NOW + 9 });
  t("沒真的寫入時按還原：什麼都不改", rr.restored.length === 0 && db3.writes === 0 && eq(d, seed()));
  d = seed(); x = await run(d); const db2 = fakeDb(d, { lostAck: true });
  rr = await di.executeRestore(db2, { uid: "u1", user: ADMIN, backupId: x.backups()[0].id, storage: x.o.storage, now: NOW + 9 });
  t("還原回應遺失、自動重跑：仍回報成功", rr.restored.length === 3 && db2.writes === 1);

  const UNVERIFIED = Object.assign({}, PLAYER, { emailVerified: false });
  d = seed(); x = await run(d, { user: PLAYER });
  t("一般玩家可以匯入自己的方案", x.r && !x.r.noop && d["users/u1"].zhuangbeiPresets.length === 2);
  x = await run(seed(), { user: null });
  t("訪客直接呼叫匯入被拒", x.e && x.e.code === "access-denied" && x.db.writes === 0);
  x = await run(seed(), { user: UNVERIFIED });
  t("信箱未驗證直接呼叫匯入被拒", x.e && x.e.code === "access-denied" && x.db.writes === 0);
  x = await run(seed(), { user: Object.assign({}, ADMIN, { uid: "u2" }) });
  t("帳號不一致被拒", x.e && x.e.code === "access-denied");
  let re = null; try { await di.executeRestore(fakeDb(seed()), { uid: "u1", user: UNVERIFIED, backupId: "b", storage: store() }); } catch (e) { re = e; }
  t("信箱未驗證直接呼叫還原被拒", re && re.code === "access-denied");
  re = null; try { await di.executeRestore(fakeDb(seed()), { uid: "u1", user: ADMIN, backupId: "b", storage: store() }); } catch (e) { re = e; }
  t("找不到備份", re && re.code === "backup-missing");

  console.log(`data-import：${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

/* 更新日誌離線測試：資料檔規則、版號與圖鑑、紅點/通知判定、已讀雲端、帳號世代守衛。
   不連 Firebase、無憑證；FakeDb 只模擬 users 文件的 get/set。 */
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const api = require(path.join(root, "shared", "changelog.js"));

let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; } else { fail++; console.log("FAIL:", name); } }
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

/* ---------- FakeDb ---------- */
function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
class FakeDb {
  constructor() { this.data = new Map(); }
  seed(p, v) { this.data.set(p, clone(v)); }
  get(p) { return clone(this.data.get(p)); }
  has(p) { return this.data.has(p); }
  snap(p) {
    const db = this;
    return { id: p.split("/").pop(), exists: db.data.has(p),
      data: () => clone(db.data.get(p)), ref: db.ref(p) };
  }
  ref(p) {
    const db = this;
    return {
      id: p.split("/").pop(), path: p,
      get: async () => db.snap(p),
      set: async (v, opts) => {
        if (db.failNextSet) { const e = db.failNextSet; db.failNextSet = null; throw e; }
        db.data.set(p, opts && opts.merge ? Object.assign({}, db.data.get(p), clone(v)) : clone(v));
      }
    };
  }
  collection(name) { return { doc: (id) => this.ref(name + "/" + id) }; }
}

(async () => {
  /* ---------- 分類 ---------- */
  t("分組順序/空隱藏/同類原順序/歷史相容", (() => {
    const g = api.groupItems([
      { category: "修正", text: "修1" }, { category: "新增", text: "新1" },
      { category: "優化", text: "優1" }, { category: "修正", text: "修2" },
      { category: "舊分類", text: "舊1" }]);
    return eq(g.map(x => x.category), ["新增", "優化", "修正", "其他"]) &&
      eq(g[2].items.map(x => x.text), ["修1", "修2"]) &&
      eq(g[3].items.map(x => x.text), ["舊1"]);
  })());
  t("長分類名相容舊值", eq(["新增功能", "⚠️ 注意事項", "功能"].map(api.normalizeCategory), ["新增", "其他", null]));
  t("顯示標籤五分類", eq(Object.values(api.CATEGORY_LABELS),
    ["🟢 新增", "🔵 調整", "🟣 優化", "🟠 修正", "⚪ 其他"]));
  /* ---------- 紅點/彈窗判定（23.4） ---------- */
  const meta3 = { latestSeq: 3, latestVersion: "v3", latestPopup: true };
  t("首次 popup=true 只彈最新", eq(api.decideUnread(meta3, 0, false),
    { unread: true, popup: true, firstUse: true, advanceTo: null }));
  t("首次 popup=false 不彈不亮並推進基準",
    api.decideUnread({ ...meta3, latestPopup: false }, 0, false).advanceTo === 3 &&
    !api.decideUnread({ ...meta3, latestPopup: false }, 0, false).unread);
  t("popup=false 未讀亮紅點不彈窗", (() => { const d = api.decideUnread({ ...meta3, latestPopup: false }, 2, true);
    return d.unread && !d.popup; })());
  t("已讀最新無紅點", !api.decideUnread(meta3, 3, true).unread);
  t("刪最新後 readSeq>latestSeq 不誤彈無永久紅點", (() => {
    const d = api.decideUnread({ ...meta3, latestSeq: 2, latestPopup: true }, 3, true);
    return !d.unread && !d.popup; })());
  t("全刪 latestSeq=0 無紅點無彈窗", !api.decideUnread({ ...meta3, latestSeq: 0 }, 0, true).unread);
  t("meta 缺失不彈不亮", !api.decideUnread(null, 0, false).popup);
  t("已讀合併取 max 不倒退", api.mergeReadSeq(5, 2) === 5 && api.mergeReadSeq(2, 5) === 5 && api.mergeReadSeq(null, 3) === 3);
  t("焦點同步 60 秒節流", !api.shouldSync(1000, 30000, false) && api.shouldSync(1000, 61000, false) && api.shouldSync(1000, 2000, true));
  /* ---------- 已讀雲端（防倒退/merge 保留其他欄位） ---------- */
  {
    const db = new FakeDb();
    db.seed("users-test/u1", { testPresets: [{ id: "p1" }], changelogReadSeq: 5 });
    t("舊值寫入不倒退", await api.markReadCloud(db, "u1", 3) === 5 && db.get("users-test/u1").changelogReadSeq === 5);
    t("推進 merge 保留方案欄位", await api.markReadCloud(db, "u1", 7) === 7 &&
      eq(db.get("users-test/u1").testPresets, [{ id: "p1" }]));
    t("新使用者建立已讀文件", await api.markReadCloud(db, "u2", 2) === 2 && db.get("users-test/u2").changelogReadSeq === 2);
    t("讀雲端已讀", await api.readCloudSeq(db, "u1") === 7 && await api.readCloudSeq(db, "nobody") === null);
    /* 競態被 Rules 拒：重讀取 max 不報錯 */
    db.seed("users-test/u3", { changelogReadSeq: 9 });
    const origRef = db.ref.bind(db);
    db.ref = (p) => { const r = origRef(p);
      if (p === "users-test/u3") { const g = r.get; let first = true;
        r.get = async () => { if (first) { first = false;
          return { exists: true, data: () => ({ changelogReadSeq: 1 }) }; } return g(); }; }
      return r; };
    db.failNextSet = Object.assign(new Error("denied"), { code: "permission-denied" });
    t("已讀寫入被拒後重讀取 max", await api.markReadCloud(db, "u3", 4) === 9);
  }

  /* ---------- 帳號世代守衛 ---------- */
  {
    const g = typeof api.createSessionGuard === "function" ? api.createSessionGuard() : null;
    const tokA = g && g.begin("userA");
    t("世代守衛：目前帳號 token 有效", !!g && g.isCurrent(tokA) && g.current().uid === "userA");
    const tokB = g && g.switchTo("userB");
    t("世代守衛：A→B 後舊 token 失效、新 token 有效",
      !!g && !g.isCurrent(tokA) && g.isCurrent(tokB) && tokB.generation > tokA.generation);
    const tokGuest = g && g.switchTo(null);
    t("世代守衛：登出後 B token 失效",
      !!g && !g.isCurrent(tokB) && g.isCurrent(tokGuest) && g.current().uid === null);
    const tokA2 = g && g.switchTo("userA");
    t("世代守衛：訪客→登入舊 token 不復活",
      !!g && !g.isCurrent(tokGuest) && !g.isCurrent(tokA) && g.isCurrent(tokA2));
  }

  /* ---------- 後台已拆除：不得殘留寫入日誌的程式與入口 ---------- */
  const js = fs.readFileSync(path.join(root, "shared", "changelog.js"), "utf8");
  t("不再讀寫任何日誌集合", ["changelog-test", "changelog-meta", "changelog-drafts", "runTransaction",
    "serverTimestamp", ".delete(", ".orderBy("].every((x) => !js.includes(x)));
  t("雲端只碰 users 文件的已讀欄位", (js.match(/\.collection\(/g) || []).length === 1 &&
    (js.match(/\.set\(/g) || []).length === 1 && js.includes("ref.set({ changelogReadSeq: seq }, { merge: true })"));
  t("無管理員寫入介面", ["publishEntry", "saveDraft", "parsePaste", "validateInput", "admin:"].every((x) => !js.includes(x)));
  t("後台頁與全站入口已移除", !fs.existsSync(path.join(root, "管理員", "更新日誌管理")) &&
    (function walk(d) {
      return fs.readdirSync(d, { withFileTypes: true }).every((e) => {
        if (e.name === "tests" || e.name === "node_modules") return true;
        const f = path.join(d, e.name);
        if (e.isDirectory()) return walk(f);
        return !/\.(html|js)$/.test(e.name) || !/changelog-admin|更新日誌管理/.test(fs.readFileSync(f, "utf8"));
      });
    })(root));
  t("環境設定隔離", eq(api.CONFIG, { env: "test", channels: ["test", "formal"], usersCollection: "users-test",
    readKey: "changelogRead:test", seenKey: "changelogPopupSeen:test", focusThrottleMs: 60000 }));
  t("不用 onSnapshot 常駐監聽", !js.includes(".onSnapshot("));
  t("提供 mountSidebarEntry", js.includes("mountSidebarEntry") && js.includes("window.Changelog"));
  t("紅點無數字", js.includes("changelog-dot") && !/dot\.textContent/.test(js));
  t("身分未確認前不判定", js.includes("if (!state.authKnown || !f) return Promise.resolve();"));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "tests", "package.json"), "utf8"));
  t("Playwright 清單含 changelog.spec.js",
    ["test:ui", "test:ui:chromium", "test:ui:firefox", "test:ui:webkit"]
      .every((k) => pkg.scripts[k].includes("changelog.spec.js")));

  /* ---------- 日誌資料檔規則（後台原本的欄位檢查改在這裡把關） ---------- */
  const histData = require(path.join(root, "shared", "changelog-history-data.js"));
  const len = (x) => Array.from(String(x)).length;
  const KEYS = ["env", "version", "seq", "popup", "newVersion", "date", "title", "items", "source", "publicHidden"];
  const badEntries = histData.filter((e) => !(["test", "formal"].includes(e.env) &&
    Object.keys(e).every((k) => KEYS.includes(k)) &&
    len(e.version) >= 1 && len(e.version) <= 20 && len(e.title) >= 1 && len(e.title) <= 100 &&
    (e.date === "" || /^\d{4}-\d{2}-\d{2}$/.test(e.date)) &&
    (e.popup === undefined || typeof e.popup === "boolean") &&
    Array.isArray(e.items) && e.items.length >= 1 && e.items.length <= 20 &&
    e.items.every((i) => eq(Object.keys(i), ["category", "text"]) && api.CATEGORIES.includes(i.category) &&
      len(i.text) >= 1 && len(i.text) <= 200)));
  if (badEntries.length) console.log("  格式不符：", badEntries.map((e) => e.env + " " + e.version).join("、"));
  t("每筆欄位、分類、字數與日期合法", badEntries.length === 0);
  t("同環境版本不重複（含新舊號別名）", new Set(histData.map(api.historyKey)).size === histData.length);
  for (const env of ["test", "formal"]) {
    const seqs = histData.filter((e) => e.env === env && e.seq !== undefined);
    const byVer = seqs.slice().sort((a, b) => api.compareVersion(api.displayVersion(b), api.displayVersion(a)));
    t(env + " seq 由 1 連號且與版本先後一致", seqs.length > 0 && eq(byVer.map((e) => e.seq), byVer.map((_, i) => i + 1)));
    const newest = api.prepareHistory(histData).find((e) => e.env === env && !e.publicHidden);
    const meta = api.latestMeta(histData, env);
    t(env + " 最新公開版有 seq 並作為紅點依據", !!meta && meta.latestVersion === api.displayVersion(newest) &&
      meta.entry.seq === newest.seq);
  }
  t("既有 seq 不得改動（玩家已讀依此判定）", eq(histData.filter((e) => e.seq !== undefined && e.env === "test" && e.seq <= 48)
    .map((e) => [e.newVersion, e.seq]), [["v5.0.0", 1], ["v5.1.0", 2], ["v5.1.1", 3], ["v5.2.0", 4], ["v5.2.1", 5], ["v5.3.0", 6], ["v5.3.1", 7], ["v5.3.2", 8], ["v5.3.3", 9], ["v5.4.0", 10], ["v5.5.0", 11], ["v5.5.1", 12], ["v5.6.0", 13], ["v5.7.0", 14], ["v5.8.0", 15], ["v5.8.1", 16], ["v5.8.2", 17], ["v5.9.0", 18], ["v5.9.1", 19], ["v5.10.0", 20], ["v5.11.0", 21], ["v5.11.1", 22], ["v5.11.2", 23], ["v5.12.0", 24], ["v5.12.1", 25], ["v5.13.0", 26], ["v5.14.0", 27], ["v5.14.1", 28], ["v5.14.2", 29], ["v5.14.3", 30], ["v5.14.4", 31], ["v5.14.5", 32], ["v5.15.0", 33], ["v5.15.1", 34], ["v5.15.2", 35], ["v5.16.0", 36], ["v5.16.1", 37], ["v5.17.0", 38], ["v5.17.1", 39], ["v5.17.2", 40], ["v5.18.0", 41], ["v5.19.0", 42], ["v5.19.1", 43], ["v5.19.2", 44], ["v5.20.0", 45], ["v5.20.1", 46], ["v5.21.0", 47], ["v5.21.1", 48]]));
  t("最新版判定略過隱藏、無 seq 與其他環境", (() => {
    const mk = (env, version, seq, x) => Object.assign({ env, version, seq, title: "t", items: [] }, x);
    const m = api.latestMeta([mk("test", "v5.0.0", 1, { popup: true }), mk("test", "v5.0.1", 2, { publicHidden: true }),
      mk("test", "v5.0.2"), mk("formal", "v3.0.0", 9)], "test");
    return m.latestSeq === 1 && m.latestPopup === true && api.latestMeta([], "test") === null;
  })());

  /* ---------- 版號、圖鑑與搜尋 ---------- */
  const hist = api.prepareHistory(histData);
  t("整理不改動原始資料", histData.every((e) => !("legacyVersion" in e)) && hist.length === histData.length);
  const testVers = hist.filter((e) => e.env === "test").map((e) => e.version);
  t("歷史含 v1 至 v5.21.2 且最新在前", testVers.includes("v1") && testVers.includes("v37") &&
    testVers.includes("v39") && testVers[0] === "v5.21.2" && testVers.includes("v5.21.1") && testVers.includes("v5.21.0") && testVers.includes("v5.20.1") && testVers.includes("v5.20.0") && testVers.includes("v5.19.2") && testVers.includes("v5.19.1") && testVers.includes("v5.19.0") && testVers.includes("v5.18.0") && testVers.includes("v5.17.2") && testVers.includes("v5.17.1") && testVers.includes("v5.17.0") && testVers.includes("v5.16.1") && testVers.includes("v5.16.0") && testVers.includes("v5.15.2") && testVers.includes("v5.15.1") && testVers.includes("v5.15.0") && testVers.includes("v5.14.5") && testVers.includes("v5.14.4") && testVers.includes("v5.14.3") && testVers.includes("v5.14.2") && testVers.includes("v5.14.1") && testVers.includes("v5.14.0") && testVers.includes("v5.13.0") && testVers.includes("v5.12.1") && testVers.includes("v5.12.0") && testVers.includes("v5.11.2") && testVers.includes("v5.11.1") && testVers.includes("v5.11.0") && testVers.includes("v5.10.0") && testVers.includes("v5.9.1") && testVers.includes("v5.9.0") && testVers.includes("v5.8.2") && testVers.includes("v5.8.1") && testVers.includes("v5.8.0") && testVers.includes("v5.7.0") && testVers.includes("v5.6.0") && testVers.includes("v5.5.1") && testVers.includes("v5.5.0") && testVers.includes("v5.4.0") && testVers.includes("v5.3.3") && testVers.includes("v5.3.2") && testVers.includes("v5.3.1") && testVers.includes("v5.3.0") && testVers.includes("v5.2.1") && testVers.includes("v5.2.0") && testVers.includes("v5.1.1"));
  t("歷史新到舊含小版本", api.compareVersion("v39.1.0", "v39") < 0 &&
    api.compareVersion("v9", "v10") > 0 && api.compareVersion("v39", "v39.1.0") > 0);
  t("版本別名同環境視為同版、不同環境分開", api.historyKey({ env: "test", version: "v39.1.0" }) === api.historyKey({ env: "test", version: "v5.1.0" }) &&
    api.historyKey({ env: "test", version: "v39" }) !== api.historyKey({ env: "formal", version: "v39" }));
  t("歷史搜尋只認新版號與關鍵字", api.searchHistory(hist, "v20", "test").length === 0 &&
    api.searchHistory(hist, "v2.7.0", "test").length === 1 &&
    api.searchHistory(hist, "寵物", "test").length >= 1 &&
    api.searchHistory(hist, "v39.1.0", "formal").length === 0);
  t("公開搜尋移除原版號且正式測試隔離", api.searchHistory(hist, "v38", "formal").length === 0 &&
    api.searchHistory(hist, "v3.0.0", "formal").length === 1 &&
    api.searchHistory(hist, "v39.1", "test").length === 0 &&
    api.searchHistory(hist, "v5.1.0", "test").length === 1 &&
    api.searchHistory(hist, "v5.1.0", "formal").length === 0);
  t("永久入口在匯入下面、管理員上面，且版本標籤可點", js.includes('host.querySelector(\'a.admin-only:not([href$="測試版/"])\')') && js.includes("host.insertBefore(a, next)") &&
    js.includes("__changelogBound") && js.includes("查看更新日誌"));
  const groups = api.groupMainVersions(hist, "test");
  t("主版本圖鑑最新置頂：測試 v5→v1、正式 v3→v1", eq(groups.map((g) => g.id), ["v5", "v4", "v3", "v2", "v1"]) &&
    eq(api.groupMainVersions(hist, "formal").map((g) => g.id), ["v3", "v2", "v1"]));
  t("子版本歸主版本", api.mainVersionOf({ version: "v39.1.0" }) === "v5" &&
    api.mainVersionOf({ env: "formal", version: "v38" }) === "v3" &&
    api.mainVersionOf({ env: "test", version: "v7" }) === "v1" &&
    api.mainVersionOf({ env: "formal", version: "初版" }) === "v1" &&
    groups[0].entries.some((e) => e.version === "v39.1"));
  t("五主版本玩家文案與公開筆數47/3/47/14/8", (() => {
    const all = api.groupMainVersions(hist);
    const want = { v5: ["寵物養成與跨版本匯入", 47], v4: ["問題回報可以接著聊", 3],
      v3: ["追蹤我的回報", 47], v2: ["常用工具排前面", 14], v1: ["從刷怪到四大計算機", 8] };
    return all.length === 5 && all.every((g) => want[g.id] && g.name === want[g.id][0] &&
      g.entries.length === want[g.id][1] && g.summary.length > 0);
  })());
  t("130筆定案新編號映射與錨點", histData.length === 130 &&
    histData.every((e) => e.newVersion === api.mappedVersion(e.env, e.version)) &&
    api.mappedVersion("formal", "v38") === "v3.0.0" &&
    api.mappedVersion("formal", "v16") === "v2.1.0" &&
    api.mappedVersion("formal", "v19") === "v2.1.1" &&
    api.mappedVersion("test", "v39.1") === "v5.1.0" &&
    api.mappedVersion("test", "v10") === "v2.2.0" &&
    api.mappedVersion("test", "v11") === "v2.2.1" &&
    api.mappedVersion("test", "v18") === "v2.6.1" &&
    api.mappedVersion("test", "v29") === "v3.4.1" &&
    api.mappedVersion("test", "v35") === "v4.0.1");
  t("圖鑑環境標示只計當前環境", (() => {
    const f = api.groupMainVersions(hist, "formal");
    const fv2 = f.find((g) => g.id === "v2"), tv2 = groups.find((g) => g.id === "v2");
    const tv3 = groups.find((g) => g.id === "v3"), fv3 = f.find((g) => g.id === "v3");
    return fv2.badge === "正式版 v2.0.0–v2.1.1" && fv2.entries.length === 3 &&
      fv2.entries.every((e) => e.env === "formal") &&
      tv2.badge === "測試版 v2.1.0–v2.7.1" && tv2.entries.length === 11 &&
      tv3.badge.startsWith("測試版 ") && fv3.badge === "正式版 v3.0.0–v3.18.2" &&
      fv3.name === "裝備、禮包、寵物與問題回報" && tv3.name === "追蹤我的回報";
  })());
  t("初版保留日期未知", (() => {
    const e = histData.find((x) => x.env === "formal" && x.version === "初版");
    return e && e.date === "" && e.title === "計算機小站建立" && js.includes('"日期未知"');
  })());
  t("130筆玩家視角119公開11隱藏無管理員工程詞", (() => {
    const vis = histData.filter((e) => !e.publicHidden);
    const banned = ["管理員", "原 v", "Rules", "Emulator", "私人備註", "commit", "menuOrder", "users-test", "feedback-test", "shared/", "tests/"];
    return histData.length === 130 && vis.length === 119 && api.searchHistory(hist, "").length === 119 &&
      vis.every((e) => banned.every((b) => !(e.title + e.items.map((i) => i.text).join(" ")).includes(b))) &&
      !js.includes("（原 ");
  })());
  t("drawDetail成功渲染後才寫已讀失敗保留未讀", (() => {
    const seg = js.slice(js.indexOf("function drawDetail"), js.indexOf("function draw()"));
    return seg.indexOf("renderEntry(inner, en)") < seg.indexOf("advanceRead(state.detailSeq)") &&
      seg.includes("渲染失敗：不切換畫面、不寫已讀") && seg.includes("未讀狀態保留");
  })());
  t("圖鑑時間軸視覺", js.includes(".cl-card-grid::before") && js.includes(".cl-card::before"));

  /* ---------- 頻道頁實體目錄：每個公開主版本都要有頁面，否則通知會連到 404 ---------- */
  function channelPages(base, dirs, cache) {
    return dirs.every((d) => {
      const f = path.join(base, "更新日誌", d, "index.html");
      if (!fs.existsSync(f)) return false;
      const h = fs.readFileSync(f, "utf8");
      return h.includes('id="changelog-channel"') && h.includes('rel="canonical"') &&
        !/http-equiv="refresh"|location\.replace|location\.href\s*=\s*["'][^"']*\?env=/.test(h) &&
        h.includes("shared/changelog.js?v=" + cache);
    });
  }
  t("測試版頻道頁實體目錄齊全", channelPages(root, ["", "正式版"]
    .concat(groups.map((g) => g.id), api.groupMainVersions(hist, "formal").map((g) => "正式版/" + g.id)), "20261230d"));

  /* ---------- 正式版：程式除環境設定外逐字相同、日誌只含正式版且與測試版的正式版條目一致 ---------- */
  const FORMAL = path.join(root, "..");
  const fjs = fs.readFileSync(path.join(FORMAL, "shared", "changelog.js"), "utf8");
  const fapi = require(path.join(FORMAL, "shared", "changelog.js"));
  const strip = (x) => x.replace(/  var CONFIG = \{[\s\S]*?\n  \};\n/, "");
  t("正式版日誌程式除 CONFIG 外逐字相同", strip(fjs) === strip(js) && strip(js).length > 20000);
  t("正式版環境設定不碰測試資料", eq(fapi.CONFIG, { env: "formal", channels: ["formal"], usersCollection: "users",
    readKey: "changelogRead", seenKey: "changelogPopupSeen", focusThrottleMs: 60000 }));
  const fData = require(path.join(FORMAL, "shared", "changelog-history-data.js"));
  t("正式版日誌只含正式版條目且與測試版一致", eq(fData, histData.filter((e) => e.env === "formal")));
  const fv = (fs.readFileSync(path.join(FORMAL, "shared", "version.js"), "utf8").match(/var V='(v[\d.]+)'/) || [])[1];
  t("正式版版號等於最新日誌", fapi.latestMeta(fData, "formal").latestVersion === fv);
  t("正式版既有 seq 不得改動", eq(fData.filter((e) => e.seq <= 44).map((e) => [e.newVersion, e.seq]).sort((a, b) => a[1] - b[1]).map((x) => x[0]),
    ["v1.0.0", "v1.1.0", "v1.1.1", "v2.0.0", "v2.1.0", "v2.1.1", "v3.0.0", "v3.1.0", "v3.1.1", "v3.1.2", "v3.2.0", "v3.3.0", "v3.3.1", "v3.3.2", "v3.3.3", "v3.3.4", "v3.4.0", "v3.5.0", "v3.5.1", "v3.6.0", "v3.7.0", "v3.8.0", "v3.8.1", "v3.8.2", "v3.9.0", "v3.9.1", "v3.10.0", "v3.10.1", "v3.11.0", "v3.12.0", "v3.13.0", "v3.13.1", "v3.13.2", "v3.14.0", "v3.15.0", "v3.15.1", "v3.15.2", "v3.16.0", "v3.16.1", "v3.16.2", "v3.17.0", "v3.18.0", "v3.18.1", "v3.18.2"]));
  t("正式版頻道頁實體目錄齊全", channelPages(FORMAL, [""].concat(fapi.groupMainVersions(fData, "formal").map((g) => g.id)), "20261230d"));
  const formalPages = ["", "刷怪計算機", "萬妖果計算機", "星痕計算機", "寵物計算機", "裝備計算機", "管理員", "管理員/公告設定", "管理員/接收的回饋",
    "更新日誌", "更新日誌/v1", "更新日誌/v2", "更新日誌/v3"];
  for (const rel of formalPages) {
    const h = fs.readFileSync(path.join(FORMAL, rel, "index.html"), "utf8");
    const tags = h.match(/<script src="[^"]*"/g) || [];
    t("正式版 " + (rel || "首頁") + " 最後載入日誌一次", (h.match(/shared\/changelog\.js\?v=/g) || []).length === 1 &&
      tags[tags.length - 1].includes("shared/changelog.js?v=20261230d") && tags[tags.length - 2].includes("shared/data-import.js?v=20261230d"));
    if (rel.startsWith("更新日誌")) t("正式版 " + rel + " 不碰測試資料", !/test:|users-test|announcement-test|feedback/.test(h) &&
      h.includes('.doc("announcement")') && h.includes("zhuangbei\\.|libao\\.)/") && h.includes(">正式版</span>") &&
      decodeURIComponent((h.match(/rel="canonical" href="([^"]*)"/) || [])[1]) === "https://xyz3861.github.io/一念逍遙/" + rel + "/");
  }

  console.log("\n通過 " + pass + " / 失敗 " + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

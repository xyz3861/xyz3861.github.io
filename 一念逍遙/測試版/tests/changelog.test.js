/* v39 B-011 更新日誌離線測試：純邏輯 + 交易流程模擬（含方案 25.1/25.5 併發案例）。
   不連 Firebase、無憑證；FakeDb 模擬 compat 介面（collection/doc/orderBy/limit/
   get({source})/runTransaction），並發以 onTransaction hook 在交易讀取前
   直接改資料，模擬另一裝置已提交（交易重試後重讀的等價狀態）。 */
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const api = require(path.join(root, "shared", "changelog.js"));

let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; } else { fail++; console.log("FAIL:", name); } }
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
async function throws(promise, re) {
  try { await promise; return false; } catch (e) { return re.test(String(e && e.message)); }
}

/* ---------- FakeDb ---------- */
let tsCounter = 0;
const deps = { serverTimestamp: () => ({ __ts: ++tsCounter }) };
function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
class FakeDb {
  constructor() { this.data = new Map(); this.onTransaction = null; this.precheckCount = 0; this.autoId = 0; }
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
      },
      update: async (v) => { if (!db.data.has(p)) throw new Error("not-found"); db.data.set(p, Object.assign({}, db.data.get(p), clone(v))); },
      delete: async () => { db.data.delete(p); }
    };
  }
  collection(name) {
    const db = this;
    const query = { _limit: Infinity, _after: null,
      orderBy() { return query; },
      limit(n) { query._limit = n; return query; },
      startAfter(snap) { query._after = snap.data().seq; return query; },
      async get() {
        db.precheckCount++;
        let rows = [...db.data.entries()]
          .filter(([p]) => p.startsWith(name + "/") && p.split("/").length === name.split("/").length + 1)
          .map(([p, v]) => ({ p, v }))
          .sort((a, b) => (b.v.seq || 0) - (a.v.seq || 0));
        if (query._after !== null) rows = rows.filter((r) => r.v.seq < query._after);
        rows = rows.slice(0, query._limit);
        const docs = rows.map((r) => db.snap(r.p));
        return { docs, empty: docs.length === 0, forEach: (fn) => docs.forEach(fn) };
      } };
    return {
      doc: (id) => db.ref(name + "/" + (id === undefined ? "auto" + (++db.autoId) : id)),
      orderBy: () => query,
      get: () => query.get()
    };
  }
  async runTransaction(fn) {
    if (this.onTransaction) { const hook = this.onTransaction; this.onTransaction = null; hook(this); }
    const db = this, writes = [];
    const tx = {
      get: async (ref) => db.snap(ref.path),
      create: (ref, v) => writes.push(() => {
        if (db.data.has(ref.path)) throw new Error("already-exists");
        db.data.set(ref.path, clone(v));
      }),
      set: (ref, v) => writes.push(() => db.data.set(ref.path, clone(v))),
      update: (ref, v) => writes.push(() => {
        if (!db.data.has(ref.path)) throw new Error("not-found");
        db.data.set(ref.path, Object.assign({}, db.data.get(ref.path), clone(v)));
      }),
      delete: (ref) => writes.push(() => db.data.delete(ref.path))
    };
    const result = await fn(tx); /* 拋錯（含 changelog-requery）不套用任何寫入 */
    writes.forEach((w) => w());
    return result;
  }
}
function entry(seq, popup) {
  return { seq, version: "v" + seq, title: "標題" + seq,
    items: [{ category: "新增", text: "項目" + seq }], popup: !!popup,
    publishedAt: { __ts: seq }, updatedAt: { __ts: seq } };
}
function seed123(db) {
  [1, 2, 3].forEach((s) => db.seed("changelog-test/" + s, entry(s, s === 3)));
  db.seed("public/changelog-test-meta",
    { maxSeq: 3, latestSeq: 3, latestVersion: "v3", latestPopup: true, revision: 10, updatedAt: { __ts: 1 } });
}
const META = "public/changelog-test-meta";
const input = (v, popup) => ({ version: v, title: "標題", items: [{ category: "修正", text: "修好" }], popup: !!popup });

(async () => {
  /* ---------- 驗證（對齊 Rules 白名單） ---------- */
  t("合法輸入", api.validateInput(input("v39", true)).ok);
  t("整篇貼上解析全半冒號條列空行", (() => {
    const r = api.parsePaste("新增：\n- 甲\n• 乙\n\n調整: 丙\n優化：\n1. 丁\n修正：戊\n其他：\n己");
    return r.ok && eq(r.items.map(x => x.category + ":" + x.text),
      ["新增:甲", "新增:乙", "調整:丙", "優化:丁", "修正:戊", "其他:己"]);
  })());
  t("貼上禁新增新增重複", eq(
    api.parsePaste("新增：新增 資料匯入").items,
    [{ category: "新增", text: "資料匯入" }]));
  t("貼上異常明確不遺漏", (() => {
    const many = "新增：\n" + Array.from({ length: 21 }, (_, i) => "- 項" + i).join("\n");
    const r = api.parsePaste("無分類行\n" + many + "\n修正：\n- " + "字".repeat(201));
    return r.items.length === 20 && r.warnings.length >= 1 &&
      r.errors.some(e => e.includes("超過 20 項")) &&
      r.errors.some(e => e.includes("項20"));
  })());
  t("貼上空內容錯誤", !api.parsePaste("  \n\n").ok);
  t("優化分類合法", api.validateInput({ version: "v1", title: "t", popup: false, items: [{ category: "優化", text: "更快" }] }).ok);
  t("分組順序/空隱藏/同類原順序/歷史相容", (() => {
    const g = api.groupItems([
      { category: "修正", text: "修1" }, { category: "新增", text: "新1" },
      { category: "優化", text: "優1" }, { category: "修正", text: "修2" },
      { category: "舊分類", text: "舊1" }]);
    return eq(g.map(x => x.category), ["新增", "優化", "修正", "其他"]) &&
      eq(g[2].items.map(x => x.text), ["修1", "修2"]) &&
      eq(g[3].items.map(x => x.text), ["舊1"]);
  })());
  t("貼上【分類】與emoji標題自動分類映射舊值", (() => {
    const r = api.parsePaste("【新增功能】\n- 甲\n🔧 功能調整\n- 乙\n【體驗優化】\n- 丙\n🐛 問題修正：丁\n【注意事項】\n- 戊");
    return r.ok && eq(r.items.map(x => x.category), ["新增", "調整", "優化", "修正", "其他"]);
  })());
  t("新分類名驗證映射舊值相容Rules", (() => {
    const v = api.validateInput({ version: "v1", title: "t", popup: false,
      items: [{ category: "新增功能", text: "x" }, { category: "⚠️ 注意事項", text: "y" }] });
    return v.ok && eq(v.value.items.map(x => x.category), ["新增", "其他"]);
  })());
  t("顯示標籤五分類", eq(Object.values(api.CATEGORY_LABELS),
    ["🟢 新增", "🔵 調整", "🟣 優化", "🟠 修正", "⚪ 其他"]));
  t("分類非法拒絕", !api.validateInput({ version: "v1", title: "t", popup: false, items: [{ category: "功能", text: "x" }] }).ok);
  t("items 夾帶欄位拒絕", !api.validateInput({ version: "v1", title: "t", popup: false, items: [{ category: "新增", text: "x", email: "a@b.c" }] }).ok);
  t("21 項拒絕", !api.validateInput({ version: "v1", title: "t", popup: false,
    items: Array.from({ length: 21 }, () => ({ category: "其他", text: "x" })) }).ok);
  t("text 201 字拒絕", !api.validateInput({ version: "v1", title: "t", popup: false, items: [{ category: "其他", text: "字".repeat(201) }] }).ok);
  t("version 21 字拒絕", !api.validateInput(input("v".repeat(21))).ok);
  t("popup 非布林拒絕", !api.validateInput({ version: "v1", title: "t", popup: "yes", items: [{ category: "其他", text: "x" }] }).ok);
  t("草稿可空", api.validateInput({ version: "", title: "", items: [], popup: false }, { draft: true }).ok);
  t("草稿夾帶欄位仍拒絕", !api.validateInput({ version: "", title: "", popup: false,
    items: [{ category: "新增", text: "x", adminNote: "s" }] }, { draft: true }).ok);
  t("發布空 items 拒絕", !api.validateInput({ version: "v1", title: "t", items: [], popup: false }).ok);

  /* ---------- 紅點/彈窗判定（23.4） ---------- */
  const meta3 = { maxSeq: 3, latestSeq: 3, latestVersion: "v3", latestPopup: true, revision: 5 };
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
  t("revision 不同快取失效", api.cacheValid({ revision: 5 }, meta3) && !api.cacheValid({ revision: 4 }, meta3));

  /* ---------- 預查分類（25.1） ---------- */
  t("預查非最新", api.classifyPrecheck([3, 2], 2).kind === "non-latest");
  t("預查最新有候選", eq(api.classifyPrecheck([3, 1], 3), { kind: "latest-candidate", candidateSeq: 1 }));
  t("預查恰一筆歸零候選", api.classifyPrecheck([1], 1).kind === "latest-only");
  t("預查空重查不歸零", api.classifyPrecheck([], 1).kind === "requery");
  t("預查首筆小於 target 重查", api.classifyPrecheck([2, 1], 3).kind === "requery");

  /* ---------- 發布/編輯/草稿/bump ---------- */
  {
    const db = new FakeDb();
    const seq1 = await api.publishEntry(db, input("v39", true), deps);
    t("meta 未 bootstrap 先建立再發布 seq=1", seq1 === 1 && db.get(META).revision === 2 && db.get(META).latestSeq === 1);
    const seq2 = await api.publishEntry(db, input("v40", false), deps);
    t("第二次發布 seq 連續 meta 同步", seq2 === 2 && db.get(META).maxSeq === 2 &&
      db.get(META).latestVersion === "v40" && db.get(META).latestPopup === false && db.get(META).revision === 3);
    t("條目 ID=seq 且欄位白名單", eq(Object.keys(db.get("changelog-test/2")).sort(),
      ["items", "popup", "publishedAt", "seq", "title", "updatedAt", "version"]));
    await api.editEntry(db, 2, { version: "v40", title: "新標題", items: [{ category: "調整", text: "改" }], popup: true }, deps);
    t("編輯最新同步 meta popup 且 revision+1", db.get(META).latestPopup === true && db.get(META).revision === 4 &&
      db.get("changelog-test/2").title === "新標題");
    await api.editEntry(db, 1, { version: "v39", title: "舊版修正", items: [{ category: "修正", text: "改" }], popup: false }, deps);
    t("編輯非最新 meta 四欄不變 revision+1", db.get(META).latestSeq === 2 && db.get(META).latestPopup === true && db.get(META).revision === 5);
    t("編輯改 version 拒絕", await throws(
      api.editEntry(db, 2, { version: "v41", title: "t", items: [{ category: "其他", text: "x" }], popup: false }, deps), /不可改/));
    t("編輯已刪條目拒絕不復活", await throws(
      api.editEntry(db, 99, { version: "v99", title: "t", items: [{ category: "其他", text: "x" }], popup: false }, deps), /已被刪除/) &&
      !db.has("changelog-test/99"));
    const rev = await api.bumpRevision(db, deps);
    t("單獨 revision bump 四欄不變", rev === 6 && db.get(META).latestSeq === 2 && db.get(META).maxSeq === 2);
    const draftId = await api.saveDraft(db, null, { version: "v41", title: "", items: [], popup: false }, deps);
    const drafts = await api.listDrafts(db);
    t("草稿儲存/列出（測試集合）", drafts.length === 1 && drafts[0].id === draftId && db.has("changelog-test-drafts/" + draftId));
    await api.saveDraft(db, draftId, input("v41", true), deps);
    t("草稿更新", (await api.listDrafts(db))[0].title === "標題");
    await api.deleteDraft(db, draftId);
    t("草稿刪除", (await api.listDrafts(db)).length === 0);
    const page = await api.listEntries(db);
    t("完整紀錄 seq 降冪", eq(page.entries.map((e) => e.seq), [2, 1]));
  }
  /* 同時發布：另一裝置先提交，交易重讀 meta 後 seq 不重複 */
  {
    const db = new FakeDb(); seed123(db);
    let hooked = false;
    db.onTransaction = (d) => { if (hooked) return; hooked = true;
      d.seed("changelog-test/4", entry(4, false));
      d.seed(META, { maxSeq: 4, latestSeq: 4, latestVersion: "v4", latestPopup: false, revision: 11, updatedAt: { __ts: 2 } }); };
    const seq = await api.publishEntry(db, input("v5", true), deps);
    t("同時發布 seq 連續不重複", seq === 5 && db.get(META).maxSeq === 5 && db.has("changelog-test/4") && db.has("changelog-test/5"));
  }

  /* ---------- 刪除（25.1 推演表） ---------- */
  {
    const db = new FakeDb(); seed123(db);
    let r = await api.deleteEntry(db, 3, deps);
    t("刪最新 latest→次新 maxSeq 不變", r.action === "delete-latest" && db.get(META).latestSeq === 2 && db.get(META).maxSeq === 3);
    r = await api.deleteEntry(db, 2, deps);
    t("再刪最新 latest→1", db.get(META).latestSeq === 1 && db.get(META).maxSeq === 3);
    r = await api.deleteEntry(db, 1, deps);
    t("刪最後一筆歸零（maxSeq=3≠target 仍歸零）", r.action === "delete-latest-zero" &&
      db.get(META).latestSeq === 0 && db.get(META).latestVersion === "" && db.get(META).maxSeq === 3);
    const seq = await api.publishEntry(db, input("v4", true), deps);
    t("全刪後重發 seq=maxSeq+1 不重用", seq === 4 && db.get(META).latestSeq === 4);
  }
  {
    const db = new FakeDb(); seed123(db); db.data.delete("changelog-test/2");
    await api.deleteEntry(db, 3, deps);
    t("中間缺號刪最新 latest→1", db.get(META).latestSeq === 1);
    await api.deleteEntry(db, 1, deps);
    t("中間缺號刪最後歸零", db.get(META).latestSeq === 0 && db.get(META).maxSeq === 3);
  }
  {
    const db = new FakeDb(); seed123(db);
    const r = await api.deleteEntry(db, 1, deps);
    t("刪非最新 latest 不變 revision+1", r.action === "delete-non-latest" &&
      db.get(META).latestSeq === 3 && db.get(META).revision === 11 && !db.has("changelog-test/1"));
  }
  /* 候選同時被刪 → 中止重查，不錯誤歸零 */
  {
    const db = new FakeDb(); seed123(db);
    db.onTransaction = (d) => { d.data.delete("changelog-test/2");
      const m = d.get(META); m.revision += 1; d.seed(META, m); };
    const r = await api.deleteEntry(db, 3, deps);
    t("預查候選被同時刪：重查後 latest→1 不歸零", r.attempts === 2 &&
      db.get(META).latestSeq === 1 && db.has("changelog-test/1") && !db.has("changelog-test/3"));
  }
  /* 預查恰一筆後同時發布 → 改刪非最新，保留新版 */
  {
    const db = new FakeDb();
    db.seed("changelog-test/3", entry(3, true));
    db.seed(META, { maxSeq: 3, latestSeq: 3, latestVersion: "v3", latestPopup: true, revision: 10, updatedAt: { __ts: 1 } });
    db.onTransaction = (d) => { d.seed("changelog-test/4", entry(4, false));
      d.seed(META, { maxSeq: 4, latestSeq: 4, latestVersion: "v4", latestPopup: false, revision: 11, updatedAt: { __ts: 2 } }); };
    const r = await api.deleteEntry(db, 3, deps);
    t("預查後同時發布：刪非最新 latest 保留 4", r.action === "delete-non-latest" && db.get(META).latestSeq === 4);
  }
  /* 兩分頁同時刪同一最新：後者冪等，revision 只 +1 */
  {
    const db = new FakeDb(); seed123(db);
    await api.deleteEntry(db, 3, deps);
    const revAfter = db.get(META).revision;
    const r = await api.deleteEntry(db, 3, deps);
    t("重複刪同一筆冪等不重複 bump", r.action === "idempotent" && db.get(META).revision === revAfter);
  }
  /* 25.5：預查非最新、交易時目標成為最新 → 中止重查取得候選 */
  {
    const db = new FakeDb(); seed123(db);
    db.onTransaction = (d) => { /* 另一裝置先刪 3：latest→2 */
      d.data.delete("changelog-test/3");
      d.seed(META, { maxSeq: 3, latestSeq: 2, latestVersion: "v2", latestPopup: false, revision: 11, updatedAt: { __ts: 2 } }); };
    const r = await api.deleteEntry(db, 2, deps);
    t("25.5 預查非最新後成為最新：重查刪後 latest=1 不誤歸零",
      r.attempts === 2 && r.action === "delete-latest" &&
      db.get(META).latestSeq === 1 && db.get(META).maxSeq === 3 &&
      db.has("changelog-test/1") && !db.has("changelog-test/2"));
  }
  /* meta 不一致中止不寫入 */
  {
    const db = new FakeDb(); seed123(db);
    const m = db.get(META); m.latestSeq = 1; db.seed(META, m);
    t("meta.latestSeq<target 不一致中止", await throws(api.deleteEntry(db, 3, deps), /不一致/) && db.has("changelog-test/3"));
  }
  /* 重查上限 5 次 */
  {
    const db = new FakeDb(); seed123(db);
    /* 模擬預查持續異常（首筆 < target）但目標仍存在：重查 5 次後中止 */
    const origCollection = db.collection.bind(db);
    db.collection = (name) => name !== "changelog-test" ? origCollection(name) : {
      doc: origCollection(name).doc,
      orderBy: () => ({ limit: () => ({ get: async () => {
        db.precheckCount++;
        const docs = [db.snap("changelog-test/2"), db.snap("changelog-test/1")];
        return { forEach: (f) => docs.forEach(f) };
      } }) })
    };
    const before = db.precheckCount;
    t("預查異常重查上限後中止提示重新整理",
      await throws(api.deleteEntry(db, 3, deps), /重新整理/) && db.precheckCount - before === api.CONFIG.maxRequery);
  }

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

  /* ---------- 彈窗 seq 綁定與帳號世代守衛（第一次獨立驗收修正） ---------- */
  t("彈窗關閉只標實際顯示 seq，不誤標閱讀期間發布的新版",
    typeof api.resolvePopupReadSeq === "function" &&
    api.resolvePopupReadSeq(2, { latestSeq: 3 }) === 2 &&
    api.resolvePopupReadSeq(2, { latestSeq: 1 }) === 2 &&
    api.resolvePopupReadSeq(2, null) === 2);
  t("無綁定 seq 不推進已讀",
    typeof api.resolvePopupReadSeq === "function" &&
    api.resolvePopupReadSeq(null, { latestSeq: 3 }) === 0 &&
    api.resolvePopupReadSeq(0, { latestSeq: 3 }) === 0 &&
    api.resolvePopupReadSeq("3", { latestSeq: 3 }) === 0);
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

  /* ---------- 靜態檢查：隔離命名/不常駐監聽/入口 ---------- */
  const js = fs.readFileSync(path.join(root, "shared", "changelog.js"), "utf8");
  t("測試集合隔離命名", ["changelog-test", "changelog-test-drafts", "changelog-test-meta",
    "users-test", "changelogRead:test"].every((s) => js.includes(s)));
  t("不用 onSnapshot 常駐監聽", !js.includes(".onSnapshot("));
  t("提供 mountSidebarEntry", js.includes("mountSidebarEntry") && js.includes("window.Changelog"));
  t("紅點無數字", js.includes("changelog-dot") && !/dot\.textContent/.test(js));
  t("預查向伺服器讀取", js.includes('get({ source: "server" })'));
  const adminPage = fs.readFileSync(path.join(root, "管理員", "更新日誌管理", "index.html"), "utf8");
  t("管理員頁接入 changelog.js 與環境標示", adminPage.includes("shared/changelog.js") && adminPage.includes("測試版"));
  const rules = fs.readFileSync(path.join(root, "firestore.rules.v39-draft"), "utf8");
  t("Rules 草案含測試集合與防倒退", ["changelog-test-drafts", "public/changelog-test-meta",
    "validChangelogItems", "validReadSeqAdvance"].every((s) => rules.includes(s)));
  t("Emulator Rules 副本與根目錄草案逐字相同",
    fs.readFileSync(path.join(root, "tests", "emulator", "firestore.rules.v39-draft"), "utf8") === rules);
  t("彈窗綁定 popupSeq 且 dismiss 不用 meta.latestSeq",
    js.includes("popupSeq") && !/function dismissPopup\(\) \{\s*var seq = state\.meta/.test(js));
  t("帳號世代守衛與同步排隊（generation/syncPending/online）",
    js.includes("generation") && js.includes("syncPending") && js.includes('"online"'));
  t("管理員已發布分頁載入更多按鈕",
    adminPage.includes("cl-entries-more") && adminPage.includes("entriesCursor"));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "tests", "package.json"), "utf8"));
  t("Playwright 清單含 changelog.spec.js",
    ["test:ui", "test:ui:chromium", "test:ui:firefox", "test:ui:webkit"]
      .every((k) => pkg.scripts[k].includes("changelog.spec.js")));


  /* v39.1 完整歷史：靜態資料/排序/去重/搜尋/補登驗證/永久入口 */
  const histData = require(path.join(root, "shared", "changelog-history-data.js"));
  const mergedHist = api.mergeHistory(histData, [], []);
  const testVers = mergedHist.filter((e) => e.env === "test").map((e) => e.version);
  t("歷史含 v1 至 v5.2.0", testVers.includes("v1") && testVers.includes("v37") &&
    testVers.includes("v39") && testVers[0] === "v5.2.0" && testVers.includes("v5.1.1"));
  t("歷史新到舊含小版本", api.compareVersion("v39.1.0", "v39") < 0 &&
    api.compareVersion("v9", "v10") > 0 && api.compareVersion("v39", "v39.1.0") > 0);
  t("正式測試分開", mergedHist.some((e) => e.env === "formal" && e.version === "v38") &&
    mergedHist.some((e) => e.env === "formal" && e.version === "v19"));
  const dedup = api.mergeHistory(histData,
    [{ version: "v39", title: "動態", items: [{ category: "新增", text: "x" }] }],
    [{ env: "test", version: "v39", title: "補登", items: [{ category: "新增", text: "y" }] }]);
  t("歷史去重補登優先且 popup 強制關", dedup.filter((e) => e.env === "test" && e.version === "v39").length === 1 &&
    dedup.find((e) => e.version === "v39").title === "補登" &&
    dedup.every((e) => e.popup === false && e.historical === true));
  t("歷史搜尋只認新版號與關鍵字", api.searchHistory(mergedHist, "v20", "test").length === 0 &&
    api.searchHistory(mergedHist, "v2.7.0", "test").length === 1 &&
    api.searchHistory(mergedHist, "寵物", "test").length >= 1 &&
    api.searchHistory(mergedHist, "v39.1.0", "formal").length === 0);
  t("補登驗證白名單", api.validateHistorical({ env: "formal", version: "v38", date: "2026-12-21",
    title: "t", items: [{ category: "優化", text: "x" }] }).ok &&
    !api.validateHistorical({ env: "prod", version: "v1", title: "t",
      items: [{ category: "新增", text: "x" }] }).ok);
  t("永久入口在版本標籤下且標籤可點", js.includes('host.querySelector(".brand")') &&
    js.includes("__changelogBound") && js.includes("查看更新日誌"));
  /* 主版本圖鑑 v1–v5 歸檔與頻道頁/通知彈窗 */
  const groups = api.groupMainVersions(api.searchHistory(mergedHist, "", "test"));
  t("主版本圖鑑最新置頂 v5→v1", JSON.stringify(groups.map((g) => g.id)) ===
    JSON.stringify(["v5", "v4", "v3", "v2", "v1"]));
  t("子版本歸主版本", api.mainVersionOf({ version: "v39.1.0" }) === "v5" &&
    api.mainVersionOf({ env: "formal", version: "v38" }) === "v3" &&
    api.mainVersionOf({ env: "test", version: "v7" }) === "v1" &&
    api.mainVersionOf({ env: "formal", version: "初版" }) === "v1" &&
    groups[0].entries.some((e) => e.version === "v39.1"));
  t("五主版本玩家文案與公開筆數4/3/14/14/8", (() => {
    const all = api.groupMainVersions(mergedHist);
    const want = { v5: ["寵物養成與跨版本匯入", 4], v4: ["問題回報可以接著聊", 3],
      v3: ["追蹤我的回報", 14], v2: ["常用工具排前面", 14], v1: ["從刷怪到四大計算機", 8] };
    return all.every((g) => want[g.id] && g.name === want[g.id][0] &&
      g.entries.length === want[g.id][1] && g.summary.length > 0);
  })());
  t("v5.1.0已上線狀態玩家標題", mergedHist.some((e) => e.version === "v39.1" &&
    e.date === "2026-12-22" && e.title === "正式版與測試版資料互通" && !e.pending));
  t("v39.1與v39.1.0同環境合併一筆動態優先", (() => {
    const m = api.mergeHistory(histData,
      [{ env: "test", version: "v39.1.0", title: "動態", seq: 9, items: [] }], []);
    const hits = m.filter((e) => e.version === "v39.1" || e.version === "v39.1.0");
    return hits.length === 1 && hits[0].title === "動態";
  })());
  t("正式分頁v3v2v1測試v5-v1", (() => {
    const f = api.groupMainVersions(api.searchHistory(mergedHist, "", "formal")).map((g) => g.id);
    const t5 = api.groupMainVersions(api.searchHistory(mergedHist, "", "test")).map((g) => g.id);
    return JSON.stringify(f) === JSON.stringify(["v3", "v2", "v1"]) &&
      JSON.stringify(t5) === JSON.stringify(["v5", "v4", "v3", "v2", "v1"]);
  })());
  t("已讀僅進詳細列表不標", js.includes("已讀僅進詳細才標") &&
    js.includes("列表不標已讀") && !js.includes("前往才算已讀"));
  t("補登與動態同版本保留有效seq不覆蓋", (() => {
    const m = api.mergeHistory([],
      [{ env: "test", version: "v39.1.0", title: "動態", seq: 9, publishedAt: 123, items: [] }],
      [{ env: "test", version: "v39.1", title: "補登", items: [{ category: "新增", text: "y" }] }]);
    return m.length === 1 && m[0].title === "補登" && m[0].seq === 9 && m[0].publishedAt === 123;
  })());
  t("版本別名同環境合併不同環境不合併", (() => {
    const m = api.mergeHistory(
      [{ env: "test", version: "v39", title: "靜態", items: [] },
       { env: "formal", version: "v39.0.0", title: "正式", items: [] }],
      [{ env: "test", version: "v39.0.0", title: "動態", seq: 5, items: [] }], []);
    const test = m.filter((e) => e.env === "test");
    const formal = m.filter((e) => e.env === "formal");
    return test.length === 1 && test[0].seq === 5 && formal.length === 1 && formal[0].title === "正式";
  })());
  t("52筆定案新編號映射與錨點", histData.length === 52 &&
    histData.every((e) => e.newVersion === api.mappedVersion(e.env, e.version)) &&
    api.mappedVersion("formal", "v38") === "v3.0.0" &&
    api.mappedVersion("test", "v39.1") === "v5.1.0" &&
    api.mappedVersion("test", "v18") === "v2.6.1" &&
    api.mappedVersion("test", "v29") === "v3.4.1" &&
    api.mappedVersion("test", "v35") === "v4.0.1");
  t("圖鑑環境標示只計當前環境", (() => {
    const f = api.groupMainVersions(mergedHist, "formal");
    const tt = api.groupMainVersions(mergedHist, "test");
    const fv2 = f.find((g) => g.id === "v2"), tv2 = tt.find((g) => g.id === "v2");
    const tv3 = tt.find((g) => g.id === "v3"), fv3 = f.find((g) => g.id === "v3");
    return fv2.badge === "正式版 v2.0.0–v2.1.1" && fv2.entries.length === 3 &&
      fv2.entries.every((e) => e.env === "formal") &&
      tv2.badge === "測試版 v2.1.0–v2.7.1" && tv2.entries.length === 11 &&
      tv3.badge.startsWith("測試版 ") && fv3.badge === "正式版 v3.0.0–v3.2.0";
  })());
  t("正式v16功能分類v2.1.0測試v11工程不升minor", api.mappedVersion("formal", "v16") === "v2.1.0" &&
    api.mappedVersion("formal", "v19") === "v2.1.1" &&
    api.mappedVersion("test", "v10") === "v2.2.0" &&
    api.mappedVersion("test", "v11") === "v2.2.1");
  t("初版移除待確認保留日期未知", (() => {
    const e = histData.find((x) => x.env === "formal" && x.version === "初版");
    return e && !e.pending && e.date === "" && e.title === "計算機小站建立" &&
      js.includes('"日期未知"') && !js.includes("日期待確認");
  })());
  t("公開搜尋移除原版號且正式測試隔離", api.searchHistory(mergedHist, "v38", "formal").length === 0 &&
    api.searchHistory(mergedHist, "v3.0.0", "formal").length === 1 &&
    api.searchHistory(mergedHist, "v39.1", "test").length === 0 &&
    api.searchHistory(mergedHist, "v5.1.0", "test").length === 1 &&
    api.searchHistory(mergedHist, "v5.1.0", "formal").length === 0);
  t("52筆玩家視角43公開9隱藏無管理員工程詞", (() => {
    const vis = histData.filter((e) => !e.publicHidden);
    const banned = ["管理員", "原 v", "Rules", "Emulator", "私人備註", "commit", "menuOrder", "users-test", "feedback-test", "shared/", "tests/"];
    return histData.length === 52 && vis.length === 43 &&
      histData.filter((e) => e.publicHidden).length === 9 &&
      api.searchHistory(mergedHist, "").length === 43 &&
      vis.every((e) => banned.every((b) => !(e.title + e.items.map((i) => i.text).join(" ")).includes(b))) &&
      !js.includes("（原 ");
  })());
  t("新舊動態補登合併保留seq已讀隔離", (() => {
    const m = api.mergeHistory(histData,
      [{ env: "test", version: "v5.1.0", title: "動態新號", seq: 9, items: [] }],
      [{ env: "test", version: "v39.1", title: "補登舊號", items: [{ category: "新增", text: "y" }] }]);
    const hits = m.filter((e) => e.env === "test" && api.displayVersion(e) === "v5.1.0");
    return hits.length === 1 && hits[0].seq === 9 && hits[0].title === "補登舊號" &&
      api.decideUnread({ latestSeq: 9, latestPopup: false }, 9, true).unread === false;
  })());
  t("drawDetail成功渲染後才寫已讀失敗保留未讀", (() => {
    const seg = js.slice(js.indexOf("function drawDetail"), js.indexOf("function draw()"));
    return seg.indexOf("renderEntry(inner, en)") < seg.indexOf("advanceRead(Math.max") &&
      seg.includes("渲染失敗：不切換畫面、不寫已讀") &&
      seg.includes("未讀狀態保留");
  })());
  t("圖鑑時間軸視覺", js.includes(".cl-card-grid::before") && js.includes(".cl-card::before"));
  t("頻道頁獨立渲染且彈窗僅通知", js.includes("changelog-channel") &&
    js.includes("前往更新日誌") && js.includes("更新通知") &&
    js.includes("關閉不消失") && !js.includes("我知道了"));

  t("實體別名目錄乾淨網址不轉址資源存在", (() => {
    const dirs = ["v1","v2","v3","v4","v5","正式版","正式版/v1","正式版/v2","正式版/v3"];
    return dirs.every((d) => {
      const f = path.join(root, "更新日誌", d, "index.html");
      if (!fs.existsSync(f)) return false;
      const h = fs.readFileSync(f, "utf8");
      return h.includes('id="changelog-channel"') && h.includes('rel="canonical"') &&
        !/http-equiv="refresh"|location\.replace|location\.href\s*=\s*["'][^"']*\?env=/.test(h) &&
        h.includes("shared/changelog.js?v=20261223d");
    }) && js.includes("實體別名目錄乾淨網址") && js.includes("changelogScroll:");
  })());
  console.log("\n通過 " + pass + " / 失敗 " + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

/* v39 B-011 更新日誌（方案 B，測試版專用；正式版移植時改 CONFIG 集合名）。
   資料：changelog-test/{seq}、changelog-test-drafts/{id}、
         public/changelog-test-meta、users-test/{uid}.changelogReadSeq。
   本機：訪客已讀 changelogRead:test、快取 changelogCache:test（皆與正式版分鍵）。
   同步：進站 + 重新取得焦點（60 秒節流）讀 meta 1 文件，不常駐監聽（不用 onSnapshot）。
   發布/編輯/刪除/開關：一律 Firestore 交易，條目與 meta 同交易、revision 恰 +1。
   刪除：交易外伺服器預查 limit(2) + 交易內讀文件驗證（方案 25.1/25.5），
         候選未知/消失拋 changelog-requery 中止重查，上限 5 次，不寫半套。
   無 Firebase / 離線 / meta 未建立：優雅降級，不報錯阻斷頁面。
   純邏輯與交易流程可由 Node require 直接離線測試（見 tests/changelog.test.js）。 */
(function () {
  "use strict";

  var CONFIG = {
    env: "test",
    collection: "changelog-test",
    draftsCollection: "changelog-test-drafts",
    historyCollection: "changelog-test-history",
    metaDoc: "changelog-test-meta", /* public/ 之下 */
    usersCollection: "users-test",
    readKey: "changelogRead:test",
    cacheKey: "changelogCache:test",
    focusThrottleMs: 60000,
    pageSize: 20,
    maxRequery: 5
  };
  /* v39.1 分類分組：標題順序固定 新增/調整/優化/修正/其他，空分類隱藏，
     同類保留原順序；歷史未知分類歸入其他（相容舊資料）。 */
  /* 儲存分類維持既有五值（Rules 白名單不變、歷史資料相容）；
     顯示標籤（最終規格）：🟢新增/🔵調整/🟣優化/🟠修正/⚪其他。
     長名稱僅為貼上別名相容，寫入前一律映射回舊分類，不需改 Rules。 */
  var CATEGORIES = ["新增", "調整", "優化", "修正", "其他"];
  var CATEGORY_LABELS = { "新增": "🟢 新增", "調整": "🔵 調整", "優化": "🟣 優化",
    "修正": "🟠 修正", "其他": "⚪ 其他" };
  var CATEGORY_ALIASES = { "新增功能": "新增", "功能調整": "調整", "體驗優化": "優化",
    "問題修正": "修正", "注意事項": "其他" };
  var CATEGORY_COLORS = { "新增": "#1a9e54", "調整": "#2563eb", "優化": "#9333ea",
    "修正": "#d97706", "其他": "#6b7280" };
  function normalizeCategory(c) {
    var v = String(c == null ? "" : c).trim()
      .replace(/^[✨🔧⚡🐛⚠️️🟢🔵🟣🟠⚪\s]+/, "").trim();
    if (CATEGORIES.indexOf(v) >= 0) return v;
    return CATEGORY_ALIASES[v] || null;
  }
  function groupItems(items) {
    var groups = {};
    CATEGORIES.forEach(function (c) { groups[c] = []; });
    (items || []).forEach(function (it) {
      var c = (it && normalizeCategory(it.category)) || "其他";
      groups[c].push(it);
    });
    return CATEGORIES.filter(function (c) { return groups[c].length > 0; })
      .map(function (c) { return { category: c, items: groups[c] }; });
  }
  var LIMITS = { version: 20, title: 100, items: 20, text: 200 };

  /* ---------- 純邏輯 ---------- */
  function charLen(s) { return Array.from(String(s)).length; }
  function isInt(n) { return typeof n === "number" && isFinite(n) && Math.floor(n) === n; }
  function validSeq(n) { return isInt(n) && n >= 0; }

  /* 輸入驗證（與 Rules validChangelogEntry/Draft 對齊）。
     opts.draft=true：version/title 可空、items 可 0 項；其餘上限相同。 */
  function validateInput(input, opts) {
    var draft = !!(opts && opts.draft);
    var errors = [];
    input = input || {};
    var version = typeof input.version === "string" ? input.version.trim() : "";
    var title = typeof input.title === "string" ? input.title.trim() : "";
    if ((!draft && !version) || charLen(version) > LIMITS.version) errors.push("version 須為 1–" + LIMITS.version + " 字");
    if ((!draft && !title) || charLen(title) > LIMITS.title) errors.push("title 須為 1–" + LIMITS.title + " 字");
    var items = [];
    if (!Array.isArray(input.items)) errors.push("items 須為陣列");
    else {
      if ((!draft && input.items.length < 1) || input.items.length > LIMITS.items) {
        errors.push("items 須為 " + (draft ? "0" : "1") + "–" + LIMITS.items + " 項");
      }
      input.items.forEach(function (it, i) {
        if (!it || typeof it !== "object" || Array.isArray(it)) { errors.push("items[" + i + "] 須為物件"); return; }
        var keys = Object.keys(it);
        if (keys.length !== 2 || keys.indexOf("category") < 0 || keys.indexOf("text") < 0) {
          errors.push("items[" + i + "] 僅允許 category/text 兩欄"); return;
        }
        var text = typeof it.text === "string" ? it.text.trim() : "";
        var cat = normalizeCategory(it.category);
        if (!cat) errors.push("items[" + i + "].category 僅允許 " + CATEGORIES.join("/"));
        if (!text || charLen(text) > LIMITS.text) errors.push("items[" + i + "].text 須為 1–" + LIMITS.text + " 字");
        items.push({ category: cat || it.category, text: text });
      });
    }
    if (typeof input.popup !== "boolean") errors.push("popup 須為布林值");
    return {
      ok: errors.length === 0,
      errors: errors,
      value: { version: version, title: title, items: items, popup: input.popup === true }
    };
  }

  /* 整篇貼上解析：分類標題全/半形冒號（標題可獨行或同行帶第一項）、
     每行一項、忽略空行、條列符號（- • · * 1. 1、）自動去除；
     異常明確回報且不遺漏：無分類行歸其他並警告、未知標題警告、
     超過 20 項/200 字列入 errors（超額行原文保留在 errors 中）；
     項目開頭重複分類標籤（如「新增：新增 X」）去除，避免「新增新增」重複。 */
  function parsePaste(text) {
    var items = [], errors = [], warnings = [];
    var current = null;
    var lines = String(text == null ? "" : text).split(/\r\n|\r|\n/);
    function pushItem(cat, raw, lineNo) {
      var t = raw.trim();
      if (!t) return;
      var labels = [cat].concat(Object.keys(CATEGORY_ALIASES).filter(function (k) {
        return CATEGORY_ALIASES[k] === cat; }));
      labels.forEach(function (lab) {
        var dup = new RegExp("^(?:[✨🔧⚡🐛⚠️️🟢🔵🟣🟠⚪\\s]*)" + lab + "(\\s*[:：]\\s*|\\s+)");
        if (dup.test(t)) t = t.replace(dup, "").trim();
      });
      if (!t) { warnings.push("第 " + lineNo + " 行僅有分類標籤，已忽略"); return; }
      if (items.length >= LIMITS.items) {
        errors.push("第 " + lineNo + " 行超過 " + LIMITS.items + " 項上限，未加入：「" + t + "」");
        return;
      }
      if (charLen(t) > LIMITS.text)
        errors.push("第 " + lineNo + " 行超過 " + LIMITS.text + " 字（" + charLen(t) + " 字），請手動縮短");
      items.push({ category: cat, text: t });
    }
    lines.forEach(function (rawLine, idx) {
      var lineNo = idx + 1;
      var line = rawLine.trim();
      if (!line) return;
      /* 標題支援【新增功能】、✨ 新增功能、新增功能：與舊式 新增： */
      var head = line.match(/^【\s*(新增功能|功能調整|體驗優化|問題修正|注意事項|新增|調整|優化|修正|其他)\s*】\s*[:：]?\s*(.*)$/)
        || line.match(/^(?:[✨🔧⚡🐛⚠️️🟢🔵🟣🟠⚪]+\s*)?(新增功能|功能調整|體驗優化|問題修正|注意事項|新增|調整|優化|修正|其他)\s*[:：]\s*(.*)$/)
        || line.match(/^(?:[✨🔧⚡🐛⚠️️🟢🔵🟣🟠⚪]+\s+)(新增功能|功能調整|體驗優化|問題修正|注意事項)\s*(.*)$/);
      if (head) {
        current = normalizeCategory(head[1]);
        if (head[2]) pushItem(current, head[2].replace(/^[-•·*]\s*/, ""), lineNo);
        return;
      }
      var unknownHead = line.match(/^([^\s:：]{1,8})\s*[:：]\s*(.*)$/);
      var bullet = line.replace(/^[-•·*]\s*/, "").replace(/^\d+[.、)]\s*/, "");
      if (unknownHead && bullet === line && !current) {
        warnings.push("第 " + lineNo + " 行未知分類「" + unknownHead[1] + "」，已歸入其他");
        current = "其他";
        if (unknownHead[2]) pushItem("其他", unknownHead[2], lineNo);
        return;
      }
      if (!current) {
        warnings.push("第 " + lineNo + " 行尚無分類標題，已歸入其他");
        current = "其他";
      }
      pushItem(current, bullet, lineNo);
    });
    if (!items.length) errors.push("未解析到任何項目，請依範例格式貼上");
    return { items: items, errors: errors, warnings: warnings,
      ok: errors.length === 0 };
  }

  /* ---------- v39.1 完整歷史版本（靜態優先、動態去重、補登不觸發彈窗/紅點） ---------- */
  function parseVersion(v) {
    var m = String(v || "").trim().toLowerCase().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
    return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null;
  }
  function compareVersion(a, b) { /* 新到舊：回傳負值表示 a 較新排前 */
    var x = parseVersion(a), y = parseVersion(b);
    if (x && y) { for (var i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; }
    if (x) return -1; if (y) return 1;
    return String(a).localeCompare(String(b));
  }
  /* 定案新編號映射（46 筆，內部追溯）：正式 v3.0.0、測試 v5.1.0；
     工程建設不升 minor、修正只升 patch；正式/測試獨立編號與隔離。
     公開只顯示新版號，已讀仍只看 seq。 */
  var VERSION_MAP = {
  "test": {
    "v1": "v1.0.0",
    "v2": "v1.0.1",
    "v3": "v1.0.2",
    "v4": "v1.1.0",
    "v5": "v1.1.1",
    "v6": "v1.1.2",
    "v7": "v1.1.3",
    "v8": "v2.0.0",
    "v9": "v2.1.0",
    "v10": "v2.2.0",
    "v11": "v2.2.1",
    "v12": "v2.3.0",
    "v13": "v2.4.0",
    "v14": "v2.4.1",
    "v15": "v2.5.0",
    "v16": "v2.5.1",
    "v17": "v2.6.0",
    "v18": "v2.6.1",
    "v19": "v2.6.2",
    "v20": "v2.7.0",
    "v21": "v2.7.1",
    "v22": "v2.7.2",
    "v23": "v3.0.0",
    "v24": "v3.1.0",
    "v25": "v3.2.0",
    "v26": "v3.3.0",
    "v27": "v3.3.1",
    "v28": "v3.4.0",
    "v29": "v3.4.1",
    "v30": "v3.5.0",
    "v31": "v3.6.0",
    "v32": "v3.6.1",
    "v33": "v3.6.2",
    "v34": "v4.0.0",
    "v35": "v4.0.1",
    "v36": "v4.0.2",
    "v37": "v4.0.3",
    "v39": "v5.0.0",
    "v39.1": "v5.1.0"
  },
  "formal": {
    "初版": "v1.0.0",
    "v4": "v1.1.0",
    "v7": "v1.1.1",
    "v14": "v2.0.0",
    "v16": "v2.1.0",
    "v19": "v2.1.1",
    "v38": "v3.0.0"
  }
};
  function normalizeVersionKey(v) {
    var p = parseVersion(v);
    if (!p) return String(v || "").trim().toLowerCase();
    while (p.length > 1 && p[p.length - 1] === 0) p.pop();
    return "v" + p.join(".");
  }
  function mappedVersion(env, version) {
    var table = VERSION_MAP[env === "formal" ? "formal" : "test"] || {};
    var raw = String(version || "").trim();
    if (table[raw]) return table[raw];
    var key = normalizeVersionKey(raw);
    for (var old in table) if (normalizeVersionKey(old) === key) return table[old];
    return raw; /* 未來新版號（如 v5.2.0）原樣顯示 */
  }
  function legacyVersionOf(entry) {
    if (!entry) return "";
    if (entry.legacyVersion) return entry.legacyVersion;
    var env = entry.env === "formal" ? "formal" : "test";
    var table = VERSION_MAP[env];
    var raw = String(entry.version || "").trim();
    if (table[raw] || Object.keys(table).some(function (o) { return normalizeVersionKey(o) === normalizeVersionKey(raw); })) return raw;
    var disp = entry.newVersion || raw;
    for (var old in table) if (normalizeVersionKey(table[old]) === normalizeVersionKey(disp)) return old;
    return "";
  }
  function displayVersion(entry) {
    if (!entry) return "";
    return entry.newVersion || mappedVersion(entry.env, entry.version);
  }
  function annotateVersion(entry) {
    var e = Object.assign({}, entry);
    e.env = e.env === "formal" ? "formal" : "test";
    e.legacyVersion = legacyVersionOf(e);
    e.newVersion = e.newVersion || mappedVersion(e.env, e.version);
    return e;
  }
  function historyKey(e) { /* 同環境新舊/別名合併：v39.1=v39.1.0=v5.1.0；不同 env 不合併 */
    var a = annotateVersion(e || {});
    return a.env + ":" + normalizeVersionKey(a.newVersion || a.version);
  }
  /* 合併靜態/動態發布/管理員補登：同 env+version（含別名）去重，補登 > 動態 > 靜態；
     不同 env 不合併。補登覆蓋內容時保留動態有效 seq（及 publishedAt），
     否則進詳細無 seq 可標、紅點永遠不消。歷史條目 popup=false、不進 meta 判定。 */
  function mergeHistory(staticList, dynamicList, backfillList) {
    var map = {};
    function put(e, rank) {
      if (!e || !e.version) return;
      var k = historyKey(e);
      if (!map[k] || rank >= map[k]._rank) {
        var prev = map[k];
        var next = Object.assign({}, annotateVersion(e), { historical: true, popup: false, _rank: rank });
        if (prev) {
          if (validSeq(prev.seq) && prev.seq >= 1 &&
              (!validSeq(next.seq) || next.seq < prev.seq)) next.seq = prev.seq;
          if (next.publishedAt == null && prev.publishedAt != null) next.publishedAt = prev.publishedAt;
        }
        map[k] = next;
      } else if (validSeq(e.seq) && e.seq >= 1 &&
                 (!validSeq(map[k].seq) || e.seq > map[k].seq)) {
        map[k].seq = e.seq; /* 低優先來源的有效 seq 也不得遺失 */
      }
    }
    (staticList || []).forEach(function (e) { put(e, 1); });
    (dynamicList || []).forEach(function (e) { put(e, 2); });
    (backfillList || []).forEach(function (e) { put(e, 3); });
    return Object.keys(map).map(function (k) { var e = map[k]; delete e._rank; return e; })
      .sort(function (a, b) {
        if (a.env !== b.env) return a.env === "test" ? -1 : 1;
        return compareVersion(displayVersion(a), displayVersion(b));
      });
  }
  /* 公開搜尋（玩家視角）：隱藏筆完全不顯示，只認新版號與公開內容，
     原版號僅內部映射追溯，不進公開搜尋。 */
  function searchHistory(list, query, env) {
    var q = String(query || "").trim().toLowerCase();
    return (list || []).filter(function (e) {
      if (e.publicHidden) return false;
      if (env && e.env !== env) return false;
      if (!q) return true;
      var hay = [displayVersion(e), e.env === "formal" ? "正式版" : "測試版", e.title, e.date].concat((e.items || []).map(function (i) { return i.category + " " + (CATEGORY_LABELS[normalizeCategory(i.category)] || "") + " " + i.text; }))
        .join(" ").toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  /* 主版本圖鑑 v1–v5：大更新才升主版本，子版本歸主版本詳細頁。
     歸檔區間（正式/測試共用）：1–7→v1、8–22→v2、23–33→v3、34–38→v4、
     39→v5、40 起→v6（未來重大改版）；無法解析（正式初版）歸 v1。
     原始紀錄不刪不改，主版本僅為呈現層。 */
  var MAIN_VERSIONS = [
    { id: "v6", name: "重大改版", summary: "下一個重大改版" },
    { id: "v5", name: "寵物養成與跨版本匯入", summary: "換版本時，先看兩邊的差異，再決定哪些資料要帶過去。" },
    { id: "v4", name: "問題回報可以接著聊", summary: "想補充問題時，打開原本的回報就能接著說。" },
    { id: "v3", name: "追蹤我的回報", summary: "回報送出後，隨時回來查看處理進度。" },
    { id: "v2", name: "常用工具排前面", summary: "把最常用的計算機放在最順手的位置。" },
    { id: "v1", name: "從刷怪到四大計算機", summary: "從刷怪開始，慢慢把四種常用計算放在同一個地方。" }
  ];
  function mainVersionOf(entry) {
    var v = parseVersion(displayVersion(entry));
    if (!v) return "v1";
    return "v" + Math.max(1, v[0]);
  }
  function groupMainVersions(list, env) {
    var byId = {};
    /* 環境標示只計當前環境：傳入 env 時先過濾，badge/筆數/最新皆不混另一環境。 */
    (list || []).filter(function (e) { return !e.publicHidden && (!env || e.env === env); }).forEach(function (e) {
      var id = mainVersionOf(e);
      (byId[id] = byId[id] || []).push(e);
    });
    return MAIN_VERSIONS.filter(function (m) { return byId[m.id] && byId[m.id].length; })
      .map(function (m) {
        var entries = byId[m.id].slice().sort(function (a, b) {
          return compareVersion(displayVersion(a), displayVersion(b));
        });
        var formalOnly = entries.every(function (e) { return e.env === "formal"; });
        var testOnly = entries.every(function (e) { return e.env !== "formal"; });
        var name = formalOnly && m.id === "v3" ? "問題回報可以接著聊" : m.name;
        var summary = formalOnly && m.id === "v3" ? "想補充問題時，打開原本的回報就能接著說。" : (m.summary || "");
        var badge = "";
        if (formalOnly || testOnly) {
          var lo = displayVersion(entries[entries.length - 1]);
          var hi = displayVersion(entries[0]);
          badge = (formalOnly ? "正式版 " : "測試版 ") + (lo === hi ? hi : lo + "–" + hi);
        }
        return { id: m.id, name: name, badge: badge, summary: summary, entries: entries, latest: entries[0] };
      });
  }
  /* 管理員補登驗證：env/version/date/title/items 白名單，popup 強制 false。 */
  function validateHistorical(input) {
    input = input || {};
    var errors = [];
    var env = input.env === "formal" ? "formal" : (input.env === "test" ? "test" : "");
    if (!env) errors.push("env 須為 test 或 formal");
    var version = typeof input.version === "string" ? input.version.trim() : "";
    if (!version || charLen(version) > LIMITS.version) errors.push("version 須為 1–" + LIMITS.version + " 字");
    var date = typeof input.date === "string" ? input.date.trim() : "";
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push("date 須為 YYYY-MM-DD 或留空（待確認）");
    var v = validateInput({ version: version || "v0", title: input.title, items: input.items, popup: false });
    errors = errors.concat(v.errors.filter(function (e) { return e.indexOf("version") !== 0; }));
    return { ok: errors.length === 0, errors: errors,
      value: { env: env, version: version, date: date, title: v.value.title,
        items: v.value.items, historical: true, popup: false } };
  }

  function mergeReadSeq(a, b) {
    var x = validSeq(a) ? a : 0, y = validSeq(b) ? b : 0;
    return Math.max(x, y);
  }

  /* 紅點/彈窗判定（23.4）：hasRecord=false 為首次使用，只看最新版。 */
  function decideUnread(meta, readSeq, hasRecord) {
    if (!meta || !validSeq(meta.latestSeq) || meta.latestSeq === 0) {
      return { unread: false, popup: false, firstUse: !hasRecord, advanceTo: null };
    }
    if (!hasRecord) {
      if (meta.latestPopup) return { unread: true, popup: true, firstUse: true, advanceTo: null };
      return { unread: false, popup: false, firstUse: true, advanceTo: meta.latestSeq };
    }
    var read = validSeq(readSeq) ? readSeq : 0;
    var unread = meta.latestSeq > read;
    return { unread: unread, popup: unread && meta.latestPopup === true, firstUse: false, advanceTo: null };
  }

  function shouldSync(lastAt, now, force) {
    if (force) return true;
    if (!lastAt) return true;
    return now - lastAt >= CONFIG.focusThrottleMs;
  }

  /* 快取失效（23.5/25.2）：revision 不同即失效，含單獨 bump。 */
  function cacheValid(cache, meta) {
    return !!(cache && meta && isInt(cache.revision) && cache.revision === meta.revision);
  }

  /* 刪除預查分類（25.1）：seqsDesc 為伺服器預查 orderBy seq desc limit 2 的 seq 陣列。 */
  function classifyPrecheck(seqsDesc, target) {
    var seqs = Array.isArray(seqsDesc) ? seqsDesc.filter(function (n) { return isInt(n) && n >= 1; }) : [];
    if (!seqs.length) return { kind: "requery", candidateSeq: null };
    if (seqs[0] > target) return { kind: "non-latest", candidateSeq: null };
    if (seqs[0] === target && seqs.length >= 2 && seqs[1] < target) {
      return { kind: "latest-candidate", candidateSeq: seqs[1] };
    }
    if (seqs.length === 1 && seqs[0] === target) return { kind: "latest-only", candidateSeq: null };
    return { kind: "requery", candidateSeq: null }; /* 首筆 < target 等異常：不得推定歸零 */
  }

  /* 刪除交易內判定（25.1 + 25.5）。candidate：undefined=預查未取（未知）、
     null=預查恰一筆（無候選）、物件=候選文件資料、false=候選文件不存在。 */
  function planDelete(input) {
    var target = input.target, meta = input.meta, pre = input.precheck || { kind: "requery" };
    if (!input.targetExists) return { action: "idempotent" };
    if (!meta || !validSeq(meta.latestSeq) || !validSeq(meta.maxSeq)) return { action: "inconsistent" };
    if (meta.latestSeq > target) {
      return { action: "delete-non-latest", meta: {
        maxSeq: meta.maxSeq, latestSeq: meta.latestSeq,
        latestVersion: meta.latestVersion, latestPopup: meta.latestPopup } };
    }
    if (meta.latestSeq < target) return { action: "inconsistent" };
    /* meta.latestSeq === target：刪最新 */
    if (pre.kind === "non-latest") return { action: "requery" }; /* 25.5：候選未知，禁止歸零/刪非最新 */
    if (pre.kind === "latest-only") {
      return { action: "delete-latest-zero", meta: {
        maxSeq: meta.maxSeq, latestSeq: 0, latestVersion: "", latestPopup: false } };
    }
    if (pre.kind === "latest-candidate") {
      var c = input.candidate;
      if (!c || !isInt(c.seq) || c.seq >= target) return { action: "requery" }; /* 候選同時被刪：禁止歸零 */
      return { action: "delete-latest", meta: {
        maxSeq: meta.maxSeq, latestSeq: c.seq,
        latestVersion: c.version, latestPopup: c.popup === true } };
    }
    return { action: "requery" };
  }

  function planPublish(meta, value) {
    var seq = (meta && validSeq(meta.maxSeq) ? meta.maxSeq : 0) + 1;
    return {
      seq: seq,
      entry: { seq: seq, version: value.version, title: value.title, items: value.items, popup: value.popup },
      meta: { maxSeq: seq, latestSeq: seq, latestVersion: value.version, latestPopup: value.popup }
    };
  }

  /* 編輯已發布：seq/version/publishedAt 不可改（Rules 強制）；改版名須發布新版。 */
  function planEdit(meta, entry, value) {
    if (!entry || !isInt(entry.seq)) return { ok: false, errors: ["條目不存在"] };
    if (value.version !== entry.version) return { ok: false, errors: ["version 發布後不可改，改版名請發布新版"] };
    var isLatest = !!(meta && meta.latestSeq === entry.seq);
    return {
      ok: true, isLatest: isLatest,
      entryUpdate: { title: value.title, items: value.items, popup: value.popup },
      meta: isLatest
        ? { maxSeq: meta.maxSeq, latestSeq: meta.latestSeq, latestVersion: entry.version, latestPopup: value.popup }
        : { maxSeq: meta.maxSeq, latestSeq: meta.latestSeq, latestVersion: meta.latestVersion, latestPopup: meta.latestPopup }
    };
  }

  /* 彈窗已讀綁定實際呈現條目 seq（第一次獨立驗收修正 1）：閱讀期間發布新版/
     編輯/刪除/重同步改變 meta.latestSeq，關閉也只標彈窗當下顯示的那一版；
     無綁定（null/0/非整數）不推進，紅點保留。 */
  function resolvePopupReadSeq(popupSeq, meta) {
    void meta; /* 刻意不看 meta.latestSeq，避免誤標未實際閱讀的新版 */
    return isInt(popupSeq) && popupSeq >= 1 ? popupSeq : 0;
  }

  /* 帳號世代守衛（修正 2）：auth 變更遞增 generation，舊 token 一律失效，
     延遲回應/舊帳號回寫以 isCurrent 丟棄，不帶入新帳號狀態。 */
  function createSessionGuard() {
    var generation = 0, uid = null;
    function token() { return { generation: generation, uid: uid }; }
    return {
      begin: function (nextUid) { generation++; uid = nextUid || null; return token(); },
      switchTo: function (nextUid) { generation++; uid = nextUid || null; return token(); },
      isCurrent: function (tok) {
        return !!tok && tok.generation === generation && tok.uid === uid;
      },
      current: token
    };
  }

  function requeryError() {
    var e = new Error("changelog-requery"); e.code = "changelog-requery"; return e;
  }
  function isRequery(e) { return !!(e && e.code === "changelog-requery"); }

  /* ---------- Firestore 操作（compat 介面；db/deps 可注入供離線模擬） ---------- */
  function refs(db) {
    return {
      col: db.collection(CONFIG.collection),
      drafts: db.collection(CONFIG.draftsCollection),
      history: db.collection(CONFIG.historyCollection),
      meta: db.collection("public").doc(CONFIG.metaDoc),
      users: db.collection(CONFIG.usersCollection)
    };
  }
  function snapData(snap) { return snap && snap.exists ? snap.data() : null; }

  function bootstrapMeta(db, deps) {
    var r = refs(db);
    return db.runTransaction(function (tx) {
      return tx.get(r.meta).then(function (snap) {
        if (snap.exists) return false;
        var data = { maxSeq: 0, latestSeq: 0, latestVersion: "", latestPopup: false,
          revision: 1, updatedAt: deps.serverTimestamp() };
        if (tx.create) tx.create(r.meta, data); else tx.set(r.meta, data);
        return true;
      });
    });
  }

  function publishEntry(db, input, deps) {
    var v = validateInput(input);
    if (!v.ok) return Promise.reject(new Error(v.errors.join("；")));
    var r = refs(db);
    return bootstrapMeta(db, deps).then(function () {
      return db.runTransaction(function (tx) {
        return tx.get(r.meta).then(function (snap) {
          var meta = snapData(snap);
          if (!meta) throw new Error("meta 不存在，請重新整理後再發布");
          var plan = planPublish(meta, v.value);
          var entry = Object.assign({}, plan.entry, {
            publishedAt: deps.serverTimestamp(), updatedAt: deps.serverTimestamp() });
          var ref = r.col.doc(String(plan.seq));
          if (tx.create) tx.create(ref, entry); else tx.set(ref, entry);
          tx.update(r.meta, Object.assign({}, plan.meta, {
            revision: meta.revision + 1, updatedAt: deps.serverTimestamp() }));
          return plan.seq;
        });
      });
    });
  }

  function editEntry(db, seq, input, deps) {
    var v = validateInput(input);
    if (!v.ok) return Promise.reject(new Error(v.errors.join("；")));
    var r = refs(db), ref = r.col.doc(String(seq));
    return db.runTransaction(function (tx) {
      return Promise.all([tx.get(r.meta), tx.get(ref)]).then(function (snaps) {
        var meta = snapData(snaps[0]), entry = snapData(snaps[1]);
        if (!meta) throw new Error("meta 不存在，請重新整理");
        if (!entry) throw new Error("條目已被刪除，請重新整理");
        var plan = planEdit(meta, entry, v.value);
        if (!plan.ok) throw new Error(plan.errors.join("；"));
        tx.update(ref, Object.assign({}, plan.entryUpdate, { updatedAt: deps.serverTimestamp() }));
        tx.update(r.meta, Object.assign({}, plan.meta, {
          revision: meta.revision + 1, updatedAt: deps.serverTimestamp() }));
        return seq;
      });
    });
  }

  /* 刪除（25.1/25.5）：伺服器預查 → 交易讀 meta/target/候選 → 判定；
     requery 中止後重新預查，上限 CONFIG.maxRequery 次。 */
  function deleteEntry(db, target, deps) {
    target = Number(target);
    if (!isInt(target) || target < 1) return Promise.reject(new Error("seq 不合法"));
    var r = refs(db), ref = r.col.doc(String(target));
    var attempt = 0;
    function once() {
      attempt++;
      return r.col.orderBy("seq", "desc").limit(2).get({ source: "server" }).then(function (snap) {
        var seqs = [];
        snap.forEach(function (d) { seqs.push(d.data().seq); });
        var pre = classifyPrecheck(seqs, target);
        if (pre.kind === "requery") {
          /* 預查異常先確認目標是否已被同時刪除（冪等結束、不 bump）；
             目標仍存在才依 25.1 中止重查，絕不推定歸零。 */
          return ref.get().then(function (targetSnap) {
            if (!targetSnap.exists) return { action: "idempotent", attempts: attempt };
            throw requeryError();
          });
        }
        return db.runTransaction(function (tx) {
          var reads = [tx.get(r.meta), tx.get(ref)];
          if (pre.kind === "latest-candidate") reads.push(tx.get(r.col.doc(String(pre.candidateSeq))));
          return Promise.all(reads).then(function (snaps) {
            var meta = snapData(snaps[0]);
            var candidate = pre.kind === "latest-candidate" ? (snapData(snaps[2]) || false) : undefined;
            var plan = planDelete({
              target: target, meta: meta, precheck: pre,
              targetExists: !!(snaps[1] && snaps[1].exists), candidate: candidate
            });
            if (plan.action === "requery") throw requeryError();
            if (plan.action === "inconsistent") {
              throw new Error("meta 與條目不一致，已中止刪除，請重新整理或人工核對");
            }
            if (plan.action === "idempotent") return { action: plan.action, attempts: attempt };
            tx.delete(ref);
            tx.update(r.meta, Object.assign({}, plan.meta, {
              revision: meta.revision + 1, updatedAt: deps.serverTimestamp() }));
            return { action: plan.action, attempts: attempt, meta: plan.meta };
          });
        });
      }).catch(function (e) {
        if (isRequery(e)) {
          if (attempt >= CONFIG.maxRequery) {
            throw new Error("刪除狀態持續變動，已中止，請重新整理後再試");
          }
          return once();
        }
        throw e;
      });
    }
    return once();
  }

  /* 單獨 revision bump（25.2 快取失效，四欄不變）。 */
  function bumpRevision(db, deps) {
    var r = refs(db);
    return db.runTransaction(function (tx) {
      return tx.get(r.meta).then(function (snap) {
        var meta = snapData(snap);
        if (!meta) throw new Error("meta 不存在");
        tx.update(r.meta, { revision: meta.revision + 1, updatedAt: deps.serverTimestamp() });
        return meta.revision + 1;
      });
    });
  }

  function saveDraft(db, id, input, deps) {
    var v = validateInput(input, { draft: true });
    if (!v.ok) return Promise.reject(new Error(v.errors.join("；")));
    var r = refs(db);
    var ref = id ? r.drafts.doc(String(id)) : r.drafts.doc();
    var data = Object.assign({}, v.value, { updatedAt: deps.serverTimestamp() });
    return ref.set(data).then(function () { return ref.id; });
  }
  function deleteDraft(db, id) { return refs(db).drafts.doc(String(id)).delete(); }
  function listDrafts(db) {
    return refs(db).drafts.get().then(function (snap) {
      var out = [];
      snap.forEach(function (d) { out.push(Object.assign({ id: d.id }, d.data())); });
      return out;
    });
  }
  function listEntries(db, cursor) {
    var q = refs(db).col.orderBy("seq", "desc").limit(CONFIG.pageSize);
    if (cursor) q = q.startAfter(cursor);
    return q.get().then(function (snap) {
      var out = [], last = null;
      snap.forEach(function (d) { out.push(d.data()); last = d; });
      return { entries: out, cursor: out.length === CONFIG.pageSize ? last : null };
    });
  }

  function listHistorical(db) {
    return refs(db).history.get().then(function (snap) {
      var out = []; snap.forEach(function (d) { out.push(Object.assign({ id: d.id }, d.data())); });
      return out;
    });
  }
  /* 補登只寫歷史集合，不碰 meta/latestSeq/已讀，故不觸發彈窗與紅點。 */
  function saveHistorical(db, input, deps) {
    var v = validateHistorical(input);
    if (!v.ok) return Promise.reject(new Error(v.errors.join("；")));
    var id = v.value.env + "-" + v.value.version.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
    var data = Object.assign({}, v.value, { updatedAt: deps.serverTimestamp() });
    return refs(db).history.doc(id).set(data).then(function () { return id; });
  }
  function deleteHistorical(db, id) { return refs(db).history.doc(String(id)).delete(); }
  function getMeta(db) { return refs(db).meta.get().then(snapData); }
  function getEntry(db, seq) { return refs(db).col.doc(String(seq)).get().then(snapData); }

  /* 已讀推進（23.4）：只增不減、merge 單欄位；被 Rules 拒（舊值）時重讀取 max，不阻擋。 */
  function markReadCloud(db, uid, seq) {
    if (!uid || !validSeq(seq)) return Promise.resolve(0);
    var ref = refs(db).users.doc(uid);
    return ref.get().then(function (snap) {
      var cur = snap.exists && validSeq(snap.data().changelogReadSeq) ? snap.data().changelogReadSeq : 0;
      if (seq <= cur) return cur;
      return ref.set({ changelogReadSeq: seq }, { merge: true }).then(function () { return seq; });
    }).catch(function (e) {
      if (e && e.code === "permission-denied") {
        return ref.get().then(function (snap) {
          return snap.exists && validSeq(snap.data().changelogReadSeq) ? snap.data().changelogReadSeq : seq;
        }).catch(function () { return seq; });
      }
      throw e;
    });
  }
  function readCloudSeq(db, uid) {
    if (!uid) return Promise.resolve(null);
    return refs(db).users.doc(uid).get().then(function (snap) {
      if (!snap.exists || !validSeq(snap.data().changelogReadSeq)) return null;
      return snap.data().changelogReadSeq;
    });
  }

  var api = {
    CONFIG: CONFIG, CATEGORIES: CATEGORIES, CATEGORY_LABELS: CATEGORY_LABELS,
    CATEGORY_ALIASES: CATEGORY_ALIASES, normalizeCategory: normalizeCategory, CATEGORY_COLORS: CATEGORY_COLORS,
    groupItems: groupItems, parsePaste: parsePaste, LIMITS: LIMITS,
    parseVersion: parseVersion, compareVersion: compareVersion,
    VERSION_MAP: VERSION_MAP, mappedVersion: mappedVersion, displayVersion: displayVersion, legacyVersionOf: legacyVersionOf, annotateVersion: annotateVersion,
    mergeHistory: mergeHistory, searchHistory: searchHistory,
    MAIN_VERSIONS: MAIN_VERSIONS, mainVersionOf: mainVersionOf, groupMainVersions: groupMainVersions, validateHistorical: validateHistorical,
    validateInput: validateInput, mergeReadSeq: mergeReadSeq,
    decideUnread: decideUnread, shouldSync: shouldSync, cacheValid: cacheValid,
    classifyPrecheck: classifyPrecheck, planDelete: planDelete,
    resolvePopupReadSeq: resolvePopupReadSeq, createSessionGuard: createSessionGuard,
    planPublish: planPublish, planEdit: planEdit,
    bootstrapMeta: bootstrapMeta, publishEntry: publishEntry, editEntry: editEntry,
    deleteEntry: deleteEntry, bumpRevision: bumpRevision,
    saveDraft: saveDraft, deleteDraft: deleteDraft, listDrafts: listDrafts,
    listEntries: listEntries, getMeta: getMeta, getEntry: getEntry,
    listHistorical: listHistorical, saveHistorical: saveHistorical, deleteHistorical: deleteHistorical,
    markReadCloud: markReadCloud, readCloudSeq: readCloudSeq
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

/* ---------- 瀏覽器層 ---------- */
var guard = createSessionGuard();
var state = {
  meta: null, readSeq: 0, hasRecord: false, uid: null, authKnown: false,
  token: null, generation: 0, popupSeq: null,
  lastSyncAt: 0, syncing: false, syncPending: false, syncPendingForce: false,
  syncPromise: null, entryEl: null, dotEl: null,
  popupEl: null, historyEl: null, channelEl: null, popupDismissedSeq: null,
  lastFocus: null, deferTimer: 0,
  cache: null, historyCursor: null, historyEntries: []
};

function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function lsRemove(k) { try { localStorage.removeItem(k); } catch (e) {} }
function guestRead() {
  var v = lsGet(CONFIG.readKey);
  return v === null ? null : (validSeq(Number(v)) ? Number(v) : null);
}
function pendingKey(uid) { return CONFIG.readKey + ":" + uid; }
function pendingRead(uid) {
  var v = uid ? lsGet(pendingKey(uid)) : null;
  return v === null ? null : (validSeq(Number(v)) ? Number(v) : null);
}
function loadCache() {
  try { state.cache = JSON.parse(lsGet(CONFIG.cacheKey) || "null"); } catch (e) { state.cache = null; }
  return state.cache;
}
function saveCache() {
  if (!state.meta) return;
  var entries = state.historyEntries.length ? state.historyEntries.slice(0, CONFIG.pageSize)
    : (state.cache && cacheValid(state.cache, state.meta) ? state.cache.entries || [] : []);
  state.cache = { revision: state.meta.revision, latestSeq: state.meta.latestSeq,
    entries: entries, cachedAt: Date.now() };
  lsSet(CONFIG.cacheKey, JSON.stringify(state.cache));
}

function fb() {
  if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return null;
  try {
    return { db: firebase.firestore(), auth: firebase.auth(),
      deps: { serverTimestamp: function () { return firebase.firestore.FieldValue.serverTimestamp(); } } };
  } catch (e) { return null; }
}
function currentUid() {
  var f = fb();
  var u = f && f.auth ? f.auth.currentUser : null;
  return u ? u.uid : null;
}
function isCurrent(token) { return guard.isCurrent(token); }

function injectStyle() {
  if (document.getElementById("changelog-style")) return;
  var s = document.createElement("style");
  s.id = "changelog-style";
  s.textContent =
    ".changelog-entry{position:relative}" +
    ".changelog-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#e5484d;margin-left:7px;vertical-align:middle}" +
    ".changelog-dot[hidden]{display:none}" +
    ".changelog-overlay{position:fixed;inset:0;z-index:90;background:rgba(8,10,28,.55);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".changelog-overlay[hidden]{display:none}" +
    ".changelog-dialog{background:var(--surface,#fff);color:var(--ink,#1c1f38);border:1px solid var(--line,#aab0d4);border-radius:16px;max-width:560px;width:100%;max-height:85vh;overflow-y:auto;padding:20px;box-shadow:0 16px 48px rgba(0,0,0,.35)}" +
    ".changelog-dialog h2{margin:0 0 4px;font-size:1.25rem}" +
    ".changelog-dialog .cl-meta{color:var(--muted,#5d6285);font-size:.85rem;margin-bottom:12px}" +
    ".changelog-dialog .cl-entry{border-top:1px solid var(--line,#aab0d4);padding:12px 0}" +
    ".changelog-dialog .cl-entry:first-of-type{border-top:none}" +
    ".changelog-dialog .cl-ver{font-weight:900;color:var(--accent,#3d4196)}" +
    ".cl-entry ul.cl-items{margin:2px 0 10px;padding-left:1.35em;line-height:1.65;list-style:disc}" +
    ".cl-entry .cl-cat-head{font-weight:800;margin:10px 0 2px;font-size:1rem}" +
    ".cl-entry .cl-ver{font-weight:900;color:var(--accent,#3d4196)}" +
    ".cl-entry .cl-meta{color:var(--muted,#5d6285);font-size:.85rem}" +
    "@media(max-width:560px){.changelog-overlay{padding:8px}.changelog-dialog{padding:14px;max-height:92vh;border-radius:12px}.cl-entry ul.cl-items{padding-left:1.2em;line-height:1.6}.cl-entry .cl-cat-head{margin:8px 0 2px}}" +
    ".changelog-dialog .cl-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}" +
    ".changelog-dialog button{border:1px solid var(--line,#aab0d4);background:var(--surface-2,#f2f3fa);color:var(--accent,#3d4196);border-radius:10px;font-weight:700;cursor:pointer;padding:8px 16px;min-height:2.5rem;font:inherit}" +
    ".changelog-dialog .cl-note{color:var(--muted,#5d6285);font-size:.85rem;line-height:1.55}" +
    ".cl-search{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--line,#aab0d4);border-radius:10px;font:inherit;background:var(--surface-2,#f2f3fa);color:inherit;margin:8px 0}" +
    ".cl-tabs{display:flex;gap:8px;margin:4px 0 8px}.cl-tabs button[aria-pressed='true']{background:var(--accent,#3d4196);color:#fff}" +
    ".cl-hist-head{width:100%;text-align:left;display:flex;justify-content:space-between;gap:8px;align-items:center}" +
    ".changelog-dialog.cl-history-dialog{max-width:860px}" +
    ".cl-card-grid{position:relative;display:flex;flex-direction:column;gap:12px;margin:14px 0 4px 10px;padding-left:26px}" +
    ".cl-card-grid::before{content:'';position:absolute;left:7px;top:10px;bottom:10px;width:2px;background:linear-gradient(180deg,var(--accent,#3d4196),transparent)}" +
    ".cl-card{position:relative;text-align:left;display:flex;flex-direction:column;gap:4px;align-items:flex-start;width:100%;text-decoration:none;color:inherit;box-sizing:border-box}" +
    ".cl-channel a.cl-back{display:inline-block;border:1px solid var(--line,#aab0d4);background:var(--surface-2,#f2f3fa);color:var(--accent,#3d4196);border-radius:10px;font-weight:700;padding:8px 16px;min-height:2.5rem;text-decoration:none}" +
    ".cl-card::before{content:'';position:absolute;left:-25px;top:18px;width:12px;height:12px;border-radius:50%;background:var(--accent,#3d4196);box-shadow:0 0 0 3px var(--card,#fff)}" +
    ".cl-card:first-child::before{width:16px;height:16px;left:-27px}" +
    ".cl-card .cl-card-ver{font-weight:900;font-size:1.05rem;color:var(--accent,#3d4196)}" +
    ".cl-card .cl-card-title{font-weight:700;line-height:1.45}" +
    ".cl-card .cl-card-meta{color:var(--muted,#5d6285);font-size:.82rem}" +
    ".cl-card .cl-card-sum{color:var(--muted,#5d6285);font-size:.86rem;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
    ".cl-channel{background:var(--surface,#fff);color:var(--ink,#1c1f38);border:1px solid var(--line,#aab0d4);border-radius:16px;padding:20px;box-shadow:var(--shadow,0 8px 24px rgba(0,0,0,.12))}" +
    ".cl-channel h2{margin:0 0 4px;font-size:1.25rem}" +
    ".cl-channel button{border:1px solid var(--line,#aab0d4);background:var(--surface-2,#f2f3fa);color:var(--accent,#3d4196);border-radius:10px;font-weight:700;cursor:pointer;padding:8px 16px;min-height:2.5rem;font:inherit}" +
    ".cl-channel .cl-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}" +
    ".cl-channel .cl-note{color:var(--muted,#5d6285);font-size:.85rem;line-height:1.55}" +
    "@media(max-width:560px){.cl-channel{padding:14px;border-radius:12px}}" +
    ".cl-env{font-size:.78rem;border:1px solid var(--line,#aab0d4);border-radius:999px;padding:1px 8px;white-space:nowrap}";
  document.head.appendChild(s);
}

function renderDot() {
  if (!state.dotEl) return;
  var d = decideUnread(state.meta, state.readSeq, state.hasRecord);
  state.dotEl.hidden = !d.unread;
  if (state.entryEl) {
    state.entryEl.setAttribute("aria-label", d.unread ? "更新日誌（有未讀更新）" : "更新日誌");
  }
}

/* 側欄底部入口（供 sidebar 整合呼叫；未呼叫時 init 自動掛到 #sidebar 底部）。
   紅點不顯示數字。重複呼叫回傳同一元素。 */
/* 頻道頁相對路徑：由 changelog.js script src 前綴推導（各頁深度不同）。 */
function channelUrl(version) {
  var prefix = "";
  var scripts = document.querySelectorAll("script[src]");
  for (var i = 0; i < scripts.length; i++) {
    var src = scripts[i].getAttribute("src") || "";
    var m = src.match(/^(.*)shared\/changelog\.js(\?|$)/);
    if (m) { prefix = m[1]; break; }
  }
  var main = version && /^v(\d+)/.test(version) ? "v" + RegExp.$1 + "/" : "";
  return prefix + encodeURIComponent("更新日誌") + "/" + main;
}
function mountSidebarEntry(container) {
  injectStyle();
  if (state.entryEl && state.entryEl.isConnected) return state.entryEl;
  var host = container || document.getElementById("sidebar");
  if (!host) return null;
  var a = document.createElement("a");
  a.href = channelUrl(); /* 永久入口進獨立頻道頁，不開彈窗 */
  a.className = "changelog-entry";
  a.id = "changelog-entry";
  a.textContent = "📖 更新日誌";
  var dot = document.createElement("span");
  dot.className = "changelog-dot";
  dot.hidden = true;
  dot.setAttribute("aria-hidden", "true");
  a.appendChild(dot);
  function openFromSidebar() { location.href = channelUrl(); }
  /* 永久入口：左選單版本標籤（.brand）正下方，全員含訪客可見，不參與排序 */
  var brand = host.querySelector(".brand");
  if (brand && brand.parentNode === host) host.insertBefore(a, brand.nextSibling);
  else host.appendChild(a);
  /* 版本標籤本身可點開歷史（唯讀），鍵盤 Enter/Space 支援 */
  var badge = host.querySelector(".test-badge,.formal-badge,.version-badge");
  if (badge && !badge.__changelogBound) {
    badge.__changelogBound = true;
    badge.setAttribute("role", "button");
    badge.setAttribute("tabindex", "0");
    badge.setAttribute("aria-label", "查看更新日誌");
    badge.style.cursor = "pointer";
    badge.addEventListener("click", function (e) { e.preventDefault(); openFromSidebar(); });
    badge.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFromSidebar(); }
    });
  }
  state.entryEl = a; state.dotEl = dot;
  renderDot();
  return a;
}

function fmtDate(ts) {
  try {
    var d = ts && ts.toDate ? ts.toDate() : (ts ? new Date(ts) : null);
    return d && !isNaN(d) ? d.toLocaleDateString("zh-TW") : "";
  } catch (e) { return ""; }
}
/* 以 textContent 渲染條目（管理員預覽共用），不注入 HTML。 */
function renderEntry(container, entry) {
  var box = document.createElement("div");
  box.className = "cl-entry";
  var head = document.createElement("div");
  var ver = document.createElement("span");
  ver.className = "cl-ver";
  ver.textContent = displayVersion(entry) || ""; head.appendChild(ver); /* 公開只顯示新版號 */
  head.appendChild(document.createTextNode(" " + (entry.title || "")));
  box.appendChild(head);
  var date = fmtDate(entry.publishedAt);
  if (date) {
    var m = document.createElement("div");
    m.className = "cl-meta"; m.textContent = date;
    box.appendChild(m);
  }
  /* 分類分組渲染：管理員預覽與玩家彈窗/歷史共用同一函式，版式統一。 */
  groupItems(entry.items).forEach(function (g) {
    var h = document.createElement("div");
    h.className = "cl-cat-head";
    h.setAttribute("data-category", g.category);
    h.style.color = CATEGORY_COLORS[g.category];
    h.textContent = CATEGORY_LABELS[g.category] || g.category;
    box.appendChild(h);
    var ul = document.createElement("ul");
    ul.className = "cl-items";
    g.items.forEach(function (it) {
      var li = document.createElement("li");
      li.textContent = (it && it.text) || "";
      ul.appendChild(li);
    });
    box.appendChild(ul);
  });
  container.appendChild(box);
  return box;
}

function makeDialog(label) {
  injectStyle();
  var overlay = document.createElement("div");
  overlay.className = "changelog-overlay";
  var dialog = document.createElement("div");
  dialog.className = "changelog-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", label);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
  return { overlay: overlay, dialog: dialog };
}
function closeDialog(which) {
  var el = which === "popup" ? state.popupEl : state.historyEl;
  if (!el || el === state.channelEl) return false; /* 頻道頁不關閉移除 */
  el.remove();
  if (which === "popup") { state.popupEl = null; state.popupSeq = null; }
  else state.historyEl = null;
  if (state.lastFocus && state.lastFocus.isConnected) state.lastFocus.focus();
  return true;
}
/* Esc 逐層：日誌彈窗為最上層時只關它，不連帶側欄（capture + stopPropagation）。 */
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  if (state.historyEl && state.historyEl !== state.channelEl) { e.preventDefault(); e.stopPropagation(); closeDialog("history"); }
  else if (state.popupEl) { e.preventDefault(); e.stopPropagation(); dismissPopup(); }
}, true);

/* 帳號切換清舊狀態（修正 2）：遞增世代使所有在途請求失效，關舊彈窗/歷史
   （不標已讀到新帳號）、清 meta/readSeq/hasRecord/紅點/歷史與延後彈窗。 */
function clearSession(uid) {
  state.token = guard.switchTo(uid);
  state.generation = state.token.generation;
  state.uid = uid;
  state.meta = null;
  state.readSeq = 0;
  state.hasRecord = false;
  state.lastSyncAt = 0;
  state.cache = null;
  state.historyEntries = [];
  state.historyCursor = null;
  clearTimeout(state.deferTimer);
  state.popupDismissedSeq = null;
  if (state.channelEl) { state.historyEl = null; state.channelEl.textContent = ""; }
  else closeDialog("history");
  closeDialog("popup");
  renderDot();
  if (state.channelEl) openHistory(null, state.channelEl); /* 帳號切換後以新身分重渲染頻道 */
}
function handleAuthChange(rawUid) {
  var uid = !rawUid || rawUid === "guest" ? null : rawUid;
  if (state.authKnown && uid === state.uid) return; /* 雙事件/同帳號重複通知不重清 */
  state.authKnown = true;
  clearSession(uid);
  sync(true); /* 同步進行中則排隊（pending），舊結果丟棄後重跑新帳號 */
}

function advanceRead(seq, opts) {
  var token = (opts && opts.token) || state.token;
  if (token && !isCurrent(token)) return Promise.resolve(state.readSeq); /* 過期呼叫不寫入 */
  if (!validSeq(seq) || (seq <= state.readSeq && state.hasRecord && !(opts && opts.flush))) {
    if (validSeq(seq)) state.hasRecord = true;
    renderDot();
    return Promise.resolve(state.readSeq);
  }
  state.readSeq = mergeReadSeq(state.readSeq, seq);
  state.hasRecord = true;
  renderDot();
  var uid = state.uid;
  if (!uid) { lsSet(CONFIG.readKey, String(state.readSeq)); return Promise.resolve(state.readSeq); }
  lsSet(pendingKey(uid), String(state.readSeq)); /* 離線佇列：分 uid，上線 max 合併 */
  var f = fb();
  if (!f) return Promise.resolve(state.readSeq);
  var target = state.readSeq;
  return markReadCloud(f.db, uid, target).then(function (cloud) {
    if (!isCurrent(token)) {
      /* 已切換帳號：雲端寫入只落舊 uid 文件（正確歸屬），
         不回寫新帳號 state/紅點；舊 uid pending 已同步則清除。 */
      if (cloud >= target) lsRemove(pendingKey(uid));
      return cloud;
    }
    state.readSeq = mergeReadSeq(state.readSeq, cloud);
    if (cloud >= state.readSeq) lsRemove(pendingKey(uid));
    renderDot();
    return state.readSeq;
  }).catch(function () { return state.readSeq; }); /* 同步失敗不阻擋，下次進站/焦點/online 重試 */
}

/* 彈窗僅通知：關閉不標已讀、紅點與入口保留（關閉不消失）；
   只有進版本詳細才算已讀，列表不標。同版關閉後本工作階段不重彈。 */
function dismissPopup() {
  if (isInt(state.popupSeq)) state.popupDismissedSeq = state.popupSeq;
  closeDialog("popup");
}

function showPopup(entry, token) {
  token = token || state.token;
  if (token && !isCurrent(token)) return;
  if (state.popupEl || state.channelEl || !entry) return; /* 頻道頁內不彈通知 */
  if (isInt(entry.seq) && entry.seq === state.popupDismissedSeq) return;
  /* 與問題回報面板不疊窗：開啟中延後，關閉後再彈（切換帳號時 clearSession 取消）。 */
  if (document.body.classList.contains("pr-open")) {
    clearTimeout(state.deferTimer);
    state.deferTimer = setTimeout(function () { showPopup(entry, token); }, 1000);
    return;
  }
  state.lastFocus = document.activeElement;
  var made = makeDialog("更新日誌");
  state.popupEl = made.overlay;
  state.popupSeq = isInt(entry.seq) && entry.seq >= 1 ? entry.seq : null;
  var h = document.createElement("h2");
  h.textContent = "更新通知";
  made.dialog.appendChild(h);
  var note = document.createElement("p");
  note.className = "cl-note";
  note.textContent = displayVersion(Object.assign({ env: CONFIG.env }, entry)) + " " + (entry.title || "") +
    " 已發布，前往更新日誌查看完整內容。";
  made.dialog.appendChild(note);
  var actions = document.createElement("div");
  actions.className = "cl-actions";
  var go = document.createElement("button");
  go.type = "button"; go.textContent = "前往更新日誌";
  go.addEventListener("click", function () {
    closeDialog("popup"); /* 前往列表不標已讀，進詳細才標 */
    location.href = channelUrl(displayVersion(Object.assign({ env: CONFIG.env }, entry)));
  });
  var ok = document.createElement("button");
  ok.type = "button"; ok.textContent = "關閉";
  ok.addEventListener("click", dismissPopup);
  actions.appendChild(go); actions.appendChild(ok);
  made.dialog.appendChild(actions);
  made.overlay.addEventListener("click", function (e) { if (e.target === made.overlay) dismissPopup(); });
  go.focus();
}

function loadStaticHistory() {
  if (window.ChangelogHistoryData) return Promise.resolve(window.ChangelogHistoryData);
  return new Promise(function (resolve) {
    var src = "";
    var scripts = document.querySelectorAll("script[src]");
    for (var i = 0; i < scripts.length; i++) {
      if (/changelog\.js(\?|$)/.test(scripts[i].getAttribute("src") || "")) { src = scripts[i].src; break; }
    }
    if (!src) { resolve([]); return; }
    var el = document.createElement("script");
    el.src = src.replace(/changelog\.js/, "changelog-history-data.js");
    el.onload = function () { resolve(window.ChangelogHistoryData || []); };
    el.onerror = function () { resolve([]); };
    document.head.appendChild(el);
  });
}

/* 獨立頻道頁渲染（channelEl 容器）與舊彈窗共用同一邏輯；
   頻道模式無遮罩/無關閉鈕，主版本圖鑑 v5→v1 最新置頂。 */
function openHistory(opener, channelEl) {
  if (state.historyEl) return Promise.resolve();
  if (!state.token) { /* 頻道頁可能在首次同步前開啟：先建立世代 token */
    state.uid = currentUid();
    state.authKnown = true; /* 避免首次同步重建 token 使頻道渲染失效 */
    state.token = guard.begin(state.uid);
    state.generation = state.token.generation;
  }
  var token = state.token;
  state.lastFocus = opener || document.activeElement;
  var made;
  if (channelEl) {
    injectStyle();
    channelEl.classList.add("cl-channel");
    channelEl.textContent = "";
    made = { overlay: channelEl, dialog: channelEl };
    state.channelEl = channelEl;
  } else {
    made = makeDialog("更新日誌完整紀錄");
    made.dialog.classList.add("cl-history-dialog");
  }
  state.historyEl = made.overlay;
  var h = document.createElement("h2");
  h.textContent = "更新日誌";
  made.dialog.appendChild(h);
  var search = document.createElement("input");
  search.type = "search"; search.className = "cl-search";
  search.placeholder = "搜尋版本號或關鍵字";
  search.setAttribute("aria-label", "搜尋版本號或關鍵字");
  made.dialog.appendChild(search);
  var tabs = document.createElement("div"); tabs.className = "cl-tabs";
  /* 主版本實體別名目錄乾淨網址（非 modal、不轉址）：測試 更新日誌/v5/、
     正式 更新日誌/正式版/v3/，每目錄皆完整頁面；舊 ?env=&main= 與 ?v=
     僅相容直達、不作 canonical 連結。可返回上一頁、重新整理與分享。 */
  var params = channelEl ? new URLSearchParams(location.search) : new URLSearchParams("");
  var tail = [];
  if (channelEl) {
    try {
      var segs = decodeURIComponent(location.pathname).split("/").filter(Boolean);
      var ci = segs.lastIndexOf("更新日誌");
      if (ci >= 0) tail = segs.slice(ci + 1).filter(function (x) { return x !== "index.html"; });
    } catch (e) { tail = []; }
  }
  var pathEnv = null, pathMain = null;
  if (tail[0] === "正式版") { pathEnv = "formal"; if (/^v\d+$/.test(tail[1] || "")) pathMain = tail[1]; }
  else if (/^v\d+$/.test(tail[0] || "")) { pathEnv = "test"; pathMain = tail[0]; }
  var env = pathEnv || (params.get("env") === "formal" ? "formal"
    : params.get("env") === "test" ? "test"
    : (CONFIG.env === "formal" ? "formal" : "test"));
  var rootPrefix = "";
  for (var ti = 0; ti < tail.length; ti++) rootPrefix += "../";
  function mainUrl(id) {
    return rootPrefix + (env === "formal" ? encodeURIComponent("正式版") + "/" : "") +
      encodeURIComponent(id) + "/";
  }
  function listUrl(targetEnv) {
    var t = targetEnv || env;
    var u = rootPrefix + (t === "formal" ? encodeURIComponent("正式版") + "/" : "");
    return u || "./";
  }
  var scrollRestored = false;
  function saveListScroll() {
    try { sessionStorage.setItem("changelogScroll:" + env, String(window.scrollY || 0)); } catch (e) {}
  }
  function restoreListScroll() {
    if (scrollRestored || pathMain || params.get("main") || params.get("v")) return;
    scrollRestored = true;
    try {
      var y = Number(sessionStorage.getItem("changelogScroll:" + env));
      if (y > 0) {
        sessionStorage.removeItem("changelogScroll:" + env);
        window.requestAnimationFrame(function () { window.scrollTo(0, y); });
      }
    } catch (e) {}
  }
  var tabBtns = {};
  [["test", "測試版"], ["formal", "正式版"]].forEach(function (pair) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = pair[1];
    b.setAttribute("aria-pressed", env === pair[0] ? "true" : "false");
    b.addEventListener("click", function () {
      if (channelEl) { location.href = listUrl(pair[0]); return; }
      env = pair[0];
      Object.keys(tabBtns).forEach(function (k) { tabBtns[k].setAttribute("aria-pressed", k === env ? "true" : "false"); });
      draw();
    });
    tabBtns[pair[0]] = b; tabs.appendChild(b);
  });
  made.dialog.appendChild(tabs);
  var list = document.createElement("div");
  made.dialog.appendChild(list);
  var note = document.createElement("p");
  note.className = "cl-note"; note.textContent = "載入中…";
  made.dialog.appendChild(note);
  var actions = document.createElement("div");
  actions.className = "cl-actions";
  var more = document.createElement("button");
  more.type = "button"; more.textContent = "載入更多"; more.hidden = true;
  actions.appendChild(more);
  if (!channelEl) {
    var close = document.createElement("button");
    close.type = "button"; close.textContent = "關閉";
    close.addEventListener("click", function () { closeDialog("history"); });
    actions.appendChild(close);
    made.overlay.addEventListener("click", function (e) { if (e.target === made.overlay) closeDialog("history"); });
    close.focus();
  }
  made.dialog.appendChild(actions);

  var all = [], fromCache = false, moreAvailable = false;
  /* 分頁狀態與詳細頁的暫時隱藏分開保存：返回列表時依 cursor 是否仍有下一批恢復，
     無下一批則維持隱藏。搜尋/切換分頁重繪列表也走同一恢復路徑。 */
  function syncMore() { more.hidden = !moreAvailable; }
  /* 版本圖鑑小卡：最新在上（v39→v1）、卡顯示版本/標題/日期/摘要，
     點卡看完整分類詳情、返回回列表；未核實標待確認不捏造。
     手機單欄、桌面多欄（CSS grid）。 */
  function entryDate(en) {
    return en.date || fmtDate(en.publishedAt) || "日期未知";
  }
  function drawDetail(group) {
    /* 已讀僅進詳細才標，且須詳細成功渲染後才寫：先在離線容器完整渲染，
       任一條目渲染失敗則保留列表與未讀（紅點不消），不先行 advanceRead。
       只標本詳細實際渲染到的動態條目最大 seq；列表瀏覽不標。 */
    var frag = document.createElement("div");
    var back = document.createElement(channelEl ? "a" : "button");
    if (channelEl) back.href = listUrl(); else back.type = "button";
    back.className = "cl-back"; back.textContent = "← 返回版本圖鑑";
    if (!channelEl) back.addEventListener("click", function () {
      search.hidden = false; tabs.hidden = false; draw();
    });
    frag.appendChild(back);
    var head = document.createElement("h3");
    head.textContent = group.id + " " + group.name;
    if (channelEl) document.title = group.id + " " + group.name + "｜更新日誌";
    frag.appendChild(head);
    try {
      group.entries.forEach(function (en) {
        var metaLine = document.createElement("p");
        metaLine.className = "cl-note";
        metaLine.textContent = (en.env === "formal" ? "正式版" : "測試版") + "・" + entryDate(en) +
          (en.pending ? "・待確認" : "");
        frag.appendChild(metaLine);
        var inner = document.createElement("div");
        renderEntry(inner, en); /* 子版本完整內容，分類分組保留 */
        frag.appendChild(inner);
      });
    } catch (err) {
      note.textContent = "詳細內容載入失敗，未讀狀態保留，請重新整理後再試。";
      return; /* 渲染失敗：不切換畫面、不寫已讀 */
    }
    search.hidden = true; tabs.hidden = true; more.hidden = true;
    list.textContent = "";
    while (frag.firstChild) list.appendChild(frag.firstChild);
    note.textContent = "";
    var seqs = group.entries.map(function (e) { return e.seq; }).filter(isInt);
    if (seqs.length) advanceRead(Math.max.apply(null, seqs), { token: token });
    try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); }
  }
  function draw() {
    search.hidden = false; tabs.hidden = false; syncMore();
    var rows = searchHistory(all, search.value, env);
    list.textContent = "";
    if (!rows.length) { note.textContent = "查無符合的更新紀錄。"; return; }
    var grid = document.createElement("div");
    grid.className = "cl-card-grid";
    groupMainVersions(rows, env).forEach(function (g) { /* 主版本最新置頂 v5→v1 */
      var card = document.createElement(channelEl ? "a" : "button");
      if (channelEl) card.href = mainUrl(g.id); else card.type = "button";
      card.className = "cl-card";
      card.setAttribute("aria-label", "查看 " + g.id + " " + g.name + " 子版本");
      var ver = document.createElement("span"); ver.className = "cl-card-ver";
      ver.textContent = g.id;
      var title = document.createElement("span"); title.className = "cl-card-title";
      title.textContent = g.name;
      var meta = document.createElement("span"); meta.className = "cl-card-meta";
      meta.textContent = (g.badge ? g.badge + "・" : "") + "最新 " + displayVersion(g.latest) + "・" + entryDate(g.latest) +
        "・" + g.entries.length + " 個子版本";
      var sum = document.createElement("span"); sum.className = "cl-card-sum";
      sum.textContent = g.summary || g.latest.title || "內容待確認";
      card.appendChild(ver); card.appendChild(title);
      card.appendChild(meta); card.appendChild(sum);
      if (channelEl) card.addEventListener("click", saveListScroll);
      else card.addEventListener("click", function () { drawDetail(g); });
      grid.appendChild(card);
    });
    list.appendChild(grid);
    note.textContent = fromCache ? "目前顯示本機快取與靜態歷史，可能非最新。" : "";
    restoreListScroll();
  }
  search.addEventListener("input", draw);

  function finish(dynamic, backfill, cached) {
    if (!isCurrent(token) || state.historyEl !== made.overlay) return;
    fromCache = !!cached;
    return loadStaticHistory().then(function (staticList) {
      if (!isCurrent(token) || state.historyEl !== made.overlay) return;
      all = mergeHistory(staticList, dynamic, backfill);
      draw();
      var mainId = channelEl ? (pathMain || params.get("main")) : null;
      if (mainId) { /* 獨立 URL 主版本頁：重新整理/分享直達詳細 */
        var mg = groupMainVersions(searchHistory(all, "", env), env)
          .filter(function (g) { return g.id === mainId; })[0];
        if (mg) { drawDetail(mg); return; }
        note.textContent = "查無此主版本，已顯示版本圖鑑。";
        return;
      }
      var focusV = channelEl ? params.get("v") : null;
      if (focusV) { /* 彈窗前往跳轉：直達該子版本所屬主版本詳細 */
        var rows2 = searchHistory(all, "", env);
        var grp = groupMainVersions(rows2, env).filter(function (g) {
          return g.entries.some(function (e) {
            return String(displayVersion(e)).toLowerCase() === focusV.toLowerCase();
          });
        })[0];
        if (grp) drawDetail(grp);
      }
      /* 列表不標已讀；進詳細才標（drawDetail）。 */
    });
  }
  var f = fb();
  if (!f) {
    var c = loadCache();
    var cachedEntries = c && c.entries ? c.entries : [];
    return finish(cachedEntries, [], true);
  }
  function loadDynamic() {
    if (!channelEl || (!pathMain && !params.get("main") && !params.get("v"))) return listEntries(f.db);
    var acc = [];
    function next(cursor) {
      return listEntries(f.db, cursor).then(function (res) {
        acc = acc.concat(res.entries);
        return res.cursor ? next(res.cursor) : { entries: acc, cursor: null };
      });
    }
    return next(null);
  }
  return Promise.all([
    loadDynamic(),
    listHistorical(f.db).catch(function () { return []; }) /* Rules 未部署時優雅降級 */
  ]).then(function (res) {
    if (!isCurrent(token) || state.historyEl !== made.overlay) return;
    state.historyEntries = res[0].entries;
    state.historyCursor = res[0].cursor;
    moreAvailable = !!res[0].cursor;
    syncMore();
    saveCache();
    return finish(res[0].entries, res[1], false);
  }).catch(function () {
    var c2 = loadCache();
    var ce = c2 && c2.entries ? c2.entries : [];
    return finish(ce, [], true);
  }).then(function () {
    more.addEventListener("click", function () {
      if (!state.historyCursor || !isCurrent(token)) return;
      more.disabled = true;
      listEntries(f.db, state.historyCursor).then(function (res) {
        if (!isCurrent(token) || state.historyEl !== made.overlay) return;
        state.historyEntries = state.historyEntries.concat(res.entries);
        state.historyCursor = res.cursor;
        moreAvailable = !!res.cursor;
        syncMore();
        return listHistorical(f.db).catch(function () { return []; }).then(function (backfill) {
          return loadStaticHistory().then(function (staticList) {
            all = mergeHistory(staticList, state.historyEntries, backfill);
            draw();
          });
        });
      }).catch(function () { note.textContent = "載入更多失敗，請檢查網路後再試。"; })
        .then(function () { more.disabled = false; });
    });
  });
}

/* 進站/焦點/online 同步單次執行：讀 meta（+登入已讀）判定紅點與彈窗；
   失敗用快取顯示紅點、不彈窗。所有回寫先驗世代，過期結果整批丟棄。 */
function doSyncOnce() {
  var f = fb();
  if (!f) return Promise.resolve();
  var uid = currentUid();
  if (!state.authKnown) {
    state.authKnown = true;
    state.uid = uid;
    state.token = guard.begin(uid);
    state.generation = state.token.generation;
  } else if (uid !== state.uid) {
    clearSession(uid); /* auth 事件漏接時以 currentUser 為準切換世代 */
  }
  var token = state.token;
  state.lastSyncAt = Date.now();
  return Promise.all([getMeta(f.db), readCloudSeq(f.db, uid).catch(function () { return null; })])
    .then(function (res) {
      if (!isCurrent(token)) return null; /* 延遲回應屬舊帳號：不回寫 state/紅點/彈窗 */
      var meta = res[0], cloud = res[1];
      if (!meta) { state.meta = null; renderDot(); return null; }
      var guest = guestRead(), pending = pendingRead(uid);
      state.hasRecord = guest !== null || pending !== null || cloud !== null;
      state.readSeq = mergeReadSeq(mergeReadSeq(guest || 0, pending || 0), cloud || 0);
      var cache = loadCache();
      if (!cacheValid(cache, meta)) state.historyEntries = [];
      state.meta = meta;
      saveCache();
      renderDot();
      var d = decideUnread(meta, state.readSeq, state.hasRecord);
      if (d.advanceTo !== null) return advanceRead(d.advanceTo, { token: token });
      var writeBack = uid && state.readSeq > (cloud || 0)
        ? advanceRead(state.readSeq, { flush: true, token: token }) : Promise.resolve();
      return writeBack.then(function () {
        if (!d.popup || !isCurrent(token)) return null;
        return getEntry(f.db, meta.latestSeq).then(function (entry) {
          if (entry && isCurrent(token)) showPopup(entry, token);
        }).catch(function () {});
      });
    })
    .catch(function () {
      if (!isCurrent(token)) return;
      var c = loadCache();
      if (c && validSeq(c.latestSeq)) {
        state.meta = { latestSeq: c.latestSeq, latestPopup: false, revision: c.revision };
        var guest = guestRead();
        state.hasRecord = guest !== null || pendingRead(state.uid) !== null;
        state.readSeq = mergeReadSeq(guest || 0, pendingRead(state.uid) || 0);
        renderDot(); /* 離線：快取紅點，不彈窗 */
      }
    });
}

/* 同步入口：進行中有新請求（尤其帳號切換）不丟棄，排隊於本輪結束後
   以最新世代/uid force 重跑，直到無 pending 且 uid 一致。 */
function sync(force) {
  if (state.syncing) {
    state.syncPending = true;
    if (force) state.syncPendingForce = true;
    return state.syncPromise || Promise.resolve();
  }
  if (!shouldSync(state.lastSyncAt, Date.now(), force)) return Promise.resolve();
  if (!fb()) return Promise.resolve(); /* 無 Firebase：優雅降級 */
  state.syncing = true;
  function loop() {
    state.syncPending = false;
    return doSyncOnce().then(function () {
      var uidNow = currentUid();
      if (!state.syncPending && uidNow === state.uid) return null;
      var rerunForce = state.syncPendingForce || uidNow !== state.uid;
      state.syncPendingForce = false;
      if (!rerunForce && !shouldSync(state.lastSyncAt, Date.now(), false)) return null;
      return loop();
    });
  }
  var done = function () { state.syncing = false; state.syncPromise = null; };
  state.syncPromise = loop().then(done, done);
  return state.syncPromise;
}

function adminCall(fn) {
  var f = fb();
  if (!f) return Promise.reject(new Error("Firebase 尚未載入，請稍後再試"));
  return fn(f.db, f.deps).then(function (result) {
    state.lastSyncAt = 0;
    return sync(true).then(function () { return result; });
  });
}

var Changelog = Object.assign({}, api, {
  mountSidebarEntry: mountSidebarEntry,
  openHistory: openHistory,
  sync: sync,
  renderEntry: renderEntry,
  getState: function () {
    return { meta: state.meta, readSeq: state.readSeq, hasRecord: state.hasRecord,
      uid: state.uid, generation: state.generation, popupSeq: state.popupSeq,
      syncing: state.syncing, syncPending: state.syncPending };
  },
  admin: {
    publish: function (input) { return adminCall(function (db, deps) { return publishEntry(db, input, deps); }); },
    edit: function (seq, input) { return adminCall(function (db, deps) { return editEntry(db, seq, input, deps); }); },
    remove: function (seq) { return adminCall(function (db, deps) { return deleteEntry(db, seq, deps); }); },
    bumpRevision: function () { return adminCall(function (db, deps) { return bumpRevision(db, deps); }); },
    saveDraft: function (id, input) { return adminCall(function (db, deps) { return saveDraft(db, id, input, deps); }); },
    deleteDraft: function (id) { return adminCall(function (db) { return deleteDraft(db, id); }); },
    listDrafts: function () { var f = fb(); return f ? listDrafts(f.db) : Promise.reject(new Error("Firebase 尚未載入")); },
    listEntries: function (cursor) { var f = fb(); return f ? listEntries(f.db, cursor) : Promise.reject(new Error("Firebase 尚未載入")); },
    getMeta: function () { var f = fb(); return f ? getMeta(f.db) : Promise.reject(new Error("Firebase 尚未載入")); },
    listHistorical: function () { var f = fb(); return f ? listHistorical(f.db) : Promise.reject(new Error("Firebase 尚未載入")); },
    saveHistorical: function (input) { var f = fb(); return f ? saveHistorical(f.db, input, f.deps) : Promise.reject(new Error("Firebase 尚未載入")); },
    deleteHistorical: function (id) { var f = fb(); return f ? deleteHistorical(f.db, id) : Promise.reject(new Error("Firebase 尚未載入")); }
  }
});
window.Changelog = Changelog;

function init() {
  try {
    mountSidebarEntry();
    var channelEl = document.getElementById("changelog-channel");
    if (channelEl) openHistory(null, channelEl);
    var tries = 0;
    (function waitFirebase() {
      if (fb()) { sync(true); return; }
      if (++tries <= 60) setTimeout(waitFirebase, 500); /* 最多等 30 秒，之後降級不阻斷 */
    })();
    window.addEventListener("focus", function () { sync(false); });
    window.addEventListener("online", function () {
      state.lastSyncAt = 0;
      sync(true); /* 離線重連：重同步並 flush 已讀佇列 */
    });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) sync(false);
    });
    /* 帳號切換訊號：各頁 watchAuth 統一派發 test-auth-changed（不另註冊
       onAuthStateChanged，避免干擾其他模組的監聽順序）；漏接時 sync 以
       currentUser 比對世代切換為後備。 */
    document.addEventListener("test-auth-changed", function (e) {
      handleAuthChange(e && e.detail ? e.detail.uid : null);
    });
  } catch (e) { /* 降級：不阻斷頁面 */ }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
})();

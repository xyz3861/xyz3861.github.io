"use strict";
/* 裝備計算機：公式標準答案、46 欄資料格式、帳號隔離登錄。離線，不連 Firebase。
   equipment-cases.json 由獨立程式（collab/claude/equipment/oracle.py）產生，不是由頁面產生。 */
const fs = require("fs"), path = require("path");
const { readPage } = require("./page-source"); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const BASE = path.join(__dirname, "..");
let pass = 0; const failures = [];
function t(name, ok) { if (ok) pass++; else failures.push(name); }
const html = readPage(path.join(BASE, "裝備計算機/index.html"));
const pure = html.match(/\/\*__EQUIP_PURE_START__\*\/([\s\S]*?)\/\*__EQUIP_PURE_END__\*\//);
const win = {}; new Function("window", pure[1])(win);
const E = win.__equipCalc;
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, "equipment-cases.json"), "utf8"));
const realm = (n) => E.REALMS.findIndex((r) => r.name === n), relic = (p) => E.RELICS.findIndex((r) => r[1] === p);

/* 單件 */
let wrong = 0;
for (const c of cases.single) {
  const got = E.itemCost100(realm(c.realm), c.s, c.l, !!c.xianmo, c.red).map((v) => v / 100);
  if (JSON.stringify(got) !== JSON.stringify([c.dust, c.stone, c.jade, c.marrow])) wrong++;
}
t("單件標準答案筆數", cases.single.length === 1688);
t("單件標準答案全部相符（不符 " + wrong + "）", wrong === 0);
/* 整套情境：走頁面實際使用的 46 欄輸入 */
function stateOf(z) {
  const s = {};
  for (const [side, over] of [["cur", "overCur"], ["tar", "overTar"]]) {
    const q = z[side];
    s[side + "-realm"] = String(realm(q.realm)); s[side + "-star"] = String(q.s); s[side + "-lv"] = String(q.l);
    s[side + "-gubao"] = String(relic(q.red)); s[side + "-xianmo"] = String(q.xianmo);
    for (let i = 0; i < 9; i++) {
      const o = z[over][i] || {};
      s[`s${i}-${side}-star`] = o.s == null ? "" : String(o.s); s[`s${i}-${side}-lv`] = o.l == null ? "" : String(o.l);
    }
  }
  return s;
}
t("整套情境 11 組", cases.scenarios.length === 11);
for (const z of cases.scenarios) {
  const r = E.compute(stateOf(z));
  t("情境：" + z.name, JSON.stringify([r.have, r.need, r.diff, r.made]) === JSON.stringify([z.have, z.need, z.diff, z.marrowMadeFromJade]));
}
/* 遊戲截圖實際數字 */
const step = (a, b) => b.map((v, i) => (v - a[i]) / 100);
t("遊戲：真仙 199→200 靈塵 16000、鑄器石 3840", JSON.stringify(step(E.itemCost100(4, 5, 199, false, 0), E.itemCost100(4, 5, 200, false, 0)).slice(0, 2)) === "[16000,3840]");
t("遊戲：真仙仙魔精煉 2→3 靈塵 96000、鑄器石 2880、補天玉 4000", JSON.stringify(step(E.itemCost100(4, 2, 190, true, 0), E.itemCost100(4, 3, 190, true, 0))) === "[96000,2880,4000,0]");
/* 邊界與壞資料 */
t("空資料全為 0", E.compute({}).diff.every((v) => v === 0));
t("壞資料不產生 NaN", Object.values(E.compute({ "cur-realm": "x", "cur-lv": "abc", "tar-lv": "-5", "tar-star": "99", "s0-cur-lv": "1e9" })).flat().every((v) => typeof v !== "number" || Number.isFinite(v)));
const follow = E.compute({ "cur-lv": "100", "s0-cur-lv": "", "s1-cur-lv": "0" }).cur.items;
t("單件空字串跟隨整套、\"0\" 是手動 0", follow[0].level === 100 && follow[1].level === 0);

/* 分享碼：往返不變、個別修改保留、壞碼一律拒絕 */
for (const z of cases.scenarios) {
  const s = stateOf(z), back = E.decodeShare(E.encodeShare(s));
  t("分享往返：" + z.name, !!back && Object.keys(back).length === 46 && JSON.stringify(E.compute(back)) === JSON.stringify(E.compute(s)));
}
const shareState = { "cur-realm": "4", "cur-star": "4", "cur-lv": "179", "cur-gubao": "7", "cur-xianmo": "1", "tar-realm": "5", "tar-star": "4", "tar-lv": "200", "tar-xianmo": "2", "s0-cur-lv": "199", "s3-tar-star": "1", "s8-tar-lv": "0" };
const code = E.encodeShare(shareState);
t("分享碼格式", code === "4-4-179-7-1-5-4-200-0-2_0cl199_3ts1_8tl0");
t("分享保留手動 0 與跟隨", E.decodeShare(code)["s8-tar-lv"] === "0" && E.decodeShare(code)["s7-tar-lv"] === "");
for (const bad of ["", "abc", code.slice(0, 12), code + "_9cl1", code + "_0cl5", code + "<b>", "9-4-179-7-1-5-4-200-0-2", "4-4-999-7-1-5-4-200-0-2", "0-6-1-0-0-0-0-0-0-0", "0-0-0-8-0-0-0-0-0-0", "0-0-0-0-4-0-0-0-0-0"])
  t("壞分享碼拒絕：" + bad, E.decodeShare(bad) === null);

/* 46 欄：三份清單一致，頁面都有元素，方案與雲端都完整寫入 */
const lists = [...html.matchAll(/var FIELDS = (\[[^\]]*\]);/g)].map((m) => JSON.parse(m[1]));
t("三段程式欄位清單一致且 46 欄", lists.length === 3 && lists.every((l) => l.length === 46 && new Set(l).size === 46 && l.join() === lists[0].join()));
t("每個欄位都有元素", lists[0].every((id) => html.split('id="' + id + '"').length === 2));
t("雲端欄位獨立", ["Settings", "Presets", "DeletedPresets", "PresetsBackup", "UpdatedAt", "DeviceId"].every((k) => html.includes("testZhuangbei" + k)) && !/chongwu\.|testChongwu/.test(html.replace(/var PRIV=.*/, "")));
t("P-BUG-005 修法", html.includes('ns: "zhuangbei"') && html.includes('read(); baseline = baseline || getState();'));
/* 公開頁不帶個人資料：預設全部是第一個選項或空白 */
const main = html.slice(html.indexOf('<h2>一鍵設定</h2>'), html.indexOf('id="out-summary"'));
t("輸入框沒有預設值", !/<input[^>]*\svalue=/.test(main));
t("選單預設都是第一項", [...main.matchAll(/<select[^>]*>([\s\S]*?)<\/select>/g)].every((m) => (m[1].match(/ selected/g) || []).length === 1 && /^<option value="0?" selected/.test(m[1])));
t("沒有複製我的設定", !html.includes("複製我的設定"));
t("所有選單使用共用下拉", [...html.matchAll(/<select\b[^>]*>/g)].every((m) => m[0].includes("data-custom-select")));

/* 全站登錄：漏任何一頁，不同帳號就會共用裝備資料 */
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory()
    ? (/^(node_modules|tests)$/.test(e.name) ? [] : walk(path.join(d, e.name))) : e.name === "index.html" ? [path.join(d, e.name)] : []);
}
const pages = walk(BASE);
t("測試版 19 頁", pages.length === 19);
for (const p of pages) {
  const s = fs.readFileSync(p, "utf8"), rel = path.relative(BASE, p);
  const re = s.match(/var PRIV=(\/\^.*\/);/);
  t(rel + " 裝備資料依帳號隔離", !!re && new RegExp(re[1].slice(1, -1)).test("zhuangbei.state.v1"));
  t(rel + " 同步時間分開", s.includes("if(p.indexOf('裝備計算機')>=0)return 'zhuangbei';"));
  t(rel + " 側欄有裝備", (s.match(/data-order-id="zhuangbei">裝備計算機<\/a>/g) || []).length === 1);
}
/* 正式版：由測試版換環境設定而來，計算與操作程式必須逐字相同，且不得碰測試版資料 */
const FORMAL = path.join(BASE, "..");
const fh = readPage(path.join(FORMAL, "裝備計算機/index.html"));
const block = (h) => h.slice(h.indexOf("/*__EQUIP_PURE_START__*/"), h.indexOf("</script>", h.indexOf("/*__EQUIP_PURE_START__*/")));
t("正式版計算與操作程式與測試版逐字相同", block(html).length > 10000 && block(fh) === block(html));
for (const bad of ["testZhuangbei", "users-test", "'test:", '"test:', "announcement-test", "data-import", "changelogRead:test", "裝備計算機（測試版）", "@import"]) t("正式版無測試命名 " + bad, !fh.includes(bad));
t("正式版 head 無測試版字樣", !fh.slice(0, fh.indexOf("</head>")).includes("測試版"));
t("正式版雲端欄位", ["Settings", "Presets", "DeletedPresets", "PresetsBackup", "UpdatedAt", "DeviceId"].every((k) => fh.includes("zhuangbei" + k)) && fh.split('db.collection("users")').length === 3);
t("正式版標題與外殼", fh.includes("<title>裝備計算機｜一念逍遙</title>") && fh.includes('<main class="wrap">') && fh.includes('aria-label="主要導覽"'));
const fpages = fs.readdirSync(FORMAL, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^(測試版|shared)$/.test(e.name)).flatMap((e) => walk(path.join(FORMAL, e.name))).concat(path.join(FORMAL, "index.html"));
t("正式版 13 頁", fpages.length === 13);
for (const p of fpages) {
  const s = fs.readFileSync(p, "utf8"), rel = "正式版 " + path.relative(FORMAL, p), re = s.match(/var PRIV=(\/\^.*\/);/);
  t(rel + " 裝備資料依帳號隔離", !!re && new RegExp(re[1].slice(1, -1)).test("zhuangbei.state.v1"));
  t(rel + " 同步時間分開", s.includes("if(p.indexOf('裝備計算機')>=0)return 'zhuangbei';"));
  t(rel + " 側欄有裝備", (s.match(/裝備計算機\/" class="sub(?: active)?">裝備計算機<\/a>/g) || []).length === 1);
  const mark = rel.startsWith("正式版") ? "20261224h" : "20261225a"; // v5.11.0 只發測試版
  t(rel + " 快取已更新", s.includes("shared/menu-order.js?v=" + mark) && s.includes("shared/version.js?v=" + mark));
}
const fmo = fs.readFileSync(path.join(FORMAL, "shared/menu-order.js"), "utf8");
t("正式版目錄排序含裝備", fmo.includes('"chongwu", "zhuangbei"];') && fmo.includes('["裝備計算機", "zhuangbei"]'));
console.log(`裝備計算機：${pass} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.map((f) => "  ✗ " + f).join("\n")); process.exit(1); }

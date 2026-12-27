"use strict";
/* 禮包計算機：單價、禮包價值、獸潮與試算表「機緣對照表」原公式的結果相同。
   gift-cases.json 是直接執行試算表公式得到的答案；獸潮 G13、G18 以 2026-12-27 修正後的公式為準。 */
const path = require("path"), crypto = require("crypto"), DIR = path.resolve(__dirname, "../禮包計算機");
const G = require(DIR + "/gift-calc.js"), T = require(DIR + "/tide-calc.js"), D = require(DIR + "/gift-data.js"), C = require("./gift-cases.json");
let pass = 0, fail = 0;
function t(name, ok, extra) { if (ok) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name + (extra ? "：" + extra : "")); } }
const near = (a, b) => a === b || Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(b));
const all = D.packs.concat(D.shops);
/* 宇澤 2026-12-27 指定鹿＝20 紫精魄（試算表是 10）：只有鹿和含鹿的禮包比試算表多一份鹿，其他要和試算表完全相同 */
const DEER = D.IT.indexOf("鹿"), deerIn = (p) => p.t.reduce((a, x) => a + (x[0] === DEER ? x[1] : 0), 0);
/* 試算表的 74 種，加上宇澤 2026-12-27 要求獨立出來的天地真言（試算表直接寫 200 機緣，沒有自己的單價） */
const SHEET = D.IT.slice(0, 74);
t("道具 74＋1 種、禮包 202 筆、商店 23 筆", D.IT.length === 75 && D.IT[74] === "天地真言" && D.packs.length === 202 && D.shops.length === 23);
let n = 0, bad = [];
C.gift.forEach((c, k) => {
  const E = G.prices(c.sel, {}).E;
  SHEET.forEach((nm, i) => { n++; if (!near(E[nm], c.unit[i] * (i === DEER ? 2 : 1))) bad.push(k + nm); });
  all.forEach((p, i) => { n++; if (!near(G.value(G.content(p), E, D.IT), c.v[i] + deerIn(p) * c.unit[DEER])) bad.push(k + p.n); });
});
t("單價與禮包價值和試算表相同（" + n + " 個數字）", n === C.gift.length * 299 && !bad.length, bad.slice(0, 5).join("、"));
n = 0; bad = [];
C.tide.forEach((c, k) => {
  const x = c.xian, s = c.out, r = T.run(!!x, c.n, c.pk, G.prices(c.sel, {}).E, 2900 / 68000), w = Object.fromEntries(r.rewards.map((a) => [a[0], a[1]]));
  const m = { G2: r.round ? "第" + r.round + "輪" : "沒有", G3: r.stock, G4: r.kills, G5: r.use, G6: r.need, G7: r.soul, G8: r.round >= 7 ? "已達最高" : r.next, G11: w["雷劫珠"], G12: w["玉衡"], G13: w["天罡木"], G14: w["造化玉"], G15: w["造化露"],
    G16: x ? w["符玉"] : w["符石箱"], G19: x ? w["藍本命"] : w["紫本命"], I13: r.addPearl, J13: r.addCoin, K13: r.perJade, L13: r.perPearl, I15: r.value, J15: r.bag.coin, K15: r.bag.pearl, L15: r.ratio };
  if (x) { m.G17 = w["金殘卷"] - s.G18; m.G20 = w["紫本命"]; } else { m.G17 = w["特殊符石箱"]; m.G18 = w["藍本命"]; }
  for (const f in m) { n++; if (!near(m[f], s[f])) bad.push(k + f + " " + m[f] + "≠" + s[f]); }
});
t("獸潮和試算表相同（" + C.tide.length + " 種組合、" + n + " 個數字）", n > 700 && !bad.length, bad.slice(0, 5).join("、"));
t("預設＝試算表 2026-12-27 選的值", JSON.stringify(G.DEF) === JSON.stringify(Object.assign({}, G.DEF, C.now.sel)));
const now = G.prices({}, {}).E;
t("預設下 74 種單價和試算表顯示的相同", SHEET.length === Object.keys(C.now.unit).length && SHEET.every((k) => Math.abs(now[k] - C.now.unit[k] * (k === "鹿" ? 2 : 1)) <= 0.0101));
t("鹿＝20 個紫精魄，跟著紫精魄變；只有週禮包直接含鹿、仙崽夢園可以選鹿，蛇沒有改", (() => { const e = G.prices({}, { "紫精魄": "100" }).E, has = D.packs.concat(D.shops).filter((p) => deerIn(p) || (p.s || []).some((s) => s[1].some((o) => o[2].some((x) => x[0] === DEER)))); return near(now["鹿"], now["紫精魄"] * 20) && e["鹿"] === 2000 && e["蛇"] === 1000 && has.map((p) => p.at).join() === "R29,R74"; })());
t("仙崽夢園「2蛇/鹿」：可以選蛇或鹿；資料裡的第一項是蛇（和試算表相同）", (() => { const p = D.packs.find((x) => x.at === "R74"), v = (i) => G.value(G.content(p, i == null ? undefined : [i]), now, D.IT), base = 1980 + 4 * now["龍丹"]; return p.late === 1 && near(v(), v(0)) && near(v(0), base + 2 * now["蛇"]) && near(v(1), base + 2 * now["鹿"]); })());
t("自選預設最高：每一包、每組設定，挑出來的都不輸任何搭配；一樣高就用原本那項", (() => {
  const packs = D.packs.filter((p) => p.s), ways = (p) => p.s.reduce((a, s) => a.flatMap((x) => s[1].map((_, j) => x.concat(j))), [[]]);
  return packs.length === 11 && C.gift.every((c) => { const E = G.prices(c.sel, {}).E, val = (p, k) => G.value(G.content(p, k), E, D.IT); return packs.every((p) => { const b = p.s.map((s) => G.best(s, E, D.IT)), top = Math.max(...ways(p).map((k) => val(p, k))); return near(val(p, b), top) && p.s.every((s, i) => b[i] === s[0] || val(p, b) > val(p, b.map((x, j) => (j === i ? s[0] : x)))); }); });
})());
/* 困魔一次閉關多少星塵：0～1500，沒填就是 1500 */
const dust = (q) => G.prices({}, {}, q).E["下品星塵"], one = dust("");
t("星塵：沒填、1500、超過都一樣；750 變兩倍；0 不算價值", one === dust(1500) && one === dust(9999) && near(dust(750), one * 2) && dust(0) === 0);
t("藍本命「已升滿」加在最後一項、價值 0；其他不變", (() => { const o = G.SETTINGS.flatMap((g) => g[1]).find((s) => s[0] === "lan")[2], a = G.prices({}, {}).E, b = G.prices({ lan: 6 }, {}).E; return o.length === 7 && o[6][0] === "已升滿" && b["藍本命"] === 0 && D.IT.filter((k) => a[k] !== b[k]).join() === "藍本命"; })());
t("天地真言：平常 200 機緣，溢出時論道商店和獸潮都變 0，其他不受影響", (() => { const a = G.prices({}, {}).E, b = G.prices({}, { "天地真言": "0" }).E, p = D.shops.find((x) => x.at === "R49"), run = (E) => T.run(true, { a1: 1, b1: 1, c1: 0, c3: 0 }, {}, E, 0.05), c = T.LAYERS[2][0].off;
  return a["天地真言"] === 200 && G.value(G.content(p), a, D.IT) === 200 && G.value(G.content(p), b, D.IT) === 0 && D.IT.filter((k) => a[k] !== b[k]).join() === "天地真言" && c[0] === "20 天地真言" && c[3]["天地真言"] === 20 && run(a).value === run(b).value && T.run(false, { a2: 1, b1: 1, c1: 1 }, {}, a, 0.05).value - T.run(false, { a2: 1, b1: 1, c1: 1 }, {}, b, 0.05).value === 4000; })());
t("自訂單價會影響由它推算的道具", G.prices({}, { "下品星塵": "1" }).E["中品星塵"] === 6);
/* 方案與分享連結記的是順序：既有的不可改、不可插隊，新的只能加在最後（加了就把這裡的筆數往上調，指紋不變） */
const mark = (x) => crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 12);
const order = { item: mark(D.IT.slice(0, 74)), set: mark(G.SETTINGS.flatMap((g) => g[1].map((s) => [s[0], s[2].map((o) => o[1]).slice(0, s[0] === "lan" ? 6 : undefined)]))), pick: mark(D.packs.filter((p) => p.s && !p.late).map((p) => [p.at, p.s.map((s) => s[1].map((o) => o[0]))])), tide: mark([T.LAYERS.map((l) => l.map((i) => i.id)), T.PACKS.map((p) => p[0])]) };
t("道具、設定、自選、獸潮的順序沒有變", JSON.stringify(order) === '{"item":"451f2615a249","set":"6c4a78ffcec0","pick":"705bcb82d940","tide":"3a79e817d4ed"}', JSON.stringify(order));
/* 正式版（v3.16.0 起）：資料和公式兩站逐字相同，頁面只差環境設定 */
const fs = require("fs"), F = path.resolve(__dirname, "../../禮包計算機"), text = (d, f) => fs.readFileSync(path.join(d, f), "utf8");
for (const f of ["gift-data.js", "gift-calc.js", "tide-calc.js"]) t("兩站相同 " + f, text(DIR, f) === text(F, f));
const page = (d) => { const s = text(d, "index.html"), i = s.indexOf('(function () {\n"use strict";\nvar D = window.GIFT'); return i > 0 ? s.slice(i, s.indexOf("\n</script>", i)) : ""; }, body = (d) => { const s = text(d, "index.html"); return s.slice(s.indexOf("CalcUI.topBar("), s.indexOf("</main>")); };
t("兩站畫面和計算程式逐字相同", page(DIR).length > 30000 && page(DIR) === page(F) && body(DIR).length > 5000 && body(DIR) === body(F));
const fh = text(F, "index.html"), st = (s) => (s.match(/<style>([\s\S]*?)<\/style>/) || [])[1].replace(/@import url\([^\n]*\n/, "");
t("兩站頁面樣式相同", st(fh) === st(text(DIR, "index.html")));
for (const bad of ["testLibao", "users-test", "'test:", '"test:', "announcement-test", "__FIREBASE_CONFIG", "firebase-config", "（測試版）", "@import"]) t("正式版沒有測試站的設定 " + bad, !fh.includes(bad));
t("正式版連正式資料庫、寫自己的欄位", (fh.match(/projectId: "yinian-765f5"/g) || []).length === 2 && fh.split('db.collection("users")').length === 3 && ["Settings", "Presets", "DeletedPresets", "PresetsBackup", "UpdatedAt", "DeviceId"].every((k) => fh.includes("libao" + k)) && fh.includes("<title>禮包計算機｜一念逍遙</title>") && text(F, "分享.html") === text(DIR, "分享.html").replace(/（測試版）/g, ""));
const formal = path.resolve(F, ".."), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name === "測試版" ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.name === "index.html" ? [path.join(d, e.name)] : []), all14 = walk(formal);
t("正式版 14 頁：側欄都有禮包、資料依帳號隔離、同步時間分開", all14.length === 14 && all14.every((p) => { const s = fs.readFileSync(p, "utf8"), re = s.match(/var PRIV=(\/\^.*\/);/); return (s.match(/禮包計算機\/" class="sub(?: active)?">禮包計算機<\/a>/g) || []).length === 1 && !!re && new RegExp(re[1].slice(1, -1)).test("libao.state.v1") && s.includes("if(p.indexOf('禮包計算機')>=0)return 'libao';"); }));
t("正式版目錄有禮包", /<a class="tool" href="禮包計算機\/"/.test(text(formal, "index.html")) && text(formal, "index.html").includes("六個計算機"));
console.log(`gift：${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

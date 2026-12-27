"use strict";
/* 禮包計算機（只有測試版）：單價、禮包價值、獸潮與試算表「機緣對照表」原公式的結果相同。
   gift-cases.json 是直接執行試算表公式得到的答案；獸潮 G13、G18 以 2026-12-27 修正後的公式為準。 */
const path = require("path"), crypto = require("crypto"), DIR = path.resolve(__dirname, "../禮包計算機");
const G = require(DIR + "/gift-calc.js"), T = require(DIR + "/tide-calc.js"), D = require(DIR + "/gift-data.js"), C = require("./gift-cases.json");
let pass = 0, fail = 0;
function t(name, ok, extra) { if (ok) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name + (extra ? "：" + extra : "")); } }
const near = (a, b) => a === b || Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(b));
const all = D.packs.concat(D.shops);
/* 宇澤 2026-12-27 指定鹿＝20 紫精魄（試算表是 10）：只有鹿和含鹿的禮包比試算表多一份鹿，其他要和試算表完全相同 */
const DEER = D.IT.indexOf("鹿"), deerIn = (p) => p.t.reduce((a, x) => a + (x[0] === DEER ? x[1] : 0), 0);
t("道具 74 種、禮包 202 筆、商店 23 筆", D.IT.length === 74 && D.packs.length === 202 && D.shops.length === 23);
let n = 0, bad = [];
C.gift.forEach((c, k) => {
  const E = G.prices(c.sel, {}).E;
  D.IT.forEach((nm, i) => { n++; if (!near(E[nm], c.unit[i] * (i === DEER ? 2 : 1))) bad.push(k + nm); });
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
t("預設下 74 種單價和試算表顯示的相同", D.IT.length === Object.keys(C.now.unit).length && D.IT.every((k) => Math.abs(now[k] - C.now.unit[k] * (k === "鹿" ? 2 : 1)) <= 0.0101));
t("鹿＝20 個紫精魄，跟著紫精魄變；只有一個禮包直接含鹿，蛇沒有改", (() => { const e = G.prices({}, { "紫精魄": "100" }).E, has = D.packs.concat(D.shops).filter((p) => deerIn(p) || (p.s || []).some((s) => s[1].some((o) => o[2].some((x) => x[0] === DEER)))); return near(now["鹿"], now["紫精魄"] * 20) && e["鹿"] === 2000 && e["蛇"] === 1000 && has.length === 1 && has[0].at === "R29"; })());
/* 困魔一次閉關多少星塵：0～1500，沒填就是 1500 */
const dust = (q) => G.prices({}, {}, q).E["下品星塵"], one = dust("");
t("星塵：沒填、1500、超過都一樣；750 變兩倍；0 不算價值", one === dust(1500) && one === dust(9999) && near(dust(750), one * 2) && dust(0) === 0);
t("藍本命「已升滿」加在最後一項、價值 0；其他不變", (() => { const o = G.SETTINGS.flatMap((g) => g[1]).find((s) => s[0] === "lan")[2], a = G.prices({}, {}).E, b = G.prices({ lan: 6 }, {}).E; return o.length === 7 && o[6][0] === "已升滿" && b["藍本命"] === 0 && D.IT.filter((k) => a[k] !== b[k]).join() === "藍本命"; })());
t("自訂單價會影響由它推算的道具", G.prices({}, { "下品星塵": "1" }).E["中品星塵"] === 6);
/* 方案與分享連結記的是順序：既有的不可改、不可插隊，新的只能加在最後（加了就把這裡的筆數往上調，指紋不變） */
const mark = (x) => crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 12);
const order = { item: mark(D.IT.slice(0, 74)), set: mark(G.SETTINGS.flatMap((g) => g[1].map((s) => [s[0], s[2].map((o) => o[1]).slice(0, s[0] === "lan" ? 6 : undefined)]))), pick: mark(D.packs.filter((p) => p.s).map((p) => [p.at, p.s.map((s) => s[1].map((o) => o[0]))])), tide: mark([T.LAYERS.map((l) => l.map((i) => i.id)), T.PACKS.map((p) => p[0])]) };
t("道具、設定、自選、獸潮的順序沒有變", JSON.stringify(order) === '{"item":"451f2615a249","set":"6c4a78ffcec0","pick":"705bcb82d940","tide":"3a79e817d4ed"}', JSON.stringify(order));
console.log(`gift：${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

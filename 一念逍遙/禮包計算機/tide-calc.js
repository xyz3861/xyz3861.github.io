/* 獸潮：公式照試算表「獸潮」與「數據-獸潮」，單價用 GiftCalc 算好的 E；不碰畫面，可以單獨測試 */
(function (root) {
"use strict";
/* 兌換：[代號, 仙術已開, 仙術未開]；每種＝[名稱, 次數上限, 一次要多少妖魄, 內容（null＝沒有算價值）] */
function both(k, a) { return [k, a, a]; }
var LAYERS = [
  ["a1 a2 a3", ["a1", ["5 紫殘卷", 3, 45, {"紫殘卷": 5}], ["100 本命玉簡", 1, 50, null]], both("a2", ["10,000 靈塵", 3, 50, {"靈塵": 10000}]), both("a3", ["100 鑄器石", 3, 50, {"鑄器石": 100}])],
  ["b1 b2 b3", both("b1", ["6 功法要訣", 2, 180, {"功法要訣": 6}]), both("b2", ["45 靈獸蛋", 1, 180, {"寵物蛋": 45}]), ["b3", ["10 符玉", 2, 200, {"符玉": 10}], ["9 天罡木", 5, 180, null]]],
  ["c1 c2 c3", ["c1", ["12 金殘卷", 2, 220, {"金殘卷": 12}], ["20 天地真言", 1, 200, {"天地真言": 20}]], ["c2", ["10 天罡木", 5, 200, null], ["3 玉衡", 2, 300, {"玉衡": 3}]], both("c3", ["1,800 功法點", 3, 180, {"功法點": 1800}])],
  ["d1 d2 d3", both("d1", ["特殊三階符石", 2, 240, null]), both("d2", ["外域探寶", 2, 400, {"人/靈界古堡自選箱": 0.5}]), both("d3", ["5 造化玉", 1, 500, {"造化玉": 5}])],
  ["e1 e2 e3", both("e1", ["6 造化露", 2, 480, {"造化露": 6}]), both("e2", ["200 造化玉簡", 3, 500, {"造化玉簡": 200}]), both("e3", ["10 造化玉", 2, 1000, {"造化玉": 10}])]
].map(function (l) { return l.slice(1).map(function (x) { return {id: x[0], on: x[1], off: x[2]}; }); });
/* 禮包：[代號, 名稱, 次數上限, 珠子, 妖魄, 代金, 附的機緣] */
var PACKS = [["free", "免費", 7, 10, 0, 0, 0], ["j300", "300 機緣", 1, 12, 8, 0, 0], ["p33", "33 元", 1, 12, 12, 600, 60], ["p170", "170 元", 1, 30, 45, 3000, 200], ["p330", "330 元", 2, 45, 55, 6800, 300],
  ["p670", "670 元", 5, 65, 65, 12800, 500], ["p990", "990 元", 5, 80, 85, 19800, 600], ["p1690", "1,690 元", 10, 100, 105, 32800, 800], ["p3290", "3,290 元", 13, 140, 140, 64800, 1200]];
var GIFTBACK = [[0, 0], [60, 30], [135, 60], [465, 120], [950, 240]]; /* 禮包珠子累計到多少，總共多送幾顆 */
/* 挑戰：[擊殺, 珠子, 妖魄, 天罡木] */
var CH = [[1,3,5,2],[4,3,5,2],[9,3,10,2],[16,6,10,3],[26,6,15,3],[41,6,15,3],[61,9,20,4],[69,5,10,4],[77,5,10,4],[87,6,12,5],[97,6,12,5],[107,6,12,5],[122,9,20,8],[142,12,30,10],[152,9,12,5],[162,9,12,5],[177,14,18,7],[192,14,18,7],[207,14,18,7],[222,14,19,7],[245,28,30,11],[265,15,24,9],[285,15,24,9],[310,19,30,11],[335,19,30,11],[360,15,30,11],[390,18,36,14],[427,23,45,17],[457,18,36,13],[497,24,48,17],[537,24,48,17],[581,20,53,19],[625,20,53,19],[669,20,49,19],[724,25,61,24],[779,25,61,24],[834,25,61,24],[889,25,61,24],[944,25,61,24],[999,25,61,24],[1054,25,61,24],[1119,30,72,28],[1174,25,61,24],[1229,25,61,24],[1284,25,61,24],[1339,25,61,24],[1394,25,61,24],[1449,25,55,24],[1514,30,65,28]];
var cum = [[0, 0, 0, 0]]; CH.forEach(function (c, i) { var p = cum[i]; cum.push([c[0], p[1] + c[1], p[2] + c[2], p[3] + c[3]]); });
/* 輪次獎勵（每輪）：擊殺門檻、玉衡、天罡木、符石箱、特殊符石箱、紫符玉箱、金箱、金殘卷箱、藍箱、紫箱、造化玉、造化露 */
var ROUND = [[61,1,20,1,0,1,0,0,20,0,0,0],[142,1,20,2,0,2,0,0,0,20,0,0],[245,1,20,2,0,0,2,0,0,20,0,0],[427,2,0,4,0,0,4,0,0,40,5,0],[724,3,0,6,0,0,6,0,0,55,5,0],[1119,4,0,0,6,0,0,6,0,60,0,5],[1514,5,0,0,6,0,0,6,0,60,0,5]];

function limit(it, xian) { return (xian ? it.on : it.off)[1]; }
function worth(d, E) { var c = d[3]; return c == null ? null : typeof c === "number" ? c : Object.keys(c).reduce(function (a, k) { return a + E[k] * c[k]; }, 0); }
function pos(k) { var i = 0; while (i < CH.length && CH[i][0] <= k) i++; return i; } /* 完成了幾個挑戰 */
/* 前一層有換才能換下一層；換不到的層當作 0 */
function counts(xian, n) {
  var ok = true;
  return LAYERS.map(function (l) {
    var c = l.map(function (it) { return ok ? Math.min(Math.max(0, Math.floor(Number(n[it.id]) || 0)), limit(it, xian)) : 0; }), open = ok;
    ok = ok && c.some(Boolean); return {open: open, c: c, sum: c[0] + c[1] + c[2]};
  });
}
function bag(pk) {
  var s = {soul: 0, pearl: 0, coin: 0, jy: 0};
  PACKS.forEach(function (p) { var q = pk[p[0]] || 0; s.pearl += p[3] * q; s.soul += p[4] * q; s.coin += p[5] * q; s.jy += p[6] * q; });
  s.pearl += GIFTBACK.filter(function (g) { return s.pearl >= g[0]; }).pop()[1];
  return s;
}
/* xian 仙術是否已開、n 兌換次數、pk 禮包數量、E 道具單價、rate 一代金多少元 */
function run(xian, n, pk, E, rate) {
  var L = counts(xian, n), b = bag(pk), need = 0, got = 0, r = {layers: L, bag: b};
  LAYERS.forEach(function (l, i) { l.forEach(function (it, j) { var d = xian ? it.on : it.off, q = L[i].c[j]; need += d[2] * q; got += (worth(d, E) || 0) * q; }); });
  if (L[2].sum > 1 || L[3].sum) need -= 30;
  if (L[3].sum > 1 || L[4].sum) need -= 50;
  var k = 0; while (need > 0 && 2 * k + cum[pos(k)][2] + b.soul < need) k++;
  var p = pos(k), done = ROUND.filter(function (x) { return x[0] <= k; }), next = ROUND[done.length];
  function t(i) { return done.reduce(function (a, x) { return a + x[i]; }, 0); }
  r.need = need; r.soul = 2 * k + cum[p][2] + b.soul; r.kills = k; r.use = 3 * k; r.round = done.length; r.next = next ? next[0] - k : 0;
  /* 最後一個挑戰的珠子要打完才拿到，所以只扣前面挑戰送的；全部挑戰都打完後才全扣 */
  r.stock = r.use - (k > CH[CH.length - 1][0] ? cum[CH.length][1] : p > 1 ? cum[p - 1][1] : 0);
  r.rewards = [["雷劫珠", cum[p][1], 0], ["玉衡", t(1), E["玉衡"]], ["天罡木", t(2) + cum[p][3], 0], ["造化玉", t(10), E["造化玉"]], ["造化露", t(11), E["造化露"]]].concat(xian
    ? [["符玉", t(5) * 5, E["符玉"]], ["金殘卷", t(6) * 20 + t(7) * 15, E["金殘卷"]], ["藍本命", t(8) * 4, E["藍本命"]], ["紫本命", t(9) * 3, E["紫本命"]]]
    : [["符石箱", t(3), 0], ["特殊符石箱", t(4), 0], ["藍本命", t(8), E["藍本命"]], ["紫本命", t(9), E["紫本命"]]]);
  r.value = got + b.jy + r.rewards.reduce(function (a, x) { return a + x[1] * x[2]; }, 0);
  /* 再多買一包：拿買到的最貴那種，和少買一包相比 */
  var top = PACKS.filter(function (x) { return x[5] && pk[x[0]]; }).pop(), less;
  r.addPearl = r.addCoin = 0;
  if (top) { less = Object.assign({}, pk); less[top[0]]--; less = bag(less); r.addPearl = b.pearl - less.pearl; r.addCoin = b.coin - less.coin; }
  r.perPearl = r.addPearl ? r.addCoin * rate / r.addPearl : 0;
  var jade = L[3].c[2] * 5 + L[4].c[2] * 10 + t(10); r.perJade = jade ? r.stock / jade : 0;
  var cost = r.perPearl * r.stock + b.coin * rate; r.paid = b.coin > 0; r.ratio = r.paid ? (cost ? r.value / cost : 0) : r.stock ? r.value / r.stock : 0;
  return r;
}
var api = {LAYERS: LAYERS, PACKS: PACKS, limit: limit, worth: worth, run: run};
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TideCalc = api;
})(this);

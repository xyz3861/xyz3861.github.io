// 計算精度回歸：刷怪神通倍率完整精度 + 萬妖果目前重數圓滿判定。
// 資料依據：原始 Google 試算表「神通資料」365 筆 +「新增神通」萬劍訣 蕩劍 3 筆 = 368 筆。
// 其中 27 筆（28 格）原頁面只存到小數 6 位，改存試算表完整精度，顯示才四捨五入。
// 執行：node tests/calc-precision.test.js（在測試版目錄下）或 npm test
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const BASE = path.join(__dirname, "..");
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function scriptsOf(rel) {
  const html = fs.readFileSync(path.join(BASE, rel), "utf8");
  return [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
}

// ---- 刷怪：載入頁面核心（window.Shuaguai）----
const shuaguaiHtml = fs.readFileSync(path.join(BASE, "刷怪計算機/index.html"), "utf8");
const coreCode = scriptsOf("刷怪計算機/index.html").find(s => s.includes("window.Shuaguai"));
const sandbox = { window: {}, structuredClone: o => JSON.parse(JSON.stringify(o)) };
vm.runInNewContext(coreCode, sandbox);
const { SKILLS, compute, DEFAULT_STATE } = sandbox.window.Shuaguai;

// 368 筆一致：365（神通資料）+ 3（新增神通 蕩劍）；全表雜湊鎖定，任一筆被改都會失敗
t("SKILLS 共 368 筆", SKILLS.length === 368);
t("SKILLS 全表雜湊一致", crypto.createHash("sha256").update(JSON.stringify(SKILLS)).digest("hex")
  === "517bb64e82c529b03a0d3cb17761ece8280d5e6cc9b07253a60b27b530c8db1b");
t("末 3 筆為新增神通萬劍訣蕩劍", JSON.stringify(SKILLS.slice(365)) === JSON.stringify([
  ["劍", "合體", "萬劍訣 蕩劍", 3, 3, 21, 9, 5.187, 0.64],
  ["劍", "合體", "萬劍訣 蕩劍", 3, 3, 21, 9, 10.374, 1.28],
  ["劍", "合體", "萬劍訣 蕩劍", 3, 3, 21, 9, 15.561, 1.92]]));

// v5.14.0（宇澤 2026-12-25）：9 招 22 列改成試算表目前的數值。[名稱, [[物倍, 法倍], …依段數]]
for (const [name, want] of [
  ["大日沉淵", [[1.28, 8.526]]], ["星之燼 殞殺", [[1.54, 6.11], [3.08, 12.22], [4.62, 18.33]]],
  ["永焰燼天訣", [[16.471, 3.731]]], ["永耀鎮獄", [[12.6, 4.04], [25.2, 8.08]]],
  ["聖蠻 涅命如來", [[21.86, 6.66]]], ["聖蠻 六道歸一", [[7, 1.62], [14, 3.24], [21, 4.86]]],
  ["無量連斬", [[4.055, 1.04], [8.11, 2.08], [12.165, 3.12], [16.22, 4.16], [20.275, 5.2], [24.33, 6.24]]],
  ["天荊木體", [[5.557, 1.78], [11.114, 3.56], [16.671, 5.34], [22.228, 7.12]]], ["神威顯相", [[20.93, 6.32]]]])
  t(name + " 倍率與試算表相同", JSON.stringify(SKILLS.filter(x => x[2] === name).map(x => [x[7], x[8]])) === JSON.stringify(want));
// 各流派 [筆數, 物倍合計, 法倍合計] 與試算表「計算引擎」分頁的加總相同
for (const [flow, n, p, m] of [["體", 80, 868.400805263158, 223.186], ["儒", 61, 153.88, 584.3281286549708], ["劍", 32, 329.9239411764706, 37.185],
  ["鬼", 69, 176.07954117647054, 634.60713498452], ["法", 57, 144.275, 584.0459496130031], ["血", 69, 541.9842167182663, 135.525]]) {
  const rows = SKILLS.filter(x => x[0] === flow), sum = i => rows.reduce((a, x) => a + x[i], 0);
  t(flow + " 倍率合計與試算表相同", rows.length === n && Math.abs(sum(7) - p) < 1e-9 && Math.abs(sum(8) - m) < 1e-9);
}

// 正式版（v3.13.0 起）和測試版用同一份神通資料與計算程式：逐字相同，上下面的數值與公式測試就等於兩站都測
{
  const formal = fs.readFileSync(path.join(BASE, "../刷怪計算機/index.html"), "utf8");
  const part = h => h.slice(h.indexOf("var SKILLS = "), h.indexOf("function computeYanxi"));
  t("兩站神通資料與計算程式逐字相同", part(shuaguaiHtml).length > 30000 && part(formal) === part(shuaguaiHtml));
  const row = h => h.slice(h.indexOf("  function skillRow("), h.indexOf("  }\n", h.indexOf("  function skillRow(")));
  t("兩站神通列顯示相同", row(shuaguaiHtml).length > 300 && row(formal) === row(shuaguaiHtml));
}

// 27 筆完整精度：[SKILLS 序號(1起), 欄位(7物攻/8法攻), 試算表完整精度值]
const FULL = [
  [29, 7, 1.060541176470588], [29, 8, 6.716458823529413], [43, 8, 5.975058823529412],
  [62, 7, 2.6110526315789477], [63, 7, 5.2221052631578955], [64, 7, 7.833157894736843],
  [113, 7, 9.355052631578948], [126, 7, 6.208941176470588], [139, 7, 10.675052631578946],
  [166, 8, 4.409052631578947], [167, 8, 8.818105263157895], [168, 8, 13.22715789473684],
  [180, 8, 4.022947368421053], [181, 8, 8.045894736842106], [182, 8, 12.068842105263158],
  [183, 8, 10.552947368421052], [184, 8, 12.013052631578947], [185, 8, 6.146444444444444],
  [207, 8, 2.2150588235294117], [208, 8, 4.4301176470588235], [209, 8, 6.645176470588235],
  [210, 8, 8.860235294117647], [211, 8, 11.075294117647058], [216, 8, 7.479541176470587],
  [217, 8, 7.985052631578949], [237, 7, 8.953058823529412], [258, 7, 5.794947368421052],
  [259, 7, 11.589894736842105]];
t("完整精度清單為 27 筆 28 格", new Set(FULL.map(x => x[0])).size === 27 && FULL.length === 28);
for (const [seq, col, val] of FULL)
  t("第" + seq + "筆 " + SKILLS[seq - 1][2] + " 欄" + col + " 完整精度", SKILLS[seq - 1][col] === val);

// 顯示才四捨五入：倍率顯示走 fmtPct 的 toFixed(2)，內部值不先截斷
t("顯示四捨五入 fmtPct toFixed(2)", shuaguaiHtml.includes("function fmtPct(r) { return (r * 100).toFixed(2)"));
t("單攻最低倍率顯示 fmtPct", shuaguaiHtml.includes("fmtPct(sk.minMult)"));

function input(over) { const s = JSON.parse(JSON.stringify(DEFAULT_STATE)); Object.assign(s, over || {}); return s; }
function flows(on) {
  const f = {}; for (const k of ["法", "體", "劍", "鬼", "儒", "血"]) f[k] = { on: false, realm: "煉氣" };
  Object.assign(f, on); return f;
}
const HP = 0.6007; // 返虛一圖普通怪血量（預設 realm/map/monster）

// 秒怪臨界（上修）：灑墨意法攻 6.146444 -> 6.146444444444444。
// 法攻取兩者中點對應值：舊截斷值傷害 < HP（不秒），完整精度 >= HP（直接秒）。
{
  const mid = HP / ((6.146444 + 6.146444444444444) / 2);
  const r = compute(input({ matk: mid, patk: 0, crit: 0, critmult: 200,
    flows: flows({ "儒": { on: true, realm: "元嬰" } }) }));
  const top0 = r.top[0] || {};
  t("臨界上修 灑墨意直接秒怪進榜首", top0.name === "灑墨意" && top0.critSeg === 0 && top0.prob === 1);
  t("臨界上修 灑墨意效率=100/13", Math.abs(top0.eff - 100 / 13) < 1e-12);
  t("臨界上修 mMult 保留完整精度", top0.mMult === 6.146444444444444);
  // 剛好低於完整精度門檻：不秒、且會心率 0 故效率 0 不進榜
  const below = compute(input({ matk: HP / 6.146444444444444 * (1 - 1e-9), patk: 0, crit: 0, critmult: 200,
    flows: flows({ "儒": { on: true, realm: "元嬰" } }) }));
  t("臨界下緣 灑墨意未秒不進榜", !below.top.some(x => x.name === "灑墨意"));
}
// 秒怪臨界（下修）：冥術 寂滅法攻 6.716459 -> 6.716458823529413。
// 法攻取中點：舊截斷值會誤判秒怪，完整精度傷害 < HP 不秒；略高於門檻才秒。
{
  const mid = HP / ((6.716459 + 6.716458823529413) / 2);
  const r = compute(input({ matk: mid, patk: 0, crit: 0, critmult: 200,
    flows: flows({ "鬼": { on: true, realm: "化神" } }) }));
  t("臨界下修 寂滅不誤判秒怪", !r.top.some(x => x.name === "冥術 寂滅"));
  const above = compute(input({ matk: HP / 6.716458823529413 * (1 + 1e-9), patk: 0, crit: 0, critmult: 200,
    flows: flows({ "鬼": { on: true, realm: "化神" } }) }));
  const row = above.top.find(x => x.name === "冥術 寂滅");
  t("臨界上緣 寂滅達門檻秒怪", !!row && row.critSeg === 0 && Math.abs(row.eff - 100 / 18) < 1e-12);
}

// 排行榜回歸：固定面板快照（名稱順序 + 效率 + 單攻最低倍率顯示值）
{
  const r = compute(input({ realm: "真仙", map: "一圖", monster: "普通怪", incense: "開香", candle: "不開",
    wanjie: 50, crit: 300, critmult: 250, critadd: 0, monsterdmg: 20, zhongtian: 0,
    matk: 80, mbase: 100, patk: 80, pbase: 100, spots: "三怪點", pearl: 0, wanjieLure: 0, gulu: 0,
    flows: flows({ "法": { on: true, realm: "真仙" }, "鬼": { on: true, realm: "真仙" },
      "儒": { on: true, realm: "真仙" }, "體": { on: true, realm: "真仙" },
      "劍": { on: true, realm: "真仙" }, "血": { on: true, realm: "真仙" } }) }));
  t("排行榜名稱順序快照", JSON.stringify(r.top.map(x => x.name)) === JSON.stringify(
    ["冥術 厲魂吼", "八卦兩儀陣", "殘陽三殺戟", "三劫劍法", "風雪之術", "萬劍訣 蕩劍"]));
  t("排行榜效率快照", JSON.stringify(r.top.map(x => x.eff.toFixed(2))) === JSON.stringify(
    ["23.08", "21.43", "20.00", "20.00", "20.00", "28.57"]));
  t("排行榜蕩劍置末（既有規則）", r.top[r.top.length - 1].name === "萬劍訣 蕩劍");
  t("排行榜名稱不重複且至多六筆", r.top.length <= 6 && new Set(r.top.map(x => x.name)).size === r.top.length);
  const bagua = r.top.find(x => x.name === "八卦兩儀陣");
  t("八卦兩儀陣 mMult 完整精度", !!bagua && bagua.mMult === 5.975058823529412);
  t("八卦兩儀陣最低倍率顯示四捨五入", !!bagua && (bagua.minMult * 100).toFixed(2) === "341.03");
  t("總效率/判定快照", r.skillEff.toFixed(2) === "133.08" && r.verdict === "穩定");
}

// 大日沉淵：有效倍率＝倍率×0.3×目前出怪量÷min(當前怪量上限,5)；上限：沒開香 1、開香 6，有開燭再 +1。
// 只留大日沉淵一招，用「剛好能直接秒」的攻擊力上下各偏一點點，驗證有效倍率；答案都是手算。
{
  const sb = { window: {}, structuredClone: o => JSON.parse(JSON.stringify(o)) };
  vm.runInNewContext(coreCode, sb);
  const S = sb.window.Shuaguai, only = S.SKILLS.find(x => x[2] === "大日沉淵");
  S.SKILLS.splice(0, S.SKILLS.length, only);
  const candle = "三檔";
  const cases = [
    ["都沒開（上限1）", { incense: "不開香", candle: "不開" }, 1, 0.3],
    ["只開燭（上限2）", { incense: "不開香", candle: candle }, 2, 0.3],
    ["開香三怪點（上限6）", { incense: "開香", candle: "不開", spots: "三怪點" }, 3, 0.18],
    ["開香二怪點（上限6）", { incense: "開香", candle: "不開", spots: "二怪點" }, 2, 0.12],
    ["開香中天引魔珠（上限6）", { incense: "開香", candle: "不開", spots: "三怪點", ztLure: true, pearl: 50 }, 4.5, 0.27],
    ["香燭都開（上限7）", { incense: "開香", candle: candle, spots: "三怪點" }, 4, 0.24]];
  const base = { realm: "大羅", crit: 0, critmult: 200, flows: flows({ "法": { on: true, realm: "大羅" } }) };
  for (const [name, over, spawn, factor] of cases) {
    const hp = S.compute(input({ ...base, ...over, matk: 1, patk: 0 })).HP;
    const run = (m, p) => S.compute(input({ ...base, ...over, matk: m, patk: p }));
    const need = hp / (8.526 * factor), up = run(need * (1 + 1e-9), 0), down = run(need * (1 - 1e-9), 0);
    t("大日沉淵 " + name + " 出怪量", hp > 0 && Math.abs(up.spawn - spawn) < 1e-12);
    t("大日沉淵 " + name + " 法攻有效倍率", up.top.length === 1 && up.top[0].critSeg === 0 && down.top.length === 0);
    t("大日沉淵 " + name + " 清怪效率照舊", Math.abs(up.top[0].eff - Math.min(5, spawn) / 25 * 100) < 1e-9);
    t("大日沉淵 " + name + " 最低倍率換回神通本身的倍率", Math.abs(up.top[0].minMult - 8.526) < 1e-6);
    const pn = hp / (1.28 * factor);
    t("大日沉淵 " + name + " 物攻有效倍率", run(0, pn * (1 + 1e-9)).top.length === 1 && run(0, pn * (1 - 1e-9)).top.length === 0);
  }
}

// 永焰燼天訣：出怪量 1 隻用 物 18.10／法 4.10；超過 1 隻 ×0.7（物 12.67／法 2.87）。
{
  const sb = { window: {}, structuredClone: o => JSON.parse(JSON.stringify(o)) };
  vm.runInNewContext(coreCode, sb);
  const S = sb.window.Shuaguai, only = S.SKILLS.find(x => x[2] === "永焰燼天訣");
  S.SKILLS.splice(0, S.SKILLS.length, only);
  const base = { realm: "大羅", crit: 0, critmult: 200, flows: flows({ "體": { on: true, realm: "太乙" } }) };
  for (const [name, over, spawn, p, m] of [
    ["1 隻", { incense: "不開香", candle: "不開" }, 1, 18.1, 4.1],
    ["只開燭 2 隻", { incense: "不開香", candle: "三檔" }, 2, 12.67, 2.87],
    ["開香 3 隻", { incense: "開香", candle: "不開", spots: "三怪點" }, 3, 12.67, 2.87],
    ["開香 5 隻", { incense: "開香", candle: "三檔", spots: "三怪點", ztLure: true }, 5, 12.67, 2.87]]) {
    const hp = S.compute(input({ ...base, ...over })).HP;
    const run = (patk, matk) => S.compute(input({ ...base, ...over, patk, matk })).top;
    const up = run(hp / p * (1 + 1e-9), 0);
    t("永焰 " + name + " 物攻倍率", up.length === 1 && up[0].critSeg === 0 && run(hp / p * (1 - 1e-9), 0).length === 0);
    t("永焰 " + name + " 法攻倍率", run(0, hp / m * (1 + 1e-9)).length === 1 && run(0, hp / m * (1 - 1e-9)).length === 0);
    t("永焰 " + name + " 效率照舊", Math.abs(up[0].eff - Math.min(4, spawn) / 20 * 100) < 1e-9);
    t("永焰 " + name + " 最低倍率換回遊戲內倍率", Math.abs(up[0].minMult - 18.1) < 1e-6);
  }
  t("永焰 表內數值與 1810%／410% 的 0.91 折相同", Math.abs(only[7] - 18.1 * 0.91) < 1e-12 && Math.abs(only[8] - 4.1 * 0.91) < 1e-12);
}

// 星之燼 殞殺：冷卻＝25−min(目前出怪量,4)；其他神通冷卻照原表。
{
  const sb = { window: {}, structuredClone: o => JSON.parse(JSON.stringify(o)) };
  vm.runInNewContext(coreCode, sb);
  const S = sb.window.Shuaguai, only = S.SKILLS.filter(x => x[2] === "星之燼 殞殺");
  S.SKILLS.splice(0, S.SKILLS.length, ...only);
  const base = { realm: "大羅", matk: 1e6, patk: 0, crit: 0, critmult: 200, flows: flows({ "法": { on: true, realm: "大羅" } }) };
  for (const [name, over, spawn, cd] of [
    ["都沒開", { incense: "不開香", candle: "不開" }, 1, 24],
    ["只開燭", { incense: "不開香", candle: "三檔" }, 2, 23],
    ["三怪點", { incense: "開香", candle: "不開", spots: "三怪點" }, 3, 22],
    ["平均 3.5 隻", { incense: "開香", candle: "不開", spots: "三怪點", pearl: 50 }, 3.5, 21.5],
    ["剛好 4 隻", { incense: "開香", candle: "三檔", spots: "三怪點" }, 4, 21],
    ["超過 4 隻仍是 21", { incense: "開香", candle: "三檔", spots: "三怪點", ztLure: true }, 5, 21]]) {
    const row = S.compute(input({ ...base, ...over })).top[0];
    t("星之燼 " + name + " 冷卻", !!row && Math.abs(row.cd - cd) < 1e-12);
    t("星之燼 " + name + " 清怪效率用新冷卻", !!row && Math.abs(row.eff - Math.min(4, spawn) / cd * 100) < 1e-9);
  }
  const other = compute(input({ matk: 1e6, patk: 1e6, flows: flows({ "儒": { on: true, realm: "元嬰" } }) })).top;
  t("其他神通冷卻照原表", other.length > 0 && other.every(x => SKILLS.some(s => s[2] === x.name && s[5] === x.cd)));
}

// 專屬會心模型：無量連斬（前 5 段會心率 +10%、第 6 段必定會心）、修羅三斬（每段 +25%），上限都是 50%。
// 只留第 k 段那一列（其餘列倍率歸 0），攻擊力取「k 段會心剛好打死」，機率和手算的二項分佈比。
{
  const C = { 3: [1, 3, 3, 1], 5: [1, 5, 10, 10, 5, 1] };
  const atLeast = (k, n, p) => C[n].reduce((a, c, i) => i >= k ? a + c * p ** i * (1 - p) ** (n - i) : a, 0);
  let checked = 0;
  for (const [name, realm, hits, model] of [
    ["無量連斬", "金仙", 6, (k, c) => atLeast(k - 1, 5, Math.min(c + 0.1, 0.5))],
    ["修羅三斬", "大乘", 3, (k, c) => atLeast(k, 3, Math.min(c + 0.25, 0.5))]]) {
    const sb = { window: {}, structuredClone: o => JSON.parse(JSON.stringify(o)) };
    vm.runInNewContext(coreCode, sb);
    const S = sb.window.Shuaguai, all = S.SKILLS.filter(x => x[2] === name);
    t(name + " 段數", all.length === hits && all.every(x => x[4] === hits));
    for (const crit of [0, 100, 200, 100000]) for (let k = 1; k <= hits; k++) {
      S.SKILLS.splice(0, S.SKILLS.length, ...all.map((x, i) => i === k - 1 ? x : [...x.slice(0, 7), 0, 0]));
      const over = { realm: "大羅", crit, critmult: 1000, flows: flows({ "體": { on: true, realm } }) };
      const { HP: hp, crate } = S.compute(input(over));
      const res = S.compute(input({ ...over, patk: hp / (all[0][7] * (hits - k + k * 10)) * (1 + 1e-9) })), row = res.top[0];
      t(name + " 需 " + k + " 段會心、面板會心 " + crit, !!row && row.critSeg === k && Math.abs(row.prob - model(k, crate)) < 1e-12
        && Math.abs(row.eff - row.prob / row.cd * 100) < 1e-9);
      checked++;
    }
  }
  t("會心模型共驗 36 種情況", checked === 36);
  // 面板會心率要真的涵蓋 0、中間值與 50% 上限，不然上面等於沒測
  const rates = [0, 100, 200, 100000].map(crit => compute(input({ realm: "大羅", crit })).crate);
  t("測到的面板會心率涵蓋 0、中間、上限", rates[0] === 0 && rates.some(x => x > 0 && x < 0.4) && rates[3] === 0.5);
}

// ---- 萬妖果：假 DOM 實際執行頁面計算 script ----
{
  const code = scriptsOf("萬妖果計算機/index.html").find(s => s.includes("out-current-stage"));
  const els = {};
  const get = id => els[id] || (els[id] = { id, value: "", textContent: "", hidden: false, listeners: {}, options: [{ textContent: "" }], classList: { toggle() {} },
    appendChild() {}, addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    setAttribute() {}, getAttribute() { return null; } });
  const sb = { console, __store: { getItem: () => null, setItem: () => {} },
    document: { getElementById: get, createElement: () => get("opt" + Math.random()),
      documentElement: get("html") },
    window: { matchMedia: () => ({ matches: false }), CalcUI: { confirmButton() {} } } };
  vm.runInNewContext(code, sb);
  const set = (id, v) => { get(id).value = String(v); };
  const fire = () => (get("in-progress").listeners.input || []).forEach(f => f());
  set("in-main-realm", "大羅"); set("in-calc-realm", "大羅"); set("in-stage", "後期"); set("in-top", "否");
  set("in-lv-exp", 0); set("in-lv-qual", 0); set("in-lv-surge", 0); set("in-quality", "白"); set("in-count", 0);
  const current = p => { set("in-progress", p); fire(); return get("out-current-stage").textContent; };
  // 目前重數：<100 不圓滿（顯示最高重），>=100 才圓滿
  t("萬妖果目前 99.99% 二十重", current(99.99) === "大羅後期 二十重");
  t("萬妖果目前 99.9999% 不圓滿", current(99.9999) === "大羅後期 二十重");
  t("萬妖果目前 99.99999% 不圓滿", current(99.99999) === "大羅後期 二十重");
  t("萬妖果目前 100% 圓滿", current(100) === "大羅後期 圓滿");
  t("萬妖果目前 100.0001% 圓滿", current(100.0001) === "大羅後期 圓滿");
  t("萬妖果目前 150% 圓滿", current(150) === "大羅後期 圓滿");
  t("萬妖果目前 0% 一重", current(0) === "大羅後期 一重");
  set("in-calc-realm", ""); t("萬妖果計算境界空白＝跟著主修境界", current(0) === "大羅後期 一重" && current(99.99) === "大羅後期 二十重");
  set("in-calc-realm", "化神"); set("in-stage", "前期");
  t("萬妖果化神前期 99.9999% 八重不圓滿", current(99.9999) === "化神前期 八重");
  t("萬妖果化神前期 100% 圓滿", current(100) === "化神前期 圓滿");
  // 其餘不變：達到境界（subStage）與 >100% 顯示保留
  set("in-calc-realm", "大羅"); set("in-stage", "後期"); set("in-count", 0);
  current(150);
  t("萬妖果達到境界 >100% 保留大羅後期圓滿與百分比",
    get("out-reach").textContent === "大羅後期 圓滿" && get("out-reach-pct").textContent === "150.00%");
  set("in-count", 100000); current(99);
  t("萬妖果吃果超過上限達到境界保留",
    get("out-current-stage").textContent === "大羅後期 二十重"
    && get("out-reach").textContent === "大羅後期 圓滿"
    && parseFloat(get("out-reach-pct").textContent) > 100);
  set("in-count", 0); current(50);
  t("萬妖果達到境界一般進度不變",
    get("out-reach").textContent === "大羅後期 十四重" && get("out-reach-pct").textContent === "50.00%");
}

console.log("通過 " + pass + " / 失敗 " + fail + " / 總計 " + (pass + fail));
if (failures.length) console.log("失敗項目:\n- " + failures.join("\n- "));
process.exit(fail ? 1 : 0);

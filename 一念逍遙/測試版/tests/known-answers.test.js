// 四計算機已知答案測試：每計算機 5 組，期望值手算/定案數據鎖定，離線不連 Firebase。
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const BASE = path.join(__dirname, "..");
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function near(a, b) { return Math.abs(a - b) < 1e-6; }
function scripts(rel) { const h = fs.readFileSync(path.join(BASE, rel), "utf8");
  return [...h.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]); }

// 刷怪 5 組（返虛一圖普通怪、全流派返虛、會心倍率200）
{
  const code = scripts("刷怪計算機/index.html").find(s => s.includes("window.Shuaguai"));
  const sb = { window: {}, structuredClone: o => JSON.parse(JSON.stringify(o)) };
  vm.runInNewContext(code, sb);
  const { compute, DEFAULT_STATE } = sb.window.Shuaguai;
  const run = over => { const s = JSON.parse(JSON.stringify(DEFAULT_STATE));
    for (const k in s.flows) s.flows[k] = { on: true, realm: "返虛" };
    Object.assign(s, over); return compute(s); };
  t("刷怪1 雙攻0無榜", run({ patk: 0, matk: 0, crit: 0, critmult: 200 }).top.length === 0);
  const r2 = run({ patk: 10, matk: 0, crit: 0, critmult: 200 });
  t("刷怪2 物攻10榜首破一劍法效率100/8", r2.top[0].name === "破一劍法" && near(r2.top[0].eff, 12.5) && r2.top[0].prob === 1);
  const r3 = run({ patk: 0, matk: 10, crit: 0, critmult: 200 });
  t("刷怪3 法攻10榜首三陰爪效率100/6", r3.top[0].name === "三陰爪" && near(r3.top[0].eff, 100 / 6));
  t("刷怪4 物攻0.01不秒無榜", run({ patk: 0.01, matk: 0, crit: 0, critmult: 200 }).top.length === 0);
  const r5 = run({ patk: 10, matk: 10, crit: 100, critmult: 200 });
  t("刷怪5 雙攻10會心100榜首三陰爪", r5.top[0].name === "三陰爪" && near(r5.top[0].eff, 100 / 6) && r5.top.length === 6);
}
// 萬妖果 5 組（perFruit 期望修為/顆）
{
  const html = fs.readFileSync(path.join(BASE, "萬妖果計算機/index.html"), "utf8");
  const baseM = html.match(/var BASE = (\{[^}]+\});/);
  const fnM = html.match(/function perFruit[\s\S]*?\n  \}\n/);
  const sb = {}; vm.createContext(sb);
  vm.runInContext("var BASE=" + baseM[1] + ";" + fnM[0] + ";this.perFruit=perFruit;", sb);
  const pf = sb.perFruit;
  // 手算：化神 base65000、lv0、sel白 probs=[1,0..]、靈湧 p=0.1
  // surgeRate=1/(.1+.162+.2187+.2916+.3645+6*.9^5)=0.21342029，期望=65000*(1+rate*0.5)
  t("萬妖果1 化神lv0白=71936.16", near(pf("化神", 0, 0, 0, false, 1), 71936.15958715978));
  t("萬妖果2 頂級=1.5倍", near(pf("化神", 0, 0, 0, true, 1), 71936.15958715978 * 1.5));
  t("萬妖果3 反虛/化神=96000/65000", near(pf("反虛", 0, 0, 0, false, 1) / pf("化神", 0, 0, 0, false, 1), 96000 / 65000));
  t("萬妖果4 修為lv10化神+40%", near(pf("化神", 10, 0, 0, false, 1), 71936.15958715978 * 1.4));
  t("萬妖果5 選紅>選白", pf("化神", 0, 0, 0, false, 6) > pf("化神", 0, 0, 0, false, 1));
}
// 星痕 5 組（零星最高+三星增量和=三星最高，手算鎖定）
{
  const html = fs.readFileSync(path.join(BASE, "星痕計算機/index.html"), "utf8");
  const m = html.match(/var STARS = (\[[\s\S]*?\]);/);
  const STARS = vm.runInNewContext(m[1]);
  const cases = [["鬼金羊", 7.2], ["觜火猴", 12.1], ["角木蛟", 21.1], ["鬥木獬", 15.1], ["軫水蚓", 14.4]];
  for (const [name, max3] of cases) {
    const st = STARS.find(x => x.name === name);
    t("星痕 " + name + " max0+inc和=max3=" + max3,
      near(st.max0 + st.inc.reduce((a, b) => a + b, 0), max3) && near(st.max3, max3));
  }
}
// 寵物 5 組（computePet 成本向量鎖定）
{
  const html = fs.readFileSync(path.join(BASE, "寵物計算機/index.html"), "utf8");
  const m = html.match(/\/\*__PET_V39_PURE_START__\*\/([\s\S]*?)\/\*__PET_V39_PURE_END__\*\//);
  const sb = { window: {} }; vm.createContext(sb); vm.runInContext(m[1], sb);
  const P = sb.window.__petV39;
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let r = P.computePet("無寵物", [0,0,0], "維持原狀", [null,null,null]);
  t("寵物1 無寵物成本全0", r.ok && eq(r.tgtCost, [0,0,0,0,0]));
  r = P.computePet("靈品", [0,0,0], "靈品", [10,10,10]);
  t("寵物2 靈品0→10/10/10", r.ok && eq(r.curCost, [17,1345,477,92,0]) && eq(r.tgtCost, [55,2905,2157,1057,0]));
  r = P.computePet("仙品+2", [10,10,10], "仙品+2", [20,20,20]);
  t("寵物3 仙品+2 10→20", r.ok && eq(r.tgtCost, [177,12772,8643,5034,69]) && r.tgtStage === 2);
  r = P.computePet("仙品+2", [20,20,20], "仙品+2", [30,30,30]);
  t("寵物4 仙品+2 20→30", r.ok && eq(r.tgtCost, [230,16312,11835,9486,132]) && r.tgtStage === 3);
  r = P.computePet("紫", [0,0,0], "靈品", [0,0,0]);
  t("寵物5 紫→靈品", r.ok && eq(r.curCost, [8,540,167,25,0]) && eq(r.tgtCost, [17,1345,477,92,0]));
}
console.log("通過 " + pass + " / 失敗 " + fail + " / 總計 " + (pass + fail));
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }

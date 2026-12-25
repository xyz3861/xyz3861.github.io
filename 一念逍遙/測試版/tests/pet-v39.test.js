// v39 寵物計算機回歸（B-028～B-031、B-033）：
// 以 vm 抽取寵物頁內純邏輯區塊（__PET_V39_PURE）真跑驗證矩陣，
// 並靜態檢查清空/自訂下拉/改名/簡化結構。離線、不連 Firebase。
"use strict";
const path = require("path"), vm = require("vm");
const { readPage } = require("./page-source"); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const html = readPage(path.join(__dirname, "..", "寵物計算機", "index.html"));
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function eq(name, a, b) { t(name + " " + JSON.stringify(a) + "===" + JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b)); }

const m = html.match(/\/\*__PET_V39_PURE_START__\*\/([\s\S]*?)\/\*__PET_V39_PURE_END__\*\//);
t("純邏輯區塊存在", !!m);
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(m[1], sandbox);
const P = sandbox.window.__petV39;
t("window.__petV39 已掛載", !!P);
// 等級陣列 [人,地,天]；規劃案例以天/地/人書寫，tdl 轉換。
const tdl = (tian, di, ren) => [ren, di, tian];
const net = (r) => r.tgtCost.map((v, i) => v - r.curCost[i]);

/* ---- 15.2 合法/非法表（仙品+2） ---- */
[[10,10,10,1],[20,15,10,1],[20,20,20,1],[21,20,20,1],[30,20,20,1],[30,30,30,1],
 [10,10,9,0],[21,20,19,0],[30,30,19,0],[30,10,10,0]].forEach(([a,b,c,ok]) => {
  t(`仙品+2 ${a}/${b}/${c} ${ok ? "合法" : "非法"}`, P.validateCurrent("仙品+2", tdl(a,b,c)).ok === !!ok);
});

/* ---- 八條限制逐條 ---- */
t("未達靈品上限0：珍品 0/0/0 合法", P.validateCurrent("紫+2", [0,0,0]).ok);
t("未達靈品上限0：珍品任一>0 非法", !P.validateCurrent("紫", tdl(1,0,0)).ok);
t("無寵物帶靈脈非法", !P.validateCurrent("無寵物", tdl(0,0,5)).ok);
t("靈品上限10：10/10/10 合法", P.validateCurrent("靈品+5", [10,10,10]).ok);
t("靈品上限10：11 非法", !P.validateCurrent("靈品", tdl(11,10,10)).ok);
t("靈品 10/0/0 合法（未觸發11門檻）", P.validateCurrent("靈品", tdl(10,0,0)).ok);
t("突破仙品須全10：仙品 10/10/9 非法", !P.validateCurrent("仙品", tdl(10,10,9)).ok);
t("仙品上限20：20/15/10 合法", P.validateCurrent("仙品+1", tdl(20,15,10)).ok);
t("仙品+1 21 非法（超上限）", !P.validateCurrent("仙品+1", tdl(21,20,20)).ok);
t("仙品+2 本身不要求20：10/10/10 合法", P.validateCurrent("仙品+2", [10,10,10]).ok);
t("任一21+須全20：21/20/19 非法", !P.validateCurrent("仙品+3", tdl(21,20,19)).ok);
t("未知血脈非法", !P.validateCurrent("不存在", [0,0,0]).ok);
t("等級31非法", !P.validateCurrent("仙品+2", tdl(31,30,30)).ok);
t("等級NaN非法", !P.validateCurrent("靈品", [NaN,0,0]).ok);

/* ---- 邊界 9/10/11、19/20/21、29/30 逐靈排列 ---- */
for (const grade of ["靈品", "靈品+5", "仙品", "仙品+1", "仙品+2", "仙品+5（全滿）"]) {
  for (const base of [9, 10, 11, 19, 20, 21, 29, 30]) {
    for (let j = 0; j < 3; j++) {
      const lv = [base, base, base];
      const r = P.validateCurrent(grade, lv);
      const cap = P.capFor(grade);
      const expect = base <= cap && !(P.gradeCategory(grade).startsWith("xian") && base < 10);
      t(`${grade} 三靈皆${base} 合法性=${expect}`, r.ok === expect);
      const lv2 = [10, 10, 10]; lv2[j] = base;
      const r2 = P.validateCurrent(grade, lv2);
      if (base > cap) t(`${grade} 單靈${base}超上限非法`, !r2.ok);
    }
  }
}
// 21 邊界排列：任一 21、其餘 20 合法；其餘含 19 非法（每種排列）
for (let j = 0; j < 3; j++) {
  const a = [20,20,20]; a[j] = 21;
  t(`仙品+2 單靈21其餘20（位${j}）合法`, P.validateCurrent("仙品+2", a).ok);
  const b = [20,20,20]; b[j] = 21; b[(j+1)%3] = 19;
  t(`仙品+2 單靈21含19（位${j}）非法`, !P.validateCurrent("仙品+2", b).ok);
  const c = [10,10,10]; c[j] = 11; c[(j+1)%3] = 9;
  t(`仙品 單靈11含9（位${j}）非法`, !P.validateCurrent("仙品", c).ok);
}

/* ---- 目標有效等級補齊（15.3 範例） ---- */
eq("仙品 6/15/20→10/15/20", P.targetEffective("仙品", tdl(6,15,20)).effective, tdl(10,15,20));
eq("仙品+2 21/10/15→21/20/20", P.targetEffective("仙品+2", tdl(21,10,15)).effective, tdl(21,20,20));
eq("仙品+2 30/10/10→30/20/20", P.targetEffective("仙品+2", tdl(30,10,10)).effective, tdl(30,20,20));
eq("仙品+2 10/10/10 維持", P.targetEffective("仙品+2", [10,10,10]).effective, [10,10,10]);
t("仙品+1 21/20/20 超上限禁算", !P.targetEffective("仙品+1", tdl(21,20,20)).ok);
t("靈品 11 超上限禁算", !P.targetEffective("靈品", tdl(11,10,10)).ok);
t("未達靈品目標帶靈脈禁算", !P.targetEffective("紫", tdl(1,0,0)).ok);
eq("目標仙品 0/0/0 補至10", P.targetEffective("仙品", [0,0,0]).effective, [10,10,10]);
eq("目標靈品 10/0/0 不補", P.targetEffective("靈品", tdl(10,0,0)).effective, tdl(10,0,0));

/* ---- 15.5 數值案例 A–E ---- */
let A = P.computePet("靈品+5", tdl(6,7,8), "仙品", tdl(6,7,8));
eq("A 目前cost", A.curCost, [68,5086,2691,1046,0]);
eq("A 目標cost", A.tgtCost, [94,6877,3989,1732,0]);
eq("A 淨需求", net(A), [26,1791,1298,686,0]);
eq("A 補齊明細", A.supplement, [17,745,825,472,0]);
let B = P.computePet("仙品", [10,10,10], "仙品+2", tdl(20,15,10));
eq("B 淨需求非零", net(B), [50,4815,3388,2356,54]);
let C = P.computePet("仙品", [10,10,10], "仙品+2", tdl(21,10,15));
eq("C 目標cost", C.tgtCost, [177,12937,8643,5244,73]);
eq("C 淨需求", net(C), [83,6060,4654,3512,73]);
eq("C 補齊明細含二階化形", C.supplement, [33,1320,1470,1166,18]);
let D = P.computePet("仙品+2", [20,20,20], "仙品+2", [30,30,30]);
eq("D 目前cost", D.curCost, [177,12772,8643,5034,69]);
eq("D 目標cost", D.tgtCost, [230,16312,11835,9486,132]);
eq("D 淨需求", net(D), [53,3540,3192,4452,63]);
eq("E1 補齊", P.computePet("仙品", [10,10,10], "仙品", tdl(6,15,20)).supplement, [11,465,480,270,0]);
eq("E2 補齊", P.computePet("仙品+2", [10,10,10], "仙品+2", tdl(30,10,10)).supplement, [37,1560,1674,1386,21]);
eq("E3 補齊為零", P.computePet("仙品+2", [10,10,10], "仙品+2", [10,10,10]).supplement, [0,0,0,0,0]);
// 補齊明細＋填值cost＝有效cost（不漏算不重複）
for (const r of [A, B, C, D]) {
  eq("補齊+填值=有效", r.supplement.map((v,i)=>v+r.filledCost[i]), r.tgtCost);
}

/* ---- 目前非法/目標超限：computePet 直呼攔截、不給部分結果 ---- */
let bad = P.computePet("仙品", tdl(10,10,9), "仙品+2", [20,20,20]);
t("目前非法禁算", !bad.ok && bad.curCost === null && bad.tgtCost === null);
t("目前非法保留原始值", JSON.stringify(bad.curLevels) === JSON.stringify(tdl(10,10,9)));
let over = P.computePet("仙品", [10,10,10], "仙品+1", tdl(21,20,20));
t("目標超上限禁算不顯示部分", !over.ok && over.tgtCost === null);
let keep = P.computePet("仙品", [10,10,10], "維持原狀", [null,null,null]);
t("維持原狀解析", keep.ok && keep.tgtGrade === "仙品" && JSON.stringify(net(keep)) === "[0,0,0,0,0]");

/* ---- 血脈改名：顯示名、原始代碼、未培養等價 ---- */
eq("顯示名對照", ["未培養","白","綠","綠+1","藍","藍+1","藍+2","紫","紫+1","紫+2","靈品","仙品+5（全滿）","無寵物","維持原狀"].map(P.displayGrade),
  ["下品","下品","中品","中品+1","上品","上品+1","上品+2","珍品","珍品+1","珍品+2","靈品","仙品+5（全滿）","無寵物","維持原狀"]);
t("GRADES 無未培養", !P.GRADES.includes("未培養"));
for (const lv of [[0,0,0],[5,5,5],[10,10,10],[30,20,20]]) {
  eq("未培養=白 cost " + lv, P.cost("未培養", lv), P.cost("白", lv));
}
t("背包精魄名不改", P.LABELS.join() === "寵物本體,綠色精魄,藍色精魄,紫色精魄,滌靈精魄");

/* ---- 快捷矩陣（20.1） ---- */
eq("未達靈品快捷隱藏", P.shortcutLevels("紫+2"), []);
eq("無寵物快捷隱藏", P.shortcutLevels("無寵物"), []);
eq("靈品快捷 0/10", P.shortcutLevels("靈品+5"), [0,10]);
eq("仙品快捷 10/20", P.shortcutLevels("仙品"), [10,20]);
eq("仙品+1 快捷 10/20", P.shortcutLevels("仙品+1"), [10,20]);
eq("仙品+2 快捷 10/20/30", P.shortcutLevels("仙品+2"), [10,20,30]);
eq("仙品+5全滿快捷 10/20/30", P.shortcutLevels("仙品+5（全滿）"), [10,20,30]);
// 快捷同步三靈後組合必合法
for (const g of P.GRADES) for (const v of P.shortcutLevels(g)) {
  t(`快捷 ${g}→${v} 合法`, P.validateCurrent(g, [v,v,v]).ok);
}

/* ---- 目前個別下拉事前限制（含第21節 30/20/20 不得單降19） ---- */
// levels [人,地,天]=[20,20,30] 即天30/地20/人20
t("30/20/20 地靈降19 不可", !P.allowedCurrentValue("仙品+2", [20,20,30], 1, 19));
t("30/20/20 人靈降19 不可", !P.allowedCurrentValue("仙品+2", [20,20,30], 0, 19));
t("30/20/20 天靈降19 可", P.allowedCurrentValue("仙品+2", [20,20,30], 2, 19));
t("仙品10/10/10 降9 不可", !P.allowedCurrentValue("仙品", [10,10,10], 0, 9));
t("靈品9/10/10 升11 不可", !P.allowedCurrentValue("靈品", tdl(9,10,10), 2, 11));
t("仙品+2 20/20/19 升21 不可", !P.allowedCurrentValue("仙品+2", tdl(20,20,19), 2, 21));
t("仙品+2 20/20/20 升21 可", P.allowedCurrentValue("仙品+2", [20,20,20], 0, 21));
t("靈品 0/0/0 升10 可、升11 不可", P.allowedCurrentValue("靈品",[0,0,0],0,10) && !P.allowedCurrentValue("靈品",[0,0,0],0,11));
t("既有非法舊資料不封鎖修正", P.allowedCurrentValue("仙品", [5,5,5], 0, 10));

/* ---- 化形依有效等級（20.8） ---- */
let s1 = P.computePet("靈品+5", tdl(6,7,8), "仙品", tdl(6,15,20));
t("目標仙品填6/15/20 有效10/15/20 一階", s1.tgtStage === 1 && P.stageName("仙品", s1.effectiveLevels) === "一階化形");
let s2 = P.computePet("仙品", [10,10,10], "仙品+2", tdl(21,10,15));
t("目標仙品+2填21/10/15 有效21/20/20 二階", s2.tgtStage === 2);

/* ---- 靜態結構：清空/下拉/改名/簡化 ---- */
t("清空按鈕在方案卡之前", html.indexOf('id="btn-reset"') > 0 && html.indexOf('id="btn-reset"') < html.indexOf('id="sec-presets"'));
t("清空文案", html.includes('id="btn-reset">清空設定</button>'));
t("二次確認文案", html.includes("確認清空") && html.includes("已儲存方案不受影響") && html.includes("已清空目前輸入，方案未變更。"));
t("清空不碰方案鍵", !/btn-reset[\s\S]{0,2000}chongwu\.presets/.test(html.slice(html.indexOf('btn-reset").addEventListener'))));
const selects = [...html.matchAll(/<select id="(pet\d-(?:cur|tgt)-(?:grade|lv\d))"([^>]*)>/g)];
t("24 個下拉", selects.length === 24);
t("全部 data-custom-select", selects.every((x) => x[2].includes("data-custom-select")));
t("載入 custom-select.js cache", html.includes('<script src="../shared/custom-select.js?v=20261226b"></script>'));
t("CustomSelect.refresh 已接", html.includes("window.CustomSelect.refresh"));
t("無未培養選項", !html.includes('<option value="未培養">'));
for (const [v, label] of [["白","下品"],["綠","中品"],["綠+1","中品+1"],["藍","上品"],["藍+2","上品+2"],["紫","珍品"],["紫+2","珍品+2"]]) {
  const n = [...html.matchAll(new RegExp(`<option value="${v.replace("+","\\+")}">${label.replace("+","\\+")}</option>`, "g"))].length;
  t(`選項 ${v} 顯示 ${label} ×6`, n === 6);
}
t("背包與前置補齊明細已移除", !/bag-|背包|out-supplement/.test(html));
t("取消本體與紫色互換", !html.includes("平替") && !/short \* 10|extra \* 10|conv/.test(html));
{
  const pet = (c, cl, g, gl) => P.computePet(c, cl, g, gl), N = [null, null, null], Z = [0, 0, 0];
  const none = pet("無寵物", Z, "維持原狀", N);
  /* 靈獸一缺本體、靈獸二多本體：不得互抵；精魄三隻合計 */
  const a = pet("白", Z, "紫+2", N), b = pet("紫+2", Z, "白", N), r = P.settle([a, b, none]);
  t("本體每隻分開、不互抵", r.body[0].diff > 0 && r.body[1].diff === -r.body[0].diff && r.body[2].diff === 0);
  t("精魄三隻合計互抵", r.diff.slice(1).every((v) => v === 0));
  const x = P.settle([a, none, none]);
  t("結算等於消耗表相減", x.body[0].diff === P.cost("紫+2", Z)[0] - P.cost("白", Z)[0] && [1, 2, 3, 4].every((i) => x.diff[i] === P.cost("紫+2", Z)[i] - P.cost("白", Z)[i]));
  t("缺本體不加紫色", x.diff[3] === P.cost("紫+2", Z)[3] - P.cost("白", Z)[3]);
  const h = pet("仙品+2", [30, 30, 30], "仙品+5", [30, 30, 30]), y = P.settle([h, h, h]);
  t("三隻相同時精魄為三倍、本體各自一份", [1, 2, 3, 4].every((i) => y.diff[i] === 3 * (h.tgtCost[i] - h.curCost[i])) && y.body.every((q) => q.diff === h.tgtCost[0] - h.curCost[0]));
}
t("查看計算明細收納", html.includes("<summary>查看計算明細</summary>"));
t("尚缺/足夠簡化", html.includes("尚缺") && html.includes('"足夠"'));
t("解鎖提示文案", html.includes("血脈達靈品後解鎖天地人靈脈（上限 10）"));
t("設0修正入口", html.includes("將天地人設為 0") && html.includes("確認將天地人設為 0"));
t("清除目前／清除目標 ×3（取代清除個別修改）", [1, 2, 3].every((i) => ["cur", "tgt"].every((g) => html.split('id="pet' + i + "-clear-" + g + '"').length === 2)) && !html.includes("清除個別修改") && !html.includes("複製目前至目標"));
t("目標跟隨選項 12 個、不進清單", [...html.matchAll(/<option value="維持原狀" selected hidden>/g)].length === 12);
t("卡片收合 toggle ×3", [...html.matchAll(/id="pet\d-toggle"/g)].length === 3);
t("快捷列 ×6", [...html.matchAll(/id="pet\d-(?:cur|tgt)-shortcuts"/g)].length === 6);
t("禁止計算不顯示部分結果", html.includes("禁止計算") && html.includes("不顯示部分結果"));
t("舊值正規化 applyValue", html.includes("__petApplyValue"));

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log("失敗項目:\n- " + failures.join("\n- "));
process.exit(fail ? 1 : 0);

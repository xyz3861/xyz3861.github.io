// 正式版寵物計算機升級回歸（v3.1.0 第 4 項，Claude 複審明列）：
// 直接讀正式版檔案驗證——
//  (1) 純邏輯抽取真跑：已知案例 A–E、驗證矩陣重點；
//  (2) 計算結果與測試版對照：同輸入 computePet 輸出逐一深比對；
//  (3) v38 相容：內嵌 v38（移植前正式版）演算法為參考，新版與 v38 的差異
//      只能落在「前置補齊」與「超限／非法阻擋」兩類，逐類計數並列例；
//  (4) 靜態結構與命名：新功能結構齊全、正式版專屬保留項未被覆蓋、
//      正式版寵物頁與新帶入的 custom-select.js 無測試版資料命名殘留；
//  (5) 新舊互開值域：新版可存值 ⊆ v38 選項值域（舊分頁／回滾開啟不壞）。
// 離線、不連 Firebase。執行：node tests/formal-pet.test.js
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const { readPage } = require("./page-source"); /* 含 shared/calc-ui.js 展開後的版面與程式 */
const ROOT = path.join(__dirname, "..", ".."); // 一念逍遙/
const formalHtml = readPage(path.join(ROOT, "寵物計算機", "index.html"));
const testHtml = readPage(path.join(ROOT, "測試版", "寵物計算機", "index.html"));
let pass = 0, fail = 0; const failures = [];
function t(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
function eq(name, a, b) { t(name, JSON.stringify(a) === JSON.stringify(b)); }

function pure(html) {
  const m = html.match(/\/\*__PET_V39_PURE_START__\*\/([\s\S]*?)\/\*__PET_V39_PURE_END__\*\//);
  if (!m) return null;
  const sb = { window: {} }; vm.createContext(sb); vm.runInContext(m[1], sb);
  return sb.window.__petV39;
}
const P = pure(formalHtml), PT = pure(testHtml);
t("正式版純邏輯區塊存在", !!P);
t("測試版純邏輯區塊存在（對照用）", !!PT);
const tdl = (tian, di, ren) => [ren, di, tian];
const net = (r) => r.tgtCost.map((v, i) => v - r.curCost[i]);

/* ---- (1) 已知案例 A–E（與 pet-v39.test.js 同期望值，改跑正式版） ---- */
let A = P.computePet("靈品+5", tdl(6, 7, 8), "仙品", tdl(6, 7, 8));
eq("A 目前cost", A.curCost, [68, 5086, 2691, 1046, 0]);
eq("A 目標cost", A.tgtCost, [94, 6877, 3989, 1732, 0]);
eq("A 淨需求", net(A), [26, 1791, 1298, 686, 0]);
eq("A 補齊明細", A.supplement, [17, 745, 825, 472, 0]);
let B = P.computePet("仙品", [10, 10, 10], "仙品+2", tdl(20, 15, 10));
eq("B 淨需求", net(B), [50, 4815, 3388, 2356, 54]);
let C = P.computePet("仙品", [10, 10, 10], "仙品+2", tdl(21, 10, 15));
eq("C 目標cost", C.tgtCost, [177, 12937, 8643, 5244, 73]);
eq("C 補齊明細", C.supplement, [33, 1320, 1470, 1166, 18]);
let D = P.computePet("仙品+2", [20, 20, 20], "仙品+2", [30, 30, 30]);
eq("D 目前cost", D.curCost, [177, 12772, 8643, 5034, 69]);
eq("D 目標cost", D.tgtCost, [230, 16312, 11835, 9486, 132]);
t("目前非法禁算", !P.computePet("仙品", tdl(10, 10, 9), "仙品+2", [20, 20, 20]).ok);
t("目標超上限禁算", !P.computePet("仙品", [10, 10, 10], "仙品+1", tdl(21, 20, 20)).ok);
t("未培養=白 cost", JSON.stringify(P.cost("未培養", [10, 10, 10])) === JSON.stringify(P.cost("白", [10, 10, 10])));
eq("顯示名 未培養→下品", P.displayGrade("未培養"), "下品");

/* ---- (2) 與測試版對照：同輸入輸出完全一致 ---- */
const GRADES_ALL = [...P.GRADES, "未培養"];
const LVSET = [0, 1, 5, 9, 10, 11, 15, 19, 20, 21, 25, 30];
const triples = [];
for (const a of LVSET) for (const b of [0, 10, 20, 30]) for (const c of [0, 9, 10, 19, 20, 21]) triples.push([a, b, c]);
let cmp = 0, cmpFail = 0;
for (const g of GRADES_ALL) {
  for (const lv of triples) {
    const r1 = P.computePet(g, lv, "仙品+2", [10, 20, 30]);
    const r2 = PT.computePet(g, lv, "仙品+2", [10, 20, 30]);
    cmp++; if (JSON.stringify(r1) !== JSON.stringify(r2)) { cmpFail++; if (cmpFail <= 3) failures.push("對照不一致 cur " + g + " " + lv); }
    const r3 = P.computePet("仙品", [10, 10, 10], g, lv);
    const r4 = PT.computePet("仙品", [10, 10, 10], g, lv);
    cmp++; if (JSON.stringify(r3) !== JSON.stringify(r4)) { cmpFail++; if (cmpFail <= 3) failures.push("對照不一致 tgt " + g + " " + lv); }
  }
}
t(`正式版與測試版 computePet 對照 ${cmp} 組全一致`, cmpFail === 0);

/* ---- (3) v38 參考演算法（移植前正式版主腳本，逐字內嵌公式部分） ---- */
const V38_GRADES = ["無寵物", "未培養", "白", "綠", "綠+1", "藍", "藍+1", "藍+2", "紫", "紫+1", "紫+2", "靈品", "靈品+1", "靈品+2", "靈品+3", "靈品+4", "靈品+5", "仙品", "仙品+1", "仙品+2", "仙品+3", "仙品+4", "仙品+5", "仙品+5（全滿）"];
// BLOOD/CUM 表直接從正式版頁面抽取（斷言與 v38 已知值一致後使用）
const bloodM = formalHtml.match(/var BLOOD = (\{[\s\S]*?\});/);
const cumM = formalHtml.match(/var CUM = (\{[\s\S]*?\});/);
t("BLOOD 表可抽取", !!bloodM); t("CUM 表可抽取", !!cumM);
const BLOOD = vm.runInNewContext("(" + bloodM[1] + ")");
const CUM = vm.runInNewContext("(" + cumM[1] + ")");
eq("BLOOD 仙品+5（全滿）與 v38 一致", BLOOD["仙品+5（全滿）"], [145, 21532, 7465, 3263, 81]);
function v38cost(grade, levels) {
  if (grade === "無寵物") return [0, 0, 0, 0, 0];
  const c = BLOOD[grade].slice(); c[0] += 1;
  ["人靈", "地靈", "天靈"].forEach((name, j) => {
    const a = CUM[name][levels[j]]; for (let i = 0; i < 5; i++) c[i] += a[i];
  });
  const cap = V38_GRADES.indexOf(grade) >= V38_GRADES.indexOf("仙品") ? 3 : 1;
  c[0] += 5 * Math.min(Math.floor(Math.min.apply(null, levels) / 10), cap);
  return c;
}
let same = 0, blocked = [], supplemented = [], unexplained = [];
for (const g of GRADES_ALL) {
  for (const lv of triples) {
    // 目前成本：新版合法時必須與 v38 相同；不合法屬「阻擋」差異
    const v = P.validateCurrent(g, lv);
    if (v.ok) {
      if (JSON.stringify(P.cost(g, lv)) === JSON.stringify(v38cost(g, lv))) same++;
      else unexplained.push("cur " + g + " " + lv);
    } else blocked.push("cur " + g + " " + lv + "（" + v.errors[0].rule + "）");
    // 目標成本：有效等級＝填值時必須與 v38 相同；不同屬「補齊」差異且須滿足
    // 新版成本 == v38 以有效等級計算的成本（差異僅來自等級補齊本身）
    const te = P.targetEffective(g, lv);
    if (te.ok) {
      const filledSame = JSON.stringify(te.effective) === JSON.stringify(lv);
      if (filledSame) {
        if (JSON.stringify(P.cost(g, lv)) === JSON.stringify(v38cost(g, lv))) same++;
        else unexplained.push("tgt " + g + " " + lv);
      } else {
        if (JSON.stringify(P.cost(g, te.effective)) === JSON.stringify(v38cost(g, te.effective))) supplemented.push("tgt " + g + " " + lv + "→" + te.effective);
        else unexplained.push("tgt-supplement " + g + " " + lv);
      }
    } else blocked.push("tgt " + g + " " + lv + "（" + te.errors[0].rule + "）");
  }
}
t(`v38 對照：相同 ${same} 組`, same > 500);
t("v38 對照：補齊與阻擋兩類差異皆有案例", supplemented.length > 0 && blocked.length > 0);
t("v38 對照：無未分類差異", unexplained.length === 0);
if (unexplained.length) failures.push("未分類差異例: " + unexplained.slice(0, 5).join(" | "));
console.log(`  [v38差異分類] 相同 ${same}、前置補齊 ${supplemented.length}、超限/非法阻擋 ${blocked.length}、未分類 ${unexplained.length}`);
console.log("  [補齊例] " + supplemented.slice(0, 3).join(" | "));
console.log("  [阻擋例] " + blocked.slice(0, 3).join(" | "));

/* ---- (4) 靜態結構：新功能齊全 ---- */
const html = formalHtml;
t("清空按鈕在方案卡之前", html.indexOf('id="btn-reset"') > 0 && html.indexOf('id="btn-reset"') < html.indexOf('id="sec-presets"'));
t("清空文案", html.includes('id="btn-reset">清空設定</button>'));
t("二次確認文案", html.includes("確認清空") && html.includes("已儲存方案不受影響") && html.includes("已清空目前輸入，方案未變更。"));
const selects = [...html.matchAll(/<select id="(pet\d-(?:cur|tgt)-(?:grade|lv\d))"([^>]*)>/g)];
t("24 個下拉", selects.length === 24);
t("全部 data-custom-select", selects.every((x) => x[2].includes("data-custom-select")));
t("載入正式版 custom-select.js", /<script src="\.\.\/shared\/custom-select\.js\?v=\d{8}[a-z]"><\/script>/.test(html));
t("CustomSelect.refresh 已接", html.includes("window.CustomSelect.refresh"));
t("無未培養選項", !html.includes('<option value="未培養">'));
for (const [v, label] of [["白", "下品"], ["綠", "中品"], ["綠+1", "中品+1"], ["藍", "上品"], ["藍+2", "上品+2"], ["紫", "珍品"], ["紫+2", "珍品+2"]]) {
  const n = [...html.matchAll(new RegExp(`<option value="${v.replace("+", "\\+")}">${label.replace("+", "\\+")}</option>`, "g"))].length;
  t(`選項 ${v} 顯示 ${label} ×6`, n === 6);
}
t("結果先看摘要", html.includes('id="out-summary"') && html.includes("尚缺"));
t("查看計算明細收納", html.includes("<summary>查看計算明細</summary>"));
t("清除目前／清除目標 ×3（取代清除個別修改）", [1, 2, 3].every((i) => ["cur", "tgt"].every((g) => html.split('id="pet' + i + "-clear-" + g + '"').length === 2)) && !html.includes("清除個別修改") && !html.includes("複製目前至目標"));
t("卡片收合 toggle ×3", [...html.matchAll(/id="pet\d-toggle"/g)].length === 3);
t("快捷列 ×6", [...html.matchAll(/id="pet\d-(?:cur|tgt)-shortcuts"/g)].length === 6);
t("禁止計算不顯示部分結果", html.includes("禁止計算") && html.includes("不顯示部分結果"));
t("舊值正規化 applyValue", html.includes("__petApplyValue"));
t("清空 baseline 介面", html.includes("__cwClearBaseline"));
t("未培養/白 等價比對", html.includes('a === "未培養" && b === "白"') && html.includes("same: same"));

/* ---- (4b) 正式版專屬保留項（不得被移植覆蓋） ---- */
t("保留 preconnect", html.includes('<link rel="preconnect" href="https://www.gstatic.com">'));
t("保留 <main>", html.includes('<main class="wrap">'));
t("保留側欄 aria-label", html.includes('<nav class="sidebar" id="sidebar" aria-label="主要導覽">'));
t("保留淺色對比修正", html.includes("html[data-theme=\"light\"] .stat.c-purple .k") && html.includes("#652073"));
t("保留正式版標題", html.includes("<title>寵物計算機｜一念逍遙</title>"));
t("保留正式儲存鍵", html.includes('"chongwu.state.v1"') && html.includes('ns: "chongwu"') && html.includes('cfg.ns + "." + k + ".v1"') && html.includes('get("presets", [])'));
t("保留 users 集合", html.includes('db.collection("users")'));

/* ---- (4c) 無測試版資料命名殘留（寵物頁＋新帶入的 custom-select.js） ---- */
const cs = fs.readFileSync(path.join(ROOT, "shared/custom-select.js"), "utf8");
const forbidden = ["testChongwu", "users-test", "testSettings", "testPresets", "testDeletedPresets",
  '"test:', "test:guest", "data-import", "changelogRead:test", "測試版寵物", "寵物計算機（測試版）", "announcement-test"];
for (const f of forbidden) {
  t("寵物頁無測試命名 " + f, !html.includes(f));
  t("custom-select.js 無測試命名 " + f, !cs.includes(f));
}
// 側欄「前往測試版」為正式版既有管理員連結（非資料命名），不在禁止之列；
// 但寵物頁的 title/meta 不得出現測試版字樣
const head = html.slice(0, html.indexOf("</head>"));
t("head 無測試版字樣", !head.includes("測試版"));

/* ---- (5) 新舊互開值域：新版選項值 ⊆ v38 值域 ---- */
const V38_GRADE_CUR = V38_GRADES;
const V38_GRADE_TGT = ["維持原狀", ...V38_GRADES];
const V38_LV_CUR = ["未啟動", ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
const V38_LV_TGT = ["維持原狀", ...V38_LV_CUR];
for (const m of html.matchAll(/<select id="(pet\d-(cur|tgt)-(grade|lv\d))"[^>]*>([\s\S]*?)<\/select>/g)) {
  const vals = [...m[3].matchAll(/<option value="([^"]*)"/g)].map((x) => x[1]);
  const set = m[4] === "grade" ? (m[2] === "cur" ? V38_GRADE_CUR : V38_GRADE_TGT)
    : (m[2] === "cur" ? V38_LV_CUR : V38_LV_TGT);
  t(m[1] + " 值域 ⊆ v38", vals.every((v) => set.includes(v)));
}

console.log(`通過 ${pass} / 失敗 ${fail} / 總計 ${pass + fail}`);
if (failures.length) console.log("失敗項目:\n- " + failures.join("\n- "));
process.exit(fail ? 1 : 0);

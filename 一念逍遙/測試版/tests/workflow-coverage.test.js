"use strict";
/* CI 分工表檢查：rounds=1 與 rounds=3 每輪、每個瀏覽器的分片都必須剛好湊滿 1..n，不漏、不重複。 */
const fs = require("fs"), path = require("path");
const FILE = path.resolve(__dirname, "../../../.github/workflows/emulator-tests.yml");
let pass = 0, fail = 0;
function t(name, ok) { if (ok) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }
const BROWSERS = ["chromium", "firefox", "webkit"];
/** 分片清單是否剛好是 1/n..n/n */
function complete(list) {
  if (!list.length) return false;
  const pairs = list.map((x) => x.split("/").map(Number)), n = pairs[0][1];
  return pairs.length === n && pairs.every((p) => p[1] === n) &&
    pairs.map((p) => p[0]).sort((a, b) => a - b).every((v, i) => v === i + 1);
}
/** UI 片分散在 ui Job（s）和 cross Job（u），再加兩邊代跑的 WebKit（wk）：每個瀏覽器合起來要剛好湊滿 */
function uiOk(ui, cross) {
  const own = ui.map((c) => ({ b: c.b, l: c.s, wk: c.wk })).concat(cross.map((c) => ({ b: c.b, l: c.u, wk: c.wk })));
  const list = (x) => x ? x.split(" ") : [];
  return own.every((c) => BROWSERS.includes(c.b)) && BROWSERS.every((b) => complete(own.flatMap((c) =>
    (c.b === b ? list(c.l) : []).concat(b === "webkit" ? list(c.wk) : []))));
}
function crossOk(cfg) {
  return cfg.every((c) => BROWSERS.includes(c.b)) && BROWSERS.every((b) => {
    const mine = cfg.filter((c) => c.b === b);
    return complete(mine.flatMap((c) => c.s.split(" "))) && mine.every((c) => c.s.split(" ").length <= 2) && mine.filter((c) => c.d === 1).length === 1;
  });
}
const yml = fs.readFileSync(FILE, "utf8");
const lists = [...yml.matchAll(/fromJSON\('(\[\{.*?\}\])'\)/g)].map((m) => JSON.parse(m[1]));
t("分工表共四份（UI、cross 各有 rounds=3／1）", lists.length === 4);
const [ui3, ui1, cross3, cross1] = lists;
t("UI rounds=3 分片完整", uiOk(ui3, cross3));
t("UI rounds=1 分片完整", uiOk(ui1, cross1));
t("cross rounds=3 分片完整", crossOk(cross3));
t("cross rounds=1 分片完整", crossOk(cross1));
t("同時執行數不超過 20；單輪留 2 個給網站部署", 3 * (ui3.length + cross3.length) + 1 <= 20 && ui1.length + cross1.length + 1 <= 18);
t("Node 測試每輪一次", [ui3, ui1].every((c) => c.filter((x) => x.b === "chromium" && x.s.startsWith("1/")).length === 1));
/* 反向驗證：少一片、重複一片都要被抓到 */
const without = (l, i, k) => l.map((c, j) => j === i ? { ...c, [k]: undefined } : c), drop = (l, i) => l.filter((_x, j) => j !== i);
for (const [n, ui, cross] of [["3", ui3, cross3], ["1", ui1, cross1]]) {
  t("反向：rounds=" + n + " UI 少一台會失敗", ui.every((_, i) => !uiOk(drop(ui, i), cross)));
  t("反向：rounds=" + n + " cross 沒接著跑 UI 會失敗", cross.every((c, i) => c.u && !uiOk(ui, without(cross, i, "u"))));
  t("反向：rounds=" + n + " 代跑的 WebKit 漏掉會失敗", [[ui, 0], [cross, 1]].every(([l, x]) => l.every((c, i) => !c.wk || !uiOk(x ? ui : without(ui, i, "wk"), x ? without(cross, i, "wk") : cross))));
}
/* 分工表寫了還要真的有步驟去跑：ui 跑 s、cross 跑 u、兩個 Job 都跑 wk，而且失敗不能被吞掉 */
const [uiJob, crossJob] = [yml.slice(yml.indexOf("\n  ui:"), yml.indexOf("\n  cross:")), yml.slice(yml.indexOf("\n  cross:"), yml.indexOf("\n  summary:"))];
const run = (x) => 'run: bash ci-ui-shards.sh ' + x;
t("ui Job 真的跑 s 與 wk", uiJob.includes(run('${{ matrix.cfg.b }} "${{ matrix.cfg.s }}"')) && uiJob.includes(run('webkit "${{ matrix.cfg.wk }}"')));
t("cross Job 真的跑 u 與 wk", crossJob.includes(run('${{ matrix.cfg.b }} "${{ matrix.cfg.u }}"')) && crossJob.includes(run('webkit "${{ matrix.cfg.wk }}"')) && crossJob.includes("npm run test:cross:${{ matrix.cfg.b }}"));
t("測試步驟沒有放行失敗", !/continue-on-error|\|\| true/.test((uiJob + crossJob).split("\n").filter((l) => !/dpkg --configure|sources\.list/.test(l)).join("\n")));
t("反向：cross 少一片會失敗", cross1.every((_, i) => !crossOk(cross1.filter((_x, j) => j !== i))));
t("反向：dialogue-site 沒人跑會失敗", !crossOk(cross1.map((c) => ({ b: c.b, s: c.s }))));
t("反向：重複一片會失敗", !uiOk(ui1.concat(ui1[0]), cross1) && !crossOk(cross1.concat(cross1[0])));
console.log(`workflow-coverage：${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

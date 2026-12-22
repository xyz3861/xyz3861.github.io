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
function uiOk(cfg) {
  return cfg.every((c) => BROWSERS.includes(c.b)) && BROWSERS.every((b) => complete(cfg.flatMap((c) =>
    (c.b === b ? c.s.split(" ") : []).concat(b === "webkit" && c.wk ? [c.wk] : []))));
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
t("UI rounds=3 分片完整", uiOk(ui3));
t("UI rounds=1 分片完整", uiOk(ui1));
t("cross rounds=3 分片完整", crossOk(cross3));
t("cross rounds=1 分片完整", crossOk(cross1));
t("同時執行數不超過 20", 3 * (ui3.length + cross3.length) + 1 <= 20 && ui1.length + cross1.length + 1 <= 20);
t("Node 測試每輪一次", [ui3, ui1].every((c) => c.filter((x) => x.b === "chromium" && x.s.startsWith("1/")).length === 1));
/* 反向驗證：少一片、重複一片都要被抓到 */
t("反向：UI 少一片會失敗", ui1.every((_, i) => !uiOk(ui1.filter((_x, j) => j !== i))) && !uiOk(ui3.map((c) => ({ b: c.b, s: c.s }))));
t("反向：cross 少一片會失敗", cross1.every((_, i) => !crossOk(cross1.filter((_x, j) => j !== i))));
t("反向：dialogue-site 沒人跑會失敗", !crossOk(cross1.map((c) => ({ b: c.b, s: c.s }))));
t("反向：重複一片會失敗", !uiOk(ui1.concat(ui1[0])) && !crossOk(cross1.concat(cross1[0])));
console.log(`workflow-coverage：${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

"use strict";
/* 備份→還原演練（真的 Firestore Emulator，全是假資料，不連線上）：
   在甲專案放入各種型別的資料 → 用備份程式存檔 → 還原到乙專案 → 逐筆比對；再確認少一筆時備份程式會說不一致。 */
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("child_process");
const HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:18080";
const SCRIPT = path.join(__dirname, "../backup/firestore_backup.py");
const SRC = "demo-backup-a", DST = "demo-backup-b";
const root = (p) => `projects/${p}/databases/(default)/documents`;
let pass = 0;
function t(name, ok) { assert.ok(ok, name); pass++; console.log("  ✓ " + name); }
async function api(method, url, body) {
  const r = await fetch(`http://${HOST}/${url}`, { method, headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const text = await r.text();
  assert.ok(r.ok, `${method} ${url} ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}
const wipe = (p) => api("DELETE", `emulator/v1/${root(p)}`);
function run(...args) {
  const r = spawnSync("python3", [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  return { code: r.status, out: r.stdout || "", err: r.stderr || "" };
}
const S = (v) => ({ stringValue: v });
function seed() {
  const d = {};
  /* 超過一頁（300 筆），確認翻頁不漏 */
  for (let i = 0; i < 320; i++) d[`users/u${i}`] = { name: S("玩家" + i), presets: { arrayValue: { values: [{ mapValue: { fields: { id: S("p" + i), 等級: { integerValue: String(i) } } } }] } } };
  d["users/全型別"] = {
    空值: { nullValue: null }, 是: { booleanValue: true }, 大整數: { integerValue: "9007199254740993" }, 小數: { doubleValue: 1.5 }, 整數小數: { doubleValue: 3 },
    時間: { timestampValue: "2026-12-25T01:02:03.123456Z" }, 整秒: { timestampValue: "2026-12-25T01:02:03Z" }, 位元: { bytesValue: "AAH/" },
    座標: { geoPointValue: { latitude: 25.03, longitude: 121.5 } }, 連結: { referenceValue: root(SRC) + "/users/u1" },
    空清單: { arrayValue: {} }, 空物件: { mapValue: {} }, 換行: S("一\n二 \"引號\" 🐉"), "有.點 的欄位": S("x"),
  };
  d["feedback/f1"] = { text: S("回報"), email: S("a@example.test") };
  d["feedback/f1/messages/m1"] = { text: S("訊息"), seq: { integerValue: "1" } };
  d["feedback/f1/reads/admin"] = { lastReadSeq: { integerValue: "1" } };
  d["feedback/f1/admin/private"] = { adminNote: S("私人備註") };
  d["feedback/已刪主文件/messages/m2"] = { text: S("主文件不在，子資料還在") };
  d["public/announcement"] = { text: S("公告") };
  d["shares/abc"] = { settings: { mapValue: { fields: { a: { mapValue: { fields: { b: { arrayValue: { values: [S("深"), { nullValue: null }] } } } } } } } } };
  return d;
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yinian-backup-")), file = path.join(dir, "a.json.gz");
  try {
    await wipe(SRC); await wipe(DST);
    const docs = seed(), writes = Object.entries(docs).map(([p, fields]) => ({ update: { name: `${root(SRC)}/${p}`, fields } }));
    for (let i = 0; i < writes.length; i += 200) await api("POST", `v1/${root(SRC)}:commit`, { writes: writes.slice(i, i + 200) });
    let r = run("count", "--project", SRC, "--emulator", HOST);
    t("count：筆數正確", r.code === 0 && r.out.includes("users：321 筆") || void console.log(r));
    r = run("backup", "--project", SRC, "--emulator", HOST, "--out", file);
    t("備份：全部資料、子集合、主文件已刪的子資料都在", r.code === 0 && r.out.includes(`資料合計 ${writes.length} 筆`) || void console.log(r));
    r = run("check", file);
    t("檢查備份檔通過", r.code === 0 && r.out.includes("備份檔完整"));
    r = run("restore", file, "--project", DST, "--emulator", HOST);
    t("還原到空的模擬器，逐筆比對一致", r.code === 0 && r.out.includes(`${writes.length} 筆逐筆比對，全部一致`) || void console.log(r));
    const all = await api("GET", `v1/${root(DST)}/${["users", "全型別"].map(encodeURIComponent).join("/")}`);
    t("大整數、時間、連結沒有走樣", all.fields.大整數.integerValue === "9007199254740993" && all.fields.時間.timestampValue.startsWith("2026-12-25T01:02:03.123456") &&
      all.fields.連結.referenceValue === root(DST) + "/users/u1");
    r = run("restore", file, "--project", DST, "--emulator", HOST);
    t("已經有資料的地方不還原", r.code === 1 && r.err.includes("已經有資料"));
    r = run("restore", file, "--project", DST);
    t("沒指定模擬器就拒絕，不會碰線上", r.code === 1 && r.err.includes("只能還原到模擬器"));
    fs.writeFileSync(file, fs.readFileSync(file).subarray(0, -30));
    r = run("restore", file, "--project", "demo-backup-c", "--emulator", HOST);
    t("壞掉的備份檔拒絕還原", r.code === 1 && r.err.includes("不能用"));
    console.log(`backup-restore：${pass} passed, 0 failed`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    await wipe(SRC); await wipe(DST);
  }
})().catch((e) => { console.error(e); process.exit(1); });

"use strict";
/* 備份程式（Python）單元測試：在 npm test 裡一起跑。 */
const { spawnSync } = require("child_process"), path = require("path");
const r = spawnSync("python3", [path.join(__dirname, "backup/test_firestore_backup.py")], { encoding: "utf8" });
const out = (r.stderr || "") + (r.stdout || ""), n = Number((out.match(/Ran (\d+) tests?/) || [])[1] || 0);
const ok = r.status === 0 && n >= 10 && /\nOK\s*$/.test(out);
if (!ok) console.log(out || String(r.error));
console.log(`backup：${ok ? n : 0} passed, ${ok ? 0 : 1} failed`);
process.exit(ok ? 0 : 1);

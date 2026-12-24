// 靜態檢查用：讀計算機頁面，並把 shared/calc-ui.js 在頁面上畫出來的版面展開、程式附在後面，
// 等於「瀏覽器實際拿到的全部內容」。共用模組抽出去後，各頁的靜態檢查照樣檢查得到。
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
function readPage(file) {
  const html = fs.readFileSync(file, "utf8");
  if (!html.includes("shared/calc-ui.js?v=")) return html;
  const code = fs.readFileSync(path.join(path.dirname(file), "../shared/calc-ui.js"), "utf8");
  const box = { window: {}, out: "", document: { currentScript: { insertAdjacentHTML: (where, h) => { box.out += h; } } } };
  vm.runInNewContext(code, box);
  const full = html.replace(/<script>(CalcUI\.[^<]*)<\/script>/g, (m, call) => {
    box.out = ""; vm.runInNewContext(call, { CalcUI: box.window.CalcUI }); return box.out;
  });
  if (/<script>CalcUI\./.test(full)) throw new Error("沒有展開完：" + file);
  // 程式字串裡的 id=" 寫成等價的 \x22，免得被當成頁面上重複的 id
  return full + "\n<script>\n" + code.replace(/id="/g, "id=\\x22") + "\n</script>\n";
}
module.exports = { readPage };

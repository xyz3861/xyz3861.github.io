/* 計算機共用工具：手機跳轉、清空設定（兩段式）、分享連結（唯讀查看）。
   - 分享碼放在網址 #e= 後面，只含欄位數值；不寫雲端、不需登入、不含帳號與方案名稱。
   - 打開分享連結只顯示對方的設定與結果，不碰自己的欄位、本機與雲端資料；按「套用」並確認才寫入。
   - 結果直接用該頁原本的 render 算：短暫換上分享的數值、讀出畫面文字後立刻換回，過程不觸發事件、不儲存。
   選單以選項順序編碼：既有選項不可改順序或從中間插入，只能加在最後（tests/calc-tools.spec.js 用固定連結鎖住）。 */
(function () {
"use strict";
var VERSION = "1", MAX = 1e12;

/* ---------- 純函式（Node 測試） ---------- */
/* 欄位規格 spec：{id, options:[值…]} 為選單；{id, integer:布林} 為數字欄 */
function normNumber(value, spec) {
  var s = String(value == null ? "" : value).trim();
  if (s === "") return "";
  var n = Number(s);
  if (!isFinite(n)) return "";
  n = Math.min(MAX, Math.max(0, n));
  if (spec && spec.integer) n = Math.floor(n);
  return String(Number(n.toFixed(6)));
}
function normalize(state, specs) {
  var out = {};
  specs.forEach(function (f) {
    var v = state[f.id];
    if (!f.options) { out[f.id] = normNumber(v, f); return; }
    if (f.alias && f.alias[v] != null) v = f.alias[v];
    out[f.id] = f.options.indexOf(v) >= 0 ? v : f.options[f.def || 0];
  });
  return out;
}
function encode(state, specs) {
  var s = normalize(state, specs);
  return VERSION + "_" + specs.map(function (f) { return f.options ? f.options.indexOf(s[f.id]) : s[f.id]; }).join("_").replace(/_+$/, "");
}
/* 格式不完整或任何一個值超出範圍就回傳 null，不顯示猜出來的結果 */
function decode(code, specs) {
  var parts = String(code || "").split("_"), state = {};
  if (parts.shift() !== VERSION || !parts.length || parts.length > specs.length) return null;
  for (var i = 0; i < specs.length; i++) {
    var f = specs[i], v = parts[i] == null ? "" : parts[i];
    if (f.options) {
      if (!/^\d{1,3}$/.test(v) || Number(v) >= f.options.length) return null;
      state[f.id] = f.options[Number(v)];
    } else {
      if (v !== "" && !/^\d{1,13}(\.\d{1,6})?$/.test(v)) return null;
      state[f.id] = v;
    }
  }
  return encode(state, specs) === code ? state : null;
}
var api = {encode: encode, decode: decode, normalize: normalize};
if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c];
  });
}
function stats(items) {
  return '<div class="stats">' + items.map(function (x) {
    return '<div class="stat' + (x[2] ? " gold" : "") + '"><div class="k">' + esc(x[0]) + '</div><div class="v">' + esc(x[1]) + "</div></div>";
  }).join("") + "</div>";
}
function refreshSelects() {
  try { if (window.CustomSelect && window.CustomSelect.refresh) window.CustomSelect.refresh(); } catch (e) {}
}

/* ---------- 手機跳轉（樣式沿用 common.css 的 .jump-btn／.jump-menu） ---------- */
function jump(items) {
  var btn = document.createElement("button"), menu = document.createElement("nav");
  btn.type = "button"; btn.className = "jump-btn"; btn.id = "jump-btn"; btn.textContent = "☰ 跳轉";
  btn.setAttribute("aria-label", "快速跳轉"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "jump-menu");
  menu.className = "jump-menu"; menu.id = "jump-menu"; menu.hidden = true; menu.setAttribute("aria-label", "快速跳轉選單");
  menu.innerHTML = items.map(function (x) {
    return '<button type="button" data-jump="' + esc(x[0]) + '">' + esc(x[1]) + "</button>";
  }).join("");
  document.body.appendChild(btn); document.body.appendChild(menu);
  items.forEach(function (x) { if ($(x[0])) $(x[0]).classList.add("jump-target"); }); /* 停在選單鈕下方，不被蓋住 */
  function open(on) { menu.hidden = !on; btn.setAttribute("aria-expanded", String(on)); }
  btn.addEventListener("click", function () { open(menu.hidden); });
  menu.addEventListener("click", function (e) {
    var t = e.target.closest("[data-jump]"), el = t && $(t.getAttribute("data-jump"));
    if (!t) return;
    open(false);
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el) el.scrollIntoView({behavior: calm ? "auto" : "smooth", block: "start"});
  });
  document.addEventListener("click", function (e) {
    if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) open(false);
  });
}

/* 兩段式按鈕：第一下變「確認…」，按其他按鈕、改欄位或換帳號就取消 */
function confirmButton(btn, label, confirmLabel, ask, run) {
  var pending = false;
  function set(on) {
    if (pending === on) return;
    pending = on;
    btn.textContent = on ? confirmLabel : label;
    btn.classList.toggle("danger", on);
    ask(on);
  }
  btn.addEventListener("click", function () { if (!pending) set(true); else { set(false); run(); } });
  document.addEventListener("click", function (e) {
    if (e.target !== btn && e.target.closest && e.target.closest("button")) set(false);
  }, true);
  document.addEventListener("test-auth-changed", function () { set(false); });
  ["input", "change"].forEach(function (ev) { document.addEventListener(ev, function () { set(false); }, true); });
  return function () { set(false); };
}
/* 分享唯讀畫面（五個計算機共用）：html(state) 回傳內容、apply(state) 確認後才寫入 */
function viewer(cfg) {
  var shared = null;
  var sec = document.createElement("section");
  sec.className = "card"; sec.id = "sec-share"; sec.hidden = true; sec.setAttribute("aria-label", "分享的設定");
  sec.innerHTML = '<h2>分享的設定</h2><p class="hint">這是別人分享的設定，只供查看，不會動到你自己的資料。</p><div id="share-body"></div>'
    + '<div class="share-actions"><button type="button" class="btn-primary" id="btn-share-close">回到我的計算機</button>'
    + '<button type="button" class="btn-small" id="btn-share-apply">套用到我的設定</button><span class="notice" id="share-msg" role="status"></span></div>';
  $("share-banner").insertAdjacentElement("afterend", sec);
  function banner(text) { $("share-banner-text").textContent = text; $("share-banner").hidden = !text; }
  $("share-banner-close").addEventListener("click", function () { banner(""); });
  var cancelApply = confirmButton($("btn-share-apply"), "套用到我的設定", "確認套用", function (on) {
    $("share-msg").textContent = on ? "再按一次「確認套用」，你目前填的內容會被取代，已儲存方案不受影響。" : "";
  }, function () {
    if (!shared) return;
    var state = shared;
    cfg.apply(state);
    close();
    banner("已套用分享的設定，可以再自行修改或存成方案。");
  });
  function close() {
    shared = null; cancelApply();
    document.body.classList.remove("share-view");
    sec.hidden = true;
    try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) {}
    window.scrollTo(0, 0);
  }
  function open(state) {
    if (!state) { close(); banner("分享連結不完整或已損壞，請對方重新複製一次。"); return; }
    shared = state;
    banner(""); cancelApply();
    $("share-body").innerHTML = cfg.html(shared);
    document.body.classList.add("share-view");
    sec.hidden = false;
    window.scrollTo(0, 0);
  }
  $("btn-share-close").addEventListener("click", close);
  return {open: open, close: close, banner: banner};
}
function copyLink(url, banner, text) {
  function manual() { window.prompt("複製這個分享連結：", url); }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(function () { banner(text || "分享連結已複製。對方打開就會看到你目前填的設定和結果。"); }, manual);
  } else manual();
}
function shareUrl(hash) { return new window.URL("分享.html", window.location.href).href.split("#")[0] + "#" + hash; }

/* cfg：fields 欄位 id、render 該頁計算、apply(id,值)、view(讀值工具) 回傳唯讀內容、
   reset 是否由本檔處理清空、clearBaseline(state) 清空後讓方案不再標為目前 */
function setup(cfg) {
  var fields = cfg.fields;
  var specs = fields.map(function (id) {
    var el = $(id);
    if (el.tagName !== "SELECT") return {id: id, integer: el.step === "1"};
    var opts = Array.prototype.filter.call(el.options, function (o) { return !o.hidden || o.defaultSelected; }), def = 0; /* 預設的「跟隨」選項不進清單但要能分享 */
    opts.forEach(function (o, i) { if (o.defaultSelected) def = i; });
    return {id: id, options: opts.map(function (o) { return o.value; }), def: def, alias: cfg.alias};
  });
  function apply(id, v) { if (cfg.apply) cfg.apply(id, v); else $(id).value = v; }
  function current() { var s = {}; fields.forEach(function (id) { s[id] = $(id).value; }); return s; }
  function defaults() { var s = {}; specs.forEach(function (f) { s[f.id] = f.options ? f.options[f.def] : ""; }); return s; }
  /* 一次完整操作：先寫入全部欄位，再只觸發一次 input（計算、儲存、同步各一次） */
  function commit(state) {
    fields.forEach(function (id) {
      apply(id, state[id]);
      if (window.__offlineMode && window.__offlineEditedFields) window.__offlineEditedFields[id] = true;
    });
    $(fields[0]).dispatchEvent(new Event("input", {bubbles: true}));
    refreshSelects();
  }
  if (cfg.reset) {
    var notice = function (t, kind) {
      var n = $("reset-notice");
      n.hidden = !t; n.textContent = t || "";
      n.className = "notice" + (kind ? " " + kind : "");
    };
    fields.forEach(function (id) { $(id).addEventListener("input", function () { notice(""); }); });
    confirmButton($("btn-reset"), "清空設定", "確認清空", function (on) {
      notice(on ? "再按一次「確認清空」，目前" + cfg.name + "輸入將回到空白，已儲存方案不受影響。" : "", on ? "warn-text" : "");
    }, function () {
      commit(defaults());
      if (cfg.clearBaseline) cfg.clearBaseline(current());
      notice("已清空目前輸入，方案未變更。", "ok-text");
    });
  }

  function viewOf(state) {
    var mine = current();
    try {
      fields.forEach(function (id) { apply(id, state[id]); });
      cfg.render();
      return cfg.view({
        stats: stats, esc: esc,
        val: function (id) { return $(id).value; },
        text: function (id) { return $(id).textContent; },
        opt: function (id) { var el = $(id), o = el.options[el.selectedIndex]; return o ? o.textContent : ""; },
        /* 取用該頁自己產生的結果，去掉 id 避免重複 */
        html: function (id) { return $(id).innerHTML.replace(/ id="[^"]*"/g, ""); }
      });
    } finally {
      fields.forEach(function (id) { apply(id, mine[id]); });
      cfg.render();
    }
  }
  var view = viewer({html: viewOf, apply: commit});
  $("btn-share").addEventListener("click", function () {
    var code = encode(current(), specs);
    if (code === encode(defaults(), specs)) { view.banner("還沒有填任何設定，填好再分享。"); return; }
    copyLink(shareUrl("e=" + code), view.banner);
  });
  function openShare() {
    var m = /[#&]e=([^&]*)/.exec(window.location.hash || "");
    if (m) view.open(decode(m[1], specs));
  }
  window.addEventListener("hashchange", openShare);
  api.specs = specs;
  openShare();
}
api.jump = jump; api.setup = setup; api.viewer = viewer; api.confirmButton = confirmButton; api.copyLink = copyLink; api.shareUrl = shareUrl; api.stats = stats;
window.CalcTools = api;
})();

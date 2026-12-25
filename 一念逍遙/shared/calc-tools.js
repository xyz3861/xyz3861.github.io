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
/* 按鈕列滑到頂端時加底色；跳轉、切換欄位時停在它下方 */
function topBar() {
  var bar = $("top-bar"), mark = document.createElement("div");
  if (!bar || !window.IntersectionObserver) return;
  function room() { document.documentElement.style.scrollPaddingTop = (bar.offsetHeight + 8) + "px"; }
  room(); if (window.ResizeObserver) new window.ResizeObserver(room).observe(bar);
  mark.style.height = "1px"; mark.style.marginBottom = "-1px"; bar.parentNode.insertBefore(mark, bar);
  new IntersectionObserver(function (e) { var x = e[e.length - 1]; bar.classList.toggle("stuck", !x.isIntersecting && x.boundingClientRect.top < 0); }).observe(mark);
}
/* 跳到某張卡片 */
function jumpTo(id) {
  var el = $(id); if (!el) return;
  el.scrollIntoView({behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start"});
}
/* 跳轉清單開著時墊一層擋板：點背景只會收起清單（收起由各頁原本「點外面就關」的監聽處理） */
function scrim(menu) {
  var el = document.createElement("div");
  el.className = "jump-scrim"; el.hidden = menu.hidden; el.setAttribute("aria-hidden", "true");
  menu.parentNode.insertBefore(el, menu);
  /* 清單開著時整頁都不能滑：手指放在清單或「跳轉」鈕上也一樣；清單太長時只捲清單自己 */
  ["wheel", "touchmove"].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (menu.hidden || (menu.contains(e.target) && menu.scrollHeight > menu.clientHeight)) return;
      e.preventDefault();
    }, {passive: false});
  });
  /* 按 Esc 收起清單，焦點回「跳轉」鈕（五台都經過這裡） */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || e.isComposing || menu.hidden) return;
    var btn = $("jump-btn");
    e.preventDefault(); e.stopPropagation(); menu.hidden = true;
    if (btn) { if (btn.hasAttribute("aria-expanded")) btn.setAttribute("aria-expanded", "false"); btn.focus(); }
  }, true);
  new MutationObserver(function () { el.hidden = menu.hidden; }).observe(menu, {attributes: true, attributeFilter: ["hidden"]});
}
function jump(items) {
  var btn = document.createElement("button"), menu = document.createElement("nav");
  btn.type = "button"; btn.className = "jump-btn"; btn.id = "jump-btn"; btn.textContent = "☰ 跳轉";
  btn.setAttribute("aria-label", "快速跳轉"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "jump-menu");
  menu.className = "jump-menu"; menu.id = "jump-menu"; menu.hidden = true; menu.setAttribute("aria-label", "快速跳轉選單");
  menu.innerHTML = items.map(function (x) {
    return '<button type="button" data-jump="' + esc(x[0]) + '">' + esc(x[1]) + "</button>";
  }).join("");
  document.body.appendChild(btn); document.body.appendChild(menu);
  scrim(menu);
  function open(on) { menu.hidden = !on; btn.setAttribute("aria-expanded", String(on)); }
  btn.addEventListener("click", function () { open(menu.hidden); });
  menu.addEventListener("click", function (e) {
    var t = e.target.closest("[data-jump]");
    if (!t) return;
    open(false); jumpTo(t.getAttribute("data-jump"));
  });
  document.addEventListener("click", function (e) {
    if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) open(false);
  });
}

var confirmButton = window.CalcUI.confirmButton; /* 兩段式按鈕在 calc-ui.js */
/* 分享唯讀畫面（五個計算機共用）：html(state) 回傳內容、apply(state) 確認後才寫入 */
function viewer(cfg) {
  var shared = null;
  var sec = document.createElement("section");
  sec.className = "card"; sec.id = "sec-share"; sec.hidden = true; sec.setAttribute("aria-label", "分享的設定");
  sec.innerHTML = '<h2>分享的設定</h2><p class="hint">這是別人分享的設定，只供查看，不會動到你自己的資料。</p><div id="share-body"></div>'
    + '<div class="share-actions"><button type="button" class="btn-primary" id="btn-share-close">回到我的計算機</button>'
    + '<button type="button" class="btn-small" id="btn-share-apply">套用到我的設定</button><span class="notice" id="share-msg" role="status"></span></div>';
  $("top-bar").insertAdjacentElement("afterend", sec);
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
  saveImage();
  return {open: open, close: close, banner: banner,
    ownImage: function (empty, state) {
      ownImage({empty: empty, banner: banner, paint: function () { $("share-body").innerHTML = cfg.html(state()); }, clear: function () { $("share-body").innerHTML = ""; }});
    }};
}
/* ---------- 分享畫面存成 PNG：照畫面上的框與文字重畫到 canvas，不用外部程式、不上傳 ---------- */
var WATERMARK = "一念逍遙計算機";
/* 圖片版面：固定寬度、排緊、只留有填的內容，手機和電腦存出來一樣（樣式在 common.css 的 .png-mode）。
   回傳還原函式；和畫圖在同一輪完成，畫面不會閃 */
function compact(sec) {
  var marked = [], y = window.scrollY;
  function mark(el, cls) { el.classList.add(cls); marked.push([el, cls]); }
  function each(sel, fn) { Array.prototype.forEach.call(sec.querySelectorAll(sel), fn); }
  sec.classList.add("png-mode");
  each(".stat", function (el) { if (/^(—|未填|不開|不開香|關閉)$/.test(el.querySelector(".v").textContent.trim())) mark(el, "png-skip"); });
  each(".stats", function (el) {
    var on = Array.prototype.filter.call(el.children, function (x) { return !x.classList.contains("png-skip"); });
    if (on.length && on.length % 3 === 0 && on.every(function (x) { return x.textContent.trim().length <= (on.length === 3 ? 11 : 6); })) mark(el, "png-thirds"); /* 都很短、剛好排滿才一排三格 */
  });
  each("h3", function (el) {
    for (var x = el.nextElementSibling; x && x.tagName !== "H3"; x = x.nextElementSibling) if (x.offsetHeight) return;
    mark(el, "png-skip"); /* 底下全沒填，標題也不留 */
  });
  return function () {
    sec.classList.remove("png-mode");
    marked.forEach(function (m) { m[0].classList.remove(m[1]); if (!m[0].className) m[0].removeAttribute("class"); });
    if (window.scrollY !== y) window.scrollTo({top: y, behavior: "instant"});
  };
}
function drawSection(sec, title) {
  window.CalcUI.markEnough(); /* 剛填好就畫圖時，綠色標記還沒輪到執行 */
  var PAD = 12, box, cs = getComputedStyle, d = document;
  var ctx = d.createElement("canvas").getContext("2d");
  var head = d.querySelector("h1"), hs = cs(head), root = cs(d.documentElement);
  function px(v) { return parseFloat(v) || 0; }
  function clear(c) { return !c || c === "transparent" || /^rgba\(.*[,/]\s*0\)$/.test(c); }
  function fontOf(s) { return s.fontStyle + " " + s.fontWeight + " " + s.fontSize + " " + s.fontFamily; }
  function path(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  /* 逐字畫在它原本的位置（每字置中於自己的格子），數字等寬、字距都和畫面一致 */
  function pen(s) {
    ctx.font = fontOf(s); ctx.fillStyle = ctx.strokeStyle = s.color; ctx.textBaseline = "alphabetic";
    var m = ctx.measureText("國g"), size = px(s.fontSize), a = m.fontBoundingBoxAscent || size * 0.88, b = m.fontBoundingBoxDescent || size * 0.24, line = px(s.webkitTextStrokeWidth);
    ctx.lineWidth = line || 1; ctx.lineJoin = "round";
    return function (text, x, top, w, h) {
      var y = top + (h - a - b) / 2 + a;
      if (w) x += (w - ctx.measureText(text).width) / 2;
      if (line) ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    };
  }
  function drawText(node, s, ox, oy) {
    var text = node.nodeValue, range = d.createRange(), draw = pen(s);
    for (var i = 0; i < text.length; i++) {
      var n = /[\uD800-\uDBFF]/.test(text[i]) ? 2 : 1, c = text.substr(i, n);
      if (/\S/.test(c)) {
        range.setStart(node, i); range.setEnd(node, i + n);
        var r = range.getClientRects()[0];
        if (r && r.width > 0) draw(c, r.left - ox, r.top - oy, r.width, r.height);
      }
      i += n - 1;
    }
  }
  function drawBox(el, s, ox, oy) {
    var r = el.getBoundingClientRect(), x = r.left - ox, y = r.top - oy;
    if (r.width < 1 || r.height < 1) return;
    if (!clear(s.backgroundColor)) { path(x, y, r.width, r.height, px(s.borderTopLeftRadius)); ctx.fillStyle = s.backgroundColor; ctx.fill(); }
    /* 左側亮條：畫面上是 box-shadow 的 inset，往右淡出同色 */
    var bar = /^(rgba?\([^)]*\)) ([\d.]+)px 0px 0px 0px inset$/.exec(s.boxShadow);
    if (bar) {
      var c = bar[1].match(/[\d.]+/g), fade = ctx.createLinearGradient(x, 0, x + r.width * 0.75, 0), rgb = c.slice(0, 3).join(",");
      fade.addColorStop(0, "rgba(" + rgb + "," + 0.2 * (c[3] === undefined ? 1 : c[3]) + ")"); fade.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = fade; ctx.fillRect(x, y, r.width, r.height);
      ctx.fillStyle = bar[1]; ctx.fillRect(x, y, px(bar[2]), r.height);
    }
    var w = ["Top", "Right", "Bottom", "Left"].map(function (k) { return s["border" + k + "Style"] === "none" || clear(s["border" + k + "Color"]) ? 0 : px(s["border" + k + "Width"]); });
    if (w[0] && w[1] && w[2] && w[3]) {
      path(x + w[0] / 2, y + w[0] / 2, r.width - w[0], r.height - w[0], px(s.borderTopLeftRadius) - w[0] / 2);
      ctx.lineWidth = w[0]; ctx.strokeStyle = s.borderTopColor; ctx.stroke();
    } else {
      if (w[0]) { ctx.fillStyle = s.borderTopColor; ctx.fillRect(x, y, r.width, w[0]); }
      if (w[2]) { ctx.fillStyle = s.borderBottomColor; ctx.fillRect(x, y + r.height - w[2], r.width, w[2]); }
    }
  }
  /* 科技風的底、刻度與標題線，顏色和網站同一組（common.css 的 --grid、--hair、--tick） */
  function tone(name) { return root.getPropertyValue(name).trim(); }
  function backdrop(w, h) {
    ctx.fillStyle = tone("--bg") || "#0a1024"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = tone("--grid");
    for (var gx = 24; gx < w; gx += 24) ctx.fillRect(gx, 0, 1, h);
    for (var gy = 24; gy < h; gy += 24) ctx.fillRect(0, gy, w, 1);
  }
  function corners(x, y, w, h) {
    var L = 16, B = 2; ctx.fillStyle = tone("--tick");
    ctx.fillRect(x, y, L, B); ctx.fillRect(x, y, B, L); ctx.fillRect(x + w - L, y + h - B, L, B); ctx.fillRect(x + w - B, y + h - L, B, L);
  }
  /* 段落標題：左邊金色刻度，右邊細線拉到底 */
  function heading(el, ox, oy) {
    var r = el.getBoundingClientRect(), range = d.createRange(); range.selectNodeContents(el);
    var end = range.getBoundingClientRect().right - ox + 8, x = r.left - ox, y = r.top - oy;
    if (r.height < 1) return;
    ctx.fillStyle = tone("--tick"); ctx.fillRect(x, y + 3, 3, r.height - 6);
    ctx.fillStyle = tone("--hair"); if (x + r.width > end) ctx.fillRect(end, y + Math.round(r.height / 2), x + r.width - end, 1);
  }
  /* 浮水印：淡色斜排鋪滿整張，蓋在內容上才裁不掉；濃度以不影響讀數字為準 */
  function watermark(w, h) {
    var light = d.documentElement.getAttribute("data-theme") === "light", stepX = 230, stepY = 110, reach = Math.sqrt(w * w + h * h) / 2;
    ctx.save();
    ctx.globalAlpha = light ? 0.11 : 0.13; ctx.fillStyle = root.getPropertyValue("--gold").trim() || "#d9b45b";
    ctx.font = "900 20px " + hs.fontFamily; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 7);
    for (var row = -Math.ceil(reach / stepY); row * stepY <= reach; row++) {
      for (var col = -Math.ceil(reach / stepX) - 1; col * stepX <= reach + stepX; col++) ctx.fillText(WATERMARK, (col + (row % 2 ? 0.5 : 0)) * stepX, row * stepY);
    }
    ctx.restore();
  }
  var restore = compact(sec);
  try {
    box = sec.getBoundingClientRect();
    var top = PAD + 30, foot = 24, w = box.width + PAD * 2, h = top + box.height + foot + 4;
    var scale = Math.min(2, Math.sqrt(16e6 / (w * h))); /* 固定兩倍：放大仍清楚，檔案不會太大；手機瀏覽器畫布上限約一千六百萬點 */
    ctx.canvas.width = Math.round(w * scale); ctx.canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    backdrop(w, h);
    pen({fontStyle: "normal", fontWeight: "900", fontSize: "21px", fontFamily: hs.fontFamily, color: hs.color})(title, PAD + 2, PAD - 5, 0, 30);
    var ox = box.left - PAD, oy = box.top - top;
    (function walk(el, alpha) {
      var s = cs(el);
      if (s.display === "none" || s.visibility === "hidden") return;
      alpha *= Number(s.opacity); ctx.globalAlpha = alpha;
      drawBox(el, s, ox, oy);
      if (el === sec) corners(PAD, top, box.width, box.height); else if (el.tagName === "H3") heading(el, ox, oy);
      Array.prototype.forEach.call(el.childNodes, function (c) {
        ctx.globalAlpha = alpha;
        if (c.nodeType === 3) { if (c.nodeValue.trim()) drawText(c, s, ox, oy); }
        else if (c.nodeType === 1 && !(el.tagName === "DETAILS" && !el.open && c.tagName !== "SUMMARY")) walk(c, alpha);
      });
    })(sec, 1);
    watermark(w, h);
    ctx.globalAlpha = 1;
    pen({fontStyle: "normal", fontWeight: "700", fontSize: "11px", fontFamily: cs(d.body).fontFamily, color: root.getPropertyValue("--muted").trim()})("一念逍遙計算機・計算結果僅供參考", PAD + 2, h - foot, 0, 18);
  } finally { restore(); }
  return ctx.canvas;
}
function toBlob(data) {
  if (data.indexOf("data:image/png;base64,") !== 0) throw new Error("empty");
  var raw = window.atob(data.split(",")[1]), bytes = new window.Uint8Array(raw.length);
  for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new window.Blob([bytes], {type: "image/png"});
}
/* 「存成圖片」按鈕共用流程：第一下只出預覽、按鈕變「確認儲存」，第二下才存（和「確認清空」同樣按法）。draw() 回傳畫好的畫布；下載被擋的瀏覽器（例如聊天軟體內建的）可長按下方的圖存檔 */
function imageButton(btn, out, kind, draw) {
  btn.type = "button"; btn.textContent = "存成圖片";
  /* 提醒文字、取消都放在按鈕那一區，和「清空設定」同樣順序：按鈕、提醒、取消；圖接在下面 */
  var note = btn.pngNote = document.createElement("p"); note.setAttribute("role", "status");
  function say(t, cls) { note.hidden = !t; note.textContent = t || ""; note.className = "notice png-note" + (cls ? " " + cls : ""); if (t) btn.parentNode.appendChild(note); }
  var ready = null; /* 預覽中、等著存的圖檔 */
  function arm(blob) {
    var text = blob ? "確認儲存" : "存成圖片"; ready = blob;
    if (btn.textContent !== text) btn.textContent = text; /* 沒變就不重寫：按下的瞬間換掉文字，Safari 會吃掉那次點擊 */
    btn.classList.toggle("ready", !!blob);
    window.CalcUI.cancelKey(btn, !!blob, close);
  }
  out.className = "png-out"; out.hidden = true;
  out.innerHTML = '<img alt="' + kind + '的圖片">'; say("");
  var back = null; /* 按鈕固定在頂端，圖卻在頁面上方：帶過去看，關掉再回原位 */
  function show(y) {
    out.hidden = false;
    var top = out.getBoundingClientRect().top;
    if (top >= $("top-bar").getBoundingClientRect().bottom && top < window.innerHeight - 120) return; /* 沒被固定列蓋住、也沒在畫面外就不動 */
    back = y; ($("top-bar").contains(btn) ? out : btn.parentNode).scrollIntoView({block: "start", behavior: "instant"}); /* 按鈕不在固定列時（分享畫面），連按鈕一起帶進畫面 */
    if ($("top-bar").contains(btn)) window.scrollBy({top: out.getBoundingClientRect().top - $("top-bar").getBoundingClientRect().bottom - 8, behavior: "instant"}); /* 固定列多了提醒和取消，會變高 */
  }
  function reset() { arm(null); say(""); back = null; out.hidden = true; out.querySelector("img").removeAttribute("src"); }
  function close() { var y = back; reset(); btn.focus({preventScroll: true}); if (y === null) return;
    var go = function () { window.scrollTo({top: y, behavior: "instant"}); }; go(); window.requestAnimationFrame(go); /* 圖收起後瀏覽器會自己微調捲動，下一格再對一次 */
  }
  function save(blob) {
    var t = new Date(), two = function (n) { return (n < 10 ? "0" : "") + n; }, url = window.URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = pageName() + "_" + kind + "_" + t.getFullYear() + two(t.getMonth() + 1) + two(t.getDate()) + "-" + two(t.getHours()) + two(t.getMinutes()) + ".png";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { window.URL.revokeObjectURL(url); }, 60000);
    arm(null); say("圖片已存到「下載」。沒看到的話，長按下面這張圖也能存。", "ok-text"); window.CalcUI.cancelKey(btn, true, close, "關閉圖片");
  }
  btn.addEventListener("click", function () {
    if (ready) { save(ready); return; }
    var y = window.scrollY; /* 按下當時的位置；畫圖時版面會短暫變動，以這個為準 */
    /* 全程同步做完：fonts.ready 與 canvas.toBlob 都是非同步，偶爾不會回報，按鈕會卡住（2026-12-24） */
    try {
      var canvas = draw();
      if (window.scrollY !== y) window.scrollTo({top: y, behavior: "instant"});
      if (!canvas) { reset(); return; }
      var data = canvas.toDataURL("image/png"), blob = toBlob(data);
      out.querySelector("img").src = data; /* 長按存檔用 */
      say("這是預覽，再按一次「確認儲存」才會存下來。", "warn-text"); arm(blob); show(y);
    } catch (e) {
      reset(); say("這個瀏覽器存不了圖片，請改用截圖，或換 Chrome、Safari 打開。", "kind-error");
    }
  });
  window.addEventListener("hashchange", reset);
  return reset;
}
function pageName() { return document.querySelector("h1").textContent.trim(); }
/* 分享畫面的按鈕列 */
function saveImage() {
  var sec = $("sec-share"), apply = $("btn-share-apply");
  if (!sec || !apply || $("btn-share-png")) return;
  var btn = document.createElement("button"), out = document.createElement("div");
  btn.className = "btn-small"; btn.id = "btn-share-png"; out.id = "share-png";
  apply.parentNode.insertBefore(btn, apply); apply.parentNode.insertAdjacentElement("afterend", out);
  var reset = imageButton(btn, out, "分享設定", function () { return drawSection(sec, pageName()); });
  ["btn-share-close", "btn-share-apply"].forEach(function (id) { $(id).addEventListener("click", reset); });
}
/* 自己的計算機：放在「分享連結」旁邊，存出來的圖和分享畫面同一張。
   同一輪內把目前設定填進分享畫面、畫完立刻收起，畫面不會閃，也不改欄位、不儲存。
   cfg：empty() 還沒填、paint() 把目前設定填進分享畫面、clear() 收起後清掉、banner(文字) */
function ownImage(cfg) {
  var share = $("btn-share"), sec = $("sec-share");
  var btn = document.createElement("button"), out = document.createElement("div");
  var drawn = ""; /* 畫圖當下的欄位值 */
  btn.className = share.className; btn.id = "btn-own-png"; out.id = "own-png";
  share.insertAdjacentElement("afterend", btn); $("top-bar").insertAdjacentElement("afterend", out);
  var reset = imageButton(btn, out, "我的設定", function () {
    if (cfg.empty()) { cfg.banner("還沒有填任何設定，填好再存圖。"); return null; }
    cfg.banner(""); drawn = values();
    try {
      cfg.paint();
      sec.hidden = false;
      return drawSection(sec, pageName());
    } finally {
      sec.hidden = true;
      cfg.clear();
    }
  });
  /* 改了欄位、載入方案或換帳號，舊圖就不是目前的設定，收起來。
     打完字直接按按鈕，欄位的 change 會在按下的瞬間才來，所以要比對值真的不同才收 */
  function values() { return JSON.stringify(Array.prototype.map.call(document.querySelectorAll("input,select,textarea"), function (e) { return e.type === "checkbox" ? e.checked : e.value; })); }
  ["input", "change"].forEach(function (ev) { document.addEventListener(ev, function () { if (!btn.pngNote.hidden && values() !== drawn) reset(); }); });
  document.addEventListener("test-auth-changed", reset);
  document.addEventListener("click", function (e) { if (e.target !== btn && e.target.closest && e.target.closest("button")) reset(); });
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
    var opts = Array.prototype.filter.call(el.options, function (o) { return !o.hidden || o.defaultSelected || o.hasAttribute("data-off"); }), def = 0; /* 預設的「跟隨」與目前不能選的選項不進清單，但編號要固定 */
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
    window.CalcUI.reset(cfg.name, function () {
      commit(defaults());
      if (cfg.clearBaseline) cfg.clearBaseline(current());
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
  function untouched() { return encode(current(), specs) === encode(defaults(), specs); }
  view.ownImage(untouched, function () { return normalize(current(), specs); }); /* 和分享連結帶的數值一致 */
  $("btn-share").addEventListener("click", function () {
    var code = encode(current(), specs);
    if (untouched()) { view.banner("還沒有填任何設定，填好再分享。"); return; }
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
api.jump = jump; api.jumpTo = jumpTo; api.scrim = scrim; api.setup = setup; api.viewer = viewer; api.saveImage = saveImage; api.ownImage = ownImage; api.copyLink = copyLink; api.shareUrl = shareUrl; api.stats = stats;
window.CalcTools = api;
topBar();
})();

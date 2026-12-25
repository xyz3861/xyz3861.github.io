/* v39 共用自訂下拉選單（B-029）＋全域 Esc 逐層管理（B-007）。
   - 自動增強 select[data-custom-select]：原生 select 保留為資料來源與焦點元素，
     值 / change 事件語意不變；option.hidden 不進清單（原始索引對應不偏移）；
     展開清單沿用問題回報 .pr-listbox 樣式精神
     （surface/line/accent、深淺色、圓角、捲軸、選取態、手機觸控）。
   - 程式化設值同步：MutationObserver（option 增刪、disabled 變更）＋
     window.CustomSelect.refresh(el?) ＋開啟/聚焦時同步 aria-selected。
   - 鍵盤：↑↓ 移動（跳過 disabled、循環）、Enter/空白 選擇或開啟、
     Home/End、Tab 關閉、首字 typeahead；Esc 走全域逐層管理。
   - Esc 優先序：拖曳中斷(40) → 下拉(30) → 彈窗(20) → 手機側欄(10)，
     每次只關一層、不遺失草稿。其他元件以
     window.__escLayers.register(name, priority, isOpen, close) 註冊；
     彈窗亦可在元素上標 data-esc-modal（＋data-esc-close="選擇器" 指定關閉鈕）。
     問題回報面板（#pr-panel）有自己的 Esc 處理（下拉→面板），
     本管理在它開啟且無更高層時讓行，不連帶關閉側欄。 */
(function () {
  "use strict";

  /* ---------- 純函式（Node 回歸測試直接驗證） ---------- */
  var ESC_PRIORITY = { drag: 40, dropdown: 30, modal: 20, sidebar: 10 };
  function pickEscLayer(layers) {
    var best = null;
    (layers || []).forEach(function (l) {
      if (!l || typeof l.isOpen !== "function" || !l.isOpen()) return;
      if (!best || (Number(l.priority) || 0) > (Number(best.priority) || 0)) best = l;
    });
    return best;
  }
  function nextEnabledIndex(disabledFlags, current, dir) {
    var n = (disabledFlags || []).length;
    if (!n) return -1;
    var step = dir < 0 ? -1 : 1;
    var i = typeof current === "number" && current >= 0 && current < n ? current : (step > 0 ? -1 : 0);
    for (var k = 0; k < n; k++) {
      i = ((i + step) % n + n) % n;
      if (!disabledFlags[i]) return i;
    }
    return -1;
  }
  function firstEnabledIndex(disabledFlags) { return nextEnabledIndex(disabledFlags, -1, 1); }
  function lastEnabledIndex(disabledFlags) { return nextEnabledIndex(disabledFlags, 0, -1); }
  /* 可見 option 的原始索引（跳過 hidden，如寵物舊值「未培養」隱藏選項，
     其顯示文字與「白」同為下品，不得在清單重複出現）；回傳值仍是
     sel.options 的原始索引，清單元素以 __csIndex 對應，選值不偏移。 */
  function visibleOptionIndexes(options) {
    var out = [];
    Array.prototype.forEach.call(options || [], function (o, i) {
      if (o && !o.hidden) out.push(i);
    });
    return out;
  }
  /* 祖先元素是否建立 stacking context（UI-001）：.card 的 backdrop-filter
     等屬性會建立 stacking context，使卡片內的 .cs-listbox（z-index:90）
     被困在該卡片層級內，遭 DOM 順序在後的下一張卡片遮擋。
     cs 為 getComputedStyle 的同名欄位字串集合（純函式，Node 可測）。 */
  function createsStackingContext(cs) {
    if (!cs) return false;
    if (cs.transform && cs.transform !== "none") return true;
    if (cs.filter && cs.filter !== "none") return true;
    if (cs.backdropFilter && cs.backdropFilter !== "none") return true;
    if (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== "none") return true;
    if (cs.perspective && cs.perspective !== "none") return true;
    if (cs.isolation && cs.isolation === "isolate") return true;
    if (cs.opacity !== undefined && cs.opacity !== "" && parseFloat(cs.opacity) < 1) return true;
    if (cs.position && cs.position !== "static" && cs.zIndex && cs.zIndex !== "auto") return true;
    return false;
  }

  var api = {
    ESC_PRIORITY: ESC_PRIORITY,
    pickEscLayer: pickEscLayer,
    nextEnabledIndex: nextEnabledIndex,
    firstEnabledIndex: firstEnabledIndex,
    lastEnabledIndex: lastEnabledIndex,
    visibleOptionIndexes: visibleOptionIndexes,
    createsStackingContext: createsStackingContext
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  if (typeof document === "undefined") return;

  /* ---------- 全域 Esc 逐層管理（冪等，sidebar/menu-order 亦可先建） ---------- */
  function ensureEscLayers() {
    if (window.__escLayers && window.__escLayers.__installed) return window.__escLayers;
    var layers = (window.__escLayers && window.__escLayers.layers) || [];
    var mgr = {
      __installed: true,
      layers: layers,
      PRIORITY: ESC_PRIORITY,
      register: function (name, priority, isOpen, close) {
        mgr.unregister(name);
        layers.push({ name: name, priority: priority, isOpen: isOpen, close: close });
        return mgr;
      },
      unregister: function (name) {
        for (var i = layers.length - 1; i >= 0; i--) if (layers[i].name === name) layers.splice(i, 1);
        return mgr;
      },
      /* 回傳是否已處理（關閉一層或讓行給自有 Esc 處理的彈窗） */
      handle: function (e) {
        var top = pickEscLayer(layers);
        if (top && (Number(top.priority) || 0) > ESC_PRIORITY.modal) {
          e.preventDefault(); e.stopPropagation(); top.close(); return true;
        }
        /* 彈窗層：已註冊 modal 或標記 data-esc-modal 的可見元素 */
        var modalEl = document.querySelector("[data-esc-modal]:not([hidden])");
        if (modalEl) {
          e.preventDefault(); e.stopPropagation();
          var sel = modalEl.getAttribute("data-esc-close");
          var btn = sel ? modalEl.querySelector(sel) : null;
          if (btn) btn.click();
          else if (top && (Number(top.priority) || 0) === ESC_PRIORITY.modal) top.close();
          else modalEl.hidden = true;
          return true;
        }
        if (top && (Number(top.priority) || 0) === ESC_PRIORITY.modal) {
          e.preventDefault(); e.stopPropagation(); top.close(); return true;
        }
        /* 問題回報面板自有 Esc（其下拉→面板）；開啟時讓行，不關側欄 */
        var pr = document.getElementById("pr-panel");
        if (pr && !pr.hidden) return true;
        if (top) { e.preventDefault(); e.stopPropagation(); top.close(); return true; }
        return false;
      }
    };
    window.__escLayers = mgr;
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !e.isComposing) mgr.handle(e);
    }, true);
    return mgr;
  }
  var esc = ensureEscLayers();

  /* ---------- 樣式（沿用 .pr-select / .pr-listbox 精神） ---------- */
  function injectStyle() {
    if (document.getElementById("custom-select-style")) return;
    var st = document.createElement("style");
    st.id = "custom-select-style";
    st.textContent =
      ".cs-wrap{position:relative;display:block;width:100%;min-width:0}" +
      "select[data-custom-select]{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:10px;background-color:var(--input-bg);color:var(--ink);padding:9px 30px 9px 10px;font:inherit;font-size:1rem;font-weight:500;line-height:1.4;min-height:2.5rem;appearance:none;-webkit-appearance:none;cursor:pointer;background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),linear-gradient(135deg,var(--muted) 50%,transparent 50%);background-position:calc(100% - 18px) 55%,calc(100% - 12px) 55%;background-size:6px 6px;background-repeat:no-repeat}" +
      "select[data-custom-select]:hover{border-color:var(--accent)}" +
      "select[data-custom-select]:focus-visible{outline:2px solid var(--accent);outline-offset:1px;border-color:var(--accent)}" +
      "select[data-custom-select]:disabled{opacity:.72;cursor:not-allowed}" +
      "html[data-theme=\"dark\"] select[data-custom-select]{color-scheme:dark}" +
      "html[data-theme=\"light\"] select[data-custom-select]{color-scheme:light}" +
      "@media (prefers-color-scheme:dark){html:not([data-theme]) select[data-custom-select]{color-scheme:dark}}" +
      ".cs-listbox{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:90;background:linear-gradient(var(--surface),var(--surface)),var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.28);padding:6px;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;scrollbar-width:thin;scrollbar-color:var(--line) transparent}" +
      ".cs-listbox[hidden]{display:none}" +
      ".cs-listbox.up{top:auto;bottom:calc(100% + 6px)}" +
      ".cs-listbox::-webkit-scrollbar{width:8px}" +
      ".cs-listbox::-webkit-scrollbar-thumb{background:var(--line);border-radius:999px}" +
      ".cs-listbox::-webkit-scrollbar-track{background:transparent}" +
      ".cs-option{display:flex;align-items:center;min-height:40px;padding:9px 12px;border-radius:8px;font-size:1rem;font-weight:500;line-height:1.4;cursor:pointer;box-sizing:border-box}" +
      ".cs-option.active{background:var(--surface-2)}" +
      ".cs-option[aria-selected=\"true\"]{background:var(--surface-2);color:var(--accent);font-weight:700}" +
      ".cs-option.disabled{color:var(--muted);cursor:default;font-weight:500}";
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- 元件 ---------- */
  var instances = [];
  var uidSeq = 0;

  function disabledFlags(sel) {
    return Array.prototype.map.call(sel.options, function (o) { return !!(o.disabled || o.hidden); });
  }

  function enhance(sel) {
    if (!sel || sel.__customSelect) return sel && sel.__customSelect;
    injectStyle();
    var wrap = document.createElement("span");
    wrap.className = "cs-wrap";
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    var list = document.createElement("span");
    list.className = "cs-listbox";
    list.hidden = true;
    var listId = sel.id ? sel.id + "-cs-list" : "cs-list-" + (++uidSeq);
    list.id = listId;
    list.setAttribute("role", "listbox");
    var label = sel.getAttribute("aria-label");
    if (label) list.setAttribute("aria-label", label);
    wrap.appendChild(list);
    sel.setAttribute("aria-haspopup", "listbox");
    sel.setAttribute("aria-expanded", "false");
    sel.setAttribute("aria-controls", listId);

    var inst = { select: sel, wrap: wrap, list: list, openState: false, active: -1, mouseArmed: false };
    sel.__customSelect = inst;
    instances.push(inst);

    /* UI-001：展開時暫時提升「會建立 stacking context 的祖先」之 z-index，
       使清單不被後續同層卡片（如 .card{backdrop-filter}）遮擋；
       關閉時逐一還原 inline style 原值。不改各頁 CSS、不限定特定頁面。 */
    var elevatedHosts = [];
    function elevateHosts() {
      clearHosts();
      var el = wrap.parentElement;
      while (el && el !== document.body && el !== document.documentElement) {
        var cs = window.getComputedStyle(el);
        if (createsStackingContext({
          transform: cs.transform, filter: cs.filter,
          backdropFilter: cs.backdropFilter, webkitBackdropFilter: cs.webkitBackdropFilter,
          perspective: cs.perspective, isolation: cs.isolation,
          opacity: cs.opacity, position: cs.position, zIndex: cs.zIndex
        })) {
          elevatedHosts.push({ el: el, position: el.style.position, zIndex: el.style.zIndex });
          if (cs.position === "static") el.style.position = "relative";
          el.style.zIndex = "50";
        }
        el = el.parentElement;
      }
    }
    function clearHosts() {
      elevatedHosts.forEach(function (h) {
        h.el.style.position = h.position;
        h.el.style.zIndex = h.zIndex;
      });
      elevatedHosts = [];
    }

    function rebuild() {
      list.textContent = "";
      /* 跳過 option.hidden；元素記原始索引 __csIndex，paint/choose 不偏移 */
      visibleOptionIndexes(sel.options).forEach(function (i) {
        var o = sel.options[i];
        var el = document.createElement("span");
        el.__csIndex = i;
        el.className = "cs-option" + (o.disabled ? " disabled" : "");
        el.id = listId + "-opt-" + i;
        el.setAttribute("role", "option");
        el.setAttribute("aria-selected", o.selected ? "true" : "false");
        if (o.disabled) el.setAttribute("aria-disabled", "true");
        el.textContent = o.textContent;
        /* 開啟瞬間靜止指標下的選項會觸發 mouseenter，不得搶走鍵盤 active；
           須開啟後實際移動滑鼠（mousemove）才以指標位置更新 active */
        el.addEventListener("mouseenter", function () {
          if (inst.mouseArmed && !o.disabled && !o.hidden) { inst.active = i; paint(); }
        });
        el.addEventListener("mousemove", function () {
          inst.mouseArmed = true;
          if (!o.disabled && !o.hidden && inst.active !== i) { inst.active = i; paint(); }
        });
        el.addEventListener("mousedown", function (e) { e.preventDefault(); });
        el.addEventListener("click", function (e) {
          e.preventDefault(); e.stopPropagation();
          if (!o.disabled && !o.hidden) choose(i);
        });
        list.appendChild(el);
      });
      paint();
    }
    function paint() {
      Array.prototype.forEach.call(list.children, function (el) {
        var i = el.__csIndex;
        var o = sel.options[i];
        el.classList.toggle("active", i === inst.active);
        el.classList.toggle("disabled", !!(o && o.disabled));
        el.setAttribute("aria-selected", o && o.selected ? "true" : "false");
        if (o && o.disabled) el.setAttribute("aria-disabled", "true");
        else el.removeAttribute("aria-disabled");
      });
      var act = null;
      Array.prototype.forEach.call(list.children, function (el) {
        if (el.__csIndex === inst.active) act = el;
      });
      if (inst.openState && inst.active >= 0 && act) {
        sel.setAttribute("aria-activedescendant", listId + "-opt-" + inst.active);
        if (act.scrollIntoView) act.scrollIntoView({ block: "nearest" });
      } else sel.removeAttribute("aria-activedescendant");
    }
    function fit() {
      var r = sel.getBoundingClientRect();
      var below = window.innerHeight - r.bottom - 14;
      /* 祖先若會裁切（overflow 非 visible），上緣以外捲不到：往上只算到該容器上緣 */
      var limit = 0;
      for (var p = sel.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowY !== "visible") limit = Math.max(limit, p.getBoundingClientRect().top);
      }
      var above = r.top - limit - 14;
      list.style.maxHeight = "none";
      var need = Math.min(320, list.offsetHeight); /* 實際需要的高度：放得下就不捲 */
      var up = below < Math.max(170, need) && above > below;
      list.classList.toggle("up", up);
      list.style.maxHeight = Math.max(96, Math.min(320, up ? above : below)) + "px";
    }
    function openList(idx) {
      if (sel.disabled) return;
      inst.mouseArmed = false;
      instances.forEach(function (o) { if (o !== inst) o.close(); });
      rebuild();
      inst.openState = true;
      elevateHosts();
      list.hidden = false;
      document.documentElement.classList.add("cs-open"); /* 右下角的跳轉、問題回報先收起來，不擋清單最後幾項 */
      sel.setAttribute("aria-expanded", "true");
      var flags = disabledFlags(sel);
      inst.active = typeof idx === "number" && idx >= 0 && !flags[idx]
        ? idx
        : (sel.selectedIndex >= 0 && !flags[sel.selectedIndex]
          ? sel.selectedIndex : firstEnabledIndex(flags));
      fit(); paint();
    }
    function closeList() {
      if (!inst.openState) return;
      inst.openState = false;
      clearHosts();
      list.hidden = true;
      document.documentElement.classList.remove("cs-open");
      sel.setAttribute("aria-expanded", "false");
      sel.removeAttribute("aria-activedescendant");
    }
    function choose(i) {
      var o = sel.options[i];
      if (!o || o.disabled || o.hidden) return;
      var changed = sel.selectedIndex !== i;
      sel.selectedIndex = i;
      closeList();
      paint();
      sel.focus();
      if (changed) {
        sel.dispatchEvent(new Event("input", { bubbles: true }));
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    wrap.addEventListener("mousemove", function () { inst.mouseArmed = true; });
    inst.open = openList;
    inst.close = closeList;
    inst.isOpen = function () { return inst.openState; };
    inst.refresh = function () { rebuild(); if (inst.openState) { fit(); paint(); } };

    sel.addEventListener("mousedown", function (e) {
      if (sel.disabled) return;
      e.preventDefault();
      sel.focus();
      if (inst.openState) closeList(); else openList();
    });
    sel.addEventListener("click", function (e) { e.preventDefault(); });
    sel.addEventListener("focus", function () { paint(); });
    sel.addEventListener("change", function () { paint(); });
    sel.addEventListener("keydown", function (e) {
      if (sel.disabled || e.isComposing) return;
      var flags = disabledFlags(sel);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        var dir = e.key === "ArrowDown" ? 1 : -1;
        if (!inst.openState) openList();
        else { inst.active = nextEnabledIndex(flags, inst.active, dir); paint(); }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!inst.openState) openList();
        else if (inst.active >= 0) choose(inst.active);
      } else if (inst.openState && e.key === "Home") {
        e.preventDefault(); inst.active = firstEnabledIndex(flags); paint();
      } else if (inst.openState && e.key === "End") {
        e.preventDefault(); inst.active = lastEnabledIndex(flags); paint();
      } else if (inst.openState && e.key === "Tab") {
        closeList();
      } else if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var start = inst.openState ? inst.active + 1 : 0, found = -1;
        for (var k = 0; k < sel.options.length; k++) {
          var j = (start + k) % sel.options.length;
          var o = sel.options[j];
          if (!o.disabled && !o.hidden && o.textContent.charAt(0) === e.key) { found = j; break; }
        }
        if (found >= 0) {
          e.preventDefault();
          if (inst.openState) { inst.active = found; paint(); } else choose(found);
        }
      }
    });

    if (window.MutationObserver) {
      new MutationObserver(function () { rebuild(); })
        .observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "selected", "label", "hidden"] });
    }
    rebuild();
    return inst;
  }

  function enhanceAll(root) {
    (root || document).querySelectorAll("select[data-custom-select]").forEach(function (sel) { enhance(sel); });
  }

  document.addEventListener("click", function (e) {
    instances.forEach(function (inst) {
      if (inst.isOpen() && !inst.wrap.contains(e.target)) inst.close();
    });
  });
  window.addEventListener("resize", function () {
    instances.forEach(function (inst) { if (inst.isOpen()) inst.refresh(); });
  });

  esc.register("custom-select-dropdown", ESC_PRIORITY.dropdown,
    function () { return instances.some(function (i) { return i.isOpen(); }); },
    function () {
      instances.forEach(function (inst) {
        if (inst.isOpen()) { inst.close(); inst.select.focus(); }
      });
    });

  window.CustomSelect = {
    enhance: enhance,
    enhanceAll: enhanceAll,
    refresh: function (el) {
      if (el && el.__customSelect) el.__customSelect.refresh();
      else if (el && el.tagName === "SELECT") enhance(el).refresh();
      else instances.forEach(function (inst) { inst.refresh(); });
    },
    closeAll: function () { instances.forEach(function (inst) { inst.close(); }); }
  };
  window.__customSelect = api;

  function init() {
    enhanceAll(document);
    if (window.MutationObserver && document.body) {
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          Array.prototype.forEach.call(m.addedNodes, function (n) {
            if (n.nodeType !== 1) return;
            if (n.tagName === "SELECT" && n.hasAttribute("data-custom-select")) enhance(n);
            else if (n.querySelectorAll) enhanceAll(n);
          });
        });
      }).observe(document.body, { childList: true, subtree: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

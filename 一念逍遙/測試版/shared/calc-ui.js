/* 五台計算機共用畫面：上方按鈕列、清空設定、儲存方案、清除目前／清除目標。
   五台必須一樣的東西只寫在這裡，各台只交代自己的欄位；兩站是同一份檔案。
   - 版面：在 HTML 要出現的位置放一行 script 呼叫 CalcUI.topBar()，讀到那一行就畫好，畫面不會閃。
   - 方案：presetPanel 管畫面與操作流程，資料交給 store；一般欄位型計算機用 fieldPresets，
     刷怪的設定不是單純欄位，自己提供 store。
   - 雲端同步、登入、公式不在這裡。 */
(function () {
"use strict";
function $(id) { return document.getElementById(id); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function here(html) { document.currentScript.insertAdjacentHTML("beforebegin", html); }

/* ---------- 版面 ---------- */
/* tabs：[[id, 名稱, 內容 id], …]，只有刷怪有分頁 */
function topBar(tabs) {
  here('<div class="top-bar" id="top-bar"><div class="reset-row' + (tabs ? " tabs" : "") + '">'
    + (tabs ? '<div class="tablist" role="tablist" aria-label="計算機分頁">' + tabs.map(function (t, i) {
      return '<button type="button" class="tab" id="' + t[0] + '" role="tab" aria-selected="' + !i + '" aria-controls="' + t[2] + '" tabindex="' + (i ? -1 : 0) + '">' + t[1] + "</button>";
    }).join("") + "</div>" : "")
    + '<button type="button" class="reset" id="btn-share">分享連結</button><button type="button" class="reset" id="btn-reset">清空設定</button>'
    + '<p class="notice" id="reset-notice" role="status" hidden></p></div>'
    + '<div class="share-banner" id="share-banner" role="status" hidden><span id="share-banner-text"></span><button type="button" id="share-banner-close" aria-label="關閉">✕</button></div></div>');
}
function presetCard() {
  here('<section class="card" id="sec-presets" aria-label="儲存方案">'
    + '<button type="button" class="collapse-head" id="preset-toggle" aria-expanded="false"><h2>儲存方案</h2><span id="preset-chev">▼</span></button>'
    + '<div id="preset-body" hidden><p class="hint">欄位變更會自動儲存；登入後同步到其他裝置，也可以存成方案切換。</p>'
    + '<div class="preset-save"><input type="text" id="preset-name" aria-label="方案名稱" placeholder="方案名稱" maxlength="60">'
    + '<button type="button" class="btn-primary" id="btn-save-preset">儲存目前設定</button></div>'
    + '<p class="notice" id="preset-notice" role="status" hidden></p><div id="preset-list"></div></div></section>');
}
/* 清除目前（藍）／清除目標（橘）：id 為 <pre>-clear-cur、<pre>-clear-tgt，提示在 <pre>-msg */
function clearPair(pre) {
  here('<div class="pet-actions clear-pair"><button type="button" class="btn-small clear-cur" id="' + pre + '-clear-cur" disabled>清除目前</button>'
    + '<button type="button" class="btn-small clear-tgt" id="' + pre + '-clear-tgt" disabled>清除目標</button>'
    + '<span class="notice" id="' + pre + '-msg" role="status"></span></div>');
}

/* ---------- 兩段式按鈕 ---------- */
/* 等待第二下時在按鈕那一區最下面放「取消」；on 為 false 就收掉。所有二次確認都用這個。 */
function cancelKey(btn, on, onCancel, label) {
  var k = btn.cancelKey;
  if (!on) { if (k) { k.remove(); btn.cancelKey = null; } return; }
  if (!k) {
    k = btn.cancelKey = document.createElement("button");
    k.type = "button"; k.className = "btn-small cancel-key";
    if (onCancel) k.addEventListener("click", onCancel);
  }
  if (k.textContent !== (label || "取消")) k.textContent = label || "取消"; /* 已做完、只剩收起時換個說法，位置不變 */
  btn.parentNode.appendChild(k);
}
/* 第一下變「確認…」，按其他按鈕、改欄位、按 Esc 或換帳號就取消；回傳取消函式 */
function confirmButton(btn, label, confirmLabel, ask, run) {
  var pending = false;
  function set(on) {
    if (pending === on) return;
    pending = on;
    btn.textContent = on ? confirmLabel : label;
    btn.classList.toggle("danger", on);
    ask(on);
    cancelKey(btn, on); /* 按取消＝按了別的按鈕，下面的監聽會收回 */
  }
  function off() { set(false); }
  btn.addEventListener("click", function () { if (!pending) set(true); else { set(false); run(); } });
  btn.addEventListener("keydown", function (e) { if (e.key === "Escape" && pending) { e.stopPropagation(); off(); } });
  document.addEventListener("click", function (e) {
    if (e.target !== btn && e.target.closest && e.target.closest("button")) off();
  }, true);
  document.addEventListener("test-auth-changed", off);
  ["input", "change"].forEach(function (ev) { document.addEventListener(ev, off, true); });
  return off;
}
/* 清空設定：run 只清目前輸入，已儲存方案不動 */
function reset(name, run) {
  function notice(t, cls) {
    var n = $("reset-notice");
    n.hidden = !t; n.textContent = t || ""; n.className = "notice" + (cls ? " " + cls : "");
  }
  ["input", "change", "test-auth-changed"].forEach(function (ev) { document.addEventListener(ev, function () { notice(""); }); });
  confirmButton($("btn-reset"), "清空設定", "確認清空", function (on) {
    notice(on ? "再按一次「確認清空」，目前" + name + "輸入將回到空白，已儲存方案不受影響。" : "", on ? "warn-text" : "");
  }, function () { run(); notice("已清空目前輸入，方案未變更。", "ok-text"); });
}

/* ---------- 儲存方案：畫面與操作流程 ---------- */
var SAVE_FAIL_MSG = "本機儲存失敗，資料未保存，原有方案與草稿已保留。請保留目前頁面，不要清除本站資料；可先釋放其他網站或裝置的可用空間後再試。";
var RESTORE_FAIL_MSG = "本機儲存失敗，且無法完整還原原有資料。請保留目前頁面，不要清除本站資料；可先釋放其他可用空間，再重新整理確認方案內容。";
function newId() { return Date.now() * 1000 + Math.floor(Math.random() * 1000); } /* 雙裝置同毫秒新增不得撞 id，否則合併會吞掉一方案 */
function byNewest(a, b) { return (b.updated_at - a.updated_at) || (String(a.id) < String(b.id) ? -1 : (String(a.id) > String(b.id) ? 1 : 0)); }
/* store 要提供（寫入類回傳 false 代表失敗，且資料已還原）：
   list() 全部方案、active() 目前方案 id、dirty() 有沒有還沒存的更動、tx 儲存交易、
   create(name)、overwrite(p)、saveActive()、load(p)、remove(p)、rename(p, 新名)、revive(方案)、
   isOpen()、setOpen(on)、match() 可省略：沒有目前方案時找內容相同的 */
function presetPanel(store) {
  var renameEdit = null, pendingConfirm = null, lastPresetSig = null, body = $("preset-body"), toggle = $("preset-toggle");
  var WORD = {load: "載入", save: "儲存", rename: "改名", delete: "刪除"};
  var EFFECT = {load: "會取代目前欄位。", save: "會被目前欄位取代。", delete: "將被刪除。"};
  function find(id) { return store.list().filter(function (x) { return x.id === id; })[0] || null; }
  function notice(t, kind) { window.__applyPresetNotice($("preset-notice"), t || "", kind); }
  function fail() { notice(store.tx.restoreFailed() ? RESTORE_FAIL_MSG : SAVE_FAIL_MSG, "error"); }
  function mark(p) { return window.__importMark ? window.__importMark(p) : ""; } /* data-import.js：從另一站匯入、還沒重新儲存的方案 */
  /* 登入才能儲存方案（宇澤 2026-12-27 測試版、12-28 正式版）：兩站六台都一樣；測試要關掉時設 window.__PRESET_LOGIN = false。
     沒登入時收起所有「儲存」，換成登入提示；以前存在這台裝置的方案照樣能載入、改名、刪除，不刪任何資料 */
  function locked() { return window.__PRESET_LOGIN !== false && (window.__authUid || "guest") === "guest"; }
  var saveRow = document.querySelector("#preset-body .preset-save"), gate = null;
  if (window.__PRESET_LOGIN !== false) {
    document.querySelector("#preset-body .hint").textContent = "欄位變更會自動儲存；登入後可以存成方案切換，也會同步到其他裝置。";
    gate = document.createElement("div"); gate.id = "preset-login"; gate.className = "preset-login";
    gate.innerHTML = '<button type="button" class="btn-primary" id="btn-preset-login">使用 Google 登入</button><p class="notice">登入後才能儲存方案。</p>';
    saveRow.insertAdjacentElement("afterend", gate);
    $("btn-preset-login").addEventListener("click", function () { $("btn-head-login").click(); });
    document.addEventListener("test-auth-changed", function () { setTimeout(render, 0); });
  }
  function renameInput() { return document.querySelector("#preset-list input.rename"); }

  /* 改名編輯狀態：與雲端合併、畫面重畫分離，同步不中斷編輯 */
  function captureRename() {
    var i = renameInput();
    if (i && renameEdit && i.dataset.presetId === String(renameEdit.id)) {
      renameEdit.draft = i.value;
      try { renameEdit.selStart = i.selectionStart; renameEdit.selEnd = i.selectionEnd; } catch (e) { /* 部分瀏覽器不給選取範圍 */ }
    }
  }
  function cancelRename() { renameEdit = null; lastPresetSig = null; notice(""); render(); }
  function doRename() {
    if (!renameEdit) return;
    var input = renameInput();
    if (input && input.dataset.presetId !== String(renameEdit.id)) { cancelRename(); notice("改名編輯狀態不一致，已取消改名，請重新操作。", "error"); return; }
    captureRename();
    var n = renameEdit.draft.trim();
    if (!n) { notice("方案名稱不能空白。", "error"); return; }
    if (store.list().some(function (x) { return x.id !== renameEdit.id && x.name === n; })) {
      notice("已有同名方案「" + n + "」，請換一個名稱。", "error"); return;
    }
    if (renameEdit.conflict && !renameEdit.conflictAck) {
      renameEdit.conflictAck = true;
      notice(renameEdit.conflict === "deleted"
        ? "此方案已在雲端被刪除。再按一次「確認改名」將以新名稱重新建立，或按取消放棄。"
        : "此方案已在雲端被修改。再按一次「確認改名」將以你的名稱為準，或按取消保留雲端名稱。", "warning");
      return;
    }
    var target = find(renameEdit.id);
    if (!target && renameEdit.conflict === "deleted" && renameEdit.snapshot) target = store.revive(clone(renameEdit.snapshot));
    if (!target) { notice("此方案已不存在，請取消改名後重新整理清單。", "error"); return; }
    if (!store.rename(target, n)) { fail(); return; } /* 改名失敗：renameEdit 與草稿保留，輸入框不消失，不顯示成功 */
    renameEdit = null; lastPresetSig = null;
    render(); notice("已改名為「" + n + "」。", "success");
  }
  function wireRenameInput(input) {
    ["input", "keyup", "click", "select"].forEach(function (ev) { input.addEventListener(ev, captureRename); });
    input.addEventListener("compositionstart", function () { if (renameEdit) renameEdit.composing = true; });
    input.addEventListener("compositionend", function () { if (renameEdit) renameEdit.composing = false; captureRename(); });
    input.addEventListener("keydown", function (e) {
      if (e.isComposing || (renameEdit && renameEdit.composing) || e.keyCode === 229) return;
      if (e.key === "Enter") doRename();
      if (e.key === "Escape") { e.stopPropagation(); cancelRename(); }
    });
  }

  function button(label, aria, cls, run, disabled) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn-small" + (cls ? " " + cls : ""); b.textContent = label;
    b.setAttribute("aria-label", aria); b.disabled = !!disabled;
    b.addEventListener("click", run);
    return b;
  }
  function render() {
    if (gate) { saveRow.hidden = locked(); gate.hidden = !locked(); }
    if (renameEdit && renameInput()) { captureRename(); return; } /* 正在改名：不重畫，改完或取消時再畫 */
    if (store.match) store.match();
    var list = store.list().slice().sort(byNewest), active = store.active(), wrap = $("preset-list");
    var sig = JSON.stringify([list.map(function (p) { return [p.id, p.name, p.updated_at, mark(p)]; }), active, pendingConfirm, renameEdit ? renameEdit.id : null, locked()]);
    if (sig === lastPresetSig && wrap.children.length) return;
    lastPresetSig = sig;
    $("preset-name").disabled = !!renameEdit; $("btn-save-preset").disabled = !!renameEdit;
    wrap.innerHTML = "";
    list.forEach(function (p) {
      var row = document.createElement("div"), name = document.createElement("span"), time = document.createElement("span");
      row.className = "preset-row"; row.classList.toggle("current", p.id === active);
      name.className = "pname"; name.textContent = p.name + (p.id === active ? "（目前方案）" : "");
      if (mark(p)) { var tag = document.createElement("span"); tag.className = "import-tag"; tag.textContent = mark(p); name.append(" ", tag); }
      time.className = "ptime";
      time.textContent = p.updated_at ? new Date(p.updated_at).toLocaleString("zh-TW", {month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"}) + " 更新" : "";
      row.appendChild(name); row.appendChild(time);
      ["load", "save", "rename", "delete"].forEach(function (action) {
        if (action === "save" && locked()) return;
        var sure = !!pendingConfirm && pendingConfirm.id === p.id && pendingConfirm.action === action, word = (sure ? "確認" : "") + WORD[action];
        row.appendChild(button(word, (action === "save" ? (sure ? "確認" : "") + "以目前設定儲存" : word) + "方案 " + p.name,
          action === "delete" || sure ? "danger" : "", function () { act(p, action); }, renameEdit));
      });
      if (pendingConfirm && pendingConfirm.id === p.id && !renameEdit) {
        var stop = button("取消", "取消" + WORD[pendingConfirm.action.split("-")[0]], "cancel-key", function () { pendingConfirm = null; notice(""); render(); }), pair = null;
        if (/^load-dirty/.test(pendingConfirm.action)) { /* 「不儲存，直接載入」（宇澤 2026-12-27 測試版、12-28 正式版）：兩站六台都有 */
          pair = document.createElement("div"); pair.className = "confirm-pair";
          pair.appendChild(button("不儲存，直接載入", "不儲存目前更動，直接載入方案 " + p.name, "skip-key", function () { discardAndLoad(p); }));
          pair.appendChild(stop);
        }
        row.appendChild(pair || stop);
      }
      if (renameEdit && renameEdit.id === p.id) {
        var input = document.createElement("input");
        input.type = "text"; input.className = "rename"; input.value = renameEdit.draft; input.maxLength = 60; input.dataset.presetId = String(p.id);
        input.setAttribute("aria-label", "新方案名稱");
        name.replaceWith(input);
        row.appendChild(button("確認改名", "確認改名方案 " + p.name, "rename-act", doRename));
        row.appendChild(button("取消", "取消改名", "rename-act", cancelRename));
        wireRenameInput(input);
        setTimeout(function () {
          input.focus();
          try { input.setSelectionRange(renameEdit.selStart, renameEdit.selEnd); } catch (e) { /* 已離開改名 */ }
        }, 0);
      }
      wrap.appendChild(row);
    });
  }
  function ask(p, action, text) { pendingConfirm = {id: p.id, action: action}; render(); notice(text, "warning"); }
  /* 丟掉目前還沒存的更動，直接換方案（宇澤 2026-12-27）：原本的方案一個字都不動 */
  function discardAndLoad(p) {
    p = find(p.id); if (!p || renameEdit) return;
    pendingConfirm = null;
    var ok = store.load(p);
    render();
    if (ok) notice("已載入方案「" + p.name + "」，剛才的更動沒有儲存。", "success"); else fail();
  }
  /* 載入、儲存、刪除都要按兩次；另一個方案還有沒存的更動時，先提醒並先存好 */
  function act(p, action) {
    if (renameEdit || (action === "save" && locked())) return;
    p = find(p.id); if (!p) return; /* 一律用清單裡最新的那份：儲存失敗還原後，按鈕手上的可能是舊的 */
    var word = WORD[action], step = pendingConfirm && pendingConfirm.id === p.id ? pendingConfirm.action : "";
    if (action === "rename") {
      pendingConfirm = null; notice("");
      renameEdit = {id: p.id, draft: p.name, selStart: 0, selEnd: p.name.length, baseName: p.name, baseUpdatedAt: p.updated_at || 0,
        composing: false, conflict: null, conflictAck: false, snapshot: clone(p)};
      render(); return;
    }
    if (step === action + "-dirty-save") {
      if (find(store.active()) && !store.saveActive()) { fail(); return; }
      ask(p, action, "已先儲存到目前方案。再按一次「確認" + word + "」繼續。"); return;
    }
    if (step === action + "-dirty-ok") { ask(p, action, "再按一次「確認" + word + "」繼續。"); return; }
    if (step !== action) {
      if (action !== "delete" && p.id !== store.active() && store.dirty()) {
        var now = find(store.active());
        if (locked()) ask(p, action + "-dirty-ok", "目前設定已更動，登入後才能儲存。再按一次「" + word + "」直接繼續，或按其他按鈕取消。");
        else if (now) ask(p, action + "-dirty-save", "目前設定已更動，還未儲存到方案「" + now.name + "」。再按一次「" + word + "」會先儲存到「" + now.name + "」再繼續；" + (action === "load" ? "不想留就按「不儲存，直接載入」。" : "按其他按鈕取消。"));
        else ask(p, action + "-dirty-ok", "目前設定已更動，還未儲存成方案。再按一次「" + word + "」直接繼續，或先在上方輸入名稱儲存。");
        return;
      }
      ask(p, action, "再按一次「確認" + word + "」，方案「" + p.name + "」" + EFFECT[action]); return;
    }
    pendingConfirm = null;
    var ok = action === "load" ? store.load(p) : action === "save" ? store.overwrite(p) : store.remove(p);
    render();
    if (ok) notice("已" + word + "方案「" + p.name + "」。", "success"); else fail();
  }
  function submit() {
    if (renameEdit || locked()) return;
    var name = $("preset-name").value.trim(), same = store.list().filter(function (x) { return x.name === name; })[0];
    if (!name) { notice("請輸入方案名稱。", "error"); $("preset-name").focus(); return; }
    if (same && !(pendingConfirm && pendingConfirm.id === same.id && pendingConfirm.action === "save")) {
      ask(same, "save", "已有同名方案，再按一次「儲存目前設定」確認取代。"); return;
    }
    pendingConfirm = null;
    var ok = same ? store.overwrite(same) : store.create(name);
    if (ok) $("preset-name").value = ""; /* 失敗時名稱輸入保留，不顯示成功 */
    render();
    if (ok) notice("已儲存方案「" + name + "」。", "success"); else fail();
  }
  window.addEventListener("import-marks", render);
  $("btn-save-preset").addEventListener("click", submit);
  $("preset-name").addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") submit();
  });
  function setOpen(open) {
    body.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open)); $("preset-chev").textContent = open ? "▲" : "▼";
    store.setOpen(open);
  }
  setOpen(store.isOpen());
  toggle.addEventListener("click", function () { setOpen(body.hidden); });
  return {
    render: render, notice: notice, fail: fail,
    /* 換帳號或整份換掉時：放下所有進行中的操作，重畫 */
    restart: function () { pendingConfirm = null; renameEdit = null; lastPresetSig = null; render(); },
    cancelPending: function () { pendingConfirm = null; },
    /* 合併雲端方案後呼叫：正在改名的那個若在別台被刪或改名，保留草稿並提醒；等待確認的目標不見了就放下 */
    afterMerge: function (remoteLists, remoteDeleted) {
      if (renameEdit) {
        var remote = null, goneAt = null;
        remoteLists.forEach(function (list) {
          (list || []).forEach(function (p) { if (p && p.id === renameEdit.id && (!remote || (p.updated_at || 0) > (remote.updated_at || 0))) remote = p; });
        });
        (remoteDeleted || []).forEach(function (t) { if (t && t.id === renameEdit.id) goneAt = Math.max(goneAt || 0, t.at || 0); });
        var conflict = goneAt != null && goneAt >= renameEdit.baseUpdatedAt && !find(renameEdit.id) ? "deleted"
          : remote && (remote.updated_at || 0) > renameEdit.baseUpdatedAt && remote.name !== renameEdit.baseName ? "renamed" : null;
        if (conflict && renameEdit.conflict !== conflict) {
          renameEdit.conflict = conflict; renameEdit.conflictAck = false;
          notice(conflict === "deleted" ? "此方案已在雲端被刪除，你的改名草稿已保留。確認改名時會再提醒你。"
            : "此方案名稱已在雲端改為「" + remote.name + "」，你的改名草稿已保留。確認改名時會再提醒你。", "warning");
        }
      }
      if (pendingConfirm && !find(pendingConfirm.id)) pendingConfirm = null;
    }
  };
}

/* ---------- 儲存方案：欄位型計算機的資料（萬妖果、星痕、寵物、裝備、禮包） ---------- */
/* cfg：ns 儲存鍵開頭、fields 欄位 id、apply(id, 值) 可省略、same(a, b) 可省略、queue() 通知雲端寫入 */
function fieldPresets(cfg) {
  var store = window.__store, FIELDS = cfg.fields, panel, presets, deleted, activePresetId, baseline;
  function key(k) { return cfg.ns + "." + k + ".v1"; }
  function get(k, d) { try { var v = store.getItem(key(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { store.setItem(key(k), JSON.stringify(v)); return true; } catch (e) { return false; } }
  function same(a, b) { return cfg.same ? cfg.same(a, b) : (a == null ? "" : String(a)) === (b == null ? "" : String(b)); }
  function getState() { var s = {}; FIELDS.forEach(function (id) { s[id] = $(id).value; }); return s; }
  function applyState(s) {
    if (!s) return;
    FIELDS.forEach(function (id) { if (s[id] != null) { if (cfg.apply) cfg.apply(id, s[id]); else $(id).value = s[id]; } else if (cfg.late && cfg.late.indexOf(id) >= 0) $(id).value = ""; }); /* late：後來才加的欄位，舊方案裡沒有就回到預設（空白） */
    set("state", getState());
    window.__applyingRemote = true;
    try { $(FIELDS[0]).dispatchEvent(new Event("input", {bubbles: true})); } finally { window.__applyingRemote = false; }
    if (window.CustomSelect && window.CustomSelect.refresh) window.CustomSelect.refresh();
  }
  function read() {
    presets = get("presets", []); deleted = get("deletedPresets", []);
    activePresetId = get("activePresetId", null); baseline = get("baselineState", null);
  }
  read();
  if (!baseline) { baseline = getState(); set("baselineState", baseline); }
  /* 方案相關儲存鍵統一交易，任一寫入失敗還原全部原始鍵值 */
  var tx = window.__makePresetTx(store, ["presets", "presetsBackup", "deletedPresets", "activePresetId", "baselineState", "state"].map(key));
  function setBaseline(state, presetId) {
    var own = tx.begin(), prevBase = baseline, prevActive = activePresetId;
    baseline = state; activePresetId = presetId;
    var ok = set("baselineState", baseline) && set("activePresetId", activePresetId);
    if (!ok) { baseline = prevBase; activePresetId = prevActive; tx.rollback(); }
    else if (own) tx.commit();
    return ok;
  }
  function persistPresets() {
    var own = tx.begin();
    var ok = set("presets", presets);
    if (ok && presets.length) ok = set("presetsBackup", presets); /* 空清單不蓋掉備份 */
    if (ok) ok = set("deletedPresets", deleted);
    if (!ok) tx.rollback();
    else if (own) tx.commit();
    return ok;
  }
  function changed() {
    if (window.__authSwitching || window.__applyingRemote) return;
    set("updatedAt", Date.now());
    cfg.queue();
  }
  /* 一次方案操作：全部寫成功才算數，否則記憶體裡的資料也回到操作前 */
  function attempt(work) {
    var keep = [clone(presets), clone(deleted), baseline, activePresetId];
    tx.begin();
    if (work()) { tx.commit(); changed(); return true; }
    presets = keep[0]; deleted = keep[1]; baseline = keep[2]; activePresetId = keep[3];
    return false;
  }
  function find(id) { return presets.filter(function (x) { return x.id === id; })[0] || null; }
  function put(p) { p.state = getState(); p.updated_at = Date.now(); }
  panel = presetPanel({
    tx: tx,
    list: function () { return presets; },
    active: function () { return activePresetId; },
    dirty: function () { var cur = getState(); return FIELDS.some(function (id) { return !same(cur[id], baseline[id]); }); },
    match: function () {
      if (find(activePresetId) || !presets.length) return;
      var cur = getState(), hit = presets.filter(function (p) {
        return p.state && FIELDS.every(function (id) { return same(cur[id], p.state[id]); });
      })[0];
      if (hit) setBaseline(cur, hit.id);
    },
    create: function (name) {
      return attempt(function () {
        var p = {id: newId(), name: name, state: getState(), updated_at: Date.now()};
        presets.push(p);
        return persistPresets() && setBaseline(getState(), p.id);
      });
    },
    overwrite: function (p) { return attempt(function () { put(find(p.id)); return persistPresets() && setBaseline(getState(), p.id); }); },
    saveActive: function () { return attempt(function () { put(find(activePresetId)); return persistPresets() && setBaseline(getState(), activePresetId); }); },
    load: function (p) {
      var before = getState();
      var ok = attempt(function () { applyState(p.state); return setBaseline(getState(), p.id); });
      if (!ok) applyState(before);
      return ok;
    },
    remove: function (p) {
      return attempt(function () {
        presets = presets.filter(function (x) { return x.id !== p.id; });
        deleted.push({id: p.id, at: Date.now()});
        return persistPresets() && (activePresetId !== p.id || setBaseline(getState(), null));
      });
    },
    revive: function (p) { presets.push(p); return p; },
    rename: function (p, name) { return attempt(function () { p.name = name; p.updated_at = Date.now(); return persistPresets(); }); },
    isOpen: function () { return !!get("presetOpen", false); },
    setOpen: function (on) { set("presetOpen", on); }
  });
  document.addEventListener("test-auth-changed", function (e) {
    if (!e.detail || e.detail.session !== window.__authSessionVersion) return;
    read(); baseline = baseline || getState();
    panel.restart();
  });
  panel.render();
  return {
    /* 清空設定後：不再算是任何方案，方案列表不動 */
    clearBaseline: function (state) { setBaseline(state, null); panel.render(); },
    /* 供同步程式合併雲端方案 */
    sync: {
      get: function () { return {presets: presets, deleted: deleted}; },
      merge: function (remotePresets, remoteBackup, remoteDeleted) {
        var before = window.__presetCanon([presets, deleted]), byId = {}, dead = {};
        [presets, remotePresets, remoteBackup, get("presetsBackup", [])].forEach(function (list) {
          (list || []).forEach(function (p) {
            if (!p || p.id == null) return;
            /* 同時間戳不同內容：以正規化內容大小作確定性決勝，各裝置結果一致不互翻 */
            var old = byId[p.id], a = p.updated_at || 0, b = old ? old.updated_at || 0 : 0;
            if (!old || a > b || (a === b && window.__presetCanon(p) > window.__presetCanon(old))) byId[p.id] = p;
          });
        });
        deleted.concat(remoteDeleted || []).forEach(function (t) { if (t && t.id != null) dead[t.id] = Math.max(dead[t.id] || 0, t.at || 0); });
        deleted = window.__presetSortById(Object.keys(dead).map(function (k) { return {id: isNaN(+k) ? k : +k, at: dead[k]}; }));
        presets = window.__presetSortById(Object.keys(byId).map(function (k) { return byId[k]; })
          .filter(function (p) { return !(dead[p.id] >= (p.updated_at || 0)); }));
        panel.afterMerge([remotePresets, remoteBackup], remoteDeleted);
        if (window.__presetCanon([presets, deleted]) !== before) { if (!persistPresets()) panel.fail(); panel.render(); }
        return presets;
      }
    }
  };
}
/* 數字欄位：不能填負數；有 data-cap 的超過上限就停在上限（離開欄位時的上下限檢查在各頁的儲存模組） */
if (document.addEventListener) {
  document.addEventListener("beforeinput", function (e) {
    if (e.target.type === "number" && e.target.min !== "" && Number(e.target.min) >= 0 && e.data === "-") e.preventDefault();
  }, true);
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || t.type !== "number" || t.value === "" || window.__applyingRemote) return; /* 載入方案、雲端同步帶進來的舊數字不改，只管手動輸入 */
    var v = Number(t.value);
    if (t.min !== "" && Number(t.min) >= 0 && v < 0) t.value = t.min;
    else if (t.hasAttribute("data-cap") && t.max !== "" && v > Number(t.max)) t.value = t.max;
  }, true);
}
/* 結果是「足夠」就標成綠色勾 */
function markEnough() {
  var all = document.querySelectorAll(".stat .v");
  for (var i = 0; i < all.length; i++) all[i].classList.toggle("ok", all[i].textContent === "足夠");
}
if (window.MutationObserver) document.addEventListener("DOMContentLoaded", function () {
  markEnough();
  new MutationObserver(markEnough).observe(document.body, {childList: true, subtree: true, characterData: true});
});
/* 方塊裡面展開的內容，收合按鈕一律在打開後的最後（宇澤 2026-12-28 12:16；整張卡片的收合不算）。瀏覽器自己會微調捲動，所以下一格再對一次 */
function settle(go) { go(); window.requestAnimationFrame(go); }
/* 只有一顆按鈕、內容排在它上面：打開時從內容開頭看起，收合後按鈕留在手指底下 */
function foldAbove(btn, toggle) {
  var close = btn.getAttribute("aria-expanded") === "true", top = btn.getBoundingClientRect().top, y = window.scrollY;
  toggle();
  settle(function () { window.scrollTo({top: close ? window.scrollY + btn.getBoundingClientRect().top - top : y, behavior: "instant"}); });
}
/* 有標題的（計算明細、單一禮包）：標題留在上面照樣能按，最後多一顆「收合」；收合後標題還看得到 */
if (document.addEventListener) document.addEventListener("click", function (e) {
  var btn = e.target.closest && e.target.closest("[data-fold-end]"), box = btn && btn.closest("details");
  if (!box) return;
  var head = box.querySelector("summary"), bar = $("top-bar"); box.open = false; head.focus({preventScroll: true});
  settle(function () {
    var over = Math.max(0, bar ? bar.getBoundingClientRect().bottom : 0) + 8 - head.getBoundingClientRect().top;
    if (over > 0) window.scrollBy({top: -over, behavior: "instant"});
  });
});
window.CalcUI = {foldAbove: foldAbove, markEnough: markEnough, topBar: topBar, presetCard: presetCard, clearPair: clearPair, cancelKey: cancelKey, confirmButton: confirmButton, reset: reset,
  presetPanel: presetPanel, fieldPresets: fieldPresets, newId: newId, byNewest: byNewest};
})();

/* 目錄的「安裝 App」（宇澤 2026-12-30 14:53）。正式版與測試版同一份程式，名稱讀 apple-mobile-web-app-title。
   瀏覽器給得出安裝視窗（beforeinstallprompt）就直接跳；還給不出來的手機，在按鈕下面寫步驟。
   已經在 App 裡、或電腦瀏覽器不能裝，就不顯示。只有目錄載入這支。 */
(function () {
  "use strict";
  var ask = null, btn = null, note = null, done = false;
  var ua = navigator.userAgent || "";
  var ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var inside = /MicroMessenger|Line\/|FBAN|FBAV|FB_IAB|Instagram/.test(ua); /* 聊天軟體自己的瀏覽器不能安裝 */
  var meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  var name = "「" + ((meta && meta.content) || "一念") + "」";
  function asApp() {
    return navigator.standalone === true || ["standalone", "fullscreen", "minimal-ui"].some(function (m) { return window.matchMedia("(display-mode: " + m + ")").matches; });
  }
  function steps() {
    if (inside) return "這裡不能安裝。請按右上角的選單，改用" + (ios ? " Safari " : "瀏覽器") + "開啟，再按一次「安裝 App」。";
    if (ios) return "1. 按瀏覽器的「分享」（沒看到就先按「⋯」）\n2. 往下找「加入主畫面」\n3. 按「新增」，主畫面就會有" + name;
    return "1. 按瀏覽器的選單（⋮ 或 ⋯）\n2. 按「安裝應用程式」或「加到主畫面」\n3. 有得選就選「安裝」\n已經裝過的，到主畫面找" + name + "。";
  }
  function say(text) { note.textContent = text; note.hidden = !text; }
  function show() { if (btn) btn.hidden = done || asApp() || !(ask || ios || android); }
  function press() {
    if (!ask) { say(note.hidden || note.dataset.kind !== "steps" ? steps() : ""); note.dataset.kind = "steps"; return; }
    var e = ask; ask = null; say(""); note.dataset.kind = "";
    Promise.resolve().then(function () { return e.prompt(); }).then(function () { return e.userChoice; }).then(function (r) {
      if (done) return;
      if (r && r.outcome === "accepted") say("安裝中，等一下到主畫面找" + name + "。");
      else { show(); say(btn.hidden ? "沒有安裝。之後想裝，重新整理再按就好。" : "沒有安裝。之後想裝，再按一次看步驟。"); }
    }).catch(function () { show(); say(steps()); note.dataset.kind = "steps"; });
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); ask = e; show();
    if (note && !note.hidden && note.dataset.kind === "steps") { say("現在可以直接裝了，再按一次「安裝 App」。"); note.dataset.kind = ""; }
  });
  window.addEventListener("appinstalled", function () { ask = null; done = true; show(); if (note) say("裝好了，到主畫面找" + name + "。"); });
  function mount() {
    var bar = document.getElementById("menu-order-bar"), after = document.getElementById("menu-order-reset");
    if (!bar || !after || btn) return;
    btn = document.createElement("button"); btn.type = "button"; btn.id = "btn-install"; btn.className = "menu-order-btn"; btn.textContent = "安裝 App";
    note = document.createElement("div"); note.id = "install-note"; note.className = "menu-order-status"; note.hidden = true; note.style.whiteSpace = "pre-line";
    note.setAttribute("role", "status"); note.setAttribute("aria-live", "polite");
    bar.insertBefore(btn, after.nextSibling); bar.appendChild(note);
    btn.addEventListener("click", press); show();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(mount, 0); }); else mount();
})();

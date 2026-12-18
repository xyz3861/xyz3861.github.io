/* 一念逍遙測試版共用：儲存方案提示狀態分類 v20261219c
   success 綠 / warning 橘黃 / error 紅 / info 灰；樣式在 shared/common.css
   v11：操作函式明確傳入的狀態具最高優先權，不受方案名稱或訊息內容干擾；
   未傳入（或傳入無效值）時才以關鍵字判斷作為 fallback。 */
(function () {
  var KINDS = { success: 1, warning: 1, error: 1, info: 1 };
  function kind(text) {
    var t = String(text || "");
    if (!t) return "info";
    if (/再按一次|還未儲存|目前設定已更動|草稿已保留|確認取代|將被刪除|會取代目前欄位|會被目前欄位取代/.test(t)) return "warning";
    if (/請輸入|不能空白|請換一個名稱|失敗|已不存在|不一致|無效|錯誤/.test(t)) return "error";
    if (/^已(儲存|載入|刪除|改名|清空)/.test(t)) return "success";
    return "info";
  }
  window.__presetNoticeKind = kind;
  window.__applyPresetNotice = function (el, text, explicitKind) {
    if (!el) return;
    var k = (explicitKind && KINDS[explicitKind]) ? explicitKind : kind(text);
    el.textContent = text || "";
    el.hidden = !text;
    el.classList.remove("kind-success", "kind-warning", "kind-error", "kind-info");
    el.classList.add("kind-" + k);
    el.dataset.noticeKind = k;
  };
})();

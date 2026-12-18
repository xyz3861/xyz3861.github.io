/* v13 方案本機儲存交易：操作前保存所有相關鍵的原始值與是否存在，
   任一必要寫入失敗時還原完整原始狀態，避免部分更新殘留
   （例如 activePresetId 寫入失敗時，presetsBackup 不得留下未成功儲存的方案）。
   只還原與原始值不同的鍵；還原本身失敗時 restoreFailed() 為 true，
   呼叫端必須明確提示無法完整還原，不得聲稱已還原。 */
(function () {
  "use strict";
  window.__makePresetTx = function (store, keys) {
    var snap = null, depth = 0, restoreFailed = false;
    function raw(k) { try { return store.getItem(k); } catch (e) { return null; } }
    return {
      /* 回傳 true 表示本次為最外層操作（由呼叫端負責 commit/rollback） */
      begin: function () {
        if (depth === 0) {
          snap = {};
          keys.forEach(function (k) { snap[k] = raw(k); });
          restoreFailed = false;
        }
        depth++;
        return depth === 1;
      },
      commit: function () {
        if (depth > 0) depth--;
        if (depth === 0) snap = null;
      },
      rollback: function () {
        var ok = true;
        if (snap) {
          keys.forEach(function (k) {
            if (raw(k) === snap[k]) return; /* 未被改動，不需還原寫入 */
            try {
              if (snap[k] == null) store.removeItem(k);
              else store.setItem(k, snap[k]);
            } catch (e) { ok = false; }
          });
        }
        restoreFailed = !ok;
        depth = 0; snap = null;
        return ok;
      },
      restoreFailed: function () { return restoreFailed; }
    };
  };
})();

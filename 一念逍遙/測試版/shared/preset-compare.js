/* 一念逍遙測試版共用：方案資料正規化比較 v20261218e
   同步比較與畫面排序分離：比較前依 id 正規化陣列順序、物件欄位排序，
   內容相同但順序/欄位順序不同視為相同，不得觸發回寫。
   畫面顯示仍由各頁依 updated_at 排序，不受本模組影響。 */
(function () {
  function canon(v) {
    if (Array.isArray(v)) {
      var items = v.map(canon);
      var allId = items.length > 0 && items.every(function (x) {
        return x && typeof x === 'object' && !Array.isArray(x) && x.id != null;
      });
      if (allId) {
        items.sort(function (a, b) {
          var sa = String(a.id), sb = String(b.id);
          if (sa !== sb) return sa < sb ? -1 : 1;
          var ja = JSON.stringify(a), jb = JSON.stringify(b);
          return ja < jb ? -1 : (ja > jb ? 1 : 0);
        });
      }
      return items;
    }
    if (v && typeof v === 'object') {
      var out = {};
      Object.keys(v).sort().forEach(function (k) {
        if (v[k] !== undefined) out[k] = canon(v[k]);
      });
      return out;
    }
    return v === undefined ? null : v;
  }
  window.__presetCanon = function (v) { return JSON.stringify(canon(v == null ? [] : v)); };
  window.__presetEqual = function (a, b) {
    return window.__presetCanon(a) === window.__presetCanon(b);
  };
  /* 合併結果的穩定順序（依 id）：讓寫入雲端的陣列順序在各裝置一致 */
  window.__presetSortById = function (list) {
    return (list || []).slice().sort(function (a, b) {
      var sa = String(a && a.id), sb = String(b && b.id);
      return sa < sb ? -1 : (sa > sb ? 1 : 0);
    });
  };
})();

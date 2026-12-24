// 測試版共用版本設定：全站唯一來源，封存新版本時只改這裡（快取版本參數同步更新）。
(function(){'use strict';var V='v5.8.1';window.__TEST_VERSION=V;
function apply(){document.querySelectorAll('.test-badge').forEach(function(el){el.textContent='測試版 '+V;});
var h=document.querySelector('h1');if(h&&h.textContent.trim()==='測試版')h.textContent='測試版 '+V;}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);else apply();})();

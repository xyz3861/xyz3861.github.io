/* 主題初始化 v02：首繪前直接讀測試版命名空間，不依賴尚未建立的 __store。
   手動選擇優先於系統主題；沒手動選過就跟著手機／電腦：亮色設 data-theme="light"（頁面底色預設是暗版），暗色沿用預設。 */
(function(){var h=document.documentElement,q=window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)");
function saved(){try{var t=localStorage.getItem("test:shuaguai.theme.v1");return t==="dark"||t==="light"?t:"";}catch(e){return "";}}
function follow(){var t=saved()||(q&&q.matches?"light":"");if(t)h.setAttribute("data-theme",t);else h.removeAttribute("data-theme");}
follow();
/* 頁面開著時手機切換亮暗：沒手動選過就一起換，按鈕圖示同步 */
if(q&&q.addEventListener)q.addEventListener("change",function(){if(saved())return;follow();var b=document.getElementById("btn-theme");if(b)b.textContent=q.matches?"🌙":"☀️";});
})();
/* 電腦側欄收合與寬度（sidebar.js 寫入）：首繪前套用，換頁不閃動。只影響 900px 以上。 */
(function(){try{var h=document.documentElement,v=JSON.parse(localStorage.getItem("test:shuaguai.sideLayout.v1")||"null");if(!v)return;var w=Math.round(Number(v.w));if(w>=180&&w<=360)h.style.setProperty("--side-w",w+"px");if(v.closed===true)h.classList.add("side-closed");}catch(e){}})();
/* 管理員選單和目錄一起出現：這台裝置上次由 Firebase Auth 確認過是管理員（sidebar.js 寫入）才先顯示，登入結果回來後以結果為準。
   只影響側欄連結看不看得到；管理員頁內容與資料仍要等 Auth 與 Rules。 */
(function(){try{if(localStorage.getItem("test:shuaguai.adminMenu.v1")==="1")document.documentElement.classList.add("admin-hint");}catch(e){}})();
/* 手機狀態列（加到主畫面後是整條上緣）跟著亮暗版換色。 */
(function(){var h=document.documentElement;function c(){var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=h.getAttribute("data-theme")==="light"?"#dfe7f2":"#0a1024";}
c();if(window.MutationObserver)new MutationObserver(c).observe(h,{attributes:true,attributeFilter:["data-theme"]});})();

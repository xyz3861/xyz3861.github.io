/* 主題初始化 v02：首繪前直接讀測試版命名空間，不依賴尚未建立的 __store。
   手動選擇優先於系統主題；無儲存值時不設 data-theme，交由 CSS prefers-color-scheme。 */
(function(){try{var t=localStorage.getItem("test:shuaguai.theme.v1");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t);}catch(e){}})();
/* 電腦側欄收合與寬度（sidebar.js 寫入）：首繪前套用，換頁不閃動。只影響 900px 以上。 */
(function(){try{var h=document.documentElement,v=JSON.parse(localStorage.getItem("test:shuaguai.sideLayout.v1")||"null");if(!v)return;var w=Math.round(Number(v.w));if(w>=180&&w<=360)h.style.setProperty("--side-w",w+"px");if(v.closed===true)h.classList.add("side-closed");}catch(e){}})();

/* 主題初始化 v02：首繪前直接讀正式版命名空間，不依賴尚未建立的 __store。
   手動選擇優先於系統主題；無儲存值時不設 data-theme，交由 CSS prefers-color-scheme。 */
(function(){try{var t=localStorage.getItem("shuaguai.theme.v1");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t);}catch(e){}})();

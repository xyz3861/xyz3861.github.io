/* 公告快取即時渲染：切頁不閃爍；即時更新由各頁既有 Firebase 監聽處理 */
(function(){try{var c=JSON.parse(__store.getItem("shuaguai.announceCache.v1")||"null");var d=Number(__store.getItem("shuaguai.announceDismissed.v1"))||0;if(c&&c.text&&c.updatedAt>d){document.getElementById("announce-text").textContent=c.text;document.getElementById("announce").hidden=false;}}catch(e){}})();

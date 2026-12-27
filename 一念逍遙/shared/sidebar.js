/* 側邊導覽開合 / 手機版側欄 Email / 管理員入口顯示 */
(function(){var b=document.getElementById("btn-menu"),s=document.getElementById("sidebar"),d=document.getElementById("side-backdrop");
function isMobile(){return window.innerWidth<900;}
function setOpen(open){s.classList.toggle("open",open);d.classList.toggle("show",open);b.setAttribute("aria-expanded",open?"true":"false");}
function close(){setOpen(false);}
/* 忽略舊 shuaguai.sidebar.v1 收合值（不讀不寫）；v3.5.0 起電腦版可收合調寬，狀態存 shuaguai.sideLayout.v1 */
document.body.classList.remove("side-collapsed");
b.setAttribute("aria-expanded","false");b.setAttribute("aria-controls","sidebar");
b.addEventListener("click",function(){
  if(isMobile())setOpen(!s.classList.contains("open"));
});
d.addEventListener("click",close);
s.querySelectorAll("a").forEach(function(a){a.addEventListener("click",close);});
/* 手機側欄手勢（<900px，桌面不變）：左緣右滑開、開啟時左滑關、遮罩點按關（上方 click）。
   方向鎖定：垂直為主放行捲動；水平為主才接管並跟手拖曳，放開以距離/速度決定開合。
   左緣起手若落在輸入/滑桿/按鈕/連結/可橫滑容器（表格）上不接管，避免衝突；
   overscroll-behavior-x:none（common.css）降低與瀏覽器返回手勢衝突。 */
var EDGE=56,drag=null,suppressClick=null;
function interactive(t){return !!(t&&t.closest&&t.closest("input,select,textarea,[contenteditable]"));}
function hScrollable(t){for(var el=t;el&&el!==document.body;el=el.parentElement){if(el.scrollWidth>el.clientWidth+1){var ox=getComputedStyle(el).overflowX;if(ox==="auto"||ox==="scroll")return true;}}return false;}
function clearDragStyle(){s.classList.remove("dragging");s.style.transform="";d.style.opacity="";d.style.visibility="";d.style.pointerEvents="";}
function modalOpen(){
  return document.body.classList.contains("pr-open")||
    !!document.querySelector(".changelog-overlay:not([hidden]),.di-overlay:not([hidden]),[data-esc-modal]:not([hidden])");
}
document.addEventListener("touchstart",function(e){
  if(!isMobile()||e.touches.length!==1||modalOpen()){drag=null;return;}
  var t=e.touches[0],open=s.classList.contains("open");
  if(open){if(!s.contains(e.target)&&e.target!==d){drag=null;return;}}
  else if(t.clientX>EDGE||interactive(e.target)||hScrollable(e.target)){drag=null;return;}
  drag={id:t.identifier,x0:t.clientX,y0:t.clientY,x:t.clientX,open:open,locked:false,w:s.offsetWidth||220,pts:[{x:t.clientX,t:Date.now()}]};
},{passive:true});
document.addEventListener("touchmove",function(e){
  if(!drag)return;
  var t=null;for(var i=0;i<e.touches.length;i++)if(e.touches[i].identifier===drag.id)t=e.touches[i];
  if(!t)return;
  var dx=t.clientX-drag.x0,dy=t.clientY-drag.y0;drag.x=t.clientX;
  drag.pts.push({x:t.clientX,t:Date.now()});
  if(!drag.locked){
    if(Math.abs(dx)<10&&Math.abs(dy)<10)return;
    if(Math.abs(dy)>=Math.abs(dx)||(drag.open&&dx>0)||(!drag.open&&dx<0)){drag=null;return;}
    drag.locked=true;s.classList.add("dragging");
  }
  e.preventDefault();
  var p=drag.open?1+Math.max(dx,-drag.w)/drag.w:Math.min(Math.max(dx,0),drag.w)/drag.w;
  s.style.transform="translateX("+(-(1-p)*drag.w)+"px)";
  d.style.visibility="visible";d.style.opacity=String(p);d.style.pointerEvents="none";
},{passive:false});
function endDrag(cancelled,e){
  if(!drag)return;var g=drag;drag=null;if(!g.locked)return;
  var dx=g.x-g.x0,now=Date.now(),ref=null;
  for(var i=0;i<g.pts.length;i++)if(now-g.pts[i].t<=120){ref=g.pts[i];break;}
  var v=ref?(g.x-ref.x)/Math.max(now-ref.t,1):0;
  clearDragStyle();var ct=e&&e.changedTouches&&e.changedTouches[0];suppressClick={until:now+200,x:ct?ct.clientX:g.x,y:ct?ct.clientY:0};
  var open=cancelled?g.open:(g.open?!(dx<-60||v<-0.3):(dx>60||v>0.3));
  setOpen(open);
}
document.addEventListener("touchend",function(e){endDrag(false,e);},{passive:true});
document.addEventListener("touchcancel",function(e){endDrag(true,e);},{passive:true});
/* 拖曳結束後的合成 click 不得誤觸連結/按鈕 */
document.addEventListener("click",function(e){if(suppressClick&&e.detail!==0&&Date.now()<suppressClick.until&&Math.hypot(e.clientX-suppressClick.x,e.clientY-suppressClick.y)<=24){suppressClick=null;e.preventDefault();e.stopPropagation();}},true);
window.addEventListener("resize",function(){if(!isMobile()){drag=null;clearDragStyle();close();}});
/* 手機側欄按 Esc 關閉（同測試版）：登記到全站共用的 Esc 逐層管理，誰先載入都可以 */
(function(){var o=function(){return isMobile()&&s.classList.contains("open");},c=function(){close();b.focus();},m=window.__escLayers;
  if(m&&m.register)m.register("sidebar",10,o,c);else (window.__escLayers=m||{layers:[]}).layers.push({name:"sidebar",priority:10,isOpen:o,close:c});})();
var SIDE_NS=""; /* 本站 localStorage 前綴（只給 storage 事件比對） */
/* 電腦側欄（>=900px）：按圖示收合／展開；收合時留一條圖示列，圖示直接能按、滑過去顯示名稱，按空白處展開；
   拖右緣調寬（180–360），拖到很窄就收合、從左緣往右拖就展開；方向鍵可調、雙擊還原。
   狀態只存這台裝置（不分帳號、不上雲端），首繪由 theme-init.js 套用。 */
(function(){
  var KEY="shuaguai.sideLayout.v1",MIN=180,MAX=360,DEF=220,SNAP=120,root=document.documentElement,dragging=false;
  var tg=document.createElement("button"),rz=document.createElement("div");
  tg.type="button";tg.id="side-toggle";tg.className="side-toggle";tg.setAttribute("aria-controls","sidebar");
  tg.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/></svg>';
  rz.id="side-resizer";rz.className="side-resizer";rz.tabIndex=0;rz.setAttribute("role","separator");rz.setAttribute("aria-orientation","vertical");
  rz.setAttribute("aria-label","調整側欄寬度");rz.setAttribute("aria-valuemin","0");rz.setAttribute("aria-valuemax",String(MAX));
  s.parentNode.insertBefore(tg,s);s.parentNode.insertBefore(rz,s.nextSibling);
  function closed(){return root.classList.contains("side-closed");}
  function width(){return parseInt(root.style.getPropertyValue("--side-w"),10)||DEF;}
  function clamp(w){return Math.round(Math.max(MIN,Math.min(MAX,w)));}
  function save(){try{__store.setItem(KEY,JSON.stringify({closed:closed(),w:width()}));}catch(e){}}
  var tip=document.createElement("div");tip.className="side-tip";tip.id="side-tip";tip.hidden=true;tip.setAttribute("aria-hidden","true");document.body.appendChild(tip); /* 名稱本來就在連結裡，提示只給眼睛看 */
  function hideTip(){tip.hidden=true;}
  function showTip(el){
    if(!el||!closed()||dragging||isMobile()){hideTip();return;}
    var name=el.classList.contains("btn-theme")?"切換亮暗":el===tg?"展開側欄":el.textContent.trim(),r=el.getBoundingClientRect();
    if(!name){hideTip();return;}
    tip.textContent=name;tip.style.top=Math.round(r.top+r.height/2)+"px";tip.hidden=false;
  }
  function paint(){
    var c=closed();
    tg.setAttribute("aria-expanded",String(!c));tg.setAttribute("aria-label",c?"展開側欄":"收合側欄");if(c)tg.removeAttribute("title");else tg.title="收合側欄";
    rz.setAttribute("aria-valuenow",String(c?0:width()));rz.setAttribute("aria-valuetext",c?"已收合":width()+" 像素");
  }
  function set(c,w){if(w!=null)root.style.setProperty("--side-w",clamp(w)+"px");root.classList.toggle("side-closed",c);hideTip();paint();}
  tg.addEventListener("click",function(){set(!closed());save();});
  function item(e){return e.target.closest?e.target.closest("#sidebar a,#sidebar button,#side-toggle"):null;}
  [tg,s].forEach(function(el){
    el.addEventListener("pointerover",function(e){if(e.pointerType==="mouse")showTip(item(e));});
    el.addEventListener("pointerleave",hideTip);
    el.addEventListener("focusin",function(e){if(e.target.matches(":focus-visible"))showTip(item(e));});
    el.addEventListener("focusout",hideTip);
  });
  s.addEventListener("scroll",hideTip,{passive:true});
  /* 圖示列的空白處也能展開；按到圖示就是去那一頁 */
  s.addEventListener("click",function(e){if(closed()&&!isMobile()&&!item(e)){set(false);save();}});
  rz.addEventListener("pointerdown",function(e){
    if(e.button!==0||isMobile())return;e.preventDefault();
    var c0=closed(),w0=width(),moved=false;dragging=true;hideTip();
    try{rz.setPointerCapture(e.pointerId);}catch(x){}
    function move(ev){if(!moved&&Math.abs(ev.clientX-e.clientX)<4)return;moved=true;root.classList.add("side-resizing");
      if(ev.clientX<SNAP)set(true);else set(false,ev.clientX);}
    function end(ev){dragging=false;root.classList.remove("side-resizing");rz.removeEventListener("pointermove",move);rz.removeEventListener("pointerup",end);rz.removeEventListener("pointercancel",end);
      if(ev.type==="pointercancel"){set(c0,w0);return;}
      if(!moved)return;if(closed())root.style.setProperty("--side-w",w0+"px");paint();save();}
    rz.addEventListener("pointermove",move);rz.addEventListener("pointerup",end);rz.addEventListener("pointercancel",end);
  });
  rz.addEventListener("dblclick",function(){set(false,DEF);save();});
  rz.addEventListener("keydown",function(e){
    var d=e.key==="ArrowRight"?10:e.key==="ArrowLeft"?-10:0;
    if(d){e.preventDefault();if(closed()){if(d>0)set(false,MIN);}else if(width()+d<MIN)set(true);else set(false,width()+d);save();}
    else if(e.key==="Home"||e.key==="End"){e.preventDefault();set(e.key==="Home",e.key==="End"?MAX:null);save();}
    else if(e.key==="Enter"){e.preventDefault();set(!closed());save();}
  });
  window.addEventListener("storage",function(e){if(e.key!==SIDE_NS+KEY||!e.newValue)return;try{var v=JSON.parse(e.newValue);set(v.closed===true,v.w);}catch(x){}});
  paint();
})();
})();
(function(){var el=document.getElementById("side-email"),st=document.getElementById("auth-status");
function upd(){var t=st?st.textContent:"";el.textContent=t&&t!=="未登入"?t:"";}
upd();if(st&&window.MutationObserver)new MutationObserver(upd).observe(st,{childList:true,characterData:true,subtree:true});})();
(function(){
  /* AUTH-001：管理員 UI 只能在 Firebase Auth 回呼確認身分後揭示。
     authResolved 區分「尚未解析」（一律隱藏）與「已解析為登出」（同樣隱藏），
     本機快取 shuaguai.authEmail.v1 只供預填 Email 文字，不得用於判斷管理員。
     側欄連結例外（宇澤 2026-12-24）：Auth 確認過是管理員就記在 adminMenu.v1，下次換頁先顯示連結（theme-init.js 加 admin-hint），
     結果回來不是管理員就立刻收起並清掉記號；管理員頁內容 #admin-main 仍只看 Auth。 */
  var MENU="shuaguai.adminMenu.v1";
  function remember(on){document.documentElement.classList.remove("admin-hint");
    try{if(on)localStorage.setItem(MENU,"1");else localStorage.removeItem(MENU);}catch(e){}}
  var authResolved=false;
  function apply(user){
    var isOwner=!!(authResolved&&user&&user.email==='jerry10655156@gmail.com');
    document.querySelectorAll('.admin-only').forEach(function(el){el.hidden=!isOwner;});
    if(authResolved)remember(isOwner);
    var gate=document.getElementById('admin-gate');
    if(gate)gate.hidden=isOwner;
    var main=document.getElementById('admin-main');
    if(main)main.hidden=!isOwner;
    /* 登入過測試版的玩家也看得到「前往測試版」，由 data-import.js 判斷 */
    if(authResolved){window.__sideAuthReady=true;if(window.__dataImport)window.__dataImport.authReady();}
  }
  function init(){
    if(!window.firebase||!firebase.apps.length){setTimeout(init,400);return;}
    firebase.auth().onAuthStateChanged(function(user){authResolved=true;apply(user);});
  }
  apply(null);init();
})();

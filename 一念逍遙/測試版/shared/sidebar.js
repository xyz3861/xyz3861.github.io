/* 側邊導覽開合 / 手機版側欄 Email / 管理員入口顯示 */
(function(){var b=document.getElementById("btn-menu"),s=document.getElementById("sidebar"),d=document.getElementById("side-backdrop");
function isMobile(){return window.innerWidth<900;}
function setOpen(open){s.classList.toggle("open",open);d.classList.toggle("show",open);b.setAttribute("aria-expanded",open?"true":"false");}
function close(){setOpen(false);}
try{if(__store.getItem("shuaguai.sidebar.v1")==="collapsed")document.body.classList.add("side-collapsed");}catch(e){}
b.setAttribute("aria-expanded","false");b.setAttribute("aria-controls","sidebar");
b.addEventListener("click",function(){
  if(!isMobile()){document.body.classList.remove("side-collapsed");try{__store.setItem("shuaguai.sidebar.v1","open");}catch(e){}}
  else setOpen(!s.classList.contains("open"));
});
var cb=document.getElementById("btn-collapse");
if(cb)cb.addEventListener("click",function(){document.body.classList.add("side-collapsed");try{__store.setItem("shuaguai.sidebar.v1","collapsed");}catch(e){}});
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
document.addEventListener("touchstart",function(e){
  if(!isMobile()||e.touches.length!==1||document.body.classList.contains("pr-open")){drag=null;return;}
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
})();
(function(){var el=document.getElementById("side-email"),st=document.getElementById("auth-status");
function upd(){var t=st?st.textContent:"";el.textContent=t&&t!=="未登入"?t:"";}
upd();if(st&&window.MutationObserver)new MutationObserver(upd).observe(st,{childList:true,characterData:true,subtree:true});})();
(function(){
  function apply(user){
    var cached='';try{cached=__store.getItem('shuaguai.authEmail.v1')||'';}catch(e){} var isOwner=!!((user&&user.email==='jerry10655156@gmail.com')||(!user&&cached==='jerry10655156@gmail.com'));
    document.querySelectorAll('.admin-only').forEach(function(el){el.hidden=!isOwner;});
    var gate=document.getElementById('admin-gate');
    if(gate)gate.hidden=isOwner;
    var main=document.getElementById('admin-main');
    if(main)main.hidden=!isOwner;
  }
  function init(){
    if(!window.firebase||!firebase.apps.length){setTimeout(init,400);return;}
    firebase.auth().onAuthStateChanged(apply);
  }
  apply(null);init();
})();

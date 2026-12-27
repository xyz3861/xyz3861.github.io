/* 側邊導覽開合 / 手機版側欄 Email / 管理員入口顯示。
   v39（B-001/B-002/B-032/B-007）：測試版「返回正式版 ↗」固定於四計算機之後、
   管理員區之前、分隔線區隔、全使用者可見（移除管理員區重複入口）；
   管理員側欄 公告設定→問題回報管理（data-order-id 供 menu-order 同步排序）；
   Esc 逐層最底層（下拉→彈窗→手機側欄，每次一層）。
   各頁側欄 HTML 靜態已同序；本檔 DOM 轉換為冪等保底（舊頁面快取/未更新頁面亦正確）。 */
(function(){
"use strict";
/* 純函式（Node 回歸測試）：prefix 為本頁回到測試版根目錄的相對路徑（"" / "../" / "../../"） */
function formalHref(prefix){return (prefix||"")+"../";}
function adminHrefs(prefix){prefix=prefix||"";return{
  announcement:prefix+"管理員/公告設定/",
  feedback:prefix+"管理員/接收的回饋/"};}
var CALC_IDS=[["刷怪計算機","shuaguai"],["萬妖果計算機","wanyaoguo"],["星痕計算機","xinghen"],["寵物計算機","chongwu"],["裝備計算機","zhuangbei"],["禮包計算機","libao"]];
function calcIdOfHref(href){var h=decodeURIComponent(String(href||""));for(var i=0;i<CALC_IDS.length;i++)if(h.indexOf(CALC_IDS[i][0])>=0)return CALC_IDS[i][1];return null;}
var api={formalHref:formalHref,adminHrefs:adminHrefs,calcIdOfHref:calcIdOfHref};
if(typeof module!=="undefined"&&module.exports){module.exports=api;return;}
if(typeof document==="undefined")return;
window.__sidebar=api;

/* 全域 Esc 逐層管理（與 custom-select.js 相同冪等實作，任一先載入皆可） */
function ensureEscLayers(){
  if(window.__escLayers&&window.__escLayers.__installed)return window.__escLayers;
  var layers=(window.__escLayers&&window.__escLayers.layers)||[];
  function pick(){var best=null;layers.forEach(function(l){if(l&&typeof l.isOpen==="function"&&l.isOpen()&&(!best||(Number(l.priority)||0)>(Number(best.priority)||0)))best=l;});return best;}
  var mgr={__installed:true,layers:layers,PRIORITY:{drag:40,dropdown:30,modal:20,sidebar:10},
    register:function(name,priority,isOpen,close){mgr.unregister(name);layers.push({name:name,priority:priority,isOpen:isOpen,close:close});return mgr;},
    unregister:function(name){for(var i=layers.length-1;i>=0;i--)if(layers[i].name===name)layers.splice(i,1);return mgr;},
    handle:function(e){
      var top=pick();
      if(top&&(Number(top.priority)||0)>20){e.preventDefault();e.stopPropagation();top.close();return true;}
      var modalEl=document.querySelector("[data-esc-modal]:not([hidden])");
      if(modalEl){e.preventDefault();e.stopPropagation();var sel=modalEl.getAttribute("data-esc-close");var btn=sel?modalEl.querySelector(sel):null;
        if(btn)btn.click();else if(top&&(Number(top.priority)||0)===20)top.close();else modalEl.hidden=true;return true;}
      if(top&&(Number(top.priority)||0)===20){e.preventDefault();e.stopPropagation();top.close();return true;}
      var pr=document.getElementById("pr-panel");
      if(pr&&!pr.hidden)return true; /* 問題回報自有 Esc，讓行不連帶關側欄 */
      if(top){e.preventDefault();e.stopPropagation();top.close();return true;}
      return false;}};
  window.__escLayers=mgr;
  document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!e.isComposing)mgr.handle(e);},true);
  return mgr;
}
var esc=ensureEscLayers();

var s=document.getElementById("sidebar");
if(!s)return;
if(!document.getElementById("sidebar-v39-style")){
  var st=document.createElement("style");st.id="sidebar-v39-style";
  st.textContent=".sidebar{overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin}.sidebar::-webkit-scrollbar{width:6px}.sidebar::-webkit-scrollbar-thumb{background:var(--line);border-radius:999px}.sidebar>*{flex-shrink:0}"+".sidebar .side-sep{border-top:1px solid var(--line);margin:8px 10px 4px}"+
    ".sidebar a.return-formal{font-size:.9rem;color:var(--muted)}"+
    ".sidebar a.return-formal:hover{color:var(--accent)}";
  (document.head||document.documentElement).appendChild(st);
}
/* 由「目錄」連結推導回測試版根目錄的 prefix；找不到時以路徑深度估計 */
function pagePrefix(){
  var links=s.querySelectorAll("a");
  for(var i=0;i<links.length;i++){
    if(links[i].textContent.trim()==="目錄"){
      var h=links[i].getAttribute("href")||"";
      if(/^(\.\.\/)*$/.test(h))return h;
    }
  }
  return "";
}
function transform(){
  var prefix=pagePrefix();
  var hrefs=adminHrefs(prefix);
  var links=Array.prototype.slice.call(s.querySelectorAll("a"));
  function byText(t){return links.filter(function(a){return a.textContent.trim()===t;});}
  /* 計算機連結標記 data-order-id（menu-order 同步用） */
  var calcLinks=[];
  links.forEach(function(a){
    var id=calcIdOfHref(a.getAttribute("href"));
    if(id&&a.classList.contains("sub")){a.setAttribute("data-order-id",id);calcLinks.push(a);}
  });
  /* 管理員兩項：確保存在、標記、固定序 */
  var adminHead=byText("管理員")[0]||null;
  var defs=[["announcement","公告設定"],["feedback","問題回報管理"]];
  var adminLinks=defs.map(function(d){
    var a=s.querySelector('a[data-order-id="'+d[0]+'"]')||byText(d[1])[0];
    if(!a){a=document.createElement("a");a.textContent=d[1];}
    a.setAttribute("href",hrefs[d[0]]);
    a.setAttribute("data-order-id",d[0]);
    a.classList.add("sub","admin-only");
    a.removeAttribute("target");a.removeAttribute("rel");
    return a;
  });
  /* 返回正式版：恰一處、全員可見、另開分頁 */
  var rets=byText("返回正式版 ↗").concat(byText("返回正式版"));
  var ret=rets[0];
  rets.slice(1).forEach(function(a){a.remove();});
  if(!ret){ret=document.createElement("a");}
  ret.textContent="返回正式版 ↗";
  ret.setAttribute("href",formalHref(prefix));
  ret.setAttribute("target","_blank");ret.setAttribute("rel","noopener");
  ret.classList.remove("admin-only");ret.classList.add("sub","return-formal");
  ret.removeAttribute("hidden");ret.removeAttribute("data-order-id");
  var sep=s.querySelector(".side-sep");
  if(!sep){sep=document.createElement("div");sep.className="side-sep";sep.setAttribute("aria-hidden","true");}
  /* 定位：四計算機（DOM 現序最後一項）之後、管理員區之前 */
  var anchor=adminHead;
  if(!anchor){var em=document.getElementById("side-email");anchor=em;}
  if(anchor){s.insertBefore(sep,anchor);s.insertBefore(ret,anchor);}
  else{s.appendChild(sep);s.appendChild(ret);}
  /* 管理員連結固定順序，接在管理員標題之後（不提供排序） */
  var prev=adminHead,mail=document.getElementById("side-email");
  adminLinks.forEach(function(a){s.insertBefore(a,prev?prev.nextSibling:mail);if(prev)prev=a;});
  return ret;
}
transform();

var b=document.getElementById("btn-menu"),s=document.getElementById("sidebar"),d=document.getElementById("side-backdrop");
function isMobile(){return window.innerWidth<900;}
function setOpen(open){s.classList.toggle("open",open);d.classList.toggle("show",open);b.setAttribute("aria-expanded",open?"true":"false");}
function close(){setOpen(false);}
/* 忽略舊 shuaguai.sidebar.v1 收合值（不讀不寫）；v5.5.0 起電腦版可收合調寬，狀態存 shuaguai.sideLayout.v1 */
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
  drag={id:t.identifier,x0:t.clientX,y0:t.clientY,x:t.clientX,y:t.clientY,open:open,locked:false,vertical:false,scrollEl:(open&&s.contains(e.target))?s:null,scrollTop0:s.scrollTop,w:s.offsetWidth||220,pts:[{x:t.clientX,t:Date.now()}]};
},{passive:true});
document.addEventListener("touchmove",function(e){
  if(!drag)return;
  var t=null;for(var i=0;i<e.touches.length;i++)if(e.touches[i].identifier===drag.id)t=e.touches[i];
  if(!t)return;
  var dx=t.clientX-drag.x0,dy=t.clientY-drag.y0;drag.x=t.clientX;drag.y=t.clientY;
  drag.pts.push({x:t.clientX,t:Date.now()});
  if(drag.vertical){
    /* 垂直鎖定：touch-action:pan-y 原生捲動為主；僅在原生 scrollTop
       落後手勢應達位置時補足（不重複加總、不跳動），確保動畫/並行
       負載下側欄仍實際捲動。preventDefault 阻止頁面連帶捲動。 */
    if(drag.scrollEl){
      e.preventDefault();
      var want=drag.scrollTop0+(drag.y0-t.clientY);
      var max=drag.scrollEl.scrollHeight-drag.scrollEl.clientHeight;
      want=Math.max(0,Math.min(want,max));
      if((want>drag.scrollEl.scrollTop&&dy<0)||(want<drag.scrollEl.scrollTop&&dy>0))drag.scrollEl.scrollTop=want;
    }
    return;
  }
  if(!drag.locked){
    var ax=Math.abs(dx),ay=Math.abs(dy);
    if(ax<10&&ay<10)return;
    /* 方向判斷：垂直明顯占優鎖定捲動；水平明顯占優才接管開合；
       對角線尚不明確時等待後續移動，避免捲動與左滑互相誤判。 */
    if(ay>=10&&ay>ax*1.2){
      if(drag.scrollEl){drag.vertical=true;
        e.preventDefault();
        var want0=Math.max(0,Math.min(drag.scrollTop0+(drag.y0-t.clientY),drag.scrollEl.scrollHeight-drag.scrollEl.clientHeight));
        if((want0>drag.scrollEl.scrollTop&&dy<0)||(want0<drag.scrollEl.scrollTop&&dy>0))drag.scrollEl.scrollTop=want0;
      }else drag=null;
      return;
    }
    if(ax<10||ax<=ay*1.2)return;
    if((drag.open&&dx>0)||(!drag.open&&dx<0)){drag=null;return;}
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

var SIDE_NS="test:"; /* 本站 localStorage 前綴（只給 storage 事件比對） */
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

/* Esc 最底層：僅手機側欄開啟時關閉，焦點回選單鈕 */
esc.register("sidebar",10,
  function(){return isMobile()&&s.classList.contains("open");},
  function(){close();if(b)b.focus();});
})();
if(typeof document!=="undefined"){
(function(){var el=document.getElementById("side-email"),st=document.getElementById("auth-status");
function upd(){var t=st?st.textContent:"";el.textContent=t&&t!=="未登入"?t:"";}
upd();if(st&&window.MutationObserver)new MutationObserver(upd).observe(st,{childList:true,characterData:true,subtree:true});})();
(function(){
  /* AUTH-001：管理員 UI 只能在 Firebase Auth 回呼確認身分後揭示。
     authResolved 區分「尚未解析」（一律隱藏）與「已解析為登出」（同樣隱藏），
     本機快取 shuaguai.authEmail.v1 只供預填 Email 文字，不得用於判斷管理員。
     側欄連結例外（宇澤 2026-12-24）：Auth 確認過是管理員就記在 adminMenu.v1，下次換頁先顯示連結（theme-init.js 加 admin-hint），
     結果回來不是管理員就立刻收起並清掉記號；管理員頁內容 #admin-main 仍只看 Auth。 */
  var MENU="test:shuaguai.adminMenu.v1";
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
  }
  function init(){
    if(!window.firebase||!firebase.apps.length){setTimeout(init,400);return;}
    firebase.auth().onAuthStateChanged(function(user){authResolved=true;apply(user);});
  }
  apply(null);init();
})();
}

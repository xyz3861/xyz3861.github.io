(function(){'use strict';var TYPES=['計算結果錯誤','資料或數值錯誤','儲存或同步異常','畫面或操作問題','帳號或登入問題','功能建議','其他問題'],LEGACY_TYPE_MAP={'登入問題':'帳號或登入問題'};
function parse(t){var m=/^\[問題回報\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^\]]*)\]\n?([\s\S]*)$/.exec(t||'');return m?{type:LEGACY_TYPE_MAP[m[1]]||m[1],page:m[2],version:m[3],browser:m[4],device:m[5],time:m[6],body:m[7]}:{type:'其他問題',page:'',body:t||''};}
window.__problemReport={types:TYPES,legacyTypeMap:LEGACY_TYPE_MAP,parse:parse,encode:function(type,body){var ua=navigator.userAgent,browser=/Firefox/.test(ua)?'Firefox':/Edg/.test(ua)?'Edge':/Chrome/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'其他',device=/Mobi|Android|iPhone/.test(ua)?'手機':/iPad|Tablet/.test(ua)?'平板':'電腦';return '[問題回報|'+type+'|'+decodeURIComponent(location.pathname)+'|'+(window.__TEST_VERSION||'test')+'|'+browser+'|'+device+'|'+new Date().toISOString()+']\n'+body;}};
var style=document.createElement('style');style.textContent='body{padding-bottom:calc(76px + env(safe-area-inset-bottom,0px))}#pr-btn{position:fixed;right:var(--float-right,calc(12px + env(safe-area-inset-right,0px)));bottom:var(--float-bottom,calc(12px + env(safe-area-inset-bottom,0px)));z-index:70;height:var(--float-btn-h,40px);min-height:var(--float-btn-h,40px);max-height:var(--float-btn-h,40px);box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid var(--line);background:var(--surface);color:var(--accent);border-radius:999px;padding:0 13px;font:inherit;font-weight:700;line-height:1;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.18)}#pr-overlay{position:fixed;inset:0;z-index:65;background:transparent}#pr-overlay[hidden]{display:none}#pr-badge{display:none;background:#8a1810;color:#fff;border-radius:999px;padding:0 6px;font-size:.75rem;line-height:1.5}#pr-panel{position:fixed;right:var(--float-right,calc(12px + env(safe-area-inset-right,0px)));bottom:calc(var(--float-bottom,calc(12px + env(safe-area-inset-bottom,0px))) + var(--float-btn-h,40px) + var(--float-gap,12px));z-index:70;width:min(360px,calc(100vw - 24px));max-height:min(78dvh,640px);overflow:auto;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:14px;box-sizing:border-box}#pr-panel textarea{width:100%;box-sizing:border-box;margin:6px 0;background:var(--input-bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px;font:inherit}#pr-panel .pr-select{margin:6px 0}#pr-panel button{border:1px solid var(--line);background:var(--surface-2);color:var(--accent);border-radius:10px;padding:8px 14px;font-weight:700;cursor:pointer;min-height:2.5rem}#pr-panel button:disabled{opacity:.72;cursor:not-allowed}.pr-my{border-top:1px solid var(--line);margin-top:12px;padding-top:10px}.pr-my h4{margin:0 0 6px}.pr-my-item{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-top:8px;background:var(--surface-2);overflow-wrap:anywhere}.pr-my-meta{font-size:.8rem;color:var(--muted);line-height:1.5}.pr-unread{color:#8a1810;font-weight:900}.pr-my-reply{margin-top:6px;padding:6px 8px;border-left:3px solid var(--accent);white-space:pre-wrap}@media(max-width:719px){#pr-btn{padding:0 11px;font-size:.9rem}body:has(.jump-btn){padding-bottom:calc(128px + env(safe-area-inset-bottom,0px))}body:has(.jump-btn) #pr-panel{bottom:calc(var(--float-bottom,calc(12px + env(safe-area-inset-bottom,0px))) + (var(--float-btn-h,40px) + var(--float-gap,12px)) * 2);max-height:min(68dvh,640px)}}#pr-btn .pr-warn{color:#B91C1C}.pr-conv{margin-top:8px;border-top:1px dashed var(--line);padding-top:8px}.pr-conv-msg{margin:6px 0;padding:6px 8px;border-radius:8px;background:var(--surface);white-space:pre-wrap;overflow-wrap:anywhere}.pr-conv-msg.admin{border-left:3px solid var(--accent)}.pr-conv-who{font-size:.78rem;color:var(--muted);margin-bottom:2px}.pr-conv-note{font-size:.85rem;color:var(--muted);margin:6px 0}.pr-conv textarea{width:100%;box-sizing:border-box}html[data-theme="dark"] #pr-btn .pr-warn{color:#F87171}@media(max-height:480px){#pr-panel{top:calc(8px + env(safe-area-inset-top,0px));max-height:none}}@media(prefers-color-scheme:dark){html:not([data-theme]) #pr-btn .pr-warn{color:#F87171}}.pr-tabs{display:flex;gap:8px;margin:0 0 10px}.pr-tabs [role=tab]{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px}.pr-tabs [role=tab][aria-selected=true]{background:var(--accent);color:var(--accent-ink,#fff);border-color:var(--accent)}#pr-tab-badge{display:none;background:#8a1810;color:#fff;border-radius:999px;padding:0 6px;font-size:.75rem;line-height:1.5}#pr-pane-new[hidden],#pr-pane-my[hidden]{display:none}.pr-my{border-top:none;margin-top:0;padding-top:0}';document.head.appendChild(style);
var btn=document.createElement('button');btn.id='pr-btn';btn.type='button';btn.innerHTML='<span class="pr-warn" aria-hidden="true">⚠︎</span> 問題回報<span id="pr-badge"></span>';btn.setAttribute('aria-label','問題回報');btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','pr-panel');
var panel=document.createElement('div');panel.id='pr-panel';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','問題回報面板');
panel.innerHTML='<h3 style="margin:0 0 8px">問題回報</h3>'
+'<div class="pr-tabs" role="tablist" aria-label="問題回報分頁"><button id="pr-tab-new" type="button" role="tab" aria-selected="true" aria-controls="pr-pane-new">新增回報</button><button id="pr-tab-my" type="button" role="tab" aria-selected="false" aria-controls="pr-pane-my" tabindex="-1">我的回報<span id="pr-tab-badge"></span></button></div>'
+'<section id="pr-pane-new" role="tabpanel" aria-labelledby="pr-tab-new"><label>問題類型<span class="pr-type-wrap"><select id="pr-type" class="pr-select" required aria-label="問題類型" aria-haspopup="listbox" aria-expanded="false" aria-controls="pr-type-list"></select><span id="pr-type-list" class="pr-listbox" role="listbox" aria-label="問題類型" hidden></span></span></label><textarea id="pr-text" rows="4" maxlength="700" placeholder="請描述問題（不會附帶方案內容）"></textarea><div style="display:flex;gap:8px;justify-content:flex-end"><button id="pr-cancel" type="button">取消</button><button id="pr-send" type="button">送出</button></div><p id="pr-note" class="hint" role="status"></p></section>'
+'<section id="pr-pane-my" class="pr-my" role="tabpanel" aria-labelledby="pr-tab-my" aria-label="我的問題回報" hidden><div id="pr-my-list">登入後可查看自己的回報。</div></section>';
var overlay=document.createElement('div');overlay.id='pr-overlay';overlay.hidden=true;overlay.setAttribute('aria-hidden','true');document.body.appendChild(overlay);document.body.appendChild(btn);document.body.appendChild(panel);
var sel=panel.querySelector('#pr-type');var ph=document.createElement('option');ph.value='';ph.textContent='請選擇問題類型';ph.selected=true;sel.appendChild(ph);TYPES.forEach(function(t){var o=document.createElement('option');o.value=t;o.textContent=t;sel.appendChild(o);});sel.value='';

// v37 問題類型共用下拉展開：原生 select 保留值/焦點/表單語意，展開清單改共用樣式 listbox
// 「請選擇問題類型」僅提示（disabled，不可選）；七分類不變；未選 sel.value='' 不可送出
var ddList=panel.querySelector('#pr-type-list'),ddOpen=false,ddActive=-1,prTab='new',mySeenThisOpen=false;
function ddPaint(){
  Array.prototype.forEach.call(ddList.children,function(el,i){
    var idx=i-1; // 第 0 個為提示
    el.classList.toggle('active',idx===ddActive);
    if(idx>=0)el.setAttribute('aria-selected',TYPES[idx]===sel.value?'true':'false');
  });
  if(ddOpen&&ddActive>=0)sel.setAttribute('aria-activedescendant','pr-type-opt-'+ddActive);
  else sel.removeAttribute('aria-activedescendant');
  var act=ddList.children[ddActive+1];
  if(ddOpen&&act&&act.scrollIntoView)act.scrollIntoView({block:'nearest'});
}
function ddFit(){
  var r=sel.getBoundingClientRect(),pr=panel.getBoundingClientRect();
  var below=pr.bottom-r.bottom-14,above=r.top-pr.top-14;
  var up=below<170&&above>below;
  ddList.classList.toggle('up',up);
  ddList.style.maxHeight=Math.max(96,Math.min(320,up?above:below))+'px';
}
function openDropdown(idx){
  if(sel.disabled)return;
  ddOpen=true;ddList.hidden=false;sel.setAttribute('aria-expanded','true');
  ddActive=(typeof idx==='number')?idx:Math.max(0,TYPES.indexOf(sel.value));
  ddFit();ddPaint();
}
function closeDropdown(){ddOpen=false;ddList.hidden=true;sel.setAttribute('aria-expanded','false');sel.removeAttribute('aria-activedescendant');}
function chooseType(i){sel.value=TYPES[i];sel.dispatchEvent(new Event('change',{bubbles:true}));closeDropdown();sel.focus();}
(function buildDropdown(){
  var phEl=document.createElement('span');phEl.className='pr-option disabled';phEl.setAttribute('role','option');phEl.setAttribute('aria-disabled','true');phEl.setAttribute('aria-selected','false');phEl.textContent='請選擇問題類型';ddList.appendChild(phEl);
  TYPES.forEach(function(t,i){
    var o=document.createElement('span');o.className='pr-option';o.id='pr-type-opt-'+i;o.setAttribute('role','option');o.setAttribute('aria-selected','false');o.textContent=t;
    o.addEventListener('mouseenter',function(){ddActive=i;ddPaint();});
    o.addEventListener('mousedown',function(e){e.preventDefault();});
    o.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();chooseType(i);});
    ddList.appendChild(o);
  });
})();
sel.addEventListener('mousedown',function(e){if(sel.disabled)return;e.preventDefault();sel.focus();if(ddOpen)closeDropdown();else openDropdown();});
sel.addEventListener('click',function(e){e.preventDefault();});
sel.addEventListener('keydown',function(e){
  if(sel.disabled)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    var d=e.key==='ArrowDown'?1:-1;
    if(!ddOpen)openDropdown(Math.max(0,TYPES.indexOf(sel.value)));
    else{ddActive=(ddActive+d+TYPES.length)%TYPES.length;ddPaint();}
  }else if(e.key==='Enter'||e.key===' '){
    e.preventDefault();
    if(!ddOpen)openDropdown();else if(ddActive>=0)chooseType(ddActive);
  }else if(ddOpen&&e.key==='Home'){e.preventDefault();ddActive=0;ddPaint();}
  else if(ddOpen&&e.key==='End'){e.preventDefault();ddActive=TYPES.length-1;ddPaint();}
  else if(ddOpen&&e.key==='Tab'){closeDropdown();}
  else if(e.key&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    var start=ddOpen?ddActive+1:0,found=-1;
    for(var i=0;i<TYPES.length;i++){var j=(start+i)%TYPES.length;if(TYPES[j].charAt(0)===e.key){found=j;break;}}
    if(found>=0){e.preventDefault();if(ddOpen){ddActive=found;ddPaint();}else chooseType(found);}
  }
});
panel.addEventListener('click',function(e){
  if(ddOpen&&!e.target.closest('.pr-type-wrap')&&!e.target.closest('#pr-send'))closeDropdown();
});
window.addEventListener('resize',function(){if(ddOpen)ddFit();});
// v37 新增回報／我的回報分頁：預設新增；切換保留草稿（表單 DOM 不重建、對話草稿依 UID+reportId 隔離）
function setTab(name){
  var curTa=panel.querySelector('.pr-conv-text');
  if(curTa&&curTa.dataset.reportId)convDrafts[(curTa.dataset.uid||'')+':'+curTa.dataset.reportId]=curTa.value;
  prTab=name;
  var isNew=name==='new';
  panel.querySelector('#pr-pane-new').hidden=!isNew;
  panel.querySelector('#pr-pane-my').hidden=isNew;
  var tn=panel.querySelector('#pr-tab-new'),tm=panel.querySelector('#pr-tab-my');
  tn.setAttribute('aria-selected',isNew?'true':'false');tn.tabIndex=isNew?0:-1;
  tm.setAttribute('aria-selected',isNew?'false':'true');tm.tabIndex=isNew?-1:0;
  if(isNew)closeDropdown();
  if(!isNew&&!panel.hidden){
    if(!mySeenThisOpen){mySortSeen=null;mySeenThisOpen=true;}
    renderMy();markSeen();updateBadge();markConvRead();
  }
}
panel.querySelector('#pr-tab-new').addEventListener('click',function(){setTab('new');});
panel.querySelector('#pr-tab-my').addEventListener('click',function(){setTab('my');});
panel.querySelector('.pr-tabs').addEventListener('keydown',function(e){
  if(['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key)<0)return;
  e.preventDefault();
  var name=(e.key==='Home')?'new':(e.key==='End')?'my':(prTab==='new'?'my':'new');
  setTab(name);panel.querySelector(name==='new'?'#pr-tab-new':'#pr-tab-my').focus();
});

// 我的問題回報：僅查 email==本人 主文件；絕不讀 admin/private，舊 adminNote 不顯示
// v34 雙向對話：展開才訂閱該筆 messages（同時一筆）；雲端未讀計數優先，舊文件 fallback localStorage 已讀
// 線上 Rules 尚未部署雙向對話時優雅降級：新回報 fallback 舊三欄位、對話送訊息顯示尚未啟用且保留草稿
var myUnsub=null,myUnsub2=null,myUid=null,myItems=[],myShown=20,mySortSeen=null,myLoaded=false,myError='';
var conv={id:null,unsub:null,msgs:[],older:[],hasMore:false,error:'',readsSeq:null,marking:false};
var convDrafts={},convNotes={},convSending={},clearedStatus={};
function dkey(id){return (myUid||'')+':'+id;}
var preservedTa=null,preservedFocus=false,preservedSel=null,pendingFocusTa=null;
function convPendKey(uid,id){return 'test:problemReport.convPending.v1:'+uid+':'+id;}
function loadConvPend(uid,id,text){try{var x=JSON.parse(localStorage.getItem(convPendKey(uid,id))||'null');if(x&&x.text===text&&x.clientId)return x;}catch(e){}return null;}
function saveConvPend(uid,id,x){try{localStorage.setItem(convPendKey(uid,id),JSON.stringify(x));}catch(e){}}
function clearConvPend(uid,id){try{localStorage.removeItem(convPendKey(uid,id));}catch(e){}}
function seenKey(uid){return 'test:problemReport.seen.v2:'+uid;}
function getSeenMap(uid){try{var x=JSON.parse(localStorage.getItem(seenKey(uid))||'null');if(x&&typeof x==='object')return x;var old=Number(localStorage.getItem('test:problemReport.seen.v1:'+uid))||0;return old?{'__baseline':old}:{};}catch(e){return {};}}
function tsMs(v){if(typeof v==='number')return v;if(v&&typeof v.toMillis==='function')return v.toMillis();if(v&&typeof v.seconds==='number')return v.seconds*1000+Math.floor((v.nanoseconds||0)/1e6);return 0;}
function updAt(d){return Math.max(d.replyAt||0,d.handledAt||0,tsMs(d.lastMessageAt),tsMs(d.lastStatusAt));}
function sortKey(d){return Math.max(tsMs(d.sortAt),tsMs(d.lastMessageAt),tsMs(d.lastStatusAt),d.replyAt||0,d.handledAt||0,d.createdAt||0);}
function clampUnread(v,d){var n=Math.floor(Number(v)||0);if(n<0)n=0;var seq=Math.floor(Number(d&&d.messageSeq)||0);if(seq>0&&n>seq)n=seq;return n;}
function hasCloud(d){return ('userUnreadCount' in d)||('userStatusUnread' in d);}
function cloudUnread(d){return clampUnread(d.userUnreadCount,d)+(d.userStatusUnread?1:0);}
function isUnread(d,seen){if(hasCloud(d))return cloudUnread(d)>0;var u=updAt(d);return u>0&&u>Math.max(seen[d.id]||0,seen.__baseline||0);}
function sortedMy(seen){return myItems.slice().sort(function(a,b){var ua=isUnread(a,seen)?1:0,ub=isUnread(b,seen)?1:0;if(ua!==ub)return ub-ua;return sortKey(b)-sortKey(a);});}
function findItem(id){for(var i=0;i<myItems.length;i++)if(myItems[i].id===id)return myItems[i];return null;}
function resetBadge(){var badge=btn.querySelector('#pr-badge');badge.textContent='';badge.style.display='none';btn.setAttribute('aria-label','問題回報');var tb=panel.querySelector('#pr-tab-badge');if(tb){tb.textContent='';tb.style.display='none';}var tm=panel.querySelector('#pr-tab-my');if(tm)tm.removeAttribute('aria-label');}
// 徽章：雲端計數文件以 userUnreadCount+狀態提醒為準（跨裝置）；舊文件以本機已讀計 1
function updateBadge(){if(!myUid){resetBadge();return;}var seen=getSeenMap(myUid),unread=0;myItems.forEach(function(d){unread+=hasCloud(d)?cloudUnread(d):(isUnread(d,seen)?1:0);});var badge=btn.querySelector('#pr-badge');badge.textContent=unread?String(unread):'';badge.style.display=unread?'inline-block':'none';btn.setAttribute('aria-label','問題回報'+(unread?'，'+unread+' 則未讀更新':''));var tb=panel.querySelector('#pr-tab-badge');tb.textContent=unread?String(unread):'';tb.style.display=unread?'inline-block':'none';panel.querySelector('#pr-tab-my').setAttribute('aria-label','我的回報'+(unread?'，'+unread+' 則未讀更新':''));}
function serverTs(){return firebase.firestore.FieldValue.serverTimestamp();}
function fmtTime(ms){return ms?new Date(ms).toLocaleString('zh-TW'):'';}
function convEntry(who,ms,text,role){var e=document.createElement('div');e.className='pr-conv-msg'+(role==='admin'?' admin':'');var w=document.createElement('div');w.className='pr-conv-who';w.textContent=who+(ms?'・'+fmtTime(ms):'');var b=document.createElement('div');b.textContent=text||'';e.appendChild(w);e.appendChild(b);return e;}
function renderConv(item,box){
  var d=item,parsed=parse(d.text);
  var wrap=document.createElement('div');wrap.className='pr-conv';
  // 歷史合併：原始回報 + 舊 reply + messages（依 seq）；舊資料不遷移、不覆寫
  wrap.appendChild(convEntry('使用者',d.createdAt,parsed.body||'','user'));
  if(d.reply)wrap.appendChild(convEntry('管理員',d.replyAt||0,d.reply,'admin'));
  if(conv.hasMore){var earlier=document.createElement('button');earlier.type='button';earlier.className='pr-conv-earlier';earlier.textContent='顯示更早訊息';earlier.onclick=function(){loadEarlier(d.id);};wrap.appendChild(earlier);}
  conv.older.concat(conv.msgs).forEach(function(m){wrap.appendChild(convEntry(m.role==='admin'?'管理員':'使用者',tsMs(m.createdAt),m.text,m.role));});
  if(conv.error){var er=document.createElement('p');er.className='pr-conv-note';er.setAttribute('role','status');er.textContent=conv.error;wrap.appendChild(er);}
  var status=d.status||'待處理';
  if(status==='已修復'||status==='已結案'){var hint=document.createElement('p');hint.className='pr-conv-note';hint.textContent=d.reopenRequested?'已申請重新開啟，等待管理員處理。':'此回報'+status+'，仍可送出訊息申請重新開啟。';wrap.appendChild(hint);}
  var ta,k=dkey(d.id);
  if(preservedTa&&preservedTa.dataset.reportId===d.id&&preservedTa.dataset.uid===(myUid||'')){ta=preservedTa;preservedTa=null;convDrafts[k]=ta.value;if(preservedFocus)pendingFocusTa=ta;}
  else{ta=document.createElement('textarea');ta.className='pr-conv-text';ta.rows=2;ta.maxLength=1000;ta.placeholder='回覆管理員…';ta.setAttribute('aria-label','回覆管理員');ta.dataset.reportId=d.id;ta.dataset.uid=myUid||'';ta.value=convDrafts[k]||'';
  ta.addEventListener('input',function(){convDrafts[dkey(d.id)]=ta.value;});}
  ta.disabled=!!convSending[k];
  var send=document.createElement('button');send.type='button';send.className='pr-conv-send';send.textContent='送出訊息';send.disabled=!!convSending[k];
  send.onclick=function(){convDrafts[dkey(d.id)]=ta.value;sendConv(d.id);};
  var note=document.createElement('p');note.className='pr-conv-note';note.setAttribute('role','status');note.textContent=convNotes[k]||'';
  wrap.appendChild(ta);wrap.appendChild(send);wrap.appendChild(note);
  box.appendChild(wrap);
}
/* 列表重畫會把整排按鈕換新：手指按著、選單開著、注音選字途中若剛好重畫，那一下點擊就沒了。
   這時先記下來，放開（或選完）再補畫。管理員的回報列表也用這一份。 */
function holdRender(box){
  var pressing=false,since=0,composing=null,picking=null,pending=null,rel=null,poll=null;
  function busy(){
    if(pressing&&Date.now()-since>10000)pressing=false; // 收不到放開訊號時的保險
    if(composing&&!box.contains(composing))composing=null;
    // 系統原生選單開沒開網頁看不到：從點開算起，選好、按 Esc／Tab 或點別處就結束，最多 20 秒
    if(picking&&(!box.contains(picking)||Date.now()-since>20000))picking=null;
    return pressing||!!composing||!!picking||!!box.querySelector('select[aria-expanded="true"]');
  }
  function check(){
    clearTimeout(poll);if(!pending)return;
    if(busy()){poll=setTimeout(check,150);return;}
    var fn=pending;pending=null;fn();
  }
  function press(){clearTimeout(rel);pressing=true;since=Date.now();}
  // 放開後 click 才會到：等 click 處理完再補畫；沒有 click（滑開）最多等 0.4 秒
  function release(ms){if(!pressing)return;clearTimeout(rel);rel=setTimeout(function(){pressing=false;check();},ms);}
  var was=null;
  window.addEventListener('pointerdown',function(){was=picking;picking=null;},true); // 比下面那個先執行
  box.addEventListener('pointerdown',function(e){press();if(e.target.tagName==='SELECT'&&!e.target.hasAttribute('aria-expanded')&&was!==e.target)picking=e.target;},true);
  window.addEventListener('keydown',function(e){if(picking&&(e.key==='Escape'||e.key==='Tab')){picking=null;setTimeout(check,0);}},true);
  box.addEventListener('change',function(e){if(e.target===picking){picking=null;setTimeout(check,0);}},true);
  box.addEventListener('keydown',function(e){if(e.key===' '&&e.target.tagName==='BUTTON')press();},true);
  window.addEventListener('pointerup',function(){release(400);},true);
  window.addEventListener('keyup',function(e){if(e.key===' ')release(400);},true);
  window.addEventListener('click',function(){release(0);},true);
  window.addEventListener('pointercancel',function(){release(0);},true);
  window.addEventListener('blur',function(){release(0);});
  box.addEventListener('compositionstart',function(e){composing=e.target;});
  box.addEventListener('compositionend',function(){composing=null;setTimeout(check,0);});
  return {
    // 現在不能重畫就記下 fn 並回傳 true；keep 表示已有等著的重畫時沿用原本那個
    wait:function(fn,keep){if(!busy()){pending=null;clearTimeout(poll);return false;}if(!pending||!keep)pending=fn;clearTimeout(poll);poll=setTimeout(check,150);return true;},
    clear:function(){pending=null;pressing=false;composing=picking=null;clearTimeout(poll);clearTimeout(rel);}
  };
}
window.__problemReport.holdRender=holdRender;
var myHold=null;
function renderMy(again){
  var box=panel.querySelector('#pr-my-list');
  if(!myHold)myHold=holdRender(box);
  if(!myUid)myHold.clear();
  else if(myHold.wait(again||function(){renderMy();},!again)){updateBadge();return false;}
  if(!myUid){box.textContent='登入後可查看自己的回報。';resetBadge();return;}
  if(!mySortSeen)mySortSeen=getSeenMap(myUid);
  var seen=mySortSeen,list=sortedMy(seen);
  updateBadge();
  // 快照重繪不得換掉正在輸入的對話框：保留同一節點與焦點，避免輸入遺失（v35 #58 競態）
  preservedTa=conv.id?box.querySelector('.pr-conv-text'):null;
  preservedFocus=!!(preservedTa&&document.activeElement===preservedTa);
  preservedSel=preservedTa?[preservedTa.selectionStart,preservedTa.selectionEnd]:null;
  pendingFocusTa=null;
  box.innerHTML='';
  if(!list.length){box.textContent=myError?myError:(!myLoaded?'讀取中…':'目前沒有回報紀錄。');return;}
  var shown=list.slice(0,myShown);
  shown.forEach(function(d){
    var parsed=parse(d.text),item=document.createElement('div');item.className='pr-my-item';item.setAttribute('data-report-id',d.id);
    var meta=document.createElement('div');meta.className='pr-my-meta';
    // v37 回報資訊分行：時間/類型/狀態各一行
    [['時間：'+new Date(d.createdAt).toLocaleString('zh-TW')],
     ['類型：'+parsed.type],
     ['狀態：'+(d.status||'待處理')+(d.fixVersion?'・修復版本 '+d.fixVersion:'')+(d.handledAt?'・處理 '+new Date(d.handledAt).toLocaleString('zh-TW'):'')]
    ].forEach(function(x){var line=document.createElement('span');line.className='pr-meta-line';line.textContent=x[0];meta.appendChild(line);});
    if(isUnread(d,seen)){var u=document.createElement('span');u.className='pr-meta-line pr-unread';var n=hasCloud(d)?cloudUnread(d):1;u.textContent='未讀'+(n>1?' '+n:'');meta.appendChild(u);}
    if(d.reopenRequested){var rp=document.createElement('span');rp.className='pr-meta-line pr-unread';rp.textContent='已申請重新開啟';meta.appendChild(rp);}
    var body=document.createElement('div');body.textContent=parsed.body||'';
    item.appendChild(meta);item.appendChild(body);
    if(d.reply&&conv.id!==d.id){var rpv=document.createElement('div');rpv.className='pr-my-reply';rpv.textContent='管理員回覆：'+d.reply;item.appendChild(rpv);}
    var toggle=document.createElement('button');toggle.type='button';toggle.className='pr-conv-toggle';toggle.textContent=conv.id===d.id?'收合對話':'對話';toggle.setAttribute('aria-expanded',conv.id===d.id?'true':'false');
    toggle.onclick=function(){toggleConv(d.id);};
    item.appendChild(toggle);
    if(conv.id===d.id)renderConv(d,item);
    box.appendChild(item);
  });
  if(list.length>myShown){var more=document.createElement('button');more.type='button';more.id='pr-my-more';more.textContent='顯示更多（已顯示 '+myShown+' / '+list.length+' 筆）';more.onclick=function(){myShown+=20;renderMy();markSeen();updateBadge();};box.appendChild(more);}
  // 面板開啟且狀態實際顯示後，才清除狀態提醒（綁 statusSeq，舊裝置誤清會被 Rules 拒）
  if(pendingFocusTa&&prTab==='my'&&document.contains(pendingFocusTa)){pendingFocusTa.focus();try{pendingFocusTa.setSelectionRange(preservedSel[0],preservedSel[1]);}catch(e){}}
  pendingFocusTa=null;preservedTa=null;preservedFocus=false;
  if(!panel.hidden&&prTab==='my')shown.forEach(function(d){clearStatusUnread(d);});
}
function clearStatusUnread(d){
  if(!d.userStatusUnread)return;
  var key=d.id+':'+(d.statusSeq||0);
  if(clearedStatus[key])return;
  clearedStatus[key]=true;
  firebase.firestore().collection('feedback-test').doc(d.id)
    .update({userStatusUnread:false,userStatusReadSeq:d.statusSeq||0}).catch(function(){delete clearedStatus[key];});
}
// 只標記目前實際顯示的筆數（舊文件本機已讀）
function markSeen(){if(!myUid)return;var seen=getSeenMap(myUid),list=sortedMy(mySortSeen||seen).slice(0,myShown),changed=false;list.forEach(function(d){if(hasCloud(d))return;var u=updAt(d);if(u>(seen[d.id]||0)){seen[d.id]=u;changed=true;}});if(changed)try{localStorage.setItem(seenKey(myUid),JSON.stringify(seen));}catch(e){}}
function closeConv(){if(conv.unsub){conv.unsub();conv.unsub=null;}conv.id=null;conv.msgs=[];conv.older=[];conv.hasMore=false;conv.error='';conv.readsSeq=null;conv.marking=false;}
function toggleConv(id){
  var curTa=panel.querySelector('.pr-conv-text');
  if(curTa&&curTa.dataset.reportId)convDrafts[(curTa.dataset.uid||'')+':'+curTa.dataset.reportId]=curTa.value;
  if(conv.id===id){closeConv();renderMy();return;}
  closeConv();conv.id=id;
  var ref=firebase.firestore().collection('feedback-test').doc(id);
  // 展開才訂閱：最新 50 筆（seq desc 反轉顯示）；同時只訂閱一筆
  conv.unsub=ref.collection('messages').orderBy('seq','desc').limit(51).onSnapshot(function(snap){
    if(conv.id!==id)return;
    var arr=[];snap.forEach(function(doc){var m=doc.data();m.id=doc.id;arr.push(m);});
    conv.hasMore=arr.length>50;if(conv.hasMore)arr=arr.slice(0,50);
    conv.msgs=arr.reverse();
    conv.error='';
    renderMy();markConvRead();
  },function(err){
    if(conv.id!==id)return;
    conv.error=(err&&err.code==='permission-denied')?'雙向對話尚未啟用（等待 Rules 部署）。':'讀取對話失敗，請稍後再試。';
    renderMy();
  });
  ref.collection('reads').doc('user').get().then(function(snap){
    if(conv.id!==id)return;
    conv.readsSeq=snap.exists?(snap.data().lastReadSeq||0):0;
    markConvRead();
  }).catch(function(){if(conv.id===id){conv.readsSeq=null;if(!conv.error)conv.error='已讀進度讀取失敗，未讀保留，請重新展開對話。';renderMy();}});
  renderMy();
}
function loadEarlier(id){
  if(conv.id!==id||!conv.msgs.length&&!conv.older.length)return;
  var all=conv.older.concat(conv.msgs);
  var minSeq=Math.min.apply(null,all.map(function(m){return m.seq;}));
  firebase.firestore().collection('feedback-test').doc(id).collection('messages')
    .where('seq','<',minSeq).orderBy('seq','desc').limit(51).get().then(function(snap){
      if(conv.id!==id)return;
      var arr=[];snap.forEach(function(doc){var m=doc.data();m.id=doc.id;arr.push(m);});
      conv.hasMore=arr.length>50;if(conv.hasMore)arr=arr.slice(0,50);
      conv.older=arr.reverse().concat(conv.older);
      renderMy();markConvRead();
    }).catch(function(){conv.error='讀取更早訊息失敗，請稍後再試。';renderMy();});
}
// 已讀：只推進到「自舊進度起連續實際顯示」的最大 seq；讀到最新才同批次歸零 userUnreadCount
function markConvRead(){
  if(!conv.id||panel.hidden||prTab!=='my'||!myUid||conv.readsSeq===null)return;
  var item=findItem(conv.id);if(!item)return;
  var latest=item.messageSeq||0;
  var shown={};conv.older.concat(conv.msgs).forEach(function(m){shown[m.seq]=true;});
  var cur=conv.readsSeq||0;
  while(shown[cur+1])cur++;
  if(conv.marking)return;
  if(cur<=(conv.readsSeq||0)&&!(cur>=latest&&(item.userUnreadCount||0)>0))return;
  conv.marking=true;
  var targetId=conv.id,prevSeq=conv.readsSeq||0;
  var ref=firebase.firestore().collection('feedback-test').doc(targetId);
  var batch=firebase.firestore().batch();
  batch.set(ref.collection('reads').doc('user'),{lastReadSeq:cur,updatedAt:serverTs(),uid:myUid});
  if(cur>=latest)batch.update(ref,{userUnreadCount:0});
  batch.commit().then(function(){if(conv.id===targetId)conv.readsSeq=Math.max(prevSeq,cur);}).catch(function(){
    if(conv.id===targetId){convNotes[dkey(targetId)]='已讀同步失敗，未讀保留，重新連線後會再試。';renderMy();}
  }).finally(function(){conv.marking=false;});
}
function sendConv(id){
  var k=dkey(id);if(convSending[k])return;
  var text=(convDrafts[k]||'').trim();
  if(!text){convNotes[k]='請先填寫訊息內容。';renderMy();return;}
  if(text.length>1000){convNotes[k]='訊息太長（上限 1000 字），未送出。';renderMy();return;}
  var user=firebase.auth().currentUser;
  if(!user||user.uid!==myUid){convNotes[k]='請先登入才能送出訊息。';renderMy();return;}
  var item=findItem(id);if(!item)return;
  convSending[k]=true;convNotes[k]='';renderMy();
  var pendConv=loadConvPend(user.uid,id,text);
  var clientId=pendConv?pendConv.clientId:newId();
  saveConvPend(user.uid,id,{clientId:clientId,text:text});
  var ref=firebase.firestore().collection('feedback-test').doc(id);
  var attempts=0;
  function tryOnce(main){
    attempts++;
    var seq=(main.messageSeq||0)+1;
    var batch=firebase.firestore().batch();
    batch.set(ref.collection('messages').doc(clientId),{role:'user',senderUid:user.uid,text:text,createdAt:serverTs(),seq:seq});
    var upd={messageSeq:seq,lastMessageId:clientId,lastMessageAt:serverTs(),lastSenderRole:'user',adminUnreadCount:(main.adminUnreadCount||0)+1,userUnreadCount:main.userUnreadCount||0,sortAt:serverTs()};
    if(main.status==='已修復'||main.status==='已結案')upd.reopenRequested=true;
    else if('reopenRequested' in main)upd.reopenRequested=main.reopenRequested;
    batch.update(ref,upd);
    return batch.commit().then(function(){return seq;}).catch(function(err){
      // 冪等確認：伺服器上同 clientId 訊息內容/身分相符即已成功（不要求 lastMessageId 仍指向它）
      return ref.collection('messages').doc(clientId).get({source:'server'}).then(function(snap){
        if(snap.exists){var m=snap.data();if(m.text===text&&m.role==='user'&&m.senderUid===user.uid&&typeof m.seq==='number')return m.seq;}
        throw err;
      },function(){throw err;});
    });
  }
  function attempt(main){
    return tryOnce(main).catch(function(err){
      if(attempts>=3)throw err;
      // seq 衝突（他人先送）才以新主文件同 clientId 重試；主文件未變代表權限/規則問題，不盲目重試
      return ref.get({source:'server'}).then(function(snap){
        if(!snap.exists)throw err;
        var fresh=snap.data();
        if((fresh.messageSeq||0)>(main.messageSeq||0))return attempt(fresh);
        throw err;
      });
    });
  }
  attempt(item).then(function(){
    clearConvPend(user.uid,id);if(convDrafts[k]===text)convDrafts[k]='';convNotes[k]='訊息已送出。';if(conv.id===id){var _t=panel.querySelector('.pr-conv-text');if(_t&&_t.dataset.reportId===id&&_t.dataset.uid===user.uid&&_t.value===text)_t.value='';}
  }).catch(function(err){
    convNotes[k]=(err&&err.code==='permission-denied')
      ?'雙向對話尚未啟用（等待 Rules 部署），草稿已保留，未送出。'
      :'訊息送出失敗，草稿已保留，請稍後再試。';
  }).finally(function(){convSending[k]=false;renderMy();});
}
function watchMy(){
  if(!window.firebase||!firebase.apps.length||!firebase.auth().onAuthStateChanged){setTimeout(watchMy,500);return;}
  firebase.auth().onAuthStateChanged(function(user){
    if(myUnsub){myUnsub();myUnsub=null;}if(myUnsub2){myUnsub2();myUnsub2=null;}
    closeConv();convDrafts={};convNotes={};convSending={};clearedStatus={};
    myItems=[];myShown=20;mySortSeen=null;myLoaded=false;myError='';myUid=user?user.uid:null;renderMy();
    if(!user||!user.email){resetBadge();return;}
    var uid=user.uid;
    // 主查詢不加 orderBy：where(email)+orderBy 需要複合索引，索引未建（舊 Rules/未部署）時整路失敗，
    // 會讓使用者看不到自己剛送的回報。主路 where(email).limit(200) 本機排序，舊文件缺 sortAt 也涵蓋；
    // sortAt 路僅補最近活動，失敗只降級提示，不得覆蓋主路結果或誤報「沒有紀錄」。
    var byMain={},bySort={},mainOk=false,sortOk=false,sortFailed=false;
    function mergeMy(){
      if(myUid!==uid)return;
      var map={};Object.keys(byMain).forEach(function(k){map[k]=byMain[k];});
      Object.keys(bySort).forEach(function(k){map[k]=bySort[k];});
      myItems=Object.keys(map).map(function(k){return map[k];});
      myLoaded=mainOk||sortOk;
      myError=(!mainOk&&!sortOk&&(sortFailed||mainFailed))?'讀取自己的回報失敗，請稍後再試。':'';
      if(panel.hidden)mySortSeen=null;
      if(renderMy(mergeMy)===false)return;
      if(sortFailed&&mainOk){var box=panel.querySelector('#pr-my-list');if(box){var warn=document.createElement('p');warn.className='pr-conv-note';warn.textContent='最近活動排序讀取失敗（可能缺索引），目前顯示已讀取的回報。';box.appendChild(warn);}}
      if(!panel.hidden&&prTab==='my'){markSeen();updateBadge();markConvRead();}else updateBadge();
    }
    var mainFailed=false;
    function collect(snap){var m={};snap.forEach(function(doc){var d=doc.data();delete d.adminNote;d.id=doc.id;m[doc.id]=d;});return m;}
    myUnsub=firebase.firestore().collection('feedback-test').where('email','==',user.email).limit(200).onSnapshot(function(snap){
      byMain=collect(snap);mainOk=true;mainFailed=false;mergeMy();
    },function(){mainOk=false;mainFailed=true;mergeMy();});
    myUnsub2=firebase.firestore().collection('feedback-test').where('email','==',user.email).orderBy('sortAt','desc').limit(100).onSnapshot(function(snap){
      bySort=collect(snap);sortOk=true;sortFailed=false;mergeMy();
    },function(){sortOk=false;sortFailed=true;mergeMy();});
  });
}
watchMy();
window.addEventListener('online',function(){clearedStatus={};if(!panel.hidden){renderMy();if(prTab==='my')markConvRead();}updateBadge();});
var savedOverflow=null;
function setPanel(open){panel.hidden=!open;overlay.hidden=!open;btn.setAttribute('aria-expanded',open?'true':'false');document.body.classList.toggle('pr-open',open);
if(open){if(savedOverflow===null){savedOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';}}
else if(savedOverflow!==null){document.documentElement.style.overflow=savedOverflow;savedOverflow=null;}}
function closePanel(){closeDropdown();if(!panel.hidden)setPanel(false);}
btn.onclick=function(){if(panel.hidden){mySeenThisOpen=false;setPanel(true);setTab('new');renderMy();updateBadge();}else if(ddOpen){closeDropdown();sel.focus();}else closePanel();};
panel.querySelector('#pr-cancel').onclick=closePanel;
// 點外 / Esc 收合（電腦手機共用）：只隱藏面板，保留草稿與類型，不送出、不清除、不標已讀。
// 用 capture 判斷，避免面板內按鈕重繪後 target 已脫離 DOM 而誤判為點外。
overlay.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();if(ddOpen){closeDropdown();sel.focus();return;}closePanel();});
['wheel','touchmove'].forEach(function(ev){overlay.addEventListener(ev,function(e){e.preventDefault();},{passive:false});});
document.addEventListener('keydown',function(e){if(panel.hidden||e.isComposing)return;var ae=document.activeElement;if(e.key!=='Escape'&&ae!==btn&&!panel.contains(ae)){e.preventDefault();e.stopPropagation();btn.focus();return;}if(e.key==='Escape'){if(ddOpen){e.preventDefault();e.stopPropagation();closeDropdown();sel.focus();return;}closePanel();btn.focus();return;}if(e.key!=='Tab')return;var f=[btn].concat(Array.prototype.slice.call(panel.querySelectorAll('button:not(:disabled),select:not(:disabled),textarea:not(:disabled),input:not(:disabled),a[href]'))).filter(function(x){return x.offsetParent!==null;});if(!f.length)return;var i=f.indexOf(document.activeElement);if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus();}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus();}});
var sending=false,memPending={};
function newId(){return (window.crypto&&window.crypto.randomUUID)?window.crypto.randomUUID():'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);}
// 待提交依 uid 隔離；localStorage 失敗時保留記憶體副本供同頁重試
function pkey(uid){return 'test:problemReport.pending.v2:'+uid;}
function loadPending(uid){if(memPending[uid])return memPending[uid];try{var x=JSON.parse(localStorage.getItem(pkey(uid))||'null');if(x&&!Array.isArray(x)&&x.uid===uid)x=[x];if(Array.isArray(x)){x=x.filter(function(y){return y&&y.uid===uid;});memPending[uid]=x;return x;}}catch(e){}return [];}
function savePending(x){var list=loadPending(x.uid).filter(function(y){return y.id!==x.id;});list.push(x);memPending[x.uid]=list;try{localStorage.setItem(pkey(x.uid),JSON.stringify(list));return true;}catch(e){return false;}}
function clearPending(uid,id){var list=loadPending(uid).filter(function(y){return y.id!==id;});memPending[uid]=list;try{if(list.length)localStorage.setItem(pkey(uid),JSON.stringify(list));else localStorage.removeItem(pkey(uid));}catch(e){}}
panel.querySelector('#pr-send').onclick=function(){var note=panel.querySelector('#pr-note'),text=panel.querySelector('#pr-text'),v=text.value.trim();if(sending)return;if(!sel.value){note.textContent='請先選擇問題類型。';sel.focus();openDropdown();return;}if(!v){note.textContent='請先填寫問題內容。';return;}
if(!window.firebase||!firebase.apps.length){note.textContent='登入系統載入中，請稍後再試。';return;}
var user=firebase.auth().currentUser;if(!user){note.textContent='請先登入才能送出問題回報。';return;}
// 同一筆未確認提交（同帳號、同類型、同原文）沿用原ID/原payload/原時間；encode含即時時間戳不得作為新筆判斷
var pend=loadPending(user.uid).filter(function(y){return y.type===sel.value&&y.raw===v;})[0];
if(!pend){var payload=window.__problemReport.encode(sel.value,v);if(payload.length>1000){note.textContent='內容太長（上限約700字），請縮短後再送，未送出。';return;}pend={id:newId(),uid:user.uid,type:sel.value,raw:v,payload:payload,createdAt:Date.now(),email:user.email,attempted:false};}
var stored=savePending(pend);
sending=true;closeDropdown();panel.querySelector('#pr-send').disabled=true;text.disabled=true;sel.disabled=true;panel.querySelector('#pr-cancel').disabled=true;
var ref=firebase.firestore().collection('feedback-test').doc(user.uid+'-'+pend.id);
function done(){clearPending(user.uid,pend.id);if(text.value.trim()===pend.raw)text.value='';note.textContent='已送出，謝謝回報！';}
function fail(){note.textContent='送出失敗，請稍後再試（重試會沿用同一筆，不會重複）。'+(stored?'':'（本機儲存失敗，請勿關閉此頁再重試）');}
// 重試確認一律讀伺服器，不依賴本機快取；新欄位存在時仍以 text/email/createdAt 比對確認成功
function verifyServer(){return ref.get({source:'server'}).then(function(d){return !!(d.exists&&d.data().text===pend.payload&&d.data().email===pend.email&&d.data().createdAt===pend.createdAt);});}
// v34：先試完整雙向對話欄位；線上舊 Rules 拒絕（permission-denied）時先確認未建立，再 fallback 舊三欄位
function attempt(){pend.attempted=true;stored=savePending(pend)&&stored;
var full={text:pend.payload,createdAt:pend.createdAt,email:pend.email,sortAt:serverTs(),messageSeq:0,userUnreadCount:0,adminUnreadCount:1,statusSeq:0,userStatusUnread:false};
return ref.set(full).then(done).catch(function(err){
  // 舊 Rules 讀不存在文件也會被拒，permission-denied 時直接 fallback 舊三欄位，不先 verify
  if(err&&err.code==='permission-denied'){
    return ref.set({text:pend.payload,createdAt:pend.createdAt,email:pend.email}).then(done)
      .catch(function(){return verifyServer().then(function(ok){if(ok)done();else fail();}).catch(fail);});
  }
  return verifyServer().then(function(ok){if(ok)done();else fail();}).catch(fail);
});}
// 首次提交直接 create，不先 get 不存在文件（Rules 讀取會因 resource 為空被拒）；僅已嘗試過的重試先以伺服器確認
var flow=pend.attempted?verifyServer().then(function(ok){if(ok){done();return;}return attempt();}).catch(function(){return attempt();}):attempt();
flow.finally(function(){sending=false;panel.querySelector('#pr-send').disabled=false;text.disabled=false;sel.disabled=false;panel.querySelector('#pr-cancel').disabled=false;});};
})();

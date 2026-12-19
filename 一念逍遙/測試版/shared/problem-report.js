(function(){'use strict';var TYPES=['計算結果錯誤','資料或數值錯誤','儲存或同步異常','畫面或操作問題','帳號或登入問題','功能建議','其他問題'],LEGACY_TYPE_MAP={'登入問題':'帳號或登入問題'};
function parse(t){var m=/^\[問題回報\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^\]]*)\]\n?([\s\S]*)$/.exec(t||'');return m?{type:LEGACY_TYPE_MAP[m[1]]||m[1],page:m[2],version:m[3],browser:m[4],device:m[5],time:m[6],body:m[7]}:{type:'其他問題',page:'',body:t||''};}
window.__problemReport={types:TYPES,legacyTypeMap:LEGACY_TYPE_MAP,parse:parse,encode:function(type,body){var ua=navigator.userAgent,browser=/Firefox/.test(ua)?'Firefox':/Edg/.test(ua)?'Edge':/Chrome/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'其他',device=/Mobi|Android|iPhone/.test(ua)?'手機':/iPad|Tablet/.test(ua)?'平板':'電腦';return '[問題回報|'+type+'|'+decodeURIComponent(location.pathname)+'|'+(window.__TEST_VERSION||'test')+'|'+browser+'|'+device+'|'+new Date().toISOString()+']\n'+body;}};
var style=document.createElement('style');style.textContent='body{padding-bottom:calc(76px + env(safe-area-inset-bottom,0px))}#pr-btn{position:fixed;right:var(--float-right,calc(12px + env(safe-area-inset-right,0px)));bottom:var(--float-bottom,calc(12px + env(safe-area-inset-bottom,0px)));z-index:70;height:var(--float-btn-h,40px);min-height:var(--float-btn-h,40px);max-height:var(--float-btn-h,40px);box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1px solid var(--line);background:var(--surface);color:var(--accent);border-radius:999px;padding:0 13px;font:inherit;font-weight:700;line-height:1;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.18)}#pr-overlay{position:fixed;inset:0;z-index:65;background:transparent}#pr-overlay[hidden]{display:none}#pr-badge{display:none;background:#b42318;color:#fff;border-radius:999px;padding:0 6px;font-size:.75rem;line-height:1.5}#pr-panel{position:fixed;right:var(--float-right,calc(12px + env(safe-area-inset-right,0px)));bottom:calc(var(--float-bottom,calc(12px + env(safe-area-inset-bottom,0px))) + var(--float-btn-h,40px) + var(--float-gap,12px));z-index:70;width:min(360px,calc(100vw - 24px));max-height:min(78dvh,640px);overflow:auto;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:14px;box-sizing:border-box}#pr-panel textarea{width:100%;box-sizing:border-box;margin:6px 0;background:var(--input-bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px;font:inherit}#pr-panel .pr-select{margin:6px 0}#pr-panel button{border:1px solid var(--line);background:var(--surface-2);color:var(--accent);border-radius:10px;padding:8px 14px;font-weight:700;cursor:pointer;min-height:2.5rem}#pr-panel button:disabled{opacity:.55;cursor:not-allowed}.pr-my{border-top:1px solid var(--line);margin-top:12px;padding-top:10px}.pr-my h4{margin:0 0 6px}.pr-my-item{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-top:8px;background:var(--surface-2);overflow-wrap:anywhere}.pr-my-meta{font-size:.8rem;color:var(--muted);line-height:1.5}.pr-unread{color:#b42318;font-weight:900}.pr-my-reply{margin-top:6px;padding:6px 8px;border-left:3px solid var(--accent);white-space:pre-wrap}@media(max-width:719px){#pr-btn{padding:0 11px;font-size:.9rem}body:has(.jump-btn){padding-bottom:calc(128px + env(safe-area-inset-bottom,0px))}body:has(.jump-btn) #pr-panel{bottom:calc(var(--float-bottom,calc(12px + env(safe-area-inset-bottom,0px))) + (var(--float-btn-h,40px) + var(--float-gap,12px)) * 2);max-height:min(68dvh,640px)}}#pr-btn .pr-warn{color:#B91C1C}html[data-theme="dark"] #pr-btn .pr-warn{color:#F87171}@media(max-height:480px){#pr-panel{top:calc(8px + env(safe-area-inset-top,0px));max-height:none}}@media(prefers-color-scheme:dark){html:not([data-theme]) #pr-btn .pr-warn{color:#F87171}}';document.head.appendChild(style);
var btn=document.createElement('button');btn.id='pr-btn';btn.type='button';btn.innerHTML='<span class="pr-warn" aria-hidden="true">⚠︎</span> 問題回報<span id="pr-badge"></span>';btn.setAttribute('aria-label','問題回報');btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','pr-panel');
var panel=document.createElement('div');panel.id='pr-panel';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','問題回報面板');
panel.innerHTML='<h3 style="margin:0 0 8px">問題回報</h3><label>問題類型<select id="pr-type" class="pr-select" required aria-label="問題類型"></select></label><textarea id="pr-text" rows="4" maxlength="700" placeholder="請描述問題（不會附帶方案內容）"></textarea><div style="display:flex;gap:8px;justify-content:flex-end"><button id="pr-cancel" type="button">取消</button><button id="pr-send" type="button">送出</button></div><p id="pr-note" class="hint" role="status"></p><section class="pr-my" aria-label="我的問題回報"><h4>我的問題回報</h4><div id="pr-my-list">登入後可查看自己的回報。</div></section>';
var overlay=document.createElement('div');overlay.id='pr-overlay';overlay.hidden=true;overlay.setAttribute('aria-hidden','true');document.body.appendChild(overlay);document.body.appendChild(btn);document.body.appendChild(panel);
var sel=panel.querySelector('#pr-type');var ph=document.createElement('option');ph.value='';ph.textContent='請選擇問題類型';ph.selected=true;sel.appendChild(ph);TYPES.forEach(function(t){var o=document.createElement('option');o.value=t;o.textContent=t;sel.appendChild(o);});sel.value='';

// 我的問題回報：僅查 email==本人 主文件；絕不讀 admin/private，舊 adminNote 不顯示
// 已讀以「每筆 id -> 已看更新時間」保存，未顯示分頁絕不標已讀；未讀優先排序
var myUnsub=null,myUid=null,myItems=[],myShown=20,mySortSeen=null;
function seenKey(uid){return 'test:problemReport.seen.v2:'+uid;}
function getSeenMap(uid){try{var x=JSON.parse(localStorage.getItem(seenKey(uid))||'null');if(x&&typeof x==='object')return x;var old=Number(localStorage.getItem('test:problemReport.seen.v1:'+uid))||0;return old?{'__baseline':old}:{};}catch(e){return {};}}
function updAt(d){return Math.max(d.replyAt||0,d.handledAt||0);}
function isUnread(d,seen){var u=updAt(d);return u>0&&u>Math.max(seen[d.id]||0,seen.__baseline||0);}
function sortedMy(seen){return myItems.slice().sort(function(a,b){var ua=isUnread(a,seen)?1:0,ub=isUnread(b,seen)?1:0;if(ua!==ub)return ub-ua;if(ua&&ub)return updAt(b)-updAt(a);return (b.createdAt||0)-(a.createdAt||0);});}
function resetBadge(){var badge=btn.querySelector('#pr-badge');badge.textContent='';badge.style.display='none';btn.setAttribute('aria-label','問題回報');}
// 徽章依實際已讀計算；列表排序/未讀標籤用開啟當下快照，標已讀後不重排以免未讀筆跳走
function updateBadge(){if(!myUid){resetBadge();return;}var seen=getSeenMap(myUid),unread=myItems.filter(function(d){return isUnread(d,seen);}).length,badge=btn.querySelector('#pr-badge');badge.textContent=unread?String(unread):'';badge.style.display=unread?'inline-block':'none';btn.setAttribute('aria-label','問題回報'+(unread?'，'+unread+' 則未讀更新':''));}
function renderMy(){
  var box=panel.querySelector('#pr-my-list');
  if(!myUid){box.textContent='登入後可查看自己的回報。';resetBadge();return;}
  if(!mySortSeen)mySortSeen=getSeenMap(myUid);
  var seen=mySortSeen,list=sortedMy(seen);
  updateBadge();
  box.innerHTML='';
  if(!list.length){box.textContent='目前沒有回報紀錄。';return;}
  list.slice(0,myShown).forEach(function(d){
    var parsed=parse(d.text),item=document.createElement('div');item.className='pr-my-item';item.setAttribute('data-report-id',d.id);
    var meta=document.createElement('div');meta.className='pr-my-meta';
    meta.textContent=new Date(d.createdAt).toLocaleString('zh-TW')+'・'+parsed.type+'・'+(d.status||'待處理')+(d.fixVersion?'・修復版本 '+d.fixVersion:'')+(d.handledAt?'・處理 '+new Date(d.handledAt).toLocaleString('zh-TW'):'');
    if(isUnread(d,seen)){var u=document.createElement('span');u.className='pr-unread';u.textContent=' 未讀';meta.appendChild(u);}
    var body=document.createElement('div');body.textContent=parsed.body||'';
    item.appendChild(meta);item.appendChild(body);
    if(d.reply){var rp=document.createElement('div');rp.className='pr-my-reply';rp.textContent='管理員回覆：'+d.reply;item.appendChild(rp);}
    box.appendChild(item);
  });
  if(list.length>myShown){var more=document.createElement('button');more.type='button';more.id='pr-my-more';more.textContent='顯示更多（已顯示 '+myShown+' / '+list.length+' 筆）';more.onclick=function(){myShown+=20;renderMy();markSeen();updateBadge();};box.appendChild(more);}
}
// 只標記目前實際顯示的筆數
function markSeen(){if(!myUid)return;var seen=getSeenMap(myUid),list=sortedMy(mySortSeen||seen).slice(0,myShown),changed=false;list.forEach(function(d){var u=updAt(d);if(u>(seen[d.id]||0)){seen[d.id]=u;changed=true;}});if(changed)try{localStorage.setItem(seenKey(myUid),JSON.stringify(seen));}catch(e){}}
function watchMy(){
  if(!window.firebase||!firebase.apps.length||!firebase.auth().onAuthStateChanged){setTimeout(watchMy,500);return;}
  firebase.auth().onAuthStateChanged(function(user){
    if(myUnsub){myUnsub();myUnsub=null;}
    myItems=[];myShown=20;mySortSeen=null;myUid=user?user.uid:null;renderMy();
    if(!user||!user.email){resetBadge();return;}
    var uid=user.uid;
    // 單一監聽（已移除舊 feedback-my-replies 重複監聽）；上限 200 筆避免無界讀取
    myUnsub=firebase.firestore().collection('feedback-test').where('email','==',user.email).limit(200).onSnapshot(function(snap){
      if(myUid!==uid)return;
      myItems=[];snap.forEach(function(doc){var d=doc.data();delete d.adminNote;d.id=doc.id;myItems.push(d);});
      if(panel.hidden)mySortSeen=null;
      renderMy();
      if(!panel.hidden){markSeen();updateBadge();}
    },function(){var box=panel.querySelector('#pr-my-list');if(box&&myUid===uid)box.textContent='讀取自己的回報失敗，請稍後再試。';});
  });
}
watchMy();
var savedOverflow=null;
function setPanel(open){panel.hidden=!open;overlay.hidden=!open;btn.setAttribute('aria-expanded',open?'true':'false');document.body.classList.toggle('pr-open',open);
if(open){if(savedOverflow===null){savedOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';}}
else if(savedOverflow!==null){document.documentElement.style.overflow=savedOverflow;savedOverflow=null;}}
function closePanel(){if(!panel.hidden)setPanel(false);}
btn.onclick=function(){if(panel.hidden){setPanel(true);mySortSeen=null;renderMy();markSeen();updateBadge();}else closePanel();};
panel.querySelector('#pr-cancel').onclick=closePanel;
// 點外 / Esc 收合（電腦手機共用）：只隱藏面板，保留草稿與類型，不送出、不清除、不標已讀。
// 用 capture 判斷，避免面板內按鈕重繪後 target 已脫離 DOM 而誤判為點外。
overlay.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();closePanel();});
['wheel','touchmove'].forEach(function(ev){overlay.addEventListener(ev,function(e){e.preventDefault();},{passive:false});});
document.addEventListener('keydown',function(e){if(panel.hidden||e.isComposing)return;var ae=document.activeElement;if(e.key!=='Escape'&&ae!==btn&&!panel.contains(ae)){e.preventDefault();e.stopPropagation();btn.focus();return;}if(e.key==='Escape'){closePanel();btn.focus();return;}if(e.key!=='Tab')return;var f=[btn].concat(Array.prototype.slice.call(panel.querySelectorAll('button:not(:disabled),select:not(:disabled),textarea:not(:disabled),input:not(:disabled),a[href]'))).filter(function(x){return x.offsetParent!==null;});if(!f.length)return;var i=f.indexOf(document.activeElement);if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus();}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus();}});
var sending=false,memPending={};
function newId(){return (window.crypto&&window.crypto.randomUUID)?window.crypto.randomUUID():'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);}
// 待提交依 uid 隔離；localStorage 失敗時保留記憶體副本供同頁重試
function pkey(uid){return 'test:problemReport.pending.v2:'+uid;}
function loadPending(uid){if(memPending[uid])return memPending[uid];try{var x=JSON.parse(localStorage.getItem(pkey(uid))||'null');if(x&&!Array.isArray(x)&&x.uid===uid)x=[x];if(Array.isArray(x)){x=x.filter(function(y){return y&&y.uid===uid;});memPending[uid]=x;return x;}}catch(e){}return [];}
function savePending(x){var list=loadPending(x.uid).filter(function(y){return y.id!==x.id;});list.push(x);memPending[x.uid]=list;try{localStorage.setItem(pkey(x.uid),JSON.stringify(list));return true;}catch(e){return false;}}
function clearPending(uid,id){var list=loadPending(uid).filter(function(y){return y.id!==id;});memPending[uid]=list;try{if(list.length)localStorage.setItem(pkey(uid),JSON.stringify(list));else localStorage.removeItem(pkey(uid));}catch(e){}}
panel.querySelector('#pr-send').onclick=function(){var note=panel.querySelector('#pr-note'),text=panel.querySelector('#pr-text'),v=text.value.trim();if(sending)return;if(!sel.value){note.textContent='請先選擇問題類型。';sel.focus();return;}if(!v){note.textContent='請先填寫問題內容。';return;}
if(!window.firebase||!firebase.apps.length){note.textContent='登入系統載入中，請稍後再試。';return;}
var user=firebase.auth().currentUser;if(!user){note.textContent='請先登入才能送出問題回報。';return;}
// 同一筆未確認提交（同帳號、同類型、同原文）沿用原ID/原payload/原時間；encode含即時時間戳不得作為新筆判斷
var pend=loadPending(user.uid).filter(function(y){return y.type===sel.value&&y.raw===v;})[0];
if(!pend){var payload=window.__problemReport.encode(sel.value,v);if(payload.length>1000){note.textContent='內容太長（上限約700字），請縮短後再送，未送出。';return;}pend={id:newId(),uid:user.uid,type:sel.value,raw:v,payload:payload,createdAt:Date.now(),email:user.email,attempted:false};}
var stored=savePending(pend);
sending=true;panel.querySelector('#pr-send').disabled=true;text.disabled=true;sel.disabled=true;panel.querySelector('#pr-cancel').disabled=true;
var ref=firebase.firestore().collection('feedback-test').doc(user.uid+'-'+pend.id);
function done(){clearPending(user.uid,pend.id);if(text.value.trim()===pend.raw)text.value='';note.textContent='已送出，謝謝回報！';}
function fail(){note.textContent='送出失敗，請稍後再試（重試會沿用同一筆，不會重複）。'+(stored?'':'（本機儲存失敗，請勿關閉此頁再重試）');}
// 重試確認一律讀伺服器，不依賴本機快取
function verifyServer(){return ref.get({source:'server'}).then(function(d){return !!(d.exists&&d.data().text===pend.payload&&d.data().email===pend.email&&d.data().createdAt===pend.createdAt);});}
function attempt(){pend.attempted=true;stored=savePending(pend)&&stored;return ref.set({text:pend.payload,createdAt:pend.createdAt,email:pend.email}).then(done).catch(function(){return verifyServer().then(function(ok){if(ok)done();else fail();}).catch(fail);});}
// 首次提交直接 create，不先 get 不存在文件（Rules 讀取會因 resource 為空被拒）；僅已嘗試過的重試先以伺服器確認
var flow=pend.attempted?verifyServer().then(function(ok){if(ok){done();return;}return attempt();}).catch(function(){return attempt();}):attempt();
flow.finally(function(){sending=false;panel.querySelector('#pr-send').disabled=false;text.disabled=false;sel.disabled=false;panel.querySelector('#pr-cancel').disabled=false;});};
})();

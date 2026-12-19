(function(){'use strict';var TYPES=['計算結果錯誤','儲存或同步異常','畫面或操作問題','登入問題','功能建議','其他問題'];
function parse(t){var m=/^\[問題回報\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^\]]*)\]\n?([\s\S]*)$/.exec(t||'');return m?{type:m[1],page:m[2],version:m[3],browser:m[4],device:m[5],time:m[6],body:m[7]}:{type:'其他問題',page:'',body:t||''};}
window.__problemReport={types:TYPES,parse:parse,encode:function(type,body){var ua=navigator.userAgent,browser=/Firefox/.test(ua)?'Firefox':/Edg/.test(ua)?'Edge':/Chrome/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'其他',device=/Mobi|Android|iPhone/.test(ua)?'手機':/iPad|Tablet/.test(ua)?'平板':'電腦';return '[問題回報|'+type+'|'+decodeURIComponent(location.pathname)+'|v0.27.0-test|'+browser+'|'+device+'|'+new Date().toISOString()+']\n'+body;}};
var old=document.getElementById('feedback-btn');if(old)old.style.display='none';var oldp=document.getElementById('feedback-panel');if(oldp)oldp.style.display='none';
var style=document.createElement('style');style.textContent='#pr-btn{position:fixed;right:16px;bottom:16px;z-index:60;border:1px solid var(--line);background:var(--surface);color:var(--accent);border-radius:999px;padding:10px 16px;font-weight:700;cursor:pointer}#pr-panel{position:fixed;right:16px;bottom:70px;z-index:60;width:min(340px,calc(100vw - 32px));background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:14px}#pr-panel select,#pr-panel textarea{width:100%;box-sizing:border-box;margin:6px 0;background:var(--input-bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px}';document.head.appendChild(style);
var btn=document.createElement('button');btn.id='pr-btn';btn.type='button';btn.textContent='⚠ 問題回報';btn.setAttribute('aria-label','問題回報');
var panel=document.createElement('div');panel.id='pr-panel';panel.hidden=true;
panel.innerHTML='<h3 style="margin:0 0 8px">問題回報</h3><label>問題類型<select id="pr-type"></select></label><textarea id="pr-text" rows="4" maxlength="700" placeholder="請描述問題（不會附帶方案內容）"></textarea><div style="display:flex;gap:8px;justify-content:flex-end"><button id="pr-cancel" type="button">取消</button><button id="pr-send" type="button">送出</button></div><p id="pr-note" class="hint" role="status"></p>';
document.body.appendChild(btn);document.body.appendChild(panel);
var sel=panel.querySelector('#pr-type');TYPES.forEach(function(t){var o=document.createElement('option');o.textContent=t;sel.appendChild(o);});
btn.onclick=function(){panel.hidden=!panel.hidden;};panel.querySelector('#pr-cancel').onclick=function(){panel.hidden=true;};
var sending=false,memPending={};
function newId(){return (window.crypto&&window.crypto.randomUUID)?window.crypto.randomUUID():'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);}
// 待提交依 uid 隔離；localStorage 失敗時保留記憶體副本供同頁重試
function pkey(uid){return 'test:problemReport.pending.v2:'+uid;}
function loadPending(uid){if(memPending[uid])return memPending[uid];try{var x=JSON.parse(localStorage.getItem(pkey(uid))||'null');if(x&&!Array.isArray(x)&&x.uid===uid)x=[x];if(Array.isArray(x)){x=x.filter(function(y){return y&&y.uid===uid;});memPending[uid]=x;return x;}}catch(e){}return [];}
function savePending(x){var list=loadPending(x.uid).filter(function(y){return y.id!==x.id;});list.push(x);memPending[x.uid]=list;try{localStorage.setItem(pkey(x.uid),JSON.stringify(list));return true;}catch(e){return false;}}
function clearPending(uid,id){var list=loadPending(uid).filter(function(y){return y.id!==id;});memPending[uid]=list;try{if(list.length)localStorage.setItem(pkey(uid),JSON.stringify(list));else localStorage.removeItem(pkey(uid));}catch(e){}}
panel.querySelector('#pr-send').onclick=function(){var note=panel.querySelector('#pr-note'),text=panel.querySelector('#pr-text'),v=text.value.trim();if(sending)return;if(!v){note.textContent='請先填寫問題內容。';return;}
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

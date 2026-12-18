/* 側邊導覽開合 / 手機版側欄 Email / 管理員入口顯示 */
(function(){var b=document.getElementById("btn-menu"),s=document.getElementById("sidebar"),d=document.getElementById("side-backdrop");
function close(){s.classList.remove("open");d.classList.remove("show");}
try{if(__store.getItem("shuaguai.sidebar.v1")==="collapsed")document.body.classList.add("side-collapsed");}catch(e){}
b.addEventListener("click",function(){
  if(window.innerWidth>=900){document.body.classList.remove("side-collapsed");try{__store.setItem("shuaguai.sidebar.v1","open");}catch(e){}}
  else{s.classList.toggle("open");d.classList.toggle("show",s.classList.contains("open"));}
});
var cb=document.getElementById("btn-collapse");
if(cb)cb.addEventListener("click",function(){document.body.classList.add("side-collapsed");try{__store.setItem("shuaguai.sidebar.v1","collapsed");}catch(e){}});
d.addEventListener("click",close);
s.querySelectorAll("a").forEach(function(a){a.addEventListener("click",close);});})();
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

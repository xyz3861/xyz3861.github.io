import subprocess,time,re,sys,urllib.parse as u
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-I','-m','http.server','4199','--bind','127.0.0.1','--directory','/home/claude/vb2'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
URL='http://127.0.0.1:4199/'+u.quote('一念逍遙/測試版/管理員/接收的回饋')+'/'
STUB=r"""
(()=>{const user={uid:'adm',email:'jerry10655156@gmail.com',getIdToken:async()=>'x',getIdTokenResult:async()=>({claims:{}})};
const now=Date.now();const main={text:'測試回報',email:'a@x',createdAt:now,status:'待處理',messageSeq:0,adminUnreadCount:0,userUnreadCount:0,uid:'alice'};
window.__commits=[];window.__subs=[];
const snapDoc=(p,d)=>({id:p.split('/').pop(),ref:doc(p),exists:!!d,data:()=>d});
const listSnap=()=>({forEach:f=>f(snapDoc('feedback-test/r1',main)),docs:[],empty:false,size:1});
const empty={forEach(){},docs:[],empty:true,size:0};
function q(p){const o={orderBy:()=>o,limit:()=>o,where:()=>o,startAfter:()=>o,doc:i=>doc(p+'/'+(i||'n')),get:async()=>p==='feedback-test'?listSnap():empty,
 onSnapshot(a,b){const cb=typeof a==='function'?a:b;if(p==='feedback-test'){window.__subs.push(cb);setTimeout(()=>cb(listSnap()),50)}else setTimeout(()=>{try{cb(empty)}catch(e){}},50);return()=>{}}};return o}
function doc(p){return {id:p.split('/').pop(),path:p,collection:c=>q(p+'/'+c),get:async()=>snapDoc(p,p==='feedback-test/r1'?main:null),set:async()=>{},update:async()=>{},delete:async()=>{},
 onSnapshot(a,b){const cb=typeof a==='function'?a:b;setTimeout(()=>{try{cb(snapDoc(p,null))}catch(e){}},50);return()=>{}}}}
const fs={collection:q,doc,settings(){},enablePersistence:async()=>{},batch(){const ops=[];return{set:(r,d)=>ops.push(['set',r.path,d]),update:(r,d)=>ops.push(['update',r.path,d]),delete(){},commit:async()=>{window.__commits.push(ops)}}},runTransaction:async()=>{}};
const auth={currentUser:user,onAuthStateChanged(f){setTimeout(()=>f(user),30);return()=>{}},onIdTokenChanged(){return()=>{}},setPersistence:async()=>{},getRedirectResult:async()=>({}),signOut:async()=>{},useDeviceLanguage(){}};
const A=()=>auth,F=()=>fs;A.GoogleAuthProvider=function(){this.setCustomParameters=()=>{}};A.Auth={Persistence:{LOCAL:'l'}};
F.FieldValue={serverTimestamp:()=>'ts',delete:()=>'del',increment:n=>n};F.Timestamp={now:()=>({toMillis:Date.now})};
window.firebase={apps:[{}],initializeApp(){return{}},app:()=>({}),auth:A,firestore:F};
window.__snap=()=>window.__subs.forEach(f=>f(listSnap()));window.__errs=[];
})();"""
with sync_playwright() as p:
  for name in ('chromium','firefox'):
    try: b=getattr(p,name).launch()
    except Exception as e: print(name,'無法啟動'); continue
    for mode in ('正常點擊','按下與放開之間來一次快照'):
      c=b.new_context(viewport={'width':1280,'height':1600});c.route(re.compile(r'^(?!http://127\.0\.0\.1).*'),lambda r:r.abort())
      c.add_init_script(STUB+"try{localStorage.setItem('changelogRead:test','999999')}catch(e){}")
      pg=c.new_page();pe=[];pg.on('pageerror',lambda e:pe.append(str(e)[:120]))
      pg.goto(URL);n=pg.locator('input[aria-label="管理員私人備註"]');n.wait_for(timeout=8000);pg.wait_for_timeout(600)
      pg.evaluate("()=>{const o=window.__saveError;window.__saveError=m=>{window.__errs.push(m);o&&o(m)}}")
      n.fill('v35私人備註')
      s=pg.get_by_role('button',name='儲存處理狀態');s.scroll_into_view_if_needed();r=s.bounding_box()
      pg.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2);pg.mouse.down()
      if mode!='正常點擊': pg.evaluate('__snap()')
      pg.mouse.up();pg.wait_for_timeout(500)
      w=pg.evaluate("window.__commits.flat().map(o=>o[0]+' '+o[1])")
      print(name,'|',mode,'| 寫入',w,'| 錯誤提示',pg.evaluate('__errs'),'| 備註欄仍為',n.input_value(),'|',pe[:2]);c.close()
    b.close()
srv.terminate()

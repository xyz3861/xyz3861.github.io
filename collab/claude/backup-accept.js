const path=require('path');
const D=require(path.resolve(process.argv[2]));
const c=o=>JSON.parse(JSON.stringify(o));
const KEY='dataImport.backup:test:u';
function env(quota=Infinity){
  const docs={'users/u':{settings:{a:1},presets:[]},'users-test/u':{testSettings:{a:100},testPresets:[]},
    'users/v':{settings:{a:7},presets:[]},'users-test/v':{testSettings:{a:700},testPresets:[]}};
  const snap=p=>({exists:!!docs[p],data:()=>c(docs[p])});
  const st={writes:0};let q=Promise.resolve();
  const run=async fn=>{const w=[];await fn({get:async r=>snap(r.p),update:(r,d)=>w.push([r.p,d]),set:(r,d)=>w.push([r.p,d])});
    w.forEach(([p,d])=>{st.writes++;Object.assign(docs[p]=docs[p]||{},c(d))})};
  const db={collection:n=>({doc:id=>{const p=n+'/'+id;return{p,get:async()=>snap(p)}}}),
    runTransaction:fn=>{const r=q.then(()=>run(fn));q=r.catch(()=>{});return r}};
  const mem={};
  const storage={getItem:k=>k in mem?mem[k]:null,removeItem:k=>{delete mem[k]},
    setItem:(k,v)=>{const used=Object.entries(mem).filter(([x])=>x!==k).reduce((n,[,x])=>n+x.length,0);
      if(used+String(v).length>quota)throw new Error('QuotaExceededError');mem[k]=String(v)}};
  const user=id=>({uid:id,email:D.ADMIN_EMAIL,emailVerified:true});
  const imp=(id='u')=>D.executeImport(db,{uid:id,user:user(id),srcEnv:'formal',dstEnv:'test',
    choices:{calcs:{shuaguai:{settings:'source',presets:true}},order:'fill'},storage,backupKey:'dataImport.backup:test:'+id,deviceId:'d'});
  const has=v=>Object.values(mem).some(s=>s.includes('"a":'+v));
  return{docs,st,db,mem,storage,user,imp,has};
}
const out=(n,ok,x='')=>console.log((ok?'PASS ':'FAIL ')+n+(x?'  ['+x+']':''));
(async()=>{
  let e=env();
  const r=await Promise.allSettled([e.imp(),e.imp()]);
  out('two tabs: original (100) survives',e.has(100),r.map(x=>x.status==='fulfilled'?'ok':x.reason.code).join(','));
  e=env(10);await e.imp().catch(()=>{});
  out('quota: no Firestore write',e.st.writes===0);
  e=env();await e.imp();const size=Object.values(e.mem).join('').length;const before=c(e.mem);
  const f=env(size+20);Object.assign(f.mem,before);f.docs['users/u'].settings={a:2};f.docs['users-test/u'].testSettings={a:1};
  await f.imp().catch(()=>{});
  out('quota on later import: original (100) kept',f.has(100));
  e=env();await e.imp();
  const old=c(e.mem[KEY]);const g=env();g.mem[KEY]=old;g.docs['users-test/u'].testSettings={a:300};
  await g.imp();
  out('legacy single-key backup (100) survives next import',g.has(100));
  e=env();await e.imp();const bu=JSON.parse(e.mem[KEY]);const w=e.st.writes;
  let code='none';await D.executeRestore(e.db,{uid:'v',user:e.user('v'),env:'test',backup:bu,force:true,storage:e.storage,deviceId:'d',deleteField:()=>null}).catch(x=>code=x.code);
  out("account isolation: v cannot restore u's backup",e.st.writes===w&&code==='backup-invalid',code);
  await e.imp('v');
  out("account isolation: v's import leaves u's backup",e.has(100));
})();

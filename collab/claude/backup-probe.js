const path=require('path');
const D=require(path.resolve(process.argv[2]));
const c=o=>JSON.parse(JSON.stringify(o));
const K='dataImport.backup:test:u';
function env(big){
  const docs={'users/u':{settings:{a:1},presets:[]},'users-test/u':{testSettings:big?{a:100,pad:'x'.repeat(big)}:{a:100},testPresets:[]}};
  const snap=p=>({exists:!!docs[p],data:()=>c(docs[p])});
  const ctl={lostAck:false,full:false,writes:0};
  const db={collection:n=>({doc:id=>{const p=n+'/'+id;return{p,get:async()=>snap(p)}}}),
    runTransaction:async fn=>{const w=[];const r=await fn({get:async x=>snap(x.p),update:(x,d)=>w.push([x.p,d]),set:(x,d)=>w.push([x.p,d])});
      w.forEach(([p,d])=>{ctl.writes++;Object.assign(docs[p],c(d))});if(ctl.lostAck)throw new Error('ack lost');return r}};
  const mem={};
  /* full: 可覆寫既有 key（同大小），但無法新增 key */
  const storage={getItem:k=>k in mem?mem[k]:null,removeItem:k=>{delete mem[k]},
    setItem:(k,v)=>{if(ctl.full&&!(k in mem))throw new Error('QuotaExceededError');mem[k]=String(v)}};
  const user={uid:'u',email:D.ADMIN_EMAIL,emailVerified:true};
  const imp=()=>D.executeImport(db,{uid:'u',user,srcEnv:'formal',dstEnv:'test',
    choices:{calcs:{shuaguai:{settings:'source',presets:true}},order:'fill'},storage,backupKey:K,deviceId:'d'});
  const has=v=>Object.values(mem).some(s=>s.includes('"a":'+v));
  return{docs,ctl,mem,imp,has};
}
const out=(n,ok,x='')=>console.log((ok?'PASS ':'FAIL ')+n+(x?'  ['+x+']':''));
(async()=>{
  let e=env();e.ctl.lostAck=true;await e.imp().catch(()=>{});e.ctl.lostAck=false;
  e.ctl.full=true;e.docs['users/u'].settings={a:2};let r=await e.imp().then(()=>'ok',x=>x.code);
  out('P1 ack lost + promote hits quota: only copy of 100 is kept',e.has(100),'second import '+r+', writes '+e.ctl.writes);
  e=env();e.ctl.full=false;const orig=e.imp;await orig();
  e=env(950*1024);r=await e.imp().then(()=>'ok',x=>x.code);
  out('backup over 900KB aborts with zero writes',e.ctl.writes===0,'import '+r);
  e=env();e.mem[K+'.original']='{broken';await e.imp().catch(()=>{});
  out('unreadable original slot is not overwritten',e.mem[K+'.original']==='{broken');
})();

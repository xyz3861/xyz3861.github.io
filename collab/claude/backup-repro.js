const path=require('path');
const D=require(path.resolve(process.argv[2]));
const c=o=>JSON.parse(JSON.stringify(o));
function env(){
  const docs={'users/u':{settings:{a:1},presets:[]},'users-test/u':{testSettings:{a:100},testPresets:[]}};
  const snap=p=>({exists:!!docs[p],data:()=>c(docs[p])});
  const ctl={fail:false,lostAck:false};
  const db={collection:n=>({doc:id=>{const p=n+'/'+id;return{p,get:async()=>snap(p)}}}),
    runTransaction:async fn=>{if(ctl.fail)throw new Error('offline');
      const w=[];await fn({get:async r=>snap(r.p),update:(r,d)=>w.push([r.p,d]),set:(r,d)=>w.push([r.p,d])});
      w.forEach(([p,d])=>Object.assign(docs[p]=docs[p]||{},c(d)));
      if(ctl.lostAck)throw new Error('ack lost');}};
  const mem={};const storage={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)}};
  const user={uid:'u',email:D.ADMIN_EMAIL,emailVerified:true};
  const imp=()=>D.executeImport(db,{uid:'u',user,srcEnv:'formal',dstEnv:'test',
    choices:{calcs:{shuaguai:{settings:'source',presets:true}},order:'fill'},storage,backupKey:'k',deviceId:'d'});
  const slot=()=>mem.k?JSON.parse(mem.k):null;
  const has=v=>Object.values(mem).some(s=>s.includes('"a":'+v));
  return{docs,ctl,db,user,storage,imp,slot,has};
}
(async()=>{
  const out=(n,ok)=>console.log((ok?'PASS ':'FAIL ')+n);
  let e=env();await e.imp();e.docs['users/u'].settings={a:2};await e.imp();
  out('two imports keep the original (100)',e.has(100));
  e=env();await e.imp();e.docs['users/u'].settings={a:2};e.ctl.fail=true;await e.imp().catch(()=>{});
  out('failed import leaves earlier backup (100)',e.has(100));
  e=env();e.ctl.lostAck=true;await e.imp().catch(()=>{});e.ctl.lostAck=false;
  e.docs['users/u'].settings={a:2};await e.imp();
  out('lost ack then retry keeps the original (100)',e.has(100));
  e=env();await e.imp();e.docs['users-test/u'].testSettings={a:555};
  await D.executeRestore(e.db,{uid:'u',user:e.user,env:'test',backup:e.slot(),force:true,storage:e.storage,deviceId:'d',deleteField:()=>null});
  out('forced restore keeps a copy of overwritten data (555)',e.has(555));
})();

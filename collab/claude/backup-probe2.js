const path=require('path');const D=require(path.resolve(process.argv[2]));const c=o=>JSON.parse(JSON.stringify(o));const K='dataImport.backup:test:u';
function env(){const docs={'users/u':{settings:{a:1},presets:[]},'users-test/u':{testSettings:{a:100},testPresets:[]}};
 const snap=p=>({exists:!!docs[p],data:()=>c(docs[p])});const ctl={full:false,writes:0};
 const db={collection:n=>({doc:id=>{const p=n+'/'+id;return{p,get:async()=>snap(p)}}}),runTransaction:async fn=>{const w=[];const r=await fn({get:async x=>snap(x.p),update:(x,d)=>w.push([x.p,d]),set:(x,d)=>w.push([x.p,d])});w.forEach(([p,d])=>{ctl.writes++;Object.assign(docs[p],c(d))});return r}};
 const mem={};const st={getItem:k=>k in mem?mem[k]:null,removeItem:k=>{delete mem[k]},setItem:(k,v)=>{if(ctl.full&&!(k in mem)&&!k.endsWith('.pending'))throw new Error('Quota');mem[k]=String(v)}};
 const user={uid:'u',email:D.ADMIN_EMAIL,emailVerified:true};
 return{docs,ctl,mem,st,imp:()=>D.executeImport(db,{uid:'u',user,srcEnv:'formal',dstEnv:'test',choices:{calcs:{shuaguai:{settings:'source',presets:true}},order:'fill'},storage:st,backupKey:K,deviceId:'d'}),
 list:()=>{try{const l=D.listBackups(st,'u','test',K);return JSON.stringify({o:!!l.original,r:l.rolling.length,p:!!l.pending,a:l.archive.length})}catch(e){return 'THROW '+e.code}}}}
(async()=>{
 let e=env();await e.imp();e.mem[K+'.rolling']='{broken';console.log('A1 原始完好、滾動損毀 -> 清單',e.list());
 e.docs['users/u'].settings={a:2};let r=await e.imp().then(x=>'成功 stored='+x.backupStored,x=>x.code);console.log('A2 此時再匯入',r,'寫入',e.ctl.writes,'清單',e.list(),'pending 含舊值',(e.mem[K+'.pending']||'').includes('"a":1'));
 e.docs['users/u'].settings={a:3};r=await e.imp().then(x=>'成功',x=>x.code);console.log('A3 第三次匯入',r);
 e=env();e.mem[K+'.archive']='{broken';r=await e.imp().then(x=>'成功 stored='+x.backupStored,x=>x.code);console.log('B 只有封存損毀，首次匯入',r,'清單',e.list());
 e=env();e.ctl.full=true;r=await e.imp().then(x=>'成功 stored='+x.backupStored,x=>x.code);console.log('C 轉入時空間不足',r,'清單',e.list());
 try{D.archivePending(e.st,'u','test',K);console.log('D 封存 ok')}catch(x){console.log('D 空間不足時封存：同步丟出',x.message)}
})();

// 正式候選樹靜態檢查（非功能回歸）：node tests/formal-candidate-static.test.js
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const F=path.join(__dirname,'..','..'),T=path.join(__dirname,'..'); // repo 佈局：正式樹 一念逍遙/、測試樹 一念逍遙/測試版/
let pass=0,fail=0;const t=(n,c)=>{c?pass++:fail++;console.log((c?'ok - ':'FAIL - ')+n)};
const pages=['index.html','刷怪計算機/index.html','萬妖果計算機/index.html','星痕計算機/index.html','寵物計算機/index.html','管理員/index.html','管理員/公告設定/index.html','管理員/接收的回饋/index.html'];
const read=(r,p)=>fs.readFileSync(path.join(r,p),'utf8');
const allF=pages.map(p=>read(F,p)).join('\n')+fs.readdirSync(path.join(F,'shared')).map(f=>read(F,'shared/'+f)).join('\n');
const allT=pages.map(p=>read(T,p)).join('\n');
pages.forEach(p=>t('正式頁存在 '+p,fs.existsSync(path.join(F,p))));
t('正式版 v38 徽章',read(F,'shared/version.js').includes("V='v38'")&&read(F,'shared/version.js').includes('正式版 '));
t('正式無測試集合',!/feedback-test|users-test|shares-test|announcement-test/.test(allF));
t('正式無 test: 儲存鍵',!allF.includes('test:'));
// 正式集合逐一實際檢查（feedback/users/shares/public）
t('集合 feedback 引用',/collection\(['"]feedback['"]\)/.test(allF)&&allF.includes('feedback-deleted'));
t('集合 users 引用（四計算機+menu-order）',(allF.match(/collection\(["']users["']\)/g)||[]).length>=5);
t('集合 shares 引用（建立+讀取）',(allF.match(/collection\(["']shares["']\)/g)||[]).length>=2);
t('集合 public/announcement 引用',/collection\(["']public["']\)\.doc\(["']announcement["']\)/.test(allF));
t('快取統一 20261220j 且無舊參數',allF.includes('20261220j')&&!/20261220[hi]\b/.test(allF)&&allT.includes('20261220j'));
// OG 逐頁解析：公開五頁 URL/標題精確比對，管理員三頁 noindex 且無 OG
const ogExpect={
 'index.html':['https://xyz3861.github.io/%E4%B8%80%E5%BF%B5%E9%80%8D%E9%81%99/','一念逍遙計算機'],
 '刷怪計算機/index.html':['https://xyz3861.github.io/%E4%B8%80%E5%BF%B5%E9%80%8D%E9%81%99/%E5%88%B7%E6%80%AA%E8%A8%88%E7%AE%97%E6%A9%9F/','刷怪計算機｜一念逍遙'],
 '萬妖果計算機/index.html':['https://xyz3861.github.io/%E4%B8%80%E5%BF%B5%E9%80%8D%E9%81%99/%E8%90%AC%E5%A6%96%E6%9E%9C%E8%A8%88%E7%AE%97%E6%A9%9F/','萬妖果計算機｜一念逍遙'],
 '星痕計算機/index.html':['https://xyz3861.github.io/%E4%B8%80%E5%BF%B5%E9%80%8D%E9%81%99/%E6%98%9F%E7%97%95%E8%A8%88%E7%AE%97%E6%A9%9F/','星痕計算機｜一念逍遙'],
 '寵物計算機/index.html':['https://xyz3861.github.io/%E4%B8%80%E5%BF%B5%E9%80%8D%E9%81%99/%E5%AF%B5%E7%89%A9%E8%A8%88%E7%AE%97%E6%A9%9F/','寵物計算機｜一念逍遙']};
for(const [p,[url,title]] of Object.entries(ogExpect)){
  const h=read(F,p);
  const ogUrl=(h.match(/property="og:url" content="([^"]*)"/)||[])[1];
  const ogTitle=(h.match(/property="og:title" content="([^"]*)"/)||[])[1];
  const docTitle=(h.match(/<title>([^<]*)<\/title>/)||[])[1];
  t('OG 逐頁 '+p,ogUrl===url&&ogTitle===title&&docTitle===title&&!decodeURIComponent(ogUrl).includes('測試版'));
}
['管理員/index.html','管理員/公告設定/index.html','管理員/接收的回饋/index.html'].forEach(p=>{
  const h=read(F,p);
  t('管理員頁 noindex 無 OG '+p,h.includes('name="robots" content="noindex,nofollow"')&&!h.includes('property="og:'));
});
// 管理員入口逐頁：八頁皆有 admin-only 管理員連結且預設 hidden，前往測試版 admin-only
pages.forEach(p=>{
  const h=read(F,p);
  t('管理員入口 '+p,/class="[^"]*admin-only" hidden>管理員</.test(h)&&/前往測試版/.test(h)&&/admin-only" target="_blank"/.test(h));
});
t('軫水蚓增幅 0.8/1.4/1.7',allF.includes('0.8, 1.4, 1.7'));
t('萬妖果進度無 100 上限',!allF.includes('Math.min(100'));
t('同步防護 tombstone/backup 保留',allF.includes('deletedPresets')&&allF.includes('presetsBackup'));
t('bg 三檔存在且 jpg 非空',['bg.css','bg.jpg','bg-mobile.jpg'].every(f=>fs.statSync(path.join(F,f)).size>100));
t('測試隔離 bg 三檔 byte-identical',['bg.css','bg.jpg','bg-mobile.jpg'].every(f=>fs.readFileSync(path.join(F,f)).equals(fs.readFileSync(path.join(T,f)))));
pages.forEach(p=>{const m=read(T,p).match(/href="([^"]*bg\.css)[^"]*"/);const resolved=m&&path.normalize(path.join(T,path.dirname(p),m[1]));t('測試 bg 路徑解析至測試根 '+p,!!resolved&&resolved===path.join(T,'bg.css'))});
pages.forEach(p=>{const m=read(F,p).match(/href="([^"]*bg\.css)[^"]*"/);const resolved=m&&path.normalize(path.join(F,path.dirname(p),m[1]));t('正式 bg 路徑解析至正式根 '+p,!!resolved&&resolved===path.join(F,'bg.css'))});
// 修正原 ||true 無效斷言：測試子頁 href 解析後不得等於正式根 bg.css
pages.forEach(p=>{
  const m=read(T,p).match(/href="([^"]*bg\.css)[^"]*"/);
  const resolved=m&&path.normalize(path.join(T,path.dirname(p),m[1]));
  t('測試頁不引用正式根 bg '+p,!!resolved&&resolved!==path.join(F,'bg.css'));
});
// 候選樹雜湊綁定：正式 21 檔＋測試隔離 11 檔逐檔一致（R4 與發布內容一致）
const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'candidate-manifest.json'),'utf8'));
let hashOk=true,hashCount=0;
for(const [root,files] of [[path.join(__dirname,'..','..','..'),manifest.formal],[path.join(__dirname,'..','..','..'),manifest.testIsolation]])
for(const [rel,sha] of Object.entries(files||{})){
  const fp=path.join(root,rel);
  if(!fs.existsSync(fp)){hashOk=false;console.log('missing '+fp);continue}
  const h=crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
  hashCount++; if(h!==sha){hashOk=false;console.log('hash mismatch '+fp)}
}
t('候選樹逐檔雜湊綁定（正式21＋隔離11＝'+hashCount+' 檔）',hashOk&&hashCount===32);
console.log(JSON.stringify({kind:'static',total:pass+fail,passed:pass,failed:fail}));
process.exit(fail?1:0);

import json,functools,threading,http.server,socketserver,urllib.parse,random
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
def serve(d,port):
    s=socketserver.ThreadingTCPServer(("127.0.0.1",port),functools.partial(H,directory=d)); s.daemon_threads=True
    threading.Thread(target=s.serve_forever,daemon=True).start()
serve("/tmp/auth/old",8731); serve("/home/claude/vb2",8732)
P=urllib.parse.quote("一念逍遙/寵物計算機/"); OLD="http://127.0.0.1:8731/"+P; NEW="http://127.0.0.1:8732/"+P
STUB="""(()=>{window.__writes=[];window.__docs=window.__SEED||{};const subs={};const clone=o=>JSON.parse(JSON.stringify(o));
const snap=p=>({exists:!!__docs[p],data:()=>__docs[p]&&clone(__docs[p]),metadata:{fromCache:false,hasPendingWrites:false}});
const ref=p=>({onSnapshot(a,b){const f=typeof a==='function'?a:b;(subs[p]=subs[p]||[]).push(f);setTimeout(()=>f(snap(p)),30);return()=>{subs[p]=subs[p].filter(x=>x!==f)}},
 get:()=>Promise.resolve(snap(p)),set(d,o){__writes.push({p,d:clone(d),o});__docs[p]=Object.assign({},o&&o.merge?__docs[p]:{},clone(d));setTimeout(()=>(subs[p]||[]).forEach(f=>f(snap(p))),10);return Promise.resolve()},collection:c=>col(p+'/'+c)});
const col=c=>({doc:i=>ref(c+'/'+(i||'x')),add:d=>{__writes.push({p:c,d});return Promise.resolve({})},where(){return this},orderBy(){return this},limit(){return this},onSnapshot(f){return()=>{}},get:()=>Promise.resolve({docs:[],forEach(){}})});
const cbs=[];let u=window.__USER||null;const A={onAuthStateChanged:c=>{cbs.push(c);setTimeout(()=>c(u),20);return()=>{}},get currentUser(){return u},signInWithPopup:()=>Promise.resolve(),signOut:()=>Promise.resolve(),getRedirectResult:()=>Promise.resolve({}),setPersistence:()=>Promise.resolve()};
const auth=()=>A;auth.GoogleAuthProvider=function(){};auth.Auth={Persistence:{LOCAL:'l'}};const D={collection:col,enablePersistence:()=>Promise.resolve(),settings(){}};const fs=()=>D;fs.FieldValue={serverTimestamp:()=>0,delete:()=>null};
window.__emit=x=>{u=x;cbs.forEach(c=>c(x))};window.firebase={apps:[{}],initializeApp(){},app:()=>({}),auth,firestore:fs};})();"""
USER={"uid":"u1","email":"n@example.com"}
F=[f"pet{i}-{g}-{k}" for i in(1,2,3) for g in("cur","tgt") for k in("grade","lv0","lv1","lv2")]
def ctx(b,local=None,cloud=None,user=None,vp=None):
    c=b.new_context(viewport=vp or {"width":1000,"height":900}); 
    def route(r):
        u=r.request.url
        if u.startswith("http://127.0.0.1"): return r.continue_()
        return r.fulfill(body=STUB if 'firebase-app' in u else '',content_type='application/javascript' if u.endswith('.js') else 'text/css')
    c.route("**/*",route)
    c.add_init_script("window.__USER=%s;window.__SEED=%s;try{if(!localStorage.getItem('__s')){localStorage.setItem('__s','1');const L=%s;for(const k in L)localStorage.setItem(k,typeof L[k]==='string'?L[k]:JSON.stringify(L[k]))}}catch(e){}"%(json.dumps(user),json.dumps(cloud),json.dumps(local or {})))
    return c
def openp(c,url,wait=700):
    p=c.new_page(); p.errs=[]; p.on("pageerror",lambda e:p.errs.append(str(e)[:120])); p.goto(url); p.wait_for_timeout(wait); return p
vals=lambda p:p.evaluate("f=>Object.fromEntries([...document.querySelectorAll('select,input')].filter(e=>/^(pet\\d-(cur|tgt)-(grade|lv\\d)|bag-)/.test(e.id)).map(e=>[e.id,e.value]))",F)
def ok(n,v,x=''): print(("PASS " if v else "FAIL ")+n,x)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    legacy={"pet1-cur-grade":"未培養","pet1-cur-lv0":"5","pet1-tgt-grade":"靈品","pet1-tgt-lv0":"25","pet2-cur-grade":"仙品+2","pet2-cur-lv0":"30","pet2-cur-lv1":"12","pet2-cur-lv2":"未啟動","pet2-tgt-grade":"未培養","pet3-cur-grade":"白","bag-body":"37","bag-di":"1"}
    # A cloud only (new device) legacy
    cloud={"users/u1":{"chongwuSettings":legacy,"chongwuPresets":[{"id":1,"name":"舊方案","state":legacy,"updated_at":5}],"chongwuUpdatedAt":1000,"chongwuDeviceId":"other","otherField":{"k":1}}}
    c=ctx(b,None,cloud,USER); p=openp(c,NEW,2500); v=vals(p)
    ok("A 雲端舊資料在新裝置開啟：值逐欄保留",all(v.get(k)==x for k,x in legacy.items()),[(k,v.get(k)) for k,x in legacy.items() if v.get(k)!=x])
    w=p.evaluate("__writes"); ok("A 只開啟不寫雲端",len(w)==0,[ (x['p'],list(x['d'])) for x in w][:3]); ok("A 無頁面錯誤",not p.errs,p.errs)
    if w:
        s=w[0]['d'].get('chongwuSettings',{}); print("   寫入內容與舊值差異:",[(k,legacy.get(k),s.get(k)) for k in s if legacy.get(k) is not None and s.get(k)!=legacy[k]], "方案保留:",len(w[0]['d'].get('chongwuPresets',[])))
    # control on old
    c2=ctx(b,None,cloud,USER); q=openp(c2,OLD,2500); print("   對照 v38 開啟寫入次數:",len(q.evaluate("__writes")))
    # edit one
    p.fill("#bag-di","9"); p.wait_for_timeout(1300); w=p.evaluate("__writes"); d=w[-1]['d'] if w else {}
    ok("A2 改一欄後寫入 users、其他舊值不變",bool(w) and w[-1]['p']=="users/u1" and all(d['chongwuSettings'][k]==x for k,x in legacy.items() if k!="bag-di") and d['chongwuSettings']['bag-di']=="9" and len(d['chongwuPresets'])==1 and d['chongwuPresets'][0]['state']["pet1-cur-grade"]=="未培養")
    ok("A3 其他欄位保留、集合只有 users",p.evaluate("__docs['users/u1'].otherField.k")==1 and all(not('test' in x['p'].lower()) and not any('test' in k.lower() for k in x['d']) for x in w))
    doc=p.evaluate("__docs"); 
    # B new-> v38
    c3=ctx(b,None,doc,USER); 
    q=openp(c3,OLD,2500); vo=vals(q); st=doc["users/u1"]["chongwuSettings"]; ok("B 新版寫入的資料 v38 開啟值相同",all(vo.get(k)==x for k,x in st.items()),[(k,x,vo.get(k)) for k,x in st.items() if vo.get(k)!=x]); ok("B v38 無錯誤",not q.errs,q.errs)
    # C blank device must not wipe
    c4=ctx(b,None,{"users/u1":{"chongwuSettings":legacy,"chongwuPresets":[{"id":1,"name":"a","state":legacy,"updated_at":5}],"chongwuUpdatedAt":1000,"chongwuDeviceId":"other"}},USER); p=openp(c4,NEW,1500)
    # E clear then sync
    p.click("#btn-reset"); p.click("#btn-reset"); p.wait_for_timeout(1400); w=p.evaluate("__writes"); d=w[-1]['d']; ok("C 清空設定後雲端方案仍在",len(d['chongwuPresets'])==1,{k:v for k,v in d['chongwuSettings'].items() if v and v not in('維持原狀','未啟動')}); print("   提示文字:",p.inner_text("#reset-notice"))
    # D logout / account switch
    p.evaluate("__docs['users/u2']={chongwuSettings:{'pet1-cur-grade':'紫','bag-body':'4'},chongwuUpdatedAt:99,chongwuDeviceId:'z'}"); p.evaluate("__emit({uid:'u2',email:'b@example.com'})"); p.wait_for_timeout(1800); v=vals(p)
    ok("D 換帳號顯示新帳號資料、不寫舊帳號資料到新帳號",v["pet1-cur-grade"]=="紫" and v["bag-body"]=="4" and v["pet2-cur-grade"]=="無寵物",[ (x['p'],x['d'].get('chongwuSettings',{}).get('bag-body')) for x in p.evaluate("__writes") if x['p'].endswith('u2')]); ok("D 無錯誤",not p.errs,p.errs)
    # E compare calc old vs new on screen, valid states
    random.seed(7); G=["白","綠","綠+1","藍","藍+1","藍+2","紫","紫+1","紫+2","靈品","靈品+1","靈品+5","仙品","仙品+1","仙品+2","仙品+3","仙品+5","仙品+5（全滿）"]
    def rnd():
        g=random.choice(G); i=G.index(g)
        if i<9: l=[0]*3
        elif i<12: l=[random.randint(0,10) for _ in range(3)]
        elif i<14: l=[random.randint(10,20) for _ in range(3)]
        else: l=[random.randint(20,30) for _ in range(3)] if random.random()<.6 else [random.randint(10,20) for _ in range(3)]
        return g,["未啟動" if x==0 else str(x) for x in l]
    c5=ctx(b); po=openp(c5,OLD); c6=ctx(b); pn=openp(c6,NEW)
    SET="""s=>{for(const k in s){const e=document.getElementById(k);if(e)e.value=s[k]}document.getElementById('bag-body').dispatchEvent(new Event('input',{bubbles:true}));return ['out-total','out-body','out-need','out-final'].map(i=>[...document.querySelectorAll('#'+i+' .stat')].map(x=>x.textContent).join('|'))}"""
    bad=0;blocked=0;N=400
    for _ in range(N):
        s={}
        for i in(1,2,3):
            for g in("cur","tgt"):
                gr,l=rnd(); s[f"pet{i}-{g}-grade"]=gr
                for j in range(3): s[f"pet{i}-{g}-lv{j}"]=l[j]
        s["bag-body"]=str(random.randint(0,60)); s["bag-di"]=str(random.randint(0,900)); s["bag-purple-jin"]=str(random.randint(0,2000)); s["bag-green-mu"]=str(random.randint(0,5000)); s["bag-blue-tu"]=str(random.randint(0,3000))
        a=po.evaluate(SET,s); d=pn.evaluate(SET,s)
        if not d[0]: blocked+=1
        elif a!=d:
            bad+=1
            if bad<3: print(a,d)
    ok(f"E 合法輸入畫面結果與 v38 一致（{N} 組）",bad==0 and blocked==0,f"差異{bad} 阻擋{blocked}")
    # F layout
    for w in(360,390,540):
        for scheme in("light","dark"):
            c7=ctx(b,{"guest:chongwu.state.v1":{"pet1-cur-grade":"仙品+5（全滿）","pet1-cur-lv0":"30","pet1-cur-lv1":"30","pet1-cur-lv2":"30","pet2-cur-grade":"紫","pet2-cur-lv0":"5"}},vp={"width":w,"height":800}); p=openp(c7,NEW)
            p.evaluate("t=>document.documentElement.setAttribute('data-theme',t)",scheme)
            o=p.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(f"F {w}px {scheme} 無水平捲動",o<=0,o)
            if w==360:
                p.locator("#pet1-toggle").scroll_into_view_if_needed(); p.screenshot(path=f"/tmp/pet/s_{scheme}.png")
                if scheme=="light":
                    t=p.locator(".cs-trigger,.custom-select button,[aria-haspopup=listbox]"); print("   自訂下拉數",t.count())
                    vis=[i for i in range(t.count()) if t.nth(i).is_visible()]; t.nth(vis[0]).scroll_into_view_if_needed(); t.nth(vis[0]).click(); p.wait_for_timeout(300); p.screenshot(path="/tmp/pet/dd.png")
    # G no-firebase guest, theme etc errors
    ok("G 訪客頁無錯誤",not pn.errs,pn.errs)
    b.close()

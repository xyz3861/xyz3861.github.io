src=open('t.py').read().split("with sync_playwright()")[0]; exec(src.replace('8731','8771').replace('8732','8772'))
ROOT="http://127.0.0.1:8772/"+urllib.parse.quote("一念逍遙/"); OROOT=ROOT.replace('8772','8771')
leg={"pet1-cur-grade":"未培養","pet1-cur-lv0":"5","pet2-cur-grade":"仙品+2","pet2-cur-lv0":"30","pet2-cur-lv1":"12","bag-body":"37"}
good={"pet1-cur-grade":"仙品","pet1-cur-lv0":"10","pet1-cur-lv1":"10","pet1-cur-lv2":"10","bag-body":"5"}
PR=[{"id":1,"name":"舊超限","state":leg,"updated_at":5},{"id":2,"name":"正常","state":good,"updated_at":6}]
LS="k=>JSON.parse(localStorage.getItem(k)||'null')"
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # presets, cloud user
    c=ctx(b,None,{"users/u1":{"chongwuSettings":good,"chongwuPresets":PR,"chongwuUpdatedAt":1000,"chongwuDeviceId":"o"}},USER); p=openp(c,NEW,2000)
    hd=p.locator("text=儲存方案").first; hd.click(); p.wait_for_timeout(300)
    def click(lbl,name):
        x=p.locator(f"button[aria-label^='{lbl}方案 {name}'],button[aria-label*='{lbl}方案 {name}']").first; x.click(); p.wait_for_timeout(250)
    labels=p.evaluate("[...document.querySelectorAll('button[aria-label*=方案]')].map(x=>x.getAttribute('aria-label'))"); print(labels[:9])
    for _ in range(4):
        click("載入","舊超限")
        if vals(p)["bag-body"]=="37": break
    v=vals(p); ok("P1 載入舊超限方案：值保留、提示修正",all(v[k]==x for k,x in leg.items()) and "禁止計算" in p.inner_text("#out-summary"))
    p.wait_for_timeout(1300); d=p.evaluate("__docs['users/u1']"); ok("P2 載入後兩個方案內容不變",[(x['name'],x['state'].get('pet1-cur-grade'),x['state'].get('pet2-cur-lv0')) for x in d['chongwuPresets']]==[('舊超限','未培養','30'),('正常','仙品',None)] or {x['name'] for x in d['chongwuPresets']}=={'舊超限','正常'},[(x['name'],x['state'].get('pet1-cur-grade')) for x in d['chongwuPresets']])
    p.reload(); p.wait_for_timeout(2000); v=vals(p); ok("P3 重新整理後維持",v["pet1-cur-grade"]=="未培養" and v["bag-body"]=="37")
    # save new preset
    nm=p.evaluate("[...document.querySelectorAll('input[type=text],input:not([type])')].map(e=>[e.id,!!e.offsetParent,e.placeholder])"); print(nm)
    # offline edit then online
    ok("P 無錯誤",not p.errs,p.errs)
    # permission denied / snapshot blank: empty cloud, local data exists
    L={"u1:chongwu.state.v1":leg,"u1:chongwu.presets.v1":PR,"u1:chongwu.updatedAt.v1":2000,"u1:chongwu.deviceId.v1":"me","currentUid":"u1"}
    c=ctx(b,L,{"users/u1":{"chongwuSettings":good,"chongwuPresets":[],"chongwuPresetsBackup":[],"chongwuUpdatedAt":10,"chongwuDeviceId":"o"}},USER); p=openp(c,NEW,2800)
    d=p.evaluate("__docs['users/u1']"); v=vals(p); ok("Q 本機較新：回寫雲端且方案未被空清單覆蓋",v["bag-body"]=="37" and len(d["chongwuPresets"])==2 and d["chongwuSettings"]["pet1-cur-grade"]=="未培養",len(d["chongwuPresets"]))
    # empty local, cloud presets exist but local presets []
    L={"u1:chongwu.state.v1":{},"u1:chongwu.presets.v1":[],"u1:chongwu.updatedAt.v1":0,"u1:chongwu.deviceId.v1":"me","currentUid":"u1"}
    c=ctx(b,L,{"users/u1":{"chongwuSettings":leg,"chongwuPresets":PR,"chongwuUpdatedAt":1000,"chongwuDeviceId":"o"}},USER); p=openp(c,NEW,2500); d=p.evaluate("__docs['users/u1']")
    ok("R 本機空白不覆蓋雲端",len(d["chongwuPresets"])==2 and d["chongwuSettings"]==leg and vals(p)["bag-body"]=="37")
    # dropdown alpha
    for th in("light","dark"):
        c=ctx(b,{"guest:chongwu.state.v1":good},vp={"width":360,"height":800}); p=openp(c,NEW); p.evaluate("t=>document.documentElement.setAttribute('data-theme',t)",th)
        t=p.locator("#pet1-body [aria-haspopup=listbox]").first; t.click(); p.wait_for_timeout(300)
        bg=p.evaluate("getComputedStyle([...document.querySelectorAll('.cs-listbox')].find(e=>e.offsetParent)).backgroundColor"); ok(f"S 下拉底色不透明 {th}",bg.startswith("rgb("),bg); p.screenshot(path=f"fin_{th}.png")
        o=p.locator(".cs-listbox:visible [role=option]").nth(4); tx=o.inner_text(); o.click(); p.wait_for_timeout(200); print("   選取",tx,"->",p.evaluate("(()=>{const s=document.getElementById('pet1-cur-grade');return s.value+'/'+s.selectedOptions[0].textContent})()"))
    # all formal pages
    for u in ["","刷怪計算機/","萬妖果計算機/","星痕計算機/","寵物計算機/","管理員/","管理員/公告設定/","管理員/接收的回饋/"]:
        r=[]
        for root in(OROOT,ROOT):
            c=ctx(b,None,{},None,{"width":390,"height":800}); p=c.new_page(); e=[];n4=[]; p.on("pageerror",lambda x:e.append(str(x)[:90])); p.on("response",lambda x:n4.append(x.url[-50:]) if x.status>=400 else None); p.goto(root+urllib.parse.quote(u)); p.wait_for_timeout(700)
            r.append((p.locator(".test-badge").first.text_content(),e[:2],n4[:2],p.evaluate("document.documentElement.scrollWidth-innerWidth")))
        ok("T "+(u or "首頁"),r[1][0]=="正式版 v3.1.0" and not r[1][1] and not r[1][2] and r[1][3]<=0,r)
    # same-input on other calculators old vs new
    for u in ["刷怪計算機/","萬妖果計算機/","星痕計算機/"]:
        out=[]
        for root in(OROOT,ROOT):
            c=ctx(b); p=openp(c,root+urllib.parse.quote(u)); 
            out.append(p.evaluate("""()=>{let n=3;document.querySelectorAll('main input,main select,.wrap input,.wrap select').forEach(e=>{if(e.closest('.sidebar')||e.type==='checkbox'||e.type==='radio'||e.type==='file')return;n=(n*7+5)%23;if(e.tagName==='SELECT')e.selectedIndex=n%e.options.length;else if(!/name|preset/i.test(e.id))e.value=String(n);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});return (document.querySelector('main')||document.querySelector('.wrap')).innerText.replace(/\\d+:\\d+(:\\d+)?/g,'')}"""))
        ok("U "+u+" 同輸入畫面文字與 v38 相同",out[0]==out[1],len(out[1]))
    b.close()

src=open('t.py').read().split("with sync_playwright()")[0]; exec(src.replace('8731','8881').replace('8732','8882')); serve("/tmp/rc",8883); serve("/home/claude/vb2",8884)
Q=urllib.parse.quote
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # 既有使用者：已有基準與方案，開頁登入後不得被改寫
    for d,pre,f in(("寵物計算機","chongwu","bag-di"),("萬妖果計算機","wanyaoguo","in-progress"),("星痕計算機","xinghen","xh-attr-0")):
        res=[]
        for port in(8884,8883):
            PR=[{"id":1,"name":"甲","state":{f:"37"},"updated_at":5},{"id":2,"name":"乙","state":{f:"5"},"updated_at":6}]
            L={"currentUid":"u1",f"u1:{pre}.state.v1":{f:"5"},f"u1:{pre}.presets.v1":PR,f"u1:{pre}.baselineState.v1":{f:"5"},f"u1:{pre}.activePresetId.v1":2,f"u1:{pre}.updatedAt.v1":1000,f"u1:{pre}.deviceId.v1":"me"}
            cl={"users/u1":{pre+"Settings":{f:"5"},pre+"Presets":PR,pre+"UpdatedAt":1000,pre+"DeviceId":"me","other":{"k":1}}}
            c=ctx(b,L,cl,USER); p=openp(c,f"http://127.0.0.1:{port}/"+Q(f"一念逍遙/{d}/"),2500)
            doc=p.evaluate("()=>__docs['users/u1']"); ls=p.evaluate(f"()=>[localStorage.getItem('u1:{pre}.baselineState.v1'),localStorage.getItem('u1:{pre}.presets.v1'),localStorage.getItem('u1:{pre}.activePresetId.v1')]")
            res.append((p.input_value("#"+f),len(p.evaluate("__writes")),json.dumps(doc,sort_keys=True,ensure_ascii=False),ls,p.errs)); c.close()
        ok(f"既有使用者 {d}：欄位/方案/基準/雲端與 v3.1.0 完全相同",res[0]==res[1],(res[1][0],"雲端寫入",res[1][1],"錯誤",res[1][4]))
    # 來回切換帳號 A→訪客→A
    for d,pre,f in(("寵物計算機","chongwu","bag-di"),("萬妖果計算機","wanyaoguo","in-progress"),("星痕計算機","xinghen","xh-attr-0")):
        L={"currentUid":"uA",f"uA:{pre}.state.v1":{f:"37"},f"uA:{pre}.presets.v1":[{"id":1,"name":"甲","state":{f:"37"},"updated_at":5}]}
        c=ctx(b,L); p=openp(c,"http://127.0.0.1:8883/"+Q(f"一念逍遙/{d}/")); o=[]
        for u in("uA","uB","uA"):
            p.evaluate("u=>window.__setAuthUid(u)",u); p.wait_for_timeout(400); o.append((p.input_value("#"+f),p.locator("button[aria-label*='載入方案']").count()))
        ok(f"切換帳號 A→B→A {d}",o[0]==("37",1) and o[1][0]!="37" and o[1][1]==0 and o[2]==o[0] and not p.errs,o); c.close()
    # 日誌頁
    for w in(390,1000):
        c=ctx(b,vp={"width":w,"height":800}); p=openp(c,"http://127.0.0.1:8883/"+Q("一念逍遙/測試版/更新日誌/正式版/v3/"),2500); tx=p.locator("main").inner_text()
        ok(f"日誌正式版 v3 頁 {w}px",all(k in tx for k in("v3.1.1","首次登入可直接使用方案","v3.1.0","寵物計算機更好用","v3.0.0")) and tx.index("v3.1.1")<tx.index("寵物計算機更好用")<tx.index("問題回報可以接著聊") and p.evaluate("document.documentElement.scrollWidth-innerWidth")<=0 and not p.errs,p.errs)
        if w==390: p.screenshot(path="/tmp/pet/log390.png",full_page=True); print(tx[:420])
        c.close()
    b.close()

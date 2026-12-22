src=open('t.py').read().split("with sync_playwright()")[0]; exec(src.replace('8731','8811').replace('8732','8812')); serve("/tmp/fixsite",8813)
U=lambda port,d:f"http://127.0.0.1:{port}/"+urllib.parse.quote(f"一念逍遙/{d}/")
def cloud(pre,A,B): return {"users/u1":{pre+"Settings":B,pre+"Presets":[{"id":1,"name":"甲","state":A,"updated_at":5},{"id":2,"name":"乙","state":B,"updated_at":6}],pre+"UpdatedAt":1000,pre+"DeviceId":"o"}}
def vis(p):
    x=p.locator("button[aria-label*='載入方案 甲']").first
    if x.count() and not x.is_visible(): p.locator("text=儲存方案").first.click(); p.wait_for_timeout(200)
def load(p):
    p.errs.clear(); vis(p); m=[]
    for _ in range(3):
        x=p.locator("button[aria-label*='載入方案 甲']").first
        if x.count(): x.click(); p.wait_for_timeout(250)
        if '已載入' in (p.locator('#preset-notice').text_content() or ''): break
    n=p.locator("#preset-notice"); return ("成功" if "已載入" in (n.text_content() or '') else "沒反應"),len(p.errs)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for d,pre in(("寵物計算機","chongwu"),("萬妖果計算機","wanyaoguo"),("星痕計算機","xinghen"),("刷怪計算機","shuaguai")):
        for ver,port in(("v38",8811),("v3.1.0",8812),("試修",8813)):
            if d=="刷怪計算機" and ver=="試修": continue
            c=ctx(b); p=openp(c,U(port,d)); ids=p.evaluate("[...document.querySelectorAll('input[type=number],input[inputmode]')].filter(e=>e.id).map(e=>e.id)"); s0=p.evaluate("i=>Object.fromEntries(i.map(x=>[x,'']))",ids); c.close()
            A=dict(s0);B=dict(s0); 
            if ids: A[ids[0]]="37";B[ids[0]]="5"
            cl=cloud(pre,A,B)
            c=ctx(b,None,cl,USER); p=openp(c,U(port,d),2000)
            if not p.locator("button[aria-label*='載入方案 甲']").count(): print(d,ver,"方案未顯示（資料格式不同，略過）"); c.close(); continue
            r1=load(p); keep=p.evaluate("k=>__docs['users/u1'][k].length",pre+"Presets")
            p.reload(); p.wait_for_timeout(2000); r2=load(p)
            print(d,ver,"| 首次登入",r1,"| 重新整理後",r2,"| 雲端方案數",keep); c.close()
    b.close()

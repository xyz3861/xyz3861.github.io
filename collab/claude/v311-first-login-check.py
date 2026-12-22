src=open('t.py').read().split("with sync_playwright()")[0]; exec(src.replace('8731','8831').replace('8732','8832')); serve("/tmp/v311",8833); serve("/home/claude/vb2",8834)
U=lambda port,d:f"http://127.0.0.1:{port}/"+urllib.parse.quote(f"一念逍遙/{d}/")
def cloud(pre,A,B): return {"users/u1":{pre+"Settings":B,pre+"Presets":[{"id":1,"name":"甲","state":A,"updated_at":5},{"id":2,"name":"乙","state":B,"updated_at":6}],pre+"UpdatedAt":1000,pre+"DeviceId":"o"}}
def load(p):
    p.errs.clear(); x=p.locator("button[aria-label*='載入方案 甲']").first
    if x.count() and not x.is_visible(): p.locator("text=儲存方案").first.click(); p.wait_for_timeout(200)
    n=0
    for _ in range(3):
        x=p.locator("button[aria-label*='載入方案 甲']").first
        if x.count(): x.click(); n+=1; p.wait_for_timeout(250)
        if '已載入' in (p.locator('#preset-notice').text_content() or ''): break
    return ("成功" if '已載入' in (p.locator('#preset-notice').text_content() or '') else "沒反應"),"點擊",n,"錯誤",len(p.errs)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for d,pre,f in(("寵物計算機","chongwu","bag-di"),("萬妖果計算機","wanyaoguo","in-progress"),("星痕計算機","xinghen","xh-attr-0")):
        for ver,port in(("v3.1.0",8834),("v3.1.1",8833)):
            c=ctx(b); p=openp(c,U(port,d)); s0=p.evaluate("i=>({[i]:document.getElementById(i).value})",f); c.close()
            A={f:"37"};B={f:"5"}; cl=cloud(pre,A,B)
            c=ctx(b,None,cl,USER); p=openp(c,U(port,d),2000)
            v0=p.input_value("#"+f); r1=load(p); v1=p.input_value("#"+f); p.wait_for_timeout(1500)
            doc=p.evaluate("()=>__docs['users/u1']")
            print(d,ver,"| 登入後欄位",v0,"| 首次載入",r1,"欄位",v1,"| 雲端方案數",len(doc[pre+"Presets"]),"雲端設定",doc[pre+"Settings"].get(f))
            if port==8833:
                # 換到全新帳號：看不到前一帳號資料，且基準不含前一帳號
                p.evaluate("()=>window.__setAuthUid('u-other')"); p.wait_for_timeout(500)
                print("   換新帳號：欄位",repr(p.input_value("#"+f)),"預設",repr(s0[f]),"方案數",p.locator("button[aria-label*='載入方案']").count(),"舊帳號雲端方案",len(p.evaluate("()=>__docs['users/u1']")[pre+"Presets"]))
            c.close()
    b.close()

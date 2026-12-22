import http.server,threading,functools,urllib.parse,re
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8899),functools.partial(H,directory="/tmp/sb"));threading.Thread(target=srv.serve_forever,daemon=True).start()
css=open("/tmp/sb/一念逍遙/shared/common.css",encoding="utf-8").read()
t=open("/tmp/t.css",encoding="utf-8").read().split("\n")
f=css.split("\n")
i=[k for k,l in enumerate(f) if l.startswith(".sidebar{position:fixed")][0]
j=[k for k,l in enumerate(t) if l.startswith(".sidebar{position:fixed")][0]
one=f[:i]+[t[j]]+f[i+1:]
full="\n".join(f[:i]+t[j:j+3]+f[i+1:]).replace(".sidebar,.side-backdrop{touch-action:pan-y}",".sidebar,.sidebar *,.side-backdrop{touch-action:pan-y}")
V={"現況":css,"只加overflow":"\n".join(one),"三處全同步":full}
def mk(c):
  return lambda r:r.fulfill(body=c,content_type='text/css; charset=utf-8')
pages=["","刷怪計算機/","寵物計算機/","星痕計算機/","萬妖果計算機/","管理員/","管理員/公告設定/","管理員/接收的回饋/"]
with sync_playwright() as pw:
  for br in("chromium","firefox","webkit"):
    try:b=getattr(pw,br).launch()
    except Exception as e: print(br,"無法啟動");continue
    for name,c in V.items():
      bad=[];n=0
      for w,h in((1293,764),(1293,480),(800,764),(800,480),(390,664),(390,480)):
        x=b.new_context(viewport={"width":w,"height":h})
        x.route("**/*",lambda r:r.continue_() if "127.0.0.1" in r.request.url else r.abort())
        x.route("**/common.css*",mk(c))
        for pg in(pages if br=="chromium" else pages[:2]):
          p=x.new_page();p.goto("http://127.0.0.1:8899/"+urllib.parse.quote("一念逍遙/"+pg));p.wait_for_timeout(250)
          p.evaluate("""()=>{document.querySelectorAll('#sidebar .admin-only').forEach(e=>e.hidden=false);document.getElementById('side-email').textContent='someone.long@example.com'}""")
          if w<900:p.evaluate("document.getElementById('btn-menu').click()");p.wait_for_timeout(300)
          if name!="現況" or True:
            p.mouse.move(100,200);p.mouse.wheel(0,3000);p.wait_for_timeout(200)
          r=p.evaluate("""()=>{const s=document.getElementById('sidebar'),b=document.getElementById('btn-theme'),q=b.getBoundingClientRect(),e=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);
            const k=[...s.children].filter(e=>e.offsetHeight).map(e=>e.getBoundingClientRect());let ov=0;for(let i=1;i<k.length;i++)if(k[i].top<k[i-1].bottom-1)ov++;
            return {hit:e===b||b.contains(e),in:q.bottom<=innerHeight,sc:s.scrollTop,sh:s.scrollHeight,ch:s.clientHeight,ov,page:scrollY,w:s.offsetWidth,cw:s.clientWidth,xo:s.scrollWidth-s.clientWidth}}""")
          n+=1
          if r["hit"]:
            a=p.evaluate("document.documentElement.dataset.theme||''");p.mouse.click(*p.evaluate("(()=>{const q=document.getElementById('btn-theme').getBoundingClientRect();return [q.x+q.width/2,q.y+q.height/2]})()"));p.wait_for_timeout(60)
            r["toggled"]=a!=p.evaluate("document.documentElement.dataset.theme||''")
          if not(r["hit"] and r["in"] and r.get("toggled") and not r["ov"] and r["xo"]<=0):bad.append((w,h,pg or"目錄",r))
          if pg=="寵物計算機/" and br=="chromium" and (w,h) in((1293,480),(390,480)):p.screenshot(path=f"/tmp/sb_{['現況','只加overflow','三處全同步'].index(name)}_{w}.png")
          p.close()
        x.close()
      print(br,name,f"通過 {n-len(bad)}/{n}");[print("   ",q) for q in bad[:6]]
    b.close()
  # 觸控：手機上從連結上起手垂直滑動
  b=pw.chromium.launch()
  for name,c in V.items():
    x=b.new_context(viewport={"width":390,"height":480},has_touch=True,is_mobile=True)
    x.route("**/*",lambda r:r.continue_() if "127.0.0.1" in r.request.url else r.abort())
    x.route("**/common.css*",mk(c))
    p=x.new_page();p.goto("http://127.0.0.1:8899/"+urllib.parse.quote("一念逍遙/寵物計算機/"));p.evaluate("()=>{document.querySelectorAll('#sidebar .admin-only').forEach(e=>e.hidden=false);document.getElementById('btn-menu').click()}");p.wait_for_timeout(400)
    s=x.new_cdp_session(p)
    def swipe(x0,y0,x1,y1):
      s.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x0,"y":y0}]})
      for k in range(1,11):s.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x0+(x1-x0)*k/10,"y":y0+(y1-y0)*k/10}]});p.wait_for_timeout(16)
      s.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]});p.wait_for_timeout(400)
    swipe(100,350,100,80);st=p.evaluate("document.getElementById('sidebar').scrollTop");op=p.evaluate("document.getElementById('sidebar').classList.contains('open')")
    swipe(200,250,30,250);cl=not p.evaluate("document.getElementById('sidebar').classList.contains('open')")
    print("觸控",name,"垂直滑動捲動量",st,"仍開啟",op,"左滑可關",cl);x.close()
  b.close()

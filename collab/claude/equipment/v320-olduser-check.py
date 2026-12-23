# 既有正式版玩家：同樣的本機＋雲端資料，v3.1.2 與 v3.2.0 開每一頁後逐項比較
import http.server,threading,functools,urllib.parse,json,re
from playwright.sync_api import sync_playwright
from shot import H
src=open('/tmp/v320/一念逍遙/測試版/tests/equip.spec.js',encoding='utf-8').read(); SDK=re.search(r'const SDK = `(.*?)`;',src,re.S)[1]
pet={"bag-di":"7","pet1-cur-grade":"靈品"}; pr=[{"id":1,"name":"甲","state":pet,"updated_at":5}]
cloud={"users/uA":{"chongwuSettings":pet,"chongwuPresets":pr,"chongwuPresetsBackup":pr,"chongwuUpdatedAt":1000,"chongwuDeviceId":"me","wanyaoguoSettings":{"in-progress":"42"},"wanyaoguoUpdatedAt":1000,"wanyaoguoDeviceId":"me","xinghenSettings":{"xh-attr-0":"5"},"xinghenUpdatedAt":1000,"xinghenDeviceId":"me","menuOrder":["chongwu","xinghen","wanyaoguo","shuaguai"],"menuOrderUpdatedAt":500}}
L={"currentUid":"uA","uA:chongwu.state.v1":pet,"uA:chongwu.presets.v1":pr,"uA:chongwu.baselineState.v1":pet,"uA:chongwu.updatedAt.v1":1000,"uA:chongwu.deviceId.v1":"me","uA:wanyaoguo.state.v1":{"in-progress":"42"},"uA:wanyaoguo.updatedAt.v1":1000,"uA:wanyaoguo.deviceId.v1":"me","uA:xinghen.state.v1":{"xh-attr-0":"5"},"uA:xinghen.updatedAt.v1":1000,"uA:xinghen.deviceId.v1":"me","uA:shuaguai.menuOrder.v1":{"order":["chongwu","xinghen","wanyaoguo","shuaguai"],"updatedAt":500},"__fakeUser":{"uid":"uA","email":"a@b.c","emailVerified":True},"__fakeCloud":cloud}
def run(pw,root,port,pages):
    srv=http.server.ThreadingHTTPServer(("127.0.0.1",port),functools.partial(H,directory=root));threading.Thread(target=srv.serve_forever,daemon=True).start()
    b=pw.chromium.launch();out={}
    for p in pages:
        c=b.new_context()
        def rt(r):
            u=r.request.url
            if "127.0.0.1" in u: r.continue_()
            elif "firebasejs" in u: r.fulfill(body=SDK if "app-compat" in u else "",content_type="application/javascript")
            else: r.abort()
        c.route("**/*",rt);q=c.new_page();errs=[];q.on("pageerror",lambda e:errs.append(str(e)))
        q.goto(f"http://127.0.0.1:{port}/"+urllib.parse.quote("一念逍遙/shared/version.js"));q.evaluate("L=>Object.entries(L).forEach(([k,v])=>localStorage.setItem(k,typeof v=='string'?v:JSON.stringify(v)))",L)
        q.goto(f"http://127.0.0.1:{port}/"+urllib.parse.quote("一念逍遙/"+p));q.wait_for_timeout(2600)
        ls=q.evaluate("Object.fromEntries(Object.entries(localStorage).filter(([k])=>!/lastSyncAt|announce|__fake/.test(k)))")
        out[p]=(ls,q.evaluate("JSON.parse(localStorage.getItem('__fakeCloud'))['users/uA']"),len(q.evaluate("window.__writes||[]")),errs,q.evaluate("[...document.querySelectorAll('.list a.tool h2')].map(e=>e.textContent)"))
        c.close()
    b.close();return out
P=["","刷怪計算機/","寵物計算機/","星痕計算機/","萬妖果計算機/"]
with sync_playwright() as pw:
    a=run(pw,"/tmp/sb2",8891,P);b=run(pw,"/tmp/v320",8892,P+["裝備計算機/"])
norm=lambda d:{k:v for k,v in d.items() if "deviceId" not in k and "DeviceId" not in k}
for p in P: print(p or "目錄","本機相同",norm(a[p][0])==norm(b[p][0]),"雲端相同",norm(a[p][1])==norm(b[p][1]),"寫入次數",a[p][2],b[p][2],"錯誤",a[p][3],b[p][3])
print("目錄順序",a[""][4],"→",b[""][4])
e=b["裝備計算機/"]; print("第一次開裝備頁：既有雲端欄位不變",all(e[1].get(k)==v for k,v in cloud["users/uA"].items()),"新增欄位",sorted(set(e[1])-set(cloud["users/uA"])),"寫入",e[2],e[3])

import subprocess,time,re,urllib.parse as u,json
from playwright.sync_api import sync_playwright
spec=open('/home/claude/vb2/一念逍遙/測試版/tests/data-import.spec.js',encoding='utf-8').read()
fake=re.search(r'function fakeInit\(cfg\) \{[\s\S]*?\n\}\n',spec).group(0)
P=u.quote('一念逍遙/測試版')+'/'
U={'uid':'u1','email':'jerry10655156@gmail.com','emailVerified':True}
cfg={'user':U,'data':{'users/u1':{'settings':{'level':10},'presets':[]},'users-test/u1':{'testSettings':{'level':5},'testPresets':[]}},'local':{'changelogRead:test':'999999'}}
B='dataImport.backup:test:u1'
STATE="()=>({還原:[...document.querySelectorAll('.di-restore')].map(e=>e.textContent.slice(0,14)),匯出:[...document.querySelectorAll('.di-export-entry')].map(e=>e.textContent.slice(0,14)),封存鈕:!!document.querySelector('.di-archive-pending'),錯誤:[...document.querySelectorAll('.di-box span')].map(e=>e.textContent).filter(t=>/讀取失敗|尚無/.test(t)),訊息:document.querySelector('.di-msg').textContent,值:window.__fakeDI.get('users-test/u1').testSettings})"
with sync_playwright() as p:
  b=p.chromium.launch()
  for tag,root,port in (('71127ab','/home/claude/vbwt',4211),('3eb7ec3','/home/claude/vb2',4212)):
    s=subprocess.Popen(['python3','-I','-m','http.server',str(port),'--bind','127.0.0.1','--directory',root],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
    def op():
      c=b.new_context();c.route(re.compile(r'^(?!http://127\.0\.0\.1).*'),lambda r:r.abort())
      c.add_init_script(fake+';fakeInit('+json.dumps(cfg)+');window.__full=false;(()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.__full&&k.startsWith("dataImport.backup")&&!k.endsWith(".pending"))throw new Error("QuotaExceededError");return o.call(this,k,v)}})()')
      pg=c.new_page();pg.errs=[];pg.on('pageerror',lambda e:pg.errs.append(str(e)[:90]));pg.on('dialog',lambda d:d.accept())
      pg.goto(f'http://127.0.0.1:{port}/'+P);pg.locator('.di-entry').click();pg.locator('.di-go').wait_for();return pg
    def imp(pg):
      pg.locator('.di-setting-shuaguai, .di-strategy-shuaguai').first.select_option('source') if pg.locator('.di-setting-shuaguai, .di-strategy-shuaguai').count() else pg.evaluate("()=>{const x=[...document.querySelectorAll('.di-box select')].find(e=>[...e.options].some(o=>o.value==='source')&&!e.classList.contains('di-dir'));x.value='source';x.dispatchEvent(new Event('change',{bubbles:true}))}")
      pg.locator('.di-go').click();pg.wait_for_timeout(700)
    pg=op();imp(pg);print(tag,'1 正常匯入',pg.evaluate(STATE))
    pg.evaluate("k=>localStorage.setItem(k,'{broken')",B+'.rolling');pg.locator('.di-close').click();pg.evaluate("document.querySelector('.di-entry').click()");pg.wait_for_timeout(700)
    print(tag,'2 只有滾動槽損毀',pg.evaluate(STATE))
    pg=op();pg.evaluate("window.__full=true");imp(pg);print(tag,'3 匯入成功但轉入失敗',pg.evaluate(STATE))
    if pg.locator('.di-archive-pending').count():
      pg.locator('.di-archive-pending').click();pg.wait_for_timeout(500);print(tag,'4 空間不足時按封存',pg.evaluate(STATE)['訊息'],'| 未捕捉例外',pg.errs)
    def reop(pg):
      pg.locator('.di-close').click();pg.evaluate("document.querySelector('.di-entry').click()");pg.wait_for_timeout(700)
    # 5 rolling broken: try import again, and restore original
    pg=op();imp(pg);pg.evaluate("k=>localStorage.setItem(k,'{broken')",B+'.rolling');pg.evaluate("window.__v=JSON.stringify(window.__fakeDI.get('users-test/u1'))");reop(pg)
    if pg.locator('.di-restore').count():
      pg.locator('.di-restore').first.click();pg.wait_for_timeout(600);print(tag,'5 滾動損毀時還原原始',pg.evaluate(STATE)['訊息'],'| 資料未變',pg.evaluate("window.__v===JSON.stringify(window.__fakeDI.get('users-test/u1'))"),'| 滾動原字串',pg.evaluate("k=>localStorage.getItem(k)",B+'.rolling'),pg.errs)
    # 6 archive broken: restore original must work
    pg=op();imp(pg);pg.evaluate("k=>localStorage.setItem(k,'{broken')",B+'.archive');reop(pg);print(tag,'6 封存損毀',pg.evaluate(STATE))
    if pg.locator('.di-restore').count():
      pg.locator('.di-restore').first.click();pg.wait_for_timeout(700);x=pg.evaluate(STATE);print(tag,'6b 還原原始',x['訊息'],x['值'],pg.errs)
    # 7 pending / original / legacy broken
    for sl in ('.pending','.original',''):
      pg=op();imp(pg)
      if sl=='': pg.evaluate("k=>localStorage.removeItem(k)",B+'.original')
      pg.evaluate("k=>localStorage.setItem(k,'{broken')",B+sl);reop(pg);x=pg.evaluate(STATE);print(tag,'7 損毀',sl or '舊key',x['錯誤'],x['還原'],x['匯出'],pg.errs)
    # 8 archive broken + archive click
    pg=op();pg.evaluate("window.__full=true");imp(pg)
    pg.evaluate("window.__full=false");pg.evaluate("k=>localStorage.setItem(k,'{broken')",B+'.archive');reop(pg)
    if pg.locator('.di-archive-pending').count():
      pg.locator('.di-archive-pending').click();pg.wait_for_timeout(500);print(tag,'8 封存損毀時按封存',pg.evaluate(STATE)['訊息'],'| pending在',pg.evaluate("k=>!!localStorage.getItem(k)",B+'.pending'),pg.errs)
    # 9 after quota cleared, next import settles
    pg=op();pg.evaluate("window.__full=true");imp(pg);pg.evaluate("window.__full=false");pg.evaluate("window.__fakeDI.set?0:0");reop(pg)
    pg.locator('.di-go').click();pg.wait_for_timeout(700);print(tag,'9 空間恢復後再匯入',pg.evaluate(STATE),pg.errs)
    s.terminate()
  b.close()

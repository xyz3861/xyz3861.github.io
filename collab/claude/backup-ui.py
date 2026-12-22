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
  for tag,root,port in (('989b67d','/home/claude/vbwt',4201),('71127ab','/home/claude/vb2',4202)):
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
    s.terminate()
  b.close()

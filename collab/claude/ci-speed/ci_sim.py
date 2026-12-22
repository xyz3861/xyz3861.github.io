import json,subprocess,re,itertools,heapq,statistics as S,os,pickle
from datetime import datetime as D
R='xyz3861/xyz3861.github.io';P=lambda s:D.fromisoformat(s.replace('Z','+00:00'))
C='/tmp/ci_jobs.pkl'
if os.path.exists(C): runs=pickle.load(open(C,'rb'))
else:
  runs={}
  for run in ('50987437386','50985550642','50981668745','50970393868'):
    js=json.loads(subprocess.run(['gh','run','view',run,'-R',R,'--json','jobs,number,createdAt,updatedAt'],capture_output=True,text=True).stdout)
    L=[]
    for j in js['jobs']:
      d=(P(j['completedAt'])-P(j['startedAt'])).seconds
      st={s['name']:(P(s['completedAt'])-P(s['startedAt'])).seconds for s in j['steps'] if s.get('completedAt') and s.get('startedAt')}
      m=re.match(r'test \((ui|cross), round (\d), (\w+)\)',j['name']);t=[]
      if m:
        log=re.sub(r'\x1b\[[0-9;]*m','',subprocess.run(['gh','api',f"repos/{R}/actions/jobs/{j['databaseId']}/logs"],capture_output=True,text=True).stdout)
        for x in re.finditer(r'[✓✘]\s+\d+ \[\w+\] › (\S+?):(\d+):\d+ › (.*?) \((\d+(?:\.\d+)?)(ms|s|m)\)',log): t.append((x[1],int(x[2]),float(x[4])*{'ms':.001,'s':1,'m':60}[x[5]]))
      L.append(dict(name=j['name'],k=(m[1],int(m[2]),m[3]) if m else None,d=d,st=st,t=t))
    runs[js['number']]=((P(js['updatedAt'])-P(js['createdAt'])).seconds,L)
  pickle.dump(runs,open(C,'wb'))
def step(j,s): return next((v for k,v in j['st'].items() if k.startswith(s)),0)
def cb(j,order=None):
  t=[x for x in j['t'] if 'cross-browser' in x[0]]
  if order:
    ls=sorted({x[1] for x in t});t=[x for l in order for x in t if x[1]==l]+[x for x in t if x[1] not in order]
  else: t=sorted(t,key=lambda x:x[1])
  return [x[2] for x in t]
def parts(q,n):
  o=0;r=[]
  for i in range(n):
    z=len(q)//n+(i<len(q)%n);r.append(sum(q[o:o+z]));o+=z
  return r
def sched(js,cap=20,start=8):
  h=[start]*cap;heapq.heapify(h);e=0
  for d in js:
    s=heapq.heappop(h);heapq.heappush(h,s+d);e=max(e,s+d)
  return e+9
# 找 cross 區塊順序（以 webkit 四輪中位、兩片/三片最大值最小）
wk=[j for _,L in runs.values() for j in L if j['k'] and j['k'][0]=='cross' and j['k'][2]=='webkit']
lines=sorted({x[1] for x in wk[0]['t'] if 'cross-browser' in x[0]});print('區塊行號',lines,[sum(1 for x in wk[0]['t'] if x[1]==l and 'cross-browser' in x[0]) for l in lines])
def best(n):
  b=None
  # 只移動整個區塊到其他位置（單一搬移）
  for l in lines:
    rest=[x for x in lines if x!=l]
    for p in range(len(lines)):
      o=rest[:p]+[l]+rest[p:];m=S.median(max(parts(cb(j,o),n)) for j in wk)
      if b is None or m<b[0]-.5:b=(m,o,l,p)
  return b
for n in(2,3): print(n,'片 現況最大',round(S.median(max(parts(cb(j),n)) for j in wk)),'單一搬移最佳',best(n))
o2=best(2)[1];o3=best(3)[1]
def model(L,ui=1,rules=False,cross=None,slow=1.0):
  out=[]
  for j in L:
    if not j['k']:
      if j['name'].startswith('checks'): out.append((2,j['d']))
      continue
    su,_,b=j['k'];d=j['d']
    if su=='ui':
      if b=='webkit' and ui>1:
        ts=step(j,'Playwright 瀏覽器測試');q=[x[2] for x in sorted(j['t'])];tot=sum(q)
        for p in parts(q,ui): out.append((0,d-ts+ts*p/tot+3))
        continue
      if b=='chromium' and rules: d+=12+70
      out.append((1 if b!='chromium' else 2,d))
    else:
      if b=='chromium' and rules: d-=step(j,'Firebase Emulator Rules')
      if cross:
        n,o=cross;old=max(parts(cb(j),2));d+=max(parts(cb(j,o),n))*slow-old
      out.append((0,d))
  out.sort(key=lambda x:x[0]);return sched([d for _,d in out]),len(out),max(d for _,d in out)
sc={'現況(模型)':{},'只拆 UI webkit 2 片':dict(ui=2),'只調 cross 順序':dict(cross=(2,o2)),'A: UI 2片+cross 換順序+Rules 移走':dict(ui=2,rules=True,cross=(2,o2)),
 'B: A 但 cross 3片(無爭搶)':dict(ui=2,rules=True,cross=(3,o3)),'B: 3片(慢15%)':dict(ui=2,rules=True,cross=(3,o3),slow=1.15),'B: 3片(慢30%)':dict(ui=2,rules=True,cross=(3,o3),slow=1.3)}
print('實際',{k:v[0] for k,v in runs.items()})
for k,a in sc.items():
  r=[model(L,**a) for _,L in runs.values()];print(f"{k:38} 完成 {[round(x[0]) for x in r]} 中位 {S.median(x[0] for x in r):.0f}s  jobs {r[0][1]}")

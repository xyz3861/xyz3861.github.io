import re,pickle,statistics as S,sys
src=open('/home/claude/review/ci_sim.py',encoding='utf-8').read().split("sc={")[0];exec(src)
ids=[]
for i in(1,2,3):
  ids.append({(m[1],int(m[2])*1,m[3].strip()) for m in re.finditer(r'› (\S+?):(\d+):\d+ › (.*)',open(f'/tmp/s{i}.txt',encoding='utf-8').read())})
key=[{(a,b) for a,b,_ in s} for s in ids]
def frac(j):
  # 同一行號可能跨片，按該行在各片的數量比例分配
  import collections
  cnt=[collections.Counter((a,b) for a,b,_ in s) for s in ids];tot=[0,0,0]
  for f,l,v in j['t']:
    n=sum(c[(f,l)] for c in cnt)
    for i in range(3): tot[i]+=v*cnt[i][(f,l)]/n
  s=sum(tot);return [x/s for x in tot]
print('webkit UI 三片占比',[round(x,2) for x in S.multimode([0]) and frac(next(j for _,L in runs.values() for j in L if j['k']==('ui',1,'webkit')))])
def model2(L,ui,rules,cross,slow=1.0,crs=None):
  J={};R=[]
  for j in L:
    if j['k']:J[j['k']]=j['d']
    elif j['name'].startswith('checks'):J['checks']=j['d']
  for j in L:
    if not j['k']:continue
    su,r,b=k=j['k']
    if su=='ui' and b=='webkit' and ui:
      f=frac(j);ts=step(j,'Playwright 瀏覽器測試');J[k]+=-ts*f[ui-1]+3
      J[('ui',r,'chromium')]+=ts*f[ui-1]+step(j,'安裝 webkit')+8
    if su=='cross' and b=='chromium' and rules:
      x=step(j,'Firebase Emulator Rules');J[k]-=x;J['checks']+=x+(10 if r==1 else 0)
    if su=='cross' and cross:
      n,o=cross;J[k]+=max(parts(cb(j,o),n))*slow-max(parts(cb(j),2))
  t=max(J.values());w=max(J,key=J.get);return 8+t+9,w,J
def show(n,**a):
  r=[model2(L,**a) for _,L in runs.values()];print(f"{n:34}",[round(x[0]) for x in r],'中位',round(S.median(x[0] for x in r)),'最慢',[x[1] if isinstance(x[1],str) else '-'.join(map(str,x[1])) for x in r],'checks',round(r[0][2]['checks']))
print('實際',[v[0] for v in runs.values()])
show('現況',ui=0,rules=False,cross=None)
for s in(1,2,3): show(f'只做① 第{s}片移到 chromium',ui=s,rules=False,cross=None)
show('只做③ cross 換順序',ui=0,rules=False,cross=(2,o2))
show('①+② (純 YAML)',ui=3,rules=True,cross=None)
show('①+②+③',ui=3,rules=True,cross=(2,o2)); show('①(第1片)+②+③',ui=1,rules=True,cross=(2,o2))
for s in(1,1.15,1.3): show(f'①+②+④ cross 三片 慢{s}',ui=3,rules=True,cross=(3,o3),slow=s)

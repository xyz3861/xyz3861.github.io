import json
from oracle import cost,cap,REALMS
RED=[0,5,10,15,20,25,30,35]
single=[]
for r in range(8):
    ms=REALMS[r][3]; LV=[0,1,9,10,19,20,40,100,140,180,199,200,219,220,221,229,230,239,240,259,260,269,270,280]
    for s in sorted({0,1,ms-1,ms}):
        for l in sorted({x for x in LV if x<=cap(r,s)}|{cap(r,s)}):
            for x,a in ((0,0),(1,0),(1,4),(1,7)):
                single.append({"realm":REALMS[r][0],"s":s,"l":l,"xianmo":x,"red":RED[a],"dust":int(cost(r,s,l,x,RED[a])[0]),"stone":int(cost(r,s,l,x,RED[a])[1]),"jade":cost(r,s,l,x,RED[a])[2],"marrow":cost(r,s,l,x,RED[a])[3]})
def total(side,over):
    t=[0]*4
    for i in range(9):
        o=over.get(i,{}); s=min(o.get("s",side["s"]),REALMS[side["r"]][3]); l=min(o.get("l",side["l"]),cap(side["r"],s))
        x= i in (3,4,5) and (i-3)<side["x"]
        c=cost(side["r"],s,l,x,RED[side["a"]] if x else 0); t=[p+q for p,q in zip(t,c)]
    return [int(v) for v in t]
def scen(name,cur,tar,oc={},ot={}):
    h,n=total(cur,oc),total(tar,ot); d=[b-a for a,b in zip(h,n)]
    made=min(max(-d[2],0)//4,max(d[3],0)); d[2]+=made*4; d[3]-=made
    S=lambda z:{"realm":REALMS[z["r"]][0],"s":z["s"],"l":z["l"],"red":RED[z["a"]],"xianmo":z["x"]}
    return {"name":name,"cur":S(cur),"tar":S(tar),"overCur":oc,"overTar":ot,"have":h,"need":n,"diff":d,"marrowMadeFromJade":made}
g=lambda r,s,l,a=0,x=0:dict(r=r,s=s,l=l,a=a,x=x)
sc=[scen("全空",g(0,0,0),g(0,0,0)),
 scen("同境界升級、無仙魔",g(1,2,150),g(1,5,220)),
 scen("換境界：目前玉、目標玉",g(4,3,190,0,1),g(5,5,230,4,3)),
 scen("多的玉合成髓（剛好抵完髓、玉有剩）",g(5,5,230,7,3),g(6,2,200,0,0)),
 scen("多的玉合成髓（部分抵、髓仍缺）",g(1,3,200),g(7,4,260,0,1)),
 scen("多的玉合成髓（少量髓）",g(5,5,230,0,3),g(6,1,120)),
 scen("髓不能變回玉",g(7,6,280),g(5,5,230)),
 scen("古寶目前目標不同",g(4,4,210,2,3),g(4,5,220,7,3)),
 scen("單件覆寫、超限壓回、與整套同值",g(4,4,180,0,1),g(5,4,200,1,2),{0:{"l":199},3:{"s":2,"l":999}},{3:{"s":1},8:{"l":200}}),
 scen("太乙滿級",g(6,0,0),g(6,6,260,7,3)),
 scen("大羅滿級",g(7,0,0),g(7,6,280,7,3))]
json.dump({"note":"順序 [靈塵, 鑄器石, 補天玉, 補天玉髓]；diff 正=缺、負=多（已含玉合成髓）；格 0-2 裝備、3-8 法寶，仙魔由 3 起","single":single,"scenarios":sc},open("equipment-cases.json","w"),ensure_ascii=False,separators=(",",":"))
print(len(single),len(sc))
for z in sc: print(z["name"],z["have"],z["need"],z["diff"],z["marrowMadeFromJade"])

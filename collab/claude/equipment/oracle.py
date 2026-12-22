# 裝備計算機：獨立驗算（不看草圖程式，照規格文件重寫；整數／分數運算，無浮點誤差）
from fractions import Fraction as F
import json, sys
REALMS=[("返虛",40,170,5,20,"玉"),("合體",50,220,5,60,"玉"),("大乘",60,220,5,100,"玉"),("渡劫",70,220,5,150,"玉"),
        ("真仙",80,220,5,200,"玉"),("金仙",90,230,5,240,"玉"),("太乙",100,260,6,80,"髓"),("大羅",110,280,6,100,"髓")]
# 每次扣鑄器石的「單段」倍數（由累計表相減後逐段累加，避免直接抄累計）
STEP={10:F(1),20:F(2),40:F(4),60:F(6),80:F(8),100:F(11),120:F(14),140:F(33,2),160:F(19),180:F(43,2),200:F(24),220:F(53,2),240:F(30),260:F(60),280:F(90)}
JM=[1,5,10,20,40,60]
def cap(r,s): return REALMS[r][2]-10*(REALMS[r][3]-s)
def cost(r,s,l,xianmo=False,red=0):
    name,k,mx,ms,j1,kind=REALMS[r]
    assert 0<=s<=ms and 0<=l<=cap(r,s)
    # 221 級起每級 +10k：閉式
    a=min(l,220); b=max(l-220,0)
    dust=F(k*a*(a+1)//2 + k*(220*b+5*b*(b+1)))
    stone=sum((2*k*v for lv,v in STEP.items() if l>=lv and not(name=="太乙" and lv==260)),F(0))
    if xianmo: dust*=F(100-red,100); stone*=F(100-red,100)
    jade=0
    for i in range(1,s+1):
        dust+=2*k*100*i; stone+=2*k*3*i; jade+=j1*JM[i-1]
    m=2 if xianmo else 1
    return [dust*m,stone*m,jade*m if kind=="玉" else 0,jade*m if kind=="髓" else 0]
if __name__=="__main__":
    out=[]
    for r in range(8):
        for s in range(REALMS[r][3]+1):
            for l in range(cap(r,s)+1):
                out.append([r,s,l,0,0]+[float(v) for v in cost(r,s,l)])
                for i,red in enumerate([0,5,10,15,20,25,30,35]):
                    out.append([r,s,l,1,i]+[float(v) for v in cost(r,s,l,True,red)])
    json.dump(out,open("oracle.json","w"))
    print("組合數",len(out))
    a=cost(4,5,199);b=cost(4,5,200);print("真仙199→200 靈塵/鑄器石",int(b[0]-a[0]),int(b[1]-a[1]),"（遊戲 16000／3840）")
    a=cost(4,2,190,True);b=cost(4,3,190,True);print("真仙仙魔精煉2→3",[int(y-x) for x,y in zip(a,b)],"（遊戲 96000／2880／4000）")
    print("大羅滿級鑄器石",int(cost(7,6,280)[1]),"（消耗表各段相加 87230）")

import re,glob,subprocess
R='/tmp/v320/一念逍遙/'; T=R+'測試版/'
rd=lambda p:open(p,encoding='utf-8').read()
def wr(p,s): open(p,'w',encoding='utf-8').write(s)
def edit(p,pairs):
    s=rd(p)
    for a,b,n in pairs:
        assert s.count(a)==n,(p,s.count(a),a[:100]); s=s.replace(a,b)
    wr(p,s)
# 1) 既有 8 個正式頁：隔離、同步代號、側欄；首頁卡片；排序；版號
pages=[p for p in glob.glob(R+'**/index.html',recursive=True) if '/測試版/' not in p]; assert len(pages)==8
for p in pages:
    s=rd(p); m=re.search(r'<a href="([^"]*)寵物計算機/" class="sub(?: active)?">寵物計算機</a>',s)
    edit(p,[("|chongwu\\.)/;","|chongwu\\.|zhuangbei\\.)/;",1),
     ("    if(p.indexOf('寵物計算機')>=0)return 'chongwu';\n","    if(p.indexOf('寵物計算機')>=0)return 'chongwu';\n    if(p.indexOf('裝備計算機')>=0)return 'zhuangbei';\n",1),
     (m[0],m[0]+f'<a href="{m[1]}裝備計算機/" class="sub">裝備計算機</a>',1)])
    s=rd(p); s,n=re.subn(r'(shared/(?:menu-order|version)\.js\?v=)\w+',r'\g<1>20261223d',s); assert n==2,(p,n); wr(p,s)
DESC="填整套與單件的目前、目標祭煉和精煉，算出靈塵、鑄器石、補天玉還缺或多出多少。"
s=rd(R+'index.html'); card=re.search(r'    <a class="tool" href="寵物計算機/">.*?</a>\n',s,re.S)[0]
new=card.replace('寵物計算機','裝備計算機'); new=re.sub(r'<p>.*?</p>',f'<p>{DESC}</p>',new)
edit(R+'index.html',[(card,card+new,1),("刷怪、萬妖果、星痕、寵物四個計算機","刷怪、萬妖果、星痕、寵物、裝備五個計算機",2)])
edit(R+'shared/menu-order.js',[('"xinghen", "chongwu"];','"xinghen", "chongwu", "zhuangbei"];',1),('    ["寵物計算機", "chongwu"]\n','    ["寵物計算機", "chongwu"],\n    ["裝備計算機", "zhuangbei"]\n',1),("與四計算機分開","與五計算機分開",1)])
edit(R+'shared/version.js',[("var V='v3.1.2'","var V='v3.2.0'",1),("正式版本 v3.1.2（","正式版本 v3.2.0（",1),("v3.1.2 於 2026-12-23 定案）","v3.1.2、v3.2.0 於 2026-12-23 定案）",1)])
# 2) 正式版裝備頁：由測試版裝備頁換環境設定，外殼取自正式版寵物頁
pet=rd(R+'寵物計算機/index.html'); s=rd(T+'裝備計算機/index.html')
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:120]); s=s.replace(a,b)
rep("測試版裝備計算機：","裝備計算機：",2); rep("裝備計算機（測試版）｜一念逍遙","裝備計算機｜一念逍遙",2)
rep("%E6%B8%AC%E8%A9%A6%E7%89%88/","")
rep("<title>",'<link rel="preconnect" href="https://www.gstatic.com">\n<title>')
s,n=re.subn(r"@import url\('https://fonts[^\n]*\n","",s); assert n==1
rep("/* test env storage module: test: namespace, UID isolation, no legacy import */","/* formal namespace storage module:, UID isolation, no legacy import */")
rep("getItem('test:currentUid')","getItem('currentUid')"); rep("setItem('test:currentUid'","setItem('currentUid'")
rep("return PRIV.test(k)?'test:'+uid+':'+k:'test:'+k;","return PRIV.test(k)?''+uid+':'+k:''+k;")
rep("測試版專屬命名空間","正式版專屬命名空間"); rep("return 'test:shuaguai.lastSyncAt.'","return 'shuaguai.lastSyncAt.'")
nav=re.search(r'<nav class="sidebar".*?</nav>',pet,re.S)[0].replace('class="sub active">寵物計算機','class="sub">寵物計算機').replace('<a href="../裝備計算機/" class="sub">','<a href="../裝備計算機/" class="sub active">'); assert nav.count('sub active')==1
s,n=re.subn(r'<nav class="sidebar".*?</nav>',lambda m:nav,s,flags=re.S); assert n==1
s,n=re.subn(r'<script src="\.\./shared/menu-order\.js[^>]*></script>','<script src="../shared/menu-order.js?v=X" defer></script>',s); assert n==1
rep('<div class="wrap">','<main class="wrap">')
i=s.index('id="out-diff"'); j=s.index('\n</div>\n',i); s=s[:j]+'\n</main>\n'+s[j+len('\n</div>\n'):]
rep('.doc("announcement-test")','.doc("announcement")'); rep('collection("users-test")','collection("users")',2)
s=s.replace('testZhuangbei','zhuangbei')
rep('<script src="../shared/changelog.js?v=20261223c"></script><script src="../shared/data-import.js?v=20261223c"></script>\n','')
ver=dict(re.findall(r'((?:shared/)?[\w-]+\.(?:js|css))\?v=(\w+)',pet))
s=re.sub(r'((?:shared/)?[\w-]+\.(?:js|css))\?v=\w+',lambda m:m[1]+'?v='+ver[m[1]],s)
import os; os.makedirs(R+'裝備計算機',exist_ok=True); wr(R+'裝備計算機/index.html',s)
for m in re.finditer(r'.*(測試版|test[:\-A-Z]|-test).*',s): print('  殘留?',m[0].strip()[:140])
# 3) 日誌（在測試版的資料檔）與快取
edit(T+'shared/changelog-history-data.js',[('''  "source": "v3.1.2發布結案"
 },
''','''  "source": "v3.1.2發布結案"
 },
 {
  "env": "formal",
  "version": "v3.2.0",
  "newVersion": "v3.2.0",
  "date": "2026-12-23",
  "title": "新增裝備計算機",
  "items": [
   {
    "category": "新增",
    "text": "填目前與目標的祭煉、精煉，算出靈塵、鑄器石、補天玉、補天玉髓還缺或多出多少；可儲存方案，也能用連結分享給別人看"
   }
  ],
  "source": "v3.2.0發布結案"
 },
''',1)])
for f in subprocess.run(['grep','-rl','20261223c',T],capture_output=True,text=True).stdout.split():
    wr(f,rd(f).replace('20261223c','20261223d'))
# 4) 測試
edit(T+'tests/formal-auth.test.js',[('t("正式版 html/js 檔案共 18 個（第一批 17＋本批新增 shared/custom-select.js）", srcFiles.length === 18);','t("正式版 html/js 檔案共 19 個（v3.2.0 新增裝備計算機頁）", srcFiles.length === 19);',1)])
edit(T+'tests/changelog.test.js',[("公開筆數4/3/13/14/8","公開筆數4/3/14/14/8",1),('v3: ["追蹤我的回報", 13]','v3: ["追蹤我的回報", 14]',1),('t("51筆定案新編號映射與錨點", histData.length === 51','t("52筆定案新編號映射與錨點", histData.length === 52',1),
 ("51筆玩家視角42公開","52筆玩家視角43公開",1),("histData.length === 51 && vis.length === 42","histData.length === 52 && vis.length === 43",1),('searchHistory(mergedHist, "").length === 42','searchHistory(mergedHist, "").length === 43',1),("正式版 v3.0.0–v3.1.2","正式版 v3.0.0–v3.2.0",1)])
edit(T+'tests/first-login-presets.spec.js',[(', testOnly: true }',' }',1),("CALCS.filter((c) => base.env || !c.testOnly)) { // 裝備尚未進正式版","CALCS) {",1)])
edit(T+'CHANGELOG.md',[("## 未發布\n","## 未發布\n\n- 2026-12-23 正式版 v3.2.0：裝備計算機升正式版（由測試版 v5.2.0 換環境設定產生，計算與操作程式相同）；測試版快取 20261223d。\n",1)])
a='console.log(`裝備計算機：'
edit(T+'tests/equip.test.js',[(a,'''/* 正式版：由測試版換環境設定而來，計算與操作程式必須逐字相同，且不得碰測試版資料 */
const FORMAL = path.join(BASE, "..");
const fh = fs.readFileSync(path.join(FORMAL, "裝備計算機/index.html"), "utf8");
const block = (h) => h.slice(h.indexOf("/*__EQUIP_PURE_START__*/"), h.indexOf("</script>", h.indexOf("/*__EQUIP_PURE_START__*/")));
t("正式版計算與操作程式與測試版逐字相同", block(html).length > 10000 && block(fh) === block(html));
for (const bad of ["testZhuangbei", "users-test", "'test:", '"test:', "announcement-test", "data-import", "changelog.js", "裝備計算機（測試版）", "@import"]) t("正式版無測試命名 " + bad, !fh.includes(bad));
t("正式版 head 無測試版字樣", !fh.slice(0, fh.indexOf("</head>")).includes("測試版"));
t("正式版雲端欄位", ["Settings", "Presets", "DeletedPresets", "PresetsBackup", "UpdatedAt", "DeviceId"].every((k) => fh.includes("zhuangbei" + k)) && fh.split('db.collection("users")').length === 3);
t("正式版標題與外殼", fh.includes("<title>裝備計算機｜一念逍遙</title>") && fh.includes('<main class="wrap">') && fh.includes('aria-label="主要導覽"'));
const fpages = fs.readdirSync(FORMAL, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^(測試版|shared)$/.test(e.name)).flatMap((e) => walk(path.join(FORMAL, e.name))).concat(path.join(FORMAL, "index.html"));
t("正式版 9 頁", fpages.length === 9);
for (const p of fpages) {
  const s = fs.readFileSync(p, "utf8"), rel = "正式版 " + path.relative(FORMAL, p), re = s.match(/var PRIV=(\\/\\^.*\\/);/);
  t(rel + " 裝備資料依帳號隔離", !!re && new RegExp(re[1].slice(1, -1)).test("zhuangbei.state.v1"));
  t(rel + " 同步時間分開", s.includes("if(p.indexOf('裝備計算機')>=0)return 'zhuangbei';"));
  t(rel + " 側欄有裝備", (s.match(/裝備計算機\\/" class="sub(?: active)?">裝備計算機<\\/a>/g) || []).length === 1);
  t(rel + " 快取已更新", s.includes("shared/menu-order.js?v=20261223d") && s.includes("shared/version.js?v=20261223d"));
}
const fmo = fs.readFileSync(path.join(FORMAL, "shared/menu-order.js"), "utf8");
t("正式版目錄排序含裝備", fmo.includes('"chongwu", "zhuangbei"];') && fmo.includes('["裝備計算機", "zhuangbei"]'));
'''+a,1)])
# spec：同一套測試跑測試版與正式版
s=rd(T+'tests/equip.spec.js')
rep('const URL_EQ = BASE + encodeURIComponent("裝備計算機") + "/";\n','''const FORMAL_BASE = /\\/(測試版|%E6%B8%AC%E8%A9%A6%E7%89%88)\\/$/i.test(BASE) ? new URL("../", BASE).href : BASE;
for (const SITE of [{ name: "測試版", base: BASE, ns: "test:", users: "users-test/", f: "testZhuangbei" }, { name: "正式版", base: FORMAL_BASE, ns: "", users: "users/", f: "zhuangbei" }]) {
test.describe(SITE.name, () => {
const URL_EQ = SITE.base + encodeURIComponent("裝備計算機") + "/";
''')
rep('localStorage.getItem("test:" + u + ":zhuangbei.state.v1")), uid)','localStorage.getItem(u + ":zhuangbei.state.v1")), SITE.ns + uid)')
rep('["users-test/" + u], uid)','[u], SITE.users + uid)')
s=re.sub(r'\.testZhuangbei(\w+)',r'[SITE.f + "\1"]',s); s=s.replace('?.[SITE.f','?.[SITE.f').replace('{})[SITE.f','{})[SITE.f')
rep('localStorage.setItem("__fakeCloud", JSON.stringify({ "users-test/uA": { testChongwuSettings: { "bag-di": "7" }, other: 1 } })); window.__login("uA"); });','localStorage.setItem("__fakeCloud", JSON.stringify({ [u]: { otherCalcSettings: { "bag-di": "7" }, other: 1 } })); window.__login("uA"); }, SITE.users + "uA");')
s=s.replace('page.evaluate(() => { localStorage.setItem("__fakeCloud"','page.evaluate((u) => { localStorage.setItem("__fakeCloud"')
rep('doc.testChongwuSettings','doc.otherCalcSettings')
rep('page.evaluate((p) => { localStorage.setItem("__fakeCloud", JSON.stringify({ "users-test/uA": { testZhuangbeiSettings: { "cur-realm": "4", "cur-star": "3", "cur-lv": "180" }, testZhuangbeiPresets: [p], testZhuangbeiUpdatedAt: 1700000000000, testZhuangbeiDeviceId: "other" } })); window.__login("uA"); }, preset);',
 'page.evaluate(([p, u, f]) => { localStorage.setItem("__fakeCloud", JSON.stringify({ [u]: { [f + "Settings"]: { "cur-realm": "4", "cur-star": "3", "cur-lv": "180" }, [f + "Presets"]: [p], [f + "UpdatedAt"]: 1700000000000, [f + "DeviceId"]: "other" } })); window.__login("uA"); }, [preset, SITE.users + "uA", SITE.f]);')
s=s.rstrip('\n')+'\n});\n}\n'
wr(T+'tests/equip.spec.js',s)

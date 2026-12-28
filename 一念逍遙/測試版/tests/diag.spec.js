const { test } = require("@playwright/test");
require("./isolate-online").isolateOnline(test);
const F="http://127.0.0.1:4173/"+encodeURIComponent("一念逍遙")+"/";
for(let i=0;i<60;i++) test("d"+i, async({page})=>{
  await page.addInitScript(()=>{ const O=window.IntersectionObserver; window.__io=[]; window.__sc=0; window.__raf=0; addEventListener("scroll",()=>window.__sc++,{passive:true,capture:true});
    (function f(){window.__raf++;requestAnimationFrame(f)});
    window.IntersectionObserver=function(cb,o){return new O(function(e,x){e.forEach(v=>window.__io.push([Math.round(performance.now()),v.isIntersecting,Math.round(v.boundingClientRect.top),scrollY]));return cb.apply(this,arguments)},o)}; });
  for(const [w,d] of [[320,"刷怪計算機"],[320,"萬妖果計算機"],[360,"寵物計算機"],[430,"裝備計算機"]]){
    await page.setViewportSize({width:w,height:760}); await page.goto(F+encodeURI(d+"/")); await page.locator("#btn-share").waitFor();
    const s0=await page.evaluate(()=>{const t=Math.round(performance.now()),h=document.documentElement.scrollHeight;window.scrollTo(0,600);return {t,h,y:scrollY,io:window.__io.length}});
    let ok=false; for(let k=0;k<30&&!ok;k++){ok=await page.evaluate(()=>document.getElementById("top-bar").classList.contains("stuck")); if(!ok) await page.waitForTimeout(100);}
    if(!ok){ const s=()=>page.evaluate(()=>({now:Math.round(performance.now()),y:scrollY,h:document.documentElement.scrollHeight,sc:window.__sc,io:window.__io.slice(-6),mark:Math.round(document.getElementById("top-bar").previousElementSibling.getBoundingClientRect().top),vis:document.visibilityState,stuck:document.getElementById("top-bar").className}));
      const a=await s(); await page.evaluate(()=>window.scrollBy(0,40)); await page.waitForTimeout(600); const b=await s();
      console.log("MISS",d,w,JSON.stringify({s0,a,b})); }
  }
  console.log("DONE");
});

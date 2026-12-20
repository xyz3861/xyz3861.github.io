// 正式候選樹功能回歸（Playwright 實際操作候選樹，本機伺服器、封鎖外部網路）
// 執行：CI 由 tests/emulator/run.sh 第六段執行（static-server 服務 repo 根目錄）；本機 BASE=http://127.0.0.1:8931 node formal-candidate-functional.spec.js
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8931';
let pass = 0, fail = 0;
const t = (n, c, extra) => { c ? pass++ : fail++; console.log((c ? 'ok - ' : 'FAIL - ') + n + (extra !== undefined ? ' :: ' + extra : '')); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(BASE) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
    return r.abort(); // 封鎖 Firebase CDN/字型等外部，驗證離線降級不崩潰
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  // 星痕：軫水蚓（第7顆 index6）當前 10.5 三星 -> 零星預覽 6.6（10.5-3.9）
  await page.goto(BASE + '/' + encodeURI('一念逍遙/星痕計算機/'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const xh = await page.evaluate(() => {
    const attr = document.getElementById('xh-attr-6'), star = document.getElementById('xh-star-6');
    if (!attr || !star) return { err: 'missing inputs' };
    attr.value = '10.5'; attr.dispatchEvent(new Event('input', { bubbles: true }));
    star.value = '三星'; star.dispatchEvent(new Event('input', { bubbles: true })); star.dispatchEvent(new Event('change', { bubbles: true }));
    return { row: document.getElementById('xh-body').textContent.replace(/\s+/g, ' ') };
  });
  t('星痕軫水蚓實際計算（10.5三星→零星6.6）', !!xh.row && xh.row.includes('零星預覽——————6.6—') && xh.row.includes('三星預覽——————10.5—'), xh.row || xh.err);

  // 既有資料載入：種 guest 星痕設定後重載應還原
  const seeded = await page.evaluate(() => {
    const keys = Object.keys(localStorage);
    return keys;
  });
  t('星痕 localStorage 使用 guest: 前綴（帳號隔離）', seeded.some(k => k.startsWith('guest:')), seeded.join(','));
  t('正式頁無 test: 鍵寫入', !seeded.some(k => k.includes('test:')), seeded.join(','));
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(600);
  const restored = await page.evaluate(() => document.getElementById('xh-attr-6').value);
  t('既有資料重載還原（星痕 10.5）', restored === '10.5', restored);

  // 萬妖果：已知驗證例 主修真仙/反虛後期10.4%/位面最高是/5紅/30,30,30 -> 獲得17.31% 左右
  await page.goto(BASE + '/' + encodeURI('一念逍遙/萬妖果計算機/'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const wy = await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; };
    const opts = id => [...document.getElementById(id).options].map(o => o.value + '=' + o.textContent);
    return { main: opts('in-main-realm'), calc: opts('in-calc-realm'), stage: opts('in-stage'), top: opts('in-top'), quality: opts('in-quality') };
  });
  console.log('萬妖果選項', JSON.stringify(wy));
  const wyRes = await page.evaluate(() => {
    const pick = (id, text) => { const e = document.getElementById(id); const o = [...e.options].find(o => o.textContent.includes(text)); if (o) { e.value = o.value; e.dispatchEvent(new Event('change', { bubbles: true })); } return o ? o.value : null; };
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    pick('in-main-realm', '真仙'); pick('in-calc-realm', '反虛'); pick('in-stage', '後期');
    set('in-progress', '10.4'); pick('in-top', '是'); set('in-count', '5'); pick('in-quality', '紅');
    set('in-lv-exp', '30'); set('in-lv-qual', '30'); set('in-lv-surge', '30');
    return document.body.textContent.replace(/\s+/g, ' ');
  });
  await page.waitForTimeout(300);
  const wyText = await page.evaluate(() => document.body.textContent.replace(/\s+/g, ' '));
  const wyOut = await page.evaluate(() => ({ gain: document.getElementById('out-gain').textContent, reach: document.getElementById('out-reach').textContent, pct: document.getElementById('out-reach-pct').textContent }));
  t('萬妖果精確斷言（獲得17.31%/反虛後期十重/27.71%）', wyOut.gain==='17.31%' && wyOut.reach==='反虛後期 十重' && wyOut.pct==='27.71%', JSON.stringify(wyOut));

  // 刷怪：試算表驗證基準（真仙/二圖/菁英怪/開香/四檔妖燭/三怪點，面板基準值）
  await page.goto(BASE + '/' + encodeURI('一念逍遙/刷怪計算機/'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const sg = await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    const chk = (id, v) => { const e = document.getElementById(id); e.checked = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('in-realm','真仙'); set('in-map','二圖'); set('in-monster','菁英怪'); set('in-incense','開香'); set('in-candle','四檔'); set('in-spots','三怪點');
    const nums = {'in-wanjie':68,'in-crit':69.59,'in-critmult':1015,'in-critadd':4.44,'in-monsterdmg':80.20,'in-zhongtian':4.60,'in-matk':34.30,'in-patk':8.20,'in-mbase':6.71,'in-pbase':0.757948,'in-pearl':30,'in-wanjie-lure':105,'in-gulu':0};
    for (const k in nums) set(k, String(nums[k]));
    chk('flow-on-法',true); set('flow-realm-法','真仙'); chk('flow-on-鬼',true); set('flow-realm-鬼','真仙'); chk('flow-on-儒',true); set('flow-realm-儒','合體'); chk('in-zt-lure',true);
    const out = {}; document.querySelectorAll('[id^="out-"]').forEach(e => out[e.id] = e.textContent.trim());
    out['skill-top'] = document.getElementById('skill-list').textContent.replace(/\s+/g,' ');
    return out;
  });
  t('刷怪血量/會抗精確斷言（777億/1146億/13.30萬/50.00%）', sg['out-hp']==='777 億' && sg['out-candle-hp']==='1146 億' && sg['out-resist']==='13.30 萬' && sg['out-crate']==='50.00%', JSON.stringify(sg));
  t('刷怪秒怪門檻精確斷言（法143.60%/1463.23%、物468.73%/4776.12%）', sg['out-m-crit']==='143.60%' && sg['out-m-direct']==='1463.23%' && sg['out-p-crit']==='468.73%' && sg['out-p-direct']==='4776.12%', JSON.stringify(sg));
  t('刷怪清怪精確斷言（6.35隻/5441/92.67/151.19/61.29%/不足）', sg['out-spawn']==='6.35 隻' && sg['out-theory']==='5441' && sg['out-skill-eff']==='92.67' && sg['out-need-eff']==='151.19' && sg['out-rate']==='61.29%' && sg['out-verdict']==='不足', JSON.stringify(sg));
  t('刷怪神通排行前三（風雪之術18.75/飛文揮翰16.67/呼風喚雨16.00）', sg['skill-top'].includes('1風雪之術') && sg['skill-top'].includes('18.75') && sg['skill-top'].includes('2飛文揮翰') && sg['skill-top'].includes('16.67') && sg['skill-top'].includes('3呼風喚雨') && sg['skill-top'].includes('16.00'), sg['skill-top'].slice(0,200));

  // 寵物：單隻全滿（仙品+5（全滿）、三靈30/30/30、目標維持原狀、背包全空）
  // 預期全身：本體290（含現有1）、滌靈186、紫11,452、藍15,685、綠29,752；結餘全0
  await page.goto(BASE + '/' + encodeURI('一念逍遙/寵物計算機/'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const pet = await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('pet1-cur-grade','仙品+5（全滿）'); set('pet1-cur-lv0','30'); set('pet1-cur-lv1','30'); set('pet1-cur-lv2','30');
    const o = {}; ['out-total','out-body','out-need','out-final'].forEach(id => o[id] = document.getElementById(id).textContent.replace(/\s+/g,''));
    return o;
  });
  t('寵物全身總量精確斷言（本體290/滌靈186/紫11,452/藍15,685/綠29,752）', pet['out-total']==='寵物本體290隻滌靈精魄186個紫色精魄11,452個藍色精魄15,685個綠色精魄29,752個', JSON.stringify(pet));
  t('寵物目標需求與結餘精確斷言（需求同總量、結餘全0）', pet['out-need']==='滌靈精魄186個紫色精魄11,452個藍色精魄15,685個綠色精魄29,752個' && pet['out-final']==='滌靈精魄剩0個紫色精魄剩0個藍色精魄剩0個綠色精魄剩0個', JSON.stringify(pet));
  // 寵物本體不足平替：無寵物→目標未培養（需本體1），背包全空，紫平替10，結餘紫-10
  const pet2 = await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('pet1-cur-grade','無寵物'); set('pet1-cur-lv0','未啟動'); set('pet1-cur-lv1','未啟動'); set('pet1-cur-lv2','未啟動'); set('pet1-tgt-grade','未培養');
    const o = {}; ['out-body','out-final'].forEach(id => o[id] = document.getElementById(id).textContent.replace(/\s+/g,''));
    return o;
  });
  t('寵物本體不足平替精確斷言（缺1隻/平替紫10/結餘紫缺10）', pet2['out-body'].includes('本體不夠1隻') && pet2['out-body'].includes('平替需紫色10個') && pet2['out-final'].includes('紫色精魄缺10個'), JSON.stringify(pet2));

  // 同步/preset 邏輯：preset-tx 模組實際載入執行（若暴露全域）
  const presetTx = await page.evaluate(async () => {
    try {
      const src = await (await fetch('../shared/preset-tx.js?v=20261220j')).text();
      return { len: src.length, hasMerge: /merge|tombstone|deleted/i.test(src) };
    } catch (e) { return { err: String(e) }; }
  });
  t('preset 同步模組可載入', presetTx.len > 100, JSON.stringify(presetTx));
  const txRes = await page.evaluate(async () => {
    await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = '../shared/preset-tx.js?v=20261220j'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
    const store = { d: { 'uidA:presets': 'A-original', 'uidB:presets': 'B-original' },
      getItem(k) { return k in this.d ? this.d[k] : null; },
      setItem(k, v) { this.d[k] = v; }, removeItem(k) { delete this.d[k]; } };
    const tx = window.__makePresetTx(store, ['uidA:presets']);
    tx.begin(); store.setItem('uidA:presets', 'A-modified'); const rolled = tx.rollback();
    return { rolled, a: store.d['uidA:presets'], b: store.d['uidB:presets'] };
  });
  t('同步交易 rollback 還原且不動其他帳號', txRes.rolled && txRes.a === 'A-original' && txRes.b === 'B-original', JSON.stringify(txRes));

  t('四頁操作無未捕捉 JS 錯誤', errors.length === 0, errors.join(' | ').slice(0, 200));
  await browser.close();
  console.log(JSON.stringify({ kind: 'functional', total: pass + fail, passed: pass, failed: fail }));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require(process.env.PW || 'playwright');
const url = process.argv[2]; const outDir = process.argv[3]; const script = process.argv[4] || '';
const w = +(process.env.W||1280), h = +(process.env.H||720);
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:w,height:h}, deviceScaleFactor:1, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH });
const errs=[];
page.on('console', m => { const t=m.text(); if (m.type()==='error'||m.type()==='warning'||t.startsWith('[T]')) console.log('[console]', m.type(), t.slice(0,300)); });
page.on('pageerror', e => { console.log('[pageerror]', e.message, e.stack?.split('\n').slice(0,4).join(' | ')); errs.push(e); });
const t0=Date.now();
await page.goto(url, { waitUntil:'load' });
await page.waitForFunction(() => window.__app && window.__app.state === 'heist', null, { timeout: 180000 }).catch(e=>console.log('timeout', e.message));
console.log('ready after', Date.now()-t0, 'ms');
let n=0;
for (const step of script.split('@@').filter(Boolean)) {
  const [cmd, ...args] = step.split(':');
  if (cmd==='shot') { await page.screenshot({ path: `${outDir}/${args[0]||('s'+(n++))}.png` }); }
  else if (cmd==='wait') await page.waitForTimeout(+args[0]);
  else if (cmd==='down') await page.keyboard.down(args[0]);
  else if (cmd==='up') await page.keyboard.up(args[0]);
  else if (cmd==='press') await page.keyboard.press(args[0]);
  else if (cmd==='eval') { const r = await page.evaluate(args.join(':')); if (r!==undefined) console.log('[eval]', JSON.stringify(r).slice(0,1500)); }
  else if (cmd==='click') await page.mouse.click(+args[0], +args[1]);
  else if (cmd==='drag') { const [x1,y1,x2,y2]=args.map(Number); await page.mouse.move(x1,y1); await page.mouse.down(); for (let i=1;i<=12;i++) await page.mouse.move(x1+(x2-x1)*i/12, y1+(y2-y1)*i/12); await page.mouse.up(); }
  else if (cmd==='fps') { const r = await page.evaluate(() => new Promise(res => { let f=0; const t=performance.now(); const tick=()=>{ f++; if (performance.now()-t<2000) requestAnimationFrame(tick); else res(f/2); }; requestAnimationFrame(tick); })); console.log('[fps]', r); }
}
await browser.close();

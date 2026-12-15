import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const q = process.env.Q || 'medium', W = +(process.env.W || 1440), H = +(process.env.H || 810);
const ROOT = process.env.ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), NM = process.env.THREE_DIR || path.resolve(ROOT, 'node_modules/three');   // THREE_DIR: a local three r170 (npm i three@0.170.0)
const types={'.html':'text/html','.js':'text/javascript','.glb':'model/gltf-binary','.css':'text/css'};
const srv=http.createServer((req,res)=>{ const f=path.join(ROOT, decodeURIComponent(req.url.split('?')[0].replace(/\/$/,'/index.html'))); fs.readFile(f,(e,d)=>{ if(e){res.writeHead(404);res.end();return;} res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); res.end(d); }); }).listen(0);
const port=srv.address().port;
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
const pg=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:1, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH});
await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r=>{ const u=new URL(r.request().url()).pathname.replace('/npm/three@0.170.0/',''); r.fulfill({path:path.join(NM,u),contentType:'text/javascript'}); });
const logs=[]; pg.on('console',m=>{ const t=m.text(); if(m.type()!=='log' && !/GPU stall|KHR_parallel/.test(t)) logs.push(m.type()+': '+t.slice(0,500)); }); pg.on('pageerror',e=>logs.push('PAGEERROR: '+e.message.slice(0,800)));
await pg.addInitScript(`window.__Q='${q}';`);
await pg.goto(`http://localhost:${port}/`);
await pg.waitForFunction('window.__station && window.__station.ready', null, {timeout: 300000});
const frames = async n => { const f0=await pg.evaluate(()=>window.__station.frames); await pg.waitForFunction(([f,n])=>window.__station.frames>f+n, [f0,n], {timeout:240000}); };
const shot = async n => { await pg.screenshot({path:n+'.png'}); console.log('shot', n); };
const st = () => pg.evaluate(()=>({ prompt: document.querySelector('#prompt').className+'|'+document.querySelector('#prompt span').textContent, toast: document.querySelector('#toast').textContent, hash: location.hash, orbit: window.__station.orbit.on, pos: window.__station.view.pos.toArray().map(v=>+v.toFixed(1)), title: document.querySelector('#card h1').textContent, hots: window.__station.hots.length }));
const mode = process.env.MODE || 'desk';
if (mode === 'desk') {
  await frames(5); await shot('t_hud'); console.log(JSON.stringify(await st()));
  // game boy: hover + E
  await pg.evaluate(()=>window.__station.goTo('gameboy', true)); await frames(4);
  await pg.mouse.move(W/2, H*0.42); await frames(3); console.log('gb hover', JSON.stringify(await st()));
  await pg.keyboard.press('KeyE'); await frames(2); await pg.keyboard.press('KeyE'); await frames(6); console.log('gb used', JSON.stringify(await st())); await shot('t_gb');
  // gpu: use hot by click on centre
  await pg.evaluate(()=>window.__station.goTo('gpu', true)); await frames(4);
  await pg.mouse.move(W/2, H*0.45); await frames(3); console.log('gpu hover', JSON.stringify(await st()));
  await pg.mouse.click(W/2, H*0.45); await frames(8); console.log('gpu click', JSON.stringify(await st())); await shot('t_gpu');
  // deck
  await pg.evaluate(()=>window.__station.goTo('deck', true)); await frames(6); await shot('t_deck'); console.log('deck', JSON.stringify(await st()));
  // hangar night shift through hot index
  await pg.evaluate(()=>{ const s=window.__station; s.goTo('hangar', true); const i=s.hots.findIndex(h=>/night/.test(typeof h.userData.hot.label==='function'?h.userData.hot.label():h.userData.hot.label)); s.use(i); });
  await pg.waitForTimeout(100); await frames(25); await shot('t_night'); console.log('night', JSON.stringify(await st()));
  await pg.evaluate(()=>{ const s=window.__station; const i=s.hots.findIndex(h=>/lights up/.test(typeof h.userData.hot.label==='function'?h.userData.hot.label():h.userData.hot.label)); s.use(i); }); await frames(20);
  // animated flight to exterior with key 7
  await pg.keyboard.press('Digit7'); const t0=Date.now();
  await pg.waitForFunction(()=>window.__station.orbit.on, null, {timeout:240000}); console.log('flight s', (Date.now()-t0)/1000);
  await frames(4); await shot('t_ext'); console.log('ext', JSON.stringify(await st()));
  await pg.mouse.move(W/2, H/2); await pg.mouse.down(); await pg.mouse.move(W/2+300, H/2-60, {steps:4}); await pg.mouse.up(); await frames(4); await shot('t_ext2');
  // walk button (pointer lock probably unavailable headless) and back
  await pg.click('#walk-btn'); await pg.waitForTimeout(300); console.log('walk', JSON.stringify(await st()));
} else {
  await frames(5); await shot('t_m_hud'); console.log(JSON.stringify(await st()));
  await pg.evaluate(()=>window.__station.goTo('ext', true)); await frames(5); await shot('t_m_ext');
  await pg.evaluate(()=>window.__station.goTo('gameboy', true)); await frames(5); await shot('t_m_gb'); console.log(JSON.stringify(await st()));
}
console.log(logs.slice(0,30).join('\n'));
await b.close(); srv.close();

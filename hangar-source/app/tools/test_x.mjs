// Experience extras: the quiz at the lectern, role stops from the hall's card, the lights that follow you up the nave, the phone layout
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const ROOT = process.env.ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), NM = process.env.THREE_DIR || path.resolve(ROOT, 'node_modules/three'), TOUCH = !!process.env.TOUCH;
const types={'.html':'text/html','.js':'text/javascript','.glb':'model/gltf-binary','.css':'text/css'};
const srv=http.createServer((req,res)=>{ const f=path.join(ROOT, decodeURIComponent(req.url.split('?')[0].replace(/\/$/,'/index.html'))); fs.readFile(f,(e,d)=>{ if(e){res.writeHead(404);res.end();return;} res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); res.end(d); }); }).listen(0);
const port=srv.address().port;
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
const pg=await b.newPage({viewport: TOUCH ? {width:390,height:780} : {width:1280,height:720},deviceScaleFactor:1, hasTouch: TOUCH, isMobile: TOUCH});
await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r=>{ const u=new URL(r.request().url()).pathname.replace('/npm/three@0.170.0/',''); r.fulfill({path:path.join(NM,u),contentType:'text/javascript'}); });
const logs=[]; pg.on('console',m=>{ const t=m.text(); if(m.type()!=='log' && !/GPU stall|KHR_parallel|404/.test(t)) logs.push(m.type()+': '+t.slice(0,500)); }); pg.on('pageerror',e=>logs.push('PAGEERROR: '+e.message.slice(0,800)));
await pg.addInitScript(`window.__Q='${process.env.Q||'medium'}'; window.__ST='experience';`);
await pg.goto(`http://localhost:${port}/`);
await pg.waitForFunction('window.__station && window.__station.ready', null, {timeout: 300000});
const frames = async n => { const f0=await pg.evaluate(()=>window.__station.frames); await pg.waitForFunction(([f,n])=>window.__station.frames>f+n, [f0,n], {timeout:240000}); };
const card = () => pg.evaluate(()=>({ k: document.querySelector('#card .kicker').textContent, t: document.querySelector('#card h1').textContent, l: [...document.querySelectorAll('#card .lines li, #card .lead')].map(e=>e.textContent).join(' | ').slice(0,160), b: [...document.querySelectorAll('#card .roles button')].map(x=>x.querySelector('.org').textContent + (x.disabled?' (off)':'')) }));
if (TOUCH) { await pg.screenshot({path:'tx_phone.png'}); await pg.evaluate(()=>window.__station.goTo('nave', true)); await frames(3); await pg.screenshot({path:'tx_phone_nave.png'}); console.log(logs.join('\n') || 'no errors'); await b.close(); srv.close(); process.exit(0); }
// quiz: one wrong answer, then the right ones
const qi = await pg.evaluate(()=>window.__station.hots.findIndex(h=>h.userData.hot.label==='Answer the three questions'));
await pg.evaluate(i=>{ const s=window.__station; s.goTo('crossing', true); s.use(i); }, qi); await frames(1); console.log('Q1', JSON.stringify(await card()));
const click = async t => { await pg.evaluate(t=>{ [...document.querySelectorAll('#card .roles button')].find(x=>x.querySelector('.org').textContent===t).click(); }, t); await frames(1); };
await click('Amazon Web Services'); console.log(' wrong ->', JSON.stringify(await card()));
await click('SRC, Inc.'); console.log('Q2', JSON.stringify(await card()));
await click('Bose Corporation'); console.log('Q3', JSON.stringify(await card()));
await click('Application modernization'); console.log('end', JSON.stringify(await card()), 'toast', await pg.evaluate(()=>document.querySelector('#toast').textContent));
// the hall's card lists the roles; each goes to its alcove
await pg.evaluate(()=>window.__station.goTo('nave', true)); await frames(2); console.log('nave card', JSON.stringify((await card()).b));
await pg.screenshot({path:'tx_hud_nave.png'});
for (const id of ['src','empowerreg','pendar','bose','rtx','aws']) { const r = await pg.evaluate(id=>{ const s=window.__station; s.goTo(id, true); const p=s.view.pos; return { p:[p.x,p.y,p.z].map(v=>+v.toFixed(1)), ok: s.walkable(p.x,p.z), t: document.querySelector('#card h1').textContent }; }, id); console.log(' role', id, JSON.stringify(r)); }
await frames(3); await pg.screenshot({path:'tx_hud_role.png'});
console.log(logs.join('\n') || 'no errors');
await b.close(); srv.close();

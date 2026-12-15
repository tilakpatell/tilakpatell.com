// usage: Q=medium W=1120 H=630 node shots.mjs name=stop[,yawOff,pitchOff] name=@x,y,z,yaw,pitch ...
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const specs = process.argv.slice(2), q = process.env.Q || 'medium', W = +(process.env.W || 1120), H = +(process.env.H || 630);
const ROOT = process.env.ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), NM = process.env.THREE_DIR || path.resolve(ROOT, 'node_modules/three');   // THREE_DIR: a local three r170 (npm i three@0.170.0)
const types={'.html':'text/html','.js':'text/javascript','.glb':'model/gltf-binary','.css':'text/css'};
const srv=http.createServer((req,res)=>{ const f=path.join(ROOT, decodeURIComponent(req.url.split('?')[0].replace(/\/$/,'/index.html'))); fs.readFile(f,(e,d)=>{ if(e){res.writeHead(404);res.end();return;} res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); res.end(d); }); }).listen(0);
const port=srv.address().port;
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
const pg=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:1, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH});
await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r=>{ const u=new URL(r.request().url()).pathname.replace('/npm/three@0.170.0/',''); r.fulfill({path:path.join(NM,u),contentType:'text/javascript'}); });
const logs=[]; pg.on('console',m=>{ const t=m.text(); if(m.type()!=='log' && !/GPU stall|KHR_parallel/.test(t)) logs.push(m.type()+': '+t.slice(0,500)); }); pg.on('pageerror',e=>logs.push('PAGEERROR: '+e.message.slice(0,800)));
await pg.addInitScript(`window.__Q='${q}'; window.__ST='${process.env.ST||''}';`);
const t0=Date.now();
await pg.goto(`http://localhost:${port}/`);
try { await pg.waitForFunction('window.__station && window.__station.ready', null, {timeout: 300000}); } catch(e){ logs.push('TIMEOUT; step='+await pg.evaluate(()=>document.querySelector('#loader-step').textContent)); }
console.log(`load ${(Date.now()-t0)/1000}s`);
if(process.env.PRE) await pg.evaluate(pre => { const s = window.__station; s.hots.forEach((h, i) => { if (new RegExp(pre).test((h.userData.hot || h).label)) s.use(i); }); }, process.env.PRE);   // PRE: use every hot whose label matches, first
if(process.env.NOHUD) await pg.addStyleTag({content:'.hud{display:none!important}'});
for (const sp of specs) {
  const [name, arg] = sp.split('=');
  await pg.evaluate((arg)=>{ const s=window.__station; if(arg[0]==='%'){ const [az,el,r]=arg.slice(1).split(',').map(Number); s.goTo('ext',true); s.orbit.az=az; s.orbit.el=el; s.orbit.r=r; } else if(arg[0]==='@'){ const [x,y,z,yaw,pitch]=arg.slice(1).split(',').map(Number); s.goTo('hangar',true); s.view.pos.set(x,y,z); s.view.yaw=yaw; s.view.pitch=pitch; } else { const [id,yo,po]=arg.split(','); s.goTo(id,true); s.view.yaw+=+(yo||0); s.view.pitch+=+(po||0); } }, arg);
  const settle = +(process.env.SETTLE||9);
  const f0=await pg.evaluate(()=>window.__station.frames);
  try { await pg.waitForFunction(([f,n])=>window.__station.frames>f+n, [f0,settle], {timeout:240000}); } catch(e){ logs.push('few frames '+name); }
  await pg.screenshot({path:name+'.png'}); console.log('shot', name, ((Date.now()-t0)/1000)+'s');
}
console.log(logs.slice(0,30).join('\n'));
await b.close(); srv.close();

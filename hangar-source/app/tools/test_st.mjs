// usage: ST=home node test_st.mjs   : every stop is on walkable floor, every way between stops is walkable, every usable thing runs without error
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const q = process.env.Q || 'medium', W = +(process.env.W || 1440), H = +(process.env.H || 810), ST = process.env.ST || 'home';
const ROOT = process.env.ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), NM = process.env.THREE_DIR || path.resolve(ROOT, 'node_modules/three');   // THREE_DIR: a local three r170 (npm i three@0.170.0)
const types={'.html':'text/html','.js':'text/javascript','.glb':'model/gltf-binary','.css':'text/css'};
const srv=http.createServer((req,res)=>{ const f=path.join(ROOT, decodeURIComponent(req.url.split('?')[0].replace(/\/$/,'/index.html'))); fs.readFile(f,(e,d)=>{ if(e){res.writeHead(404);res.end();return;} res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); res.end(d); }); }).listen(0);
const port=srv.address().port;
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
const pg=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:1, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH});
await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r=>{ const u=new URL(r.request().url()).pathname.replace('/npm/three@0.170.0/',''); r.fulfill({path:path.join(NM,u),contentType:'text/javascript'}); });
const logs=[]; pg.on('console',m=>{ const t=m.text(); if(m.type()!=='log' && !/GPU stall|KHR_parallel|404/.test(t)) logs.push(m.type()+': '+t.slice(0,500)); }); pg.on('pageerror',e=>logs.push('PAGEERROR: '+e.message.slice(0,800)));
await pg.addInitScript(`window.__Q='${q}'; window.__ST='${ST}';`);
await pg.goto(`http://localhost:${port}/`);
await pg.waitForFunction('window.__station && window.__station.ready', null, {timeout: 300000});
const frames = async n => { const f0=await pg.evaluate(()=>window.__station.frames); await pg.waitForFunction(([f,n])=>window.__station.frames>f+n, [f0,n], {timeout:240000}); };
let bad = 0; const fail = m => { bad++; console.log('FAIL', m); };
console.log('station', await pg.evaluate(()=>window.__station.id), 'title', await pg.title(), 'hash', await pg.evaluate(()=>location.hash));
// stops and ways
const walk = await pg.evaluate(() => { const s = window.__station, out = [], hub = s.stops[0];
  for (const st0 of s.stops) { if (st0.id === 'ext') continue; const rd = st0.redirect && st0.redirect(), st = rd || st0;
    if (!s.walkable(st.p[0], st.p[2], st.p[1] - 1.75)) out.push('stop off the floor: ' + st.id);
    const FY = s.floorY; if (FY && Math.abs(FY(st.p[0], st.p[2], st.p[1] - 1.75) + 1.75 - st.p[1]) > .3) out.push(`stop at the wrong height: ${st.id} y ${st.p[1]} floor ${FY(st.p[0], st.p[2], st.p[1] - 1.75)}`);
    const pts = [st.p, ...(rd ? st0.via.slice(2) : st.via)]; for (let i = 0; i + 1 < pts.length; i++) { let feet = pts[i][1] - 1.75; for (let k = 0; k <= 40; k++) { const x = pts[i][0] + (pts[i+1][0] - pts[i][0]) * k / 40, z = pts[i][2] + (pts[i+1][2] - pts[i][2]) * k / 40; const fz = s.floorY ? s.floorY(x, z, feet) : 0; if (!s.walkable(x, z, fz)) { out.push(`way blocked: ${st.id} leg ${i} at ${x.toFixed(1)},${z.toFixed(1)}`); break; } if (FY) { const f = FY(x, z, feet); if (Math.abs(f - feet) > 1.2) { out.push(`way drops a deck: ${st.id} leg ${i} at ${x.toFixed(1)},${z.toFixed(1)} (${feet.toFixed(1)} to ${f.toFixed(1)})`); break; } feet = f; } } } }
  return out; });
walk.forEach(fail); console.log('stops', await pg.evaluate(()=>window.__station.stops.map(s=>s.id).join(' ')));
// every usable thing
const n = await pg.evaluate(()=>window.__station.hots.length); console.log('hots', n);
for (let i = 0; i < n; i++) {
  const r = await pg.evaluate(i => { const s = window.__station, h = s.hots[i].userData.hot; s.goTo(s.stops.find(q => q.zone === h.zone).id, true); const lab = typeof h.label === 'function' ? h.label() : h.label; s.use(i); return { zone: h.zone, lab, marker: !!h.marker, title: document.querySelector('#card h1').textContent, toast: document.querySelector('#toast').textContent }; }, i);
  await frames(1); console.log(`  ${String(i).padStart(2)} [${r.zone}] ${r.lab} -> card "${r.title}"${r.toast ? ' toast "' + r.toast.slice(0, 70) + '"' : ''}${r.marker ? '' : ' NO MARKER'}`);
}
// the stations card, from the button
await pg.evaluate(()=>window.__station.goTo(window.__station.stops[0].id, true)); await pg.click('#st-btn'); await frames(2);
console.log('stations card:', await pg.evaluate(()=>[...document.querySelectorAll('#card .roles button')].map(b=>b.querySelector('.org').textContent + (b.disabled ? ' (off)' : ' (go)')).join(', ')));
await pg.screenshot({path:`t_${ST}_hud.png`});
// an animated flight to the last room and one to outside
const ids = await pg.evaluate(()=>window.__station.stops.map(s=>s.id));
await pg.evaluate(id=>window.__station.goTo(id), ids[ids.length - 2]); let t0 = Date.now(); await pg.waitForFunction(id => { const s = window.__station, p = s.stops.find(q=>q.id===id).p; return s.view.pos.distanceTo({x:p[0],y:p[1],z:p[2]}) < .05; }, ids[ids.length - 2], {timeout:240000}); console.log('flight to', ids[ids.length - 2], (Date.now()-t0)/1000, 's');
await pg.evaluate(()=>window.__station.goTo('ext')); t0 = Date.now(); await pg.waitForFunction(()=>window.__station.orbit.on, null, {timeout:240000}); console.log('flight out', (Date.now()-t0)/1000, 's'); await frames(3); await pg.screenshot({path:`t_${ST}_ext.png`});
console.log(logs.slice(0,30).join('\n')); if (logs.length) bad += logs.length;
console.log(bad ? `FAILED (${bad})` : 'PASS');
await b.close(); srv.close();

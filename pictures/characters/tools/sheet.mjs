// sheet.mjs <outdir> <name...>: one titled sheet per figure (software drawing) as webp/jpg
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/tilakpatell.com/')('playwright');
const [out, ...names] = process.argv.slice(2);
const R = JSON.parse(fs.readFileSync(`${out}/results.json`, 'utf8'));
const meta = fs.existsSync(`${out}/meta.json`) ? JSON.parse(fs.readFileSync(`${out}/meta.json`, 'utf8')) : {};
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1800, height: 900 } });
for (const n of names.length ? names : Object.keys(R)) {
  const dir = `${out}/${n}`; if (!fs.existsSync(dir)) continue;
  const img = (k) => fs.existsSync(`${dir}/${k}.jpg`) ? `<figure><img src="data:image/jpeg;base64,${fs.readFileSync(`${dir}/${k}.jpg`).toString('base64')}"><figcaption>${k}</figcaption></figure>` : '';
  const r = R[n], m = meta[n] ?? {};
  const keys = ['front', 'side', 'back', 'face', 'hand', 'walk0', 'walk1', 'walk2', 'walk3', 'run0', 'action0', 'action1', 'action2', 'action3'];
  const html = `<html><body style="margin:0;background:#15171a;color:#eee;font:15px system-ui;padding:14px;width:1772px">
  <h2 style="margin:0 0 4px">${m.title ?? n} — census, 16 Dec 2026 <span style="color:#f88;font-size:13px">(software drawing, not a GPU frame)</span></h2>
  <div style="margin:0 0 8px;color:#bbb">${m.line ?? ''} · height at idle ${r.height} m (the pink pole is 1.80 m) · seams (first↔last frame, worst bone): ${Object.entries(r.seams).map(([k, v]) => `${k} ${v[0]}° ${v[1]} (${v[2]} s)`).join(', ')} ${r.notes.length ? '· ' + r.notes.join('; ') : ''}</div>
  <div style="color:#fc6;margin-bottom:8px">${m.faults ?? ''}</div>
  <style>figure{display:inline-block;margin:2px;text-align:center}img{width:240px;height:240px}figcaption{font-size:12px;color:#aaa}</style>
  ${keys.map(img).join('')}</body></html>`;
  await p.setContent(html); const h = await p.evaluate(() => document.body.scrollHeight); await p.setViewportSize({ width: 1800, height: h });
  await p.screenshot({ path: `${out}/sheet-${n}.jpg`, quality: 85, type: 'jpeg' });
  console.log('sheet', n);
}
await b.close();

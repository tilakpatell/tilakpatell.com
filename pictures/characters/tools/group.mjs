// group.mjs <dir> <rank.json> <outdir> [per=6]: titled census sheets, worst first, a row a figure
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/tilakpatell.com/')('playwright');
const [dir, rankF, out, per = 6] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const rows = JSON.parse(fs.readFileSync(rankF, 'utf8'));
const keys = ['front', 'side', 'back', 'face', 'hand', 'walk0', 'walk1', 'run0', 'action0'];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1900, height: 900 } });
for (let i = 0; i < rows.length; i += +per) {
  const part = rows.slice(i, i + +per);
  const html = `<html><body style="margin:0;background:#15171a;color:#eee;font:14px system-ui;padding:12px;width:1876px"><style>figure{display:inline-block;margin:1px;text-align:center}img{width:186px;height:186px}figcaption{font-size:11px;color:#999}.r{margin:6px 0 10px;border-top:1px solid #333;padding-top:4px}</style>
  <h2 style="margin:0">Characters census, 16 Dec 2026 — sheet ${i / per + 1} of ${Math.ceil(rows.length / per)}, worst first <span style="color:#f88;font-size:13px">(software drawing, not a GPU frame; pink pole 1.80 m)</span></h2>
  ${part.map((r, j) => `<div class="r"><b>#${i + j + 1} ${r.play ? '★ PLAYABLE ' + r.play + ' · ' : ''}${r.name}</b> <span style="color:#aaa">${r.file} · ${r.tris.toLocaleString()} tris · maps: ${r.layers} · ${r.joints} joints${r.fingers ? '' : ', no fingers'} · ${r.height} m · clips: ${r.clips || 'none'}</span><br><span style="color:#fc6">${r.faults.join('; ') || 'no fault found by the measures'}</span><br>${keys.map((k) => fs.existsSync(`${dir}/${r.name}/${k}.jpg`) ? `<figure><img src="data:image/jpeg;base64,${fs.readFileSync(`${dir}/${r.name}/${k}.jpg`).toString('base64')}"><figcaption>${k}</figcaption></figure>` : '').join('')}</div>`).join('')}</body></html>`;
  await p.setContent(html); const h = await p.evaluate(() => document.body.scrollHeight); await p.setViewportSize({ width: 1900, height: h });
  await p.screenshot({ path: `${out}/census-${String(i / per + 1).padStart(2, '0')}.jpg`, quality: 80, type: 'jpeg' });
}
await b.close(); console.log('sheets', Math.ceil(rows.length / per));

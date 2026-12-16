// pair.mjs <dir> <a> <b> <title> <out.jpg> [keys]: old/new rows, same cameras
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/tilakpatell.com/')('playwright');
const [dir, A, B, title, out, keysArg] = process.argv.slice(2);
const keys = (keysArg ?? 'front,side,back,face,hand,walk1,run0,action1').split(',');
const row = (n, label) => `<div style="margin:6px 0"><div style="font-weight:600;margin:2px 0">${label}</div>${keys.map((k) => fs.existsSync(`${dir}/${n}/${k}.jpg`) ? `<figure><img src="data:image/jpeg;base64,${fs.readFileSync(`${dir}/${n}/${k}.jpg`).toString('base64')}"><figcaption>${k}</figcaption></figure>` : '').join('')}</div>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1800, height: 800 } });
await p.setContent(`<html><body style="margin:0;background:#15171a;color:#eee;font:15px system-ui;padding:14px;width:1772px"><style>figure{display:inline-block;margin:2px;text-align:center}img{width:212px;height:212px}figcaption{font-size:12px;color:#aaa}</style>
<h2 style="margin:0 0 4px">${title} <span style="color:#f88;font-size:13px">(software drawing, not a GPU frame; same cameras, same frame of the same clip)</span></h2>${row(A, 'old: ' + A)}${row(B, 'new: ' + B)}</body></html>`);
const h = await p.evaluate(() => document.body.scrollHeight); await p.setViewportSize({ width: 1800, height: h });
await p.screenshot({ path: out, quality: 86, type: 'jpeg' }); await b.close(); console.log(out);

/* global window */
// A look for a decision, not a page of the site: the gun kit's ion gun (14 m) and point-defence gun (5 m) stood on the
// Star Destroyer's plating at the six places lib/capital/batteries.js's layoutFor gives her ion and point-defence
// batteries, each found by a ray straight down onto the hull's lighter cut, with her eight heavy houses mounted as the
// site mounts them (lib/three/destroyerTurrets.js). ./index.html draws it; this serves it and shoots it in Chromium's
// software GL. Prints the six mounts (where the ray met the plating, and the plating's heights under the gun's footprint).
//
//   node scripts/capital-kit-look/shoot.mjs <out folder> '[["name", [eye x,y,z], [target x,y,z], fov, rings?], …]'
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { findChromium } from '../lib/chromium.mjs';
const OUT = process.argv[2];
const server = await createServer({ root: process.cwd(), server: { port: 5393, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const b = await chromium.launch({ executablePath: findChromium(), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
p.on('pageerror', (e) => console.error('page', e.message));
await p.goto('http://localhost:5393/scripts/capital-kit-look/index.html');
await p.waitForFunction(() => window.ready, null, { timeout: 600000 });
const rows = await p.evaluate(() => window.rows);
writeFileSync(`${OUT}/rows.json`, JSON.stringify(rows, null, 1));
console.log(JSON.stringify(rows));
const VIEWS = process.argv[3] ? JSON.parse(process.argv[3]) : [];
for (const [name, eye, to, fov, mark] of VIEWS) {
  await p.evaluate(([e, t, f, m]) => window.view(e, t, f, m), [eye, to, fov, Boolean(mark)]);
  await p.screenshot({ path: `${OUT}/${name}.png` });
}
await b.close(); await server.close();

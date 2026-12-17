/* global window */
// Tatooine's light and air, shot for the owner: noon, a low sun, the binary
// sunset, a sandstorm and a moonlit night, each at Ultra and Low, from the light's stand-in scene
// (scripts/tatooine/sky/standin.html) until the land lane's ground lands.
// Runs on the owner's desktop as a script proof:
//   node scripts/desktop/proof.mjs script --ref <branch> --script tatooine-sky-shots
// and here, in software GL, at a small size: node scripts/tatooine-sky-shots.mjs
// Env: BASE (the dev server; default http://127.0.0.1:5173), OUT (where pictures go),
// CHROME (the browser), SIZE (default 3840x2160).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const base = process.env.BASE ?? 'http://127.0.0.1:5173';
const out = process.env.OUT ?? 'scripts/.cache/tatooine-sky';
const [w, h] = (process.env.SIZE ?? '3840x2160').split('x').map(Number);
// a fixed instant, so every run shoots the same day
const T = 1800000000;
const SHOTS = [
  { name: 'noon', q: `moment=noon&view=ground` },
  { name: 'low-sun', q: `moment=low&view=sunset` },
  { name: 'binary-sunset', q: `moment=sunset&view=tele` },
  { name: 'binary-sunset-wide', q: `moment=sunset&view=sunset` },
  { name: 'haze', q: `moment=low&view=ground&kind=haze` },
  { name: 'overcast', q: `moment=noon&view=ground&kind=overcast` },
  { name: 'sandstorm', q: `moment=noon&view=ground&storm=0.6` },
  { name: 'haboob-coming', q: `pin=storm&view=storm&hour=9` },
  { name: 'haboob-arriving', q: `pin=storm&view=storm&after=110` },
  { name: 'haboob-inside', q: `pin=storm&view=ground&after=200` },
  { name: 'gale-off-the-crests', q: `pin=gale&view=dunes` },
  { name: 'moonlit-night', q: `hour=0.5&view=sky`, t: 1800248400 },
  { name: 'dust-devil', q: `hour=14&view=devil`, t: 1800007680 },
  { name: 'banthas', q: `hour=10&view=life&kind_of=bantha` },
];
const LEVELS = ['ultra', 'low'];

// The stand-in's scanned surfaces and models are the assets lane's (claude/tatooine-assets, #3221):
// until they are on this branch, take them from that branch into the working tree only (nothing is committed).
const BORROWED = [
  'public/textures/tatooine/sand',
  'public/textures/tatooine/ripples',
  'public/textures/tatooine/hardpan',
  'public/textures/tatooine/outcrop',
  'public/models/tatooine/homestead.hq.glb',
  'public/models/tatooine/homestead.lo.glb',
  'public/models/tatooine/vaporator.hq.glb',
  'public/models/tatooine/vaporator.lo.glb',
];
if (BORROWED.some((p) => !existsSync(p))) {
  execFileSync('git', ['fetch', 'origin', 'claude/tatooine-assets'], { stdio: 'inherit' });
  execFileSync('git', ['restore', '--source', 'FETCH_HEAD', '--worktree', '--', ...BORROWED], { stdio: 'inherit' });
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  // the desktop's browser from CHROME; elsewhere the browser this machine has
  executablePath: process.env.CHROME ?? process.env.CHROMIUM ?? join('/opt', 'pw-browsers', 'chromium'),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: w, height: h } });
const report = [];
for (const shot of SHOTS) {
  for (const level of LEVELS) {
    const storm = shot.q.includes('pin=') ? '' : (shot.q.includes('storm=') ? '' : '&storm=0') + (shot.q.includes('kind=') ? '' : '&kind=clear');
    const url = `${base}/scripts/tatooine/sky/standin.html?${shot.q}&quality=${level}${storm}&t=${shot.t ?? T}`;
    // a 4K first load (shaders, 4K maps, 120k-triangle models) can take minutes: wait for the page's own signal
    await page.goto(url, { timeout: 300000 });
    await page.waitForFunction(() => window.__tatooineSky__?.ready, null, { timeout: 600000, polling: 1000 });
    await page.waitForTimeout(2000);
    // hold the last frame, so the screenshot does not wait on more frames being drawn
    await page.evaluate(() => window.__tatooineSky__.hold());
    const info = await page.evaluate(() => {
      const s = window.__tatooineSky__;
      return { ev100: s.ev100, suns: s.state.suns.map((x) => ({ name: x.name, elevationDeg: x.elevationDeg, lux: x.illuminance })) };
    });
    const file = `${shot.name}-${level}.png`;
    await page.screenshot({ path: join(out, file), timeout: 180000 });
    report.push({ shot: shot.name, level, file, ...info });
    console.log(file, info.ev100.toFixed(2));
  }
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();

/* global window */
// Tatooine's light and air, shot for the owner: noon, a low sun, the binary
// sunset, a sandstorm and a moonlit night, each at Ultra and Low, from the light's stand-in scene
// (scripts/tatooine/sky/standin.html) until the land lane's ground lands.
// Runs on the owner's desktop as a script proof:
//   node scripts/desktop/proof.mjs script --ref <branch> --script tatooine-sky-shots
// and here, in software GL, at a small size: node scripts/tatooine-sky-shots.mjs
// Env: BASE (the dev server; default http://127.0.0.1:5173), OUT (where pictures go),
// CHROME (the browser), SIZE (default 3840x2160).
import { mkdirSync, writeFileSync } from 'node:fs';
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
  { name: 'moonlit-night', q: `hour=0.5&view=sky`, t: 1800248400 },
  { name: 'dust-devil', q: `hour=14&view=devil`, t: 1800007680 },
  { name: 'banthas', q: `hour=10&view=life&kind_of=bantha` },
];
const LEVELS = ['ultra', 'low'];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: w, height: h } });
const report = [];
for (const shot of SHOTS) {
  for (const level of LEVELS) {
    const storm = (shot.q.includes('storm=') ? '' : '&storm=0') + (shot.q.includes('kind=') ? '' : '&kind=clear');
    const url = `${base}/scripts/tatooine/sky/standin.html?${shot.q}&quality=${level}${storm}&t=${shot.t ?? T}`;
    await page.goto(url);
    await page.waitForFunction(() => window.__tatooineSky__?.ready, null, { timeout: 300000 });
    await page.waitForTimeout(2000);
    const info = await page.evaluate(() => {
      const s = window.__tatooineSky__;
      return { ev100: s.ev100, suns: s.state.suns.map((x) => ({ name: x.name, elevationDeg: x.elevationDeg, lux: x.illuminance })) };
    });
    const file = `${shot.name}-${level}.png`;
    await page.screenshot({ path: join(out, file) });
    report.push({ shot: shot.name, level, file, ...info });
    console.log(file, info.ev100.toFixed(2));
  }
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();

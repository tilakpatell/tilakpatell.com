// Each station kind's own hangar (src/components/universe/places/stationHangars.js), seen at its mouth: the
// eight own stations by default, each from two cameras on the mouth's own way (`planMouth`), into the room
// (`in`) and the mouth with the hull round it (`out`), at Ultra and at Low, in scripts/preview/station-kit.html.
//
//   node scripts/station-hangar-shots.mjs [--models st-own-mining,…] [--levels ultra,low] [--views in,out]
//     [--out docs/superpowers/evidence/space-exteriors] [--port 5336]
//
// Every frame is the canvas's own 3,840 × 2,160 pixels, saved under a megabyte as station-grime-shots.mjs
// does (its open, draw and saveUnder), its numbers in <out>/hangar-numbers.json. On the desktop, OUT is the
// folder written. Software GL where there is no graphics chip: no time read here says anything of one.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { draw, open, saveUnder } from './station-grime-shots.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
const OWN = ['mining', 'industry', 'farming', 'research', 'military', 'frontier', 'haven', 'grave'].map((k) => `st-own-${k}`);
const models = args.models ? String(args.models).split(',') : OWN;
const levels = String(args.levels ?? 'ultra,low').split(',');
const only = args.views ? String(args.views).split(',') : null;
const out = resolve(ROOT, String(process.env.OUT ?? args.out ?? 'docs/superpowers/evidence/space-exteriors'));
const port = Number(args.port ?? 5336);

// (each camera off the mouth's own way by az and el degrees, `dist` of the station's sizes back)
export const VIEWS = [
  { id: 'in', da: 12, de: 6, dist: 0.24 },
  { id: 'out', da: 35, de: 18, dist: 0.5 },
];
const deg = (r) => (r * 180) / Math.PI;

await mkdir(out, { recursive: true });
const numbersFile = join(out, 'hangar-numbers.json');
const numbers = await readFile(numbersFile, 'utf8').then(JSON.parse, () => ({}));
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME || findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
try {
  for (const model of models) {
    for (const level of levels) {
      const page = await open(browser, `model=${model}&level=${level}`, port);
      // (the mouth in metres, and the view framed in the station's longest sides, as the preview frames it)
      const { mouth, long } = await page.evaluate(async (m) => {
        const plans = await import('/src/components/universe/places/stationPlans.js');
        return { mouth: plans.planMouth(m), long: plans.lengthOf(m) };
      }, model);
      if (!mouth) throw new Error(`${model} has no mouth`);
      const az = deg(Math.atan2(mouth.face[0], mouth.face[2]));
      const el = deg(Math.asin(mouth.face[1]));
      for (const v of VIEWS.filter((x) => !only || only.includes(x.id))) {
        const view = { az: az + v.da, el: el + v.de, dist: v.dist, look: mouth.at.map((c) => c / long), sun: [az + 40, 30] };
        const { png, info } = await draw(page, view);
        const file = `hangar-${model.replace(/^st-/, '')}-${v.id}-${level}.jpg`;
        const saved = await saveUnder(png, join(out, file), { w: info.target[0], h: info.target[1] });
        numbers[file] = { model, level, view, built: info.built, ...saved }; // (built: the station's triangles; the frame's own counts are the film pass's)
        console.log(file, saved.bytes, 'bytes,', info.built, 'triangles built');
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(numbersFile, `${JSON.stringify(Object.fromEntries(Object.entries(numbers).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);

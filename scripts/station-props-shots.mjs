/* global window */
// The small things an event brings, old and new, for a sheet: a mine (universe/mineHull.js, mines.js), the
// drifting cache, the navigation buoy and the towed engine (universe/things/kitProps.js), a giant's hulk and a
// fight's derelict (universe/wrecks.js's wreckMesh, things/gargantuans.js, events/playFights.js), each as it is built
// from the hull's kit now and as the shape it replaced (the preview's &old=1), from the same cameras under the
// same sun, at Ultra and at Low, in scripts/preview/station-kit.html?prop=…
//
//   node scripts/station-props-shots.mjs [--levels ultra,low] [--kinds mine,cache,buoy,engine,hulk,derelict]
//     [--tags old,new] [--views near,far,close] [--suffix <word>: files named …-<word>.jpg in place of …-<tag>.jpg]
//     [--out docs/superpowers/evidence/space-exteriors] [--port 5335]
//
// Every frame is the canvas's own 3,840 × 2,160 pixels, held to that size and saved under a megabyte as
// scripts/station-grime-shots.mjs does (its draw and saveUnder), with the same numbers of what is hull, in
// <out>/props-numbers.json, and the triangles of each. The old mine from Mid up was a generated model, since
// removed: the script puts it back for the picture alone, from the commit before it went, in scripts/.cache/old/;
// the old derelict from Mid up likewise.
// Software GL where there is no graphics chip: no time read here says anything of one.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { draw, numbersOf, open, rgbOf, saveUnder } from './station-grime-shots.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
const levels = String(args.levels ?? 'ultra,low').split(',');
const kinds = String(args.kinds ?? 'mine,cache,buoy,engine').split(',');
const out = resolve(ROOT, String(args.out ?? 'docs/superpowers/evidence/space-exteriors'));
const port = Number(args.port ?? 5335);
const tags = String(args.tags ?? 'old,new').split(',');
const only = args.views ? String(args.views).split(',') : null;
const suffix = args.suffix ? String(args.suffix) : null;
const OLD_MINE = 'ff767fe1^:public/models/universe/props/mine.glb'; // (the commit that took it out, its parent)
const OLD_DERELICT = 'c0900bd4:public/models/universe/props/derelict.glb'; // (main before it was taken out)

// near: the thing filling the frame; far: eight of its sizes off, where it must still read by the star's
// light and its own lamps
export const VIEWS = [
  { id: 'near', view: { az: 35, el: 18, dist: 1.5, sun: [80, 35] } },
  { id: 'far', view: { az: 35, el: 18, dist: 8, sun: [80, 35] } },
];
// (a long ship is judged close too: its hull at the scale it has beside the ship, looking along its back)
// (and any thing close when asked: its plating at the scale it has in flight)
const LONG = (kind) => kind === 'hulk' || kind === 'derelict';
const closeOf = (kind) => ({ id: 'close', view: { az: 20, el: 24, dist: 0.42, sun: [80, 30], look: LONG(kind) ? [-0.14, 0.03, 0] : [0.1, 0.1, 0.1] } });
const viewsOf = (kind) => [...VIEWS, ...(LONG(kind) || only?.includes('close') ? [closeOf(kind)] : [])].filter((v) => !only || only.includes(v.id));

await mkdir(out, { recursive: true });
await mkdir(join(ROOT, 'scripts/.cache/old'), { recursive: true });
try {
  await writeFile(join(ROOT, 'scripts/.cache/old/mine.glb'), execFileSync('git', ['show', OLD_MINE], { cwd: ROOT, maxBuffer: 1 << 26 }));
} catch {
  console.warn('the old mine’s model is not in this clone’s history: its old picture from Mid up is the primitive');
}
try {
  await writeFile(join(ROOT, 'scripts/.cache/old/derelict.glb'), execFileSync('git', ['show', OLD_DERELICT], { cwd: ROOT, maxBuffer: 1 << 26 }));
} catch {
  console.warn('the old derelict’s model is not in this clone’s history: its old picture from Mid up is the built stand-in');
}
const numbersFile = join(out, 'props-numbers.json');
const numbers = await readFile(numbersFile, 'utf8').then(JSON.parse, () => ({}));
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
try {
  for (const kind of kinds) {
    for (const level of levels) {
      for (const tag of tags) {
        const page = await open(browser, `prop=${kind}&level=${level}${tag === 'old' ? '&old=1' : ''}`, port);
        // (the kit's maps are laid on as they come: wait until the count of textures stands still)
        let last = -1;
        for (let i = 0; i < 20; i++) {
          const n = await page.evaluate(() => (window.__kit.view(), window.__kit.info().textures));
          if (n === last) break;
          last = n;
          await page.waitForTimeout(1500);
        }
        for (const v of viewsOf(kind)) {
          const { png, info } = await draw(page, v.view);
          const triangles = await page.evaluate(() => {
            let n = 0;
            window.__kit.prop?.traverse((o) => o.isMesh && (n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3));
            return n;
          });
          await page.evaluate(() => window.__kit.sky(false));
          const hull = await rgbOf((await draw(page, v.view)).png);
          await page.evaluate(() => window.__kit.sky(true));
          const { px, w, h } = await rgbOf(png);
          const file = `props-${kind}-${v.id}-${level}-${suffix ?? tag}.jpg`;
          const saved = await saveUnder(png, join(out, file), { w, h });
          numbers[file] = { kind: tag, thing: kind, level, view: v.view, size: [w, h], target: info.target, buffer: info.buffer, triangles, ...saved, ...numbersOf(px, w, h, hull.px) };
          console.log(file, saved.bytes, 'bytes, quality', saved.quality, triangles, 'triangles', JSON.stringify(numbersOf(px, w, h, hull.px)));
        }
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(numbersFile, `${JSON.stringify(Object.fromEntries(Object.entries(numbers).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);

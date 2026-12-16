/* global window, document */
// Reference pictures of the capital ships' own models, for the guns made to sit on them: each kind
// alone in space at its true length (the galaxy's own file, as the Star Destroyer's fight draws its
// enemies: src/components/galaxy/capitalFoes.js), shot from the angles a modeller needs (front first,
// then the sides, the back, the top, a three-quarter, and two close passes down each flank, where a
// hull's guns are drawn if it has any). Nothing is judged here: the pictures are for looking at.
//
//   node scripts/capital-refs.mjs [--kinds venator,moncal,…] [--quality ultra] [--size 2048x2048] [--out lab/capital-refs] [--port 5297]
//
// Shots are <kind>-<angle>.jpg; report.json lists each kind, its length and whether a model came.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { HULLS } from '../src/data/hulls.js';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const KINDS = String(args.kinds ?? 'venator,moncal,lightcruiser,corvette,nebulon,gozanti,hammerhead,interdictor,acclamator,munificent,providence,lucrehulk').split(',');
const quality = String(args.quality ?? 'ultra');
// (on the owner's desktop the proof runner says where pictures go, OUT: what is written anywhere else is not collected)
const out = resolve(HERE, String(process.env.OUT ?? args.out ?? 'lab/capital-refs'));
const port = Number(args.port ?? 5297);
const [sw, sh] = String(args.size ?? '2048x2048').split('x').map(Number);
const screen = { width: sw || 2048, height: sh || 2048 };
await mkdir(out, { recursive: true });

// the angles, as multiples of the model's longest side from its own middle (x to starboard, y up, −z the bow)
const ANGLES = [
  ['front', [0, 0.1, -1.35], [0, 0, 0], 40],
  ['left', [-1.35, 0.08, 0], [0, 0, 0], 40],
  ['back', [0, 0.1, 1.35], [0, 0, 0], 40],
  ['top', [0, 1.6, 0.02], [0, 0, 0], 40],
  ['right', [1.35, 0.08, 0], [0, 0, 0], 40],
  ['three-quarter', [0.95, 0.5, -0.95], [0, 0, 0], 40],
  ['port-flank-close', [-0.45, 0.22, -0.15], [-0.08, 0.02, 0.1], 36],
  ['starboard-flank-close', [0.45, 0.22, -0.15], [0.08, 0.02, 0.1], 36],
  ['dorsal-close', [0.12, 0.4, 0.35], [0, 0.03, 0], 36],
];
const AT = [40000, 0, 0]; // (far off the Star Destroyer's beam: she is in no frame)

const { createServer } = await import(pathToFileURL(join(HERE, 'node_modules/vite/dist/node/index.js')).href);
process.chdir(HERE);
const server = await createServer({ root: HERE, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: screen, screen });
ctx.setDefaultNavigationTimeout(300000);
await ctx.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  window.__tpNoShaderChecks = true;
});
const page = await ctx.newPage();
const errors = [];
const rows = [];
page.on('pageerror', (e) => errors.push(String(e)));
try {
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&view=battery`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__imperialTour?.room?.()?.id === 'battery' && !document.querySelector('.imperial-status'), null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__imperialTour.fight.armed, null, { timeout: 120000, polling: 250 }).catch(() => {});
  // the pictures are of the model alone: the tour's own interface is taken off the frame
  await page.addStyleTag({ content: '.hud, .imperial-status { visibility: hidden !important; }' });
  for (const kind of KINDS) {
    const metres = HULLS[kind]?.metres;
    if (!metres) {
      rows.push({ kind, metres: null, model: false, why: 'no length in src/data/hulls.js' });
      continue;
    }
    // this kind alone: every other ship, fighter and bolt out of the fight
    const came = await page.evaluate(async ([k, m, at]) => {
      const t = window.__imperialTour;
      const b = t.fight.battle;
      b.foes.length = 0;
      b.friends.length = 0;
      b.bolts.length = 0;
      b.foes.push({ id: `ref-${k}`, kind: k, small: false, at: [...at], velocity: [0, 0, 0], radius: m * 0.3, hull: 1e9, hullMax: 1e9, shields: 0, shieldsMax: 0, metres: m, orbit: null, next: Infinity });
      const scene = t.room().scene;
      // (only a group that was not on the stage before this kind: an earlier kind's model is never taken for it)
      const before = new Set(scene.children);
      for (let i = 0; i < 240; i++) {
        await new Promise((r) => setTimeout(r, 250));
        const meshy = (o) => { let m = false; o.traverse((c) => { m ||= Boolean(c.isMesh); }); return m; };
        // (a ship whose model is one mesh comes as a group of meshes, not of groups: any new object with a mesh in it)
        const root = scene.children.find((o) => !before.has(o) && !o.isLight && meshy(o));
        if (!root) continue;
        // its own bounds, from its meshes' boxes in the world (the drawn model's size, whatever the length table says)
        await new Promise((r) => setTimeout(r, 500));
        root.updateMatrixWorld(true);
        const V = root.position.constructor;
        const lo = new V(Infinity, Infinity, Infinity), hi = new V(-Infinity, -Infinity, -Infinity), c = new V();
        root.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const b = o.geometry.boundingBox;
          for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
            o.localToWorld(c.set(x, y, z));
            lo.min(c);
            hi.max(c);
          }
        });
        const middle = root.getWorldPosition(new V());
        window.__ref = { root, centre: [(lo.x + hi.x) / 2 - middle.x, (lo.y + hi.y) / 2 - middle.y, (lo.z + hi.z) / 2 - middle.z], size: Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) };
        return Number.isFinite(window.__ref.size) && window.__ref.size > 0;
      }
      return false;
    }, [kind, metres, AT]);
    if (!came) {
      rows.push({ kind, metres, model: false, why: 'no model came for this kind (src/components/galaxy/models.js has no file, or it did not load)' });
      continue;
    }
    for (const [name, eye, to, fov] of ANGLES) {
      // framed to the model's own bounds: its longest side in place of the length, about its own middle
      await page.evaluate(([e, t2, f, at]) => {
        const { centre, size } = window.__ref;
        const mid = at.map((v, i) => v + centre[i]);
        window.__imperialTour.room().outside.look = { at: e.map((v, i) => mid[i] + v * size), to: t2.map((v, i) => mid[i] + v * size), fov: f };
      }, [eye, to, fov, AT]);
      await page.waitForTimeout(1200);
      const file = `${kind}-${name}.jpg`;
      await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 90, timeout: 120000 });
      rows.push({ kind, metres, model: true, angle: name, shot: file, size: await page.evaluate(() => Math.round(window.__ref.size)) });
      console.log(JSON.stringify(rows.at(-1)));
    }
    // the stage cleared before the next kind: this model off it (the fight's draw takes a foe off only when it is killed)
    await page.evaluate(() => {
      const { root } = window.__ref;
      root.parent?.remove(root);
      window.__ref = null;
    });
  }
} finally {
  await writeFile(join(out, 'report.json'), JSON.stringify({ quality, size: screen, rows, errors }, null, 2));
  await browser.close();
  await server.close();
}
for (const r of rows.filter((x) => !x.model)) console.log(`no picture: ${r.kind}: ${r.why}`);
if (errors.length) console.error(`FAIL page errors:\n${errors.join('\n')}`);
process.exit(errors.length ? 1 : 0);

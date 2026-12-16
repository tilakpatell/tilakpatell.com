/* global window, document */
// Every nebula of the main universe on one sheet, far and mid, each labelled by how it is drawn, so a look that
// has gone wrong on one method is seen beside the ones that went right:
//
//   node scripts/nebula-sheet.mjs [--quality ultra|high|mid|low] [--size 3840x2160] [--far 12] [--mid 3]
//     [--curve no] [--sky no] [--out docs/superpowers/evidence/nebula-sheet/<date>-<quality>] [--url …] [--chromium …]
//
// The clouds are the nebula renderer's own list (nebula/index.js's list(), on its group in the page): the Veil and
// the Cradle (deep.js's WONDERS through landmarks.js), the two portal spirals (pull.js's SPIRALS), and any of the
// Expanse's (nebula/expanse.js's nebulaOf) that are held at the time. Each is shot from --far and --mid of its own
// radii, level with it, from the side the held view looks from, its middle in the middle of the frame. Then the
// sky's own gas (sky/gasPass.js, marching lib/space/gas.js's bodies): the view turned onto the body that fills
// most of the sky from where the ship is. Then the Curve's band (curve/sky.js, baked), at the Curve's own start.
//
// Each frame is <out>/<name>.jpg at its real size (a frame under --size ends the run, as nebula-look's does), and
// <out>/sheet.jpg puts them side by side with their labels; <out>/sheet.json lists each with its method, distance
// and sizes (a name is its id with anything but letters, digits, _ and - made _, for Windows). On the desktop (scripts/desktop/proof.mjs script --script nebula-sheet) OUT names the folder.
// Headless Chromium draws in software here: an Ultra frame at 4K takes minutes. Exit 1 on a page error.
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { hideAround } from './lib/nebula-shots.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[argv[i].slice(2)] = true;
  else args[argv[i].slice(2)] = argv[++i];
}
const tier = typeof args.quality === 'string' ? args.quality : 'ultra';
const [W, H] = (typeof args.size === 'string' ? args.size : '3840x2160').split('x').map(Number);
if (!(W > 0 && H > 0)) throw new Error('--size is <width>x<height>');
const FAR = Number(args.far ?? 12);
const MID = Number(args.mid ?? 3);
const day = new Date().toISOString().slice(0, 10);
const out = resolve(ROOT, process.env.OUT ?? (typeof args.out === 'string' ? args.out : `docs/superpowers/evidence/nebula-sheet/${day}-${tier}`));

// how each is drawn, by its id (an id not named here is one of the Expanse's)
const METHOD = {
  veil: 'deep.js WONDERS → nebula/ march, shell',
  cradle: 'deep.js WONDERS → nebula/ march, nursery',
  maelstrom: 'pull.js SPIRALS → nebula/, vortex; far: painting',
  'curve-rift': 'pull.js SPIRALS → nebula/, rift; far: painting',
};
const methodOf = (c) => METHOD[c.id] ?? `expanse.js nebulaOf → nebula/ march, ${c.form}`;

let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    if (Date.now() - up > 120000) throw new Error('the dev server did not come up');
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

const exe = args.chromium ?? process.env.CHROME ?? process.env.CHROMIUM ?? (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROME or CHROMIUM to its path)');
const gpu = Boolean(process.env.CHROME);
const browser = await chromium.launch({ executablePath: exe, args: gpu ? ['--ignore-gpu-blocklist', '--enable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
await ctx.addInitScript((q) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-quality', q);
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.__tpKeepFrames = true;
}, tier);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => {
  if (m.type() === 'error' && /shader|program|GLSL|WebGL/i.test(m.text())) errors.push(m.text().slice(0, 600));
});

const shots = [];
const frames = (n) => page.evaluate((k) => window.__universe().frames(k), n);
// a frame at its real size: the canvas's buffer and the scene's target read in the page, and the picture's own
const take = async (name, label, extra = {}) => {
  const real = await page.evaluate(async () => {
    const { renderer, post, THREE } = window.__universeDebug;
    if (post) post.sharpness = 1;
    await window.__universe().frames(2);
    const b = renderer.getDrawingBufferSize(new THREE.Vector2());
    return { buffer: [b.x, b.y], scene: post?.target ? [post.target.width, post.target.height] : [b.x, b.y] };
  });
  const png = await page.screenshot({ type: 'png', timeout: 2400000 });
  const meta = await sharp(png).metadata();
  const under = [['buffer', real.buffer], ['scene', real.scene], ['picture', [meta.width, meta.height]]].filter(([, [w, h]]) => w < W || h < H);
  if (under.length) throw new Error(`${name}: ${under.map(([k, [w, h]]) => `${k} ${w} × ${h}`).join(', ')}, under ${W} × ${H}`);
  await sharp(png).jpeg({ quality: 90 }).toFile(join(out, `${name}.jpg`));
  shots.push({ name, label, ...extra, ...real });
  console.log(`${name.padEnd(22)} ${label}`);
};

let failed = 0;
const step = async (what, fn) => {
  try {
    await fn();
  } catch (e) {
    failed++;
    errors.push(`${what}: ${e?.message ?? e}`);
    console.log(`FAIL ${what}: ${e?.message ?? e}`);
  }
};

await mkdir(out, { recursive: true });
await step('the universe', async () => {
  await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(2000);
  await hideAround(page);
  await page.evaluate(() => window.__universe().pose('veil-side'));
  await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
  const clouds = await page.evaluate(() => window.__universeDebug.scene.getObjectByName('nebulae')?.userData.list?.() ?? null);
  if (!clouds) throw new Error('no nebulae group, or one with no list() (nebula/index.js)');
  let warm = false;
  for (const c of clouds) {
    for (const [band, k] of [['far', FAR], ['mid', MID]]) {
      await step(`${c.id} ${band}`, async () => {
        // (map coordinates: the nebulae group and the held view share the deep-space parent's frame)
        await page.evaluate(
          ([at, dist, flat]) => {
            const { state, THREE } = window.__universeDebug;
            const v = state.held.view;
            const centre = new THREE.Vector3(...at);
            const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
            const eye = v.target.clone().addScaledVector(fwd, -v.dist);
            const side = eye.sub(centre).setY(0);
            if (side.lengthSq() < 1) side.set(1, 0, 0);
            // (a spiral is a flat disc of gas, face on to the gate in its eye: seen from 55° above its plane, never edge on)
            const lift = flat ? (55 * Math.PI) / 180 : 0;
            const from = centre.clone().add(side.setLength(dist * Math.cos(lift))).add(new THREE.Vector3(0, dist * Math.sin(lift), 0));
            v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, centre, new THREE.Vector3(0, 1, 0)));
            v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
          },
          [c.at, c.r * k, c.form === 'vortex' || c.form === 'rift'],
        );
        if (!warm) {
          warm = true;
          await page.waitForFunction(() => window.__universe().frames(2).then(() => window.__universeDebug.scene.getObjectByName('nebula-clouds')?.material.uniforms.uNurseryReady?.value !== 0), null, { timeout: 600000, polling: 1000 });
        }
        await frames(6);
        await take(`${c.id.replace(/[^\w-]+/g, '_')}-${band}`, `${c.id}, ${band} (${k} radii): ${methodOf(c)}`, { id: c.id, form: c.form, radii: k, method: methodOf(c) });
      });
    }
  }
  if (args.sky !== 'no') {
    await step('sky gas', async () => {
      // the body of the sky's gas that fills most of the sky from where the view is, the view turned onto it
      const body = await page.evaluate(async () => {
        const { state, scene, camera, THREE } = window.__universeDebug;
        const { gasFor } = await import('/src/components/universe/sky/gas.js');
        const g = scene.getObjectByName('nebulae');
        const eye = g.worldToLocal(camera.getWorldPosition(new THREE.Vector3()));
        const { bodies } = gasFor([eye.x, eye.y, eye.z]);
        const best = bodies.map((b) => ({ b, fill: (b.glow * b.r) / Math.max(1e-6, Math.hypot(...b.centre)) })).sort((a, z) => z.fill - a.fill)[0];
        if (!best) return null;
        const v = state.held.view;
        const from = v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist);
        const to = from.clone().add(new THREE.Vector3(...best.b.centre).normalize());
        v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0)));
        v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
        return { form: best.b.form, r: best.b.r, dist: Math.hypot(...best.b.centre), glow: best.b.glow };
      });
      if (!body) throw new Error('no gas body counts from here (sky/gas.js gasFor)');
      // (the sky's gas is marched into its cube over the frames after a view is held)
      await frames(60);
      await take('sky-gas', `the sky’s gas, a ${body.form} body ${body.dist.toFixed(1)} sectors off: sky/gasPass.js march of lib/space/gas.js`, { method: 'sky/gasPass.js', body });
    });
  }
} );
if (args.curve !== 'no') {
  await step('the Curve', async () => {
    await page.goto(`${base}/?quality=${tier}#/curve`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    // (the Curve's own hook and its loading veil lifted, as scripts/curve-check.mjs waits; its band is baked once, a
    // few frames in, with no hook of its own, so the page is then given time)
    await page.waitForFunction(() => window.__CURVE__?.state && document.querySelector('.loading-veil.is-done'), null, { timeout: 900000, polling: 1000 });
    await page.waitForTimeout(gpu ? 15000 : 60000);
    await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }' });
    const png = await page.screenshot({ type: 'png', timeout: 2400000 });
    const meta = await sharp(png).metadata();
    if (meta.width < W || meta.height < H) throw new Error(`the Curve: a picture of ${meta.width} × ${meta.height}`);
    await sharp(png).jpeg({ quality: 90 }).toFile(join(out, 'curve-band.jpg'));
    shots.push({ name: 'curve-band', label: 'the Curve’s gas, at its start: curve/sky.js baked band', method: 'curve/sky.js' });
    console.log('curve-band             the Curve’s band');
  });
}

// the sheet: the frames in a grid, each with its label under it
await step('the sheet', async () => {
  if (!shots.length) throw new Error('no frames');
  const cols = 4;
  const tw = Math.round(W / cols);
  const th = Math.round((tw * H) / W);
  const lh = 56;
  const rows = Math.ceil(shots.length / cols);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const parts = [];
  for (const [i, s] of shots.entries()) {
    const x = (i % cols) * tw;
    const y = Math.floor(i / cols) * (th + lh);
    parts.push({ input: await sharp(join(out, `${s.name}.jpg`)).resize(tw, th).toBuffer(), left: x, top: y });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${lh}"><text x="10" y="22" font-family="sans-serif" font-size="20" fill="#fff">${esc(s.name)}</text><text x="10" y="46" font-family="sans-serif" font-size="15" fill="#bbb">${esc((s.method ?? '').slice(0, 90))}</text></svg>`;
    parts.push({ input: Buffer.from(svg), left: x, top: y + th });
  }
  await sharp({ create: { width: cols * tw, height: rows * (th + lh), channels: 3, background: '#000' } }).composite(parts).jpeg({ quality: 88 }).toFile(join(out, 'sheet.jpg'));
});

if (errors.length) console.log(`FAIL page errors: ${errors.join(' | ').slice(0, 1600)}`);
await writeFile(join(out, 'sheet.json'), `${JSON.stringify({ tier, size: [W, H], far: FAR, mid: MID, renderer: gpu ? 'the browser named by CHROME' : 'software (SwiftShader)', shots, errors }, null, 2)}\n`);
await browser.close();
server?.kill();
process.exit(failed || errors.length ? 1 : 0);

/* global window */
// The belt's big bodies as the map draws them (mainBeltDraw.js's BODY_MODELS: their shape models, baked by
// scripts/asteroid-bake.mjs), each from `--radii` of its radii off, the eye between it and the Sun a little aside so
// its lit face and its terminator are in the frame. One shot a body, <out>/<id>.png, and the rung it wears.
//
//   node scripts/belt-bodies-shot.mjs [--url http://127.0.0.1:5199] [--quality low] [--bodies ceres,vesta,pallas,hygiea]
//     [--radii 3.2] [--out lab/universe/belt-bodies]
//
// Needs a dev server. Headless Chromium draws in software: the pictures are the picture's, the times say nothing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const base = arg('url', 'http://127.0.0.1:5199');
const quality = arg('quality', 'low');
const out = resolve(arg('out', `lab/universe/belt-bodies/${quality}`));
const radii = Number(arg('radii', '3.2'));
mkdirSync(out, { recursive: true });
const exe = (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);

for (const id of arg('bodies', 'ceres,vesta,pallas,hygiea').split(',')) {
  // (a page of its own each: in software GL a page held long loses its context)
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-universe-ship', '"falcon"');
  });
  const page = await ctx.newPage();
  await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  const told = await page.evaluate(
    async ({ id, radii }) => {
      const d = window.__universeDebug;
      const { SOLAR_MINOR } = await import('/src/components/universe/solarSystem.js');
      const { SUN } = await import('/src/components/universe/layout.js');
      // (its size from the table; its place from the mesh the page draws, as the module imported here is a copy of the
      // page's own, whose bodies the page's clock moves)
      const b = SOLAR_MINOR.find((x) => x.id === id);
      let drawn = null;
      d.scene.traverse((o) => {
        if (o.name === `minor-${id}`) drawn = o;
      });
      // (the ship `radii` of the body's radii off it, sunward and 35° round, a little above, nose on to it: the chase
      // camera behind the ship frames the body ahead, its lit face and terminator toward the eye. Heading 0 flies −z.)
      const at = drawn.position.toArray();
      const sx = SUN.at[0] - at[0];
      const sz = SUN.at[2] - at[2];
      const sl = Math.hypot(sx, sz) || 1;
      const [ux, uz] = [sx / sl, sz / sl];
      const [px, pz] = [ux * Math.cos(0.6) - uz * Math.sin(0.6), uz * Math.cos(0.6) + ux * Math.sin(0.6)];
      const ship = [at[0] + px * b.r * radii, at[1] + b.r * 0.35, at[2] + pz * b.r * radii];
      d.state.held = null;
      d.teleport(ship[0], ship[1], ship[2], Math.atan2(-(at[0] - ship[0]), -(at[2] - ship[2])), 0);
      // (its model worn, where it has one: a mesh with the baked normal map)
      const t0 = performance.now();
      let mesh = null;
      while (performance.now() - t0 < 120000) {
        await window.__universe().frames(1);
        d.scene.traverse((o) => {
          if (o.name === `minor-${id}`) mesh = o;
        });
        if (mesh?.material?.normalMap || performance.now() - t0 > 20000) break;
      }
      await window.__universe().frames(4);
      return { r: b.r, model: Boolean(mesh?.material?.normalMap), triangles: mesh?.geometry?.index ? mesh.geometry.index.count / 3 : null };
    },
    { id, radii },
  );
  await page.waitForTimeout(1500);
  writeFileSync(join(out, `${id}.png`), await page.screenshot({ type: 'png' }));
  console.log(id, JSON.stringify(told));
  await browser.close();
}

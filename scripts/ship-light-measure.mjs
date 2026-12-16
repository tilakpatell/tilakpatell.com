/* global window, requestAnimationFrame */
// How the flown ship is lit on the universe map, as numbers read off its own pixels: for each ship at each pose the
// lights that reach it (three's lights in the scene with any strength), the angle between the key and the star that
// lights the place, and the ship's pixels from the chase camera (found by drawing the frame once more with the ship in one flat colour): the mean, the darkest twentieth, the share in shade (under 40 of 255) and the share clipped (a
// channel at 250 or over). Software GL here proves the light's sums; the picture is the desktop's
// (`node scripts/desktop/proof.mjs script --script ship-light-measure --ref <branch>`).
//
//   npx vite --port 5173
//   node scripts/ship-light-measure.mjs      SHIPS=xwing,falcon POSES=far-rim,station,belt,home-sunward
//                                            LEVELS=high SIZE=1280x720 OUT=<dir> PORT=5173 [--check]
//
// Writes <OUT>/ship-light-<level>-<ship>-<pose>.png and <OUT>/ship-light.json. `--check` fails when more than one
// light of a star's reach the ship from outside it (a directional light, or a point light further off than a
// hundred of the ship's lengths): the Sun is in the scene once.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { openUniverse } from './lib/flight-open.mjs';
import { shipStats, sunsOn } from './lib/ship-light.mjs';

const PORT = process.env.PORT ?? '5173';
const OUT = process.env.OUT ?? 'lab/ship-light';
const SHIPS = (process.env.SHIPS ?? 'xwing,falcon').split(',').filter(Boolean);
const POSES = (process.env.POSES ?? 'far-rim,station,belt,home-sunward').split(',').filter(Boolean);
const LEVELS = (process.env.LEVELS ?? 'high').split(',').filter(Boolean);
const [W, H] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const CHECK = process.argv.includes('--check');
mkdirSync(OUT, { recursive: true });

// the ship in one flat colour, and back as it was
const flatten = (page, on) =>
  page.evaluate((flat) => {
    const d = window.__universeDebug;
    const group = d.state.model.group ?? d.state.model;
    const paint = (window.__shipFlat ??= new d.THREE.MeshBasicMaterial({ color: 0xff00ff, toneMapped: false, fog: false }));
    group.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      if (flat && !o.userData.wasMaterial) {
        o.userData.wasMaterial = o.material;
        o.material = paint;
      } else if (!flat && o.userData.wasMaterial) {
        o.material = o.userData.wasMaterial;
        delete o.userData.wasMaterial;
      }
    });
  }, on);

const settle = (page, frames = 90) =>
  page.evaluate(
    (n) =>
      new Promise((done) => {
        let left = n;
        const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
        requestAnimationFrame(tick);
      }),
    frames,
  );

const report = { size: [W, H], rows: [] };
let failed = 0;
for (const level of LEVELS) {
  for (const ship of SHIPS) {
    const { browser, page, errors } = await openUniverse(`http://localhost:${PORT}`, { viewport: { width: W, height: H }, quality: level, store: { 'tp-universe-ship': JSON.stringify(ship), 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
    // (the HUD off the frame, its own canvases too: only the map's canvas is left showing)
    await page.evaluate(() => window.__universeDebug.renderer.domElement.setAttribute('data-measured', ''));
    await page.addStyleTag({ content: 'body *:not([data-measured]):not(:has([data-measured])){visibility:hidden!important}' });
    for (const pose of POSES) {
      await page.evaluate((p) => window.__universe().pose(p), pose);
      await settle(page);
      const said = await page.evaluate(() => {
        const d = window.__universeDebug;
        const T = d.THREE;
        const group = d.state.model.group ?? d.state.model;
        const box = new T.Box3().setFromObject(group);
        const size = box.getSize(new T.Vector3()).length();
        const at = box.getCenter(new T.Vector3());
        const lights = [];
        const p = new T.Vector3();
        d.scene.traverse((o) => {
          if (!o.isLight || !(o.intensity > 0) || !o.visible) return;
          let inside = false;
          for (let q = o; q; q = q.parent) if (q === group) inside = true;
          const dist = o.isPointLight || o.isSpotLight ? o.getWorldPosition(p).distanceTo(at) : null;
          const reaches = dist === null || !(o.distance > 0) || dist < o.distance;
          if (!reaches) return;
          lights.push({ type: o.type, colour: `#${o.color.getHexString()}`, intensity: +o.intensity.toFixed(3), shadow: Boolean(o.castShadow), inside, far: dist === null ? null : +(dist / size).toFixed(1) });
        });
        return { lights, size: +size.toFixed(2), exposure: +d.renderer.toneMappingExposure.toFixed(4) };
      });
      const name = `ship-light-${level}-${ship}-${pose}.png`;
      const shot = await page.screenshot({ path: join(OUT, name) });
      await flatten(page, true);
      await settle(page, 4);
      const bare = await page.screenshot();
      await flatten(page, false);
      const [a, b] = await Promise.all([shot, bare].map((png) => sharp(png).removeAlpha().raw().toBuffer()));
      const stats = shipStats(a, b);
      const suns = sunsOn(said.lights);
      const row = { level, ship, pose, name, ...stats, suns: suns.length, lights: said.lights, exposure: said.exposure };
      report.rows.push(row);
      if (CHECK && suns.length > 1) failed++;
      console.log(`${level} ${ship} ${pose}: mean ${stats.mean?.join('/')}  p05 ${stats.p05}  shade ${stats.shade}  clipped ${stats.clipped}  suns ${suns.length} (${suns.map((l) => `${l.type} ${l.colour} ${l.intensity}${l.shadow ? ' shadowed' : ''}`).join('; ')})`);
    }
    if (errors.length) console.log(`  page errors: ${errors.slice(0, 3).join(' | ')}`);
    await browser.close();
  }
}
writeFileSync(join(OUT, 'ship-light.json'), JSON.stringify(report, null, 2));
if (failed) {
  console.error(`${failed} pose(s) with more than one light of a star's on the ship`);
  process.exit(1);
}

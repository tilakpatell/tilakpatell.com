/* global window */
// A ship's own shadow on the universe map, before and after the star's edge (lib/three/light/starShadow.js),
// for a machine with a real GPU (the owner's desktop: `node scripts/desktop/proof.mjs script --script
// ship-shadow-shots --ref <branch>`; here it draws in software GL, which proves only that it runs). At each
// level each ship is held at a pose, the camera turned round it to where its star lights the side it sees,
// and shot twice at the same camera: three's PCF as the map had it (`light.parts({ edge: false })`) and the
// star's edge. Then the key's state is written down: the map's type, its size, the star's angle.
//
//   npx vite --port 5173
//   node scripts/ship-shadow-shots.mjs     LEVELS=ultra,low SIZE=3840x2160 OUT=<dir> PORT=5173 SHIPS=xwing,falcon
//
// Writes <OUT>/shadow-<level>-<ship>-<pose>-<turn>-<old|new>.png and <OUT>/ship-shadow-shots.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const PORT = process.env.PORT ?? '5173';
const OUT = process.env.OUT ?? 'lab/ship-shadow-shots';
const LEVELS = (process.env.LEVELS ?? 'ultra,low').split(',').filter(Boolean);
const SHIPS = (process.env.SHIPS ?? 'xwing,falcon').split(',').filter(Boolean);
const [W, H] = (process.env.SIZE ?? '3840x2160').split('x').map(Number);
// (the pose, then the camera turned round the ship about the up axis and pitched, radians: the star to one side and above)
export const VIEWS = [
  { pose: 'falcon-sun', turn: 2.9, pitch: -0.45 },
  { pose: 'falcon-sun', turn: 4.2, pitch: -0.3 },
  { pose: 'far-rim', turn: 2.6, pitch: -0.35 },
];
mkdirSync(OUT, { recursive: true });

const report = { size: [W, H], levels: {} };
let failed = 0;
for (const level of LEVELS) {
  const row = { pictures: [], errors: [] };
  for (const ship of SHIPS) {
    const { browser, page, errors } = await openUniverse(`http://localhost:${PORT}`, { viewport: { width: W, height: H }, quality: level, store: { 'tp-universe-ship': `"${ship}"`, 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
    try {
      for (const v of VIEWS) {
        await page.evaluate(async (p) => {
          await window.__universe().pose(p);
          window.__universeDebug.hunters?.clear?.();
        }, v.pose);
        await page.waitForTimeout(1500);
        // (the held camera turned round the ship: scene.js's holdPose keeps `held.view` as target, quat and distance)
        await page.evaluate(([turn, pitch]) => {
          const d = window.__universeDebug;
          const T = d.THREE;
          const s = d.state.ship;
          const view = d.state.held?.view;
          if (!view) return;
          const c = new T.Vector3(s.x, s.y, s.z);
          const q = new T.Quaternion().setFromEuler(new T.Euler(pitch, turn, 0, 'YXZ'));
          view.target.sub(c).applyQuaternion(q).add(c);
          view.quat.premultiply(q);
        }, [v.turn, v.pitch]);
        for (const edge of [false, true]) {
          await page.evaluate((e) => window.__universeDebug.light.parts({ edge: e }), edge);
          await page.waitForTimeout(2500);
          const name = `shadow-${level}-${ship}-${v.pose}-${v.turn}-${edge ? 'new' : 'old'}.png`;
          await page.screenshot({ path: join(OUT, name) });
          const said = await page.evaluate(() => {
            const d = window.__universeDebug;
            let key = null;
            d.scene.traverse((o) => {
              if (o.isDirectionalLight && o.castShadow) key = o;
            });
            const star = d.light.traced?.()?.star;
            return { type: d.renderer.shadowMap.type, size: key?.shadow.mapSize.x ?? 0, star };
          });
          row.pictures.push({ name, ship, ...v, edge, ...said });
          console.log(`${name}  map type ${said.type}  ${said.size} texels`);
        }
      }
    } catch (e) {
      failed++;
      row.failed = String(e?.message ?? e).slice(0, 300);
      console.log(`FAIL ${level} ${ship}: ${row.failed}`);
    }
    row.errors.push(...errors);
    await browser.close();
  }
  if (row.errors.length) console.log(`${level}: page errors: ${row.errors.slice(0, 3).join(' | ')}`);
  report.levels[level] = row;
}
writeFileSync(join(OUT, 'ship-shadow-shots.json'), JSON.stringify(report, null, 2));
process.exit(failed ? 1 : 0);

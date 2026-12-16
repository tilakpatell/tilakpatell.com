/* global window */
// Pictures of hurt ships trailing smoke on the universe map (src/lib/three/fx/hurtSmoke.js), for the owner's desktop
// (scripts/desktop/proof.mjs script --script hurt-smoke-shot) or any machine with a dev server up.
//
//   BASE=http://localhost:5173 OUT=shots node scripts/hurt-smoke-shot.mjs [ultra,low] [3840x2160]
//
// For each level: the map opened at it, Rick's cruiser posed, two TIEs held flying across in front of the camera
// (put back on their line each frame before the rules step them), one at 40 % of its plating (smoke) and one at
// 15 % (smoke and fire), and a picture taken every ten frames, twelve of them.
// Writes OUT/<level>-<n>.png and OUT/hurt-smoke.json (what was hurt,
// the page's errors).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const base = process.env.BASE ?? `http://localhost:${process.env.PORT ?? 5173}`;
const out = process.env.OUT ?? 'hurt-smoke-shots';
const levels = (process.argv[2] ?? 'ultra,low').split(',');
const [w, h] = (process.argv[3] ?? '3840x2160').split('x').map(Number);
mkdirSync(out, { recursive: true });

const report = {};
for (const quality of levels) {
  const { browser, page, errors } = await openUniverse(base, { quality, viewport: { width: w, height: h } });
  try {
    // two TIEs, held flying across in front of the camera a few lengths ahead (each frame put back on its line
    // before the rules step it), one at 40 % of its plating and one at 15 %; your shields kept up
    const hurt = await page.evaluate(async () => {
      const d = window.__universeDebug;
      await window.__universe().pose('rickmorty');
      d.hunters.clear();
      d.hunters.pack('empire', d.state.ship, { size: 2, ace: false, kinds: ['tie'], more: 0 });
      const live = () => d.hunters.live.filter((x) => x.alive).slice(0, 2);
      const real = d.hunters.update;
      let s = 0;
      d.hunters.update = (dt, ...rest) => {
        const ship = d.state.ship;
        const hd = ship.heading || 0;
        const [fx, fz, rx, rz] = [-Math.sin(hd), -Math.cos(hd), Math.cos(hd), -Math.sin(hd)];
        s += dt;
        live().forEach((x, i) => {
          const k = ((s * 0.35 + i * 0.5) % 1) * 2 - 1; // (−1 … 1 across the view, again and again)
          const ahead = 3 + i * 1.5;
          const across = -k * (2.4 + i);
          const sp = (0.7 * (2.4 + i)) * 2;
          const at = { x: ship.x + fx * ahead + rx * across, y: ship.y + 0.35 - i * 0.6, z: ship.z + fz * ahead + rz * across };
          x.vel.x = -rx * sp;
          x.vel.y = 0;
          x.vel.z = -rz * sp;
          x.pos.x = at.x - x.vel.x * dt;
          x.pos.y = at.y;
          x.pos.z = at.z - x.vel.z * dt;
          x.hp = Math.max(0.01, x.type.hp * (i === 0 ? 0.4 : 0.15));
        });
        d.state.shield = Math.max(d.state.shield ?? 100, 100);
        return real.call(d.hunters, dt, ...rest);
      };
      await window.__universe().frames(60);
      return live().map((x) => ({ id: x.id, kind: x.kind, of: x.hp / x.type.hp }));
    });
    for (let i = 0; i < 12; i++) {
      await page.evaluate(() => window.__universe().frames(10));
      await page.screenshot({ path: join(out, `${quality}-${String(i).padStart(2, '0')}.png`) });
    }
    report[quality] = { hurt, errors };
  } catch (e) {
    report[quality] = { failed: String(e.message ?? e), errors };
  } finally {
    await browser.close();
  }
}
writeFileSync(join(out, 'hurt-smoke.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

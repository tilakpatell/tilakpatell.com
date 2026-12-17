/* global window */
// A blaster bolt's hit on the ground and a grenade's blast, on a Star Wars world's surface, shot in the game on this
// machine's GPU at a quality level and a size, each as a strip of frames through its life on the page's own clock
// held still between frames (./blast-page.mjs). Fired through the surface's dev hook, `window.__surface.fx`
// (galaxy/surface/scene.js), as a visitor's own shot lands: its sparks, the game's mark and debris (lib/three/fx/gameFx.js),
// the site's scorch where the game has none.
//
//   npx vite --port 5307
//   node scripts/ships/blast-ground.mjs --base http://localhost:5307 --out <dir> [--world hoth] [--levels ultra,low]
//     [--size 3840x2160] [--only bolt,impact.snow,blast.grenade]
//
// You set down, a spot 4.5 m off and a camera 1.9 m up looking at it (the surface's `view`).
// Writes <out>/<level>/<world>-<effect>-<nn>-<ms>.png and <out>/<level>/shots.json (the times, the spot on screen).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBlastPage } from './blast-page.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://localhost:5307');
const OUT = arg('out', 'lab/blast-ground');
const WORLD = arg('world', 'hoth');
const LEVELS = String(arg('levels', 'ultra,low')).split(',');
const [W, H] = String(arg('size', '3840x2160')).split('x').map(Number);
const ONLY = String(arg('only', 'bolt,impact.snow,blast.grenade')).split(',');
const TIMES = [0, 17, 50, 100, 170, 250, 400, 600, 900, 1400, 2200, 3500, 6000];

for (const level of LEVELS) {
  const dir = join(OUT, level);
  mkdirSync(dir, { recursive: true });
  const p = await openBlastPage({ base: BASE, quality: level, width: W, height: H, surface: WORLD });
  console.log(`${level}: ${WORLD} ${W}x${H} on ${p.gpu}`);
  const report = { level, world: WORLD, size: [W, H], gpu: p.gpu, scenes: {} };
  for (const name of ONLY) {
    try {
      await p.release();
      const spot = await p.page.evaluate(async () => {
        const s = window.__surfaceScene;
        const you = s.you();
        s.put(you.x, you.z);
        const at = [you.x + 4.5, you.z];
        s.view([you.x - 0.5, 1.9, you.z + 0.6], [at[0], 0.3, at[1]]);
        window.__surface.gameFx.clear();
        await new Promise((done) => setTimeout(done, 1500));
        return at;
      });
      await p.step(2);
      const base = `${WORLD}-${name.replace('.', '-')}`;
      await p.shot(join(dir, `${base}-before.png`));
      // `bolt`: a blaster bolt of your own fired from beside the camera at the spot (the surface's `shoot`, the
      // same bolt and landing as the trigger's); anything else through the `fx` hook
      await p.page.evaluate(
        ([n, at]) => {
          const s = window.__surfaceScene;
          if (n !== 'bolt') return window.__surface.fx(n, { look: 'game', at });
          const you = s.you();
          const y = s.heightAt(at[0], at[1]);
          return s.shoot([you.x - 0.3, s.heightAt(you.x, you.z) + 1.5, you.z + 0.9], [at[0], y, at[1]]);
        },
        [name, spot],
      );
      const frames = [];
      let t = 0;
      for (const [n, ms] of TIMES.entries()) {
        const k = Math.round((ms / 1000) * 60) - t;
        if (k > 0) await p.step(k);
        t += Math.max(0, k);
        const file = `${base}-${String(n).padStart(2, '0')}-${String(ms).padStart(4, '0')}.png`;
        // (the view looks at the spot: the crops are round the frame's middle)
        const at = null;
        await p.shot(join(dir, file));
        frames.push({ file, ms, at });
      }
      report.scenes[name] = { spot, frames };
      console.log(`  ${name}: ${frames.length} frames`);
    } catch (e) {
      report.scenes[name] = { failed: String(e.message ?? e) };
      console.log(`  ${name}: failed ${e.message}`);
    }
  }
  report.errors = p.errors;
  writeFileSync(join(dir, 'shots.json'), JSON.stringify(report, null, 2));
  await p.close();
}

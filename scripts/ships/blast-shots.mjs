/* global window */
// The blasts, hits and bolts of the universe map, shot in the game on this machine's GPU at a quality level and a
// size (the PICTURE rule's frame: 3840 × 2160, Ultra, the RTX 5090), each as a strip of frames through its life on
// the page's own clock held still between frames (./blast-page.mjs), so every frame is at the time it names.
//
//   npx vite --port 5307
//   node scripts/ships/blast-shots.mjs --base http://localhost:5307 --out <dir> [--levels ultra,low]
//     [--size 3840x2160] [--only fighter,close,guns,shield,hull,chain]
//
// The scenes, each in front of Rick's world (the `rickmorty` pose), the HUD hidden:
//   fighter  a TIE held 2.2 ship-lengths ahead and off to the left, shot down (`hunters.damage`, then the map's own
//            `burn` as a kill by your guns calls it): its fireball, sparks and wreckage, 0 to 6 s
//   close    the same TIE at 1.2: the fireball filling the frame, and the wreckage after it
//   guns     your guns on a TIE straight ahead whose plating is held up: bolts in flight and hits on a bare hull
//   shield   a TIE ahead firing on you, your shields held full: the hits on your shield
//   hull     the same with your shields held at nothing: the hits on your own plating
//   chain    a Star Destroyer summoned (`happen('destroyer')`) and sent into its dying run: the chain of blasts
//            along its hull (capitalRules.js's), and the last
// Writes <out>/<level>/<scene>-<nn>-<ms>.png, and <out>/<level>/shots.json: each frame's time, where on the screen
// the thing it is about was (for the 100% crops: ./blast-sheets.py), and the page's errors.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBlastPage } from './blast-page.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://localhost:5307');
const OUT = arg('out', 'lab/blast-shots');
const LEVELS = String(arg('levels', 'ultra,low')).split(',');
const [W, H] = String(arg('size', '3840x2160')).split('x').map(Number);
const ONLY = arg('only', 'fighter,close,guns,shield,hull,chain').split(',');

// the page's hands for these scenes, put in once
const HANDS = () => {
  const d = window.__universeDebug;
  const T = d.THREE;
  const map = d.blasts.meshes[0].parent;
  const v = new T.Vector3();
  const hands = {
    // where a point of the map is on the screen, 0…1 from the top left
    screen(p) {
      v.set(p.x, p.y, p.z).applyMatrix4(map.matrixWorld).project(d.camera);
      return [+(0.5 + v.x / 2).toFixed(4), +(0.5 - v.y / 2).toFixed(4), v.z < 1];
    },
    ship: () => d.state.ship,
    // a TIE held where `hold` says (ship-relative, map units) each frame before the rules step it
    hold: { ahead: 2.2, across: -0.7, up: 0.3, drift: 0, face: 'across', hp: null, shield: 100 },
    async pose() {
      await window.__universe().pose('rickmorty');
      d.hunters.clear();
      d.state.shield = 100;
    },
    async tie() {
      d.hunters.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
      if (!hands.real) {
        hands.real = d.hunters.update;
        let s = 0;
        d.hunters.update = (dt, ...rest) => {
          const ship = d.state.ship;
          const h = hands.hold;
          s += dt;
          const hd = ship.heading || 0;
          const [fx, fz, rx, rz] = [-Math.sin(hd), -Math.cos(hd), Math.cos(hd), -Math.sin(hd)];
          for (const x of d.hunters.live.filter((o) => o.alive)) {
            const across = h.across + h.drift * s;
            // (its velocity is the way it faces: across the view, or at you)
            const sp = 0.6;
            if (h.face === 'you') Object.assign(x.vel, { x: -fx * sp, y: 0, z: -fz * sp });
            else Object.assign(x.vel, { x: rx * sp, y: 0, z: rz * sp });
            x.pos.x = ship.x + fx * h.ahead + rx * across - x.vel.x * dt;
            x.pos.y = ship.y + h.up - x.vel.y * dt;
            x.pos.z = ship.z + fz * h.ahead + rz * across - x.vel.z * dt;
            if (h.hp != null) x.hp = x.type.hp * h.hp;
          }
          d.state.shield = h.shield;
          return hands.real.call(d.hunters, dt, ...rest);
        };
      }
      await window.__universe().frames(20);
      return d.hunters.live.find((x) => x.alive);
    },
    tieAt: () => d.hunters.live.find((x) => x.alive)?.pos ?? null,
    kill() {
      const x = d.hunters.live.find((o) => o.alive);
      const got = d.hunters.damage(x.id, 999);
      if (got?.down) d.burn(got.at, got.size);
      hands.at = got?.at ?? null;
      return got && { size: got.size, down: got.down };
    },
  };
  window.__blastHands = hands;
};

const strip = async (p, dir, name, times, about, ready) => {
  const rows = [];
  let t = 0;
  for (const [n, ms] of times.entries()) {
    const k = Math.round((ms / 1000) * 60) - t;
    if (k > 0) await p.step(k);
    t += Math.max(0, k);
    const file = `${name}-${String(n).padStart(2, '0')}-${String(ms).padStart(4, '0')}.png`;
    const said = await p.page.evaluate(about);
    await p.shot(join(dir, file));
    rows.push({ file, ms, ...said });
    if (ready) await ready(n);
  }
  return rows;
};

const LIFE = [0, 17, 50, 100, 170, 250, 350, 500, 700, 950, 1250, 1700, 2500, 4000, 6000];

const scenes = {
  async fighter(p, dir) {
    await p.page.evaluate(async () => {
      const h = window.__blastHands;
      await h.pose();
      Object.assign(h.hold, { ahead: 2.2, across: -0.7, up: 0.3, drift: 0.05, face: 'across', hp: null, shield: 100 });
      await h.tie();
    });
    await p.hold();
    await p.step(4);
    await p.shot(join(dir, 'fighter-before.png'));
    const got = await p.page.evaluate(() => window.__blastHands.kill());
    return { got, frames: await strip(p, dir, 'fighter', LIFE, () => ({ at: window.__blastHands.at && window.__blastHands.screen(window.__blastHands.at) })) };
  },
  async close(p, dir) {
    await p.page.evaluate(async () => {
      const h = window.__blastHands;
      await h.pose();
      Object.assign(h.hold, { ahead: 1.2, across: -0.25, up: 0.18, drift: 0, face: 'across', hp: null, shield: 100 });
      await h.tie();
    });
    await p.step(4);
    await p.shot(join(dir, 'close-before.png'));
    const got = await p.page.evaluate(() => window.__blastHands.kill());
    return { got, frames: await strip(p, dir, 'close', LIFE, () => ({ at: window.__blastHands.at && window.__blastHands.screen(window.__blastHands.at) })) };
  },
  async guns(p, dir) {
    await p.page.evaluate(async () => {
      const h = window.__blastHands;
      const d = window.__universeDebug;
      await h.pose();
      Object.assign(h.hold, { ahead: 1.9, across: 0, up: 0.05, drift: 0, face: 'across', hp: 1, shield: 100 });
      await h.tie();
      // (let go of the pose so the guns' bolts meet what they're aimed at; the throttle closed)
      d.state.held = null;
      d.state.ship = { ...d.state.ship, speed: 0 };
      d.state.keys.fire = true;
    });
    const times = Array.from({ length: 16 }, (_, i) => 100 + i * 50);
    const frames = await strip(p, dir, 'guns', times, () => {
      const h = window.__blastHands;
      const at = h.tieAt();
      return { at: at && h.screen(at) };
    });
    await p.page.evaluate(() => (window.__universeDebug.state.keys.fire = false));
    return { frames };
  },
  async shield(p, dir) {
    return scenes.fired(p, dir, 'shield', 100);
  },
  async hull(p, dir) {
    return scenes.fired(p, dir, 'hull', 0);
  },
  async fired(p, dir, name, shield) {
    await p.page.evaluate(
      async (sh) => {
        const h = window.__blastHands;
        await h.pose();
        Object.assign(h.hold, { ahead: 3.2, across: 0.4, up: 0.25, drift: 0, face: 'you', hp: 1, shield: sh });
        await h.tie();
      },
      shield,
    );
    // (a bolt landing on you every fifth of a second from where the TIE is, as its own do: struck.js's mark, the
    // flash, the light and the mark on your plating; a ripple while the shields hold)
    const times = Array.from({ length: 20 }, (_, i) => 100 + i * 100);
    const frames = await strip(
      p,
      dir,
      name,
      times,
      () => {
        const h = window.__blastHands;
        const s = h.ship();
        return { at: h.screen({ x: s.x, y: s.y, z: s.z }), shield: window.__universeDebug.state.shield };
      },
      (n) =>
        n % 2 === 0 &&
        p.page.evaluate((k) => {
          const d = window.__universeDebug;
          const s = d.state.ship;
          const t = window.__blastHands.tieAt();
          // (each from a little further round, so the hits land on different plating)
          const a = k * 0.7;
          d.struckOn({ x: t.x + Math.cos(a) * 0.4, y: t.y + Math.sin(a) * 0.25, z: t.z });
          return s;
        }, n),
    );
    return { frames };
  },
  async chain(p, dir) {
    const here = await p.page.evaluate(async () => {
      const h = window.__blastHands;
      const d = window.__universeDebug;
      await h.pose();
      d.state.held = null;
      d.happen('destroyer');
      const cap = d.pieces.capital;
      const t0 = performance.now();
      while (cap.state !== 'here' && performance.now() - t0 < 20000) await window.__universe().frames(5);
      d.hunters.clear();
      // (turned to face it, a little off, held still)
      const s = d.state.ship;
      const [cx, , cz] = cap.at;
      const heading = Math.atan2(-(cx - s.x), -(cz - s.z)) + 0.12;
      d.state.ship = { ...s, heading, speed: 0 };
      await window.__universe().frames(30);
      d.hunters.clear();
      // (its shields' domes down, then its bridge shot from above, as the rules take a kill: capitalRules.js's hit)
      for (const part of cap.parts) if (part.kind === 'shield') Object.assign(part, { alive: false, hp: 0 });
      const bridge = cap.parts.find((part) => part.kind === 'bridge');
      if (bridge) bridge.hp = 0.01;
      const got = [];
      for (let k = 0; k < 8 && cap.state !== 'dying' && bridge; k++) {
        const [bx, by, bz] = bridge.at;
        const lift = cap.len * (0.3 + k * 0.2);
        got.push(cap.hit([bx, by + lift, bz], [bx, by - cap.len * 0.05 * k, bz], 99)?.type ?? null);
      }
      h.at = { x: cap.at[0], y: cap.at[1], z: cap.at[2] };
      return { state: cap.state, len: cap.len, kind: cap.kind, got };
    });
    const times = Array.from({ length: 26 }, (_, i) => i * 250);
    const frames = await strip(
      p,
      dir,
      'chain',
      times,
      () => {
        const h = window.__blastHands;
        const cap = window.__universeDebug.pieces.capital;
        window.__universeDebug.hunters.clear();
        window.__universeDebug.state.shield = 100;
        return { at: cap.at ? h.screen({ x: cap.at[0], y: cap.at[1], z: cap.at[2] }) : null, state: cap.state };
      },
    );
    return { here, frames };
  },
};

for (const level of LEVELS) {
  const dir = join(OUT, level);
  mkdirSync(dir, { recursive: true });
  const p = await openBlastPage({ base: BASE, quality: level, width: W, height: H });
  console.log(`${level}: ${W}x${H} on ${p.gpu}`);
  // (the HUD hidden: everything but the game's own canvas)
  await p.page.evaluate(() => window.__universeDebug.renderer.domElement.setAttribute('data-blast-shot', ''));
  await p.page.addStyleTag({ content: 'body * { visibility: hidden !important } canvas[data-blast-shot] { visibility: visible !important }' });
  await p.page.evaluate(HANDS);
  const report = { level, size: [W, H], gpu: p.gpu, scenes: {} };
  for (const name of ONLY) {
    try {
      // (each scene on the wall's clock while it's set up, held still while it's shot)
      await p.release();
      report.scenes[name] = await scenes[name](p, dir);
      console.log(`  ${name}: ${report.scenes[name].frames.length} frames`);
    } catch (e) {
      report.scenes[name] = { failed: String(e.message ?? e) };
      console.log(`  ${name}: failed ${e.message}`);
    }
  }
  report.errors = p.errors;
  writeFileSync(join(dir, 'shots.json'), JSON.stringify(report, null, 2));
  await p.close();
}

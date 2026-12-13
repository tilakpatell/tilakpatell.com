// The people of the Citadel's court (./courtLayout.js's STROLLS and
// BENCHES): townsfolk walking their loops round the White Tree, the
// fountain and the court, at their own paces and either way round, and a
// few sat on the benches; by night most have gone home and those still out
// walk slower. They are the city's own figures (./folk.js's `townsfolk`),
// placed and posed with the scene's own hands (./scene.js passes them in).
//
//   createCourtFolk({ folk, blob, stand, pose, sit, faceTo }, { tier }) → { update(t, { night }), hide() }

import { BENCHES, STROLLS } from './courtLayout';
import { COURT_Y } from './layout';

const COUNT = { high: 11, mid: 7, low: 4 };

export function createCourtFolk({ folk, blob, stand, pose, sit, faceTo }, { tier = 'high' } = {}) {
  const n = COUNT[tier] ?? COUNT.mid;
  const sitting = Math.min(3, Math.floor(n / 3));
  const people = Array.from({ length: n }, (_, i) => {
    const fig = blob(folk.townsfolk(20 + i));
    if (i < sitting) return { fig, kind: 'sit', bench: BENCHES[(i * 2) % BENCHES.length] };
    const loop = STROLLS[i % STROLLS.length];
    return { fig, kind: 'walk', loop, phase: i * 2.3, pace: 0.9 + ((i * 37) % 9) * 0.06, dir: i % 2 ? 1 : -1, home: i % 3 !== 0 };
  });

  return {
    update(t, { night = 0 } = {}) {
      for (const p of people) {
        // (at night those who live in the lower city have gone down to it)
        const out = night < 0.5 || (p.kind === 'walk' && !p.home);
        if (!out) {
          p.fig.group.visible = false;
          continue;
        }
        if (p.kind === 'sit') {
          const b = p.bench;
          stand(p.fig, 'city', b.x, COURT_Y + 0.08, b.z, faceTo(b.x, b.z, b.x + Math.cos(b.face), b.z + Math.sin(b.face)));
          sit(p.fig, true);
          pose(p.fig, t + b.x, { moving: false, talk: Math.sin(t * 0.6 + b.z) > 0.6 ? 1 : 0 });
          continue;
        }
        const { loop } = p;
        const pace = p.pace * (night > 0.5 ? 0.7 : 1);
        // (round the loop at a walking pace, the angle's rate from its mean radius)
        const a = p.phase + (t * pace * p.dir) / ((loop.rx + loop.rz) / 2);
        const x = loop.x + Math.cos(a) * loop.rx;
        const z = loop.z + Math.sin(a) * loop.rz;
        const ahead = a + 0.05 * p.dir;
        stand(p.fig, 'city', x, COURT_Y, z, faceTo(x, z, loop.x + Math.cos(ahead) * loop.rx, loop.z + Math.sin(ahead) * loop.rz));
        pose(p.fig, t + p.phase, { moving: true, speed: Math.min(1, pace / 1.4) });
      }
    },
    hide() {
      for (const p of people) p.fig.group.visible = false;
    },
  };
}

// The __C137__ dev hook, for the QA scripts (scripts/c137-shots.mjs): where
// everyone is, E, a jump to anywhere, and a trip anywhere the way a door
// makes it. Installed by ./RmWorld.jsx in development only, as the world
// comes up; moved out of it unchanged (the name and its calls kept).
import { AREAS, CRUISER, behindYaw, newMorty, stepMorty } from './rules';
import { portalTarget, writeDial } from './dimensions/destinations';
import { crowdOf } from './sim';

export function installDevHook({ a, s, api, fns, complete, boardRef, fightRef, shots, rkRules, dialRef, dialOpen }) {
  const land = () => {
    if (s.flying) s.c = { ...s.c, y: CRUISER.hover, vy: 0, speed: 0, bank: 0, bankV: 0 };
    s.flying = false;
    s.landing = false;
  };
  const warp = (area, x, z, face = Math.PI / 2) => {
    land();
    s.area = area;
    s.m = newMorty({ x, z, face }, s.m.mode); // (in Total Rickall, still in the living room)
    s.yaw = behindYaw(face);
    s.keys.clear();
  };
  window.__C137__ = Object.assign(window.__C137__ ?? {}, {
    api: a,
    sim: s,
    act: () => fns.current.act(),
    complete,
    warp,
    // into the cruiser, and the street's fight (./streetFight.js)
    board: () => boardRef.current(),
    fight: () => fightRef.current,
    // whether Morty's bolts have loaded (a duel's place loads them as he gets there)
    shotsReady: () => Boolean(shots.current),
    // the portal gun's dial, set as the stand in the garage sets it
    dial(id) {
      writeDial(id);
      dialRef.current = portalTarget(id, dialOpen);
      return dialRef.current;
    },
    // Total Rickall, with `seed` (by the egg first, if he isn't in the
    // house): resolves true once it's on. Then lookAt(id) stands Morty
    // in front of someone with them in the sights, as a player would,
    // and shoot() is F. (sim.rickall has the game.)
    rickall(seed = 1) {
      if (s.area !== 'house') warp('house', -305.1, -6.5, 0);
      return fns.current.start(seed);
    },
    // (from the room's middle side of them first, then round either
    // way, the first place he can stand with them in the sights)
    lookAt(id, back = 1.3) {
      const R = rkRules.current;
      const run = s.rickall;
      const p = run?.game?.people.find((o) => o.id === id);
      if (!p || !R) return false;
      const mid = { x: -301.8, z: -4.95 }; // (the living room's middle)
      const toward = Math.atan2(mid.z - p.z, mid.x - p.x);
      for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
        const a = toward + turn;
        const at = { x: p.x + Math.cos(a) * (p.r + back), z: p.z + Math.sin(a) * (p.r + back) };
        const m = newMorty({ ...at, face: Math.atan2(-(p.z - at.z), p.x - at.x) }, 'rickall');
        const stood = stepMorty(m, { x: 0, z: 0 }, 1 / 60, 'house', { crowd: crowdOf(run) });
        if (Math.hypot(stood.x - at.x, stood.z - at.z) > 0.01) continue;
        let yaw = s.yaw;
        for (let i = 0; i < 4; i++) {
          const o = R.sight(m, yaw);
          yaw = Math.atan2(-(p.x - o.x), -(p.z - o.z));
        }
        const o = R.sight(m, yaw);
        const pitch = Math.atan2(o.y - p.h * 0.6, Math.hypot(p.x - o.x, p.z - o.z)) + R.SIGHT.level - R.SIGHT.tip;
        if (R.aimAt(run.game, R.sight(m, yaw, pitch)) !== id) continue;
        s.m = m;
        s.yaw = yaw;
        s.pitch = pitch;
        s.dragAt = s.t;
        s.keys.clear();
        return true;
      }
      return false;
    },
    shoot: () => fns.current.shoot(),
    stopRickall: () => fns.current.stop(),
    // through a door that isn't there: the fade, a place that loads
    // when it's entered built first, and Morty out at (x, z) facing
    // `face`, the camera behind him. False if he's already on his way
    // somewhere.
    goto(area, x, z, face = Math.PI / 2) {
      if (!AREAS[area]) throw new Error(`C-137: no area ${area}`);
      if (s.fading) return false;
      land();
      fns.current.go({ id: 'goto', area: s.area, kind: 'door', to: area, label: '', arrive: { x, z, face } });
      return true;
    },
    // true once he's there and nothing's still loading: the place, and
    // whoever's in it
    ready: () => api.current === a && !a.lost && !s.fading && a.hasArea(s.area) && a.loading() === 0,
  });
}

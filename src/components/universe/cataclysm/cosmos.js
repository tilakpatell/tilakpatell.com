// Space physics for the generated worlds, once something has disturbed them.
// A world nobody touched stays on the shared clock (expanse/gen/orbits.js),
// where every pilot sees it. One that's hit, held, towed or heated gets a
// record here, and from the moment it's knocked loose it goes its own way:
// round its star under its star's pull, on a clock WARP times the shared
// one's (the law's orbits take hours; a world knocked off one falls, swings
// out or comes back in a minute or two, while you watch), its pull worked
// out from its own orbit (v² r), so it follows the law wherever the law is.
//
// What it can meet:
// - its star, which takes it (a flare), inside its Roche line first, where
//   the tides tear it apart (ROCHE star radii; a giant's tides tear a small
//   world too);
// - another world, on its orbit or loose: the smaller breaks, the bigger is
//   cratered and knocked (and may go loose itself); two of a size both break;
// - its planet, for a moon knocked loose: inside a planet's pull (HILL of
//   its radii) a loose thing falls round the planet instead of the star.
// A world that breaks throws shards (a few, small, hot), each a body that
// falls and craters what it hits. A world heated (the vaporiser) boils away
// at full heat, and cools if it's let be. A world gone lets its moons go.
//
// A star heated (the vaporiser held on a sun) blows at full heat (suns.js
// plays it, stars.js has its numbers): a nova, or for a blue giant a
// supernova. Its pull goes with it, so its worlds go on straight, and a blast
// front runs out from where it was, boiling away the worlds nearest it,
// breaking those further out and throwing the rest. A world of a gone star
// that no record names (one let go from the save) is gone too.
//
// Pure (no three.js): the scene reads where each world is (place), and turns
// the events into fire and craters (play.js). Positions are the map's.
//
//   WARP, ROCHE, HILL, KNOCK; ON, MOVED, GONE (place's answers)
//   createCosmos({ warp, companions, companionAt }) → {
//     place(row, planet, system, at, t) → ON | MOVED (at written) | GONE
//     record(id), shards(), records()            what's kept, for drawing
//     touch / loosen / strike / heat / hold (row, planet, system, t, …) → the record
//     heatStar(system, t, amount) → the star's record; star(system) → { heat, gone } | null (near.js's
//       and discs.js's: how hot a star is, or that it's gone); sun(id), suns() its records
//     steer(id, to), release(id, vel)            a held world's aim, and its letting go
//     step(dt, t, { mute }), drain() → events    events wait till they're drained
//     save(t) → a plain object; load(saved)      (restored worlds wait to be seen, then catch up)
//     clear() }
//   events: { type: 'impact', on, by, at, n, size, speed, big } | { type: 'shatter', id, at, r, fam, vel, why: 'blow' | 'crash' | 'tide' }
//     | { type: 'swallow', id, star, at, r, starAt, starR, shard } | { type: 'vapour', id, at, r, fam, vel }
//     | { type: 'loose', id } | { type: 'away', id }
//     | { type: 'nova', id, at, r, colour, super, reach, speed, name } (a star blown; its worlds' fates follow as the front reaches them,
//       a world thrown as an impact `by` 'nova', one broken a shatter `why` 'blast', one boiled away a vapour `why` 'nova')

import { moonAt, orbitAt } from '../../expanse/shared/orbits';
import { companionAt as companionAtLaw, companionsOf as companionsLaw } from '../../expanse/shared/gen';
import { createSuns } from './suns';

export const WARP = 24; // (a world off the law at 1,000 out goes round in 11 minutes, not 4½ hours; from rest it falls in in about two)
export const ROCHE = 2.3; // (star radii: inside, the tides tear a world apart)
export const GIANT_ROCHE = 1.7; // (a gas giant's radii, for a world a third its size or less)
export const HILL = 7; // (a planet's radii: inside, a loose thing falls round it; a giant's outer moons go out to 6.4)
export const KNOCK = 0.6; // (u/s: a blow less than this leaves a world on its orbit, cratered)
export const ON = 0;
export const MOVED = 1;
export const GONE = 2;
const STAR_DENSITY = 0.25;
const DENSITY = { gas: 0.25, ice: 0.6, rock: 1 };
const COOL = 0.045; // (heat a second, let be: from full to cold in twenty-odd seconds)
const SHARD_LIFE = 150;
const SHARD_MOST = 28;
const CRATERS_MOST = 24;
const KEEP_MOST = 48;
const CATCH = 600; // (seconds of a loose world's going caught up, at most, when it's seen again)
const H_MOST = 1 / 30;
const H_CATCH = 0.2;
const NO_COMPANIONS = Object.freeze([]);

const famOf = (row) => (row?.type === 'gas' || row?.type === 'ringed' ? 'gas' : row?.type === 'ice' || row?.type === 'icy' ? 'ice' : 'rock');
const massOf = (r, fam) => DENSITY[fam] * r * r * r;
const live = (rec) => rec && (rec.mode === 'loose' || rec.mode === 'held');
const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const lawAt = (row, planet, t) => (planet ? moonAt(row, planet, t) : row.centre ? orbitAt(row, t) : [row.at[0], row.at[1], row.at[2]]);
// (a string to a seed, then a small generator: the same shards for the same world)
const seedOf = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const rngOf = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let x = seed;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

export function createCosmos({ warp = WARP, companions = companionsLaw, companionAt = companionAtLaw } = {}) {
  const W2 = warp * warp;
  const recs = new Map(); // id → record (worlds; the shards are apart)
  let shards = [];
  let events = [];
  let clock = 0;
  let made = 0;
  let mute = false;
  const say = (e) => {
    if (!mute) events.push(e);
  };
  const muCache = new Map(); // system id → its star's pull (u³/s², the law's)
  const sunGone = (id) => suns.gone(id); // (suns, below: the stars heated and blown)

  // the star's pull, from its own worlds' orbits: v² r, averaged (the law's, whatever has happened to it)
  const muOf = (s) => {
    let mu = muCache.get(s.id);
    if (mu != null) return mu;
    let sum = 0;
    let n = 0;
    for (const p of s.planets ?? []) {
      if (!p.centre) continue;
      const a = orbitAt(p, 1);
      const b = orbitAt(p, -1);
      const v = len(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2;
      const d = len(p.at[0] - p.centre[0], p.at[1] - p.centre[1], p.at[2] - p.centre[2]);
      if (v > 0 && d > 0) {
        sum += v * v * d;
        n++;
      }
    }
    mu = n ? sum / n : 147;
    muCache.set(s.id, mu);
    return mu;
  };
  // what pulls now: nothing, once the star is gone
  const pullOf = (s) => (sunGone(s.id) ? 0 : muOf(s));
  // a planet's pull: its star's, by how much of the star's mass it is
  const planetMu = (s, r, fam) => (muOf(s) * DENSITY[fam] * r * r * r) / (STAR_DENSITY * s.star.size ** 3);

  // the law's velocity of a body at t (u/s on the shared clock)
  const lawVel = (row, planet, t) => {
    const a = lawAt(row, planet, t + 1);
    const b = lawAt(row, planet, t - 1);
    return [(a[0] - b[0]) / 2, (a[1] - b[1]) / 2, (a[2] - b[2]) / 2];
  };

  const recOf = (id) => recs.get(id) ?? null;
  // where a body is now, whatever has happened to it or its planet (null: gone)
  const bodyAt = (row, planet, t) => {
    const rec = recs.get(row.id);
    if (rec?.mode === 'gone') return null;
    if (live(rec)) return rec.pos;
    if (planet) {
      const pr = recs.get(planet.id);
      if (pr?.mode === 'gone') return null;
      if (live(pr)) {
        const m = moonAt(row, planet, t);
        const o = orbitAt(planet, t);
        return [pr.pos[0] + m[0] - o[0], pr.pos[1] + m[1] - o[1], pr.pos[2] + m[2] - o[2]];
      }
    }
    return lawAt(row, planet, t);
  };
  // and how fast it's going, in the game's seconds
  const bodyVel = (row, planet, t) => {
    const rec = recs.get(row.id);
    if (live(rec)) return rec.vel;
    if (planet) {
      const pr = recs.get(planet.id);
      if (live(pr)) {
        const m = lawVel(row, planet, t);
        const o = lawVel(planet, null, t);
        return [pr.vel[0] + m[0] - o[0], pr.vel[1] + m[1] - o[1], pr.vel[2] + m[2] - o[2]];
      }
    }
    return lawVel(row, planet, t);
  };

  const fill = (rec, row, planet, system, t) => {
    rec.row = row;
    rec.planet = planet;
    rec.system = system;
    rec.r = row.radius;
    rec.fam = famOf(row);
    rec.m = massOf(rec.r, rec.fam);
    // (a world restored loose: it went on while nobody looked, quietly)
    if (live(rec) && rec.savedT != null) {
      const was = mute;
      mute = true;
      let left = Math.max(0, Math.min(CATCH, t - rec.savedT));
      while (left > 1e-6 && live(rec)) {
        const h = Math.min(H_CATCH, left);
        advance([rec], h, t, H_CATCH);
        left -= h;
      }
      mute = was;
    }
    rec.savedT = null;
  };

  const make = (row, planet, system, t) => {
    const fam = famOf(row);
    const rec = {
      id: row.id,
      kind: planet ? 'moon' : 'planet',
      row,
      planet,
      system,
      sysId: system.id,
      planetId: planet?.id ?? null,
      mode: 'orbit',
      pos: [0, 0, 0],
      vel: [0, 0, 0],
      host: null,
      r: row.radius,
      fam,
      m: massOf(row.radius, fam),
      heat: 0,
      heated: false,
      craters: [],
      to: null,
      was: null,
      toVel: [0, 0, 0],
      stiff: 0.6,
      most: 20,
      why: null,
      savedT: null,
      n: made++,
    };
    const at = bodyAt(row, planet, t);
    if (at) rec.pos = [at[0], at[1], at[2]];
    recs.set(row.id, rec);
    return rec;
  };
  const touch = (row, planet, system, t) => {
    const rec = recs.get(row.id);
    if (rec) {
      if (!rec.row) fill(rec, row, planet, system, t);
      if (rec.mode === 'orbit') {
        const at = bodyAt(row, planet, t);
        if (at) rec.pos = [at[0], at[1], at[2]];
      }
      return rec;
    }
    return make(row, planet, system, t);
  };

  // A world off the law: round its star on the faster clock, its velocity
  // the law's times WARP (so a gentle blow leaves it on much the same path);
  // a moon round its planet, with half the speed it would need to stay up
  // under the planet's pull (knocked loose, it comes down).
  const setLoose = (rec, t, kick) => {
    if (rec.mode !== 'orbit') {
      rec.vel[0] += kick[0];
      rec.vel[1] += kick[1];
      rec.vel[2] += kick[2];
      return;
    }
    const s = rec.system;
    if (rec.planet && !live(recs.get(rec.planet.id))) {
      const pv = lawVel(rec.planet, null, t);
      const pAt = orbitAt(rec.planet, t);
      const rel = [rec.pos[0] - pAt[0], rec.pos[1] - pAt[1], rec.pos[2] - pAt[2]];
      const d = len(...rel) || 1;
      const mv = lawVel(rec.row, rec.planet, t);
      const tv = [mv[0] - pv[0], mv[1] - pv[1], mv[2] - pv[2]];
      const tl = len(...tv) || 1;
      const circ = Math.sqrt((W2 * planetMu(s, rec.planet.radius, famOf(rec.planet))) / d) * 0.5;
      rec.vel = [pv[0] + (tv[0] / tl) * circ + kick[0], pv[1] + (tv[1] / tl) * circ + kick[1], pv[2] + (tv[2] / tl) * circ + kick[2]];
      rec.host = rec.planet.id;
    } else {
      const v = bodyVel(rec.row, rec.planet, t);
      const k = rec.planet ? 1 : warp; // (a moon riding a loose planet has its speed already)
      rec.vel = [v[0] * k + kick[0], v[1] * k + kick[1], v[2] * k + kick[2]];
      rec.host = null;
    }
    rec.mode = 'loose';
    say({ type: 'loose', id: rec.id });
  };

  const addCrater = (rec, n, size, t) => {
    rec.craters.push({ n: [n[0], n[1], n[2]], t, size, at: clock });
    if (rec.craters.length > CRATERS_MOST) rec.craters.shift();
  };

  // a broken world's shards: a few, small, hot, flung out (along `dir` too, if a blow broke it)
  const shardsOf = (rec, count, speed, dir = null) => {
    const rand = rngOf(seedOf(`${rec.id}:${clock.toFixed(3)}`));
    const room = Math.max(0, SHARD_MOST - shards.length);
    const n = Math.min(count, room);
    for (let i = 0; i < n; i++) {
      let ux = rand() * 2 - 1;
      let uy = rand() * 2 - 1;
      let uz = rand() * 2 - 1;
      const ul = len(ux, uy, uz) || 1;
      ux /= ul;
      uy /= ul;
      uz /= ul;
      const sp = speed * (0.5 + rand());
      const r = Math.max(1.5, rec.r * (0.08 + 0.1 * rand()));
      const push = dir ? speed * 0.6 : 0;
      shards.push({
        id: `${rec.id}~${made++}`,
        kind: 'shard',
        row: null,
        planet: null,
        system: rec.system,
        sysId: rec.sysId,
        mode: 'loose',
        pos: [rec.pos[0] + ux * rec.r * 0.7, rec.pos[1] + uy * rec.r * 0.7, rec.pos[2] + uz * rec.r * 0.7],
        vel: [rec.vel[0] + ux * sp + (dir ? dir[0] * push : 0), rec.vel[1] + uy * sp + (dir ? dir[1] * push : 0), rec.vel[2] + uz * sp + (dir ? dir[2] * push : 0)],
        host: rec.host,
        r,
        fam: rec.fam,
        m: massOf(r, rec.fam),
        life: SHARD_LIFE,
        from: rec.id,
        grace: 0.8,
        seed: (rand() * 1e9) | 0,
      });
    }
  };

  // a world's moons, its planet gone: on round the star with the speed they had
  const letMoonsGo = (rec, t) => {
    if (rec.kind !== 'planet' || !rec.row) return;
    for (const m of rec.row.moonList ?? []) {
      const mr = recs.get(m.id);
      if (mr?.mode === 'gone' || live(mr)) continue;
      const at = (() => {
        const lm = moonAt(m, rec.row, t);
        const lo = orbitAt(rec.row, t);
        return [rec.pos[0] + lm[0] - lo[0], rec.pos[1] + lm[1] - lo[1], rec.pos[2] + lm[2] - lo[2]];
      })();
      const mv = lawVel(m, rec.row, t);
      const pv = lawVel(rec.row, null, t);
      const one = mr ?? make(m, rec.row, rec.system, t);
      one.pos = at;
      const rel = [mv[0] - pv[0], mv[1] - pv[1], mv[2] - pv[2]];
      one.vel = [rec.vel[0] + rel[0] * warp, rec.vel[1] + rel[1] * warp, rec.vel[2] + rel[2] * warp];
      one.host = null;
      one.mode = 'loose';
    }
  };

  const gone = (rec, why) => {
    rec.mode = 'gone';
    rec.why = why;
    rec.to = null;
    rec.heat = 0;
  };
  const shatter = (rec, why, t, dir = null, speed = 3) => {
    if (rec.kind === 'shard') {
      rec.life = 0;
      return;
    }
    say({ type: 'shatter', id: rec.id, at: [...rec.pos], r: rec.r, fam: rec.fam, vel: [...rec.vel], why });
    shardsOf(rec, Math.max(3, Math.min(8, Math.round(2 + rec.r / 12))), speed, dir);
    gone(rec, why);
    letMoonsGo(rec, t);
  };

  // R, moving, meets body B (a world's entry in the system's table)
  const collide = (R, B, t) => {
    const bRec = recs.get(B.id) ?? null;
    const bAt = live(bRec) ? bRec.pos : B.at;
    const bVel = bodyVel(B.row, B.planet, t);
    const rel = [R.vel[0] - bVel[0], R.vel[1] - bVel[1], R.vel[2] - bVel[2]];
    const speed = len(...rel);
    let n = [R.pos[0] - bAt[0], R.pos[1] - bAt[1], R.pos[2] - bAt[2]];
    const nl = len(...n) || 1;
    n = [n[0] / nl, n[1] / nl, n[2] / nl];
    const at = [bAt[0] + n[0] * B.r, bAt[1] + n[1] * B.r, bAt[2] + n[2] * B.r];
    const bm = massOf(B.r, B.fam);
    const struck = (who, mass, by, size, big) => {
      // the one hit: cratered, and knocked by the share of the blow its mass takes
      const rec = touch(who.row, who.planet, R.system, t);
      addCrater(rec, by === R.id ? n : [-n[0], -n[1], -n[2]], size, t);
      const k = mass / (mass + rec.m);
      const sign = by === R.id ? 1 : -1;
      const dv = [rel[0] * k * sign, rel[1] * k * sign, rel[2] * k * sign];
      say({ type: 'impact', on: rec.id, by, at: by === R.id ? at : [R.pos[0] - n[0] * R.r, R.pos[1] - n[1] * R.r, R.pos[2] - n[2] * R.r], n: by === R.id ? n : [-n[0], -n[1], -n[2]], size, speed, big });
      if (rec.mode === 'orbit') {
        if (len(...dv) > KNOCK) setLoose(rec, t, dv);
      } else if (live(rec)) {
        rec.vel[0] += dv[0];
        rec.vel[1] += dv[1];
        rec.vel[2] += dv[2];
      }
      return rec;
    };
    if (R.kind === 'shard') {
      struck(B, R.m, R.id, Math.max(0.025, Math.min(0.25, (R.r / B.r) * (1 + speed / 15) * 1.2)), false);
      R.life = 0;
      return;
    }
    const q = R.m / bm;
    const sizeOf = (small, big) => Math.max(0.05, Math.min(0.45, (small / big) * (1 + speed / 20)));
    if (q < 0.2) {
      // R is the small one: it breaks, B is cratered
      struck(B, R.m, R.id, sizeOf(R.r, B.r), true);
      shatter(R, 'crash', t, null, 2 + speed * 0.15);
    } else if (q > 5) {
      // B is the small one
      const bRec2 = touch(B.row, B.planet, R.system, t);
      addCrater(R, [-n[0], -n[1], -n[2]], sizeOf(B.r, R.r), t);
      say({ type: 'impact', on: R.id, by: B.id, at: [R.pos[0] - n[0] * R.r, R.pos[1] - n[1] * R.r, R.pos[2] - n[2] * R.r], n: [-n[0], -n[1], -n[2]], size: sizeOf(B.r, R.r), speed, big: true });
      const k = bm / (bm + R.m);
      R.vel[0] -= rel[0] * k;
      R.vel[1] -= rel[1] * k;
      R.vel[2] -= rel[2] * k;
      if (bRec2.mode === 'orbit') bRec2.vel = [...bodyVel(B.row, B.planet, t)];
      shatter(bRec2, 'crash', t, null, 2 + speed * 0.15);
    } else {
      // two of a size: both break, fast; slow, the smaller breaks on the bigger
      const bRec2 = touch(B.row, B.planet, R.system, t);
      if (bRec2.mode === 'orbit') bRec2.vel = [...bodyVel(B.row, B.planet, t)];
      if (speed > 3) {
        say({ type: 'impact', on: B.id, by: R.id, at, n, size: 0.45, speed, big: true });
        shatter(R, 'crash', t, null, 2 + speed * 0.2);
        shatter(bRec2, 'crash', t, null, 2 + speed * 0.2);
      } else if (R.m <= bm) {
        struck(B, R.m, R.id, 0.4, true);
        shatter(R, 'crash', t);
      } else {
        addCrater(R, [-n[0], -n[1], -n[2]], 0.4, t);
        say({ type: 'impact', on: R.id, by: B.id, at: [R.pos[0] - n[0] * R.r, R.pos[1] - n[1] * R.r, R.pos[2] - n[2] * R.r], n: [-n[0], -n[1], -n[2]], size: 0.4, speed, big: true });
        shatter(bRec2, 'crash', t);
      }
    }
  };

  // the bodies of a system as they are now (each a world's entry), made once a step
  const tables = new Map();
  const tableOf = (s, t, fresh = false) => {
    if (fresh) tables.delete(s.id);
    let tab = tables.get(s.id);
    if (tab) return tab;
    tab = [];
    // (a gone star's worlds that no record names are gone with it)
    const dead = sunGone(s.id);
    for (const p of s.planets ?? []) {
      if (dead && !recs.has(p.id)) continue;
      const at = bodyAt(p, null, t);
      if (at) tab.push({ id: p.id, row: p, planet: null, r: p.radius, fam: famOf(p), at, moons: p.moonList?.length ?? 0 });
      for (const m of p.moonList ?? []) {
        if (dead && !recs.has(m.id) && !live(recs.get(p.id))) continue;
        const ma = bodyAt(m, p, t);
        if (ma) tab.push({ id: m.id, row: m, planet: p, r: m.radius, fam: famOf(m), at: ma, moons: 0 });
      }
    }
    tables.set(s.id, tab);
    return tab;
  };

  const hostOf = (rec, tab) => {
    if (!rec.host) return null;
    const e = tab.find((o) => o.id === rec.host);
    if (!e) return null;
    const hr = recs.get(e.id);
    return { e, at: live(hr) ? hr.pos : e.at, loose: live(hr), mu: planetMu(rec.system, e.r, e.fam) };
  };

  // one step of everything in `list` (the live worlds and shards): pulled or held, moved, then met
  const advance = (list, dt, t, most = H_MOST) => {
    const steps = Math.max(1, Math.ceil(dt / most - 1e-9));
    const h = dt / steps;
    for (let k = 0; k < steps; k++) {
      tables.clear();
      for (const rec of list) {
        if (!live(rec) || !rec.system || (rec.kind === 'shard' && rec.life <= 0)) continue;
        const s = rec.system;
        const tab = tableOf(s, t);
        let ax = 0;
        let ay = 0;
        let az = 0;
        if (rec.mode === 'held' && rec.to) {
          // a spring onto where it's held, as quick as its weight lets it answer
          const w = rec.stiff;
          ax = w * w * (rec.to[0] - rec.pos[0]) + 2 * w * (rec.toVel[0] - rec.vel[0]);
          ay = w * w * (rec.to[1] - rec.pos[1]) + 2 * w * (rec.toVel[1] - rec.vel[1]);
          az = w * w * (rec.to[2] - rec.pos[2]) + 2 * w * (rec.toVel[2] - rec.vel[2]);
          const a = len(ax, ay, az);
          if (a > rec.most) {
            ax *= rec.most / a;
            ay *= rec.most / a;
            az *= rec.most / a;
          }
        } else {
          const host = hostOf(rec, tab);
          if (host) {
            const dx = rec.pos[0] - host.at[0];
            const dy = rec.pos[1] - host.at[1];
            const dz = rec.pos[2] - host.at[2];
            const d = len(dx, dy, dz);
            if (d > HILL * host.e.r) rec.host = null;
            else {
              const g = (W2 * host.mu) / (d * d * d);
              ax -= dx * g;
              ay -= dy * g;
              az -= dz * g;
            }
          }
          // (the star's pull on all but what falls round a planet on the law, whose frame barely turns)
          const mu = pullOf(s);
          if (mu > 0 && (!host || host.loose || !rec.host)) {
            const dx = rec.pos[0] - s.at[0];
            const dy = rec.pos[1] - s.at[1];
            const dz = rec.pos[2] - s.at[2];
            const d = Math.max(1, len(dx, dy, dz));
            const g = (W2 * mu) / (d * d * d);
            ax -= dx * g;
            ay -= dy * g;
            az -= dz * g;
          }
        }
        rec.vel[0] += ax * h;
        rec.vel[1] += ay * h;
        rec.vel[2] += az * h;
        rec.pos[0] += rec.vel[0] * h;
        rec.pos[1] += rec.vel[1] * h;
        rec.pos[2] += rec.vel[2] * h;
      }
      // then what each meets
      for (const rec of list) {
        if (!live(rec) || !rec.system || (rec.kind === 'shard' && rec.life <= 0)) continue;
        meet(rec, t, h);
      }
    }
  };

  const meet = (rec, t, h) => {
    const s = rec.system;
    const tab = tableOf(s, t);
    const shard = rec.kind === 'shard';
    if (shard) {
      rec.life -= h;
      rec.grace -= h;
      if (rec.life <= 0) return;
    }
    // the star, and its companions
    const sd = len(rec.pos[0] - s.at[0], rec.pos[1] - s.at[1], rec.pos[2] - s.at[2]);
    const S = s.star.size;
    const dead = sunGone(s.id);
    if (!dead && sd < S + rec.r * 0.5) return swallow(rec, s.id, s.at, S, t);
    // (a gone star's companions went with it: inside its vapour line, stars.js)
    for (const c of dead ? NO_COMPANIONS : companions(s)) {
      const ca = companionAt(c, s, t);
      if (len(rec.pos[0] - ca[0], rec.pos[1] - ca[1], rec.pos[2] - ca[2]) < c.size + rec.r * 0.5) return swallow(rec, `${s.id}:c${c.k}`, ca, c.size, t);
    }
    if (!dead && !shard && rec.r > 3 && sd < ROCHE * S) return shatter(rec, 'tide', t, null, 1.5);
    if (sd > Math.max(6000, 3 * (s.reach ?? 2000))) {
      gone(rec, 'away');
      if (shard) rec.life = 0;
      else say({ type: 'away', id: rec.id });
      return;
    }
    // the worlds of its system
    for (const e of tab) {
      if (e.id === rec.id) continue;
      if (e.planet && e.planet.id === rec.id) continue; // (its own moons ride with it)
      if (shard && e.id === rec.from && rec.grace > 0) continue;
      const er = recs.get(e.id);
      if (er?.mode === 'gone') continue;
      const at = live(er) ? er.pos : e.at;
      const dx = rec.pos[0] - at[0];
      const dy = rec.pos[1] - at[1];
      const dz = rec.pos[2] - at[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      const touchAt = rec.r + e.r;
      if (d2 < touchAt * touchAt) {
        collide(rec, e, t);
        return;
      }
      // a giant's tides tear a small world that comes too near
      if (!shard && e.fam === 'gas' && e.r >= 3 * rec.r && d2 < (GIANT_ROCHE * e.r) ** 2) return shatter(rec, 'tide', t, null, 1.5);
      // inside a bigger world's pull, it falls round that world
      if (!rec.host && rec.mode === 'loose' && e.r > 1.5 * rec.r && !(er && live(er) && er.host === rec.id) && d2 < (HILL * e.r * 0.8) ** 2) rec.host = e.id;
    }
  };

  const swallow = (rec, star, starAt, starR, t) => {
    say({ type: 'swallow', id: rec.id, star, at: [...rec.pos], r: rec.r, starAt: [...starAt], starR, shard: rec.kind === 'shard' });
    if (rec.kind === 'shard') {
      rec.life = 0;
      return;
    }
    gone(rec, 'star');
    letMoonsGo(rec, t);
  };

  // a world boiled away: its gas, a little molten rock, its moons let go
  const vaporise = (rec, t, why = 'vapour') => {
    if (rec.mode === 'orbit') rec.vel = [...bodyVel(rec.row, rec.planet, t)].map((v) => v * (rec.planet ? 1 : warp));
    say({ type: 'vapour', id: rec.id, at: [...rec.pos], r: rec.r, fam: rec.fam, vel: [...rec.vel], why });
    shardsOf(rec, 4, 2.5);
    gone(rec, why);
    letMoonsGo(rec, t);
  };

  const suns = createSuns({ recs, touch, setLoose, shatter, vaporise, addCrater, tableOf, bodyVel, warp, say, clock: () => clock, mark: () => made++ });

  const listNow = () => {
    const list = [];
    for (const rec of recs.values()) if (live(rec) && rec.system) list.push(rec);
    for (const sh of shards) list.push(sh);
    return list;
  };

  return {
    place(row, planet, system, at, t) {
      const rec = recs.get(row.id);
      if (rec && !rec.row) fill(rec, row, planet, system, t);
      if (rec?.mode === 'gone') return GONE;
      if (live(rec)) {
        at[0] = rec.pos[0];
        at[1] = rec.pos[1];
        at[2] = rec.pos[2];
        return MOVED;
      }
      if (planet) {
        const pr = recs.get(planet.id);
        if (pr && !pr.row) fill(pr, planet, null, system, t);
        if (pr?.mode === 'gone') return GONE;
        if (live(pr)) {
          const o = orbitAt(planet, t);
          at[0] += pr.pos[0] - o[0];
          at[1] += pr.pos[1] - o[1];
          at[2] += pr.pos[2] - o[2];
          return MOVED;
        }
      }
      // (a gone star's world that no record names went with it)
      return sunGone(system?.id) ? GONE : ON;
    },
    record: recOf,
    records: () => recs.values(),
    shards: () => shards,
    touch,
    loosen(row, planet, system, t, kick = [0, 0, 0]) {
      const rec = touch(row, planet, system, t);
      if (rec.mode !== 'gone') setLoose(rec, t, kick);
      return rec;
    },
    // a blow from outside (the payload): a crater where it came from, then knocked or broken
    strike(row, planet, system, t, { dir, kick = 3, size = 0.3, breaks = false, by = 'payload' }) {
      const rec = touch(row, planet, system, t);
      if (rec.mode === 'gone') return rec;
      const n = [-dir[0], -dir[1], -dir[2]];
      addCrater(rec, n, size, t);
      say({ type: 'impact', on: rec.id, by, at: [rec.pos[0] + n[0] * rec.r, rec.pos[1] + n[1] * rec.r, rec.pos[2] + n[2] * rec.r], n, size, speed: kick, big: true });
      if (breaks) {
        if (rec.mode === 'orbit') rec.vel = [...bodyVel(row, planet, t)].map((v) => v * (planet ? 1 : warp));
        shatter(rec, 'blow', t, dir, 2 + kick * 0.5);
      } else setLoose(rec, t, [dir[0] * kick, dir[1] * kick, dir[2] * kick]);
      return rec;
    },
    heat(row, planet, system, t, amount) {
      const rec = touch(row, planet, system, t);
      if (rec.mode === 'gone') return rec;
      rec.heat += amount;
      rec.heated = true;
      if (rec.heat >= 1) vaporise(rec, t);
      return rec;
    },
    // the vaporiser on a sun: it heats, and at full heat it blows
    heatStar: (system, t, amount) => suns.heat(system, t, amount),
    star: (system) => suns.look(system),
    sun: (id) => suns.get(id),
    suns: () => suns.all(),
    hold(row, planet, system, t, to, { stiff = 0.6, most = 20 } = {}) {
      const rec = touch(row, planet, system, t);
      if (rec.mode === 'gone') return rec;
      if (rec.mode === 'orbit') rec.vel = [...bodyVel(row, planet, t)];
      rec.mode = 'held';
      rec.host = null;
      rec.to = [to[0], to[1], to[2]];
      rec.was = null;
      rec.toVel = [0, 0, 0];
      rec.stiff = stiff;
      rec.most = most;
      return rec;
    },
    steer(id, to) {
      const rec = recs.get(id);
      if (rec?.mode !== 'held') return;
      rec.to = [to[0], to[1], to[2]];
    },
    release(id, vel = null) {
      const rec = recs.get(id);
      if (!rec || rec.mode === 'gone' || rec.mode === 'orbit') return rec ?? null;
      if (vel) rec.vel = [vel[0], vel[1], vel[2]];
      rec.mode = 'loose';
      rec.to = null;
      rec.host = null;
      return rec;
    },
    step(dt, t, { mute: quiet = false } = {}) {
      const was = mute;
      mute = quiet;
      const d = Math.max(0, Math.min(dt, 0.25));
      clock += d;
      // (a held world's aim moves with the ship: its speed, for the spring)
      for (const rec of recs.values()) {
        if (rec.mode === 'held' && rec.to) {
          if (rec.was && d > 0) for (let i = 0; i < 3; i++) rec.toVel[i] = (rec.to[i] - rec.was[i]) / d;
          rec.was = [...rec.to];
        }
        if (rec.heat > 0 && !rec.heated) rec.heat = Math.max(0, rec.heat - COOL * d);
        rec.heated = false;
      }
      suns.step(d, t);
      if (d > 0) advance(listNow(), d, t);
      shards = shards.filter((sh) => sh.life > 0);
      mute = was;
    },
    drain() {
      const out = events;
      events = [];
      return out;
    },
    // what's kept across a reload: the worlds (not the shards), the newest KEEP_MOST
    save(t) {
      const all = [...recs.values()].filter((r) => r.mode !== 'orbit' || r.craters.length || r.heat > 0);
      all.sort((a, b) => a.n - b.n);
      const kept = all.slice(-KEEP_MOST);
      return {
        v: 1,
        t,
        recs: kept.map((r) => ({
          id: r.id,
          k: r.kind,
          s: r.sysId,
          p: r.planetId,
          mode: r.mode === 'held' ? 'loose' : r.mode,
          pos: r.pos.map((v) => Math.round(v * 100) / 100),
          vel: r.vel.map((v) => Math.round(v * 1000) / 1000),
          host: r.host,
          heat: Math.round(r.heat * 100) / 100,
          why: r.why,
          cr: r.craters.map((c) => ({ n: c.n.map((v) => Math.round(v * 1e4) / 1e4), t: c.t, size: c.size, age: Math.round(clock - c.at) })),
        })),
        suns: suns.save(),
      };
    },
    load(saved) {
      if (!saved || saved.v !== 1 || !Array.isArray(saved.recs)) return;
      suns.load(saved.suns);
      for (const o of saved.recs) {
        if (typeof o?.id !== 'string' || recs.has(o.id)) continue;
        const ok = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
        recs.set(o.id, {
          id: o.id,
          kind: o.k === 'moon' ? 'moon' : 'planet',
          row: null,
          planet: null,
          system: null,
          sysId: o.s ?? null,
          planetId: o.p ?? null,
          mode: ['orbit', 'loose', 'gone'].includes(o.mode) ? o.mode : 'orbit',
          pos: ok(o.pos) ? [...o.pos] : [0, 0, 0],
          vel: ok(o.vel) ? [...o.vel] : [0, 0, 0],
          host: typeof o.host === 'string' ? o.host : null,
          r: 1,
          fam: 'rock',
          m: 1,
          heat: Number.isFinite(o.heat) ? o.heat : 0,
          heated: false,
          craters: (Array.isArray(o.cr) ? o.cr : []).filter((c) => ok(c?.n) && Number.isFinite(c.size)).map((c) => ({ n: [...c.n], t: Number(c.t) || 0, size: c.size, at: clock - (Number(c.age) || 0) })),
          to: null,
          was: null,
          toVel: [0, 0, 0],
          stiff: 0.6,
          most: 20,
          why: o.why ?? null,
          savedT: Number.isFinite(saved.t) ? saved.t : null,
          n: made++,
        });
      }
    },
    clock: () => clock,
    clear() {
      recs.clear();
      suns.clear();
      shards = [];
      events = [];
    },
  };
}

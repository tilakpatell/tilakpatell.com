// The stars the vaporiser is held on (cosmos.js's, apart so neither file
// outgrows a read): each one heated gets a record, cools if it's let be, and
// at full heat blows (stars.js's numbers). Its pull goes with it, so every
// world it held is let off the law at once and goes on straight along the
// way it was going; then the blast front runs out from where it was, and each
// world it reaches is boiled away, broken or thrown outward (scorched on the
// side that faced its star) by how far out it is. Pure (no three.js).
//
//   createSuns({ recs, touch, setLoose, shatter, vaporise, addCrater, tableOf, bodyVel, warp, say, clock, mark }) → {
//     gone(id) → whether a system's star is gone
//     heat(system, t, amount) → its record; look(system) → { heat, gone } | null; get(id); all()
//     step(dt, t)                     cooling, and each blast's front a step on
//     save() → [{ id, mode, super, age }]; load(list); clear() }
//   recs: cosmos's records by id; touch, setLoose, shatter, vaporise, addCrater, tableOf(system, t, fresh), bodyVel: its own;
//   say(event); clock() → cosmos's seconds; mark() → the next record number (saves keep the newest)
//   a record: { id, system, mode: 'on' | 'gone', heat, super, blast, at, r, colour, name, goneAt, n }

import { blastKick, blastOf, doomOf, frontAt } from './stars';

const KEEP = 16; // (stars blown, kept across a reload)
const COOL = 0.03; // (a star let be cools slower than a world: from full in half a minute)

const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const live = (rec) => rec && (rec.mode === 'loose' || rec.mode === 'held');

export function createSuns({ recs, touch, setLoose, shatter, vaporise, addCrater, tableOf, bodyVel, warp, say, clock, mark }) {
  const suns = new Map(); // system id → its star's record
  const fill = (sun, s) => {
    sun.system = s;
    sun.at = [s.at[0], s.at[1], s.at[2]];
    sun.r = s.star.size;
    sun.colour = s.star.color ?? '#ffffff';
    sun.name = s.name ?? null;
  };
  const blank = (id, mode, more = {}) => ({ id, system: null, mode, heat: 0, heated: false, super: false, blast: null, at: null, r: 1, colour: '#ffffff', name: null, goneAt: 0, look: { heat: 0, gone: mode === 'gone' }, n: mark(), ...more });
  const sunOf = (s) => {
    let sun = suns.get(s.id);
    if (!sun) suns.set(s.id, (sun = blank(s.id, 'on')));
    if (!sun.system) fill(sun, s);
    return sun;
  };
  // the world's speed as it goes off the law (WARP times the law's; a moon's is its own)
  const offLaw = (rec, t) => {
    if (rec.mode === 'orbit') rec.vel = [...bodyVel(rec.row, rec.planet, t)].map((v) => v * (rec.planet ? 1 : warp));
  };

  // the star blown: its pull gone, every world on along the way it was going, and a front run out
  const nova = (sun, t) => {
    const s = sun.system;
    const b = blastOf(s.star, s.reach ?? 2000);
    sun.mode = 'gone';
    sun.heat = 0;
    sun.super = b.super;
    sun.goneAt = clock();
    sun.blast = { ...b, age: 0, hit: new Set() };
    for (const p of s.planets ?? []) {
      const rec = touch(p, null, s, t);
      if (rec.mode === 'orbit') setLoose(rec, t, [0, 0, 0]);
    }
    say({ type: 'nova', id: s.id, at: [...sun.at], r: sun.r, colour: sun.colour, super: b.super, reach: b.reach, speed: b.speed, name: sun.name });
  };

  // the front a step on: each world it has reached since, boiled away, broken or thrown by how far out it is
  const blastStep = (sun, dt, t) => {
    const b = sun.blast;
    const s = sun.system;
    b.age += dt;
    const front = frontAt(b, b.age);
    for (const e of tableOf(s, t, true)) {
      if (b.hit.has(e.id)) continue;
      const er = recs.get(e.id);
      if (er?.mode === 'gone') continue;
      const at = live(er) ? er.pos : e.at;
      const off = [at[0] - sun.at[0], at[1] - sun.at[1], at[2] - sun.at[2]];
      const d = len(...off) || 1;
      if (d - e.r > front) continue;
      b.hit.add(e.id);
      const doom = doomOf(b, d);
      // (a moon thrown with its planet rides it: the planet took the blow)
      if (doom === 'fling' && e.planet && live(recs.get(e.planet.id)) && !live(er)) continue;
      const out = [off[0] / d, off[1] / d, off[2] / d];
      const rec = touch(e.row, e.planet, s, t);
      const k = blastKick(b, d, rec.r);
      if (doom === 'vapour') vaporise(rec, t, 'nova');
      else if (doom === 'shatter') {
        offLaw(rec, t);
        shatter(rec, 'blast', t, out, 2 + k * 0.1);
      } else {
        const n = [-out[0], -out[1], -out[2]];
        addCrater(rec, n, 0.45, t);
        rec.heat = Math.max(rec.heat, Math.min(0.95, (b.heat * b.shatter) / d));
        say({ type: 'impact', on: rec.id, by: 'nova', at: [rec.pos[0] + n[0] * rec.r, rec.pos[1] + n[1] * rec.r, rec.pos[2] + n[2] * rec.r], n, size: 0.45, speed: k, big: false });
        setLoose(rec, t, [out[0] * k, out[1] * k, out[2] * k]);
      }
    }
    if (front >= b.reach) sun.blast = null;
  };

  return {
    gone: (id) => suns.get(id)?.mode === 'gone',
    heat(system, t, amount) {
      const sun = sunOf(system);
      if (sun.mode === 'gone') return sun;
      sun.heat += amount;
      sun.heated = true;
      if (sun.heat >= 1) nova(sun, t);
      return sun;
    },
    look(system) {
      const sun = suns.get(system.id);
      if (!sun) return null;
      if (!sun.system) fill(sun, system);
      sun.look.heat = sun.heat;
      sun.look.gone = sun.mode === 'gone';
      return sun.look;
    },
    get: (id) => suns.get(id) ?? null,
    // (a list, not the map's iterator: a frame walks it more than once, novae.js's blasts then its remnants)
    all: () => [...suns.values()],
    step(dt, t) {
      for (const sun of suns.values()) {
        if (sun.heat > 0 && !sun.heated) sun.heat = Math.max(0, sun.heat - COOL * dt);
        sun.heated = false;
        if (sun.blast && dt > 0) blastStep(sun, dt, t);
      }
    },
    // (the stars blown, the newest KEEP; one only heated cools in a minute, and isn't kept)
    save: () =>
      [...suns.values()]
        .filter((o) => o.mode === 'gone')
        .sort((a, b) => a.n - b.n)
        .slice(-KEEP)
        .map((o) => ({ id: o.id, mode: o.mode, super: o.super, age: Math.round(clock() - o.goneAt) })),
    load(list) {
      for (const o of Array.isArray(list) ? list : []) {
        if (typeof o?.id !== 'string' || suns.has(o.id) || o.mode !== 'gone') continue;
        suns.set(o.id, blank(o.id, 'gone', { super: Boolean(o.super), goneAt: clock() - (Number(o.age) || 0) }));
      }
    },
    clear: () => suns.clear(),
  };
}

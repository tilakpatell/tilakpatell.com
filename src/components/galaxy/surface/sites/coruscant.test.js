// Coruscant is platforms over a 330 m drop: whatever is walked on, by you or
// by its people, has a deck under it, and what is built stands against the
// deck that leads to it. The decks here are worked out from the site's own
// things, as props/core.js's builders lay them (their `floors`).
import { describe, expect, it } from 'vitest';
import { roamOn } from '../roam';
import { siteOf } from './index';
import { lane } from './coruscant';

const site = siteOf('coruscant');

// a builder's deck, in its own frame (props/core.js: cplatform, deck, skybridge)
const DECKS = {
  cplatform: (t) => ({ r: t.opts?.r ?? 28 }),
  deck: (t) => ({ hw: t.opts?.hw ?? 50, hd: t.opts?.hd ?? 35 }),
  skybridge: (t) => ({ hw: (t.opts?.w ?? 6) / 2, hd: (t.opts?.len ?? 100) / 2 }),
};
const decks = site.things_all.filter((t) => DECKS[t.kind]).map((t) => ({ kind: t.kind, x: t.at[0], z: t.at[1], yaw: t.yaw ?? 0, ...DECKS[t.kind](t) }));
// (walker.js's onFloor, with `m` metres kept from the edge)
const onDeck = (f, [x, z], m = 0) => {
  if (f.r != null) return Math.hypot(x - f.x, z - f.z) <= f.r - m;
  const dx = x - f.x;
  const dz = z - f.z;
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  return Math.abs(dx * c - dz * s) <= f.hw - m && Math.abs(dx * s + dz * c) <= f.hd - m;
};
const stood = (p, m = 0.3) => decks.some((f) => onDeck(f, p, m));
// every half metre of the straight way from a to b
const walked = (a, b) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5);
  for (let i = 0; i <= n; i++) if (!stood([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])) return false;
  return true;
};
const ring = ([x, z], r) => Array.from({ length: 24 }, (_, i) => [x + Math.sin((i / 24) * Math.PI * 2) * r, z + Math.cos((i / 24) * Math.PI * 2) * r]);
const outside = site.life.filter((a) => !a.zone);
const thing = (kind) => site.things_all.find((t) => t.kind === kind);

describe('Coruscant, over the drop', () => {
  it('has no free roam: its ground is the city’s floor, far under the platforms', () => {
    expect(site.fall).toBeGreaterThan(site.ground.layers[0].height);
    expect(roamOn(site, null)).toBe(false);
    // (the other worlds roam as they did)
    expect(roamOn(siteOf('lothal'), null)).toBe(true);
  });

  it('joins every skybridge to a platform at each end', () => {
    const bridges = decks.filter((f) => f.kind === 'skybridge');
    expect(bridges).toHaveLength(6);
    for (const b of bridges) {
      const along = [Math.sin(b.yaw), Math.cos(b.yaw)];
      for (const side of [-1, 1]) {
        // (the bridge's end, corner to corner, is over the platform: no slot to step into)
        const end = [b.x + along[0] * b.hd * side, b.z + along[1] * b.hd * side];
        for (const k of [-1, 0, 1]) {
          const p = [end[0] + along[1] * b.hw * k, end[1] - along[0] * b.hw * k];
          expect(decks.some((f) => f.kind !== 'skybridge' && onDeck(f, p)), `a bridge’s end at ${p.map(Math.round)}`).toBe(true);
        }
      }
    }
  });

  it('keeps its people on the decks, wherever they stand, wander or walk', () => {
    for (const a of outside) {
      const who = a.name ?? a.kind;
      if (a.path) {
        a.path.forEach((p, i) => expect(walked(p, a.path[(i + 1) % a.path.length]), `${who}’s walk from ${p.map(Math.round)}`).toBe(true));
        continue;
      }
      expect(stood(a.at), who).toBe(true);
      const reach = (a.spread ?? 0) + (a.still ? 0 : (a.roam ?? 0));
      for (const p of ring(a.at, reach)) expect(stood(p), `${who}, ${reach} m from ${a.at}`).toBe(true);
    }
  });

  it('lays a lane along a bridge, out on one side and back on the other', () => {
    const l = lane([0, 0], [100, 0], 10, 90, 2);
    expect(l.map((p) => p.map((v) => +v.toFixed(6)))).toEqual([[10, -2], [90, -2], [90, 2], [10, 2]]);
  });

  it('puts what its people go to, its ride, its doors and its quests’ spots on a deck', () => {
    for (const w of site.wants.filter((q) => !q.zone)) for (const p of ring(w.at, 1.6)) expect(stood(p), `the want ${w.id}`).toBe(true);
    for (const r of site.rides) expect(stood(r.at, 2), r.kind).toBe(true);
    for (const z of site.zones) {
      expect(stood(z.door.at, 0.5), `${z.id}’s door`).toBe(true);
      expect(stood(z.back, 0.5), `the way out of ${z.id}`).toBe(true);
    }
    for (const q of site.quests)
      for (const st of q.steps.filter((s) => !s.zone)) {
        if (st.at) expect(stood(st.at), `${q.id}’s spot`).toBe(true);
        for (const sp of [].concat(st.spawn ?? [])) for (const p of ring(sp.at, (sp.spread ?? 0) + (sp.roam ?? 0))) expect(stood(p), `${q.id}’s ${sp.kind}`).toBe(true);
      }
  });

  it('stands the Temple, the Senate and 500 Republica against the decks that lead to them', () => {
    // the Temple's foot (a 200 m square: its solid) is over the plaza's far edge, and its door before its wall
    const temple = thing('jeditemple');
    const face = temple.at[1] - temple.solid.box[1];
    const plaza = decks.find((f) => f.kind === 'deck' && Math.abs(f.x) < 1);
    expect(plaza.z + plaza.hd).toBeGreaterThanOrEqual(face);
    const door = site.zones.find((z) => z.id === 'temple').door;
    expect(face - door.at[1]).toBeGreaterThan(1);
    expect(face - door.at[1]).toBeLessThan(door.r + 2);
    // the Senate's drum meets its plaza's edge
    const senate = thing('senate');
    const steps = decks.find((f) => f.kind === 'deck' && f.x > 300);
    expect(Math.abs(senate.at[0] - senate.solid.r - (steps.x + steps.hw))).toBeLessThan(0.5);
    // the veranda is against the tower's wall, most of it clear of it, and has the city under it
    const tower = thing('republica');
    const veranda = decks.find((f) => f.kind === 'cplatform' && f.x < -300 && f.z > 0);
    const off = Math.hypot(veranda.x - tower.at[0], veranda.z - tower.at[1]);
    expect(off - veranda.r).toBeLessThan(tower.solid.r);
    expect(off).toBeGreaterThan(tower.solid.r + veranda.r * 0.5);
    expect(site.things_all.some((t) => t.kind === 'plinth' && t.at[0] === tower.at[0] && t.at[1] === tower.at[1])).toBe(true);
  });

  it('opens each door outside its building’s wall', () => {
    // (the diner's and the club's walls, their boxes turned as they stand)
    const walls = [
      { zone: 'dex', kind: 'dexdiner', hw: 10, hd: 5.2 },
      { zone: 'club', kind: 'club', hw: thing('club').solid.box[0], hd: thing('club').solid.box[1] },
    ];
    for (const w of walls) {
      const t = thing(w.kind);
      const z = site.zones.find((q) => q.id === w.zone);
      const inWall = (p, m = 0) => onDeck({ x: t.at[0], z: t.at[1], yaw: t.yaw, hw: w.hw + m, hd: w.hd + m }, p);
      expect(inWall(z.door.at), `${w.zone}’s door`).toBe(false);
      // (and within its ring's reach of the wall: you can walk up to it)
      expect(inWall(z.door.at, z.door.r - 0.6), `${w.zone}’s door, from the wall`).toBe(true);
      expect(inWall(z.back, 0.6), `the way out of ${w.zone}`).toBe(false);
    }
  });
});

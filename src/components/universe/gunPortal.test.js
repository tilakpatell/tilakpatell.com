import { describe, expect, it } from 'vitest';
import { CROSS, DROPS, GUN, doorMood, doorRadius, gunHit, gunOpen, gunSpot, gunTransit, lipDrops, surgeAt } from './gunPortal';
import { mapLength } from '../../data/hulls';
import { MAP_METRE } from '../../data/hulls';
import { T } from '../hyperspace3d/timeline';
import { portalAt } from '../jumps/timing';
import { POSITIONS, inSector, sectorOf } from './layout';
import { noseOf } from './ship';
import { MOONS } from './universes';

const ship = (over = {}) => ({ x: 0, y: 0, z: 300, heading: 0, pitch: 0, bank: 0, speed: 3, vy: 0, ...over });
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the portal gun', () => {
  it('opens its portal dead ahead of the nose, facing back at the ship', () => {
    const s = ship({ heading: 0.7, pitch: 0.2 });
    const g = gunSpot(s);
    const n = noseOf(s);
    const d = apart(g.at, [s.x, s.y, s.z]);
    expect(d).toBeGreaterThanOrEqual(GUN.near - 1e-9);
    // on the nose line
    for (let i = 0; i < 3; i++) expect(g.at[i]).toBeCloseTo([s.x, s.y, s.z][i] + n[i] * d, 5);
    expect(g.normal).toEqual(n);
  });

  it('opens further ahead the faster the ship goes, but not out of sight', () => {
    expect(apart(gunSpot(ship({ speed: 12 })).at, [0, 0, 300])).toBeGreaterThan(apart(gunSpot(ship({ speed: 1 })).at, [0, 0, 300]));
    expect(apart(gunSpot(ship({ speed: 300 })).at, [0, 0, 300])).toBeLessThanOrEqual(GUN.far);
  });

  it('splats open, holds, then shuts', () => {
    expect(gunOpen(0)).toBe(0);
    expect(gunOpen(GUN.bolt)).toBe(0); // (the bolt's still flying)
    expect(gunOpen(GUN.bolt + GUN.open)).toBeGreaterThan(0.95);
    expect(gunOpen(GUN.life / 2)).toBeCloseTo(1, 5);
    expect(gunOpen(GUN.life)).toBe(0);
    expect(gunOpen(GUN.life + 1)).toBe(0);
    // shut early (the ship's through): closing from then
    expect(gunOpen(3, 2.9)).toBeLessThan(1);
    expect(gunOpen(2.9 + GUN.close, 2.9)).toBe(0);
  });

  it('takes a ship that flies through its middle while it is open, not one that goes by', () => {
    const g = gunSpot(ship());
    const [x, y, z] = g.at;
    const open = GUN.bolt + GUN.open + 0.1;
    expect(gunHit({ x, y, z: z + 1 }, { x, y, z: z - 1 }, g, open)).toBe(true);
    expect(gunHit({ x: x + GUN.reach * 1.5, y, z: z + 1 }, { x: x + GUN.reach * 1.5, y, z: z - 1 }, g, open)).toBe(false);
    expect(gunHit({ x, y, z: z + 1 }, { x, y, z: z - 1 }, g, GUN.bolt * 0.5)).toBe(false); // (not open yet)
    expect(gunHit({ x, y, z: z + 1 }, { x, y, z: z - 1 }, null, open)).toBe(false);
  });

  it('from anywhere at home, opens on the Curve at one of its worlds, the ship held where it went in', () => {
    const s = ship({ x: 2400, z: -900, heading: 2.2, speed: 40 });
    expect(sectorOf(s.x, s.y, s.z)).toBe('main');
    const seen = new Set();
    for (let i = 0; i < MOONS.length; i++) {
      const t = gunTransit(s, () => (i + 0.5) / MOONS.length);
      expect(t.via).toBe('rmportal');
      expect(t.out.curve).toBe(true);
      expect(t.out.sector).toBeUndefined();
      expect(t.out.label).toBe(MOONS.find((m) => m.id === t.out.world).label);
      seen.add(t.out.world);
      // (not put anywhere on the map: where it went in, still)
      const o = t.out.ship;
      expect([o.x, o.y, o.z]).toEqual([s.x, s.y, s.z]);
      expect(o.speed).toBe(0);
    }
    // every one of them, by the roll
    expect(seen.size).toBe(MOONS.length);
  });

  it('from Rick’s dimension, goes home and comes out facing the C-137 planet', () => {
    const s = ship({ ...Object.fromEntries(['x', 'y', 'z'].map((k, i) => [k, inSector('rickmorty', [300, 0, 900])[i]])) });
    const t = gunTransit(s);
    expect(t.via).toBe('rmportal-back');
    expect(t.out.sector).toBe('main');
    const o = t.out.ship;
    const home = POSITIONS.rickmorty;
    const [fx, , fz] = noseOf(o);
    const to = [home[0] - o.x, home[2] - o.z];
    expect((fx * to[0] + fz * to[1]) / Math.hypot(...to)).toBeGreaterThan(0.95);
  });
});

describe('flying into a Rick portal', () => {
  it('starts its jump with the portal about the screen’s height and closing in, before the flash', () => {
    expect(CROSS.from).toBeGreaterThan(T.drift);
    expect(CROSS.from).toBeLessThan(T.jump);
    const { grow, open, inside } = portalAt(CROSS.from / 1000, { aspect: 16 / 9 });
    expect(grow).toBeGreaterThan(0.4);
    expect(grow).toBeLessThan(0.65);
    expect(open).toBe(1);
    expect(inside).toBe(0);
  });

  it('goes through on its own only well after the jump would have had it through', () => {
    expect(CROSS.most * 1000).toBeGreaterThan(T.jump + 20 - CROSS.from + 1000);
  });

  it('waits far longer once the page’s overlay has the jump: a cold one loading never finds the ship gone through', () => {
    expect(CROSS.held).toBeGreaterThan(CROSS.most * 4);
    // (a safety only: an overlay that hangs still lets the ship go in the end)
    expect(Number.isFinite(CROSS.held)).toBe(true);
  });
});

describe('the drops the lip throws', () => {
  const r = 4.5 * MAP_METRE; // (a 9 m door: the cruiser's)
  const at = (age, o = {}) => lipDrops(age, { r, metre: MAP_METRE, open: 1, ...o });

  it('are real drops of a few centimetres, the same size whatever the door', () => {
    const small = at(3.1);
    const big = at(3.1, { r: r * 6 });
    expect(small.length).toBeGreaterThan(DROPS.count / 3);
    for (const d of small) {
      expect(d.size / MAP_METRE).toBeGreaterThan(0.005);
      expect(d.size / MAP_METRE).toBeLessThanOrEqual(DROPS.size[1] + 1e-9);
    }
    const mean = (ds) => ds.reduce((s, d) => s + d.size, 0) / ds.length;
    expect(mean(big)).toBeCloseTo(mean(small), 9);
  });

  it('leave from the lip and fly out past it, the way the goo turns', () => {
    for (const d of at(5.2)) {
      const out = Math.hypot(d.x, d.y);
      expect(out).toBeGreaterThanOrEqual(r * 0.99);
      // (round the way the lip turns: counter-clockwise, the solve's own)
      expect(d.x * d.dir[1] - d.y * d.dir[0]).toBeGreaterThan(0);
    }
    const early = at(4.0).map((d) => Math.hypot(d.x, d.y));
    expect(Math.max(...early)).toBeLessThan(r * 3);
  });

  it('are none while the door is still spilling open, and the same every time for the same moment', () => {
    expect(at(1, { open: 0.3 })).toEqual([]);
    expect(at(2.75)).toEqual(at(2.75));
    expect(at(2.75, { seed: 1 })).not.toEqual(at(2.75));
  });
});

describe('each door its own (Rick and Morty: never the same twice)', () => {
  const moods = Array.from({ length: 40 }, (_, i) => doorMood(i));

  it('turns either way, at its own pace, with its own ragged lip, from one seed', () => {
    expect(new Set(moods.map((m) => m.spin))).toEqual(new Set([1, -1]));
    for (const m of moods) {
      expect(m.pace).toBeGreaterThanOrEqual(0.8);
      expect(m.pace).toBeLessThanOrEqual(1.35);
      expect(m.ragged).toBeGreaterThanOrEqual(0.6);
      expect(m.ragged).toBeLessThanOrEqual(1.6);
    }
    expect(doorMood(7)).toEqual(doorMood(7));
    for (let i = 1; i < moods.length; i++) expect(moods[i]).not.toEqual(moods[i - 1]);
  });

  it('surges a few times while it holds, none before it is open or after it starts to shut', () => {
    for (const m of moods) {
      expect(m.surges.length).toBeGreaterThanOrEqual(1);
      expect(m.surges.length).toBeLessThanOrEqual(5);
      for (const s of m.surges) {
        expect(s.at).toBeGreaterThan(GUN.bolt + GUN.open);
        expect(s.at).toBeLessThan(GUN.life - GUN.close - 0.6);
      }
    }
    const m = moods[3];
    expect(surgeAt(m, 0.1)).toBe(0);
    const s = m.surges[0];
    expect(surgeAt(m, s.at + 0.08)).toBeGreaterThan(0.5 * s.strength);
    expect(surgeAt({ ...m, surges: [s] }, s.at + 1.6)).toBeLessThan(0.1); // (on its own: the next may have begun)
  });

  it('splashes as it splats open and as it surges: more drops then, flung harder', () => {
    const r = 4.5 * MAP_METRE;
    const m = doorMood(2);
    const calm = lipDrops(GUN.bolt + 0.1, { r, metre: MAP_METRE, open: 1, mood: { ...m, surges: [] }, splat: false });
    const splat = lipDrops(GUN.bolt + 0.1, { r, metre: MAP_METRE, open: 1, mood: { ...m, surges: [] } });
    expect(splat.length).toBeGreaterThan(calm.length + 10);
    const s = m.surges[0];
    const before = lipDrops(s.at - 0.05, { r, metre: MAP_METRE, open: 1, mood: m, splat: false });
    const during = lipDrops(s.at + 0.2, { r, metre: MAP_METRE, open: 1, mood: m, splat: false });
    expect(during.length).toBeGreaterThan(before.length);
  });

  it('throws its drops round the way it turns', () => {
    const r = 4.5 * MAP_METRE;
    const back = doorMood(Array.from({ length: 40 }, (_, i) => i).find((i) => doorMood(i).spin < 0));
    for (const d of lipDrops(3.3, { r, metre: MAP_METRE, open: 1, mood: back, splat: false })) expect(d.x * d.dir[1] - d.y * d.dir[0]).toBeLessThan(0);
  });
});

describe('the door fits the ship going through it', () => {
  it('is one and a half times the ship’s widest side across, its length, in true metres', () => {
    expect(doorRadius('cruiser') * 2).toBeCloseTo(1.5 * mapLength('cruiser'), 9);
    expect(doorRadius('cruiser') * 2 / MAP_METRE).toBeCloseTo(9, 6); // (the 6 m saucer: a 9 m door)
    for (const k of ['xwing', 'falcon', 'rv']) expect(doorRadius(k) * 2).toBeCloseTo(1.5 * mapLength(k), 9);
    expect(doorRadius('nothing-known')).toBeGreaterThan(0);
  });

  it('opens at the size of the ship that fired it, and takes it in as forgivingly as the big door did', () => {
    const s = ship();
    expect(gunSpot(s, 'cruiser').r).toBeCloseTo(doorRadius('cruiser'), 12);
    expect(gunSpot(s, 'falcon').r).toBeCloseTo(doorRadius('falcon'), 12);
    expect(GUN.reach).toBeCloseTo(1.43, 9); // (the old door's rim, 1.1, by its catch, 1.3)
    const g = gunSpot(s, 'cruiser');
    const [x, y, z] = g.at;
    const side = g.r * 4; // (well off the small door, inside the old reach)
    const n = g.normal;
    const a = { x: x - n[0] + side, y: y - n[1], z: z - n[2] };
    const b = { x: x + n[0] + side, y: y + n[1], z: z + n[2] };
    expect(side).toBeLessThan(GUN.reach);
    expect(gunHit(a, b, g, GUN.bolt + GUN.open + 0.1)).toBe(true);
  });
});

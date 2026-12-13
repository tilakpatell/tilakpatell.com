import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector, universeOf } from '../../expanse/shared/gen';
import { FAR, pickFightNode } from '../farFights';
import { FIGHTS_OUT, fightCycle, fightNode, fightOf, fightsAround } from './fightsOut';
import { zonesAround } from './zones';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// every system of the 27 sectors round home, built once
const home = [];
let systems = [];
beforeAll(() => {
  for (let sx = -1; sx <= 1; sx++) for (let sy = -1; sy <= 1; sy++) for (let sz = -1; sz <= 1; sz++) home.push(fullSector(UNIVERSE, sx, sy, sz));
  systems = home.flatMap((s) => s.systems);
}, 120000);
const onAt = (t) => systems.map((s) => fightOf(s, t)).filter(Boolean);
// whether a system fights at all: on at some second of a whole round
const fights = (s) => {
  for (let t = 0; t < FIGHTS_OUT.every; t += 10) if (fightOf(s, t)) return true;
  return false;
};

describe('far fights out in every direction', () => {
  it('is the same for everyone: the same system, rebuilt, fights the same at the same time', () => {
    const again = new Map(fullSector(UNIVERSE, 1, 0, 0).systems.map((s) => [s.id, s]));
    const some = home.find((x) => x.sx === 1 && x.sy === 0 && x.sz === 0).systems.slice(0, 200);
    expect(some).toHaveLength(200);
    let on = 0;
    for (const t of [0, 77, 4321, 1.8e9, 1.8e9 + 431.5])
      for (const s of some) {
        const once = fightOf(s, t);
        if (once) on++;
        expect(fightOf(s, t)).toEqual(once);
        expect(again.get(s.id)).not.toBe(s);
        expect(fightOf(again.get(s.id), t)).toEqual(once);
      }
    expect(on).toBeGreaterThan(0);
  });

  it('reads a system zone as it reads the system it was made from', () => {
    const s = home.find((x) => x.sx === 0 && x.sy === 0 && x.sz === 0);
    const zones = zonesAround([s], s.systems[5].at).filter((z) => z.what === 'system');
    expect(zones.length).toBeGreaterThan(3);
    for (const z of zones) for (const t of [0, 300, 600]) expect(fightOf(z, t)).toEqual(fightOf(z.row, t));
  });

  it('is on for 240 s of every 900, above its system and clear of its reach', () => {
    const fighting = systems.filter(fights).slice(0, 20);
    expect(fighting).toHaveLength(20);
    for (const s of fighting) {
      let on = 0;
      for (let t = 0; t < 900; t++) if (fightOf(s, 1.8e9 + t)) on++;
      expect(Math.abs(on - FIGHTS_OUT.on), s.id).toBeLessThanOrEqual(1);
      const f = onAt(0).find((x) => x.system === s.id) ?? [...Array(900).keys()].map((t) => fightOf(s, t)).find(Boolean);
      expect(f).toMatchObject({ id: `fight:${s.id}`, system: s.id, name: s.name, at: [s.at[0], s.at[1] + s.reach + FIGHTS_OUT.lift, s.at[2]] });
      expect(Number.isInteger(f.size)).toBe(true);
      expect(f.size).toBeGreaterThanOrEqual(FIGHTS_OUT.size[0]);
      expect(f.size).toBeLessThanOrEqual(FIGHTS_OUT.size[1]);
      expect(f.hot).toBeGreaterThan(0);
      expect(f.hot).toBeLessThanOrEqual(1);
    }
  });

  it('fights most where pirates are, and seldom where nothing is', () => {
    const share = (hazard) => {
      const of = systems.filter((s) => (s.hazard ?? 'none') === hazard);
      return { n: of.length, share: of.filter(fights).length / of.length };
    };
    const pirates = share('pirates');
    const none = share('none');
    expect(pirates.n).toBeGreaterThan(100);
    expect(Math.abs(pirates.share - FIGHTS_OUT.share.pirates)).toBeLessThan(0.05);
    expect(Math.abs(none.share - FIGHTS_OUT.share.none)).toBeLessThan(0.02);
    for (const hazard of ['storm', 'minefield']) expect(share(hazard).share, hazard).toBeGreaterThan(none.share);
  });

  it('burns in every direction: above home and below it, and each way along x and z', () => {
    for (const t of [0, 5000]) {
      const on = onAt(t);
      expect(on.some((f) => f.at[1] > 30000), `above at ${t}`).toBe(true);
      expect(on.some((f) => f.at[1] < -30000), `below at ${t}`).toBe(true);
      expect(on.some((f) => f.at[0] > 30000), `east at ${t}`).toBe(true);
      expect(on.some((f) => f.at[0] < -30000), `west at ${t}`).toBe(true);
      expect(on.some((f) => f.at[2] > 30000), `south at ${t}`).toBe(true);
      expect(on.some((f) => f.at[2] < -30000), `north at ${t}`).toBe(true);
    }
  });

  it('keeps the three nearest past FAR, nearest first', () => {
    for (const [p, t] of [[[0, 0, 0], 0], [systems[40].at, 5000], [[50000, -40000, 20000], 777]]) {
      const got = fightsAround(systems, { x: p[0], y: p[1], z: p[2] }, t, { far: FAR });
      expect(got).toHaveLength(3);
      const want = onAt(t).filter((f) => len(f.at, p) > FAR).sort((a, b) => len(a.at, p) - len(b.at, p)).slice(0, 3);
      expect(got).toEqual(want);
      for (let i = 1; i < got.length; i++) expect(len(got[i].at, p)).toBeGreaterThanOrEqual(len(got[i - 1].at, p));
      expect(fightsAround(systems, p, t, { far: FAR })).toEqual(got); // (a point as [x, y, z] too)
      expect(fightsAround(systems, p, t, { far: FAR, max: 1 })).toEqual(got.slice(0, 1));
    }
  });

  it('burns nowhere `gone` names: where the Maw has torn, or past a black hole’s point of no return', () => {
    const p = [0, 0, 0];
    const got = fightsAround(systems, p, 0, { far: FAR });
    const first = got[0];
    const without = fightsAround(systems, p, 0, { far: FAR, gone: (at) => at === first.at || (at[0] === first.at[0] && at[1] === first.at[1] && at[2] === first.at[2]) });
    expect(without.map((f) => f.id)).not.toContain(first.id);
    expect(without[0].id).toBe(got[1].id); // (the next nearest steps up)
    expect(fightsAround(systems, p, 0, { far: FAR, gone: () => false })).toEqual(got);
    expect(fightsAround(systems, p, 0, { far: FAR, gone: () => true })).toEqual([]);
  });

  it('leaves out a fight within FAR of the camera: the real one is drawn there', () => {
    const f = onAt(0)[0];
    const near = [f.at[0], f.at[1] + FAR - 10, f.at[2]];
    expect(fightsAround(systems, near, 0, { far: FAR }).map((x) => x.id)).not.toContain(f.id);
    const past = [f.at[0], f.at[1] + FAR + 10, f.at[2]];
    expect(fightsAround(systems, past, 0, { far: FAR })[0].id).toBe(f.id);
  });

  it('shows none while a pose is held, and none in the core', () => {
    const cam = { x: 0, y: 0, z: 0 };
    expect(fightsAround(systems, cam, 0, { far: FAR })).toHaveLength(3);
    expect(fightsAround(systems, cam, 0, { far: FAR, held: true })).toEqual([]);
    expect(fightsAround(systems, cam, 0, { far: FAR, core: true })).toEqual([]);
  });

  it('reads only the systems among what is round the ship', () => {
    const s = home.find((x) => x.sx === 1 && x.sy === 0 && x.sz === 0);
    const zones = zonesAround([s], s.systems[0].at);
    const t = [...Array(90).keys()].map((k) => k * 10).find((k) => fightsAround(zones, [0, 0, 0], k, { far: FAR }).length);
    expect(t).toBeDefined();
    const got = fightsAround(zones, [0, 0, 0], t, { far: FAR, max: 64 });
    expect(got).toEqual(fightsAround(zones.filter((z) => z.what === 'system'), [0, 0, 0], t, { far: FAR, max: 64 }));
  });

  it('needs to be told how far is far', () => {
    expect(() => fightsAround(systems, [0, 0, 0], 0)).toThrow(/far/);
  });

  it('gives a node a skirmish can be sent to, where the fight is', () => {
    const s = systems.find(fights);
    const node = fightNode(s);
    expect(node).toEqual({ id: `node:${s.id}`, kind: 'beacon', at: [s.at[0], s.at[1] + s.reach + FIGHTS_OUT.lift, s.at[2]], region: null, name: s.name });
    expect(pickFightNode({ ship: { x: 0, y: 0, z: 0 }, nodes: [node], rand: () => 0.5 })).toBe(node);
    const t = [...Array(900).keys()].find((k) => fightOf(s, k));
    expect(fightOf(s, t).at).toEqual(node.at);
  });

  it('is pure: nothing of three.js, nor of farFights', () => {
    const src = readFileSync(new URL('./fightsOut.js', import.meta.url), 'utf8');
    const from = [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    expect(from.length).toBeGreaterThan(0);
    for (const f of from) {
      expect(f).not.toMatch(/^three/);
      expect(f).not.toMatch(/farFights/);
      expect(f).not.toMatch(/react/i);
    }
  });

  it('seeds a pocket universe’s fights from its own systems', () => {
    const pocket = fullSector(universeOf('marble'), 1, 0, 0).systems;
    const shared = home.find((x) => x.sx === 1 && x.sy === 0 && x.sz === 0).systems;
    const round = (list) => [0, 300, 600].flatMap((t) => list.map((s) => fightOf(s, t)).filter(Boolean));
    expect(round(pocket).length).toBeGreaterThan(0);
    expect(round(pocket)).not.toEqual(round(shared));
    // (where a system of the same number fights, it isn't where the shared one does)
    const shared0 = new Set(round(shared).map((f) => f.at.join()));
    expect(round(pocket).every((f) => !shared0.has(f.at.join()))).toBe(true);
  });
});

describe('a fight’s cycle on the shared clock', () => {
  // (a system that fights, found among pirate ones: the share's seeded, so the first that fights)
  const fighter = () => {
    for (let i = 0; i < 200; i++) {
      const sys = { id: `cyc-${i}`, hazard: 'pirates', at: [0, 0, 0], reach: 100 };
      for (let t = 0; t < FIGHTS_OUT.every; t += 10) if (fightOf(sys, t)) return sys;
    }
    return null;
  };

  it('is there exactly while fightOf says the fight is on, and says when it goes out', () => {
    const sys = fighter();
    expect(sys).toBeTruthy();
    for (let t = 0; t < 3 * FIGHTS_OUT.every; t += 7) {
      const c = fightCycle(sys, t);
      expect(Boolean(c), `t ${t}`).toBe(Boolean(fightOf(sys, t)));
      if (c) {
        expect(c.until).toBeGreaterThan(t);
        expect(c.until - t).toBeLessThanOrEqual(FIGHTS_OUT.on + 1e-6);
        expect(fightOf(sys, c.until + 1)).toBe(null);
      }
    }
  });

  it('counts a new cycle each time the fight comes round, the same for one fight all through', () => {
    const sys = fighter();
    const seen = new Map();
    for (let t = 0; t < 4 * FIGHTS_OUT.every; t += 5) {
      const c = fightCycle(sys, t);
      if (c) seen.set(c.cycle, [...(seen.get(c.cycle) ?? []), c.until]);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
    for (const untils of seen.values()) expect(Math.max(...untils) - Math.min(...untils)).toBeLessThan(1e-6);
  });

  it('is never there for a system that never fights', () => {
    const calm = Array.from({ length: 200 }, (_, i) => ({ id: `calm-${i}`, hazard: 'none' })).find((s) => !Array.from({ length: 90 }, (_, k) => fightOf({ ...s, at: [0, 0, 0], reach: 1 }, k * 10)).some(Boolean));
    expect(calm).toBeTruthy();
    for (let t = 0; t < FIGHTS_OUT.every; t += 10) expect(fightCycle(calm, t)).toBe(null);
  });
});

import { describe, expect, it } from 'vitest';
import { SCALE, ground, keepOut, landing, orbitView } from './landing';
import { CARTRIDGES, COINS, HERO, VILLAGERS, WALKERS, MAP, ZOOM, floorAt, legend, newGame, newHero, step, tileAt } from './rules';

// what stands on a tile that a hull would plough into: a tree, a boulder, a pipe, a sign, a wall, a house…
const standing = (ix, iz) => {
  const t = legend(MAP[iz]?.[ix] ?? '~');
  return t.top > 0.05 && t.kind !== 'dock';
};
// does a circle at (x, z) touch any such tile?
const onSomething = (x, z, r) => {
  for (let iz = Math.floor(z - r); iz <= Math.floor(z + r); iz++) {
    for (let ix = Math.floor(x - r); ix <= Math.floor(x + r); ix++) {
      if (!standing(ix, iz)) continue;
      const nx = Math.max(ix, Math.min(ix + 1, x));
      const nz = Math.max(iz, Math.min(iz + 1, z));
      if (Math.hypot(nx - x, nz - z) < r) return `${MAP[iz][ix]}@${ix},${iz}`;
    }
  }
  return null;
};
const toSegment = ([ax, az], [bx, bz], x, z) => {
  const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.hypot(ax + k * (bx - ax) - x, az + k * (bz - az) - z);
};
const dry = (x, z) => tileAt(x, z).ground >= 0;

describe('the ship you came in on, down on Dot Matrix island', () => {
  for (const outcome of ['crash', 'smooth']) {
    const p = landing.landingPlan(outcome);
    const solids = landing.solidsOf(p);

    it(`${outcome}: comes to rest on dry land, clear of everything that stands on the island`, () => {
      for (const s of solids) {
        expect(dry(s.at[0], s.at[1])).toBe(true);
        expect(onSomething(s.at[0], s.at[1], s.r), outcome).toBeNull();
      }
    });

    it(`${outcome}: rests where nothing of the game is, nor anyone’s walk: no coin, cartridge, walker or islander under it`, () => {
      for (const s of solids) {
        for (const c of COINS) expect(Math.hypot(c.x - s.at[0], c.z - s.at[1]), c.id).toBeGreaterThan(s.r + 0.5);
        for (const c of CARTRIDGES) expect(Math.hypot(c.at[0] - s.at[0], c.at[2] - s.at[1]), c.id).toBeGreaterThan(s.r + 0.5);
        for (const w of [...WALKERS, ...VILLAGERS]) expect(toSegment(w.from, w.to, s.at[0], s.at[1]), w.id).toBeGreaterThan(s.r + 0.6);
      }
    });

    it(`${outcome}: ploughs nothing down on its way to rest, its hull clear of all that stands`, () => {
      const from = outcome === 'crash' ? p.impact : 0;
      for (let i = Math.round(from / p.step); i < p.ship.length; i++) {
        const s = p.ship[i];
        if (s.at[1] - ground(s.at[0], s.at[2]) > landing.MIDDLE * 2) continue; // (over it, in the air)
        expect(onSomething(s.at[0], s.at[2], landing.SPAN * 0.9), `${outcome} at ${(i * p.step).toFixed(2)} s`).toBeNull();
      }
    });

    it(`${outcome}: never takes the camera into the ground, the sea, or anything that stands`, () => {
      for (const c of p.camera) {
        expect(c.at[1] - floorAt(c.at[0], c.at[2])).toBeGreaterThan(0.5);
        expect(c.at[1]).toBeGreaterThan(0);
      }
    });

    it(`${outcome}: leaves you on your feet by it, on the sand, and ends on the orbit camera’s own first frame of you`, () => {
      const [x, z] = p.walker.at;
      expect(tileAt(x, z).kind).toBe('sand');
      expect(onSomething(x, z, HERO.r)).toBeNull();
      for (const s of solids) expect(Math.hypot(x - s.at[0], z - s.at[1])).toBeGreaterThan(s.r + HERO.r);
      const view = orbitView({ x, z }, p.walker.yaw, ZOOM.start);
      const last = p.camera[p.camera.length - 1];
      for (let i = 0; i < 3; i++) {
        expect(last.at[i]).toBeCloseTo(view.at[i], 4);
        expect(last.look[i]).toBeCloseTo(view.look[i], 4);
      }
      expect(last.fov).toBeCloseTo(view.fov, 4);
    });
  }

  it('crash: comes out of the cloud over the sea and strikes at the water’s edge, ploughing a short way along the beach', () => {
    const p = landing.landingPlan('crash');
    const hit = p.ship[Math.round(p.impact / p.step)].at;
    expect(p.impact).toBeGreaterThan(2);
    expect(tileAt(p.ship[0].at[0], p.ship[0].at[2]).kind).toBe('sea');
    expect(['sand', 'sea']).toContain(tileAt(hit[0], hit[2]).kind);
    const plough = Math.hypot(p.rest.at[0] - hit[0], p.rest.at[2] - hit[2]);
    expect(plough).toBeGreaterThan(3);
    expect(plough).toBeLessThan(12);
  });

  it('is a ship the size of a house on an island of tiles', () => {
    expect(landing.LONG * 2).toBeLessThan(6); // (the hero is under a metre, a house two)
    expect(SCALE).toBeLessThan(0.25);
  });

  it('is something the hero goes round once it is down, and the island goes on round it', () => {
    const p = landing.landingPlan('crash');
    const [wreck] = landing.solidsOf(p);
    const g = newGame();
    g.hero = newHero({ x: wreck.at[0] + wreck.r + 1.5, y: 0, z: wreck.at[1], face: -Math.PI / 2 });
    for (let i = 0; i < 90; i++) {
      step(g, { x: -1, z: 0, jump: false, jumped: false }, 1 / 60);
      Object.assign(g.hero, keepOut(g.hero, landing.solidsOf(p)));
    }
    expect(Math.hypot(g.hero.x - wreck.at[0], g.hero.z - wreck.at[1])).toBeGreaterThanOrEqual(wreck.r + HERO.r - 1e-6);
  });
});

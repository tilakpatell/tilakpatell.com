import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { interiorOf, SIZES } from './interior';
import { kitOf } from './insideKit';
import { BOARD_SIGN, REACH, SERVICES, SIGNS, crateSolids, cratesOf, spotNear, spotsOf } from './spots';
import { lookOf } from '../market/looks';
import { GOODS } from '../market/goods';
import { tradesOf } from '../market/stations';
import { AREAS } from '../market/areas';
import { BODY } from '../../../lib/rooms/walker';

const TYPES = ['mining', 'industry', 'farming', 'research', 'military', 'frontier', 'haven', 'grave'];
const station = (seed, size = 'middle', type = TYPES[seed % TYPES.length], family = ['own', 'rm', 'sw'][seed % 3]) => {
  const layout = buildLayout(interiorOf({ seed, type, family, size }));
  const kit = kitOf(layout, { seed, family });
  const area = Object.values(AREAS)[seed % Object.keys(AREAS).length];
  return { layout, kit, sells: tradesOf(type, area).sells };
};
const inBox = (b, x, z) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
const near = (b, x, z, r) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;

describe("a station's stalls and its exchange", () => {
  it('gives every stall on the concourse, in the exchange and a market hall a family it sells, and the exchange its board', () => {
    for (let seed = 0; seed < 24; seed++) {
      const { kit, sells } = station(seed);
      const spots = spotsOf(kit.items, { sells, seed });
      const stalls = kit.items.filter((it) => it.piece === 'stall' && ['concourse', 'exchange', 'market'].includes(it.room));
      expect(spots.filter((s) => s.kind === 'stall')).toHaveLength(stalls.length);
      for (const s of spots.filter((x) => x.kind === 'stall')) {
        expect(s.goods.length).toBeGreaterThan(0);
        for (const id of s.goods) {
          expect(sells).toContain(id);
          expect(GOODS[id].family).toBe(s.family);
        }
        expect(s.sign).toBe(SIGNS[s.family]);
      }
      const boards = spots.filter((s) => s.kind === 'board');
      expect(boards).toHaveLength(kit.items.filter((it) => it.piece === 'terminal' && it.room === 'exchange').length);
      for (const b of boards) {
        expect(b.sign).toBe(BOARD_SIGN);
        expect([...b.goods].sort()).toEqual([...new Set(sells)].sort());
      }
    }
  });

  it('puts every family it sells at a stall where it has stalls enough, the most goods first', () => {
    for (let seed = 0; seed < 24; seed++) {
      const { kit, sells } = station(seed, 'big');
      const spots = spotsOf(kit.items, { sells, seed }).filter((s) => s.kind === 'stall');
      const families = [...new Set(sells.map((id) => GOODS[id].family))];
      if (spots.length >= families.length) expect(new Set(spots.map((s) => s.family))).toEqual(new Set(families));
      else {
        // (too few stalls: the families with the most goods)
        const count = (f) => sells.filter((id) => GOODS[id].family === f).length;
        const least = Math.min(...spots.map((s) => count(s.family)));
        for (const f of families) if (!spots.some((s) => s.family === f)) expect(count(f)).toBeLessThanOrEqual(least);
      }
    }
  });

  it('is the same for the same station, and seeds which stall is whose', () => {
    const { kit, sells } = station(5);
    expect(spotsOf(kit.items, { sells, seed: 5 })).toEqual(spotsOf(kit.items, { sells, seed: 5 }));
    const orders = new Set();
    for (let seed = 0; seed < 16; seed++) orders.add(spotsOf(kit.items, { sells, seed }).map((s) => s.family).join());
    expect(orders.size).toBeGreaterThan(1);
  });

  it('stands you somewhere you can stand: in the prop’s room, clear of everything the walker goes round', () => {
    for (const size of SIZES)
      for (let seed = 0; seed < 16; seed++) {
        const { layout, kit, sells } = station(seed, size);
        for (const s of spotsOf(kit.items, { sells, seed, layout, solids: kit.solids })) {
          const room = layout.rooms.get(s.room);
          expect(inBox(room.box, s.x, s.z), `${s.id} in ${s.room}`).toBe(true);
          for (const solid of kit.solids) if (solid.box) expect(inBox(solid.box, s.x, s.z), `${s.id} clear`).toBe(false);
        }
      }
  });

  it('nothing to trade, no stall and no board: its services still there', () => {
    const { kit } = station(3);
    expect(spotsOf(kit.items, { sells: [], seed: 3 }).map((s) => s.kind).sort()).toEqual(['bar', 'bench', 'jobs', 'yard']);
    expect(spotsOf([], { sells: ['iron'] })).toEqual([]);
  });
});

describe("a station's services (lane 4d)", () => {
  const ROOM = { bench: 'workshop', jobs: 'concourse', yard: 'lobby' };
  it('has every station, every size, its workshop’s bench, its concourse’s job board, its bar and its outfitter by the lift, one each', () => {
    for (const size of SIZES)
      for (let seed = 0; seed < 24; seed++) {
        const { layout, kit, sells } = station(seed, size);
        const spots = spotsOf(kit.items, { sells, seed, family: ['own', 'rm', 'sw'][seed % 3], layout, solids: kit.solids });
        for (const kind of Object.keys(SERVICES)) {
          const mine = spots.filter((s) => s.kind === kind);
          expect(mine, `${size} ${seed} ${kind}`).toHaveLength(1);
          const [s] = mine;
          expect(s.family).toBe(null);
          expect(s.goods).toEqual([]);
          if (kind === 'bar') expect(['bar', 'den']).toContain(s.room);
          else if (kind === 'yard') expect(['lobby', 'bay']).toContain(s.room);
          else expect(s.room).toBe(ROOM[kind]);
          // (somewhere a body fits: in its room, clear of the kit and the stalls' crates by the walker's radius)
          const box = layout.rooms.get(s.room).box;
          expect(s.x > box.x0 + BODY.r && s.x < box.x1 - BODY.r && s.z > box.z0 + BODY.r && s.z < box.z1 - BODY.r, `${size} ${seed} ${kind} in its room`).toBe(true);
          for (const solid of [...kit.solids, ...crateSolids(cratesOf(spots, kit.solids))]) if (solid.box && solid.room === s.room) expect(near(solid.box, s.x, s.z, BODY.r), `${size} ${seed} ${kind} clear`).toBe(false);
          // (and found there, facing the prop)
          const face = Math.atan2(-(s.px - s.x), -(s.pz - s.z));
          expect(spotNear([s], { x: s.x, z: s.z, yaw: face })).toBe(s);
        }
        // (the lobby's terminal the outfitter's where there is one)
        if (kit.items.some((it) => it.piece === 'terminal' && it.room === 'lobby')) expect(spots.find((s) => s.kind === 'yard').room).toBe('lobby');
        // (the exchange's terminals still its board, the stalls still the goods')
        expect(spots.filter((s) => s.kind === 'board').every((s) => s.room === 'exchange')).toBe(true);
      }
  });

  it('signs the bar by the station’s family, a cantina in the Star Wars galaxy’s', () => {
    const { kit, sells } = station(4);
    const sign = (family) => spotsOf(kit.items, { sells, seed: 4, family }).find((s) => s.kind === 'bar').sign;
    expect(sign('own')).toBe('The bar');
    expect(sign('rm')).toBe('The bar');
    expect(sign('sw')).toBe('The cantina');
    expect(sign(undefined)).toBe('The bar');
    expect(spotsOf(kit.items, { sells, seed: 4 }).find((s) => s.kind === 'jobs').sign).toBe('The job board');
  });
});

describe("a stall's goods before it", () => {
  const overlap = (a, b) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
  it('stacks three crates a stall in its goods’ colours, in its room, clear of the walls, the props and where you stand', () => {
    let all = 0;
    let got = 0;
    for (const size of SIZES)
      for (let seed = 0; seed < 16; seed++) {
        const { layout, kit, sells } = station(seed, size);
        const spots = spotsOf(kit.items, { sells, seed });
        const crates = cratesOf(spots, kit.solids);
        const stalls = spots.filter((s) => s.kind === 'stall');
        expect(crates.length).toBeLessThanOrEqual(stalls.length * 3);
        all += stalls.length * 3;
        got += crates.length;
        for (const c of crates) {
          expect(stalls.some((s) => s.goods.some((id) => lookOf(id).colour === c.colour))).toBe(true);
          const room = layout.rooms.get(c.room);
          const box = crateSolids([c])[0].box;
          expect(box.x0 >= room.box.x0 && box.x1 <= room.box.x1 && box.z0 >= room.box.z0 && box.z1 <= room.box.z1, `crate in ${c.room}`).toBe(true);
          for (const solid of kit.solids) expect(overlap(box, solid.box), `crate clear in ${c.room} (${size}, ${seed})`).toBe(false);
          for (const s of spots) expect(inBox({ x0: box.x0 - 0.3, x1: box.x1 + 0.3, z0: box.z0 - 0.3, z1: box.z1 + 0.3 }, s.x, s.z), `${s.id} clear of crates`).toBe(false);
        }
      }
    // (a crate left out only by a corner's: most stalls have all three)
    expect(got / all).toBeGreaterThan(0.9);
  });
  it('leaves out a crate in another’s way, and the one stacked on it', () => {
    const spot = { kind: 'stall', room: 'concourse', px: 0, pz: 0, yaw: 0, w: 3.2, d: 2.4, y: 0, goods: ['iron'] };
    expect(cratesOf([spot])).toHaveLength(3);
    // (a box over the left front corner: the big one there and the small one on it go)
    const left = cratesOf([spot])[0];
    const wall = { room: 'concourse', box: { x0: left.x - 0.1, x1: left.x + 0.1, z0: left.z - 0.1, z1: left.z + 0.1, y0: 0, y1: 2 } };
    const kept = cratesOf([spot], [wall]);
    expect(kept).toHaveLength(1);
    expect(kept[0].size).toBe(0.52);
  });
  it('stacks the small one on the big one, and has the walker go round them', () => {
    const { kit, sells } = station(2);
    const crates = cratesOf(spotsOf(kit.items, { sells, seed: 2 }), kit.solids);
    expect(crates[1].y).toBeCloseTo(crates[0].y + 0.6);
    expect(Math.hypot(crates[1].x - crates[0].x, crates[1].z - crates[0].z)).toBeLessThan(0.1);
    const solids = crateSolids(crates);
    expect(solids[0]).toMatchObject({ room: crates[0].room, box: { y0: crates[0].y, y1: crates[0].y + crates[0].size } });
    expect(cratesOf(spotsOf(kit.items, { sells, seed: 2 }).filter((s) => s.kind === 'board'))).toEqual([]);
  });
});

describe('the spot you are at', () => {
  const s = { id: 'stall:0', kind: 'stall', x: 0, z: 0, px: 0, pz: -1.9 }; // (the prop to the north, −z)
  it('is the one you stand at, facing its prop', () => {
    expect(spotNear([s], { x: 0, z: 0, yaw: 0 })).toBe(s); // (yaw 0 faces −z)
    expect(spotNear([s], { x: 0.8, z: 0.5, yaw: 0.3 })).toBe(s);
  });
  it('is not, turned away or out of reach', () => {
    expect(spotNear([s], { x: 0, z: 0, yaw: Math.PI })).toBeNull();
    expect(spotNear([s], { x: 0, z: 0, yaw: Math.PI / 2 })).toBeNull();
    expect(spotNear([s], { x: 0, z: REACH + 0.1, yaw: 0 })).toBeNull();
    expect(spotNear([], { x: 0, z: 0, yaw: 0 })).toBeNull();
  });
  it('is the nearest of two in front of you', () => {
    const t = { ...s, id: 'stall:1', x: 1.2, z: 0, px: 1.2, pz: -1.9 };
    expect(spotNear([s, t], { x: 1, z: 0.2, yaw: 0 })).toBe(t);
    expect(spotNear([s, t], { x: 0.1, z: 0.2, yaw: 0 })).toBe(s);
  });
});

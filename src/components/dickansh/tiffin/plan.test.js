import { describe, expect, it } from 'vitest';
import { WALK, blocked, groundAt } from '../granbyplan';
import { FLOOR, NODES, SEATS, STATIONS, TIFFIN, inside, inKitchen, nearTo, placeAt, queueSpot, route, seenFrom } from './plan';

// a walker from point to point in small strides (as ../granbyplan.test.js's)
function walk(points, r = 0.3) {
  let [x, z] = points[0];
  let y = groundAt(x, z, 0);
  for (const [tx, tz] of points.slice(1)) {
    const n = Math.ceil(Math.hypot(tx - x, tz - z) / 0.1);
    const [sx, sz] = [(tx - x) / n, (tz - z) / n];
    for (let i = 0; i < n; i++) {
      x += sx;
      z += sz;
      if (blocked(x, z, y, r)) return { stuck: [Number(x.toFixed(2)), Number(z.toFixed(2))] };
      y = groundAt(x, z, y);
    }
  }
  return { x, z, y };
}

describe('the Tiffin House on Granby Ct', () => {
  it('stands on its own lot, clear of the circle and the street', () => {
    const [x0, x1, z0, z1] = TIFFIN.lot;
    const [bx0, bx1, bz0, bz1] = TIFFIN.box;
    expect(bx0 > x0 && bx1 < x1 && bz0 > z0 && bz1 < z1).toBe(true);
    expect(x0).toBeGreaterThan(13 + 3); // (the turning circle and its pavement)
    expect(x1).toBeLessThanOrEqual(WALK.bounds.x1);
  });

  it('is walked in from the court, through its doors, onto its floor', () => {
    const got = walk([NODES.street, NODES.out, NODES.in, NODES.aisle]);
    expect(got.stuck).toBeUndefined();
    expect(got.y).toBeCloseTo(FLOOR);
  });

  it('keeps you out through its walls', () => {
    expect(walk([[20, 72], [26, 72]]).stuck).toBeDefined(); // (the front wall, south of the doors)
    expect(walk([[30, 76], [36, 76]]).stuck).toBeDefined(); // (the pass's counter)
    expect(blocked(TIFFIN.box[1], 78, FLOOR)).toBe(true);
  });

  it('walks every route the staff and the guests take, in the clear', () => {
    const places = ['street', 'out', 'in', 'aisle', 'pass', 'cash', 'north', 'far', 'swingHall', 'swingKitchen', 'kitchen', 'kpass', 'south', ...Object.keys(STATIONS)];
    for (const a of places)
      for (const b of places) {
        const way = route(a, b);
        expect(way, `${a} → ${b}`).not.toBeNull();
        expect(walk(way, 0.25).stuck, `${a} → ${b}`).toBeUndefined();
      }
  });

  it('takes a guest to every seat and back out', () => {
    SEATS.forEach((s, n) => {
      const way = route('in', `seat:${n}`);
      // (the last stride is in between the chair and the table: the seat itself, where the chair is)
      expect(walk(way.slice(0, -1), 0.25).stuck, `seat ${n}`).toBeUndefined();
      expect(Math.hypot(way.at(-1)[0] - s.x, way.at(-1)[1] - s.z)).toBeLessThan(0.01);
      expect(route(`seat:${n}`, 'out').at(-1)).toEqual(NODES.out);
    });
  });

  it('lines the queue up in the hall, back from the pass', () => {
    for (let i = 0; i < 6; i++) {
      const [x, z] = queueSpot(i);
      expect(inside(x, z) && !inKitchen(x, z)).toBe(true);
      expect(blocked(x, z, FLOOR, 0.25)).toBe(false);
    }
    expect(placeAt('queue:0')).toEqual(queueSpot(0));
  });

  it('stands each station’s cook in the clear, in the kitchen, facing the station', () => {
    for (const s of Object.values(STATIONS)) {
      const [x, z] = s.stand;
      expect(inKitchen(x, z), s.kind).toBe(true);
      expect(blocked(x, z, FLOOR), s.kind).toBe(false);
      // (facing it: the walk's forward from the stand points into its box's middle)
      const fx = -Math.sin(s.face);
      const fz = -Math.cos(s.face);
      const cx = (s.box[0] + s.box[1]) / 2 - x;
      const cz = (s.box[2] + s.box[3]) / 2 - z;
      expect((fx * cx + fz * cz) / Math.hypot(cx, cz), s.kind).toBeGreaterThan(0.7);
      expect(s.eye[1]).toBeGreaterThan(s.top);
    }
  });

  it('offers a seat by a chair, the manager at the counter, and the stations only on the job', () => {
    const s = SEATS[0];
    expect(nearTo(s.x, s.z - 0.5 * Math.cos(s.face), FLOOR)?.id).toMatch(/^seat:/);
    expect(nearTo(...NODES.cash, FLOOR)?.id).toBe('manager');
    expect(nearTo(...STATIONS.tawa.stand, FLOOR)).toBeNull();
    expect(nearTo(...STATIONS.tawa.stand, FLOOR, { job: true })?.id).toBe('station:tawa');
    expect(nearTo(...NODES.kpass, FLOOR, { job: true })?.id).toBe('window');
    expect(nearTo(0, 40, 0)).toBeNull();
    // (a seat someone's in isn't offered)
    const taken = new Set(SEATS.map((_, n) => n));
    expect(nearTo(s.x, s.z - 0.5 * Math.cos(s.face), FLOOR, { seatsTaken: taken })).toBeNull();
  });
  it('sees the cook at each station from its close-up, and not the hall', () => {
    for (const s of Object.values(STATIONS)) {
      const [x, z] = s.stand;
      const [cx, cz] = [(s.box[0] + s.box[1]) / 2, (s.box[2] + s.box[3]) / 2];
      expect(seenFrom(s.kind, cx + (cx - x) * 0.6, cz + (cz - z) * 0.6), s.kind).toBe(true);
      expect(seenFrom(s.kind, 28.6, 80.6), s.kind).toBe(false);
    }
  });
  // (out of every close-up but two no way can keep out of: the coffee counter's, which looks across the
  // swing door, the only way between the kitchen and the hall; and the plating table's, behind which
  // the stove stands, for the stove's cook's first steps)
  it('takes the cooks to the hall and back out of every other station’s close-up', () => {
    const kinds = Object.keys(STATIONS);
    for (const from of ['tawa', 'stove'])
      for (const seat of [0, 5, 30]) {
        for (const [a, b] of [
          [from, `seat:${seat}`],
          [`seat:${seat}`, from],
        ]) {
          const way = route(a, b, { avoid: kinds });
          const ends = [way[0], way.at(-1)];
          for (let i = 1; i < way.length; i++) {
            const [p, q] = [way[i - 1], way[i]];
            for (let k = 0; k <= 10; k++) {
              const at = [p[0] + ((q[0] - p[0]) * k) / 10, p[1] + ((q[1] - p[1]) * k) / 10];
              if (ends.some((e) => Math.hypot(at[0] - e[0], at[1] - e[1]) < 1)) continue;
              const near = (n) => Math.hypot(at[0] - NODES[n][0], at[1] - NODES[n][1]);
              const unavoidable = (kind) => (kind === 'coffee' && near('swingKitchen') < 1.6) || (kind === 'plating' && from === 'stove' && near('stove') < 3.6);
              for (const kind of kinds) if (!unavoidable(kind)) expect(seenFrom(kind, ...at), `${a} → ${b} at ${at} seen from ${kind}`).toBe(false);
            }
          }
        }
      }
  });
  it('never walks through the close-up you’re at where a way keeps out of it', () => {
    const kinds = Object.keys(STATIONS);
    for (const at of kinds)
      for (const [a, b] of [
        ['tawa', 'seat:3'],
        ['seat:3', 'stove'],
        ['street', 'queue:2'],
      ]) {
        const seen = (way) => {
          const ends = [way[0], way.at(-1)];
          for (let i = 1; i < way.length; i++)
            for (let k = 0; k <= 10; k++) {
              const p = [way[i - 1][0] + ((way[i][0] - way[i - 1][0]) * k) / 10, way[i - 1][1] + ((way[i][1] - way[i - 1][1]) * k) / 10];
              if (!ends.some((e) => Math.hypot(p[0] - e[0], p[1] - e[1]) < 1) && seenFrom(at, ...p)) return true;
            }
          return false;
        };
        // (seen from where you are only where no way keeps out of it)
        if (seen(route(a, b, { avoid: kinds, must: [at] }))) expect(seen(route(a, b, { avoid: [at] })), `${a} → ${b} at ${at}`).toBe(true);
      }
  });
});

import { describe, expect, it } from 'vitest';
import { pushOut } from '../../middleearth/towns/walker';
import { BODY, COLLIDERS, DHURRIES, INSTRUMENTS, INSTRUMENT_IDS, JAL, PLAYED, POOL, RANGOLI, RUG, SEAT, START, TERRACE, WALLS, bowlSpots, cushionSpots, forwardOf, lookAside, moveFor, nearInstrument, seatFor, standFor, stickMove, verbFor, walker, yawTo } from './layout';

const free = (x, z) => {
  const [px, pz] = pushOut(x, z, BODY.radius, COLLIDERS, WALLS);
  return Math.hypot(px - x, pz - z) < 1e-6 && Math.abs(x) < TERRACE.half && Math.abs(z) < TERRACE.half;
};

// every spot on a fine grid you can walk to from the start, without passing through anything
function reachable(step = 0.2) {
  const key = (i, j) => `${i},${j}`;
  const toCell = (v) => Math.round(v / step);
  const seen = new Set([key(toCell(START.x), toCell(START.z))]);
  const queue = [[toCell(START.x), toCell(START.z)]];
  while (queue.length) {
    const [i, j] = queue.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [i + di, j + dj];
      const k = key(...n);
      if (seen.has(k) || !free(n[0] * step, n[1] * step)) continue;
      seen.add(k);
      queue.push(n);
    }
  }
  return (x, z) => seen.has(key(toCell(x), toCell(z)));
}

describe('the courtyard', () => {
  it('starts you on open paving, looking towards the instruments', () => {
    expect(free(START.x, START.z)).toBe(true);
    const ahead = forwardOf(START.yaw);
    expect(ahead.z).toBeLessThan(-0.99); // north
    expect(nearInstrument(START.x, START.z, START.yaw)).toBeNull();
  });

  it('lets you walk up to every instrument, and play it from where you stand', () => {
    const canReach = reachable();
    for (const id of INSTRUMENT_IDS) {
      const s = standFor(id);
      expect(free(s.x, s.z), id).toBe(true);
      expect(canReach(s.x, s.z), id).toBe(true);
      expect(nearInstrument(s.x, s.z, s.yaw), id).toBe(id);
    }
  });

  it('keeps you out of the pool, off the instruments and inside the parapet', () => {
    expect(free(POOL.x, POOL.z)).toBe(false);
    // (a hair off each one's middle: a point exactly there has no way out to be pushed)
    for (const id of ['tanpura', 'harmonium', 'tabla']) expect(free(INSTRUMENTS[id].x + 0.05, INSTRUMENTS[id].z), id).toBe(false);
    // walking north from the start for a long while ends at the pool's edge, not in it
    let h = { x: START.x, z: START.z, face: 0, vx: 0, vz: 0 };
    for (let k = 0; k < 600; k++) h = walker.step(h, moveFor(new Set(['up']), 0), 1 / 60);
    expect(h.z).toBeGreaterThan(POOL.z + POOL.half);
    // and walking out towards the dunes stops at the wall
    h = { x: 0, z: 0, face: 0, vx: 0, vz: 0 };
    for (let k = 0; k < 900; k++) h = walker.step(h, stickMove(1, 0, 0), 1 / 60);
    expect(h.x).toBeLessThan(TERRACE.half - 0.3);
  });

  it('picks the instrument you look at, not one behind you', () => {
    const s = standFor('tabla');
    expect(nearInstrument(s.x, s.z, Math.PI)).toBeNull(); // turned round, a step away
    // before the sitar, with the harmonium to one side: whichever you look at
    const { x, z } = standFor('sitar');
    const at = (id) => Math.atan2(-(INSTRUMENTS[id].x - x), -(INSTRUMENTS[id].z - z));
    expect(nearInstrument(x, z, at('harmonium'))).toBe('harmonium');
    expect(nearInstrument(x, z, at('sitar'))).toBe('sitar');
  });
});

describe('the recital', () => {
  it('seats each player behind the instrument, facing the listeners', () => {
    for (const id of ['sitar', 'tabla', 'harmonium', 'tanpura']) {
      const seat = seatFor(id);
      const i = INSTRUMENTS[id];
      expect(seat.z, id).toBeLessThan(i.z); // north of it
      expect(forwardOf(seat.yaw).z, id).toBeGreaterThan(0.7); // looking south, over it, at the courtyard
      // and looking at the instrument itself
      const d = Math.hypot(i.x - seat.x, i.z - seat.z);
      expect((i.x - seat.x) * forwardOf(seat.yaw).x + (i.z - seat.z) * forwardOf(seat.yaw).z, id).toBeCloseTo(d, 6);
      expect(d, id).toBeGreaterThan(0.8);
      expect(d, id).toBeLessThan(1.4);
      expect(seat.eye).toBe(SEAT.eye);
    }
  });

  it('puts the tabla at the soloist’s right hand and the harmonium at the left', () => {
    // the sitar's player faces south, so their right is the west (-x)
    expect(INSTRUMENTS.tabla.x).toBeLessThan(INSTRUMENTS.sitar.x);
    expect(INSTRUMENTS.harmonium.x).toBeGreaterThan(INSTRUMENTS.sitar.x);
    for (const id of ['sitar', 'tabla', 'harmonium']) expect(Math.abs(INSTRUMENTS[id].x), id).toBeLessThan(RUG.w / 2);
  });

  it('sits you at the jal tarang and the codex facing the pool', () => {
    expect(forwardOf(seatFor('jaltarang').yaw).x).toBeCloseTo(1, 6); // from the west bank, looking east
    expect(forwardOf(seatFor('codex').yaw).x).toBeCloseTo(-1, 6);
  });

  it('says what each is for', () => {
    expect(verbFor('sitar')).toBe('Play the sitar');
    expect(verbFor('jaltarang')).toBe('Play the jal tarang');
    expect(verbFor('codex')).toBe('Open the codex');
    expect(PLAYED).not.toContain('codex');
    expect(PLAYED).toEqual(expect.arrayContaining(['sitar', 'tanpura', 'harmonium', 'tabla', 'jaltarang']));
  });

  it('looks from one spot at another', () => {
    expect(forwardOf(yawTo(0, 0, 0, -5)).z).toBeCloseTo(-1, 9);
    expect(forwardOf(yawTo(0, 0, 3, 0)).x).toBeCloseTo(1, 9);
    expect(forwardOf(yawTo(1, 1, -2, 1)).x).toBeCloseTo(-1, 9);
  });
});

describe('the jal tarang’s bowls', () => {
  it('stand in an arc within the player’s reach, the biggest at the left hand', () => {
    const seat = seatFor('jaltarang');
    const spots = bowlSpots(15);
    expect(spots).toHaveLength(15);
    const fw = forwardOf(seat.yaw);
    let last = Infinity;
    spots.forEach(([x, z, r], k) => {
      expect(Math.hypot(x - seat.x, z - seat.z), `bowl ${k}`).toBeCloseTo(JAL.arc, 6);
      expect((x - seat.x) * fw.x + (z - seat.z) * fw.z, `bowl ${k}`).toBeGreaterThan(0.1); // in front
      expect(r).toBeLessThanOrEqual(last);
      last = r;
    });
    // looking east, your left is the north (-z)
    expect(spots[0][1]).toBeLessThan(spots.at(-1)[1]);
    // no two touch
    for (let k = 1; k < spots.length; k++) expect(Math.hypot(spots[k][0] - spots[k - 1][0], spots[k][1] - spots[k - 1][1])).toBeGreaterThan(spots[k][2] + spots[k - 1][2]);
    expect(bowlSpots(1)).toHaveLength(1);
  });
});

describe('the listeners', () => {
  it('have a cushion each, on a dhurrie, clear of the pool and the rug', () => {
    const spots = cushionSpots();
    expect(spots).toHaveLength(DHURRIES.reduce((n, d) => n + d.seats, 0));
    for (const [x, z] of spots) {
      expect(Math.abs(x) < POOL.half + 0.3 && Math.abs(z - POOL.z) < POOL.half + 0.3).toBe(false);
      expect(Math.abs(x - RUG.x) < RUG.w / 2 && Math.abs(z - RUG.z) < RUG.d / 2).toBe(false);
      expect(Math.abs(x)).toBeLessThan(TERRACE.half - 1);
    }
  });

  it('leave the way in clear: the rangoli is on open paving before the start', () => {
    expect(free(RANGOLI.x, RANGOLI.z)).toBe(true);
    expect(RANGOLI.z).toBeLessThan(START.z);
    expect(RANGOLI.z - RANGOLI.r).toBeGreaterThan(POOL.z + POOL.half);
  });
});

describe('looking aside from an open panel', () => {
  it('turns right for a panel on the right, more for a wider one, and not at all for none', () => {
    expect(lookAside()).toEqual({ yaw: -0, pitch: -0 });
    const half = lookAside({ right: 0.5 }, 1.8);
    const more = lookAside({ right: 0.6 }, 1.8);
    expect(half.yaw).toBeLessThan(0);
    expect(more.yaw).toBeLessThan(half.yaw);
    expect(half.pitch).toBeCloseTo(0, 9);
    // half the view covered puts the instrument a quarter of the way across: tan(yaw) is half the view's half-width
    expect(Math.tan(-half.yaw)).toBeCloseTo(0.5 * Math.tan((64 * Math.PI) / 360) * 1.8, 9);
  });

  it('looks further down for a panel over the bottom of a phone', () => {
    const p = lookAside({ bottom: 0.7 }, 0.5);
    expect(p.yaw).toBeCloseTo(0, 9);
    expect(p.pitch).toBeLessThan(-0.3);
    expect(lookAside({ bottom: 5 }).pitch).toBeGreaterThan(-0.6); // never straight down
  });
});

describe('walking', () => {
  it('goes where you look: forward, back and to either side', () => {
    const up = moveFor(new Set(['up']), 0);
    expect(up.x).toBeCloseTo(0, 9);
    expect(up.z).toBeCloseTo(-1, 9);
    const right = moveFor(new Set(['right']), 0);
    expect(right.x).toBeCloseTo(1, 9);
    const diag = moveFor(new Set(['up', 'right']), Math.PI / 2);
    expect(Math.hypot(diag.x, diag.z)).toBeCloseTo(1, 9);
    expect(moveFor(new Set(['up', 'run']), 0).run).toBe(true);
    const still = moveFor(new Set(), 1);
    expect(Math.hypot(still.x, still.z)).toBe(0);
  });
});

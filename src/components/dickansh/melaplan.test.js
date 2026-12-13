import { describe, expect, it } from 'vitest';
import { BODY, COURT, WALK, blocked, lotOf } from './granbyplan';
import { GAP, MELA, MELA_SOLIDS, STALL_KINDS, inMela, wheelCar } from './melaplan';
import { partyWalk, placeOf } from './partywalk';

const walk = partyWalk('high');
const overlap = ([a0, a1, b0, b1], [c0, c1, d0, d1]) => a0 < c1 && a1 > c0 && b0 < d1 && b1 > d0;
const solidBox = (s) => s.box ?? [s.round[0] - s.round[2], s.round[0] + s.round[2], s.round[1] - s.round[2], s.round[1] + s.round[2]];

describe('the mela at the end of the street', () => {
  it('is inside the walkable world, past the last of the neighbours’ lots', () => {
    const b = WALK.bounds;
    expect(MELA.z1).toBeLessThan(b.z1);
    expect(MELA.x).toBeLessThan(b.x1);
    const last = Math.max(...COURT.houses.map((h) => lotOf(h).wall[3]));
    expect(MELA.z0).toBeGreaterThan(last);
  });

  it('leaves the street clear from the court to the fireworks’ rope', () => {
    for (let z = COURT.road[2]; z < MELA.pad.z - 3; z += 0.5) expect(blocked(0, z, 0, BODY, walk), `z ${z}`).toBe(false);
  });

  it('keeps every solid off the street and inside the fair', () => {
    const street = [-COURT.road[1], COURT.road[1], MELA.z0, MELA.pad.z - 3];
    for (const s of MELA_SOLIDS) {
      const [x0, x1, z0, z1] = solidBox(s);
      expect(overlap([x0, x1, z0, z1], street)).toBe(false);
      expect(inMela(x0, z0) && inMela(x1, z1)).toBe(true);
    }
  });

  it('walks its solids: the wheel’s deck, the merry-go-round, a stall', () => {
    expect(blocked(MELA.wheel.x, MELA.wheel.z, 0, BODY, walk)).toBe(true);
    expect(blocked(MELA.round.x, MELA.round.z, 0, BODY, walk)).toBe(true);
    const s = MELA.stalls[0];
    expect(blocked(s.x, s.z, 0, BODY, walk)).toBe(true);
    // (with a way through each row to them, straight off the street)
    for (const x of [-15, -18, 15, 18]) expect(blocked(x, GAP, 0, BODY, walk), `x ${x}`).toBe(false);
    // (and starts a walk somewhere clear, under the arch)
    expect(blocked(MELA.start.x, MELA.start.z, 0, BODY, walk)).toBe(false);
  });

  it('puts a stall of every kind on the street, none on top of another', () => {
    expect(new Set(MELA.stalls.map((s) => s.kind))).toEqual(new Set(STALL_KINDS));
    MELA.stalls.forEach((a, i) => MELA.stalls.slice(i + 1).forEach((b) => expect(overlap(solidBox({ box: [a.x - a.d / 2, a.x + a.d / 2, a.z - a.w / 2, a.z + a.w / 2] }), [b.x - b.d / 2, b.x + b.d / 2, b.z - b.w / 2, b.z + b.w / 2])).toBe(false)));
  });

  it('stands every game clear of the stalls and the rides, with room to walk up to it', () => {
    expect(MELA.games.map((g) => g.id).sort()).toEqual(['auto', 'coffee', 'guntalu', 'josyam', 'utti']);
    for (const g of MELA.games) {
      expect(blocked(g.x, g.z, 0, BODY, walk), g.id).toBe(true);
      // (from the street's side of it, a stride off, there's ground to stand on)
      const s = g.face === '+x' ? 1 : -1;
      expect(blocked(g.x + s * (g.r + 1), g.z, 0, BODY, walk), g.id).toBe(false);
      for (const st of MELA.stalls) expect(Math.hypot(g.x - st.x, g.z - st.z), g.id).toBeGreaterThan(g.r + 3);
      expect(Math.hypot(g.x - MELA.wheel.x, g.z - MELA.wheel.z)).toBeGreaterThan(MELA.wheel.r + 4);
      expect(Math.hypot(g.x - MELA.round.x, g.z - MELA.round.z)).toBeGreaterThan(MELA.round.r + 4);
    }
  });

  it('names where you are', () => {
    expect(placeOf(0, 200)).toBe('The mela');
    expect(placeOf(MELA.wheel.x + 5, MELA.wheel.z)).toBe('The giant wheel');
    expect(placeOf(0, 120)).toBe('Granby Ct');
  });

  it('turns the wheel with its cars on the rim, the lowest clear of the deck', () => {
    const w = MELA.wheel;
    for (let i = 0; i < w.cars; i++) {
      const [y, z] = wheelCar(i, 3.7);
      expect(Math.hypot(y - w.hub, z - w.z)).toBeCloseTo(w.r, 6);
      expect(y - w.hang).toBeGreaterThan(w.deck + 0.3);
    }
    expect(wheelCar(0, 0)).not.toEqual(wheelCar(0, 1));
  });
});

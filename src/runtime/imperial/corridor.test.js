import { describe, expect, it } from 'vitest';
import { CORRIDOR_FIXTURES, HATCH, HATCHES, HATCH_LEAF, HATCH_POCKET } from './corridor';
import { DECK_HATCH, HOLOCOMM, TRAINING } from './rules';
import { JOINS } from './shipWalk';

describe('the command passage’s side hatches', () => {
  it('cuts the holocomm chamber’s H1 hatch in the starboard wall opposite the training room’s, clear of the deck hatch', () => {
    const by = Object.fromEntries(HATCHES.map((h) => [h.code, h]));
    expect(by.H1).toMatchObject({ s: 1, z: HOLOCOMM.panel, plate: 'HOLOCOMM CHAMBER', join: 'holocomm-hatch' });
    expect(by.C6).toMatchObject({ s: -1, z: TRAINING.panel, join: 'training-hatch' });
    expect(by.B4).toMatchObject({ s: 1, z: DECK_HATCH, join: null });
    expect(by.H1.z).toBe(by.C6.z);
    // its doorway (two leaves and their jambs, ±1.1 m) well clear of the deck hatch's
    expect(Math.abs(by.H1.z - by.B4.z)).toBeGreaterThan(2 * (HATCH.half + 1));
    // on the passage's 3 m bay pitch, between its wall lamps (z = 1.5 + 3i − 18, odd i)
    for (const h of HATCHES) expect(((h.z + 18 - 1.5) / 3) % 2).toBe(1);
  });
  it('lights each hatch’s sign and plate, and has each walked hatch be a doorway the ship joins', () => {
    for (const h of HATCHES) {
      const glow = CORRIDOR_FIXTURES.filter((f) => f.id.startsWith('hatch-') && f.at[2] === h.z && Math.sign(f.at[0]) === h.s);
      expect(glow, h.code).toHaveLength(1);
    }
    const ids = JOINS.map((j) => j.id);
    for (const h of HATCHES.filter((x) => x.join)) {
      expect(ids).toContain(h.join);
      const join = JOINS.find((j) => j.id === h.join);
      expect(join.a).toMatchObject({ room: 'corridor', mid: [h.s * HATCH.plane, h.z], dir: [h.s, 0] });
      expect(join.half).toBeLessThanOrEqual(HATCH.half);
    }
  });
});

describe('a sliding hatch’s leaves', () => {
  const { middle, width, x, top } = HATCH_LEAF;
  it('meet at its middle and close against their pockets, nothing in the clear opening once open', () => {
    // (closed: a leaf’s outer edge at the pocket’s mouth, a millimetre or two short of it)
    expect(middle + width / 2).toBeLessThanOrEqual(HATCH_POCKET.z[0]);
    expect(HATCH_POCKET.z[0] - (middle + width / 2)).toBeLessThan(0.003);
    // (open: its inner edge clear of the walked opening)
    expect(middle - width / 2 + HATCH.travel).toBeGreaterThanOrEqual(HATCH.half);
    expect(HATCH_POCKET.z[0]).toBeGreaterThanOrEqual(HATCH.half);
  });
  it('slides each leaf wholly into its pocket: not through the jambs, not into the next rib', () => {
    const open = [middle - width / 2 + HATCH.travel, middle + width / 2 + HATCH.travel];
    expect(open[0]).toBeGreaterThanOrEqual(HATCH_POCKET.z[0]);
    expect(open[1]).toBeLessThanOrEqual(HATCH_POCKET.z[1]);
    expect(x[0]).toBeGreaterThan(HATCH_POCKET.x[0]);
    expect(x[1]).toBeLessThan(HATCH_POCKET.x[1]);
    expect(top).toBeLessThan(HATCH_POCKET.top);
    // (the pocket is the hatch’s height: up to the header’s underside, 2.7375 m)
    expect(HATCH_POCKET.top).toBeCloseTo(2.889 - 0.303 / 2, 9);
  });
});

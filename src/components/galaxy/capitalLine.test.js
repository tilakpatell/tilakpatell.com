import { describe, expect, it } from 'vitest';
import { partsOf } from '../../lib/combat/shipParts';
import { beamOf, boxesOf, gapOf, heightOf, layLine } from '../../lib/capital/line';
import { TEMPLATES } from './battles';
import { foeSide } from './capitalFoes';

// every side the galaxy can hand a fight: each war's own templates, both sides, and the default
const SIDES = Object.entries(TEMPLATES).flatMap(([war, table]) => [...Object.keys(table), 'nowhere'].flatMap((sys) => ['light', 'dark'].map((side) => ({ war, sys, side, got: foeSide(sys, { war, side }) }))));

// kinds the galaxy hands in that have no parts row yet, so no true beam: owed by the ships' detail and
// destruction lane (lib/combat/shipParts.js; asked on #3001). Only ever shrinks: a kind that gains its
// row fails here until it is taken off.
const OWED = new Set(['moncal']);
const hasRow = (k) => Boolean(partsOf(k)?.parts?.some((p) => p.kind === 'body'));

describe('the galaxy’s sides laid by layLine at their true sizes', () => {
  it('every capital kind foeSide can hand in has a beam and a height from its parts row, but those owed', () => {
    const kinds = new Set(SIDES.flatMap((s) => s.got.ships.map((x) => x.kind)));
    expect(kinds.size).toBeGreaterThan(0);
    expect(new Set([...kinds].filter((k) => !hasRow(k)))).toEqual(OWED);
    for (const k of [...kinds].filter(hasRow)) {
      expect(beamOf(k), k).toBeGreaterThan(0);
      expect(heightOf(k), k).toBeGreaterThan(0);
    }
  });

  it('every side lays with no two hulls fouling', () => {
    for (const { war, sys, side, got } of SIDES) {
      const ships = got.ships.filter((x) => !OWED.has(x.kind));
      if (!ships.length) continue;
      const laid = layLine({ ...got, ships }, { at: [0, 0, 0], toward: [0, 0, -1], range: 6000, seed: sys });
      const boxes = boxesOf(laid);
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const gap = gapOf(laid[i].metres, laid[j].metres);
          const apart = [0, 1].some((k) => Math.abs(a.mid[k] - b.mid[k]) - a.half[k] - b.half[k] >= gap - 1e-6) || Math.abs(a.mid[2] - b.mid[2]) - a.half[2] - b.half[2] >= -1e-6;
          expect(apart, `${war} ${sys} ${side}: ${laid[i].id} and ${laid[j].id}`).toBe(true);
        }
      }
    }
  });
});

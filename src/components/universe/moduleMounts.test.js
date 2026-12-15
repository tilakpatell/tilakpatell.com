import { describe, expect, it } from 'vitest';
import { CREWS } from './crews';
import { MOUNTS, SKINS } from './moduleMounts';

const SHIPS = CREWS.map((c) => c.id);

describe('the stations the core systems show at, on each ship', () => {
  it('give every ship a place for the cargo pods and the scanner, and a skin', () => {
    for (const kind of SHIPS) {
      const at = MOUNTS[kind];
      expect(at.u, kind).toBeGreaterThan(0);
      expect(at.cargo, kind).toHaveLength(5);
      expect(at.scan, kind).toHaveLength(3);
      expect(SKINS[kind], kind).toBeTruthy();
    }
  });

  it('keep the scanner off the cargo pods', () => {
    for (const kind of SHIPS) {
      const { scan, cargo, u } = MOUNTS[kind];
      expect(Math.hypot(scan[0] - cargo[0], scan[2] - cargo[2]), kind).toBeGreaterThan(u);
    }
  });
});

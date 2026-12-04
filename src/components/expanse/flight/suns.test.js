import { describe, expect, it } from 'vitest';
import { WORLDS } from '../../../lib/land/flight/planetTables';
import { groundSuns, spaceSuns } from '../../galaxy/shared/suns';

// a galaxy world's suns in the flight over it are its own: as many as in
// space (Tatooine's and Endor's two), and where its ground has them
describe('each galaxy world’s own suns, in the flight', () => {
  const flown = WORLDS.filter((w) => w.suns);
  it('are as many as in space and on the ground', () => {
    expect(flown.length).toBe(17);
    for (const w of flown) {
      expect(w.suns.length, w.id).toBe(spaceSuns(w.id).length);
      const ground = groundSuns(w.id);
      if (ground) expect(ground.length, w.id).toBe(w.suns.length);
    }
    expect(flown.find((w) => w.id === 'tatooine').suns).toHaveLength(2);
  });
  it('stand where the ground has them', () => {
    for (const w of flown) {
      const ground = groundSuns(w.id);
      if (!ground) continue;
      w.suns.forEach((u, i) => expect([u.az, u.el, u.color], `${w.id} ${i}`).toEqual([ground[i].az, ground[i].el, ground[i].color]));
    }
  });
});

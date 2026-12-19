import { describe, expect, it } from 'vitest';
import { POWER } from '../../../lib/space/milkyway';
import { outsideOf } from '../../../runtime/imperial/outsideState';
import { LEAST, outsideHere, trueSine } from './whereSheIs';

const close = (a, b, d = 9) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));
const ship = (o = {}) => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, ...o });

describe('where she is, as her windows show it', () => {
  it('the sun in her own frame: bow −z, starboard +x, up +y', () => {
    close(outsideHere({ ship: ship(), sun: [0, 0, -500] }).sun, [0, 0, -1]);
    close(outsideHere({ ship: ship(), sun: [500, 0, 0] }).sun, [1, 0, 0]);
    close(outsideHere({ ship: ship(), sun: [0, 500, 0] }).sun, [0, 1, 0]);
  });

  it('turned with her: her heading, her pitch', () => {
    // (a heading of a quarter turn left: her bow on −x, so what lies on −x is dead ahead)
    close(outsideHere({ ship: ship({ heading: Math.PI / 2 }), sun: [-500, 0, 0] }).sun, [0, 0, -1]);
    // (her nose up a quarter turn: what is straight above is ahead)
    close(outsideHere({ ship: ship({ pitch: Math.PI / 2 }), sun: [0, 500, 0] }).sun, [0, 0, -1]);
  });

  it('from where she is, not from the middle of the map', () => {
    close(outsideHere({ ship: ship({ x: 1000, z: 1000 }), sun: [1000, 0, 0] }).sun, [0, 0, -1]);
  });

  it('a world’s true angular size from the map’s own law: its distance in its radii undone by the law’s power', () => {
    expect(trueSine(10, 40)).toBeCloseTo(0.25 ** (1 / POWER), 12);
    // (at its surface, all the sky below; and never past it)
    expect(trueSine(10, 10)).toBe(1);
    expect(trueSine(10, 5)).toBe(1);
  });

  it('the world her windows show is the one biggest in her sky, where it truly lies from her', () => {
    const bodies = [
      { id: 'far', at: [0, 0, -1000], r: 50 },
      { id: 'near', at: [300, 0, 0], r: 40 },
    ];
    const out = outsideHere({ ship: ship(), sun: [0, 0, -9000], bodies });
    close(out.world.dir, [1, 0, 0]);
    expect(out.world.radius).toBeCloseTo(trueSine(40, 300), 12);
    expect(out.world.id).toBe('near');
  });

  it('wears the world’s colours as the tour’s windows take them (outsideState.js’s)', () => {
    const swatch = '#6fd3ff';
    const air = '#88aaff';
    const out = outsideHere({ ship: ship(), sun: [0, 0, -9000], bodies: [{ id: 'w', at: [0, -100, 0], r: 60, swatch, air }] });
    const theirs = outsideOf({ ship: { at: [0, 100, 0] }, body: { r: 60 }, swatch, air }).world;
    expect(out.world.sea).toEqual(theirs.sea);
    expect(out.world.cloud).toEqual(theirs.cloud);
    expect(out.world.air).toEqual(theirs.air);
  });

  it('open space when no world is bigger in her sky than the least the windows show', () => {
    const out = outsideHere({ ship: ship(), sun: [0, 0, -9000], bodies: [{ id: 'speck', at: [0, 0, -1e7], r: 1 }] });
    expect(out.world).toBeNull();
    expect(trueSine(1, 1e7)).toBeLessThan(LEAST);
    expect(outsideHere({ ship: ship(), sun: [0, 0, -1] }).world).toBeNull();
  });

  it('nothing at all where she has no place', () => {
    expect(outsideHere({ ship: null, sun: [0, 0, -1] })).toBeNull();
  });
});

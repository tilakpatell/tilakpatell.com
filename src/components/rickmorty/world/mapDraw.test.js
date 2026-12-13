import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_PX, MAP_W, drawMap, stillKey } from './mapDraw';
import { newSim } from './sim';

const W = MAP_W * MAP_PX;
const H = MAP_H * MAP_PX;

describe('the map’s still layer', () => {
  it('is drawn again only when the area, the size, the scale or the motorcade changes, not as Morty moves', () => {
    const s = { ...newSim(), area: 'street', motorcade: true };
    const a = stillKey(s, W, H, 2.5, []);
    const moved = { ...s, m: { ...s.m, x: s.m.x + 30, z: s.m.z - 4 } };
    expect(stillKey(moved, W, H, 2.5, [])).toBe(a);
    expect(stillKey({ ...s, motorcade: false }, W, H, 2.5, [])).not.toBe(a);
    expect(stillKey(s, W, H, 1.4, [])).not.toBe(a); // (flying: the wider window's scale)
    expect(stillKey({ ...s, area: 'house' }, W, H, 2.5, [])).not.toBe(a);
    expect(stillKey(s, W * 2, H, 2.5, [])).not.toBe(a);
  });
  it('indoors, keeps to what’s been done there', () => {
    const s = { ...newSim(), area: 'house' };
    expect(stillKey(s, W, H, 3, ['cable'])).not.toBe(stillKey(s, W, H, 3, []));
  });
  it('leaves a canvas with no 2D context alone', () => {
    expect(() => drawMap({ width: W, height: H, getContext: () => null }, newSim(), null, 0, [])).not.toThrow();
    expect(() => drawMap(null, newSim(), null, 0, [])).not.toThrow();
  });
});

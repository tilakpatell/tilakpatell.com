import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bakeDaylight, daylightUV } from './daylight';
import { P } from './layout';

function sample(map, px, py) {
  const at = P(px, py);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  daylightUV(geo, at.x, at.z);
  const { data, width, height } = map.image;
  const uv = geo.attributes.uv1;
  const col = Math.floor(uv.getX(0) * width);
  const row = Math.floor(uv.getY(0) * height);
  geo.dispose();
  const start = (row * width + col) * 4;
  return Array.from(data.subarray(start, start + 3));
}

describe('window daylight', () => {
  it.each([false, true])('reaches only the lit room and follows the blind, low tier %s', (low) => {
    const window = { a: P(215, 12), b: P(314, 12), room: 1, blind: 'open' };
    const open = bakeDaylight([window], { low });
    const shut = bakeDaylight([{ ...window, blind: 'shut' }], { low });
    const sky = sample(open, 270, 21);
    expect(sky[2]).toBeGreaterThan(sky[0]);
    const sun = sample(open, 280, 72);
    expect(sun[0]).toBeGreaterThan(sun[2]);
    expect(sun[0]).toBeGreaterThan(2 * sample(shut, 280, 72)[0]);
    expect(sample(open, 280, 130)).toEqual([0, 0, 0]);
    const bounce = bakeDaylight([window], { low, bounce: true });
    const indirect = sample(bounce, 280, 72);
    expect(indirect[2]).toBeGreaterThan(indirect[0]);
    expect(bounce.image.width).toBeLessThan(open.image.width);
    bounce.dispose();
    expect(open.channel).toBe(1);
    open.dispose();
    shut.dispose();
  });

  it('keeps the bullpen window fill out of the enclosed offices inside its floor rectangle', () => {
    const map = bakeDaylight([{ a: P(142, 128), b: P(142, 190), room: 1, blind: 'open' }], { low: true });
    expect(sample(map, 230, 154)[2]).toBeGreaterThan(0);
    expect(sample(map, 230, 116)).toEqual([0, 0, 0]);
    map.dispose();
  });
});

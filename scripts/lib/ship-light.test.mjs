import { describe, expect, it } from 'vitest';
import { shipStats, sunsOn } from './ship-light.mjs';

const px = (...rows) => Buffer.from(rows.flat());
const M = [255, 0, 255];
const K = [0, 0, 0];

describe('the ship’s pixels, read where the flat frame is magenta', () => {
  it('counts only the ship, whatever is behind it', () => {
    const frame = px([200, 100, 50], [10, 10, 10], [250, 250, 250], [90, 90, 90]);
    const flat = px(M, K, K, M);
    const s = shipStats(frame, flat);
    expect(s.pixels).toBe(2);
    expect(s.mean).toEqual([145, 95, 70]);
    expect(s.clipped).toBe(0);
  });

  it('gives the share in shade and the share clipped', () => {
    const frame = px([10, 10, 10], [20, 20, 20], [255, 240, 240], [120, 120, 120]);
    const s = shipStats(frame, px(M, M, M, M));
    expect(s.shade).toBe(0.5);
    expect(s.clipped).toBe(0.25);
    expect(s.p05).toBe(10);
    expect(s.p95).toBe(243);
  });

  it('says so when the ship is not on the frame', () => {
    expect(shipStats(px([1, 2, 3]), px(K))).toEqual({ pixels: 0 });
  });

  it('takes a bloomed edge of the flat colour for the ship only where it is still magenta', () => {
    const s = shipStats(px([50, 50, 50], [60, 60, 60]), px([140, 20, 140], [200, 60, 220]));
    expect(s.pixels).toBe(1);
    expect(s.mean).toEqual([60, 60, 60]);
  });
});

describe('the lights of a star’s on a ship', () => {
  const key = { type: 'DirectionalLight', intensity: 2.35, inside: false, far: null };
  const fill = { type: 'DirectionalLight', intensity: 0.36, inside: false, far: null };
  it('is the key alone, with a fill and the ship’s own lamps beside it', () => {
    const lamp = { type: 'PointLight', intensity: 4, inside: true, far: 0.2 };
    const station = { type: 'PointLight', intensity: 9, inside: false, far: 12 };
    expect(sunsOn([key, fill, lamp, station])).toEqual([key]);
  });
  it('counts a point light from far off as a second sun', () => {
    const second = { type: 'PointLight', intensity: 1.771, inside: false, far: 9000 };
    expect(sunsOn([key, fill, second])).toEqual([key, second]);
  });
  it('is none in the dark', () => {
    expect(sunsOn([])).toEqual([]);
  });
});

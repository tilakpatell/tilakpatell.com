import { describe, expect, it } from 'vitest';
import { REF_FOV, frameStation, place } from './framing';

const TAWA = { u: [-0.79, 0.46], v: [-0.4, 0.22] };
const box = (w, h, free) => ({ w, h, free });
// (the free part as the HUD leaves it at a station: the line over it, the main ticket at its right, the work strip under it)
const freeOf = (w, h) => ({ l: 16, t: 140, r: w - 16 - 230 - 12, b: h - 150 });

// where a point in the view's tan space lands on the screen, under a framing
const at = (f, s, u, v) => place(f, s, u, v);

describe('frameStation', () => {
  for (const [w, h] of [
    [1280, 720],
    [1920, 1080],
    [2560, 1080],
    [1024, 768],
    [1366, 1024],
  ]) {
    it(`fits the work inside the free part at ${w}×${h}`, () => {
      const s = box(w, h, freeOf(w, h));
      const f = frameStation(TAWA, s);
      const [x0, y0] = at(f, s, TAWA.u[0], TAWA.v[0]);
      const [x1, y1] = at(f, s, TAWA.u[1], TAWA.v[1]);
      const { l, t, r, b } = s.free;
      expect(x0).toBeGreaterThanOrEqual(l - 0.5);
      expect(y0).toBeGreaterThanOrEqual(t - 0.5);
      expect(x1).toBeLessThanOrEqual(r + 0.5);
      expect(y1).toBeLessThanOrEqual(b + 0.5);
      // centred in it
      expect(Math.abs((x0 + x1) / 2 - (l + r) / 2)).toBeLessThan(1);
      expect(Math.abs((y0 + y1) / 2 - (t + b) / 2)).toBeLessThan(1);
    });
  }

  it('widens the view on a 4:3 tablet, where the width is what runs out', () => {
    const wide = frameStation(TAWA, box(1280, 720, freeOf(1280, 720)));
    const tab = frameStation(TAWA, box(1024, 768, freeOf(1024, 768)));
    expect(tab.fov).toBeGreaterThan(wide.fov);
  });

  it('never zooms a small station in past the cap', () => {
    const s = box(2560, 1080, freeOf(2560, 1080));
    const f = frameStation({ u: [-0.1, 0.1], v: [-0.05, 0.05] }, s);
    expect(f.fov).toBeGreaterThanOrEqual(REF_FOV / 1.6);
  });

  it('with the whole screen free and the work centred on the axis, it needs no offset', () => {
    const s = box(1280, 720, { l: 0, t: 0, r: 1280, b: 720 });
    const f = frameStation({ u: [-0.3, 0.3], v: [-0.2, 0.2] }, s);
    expect(Math.abs(f.x)).toBeLessThan(1e-9);
    expect(Math.abs(f.y)).toBeLessThan(1e-9);
  });

  it('falls back to the plain view with no free part measured', () => {
    expect(frameStation(TAWA, box(1280, 720, null))).toEqual({ fov: REF_FOV, x: 0, y: 0 });
    expect(frameStation(TAWA, box(1280, 720, { l: 10, t: 10, r: 5, b: 5 }))).toEqual({ fov: REF_FOV, x: 0, y: 0 });
  });
});

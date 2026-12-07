import { describe, expect, it } from 'vitest';
import { flightPath, flightSamples } from './flight';

// the path as PaperPlane.jsx made it before it moved here
function asItWas(w, h) {
  const reach = w < 640 ? 0.3 : 0.24;
  const left = w * (0.5 - reach);
  const right = w * (0.5 + reach);
  const step = Math.max(380, Math.min(560, h / 8));
  let x = w * 0.5;
  let y = 40;
  let d = `M ${x} ${y}`;
  let i = 0;
  while (y + step < h - 40) {
    const nx = i % 2 ? left : right;
    const ny = y + step;
    d += ` C ${x} ${y + step * 0.5}, ${nx} ${ny - step * 0.5}, ${nx} ${ny}`;
    x = nx;
    y = ny;
    i += 1;
  }
  return d;
}

// the path's cubics read back from its string, and a point on one at t
const cubicsOf = (d) => {
  const n = d.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
  const out = [];
  for (let i = 2; i + 5 < n.length; i += 6) out.push([n[i - 2], n[i - 1], ...n.slice(i, i + 6)]);
  return out;
};
const at = ([x0, y0, x1, y1, x2, y2, x3, y3], t) => {
  const u = 1 - t;
  return [u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3];
};

const SIZES = [
  [1280, 6400],
  [390, 9000],
  [1920, 3000],
  [800, 14000],
];

describe('the paper plane’s flight', () => {
  it('draws the path it drew before', () => {
    for (const [w, h] of SIZES) expect(flightPath(w, h)).toBe(asItWas(w, h));
    expect(flightPath(1280, 300)).toBe(asItWas(1280, 300));
  });

  it('samples the path’s own curve, every 4 px along it, y only going down', () => {
    for (const [w, h] of SIZES) {
      const cubics = cubicsOf(flightPath(w, h));
      // the path's length, measured finer than the samples are
      let length = 0;
      for (const c of cubics) {
        let p = at(c, 0);
        for (let k = 1; k <= 20000; k++) {
          const q = at(c, k / 20000);
          length += Math.hypot(q[0] - p[0], q[1] - p[1]);
          p = q;
        }
      }
      const { X, Y } = flightSamples(w, h, 4);
      expect(Y.length).toBe(Math.floor(length / 4) + 1);
      expect([X[0], Y[0]]).toEqual([w * 0.5, 40]);
      for (let i = 1; i < Y.length; i++) {
        expect(Y[i]).toBeGreaterThan(Y[i - 1]);
        // neighbours are 4 px of curve apart, so nearly 4 px of chord: the
        // tightest bend (a wide, short page's, about 60 px round) takes a
        // thousandth off it, and a piece's length shared out by t puts it
        // over by less than that
        const gap = Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
        if (gap > 4.002 || gap < 3.995) expect([w, h, i, gap]).toBe('4 px apart');
      }
      // and each point is on a cubic: x is what the curve has at that y
      let c = 0;
      for (let i = 0; i < Y.length; i += 37) {
        while (Y[i] > cubics[c][7]) c++;
        let lo = 0;
        let hi = 1;
        for (let k = 0; k < 60; k++) {
          const mid = (lo + hi) / 2;
          if (at(cubics[c], mid)[1] < Y[i]) lo = mid;
          else hi = mid;
        }
        expect(X[i]).toBeCloseTo(at(cubics[c], lo)[0], 6);
      }
    }
  });

  it('is one point at the start when the page is too short to swoop', () => {
    expect(flightSamples(1280, 300, 4)).toEqual({ X: [640], Y: [40], length: 0 });
  });
});

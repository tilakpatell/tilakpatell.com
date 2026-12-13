import { describe, expect, it } from 'vitest';
import { T, clampStart } from '../hyperspace3d/timeline';
import { blueSkyAt, crossingStart, portalAt } from './timing';

const s = (ms) => ms / 1000;
const VIEWS = [
  { W: 1920, H: 1080, aspect: 1920 / 1080 },
  { W: 390, H: 844, aspect: 390 / 844 },
  { W: 3440, H: 1440, aspect: 3440 / 1440 },
];

describe('the portal', () => {
  it('shows the covered peak once even if frames skip the flash, then waits through a stall as any jump does', () => {
    const start = 2000;
    const missed = start + T.jump + 600;
    const peakStart = crossingStart(start, missed);
    expect(missed - peakStart).toBe(T.jump + 20);
    expect(crossingStart(start, start + T.jump - 1)).toBe(start);
    // after the peak (JumpCanvas.jsx's clock): the scene's arrival frame
    // starved it 410 ms, and it moves on 50 ms, so the flash still fades
    // over the vortex; a slow frame under the stall keeps the wall's time
    const after = clampStart(peakStart, missed, missed + 410);
    expect(missed + 410 - after).toBe(T.jump + 20 + 50);
    expect(clampStart(peakStart, missed, missed + 100)).toBe(peakStart);
  });

  it('opens ahead, small, and is winding open before the drift ends', () => {
    for (const view of VIEWS) {
      const first = portalAt(0, view);
      expect(first.grow).toBeGreaterThan(0);
      expect(first.grow).toBeLessThan(0.3);
      expect(first.open).toBe(0);
      expect(first.inside).toBe(0);
      const mid = portalAt(s(T.drift) / 2, view);
      expect(mid.open).toBeGreaterThan(0.3);
      expect(portalAt(s(T.drift), view).open).toBeCloseTo(1, 5);
    }
  });

  it('has covered every corner by the flash, goo and all, on any screen', () => {
    for (const view of VIEWS) {
      const { grow, open } = portalAt(s(T.jump), view);
      // the far corner, in screen heights, against the oval's half axes (0.82 wide, 1 tall) with its lumps at their worst
      const corner = Math.hypot(view.aspect / 2 / (grow * open * 0.82), 0.5 / (grow * open));
      expect(corner).toBeLessThan(0.85);
    }
  });

  it('grows on the way in, never shrinking before the flash', () => {
    const view = VIEWS[0];
    let last = 0;
    for (let ms = 0; ms <= T.jump; ms += 25) {
      const { grow } = portalAt(s(ms), view);
      expect(grow).toBeGreaterThanOrEqual(last);
      last = grow;
    }
  });

  it('opens the far end of a flown-through portal onto the destination', () => {
    for (const view of VIEWS) {
      const tunnel = portalAt(s(T.tunnel), view, true);
      const half = portalAt(s((T.tunnel + T.end) / 2), view, true);
      const end = portalAt(s(T.end), view, true);
      expect(tunnel.reveal).toBe(0);
      // bursting open: more than half out by halfway, and never closing back
      expect(half.reveal).toBeGreaterThan(0.7);
      expect(end.reveal).toBe(1);
      let last = 0;
      for (let ms = T.tunnel; ms <= T.end; ms += 25) {
        const { reveal } = portalAt(s(ms), view, true);
        expect(reveal).toBeGreaterThanOrEqual(last);
        last = reveal;
      }
      expect(end.grow).toBe(tunnel.grow);
    }
  });

  it('is the vortex between the flash and the way out, then closes to nothing by the end', () => {
    for (const view of VIEWS) {
      expect(portalAt(s(T.flash + 50), view).inside).toBe(1);
      expect(portalAt(s(T.tunnel - 10), view).inside).toBe(1);
      const out = portalAt(s(T.end), view);
      expect(out.grow).toBe(0);
      expect(out.open).toBe(0);
      // The shrinking mouth shows its painted face again as the tunnel recedes.
      expect(out.inside).toBe(0);
      expect(portalAt(s((T.tunnel + T.end) / 2), view).inside).toBeCloseTo(0.5);
      // and it shrinks all the way out, never growing back
      let last = Infinity;
      for (let ms = T.tunnel; ms <= T.end; ms += 25) {
        const { grow } = portalAt(s(ms), view);
        expect(grow).toBeLessThanOrEqual(last);
        last = grow;
      }
    }
  });
});

describe('the cook', () => {
  it('starts with the desert heat and no crystal', () => {
    const first = blueSkyAt(0);
    expect(first.haze).toBe(0);
    expect(first.front).toBe(0);
    expect(first.shatter).toBe(0);
    expect(blueSkyAt(s(T.drift)).haze).toBeCloseTo(1, 5);
    expect(blueSkyAt(s(T.drift)).front).toBeLessThan(0.3);
  });

  it('has every shard grown by the flash', () => {
    // a shard is born at most at 0.85 + 0.3 (the shader's), and needs (front - born) * 3 past the farthest point of its cell (about 1)
    const { front } = blueSkyAt(s(T.jump));
    expect((front - 1.15) * 3).toBeGreaterThanOrEqual(1);
    expect(blueSkyAt(s(T.flash + 50)).front).toBe(front);
    expect(blueSkyAt(s(T.tunnel - 10)).front).toBe(front);
  });

  it('grows in steadily, then eases in on the crystal, then shatters all the way out', () => {
    let last = 0;
    for (let ms = 0; ms <= T.jump; ms += 25) {
      const { front } = blueSkyAt(s(ms));
      expect(front).toBeGreaterThanOrEqual(last);
      last = front;
    }
    expect(blueSkyAt(s(T.tunnel)).zoom).toBeLessThan(1);
    expect(blueSkyAt(s(T.tunnel)).shatter).toBe(0);
    let shatter = 0;
    for (let ms = T.tunnel; ms <= T.end; ms += 25) {
      const now = blueSkyAt(s(ms)).shatter;
      expect(now).toBeGreaterThanOrEqual(shatter);
      shatter = now;
    }
    expect(shatter).toBe(1);
    expect(blueSkyAt(s(T.end)).glint).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { FOLD, foldLook } from './foldDraw';
import { KINDS, RICKS, foldColour, wayOf } from './traffic';

describe('the green portal is Rick’s alone', () => {
  it('opens only for his own: of the Curve’s traffic, the Council’s saucers', () => {
    expect(RICKS).toEqual(['councilship']);
    for (const kind of Object.keys(KINDS)) expect(wayOf(kind), kind).toBe(kind === 'councilship' ? 'portal' : 'fold');
    for (const kind of ['saucer', 'hauler', 'gearship', 'gromflomite', 'patrol', 'gazorp-ship']) expect(wayOf(kind)).toBe('fold');
  });

  it('gives no one else’s drive a green light', () => {
    for (const kind of Object.keys(KINDS)) {
      if (wayOf(kind) !== 'fold') continue;
      const hex = foldColour(kind);
      expect(hex, kind).toMatch(/^#[0-9a-f]{6}$/);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(g > r && g > b, `${kind} ${hex}`).toBe(false); // (never mostly green)
    }
  });
});

describe('a fold', () => {
  it('is dark when shut, and its point swells as it opens', () => {
    expect(foldLook(0)).toEqual({ core: 0, ring: 0, ringAt: 0.25, spike: 0 });
    let last = -1;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      const look = foldLook(k);
      expect(look.core).toBeGreaterThanOrEqual(last);
      expect(look.ringAt).toBeLessThan(0.9); // (inside the quad's faded edge)
      expect(look.ring).toBeGreaterThanOrEqual(0);
      last = look.core;
    }
    expect(foldLook(1).core).toBe(FOLD.peak);
    expect(foldLook(2)).toEqual(foldLook(1));
    expect(foldLook(-1)).toEqual(foldLook(0));
  });
});

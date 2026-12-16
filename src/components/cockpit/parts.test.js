import { describe, expect, it } from 'vitest';
import { lipOf, partUrl, seatFit } from './parts';

describe('the cockpit parts', () => {
  it('takes the cut for the level', () => {
    expect(partUrl('seat', 'ultra')).toMatch(/models\/cockpit\/parts\/seathq\.glb$/);
    expect(partUrl('seat', 'mid')).toMatch(/models\/cockpit\/parts\/seat\.glb$/);
    expect(partUrl('seat', 'low')).toMatch(/models\/cockpit\/parts\/seatlo\.glb$/);
  });
  it('finds a seat’s lip at its most forward point', () => {
    // a back (z 0.3, up to 1.2), a pan (z 0.3 to −0.2 at 0.5), the lip forward
    const pts = [0, 0, 0.3, 0, 1.2, 0.3, 0, 0.5, 0.3, 0, 0.5, -0.2, 0.1, 0.45, -0.15];
    expect(lipOf(pts)).toEqual([0.5, -0.2]);
  });
  it('keeps the seat at its true size where it fits, and moves its lip to the old seat’s', () => {
    const f = seatFit({ lip: [0.5, -0.2], width: 0.6 }, { at: [0.36, 0.01], wide: 0.7 });
    expect(f.scale).toBe(1);
    expect(f.position[1]).toBeCloseTo(-0.14);
    expect(f.position[2]).toBeCloseTo(0.21);
  });
  it('narrows only a seat too wide for the cockpit', () => {
    const f = seatFit({ lip: [0.5, -0.2], width: 0.8 }, { at: [0.36, 0.01], wide: 0.6 });
    expect(f.scale).toBeCloseTo(0.75);
    expect(f.position[1]).toBeCloseTo(0.36 - 0.375);
  });
});

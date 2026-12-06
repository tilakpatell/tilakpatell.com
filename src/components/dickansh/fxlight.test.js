import { describe, expect, it } from 'vitest';
import { createWants } from './fxlight';

describe('the party’s one light for its moments', () => {
  it('lights for whichever wants it most', () => {
    const w = createWants();
    w.want('boom', { intensity: 260, hex: 0xffa040, at: [0, 3, 0], distance: 40, decay: 1.4 });
    w.want('strobe', { intensity: 1400, hex: 0xffffff, at: [0, 9, 8], distance: 45, decay: 1.2 });
    expect(w.loudest().hex).toBe(0xffffff);
    w.want('strobe', { intensity: 100, hex: 0xffffff, at: [0, 9, 8], distance: 45, decay: 1.2 });
    expect(w.loudest().hex).toBe(0xffa040);
  });

  it('lights nothing when none wants any, and forgets one gone to nothing', () => {
    const w = createWants();
    expect(w.loudest()).toBeNull();
    w.want('flame', { intensity: 160, hex: 0xff7a20, at: [0, 2.5, 17], distance: 30, decay: 1.5 });
    w.want('flame', { intensity: 0 });
    expect(w.loudest()).toBeNull();
    w.want('boom', { intensity: 5, hex: 1, at: [0, 0, 0], distance: 1, decay: 1 });
    w.want('boom', null);
    expect(w.loudest()).toBeNull();
  });
});

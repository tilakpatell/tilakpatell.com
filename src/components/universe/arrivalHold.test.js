import { describe, expect, it } from 'vitest';
import { ARRIVAL_HOLD, LEAP, createArrivalHold } from './arrivalHold';
import { OVERDRIVE, SHIP } from './ship';

describe('a long jump’s landing', () => {
  it('is no frame of flying, even at super speed for a long frame', () => {
    const h = createArrivalHold();
    // (the fastest the ship goes, its pulse drive times super speed's, for a quarter-second frame)
    const step = SHIP.pulse * OVERDRIVE * 0.25;
    expect(step).toBeLessThan(LEAP / 100);
    let x = 0;
    for (let t = 0; t < 10_000; t += 250) {
      expect(h.frame(t, [x, 0, 0])).toBe(false);
      x += step;
    }
  });

  it('holds from a frame the ship moves a sector or more, for ARRIVAL_HOLD after it', () => {
    const h = createArrivalHold();
    expect(h.frame(0, [0, 0, 0])).toBe(false);
    expect(h.frame(16, [1e7, 0, 0])).toBe(true);
    expect(h.frame(16 + ARRIVAL_HOLD - 1, [1e7, 0, 1])).toBe(true);
    expect(h.frame(16 + ARRIVAL_HOLD, [1e7, 0, 2])).toBe(false);
    // (along any axis, and only past a sector)
    expect(h.frame(5000, [1e7, LEAP * 0.9, 2])).toBe(false);
    expect(h.frame(5016, [1e7, LEAP * 0.9, 2 + LEAP * 0.9])).toBe(false);
    expect(h.frame(5032, [1e7, -LEAP, 2])).toBe(true);
  });

  it('holds through a jump, and for ARRIVAL_HOLD after it ends wherever it ends', () => {
    const h = createArrivalHold({ hold: 1000 });
    expect(h.frame(0, [0, 0, 0], { jumping: true })).toBe(true);
    expect(h.frame(4000, [0, 0, 0], { jumping: true })).toBe(true);
    expect(h.frame(4016, [10, 0, 0], { jumping: false })).toBe(true);
    expect(h.until).toBe(5016);
    expect(h.frame(5015, [10, 0, 0])).toBe(true);
    expect(h.frame(5016, [10, 0, 0])).toBe(false);
  });

  it('never shortens a hold already running, and starts again as new', () => {
    const h = createArrivalHold({ hold: 1000 });
    h.frame(0, [0, 0, 0]);
    h.frame(10, [LEAP * 2, 0, 0]);
    h.frame(20, [LEAP * 2, 0, 0], { jumping: true });
    h.frame(30, [LEAP * 2, 0, 0], { jumping: false });
    expect(h.until).toBe(1030);
    h.reset();
    expect(h.until).toBe(-Infinity);
    expect(h.frame(40, [0, 0, 0])).toBe(false);
    // (no place yet is no leap)
    expect(createArrivalHold().frame(0, null)).toBe(false);
  });
});

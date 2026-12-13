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

  it('holds from a frame the ship moves a sector or more, for ARRIVAL_HOLD from the frame after it', () => {
    const h = createArrivalHold();
    expect(h.frame(0, [0, 0, 0])).toBe(false);
    expect(h.frame(16, [1e7, 0, 0])).toBe(true);
    expect(h.frame(32, [1e7, 0, 1])).toBe(true);
    expect(h.until).toBe(32 + ARRIVAL_HOLD);
    expect(h.frame(32 + ARRIVAL_HOLD - 1, [1e7, 0, 1])).toBe(true);
    expect(h.frame(32 + ARRIVAL_HOLD, [1e7, 0, 2])).toBe(false);
    // (along any axis, and only past a sector)
    expect(h.frame(5000, [1e7, LEAP * 0.9, 2])).toBe(false);
    expect(h.frame(5016, [1e7, LEAP * 0.9, 2 + LEAP * 0.9])).toBe(false);
    expect(h.frame(5032, [1e7, -LEAP, 2])).toBe(true);
  });

  // (probe 7: the frame after a far landing draws both skies, a second and a half in software)
  it('is not eaten by the landing’s own long next frame', () => {
    const h = createArrivalHold();
    h.frame(0, [0, 0, 0]);
    expect(h.frame(16, [1e7, 0, 0])).toBe(true);
    expect(h.frame(16 + 1800, [1e7, 0, 0])).toBe(true);
    expect(h.frame(16 + 1800 + ARRIVAL_HOLD - 1, [1e7, 0, 0])).toBe(true);
    expect(h.frame(16 + 1800 + ARRIVAL_HOLD, [1e7, 0, 0])).toBe(false);
  });

  it('holds through a jump, and for ARRIVAL_HOLD after it ends wherever it ends', () => {
    const h = createArrivalHold({ hold: 1000 });
    expect(h.frame(0, [0, 0, 0], { jumping: true })).toBe(true);
    expect(h.frame(4000, [0, 0, 0], { jumping: true })).toBe(true);
    expect(h.frame(4016, [10, 0, 0], { jumping: false })).toBe(true);
    expect(h.frame(4032, [10, 0, 0])).toBe(true);
    expect(h.until).toBe(5032);
    expect(h.frame(5031, [10, 0, 0])).toBe(true);
    expect(h.frame(5032, [10, 0, 0])).toBe(false);
  });

  it('never shortens a hold already running, and starts again as new', () => {
    const h = createArrivalHold({ hold: 1000 });
    h.frame(0, [0, 0, 0]);
    h.frame(10, [LEAP * 2, 0, 0]);
    h.frame(20, [LEAP * 2, 0, 0], { jumping: true });
    expect(h.until).toBe(1020);
    h.frame(30, [LEAP * 2, 0, 0], { jumping: false });
    h.frame(40, [LEAP * 2, 0, 0]);
    expect(h.until).toBe(1040);
    // (a second landing in a hold carries it on, from the frame after)
    const k = createArrivalHold({ hold: 1000 });
    k.frame(0, [0, 0, 0]);
    k.frame(10, [LEAP * 2, 0, 0]);
    k.frame(900, [LEAP * 2, 0, 0]);
    expect(k.until).toBe(1900);
    k.frame(910, [0, 0, 0]);
    k.frame(920, [0, 0, 0]);
    expect(k.until).toBe(1920);
    h.reset();
    expect(h.until).toBe(-Infinity);
    expect(h.frame(50, [0, 0, 0])).toBe(false);
    // (no place yet is no leap)
    expect(createArrivalHold().frame(0, null)).toBe(false);
  });
});

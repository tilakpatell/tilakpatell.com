import { describe, expect, it } from 'vitest';
import { BLINK_MS, BOARD_WAIT_MS, CUT_IN, CUT_OUT, DIP, SEAT_IN_MS, SEAT_LEAN, SEAT_OUT_MS, blinkLook, boardNow, seatLook, seatTravel, stepBlink, stepLean, stepSeat } from './seatSwap';

const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe('the swap between the chase camera and the pilot’s seat (seatSwap)', () => {
  it('runs on a clock of its own: the same time at any frame rate, in a little under a second, out a little quicker', () => {
    const run = (want, from, dt) => {
      let k = from;
      let t = 0;
      while (k !== want && t < 5) {
        k = stepSeat(k, want, dt);
        t += dt;
      }
      return t * 1000;
    };
    expect(run(1, 0, 1 / 60)).toBeCloseTo(SEAT_IN_MS, -2);
    expect(run(1, 0, 1 / 144)).toBeCloseTo(SEAT_IN_MS, -2);
    expect(run(0, 1, 1 / 60)).toBeCloseTo(SEAT_OUT_MS, -2);
    expect(SEAT_IN_MS).toBeGreaterThanOrEqual(500);
    expect(SEAT_IN_MS).toBeLessThanOrEqual(900);
    expect(SEAT_OUT_MS).toBeLessThan(SEAT_IN_MS);
  });

  it('never passes its end, and with reduced motion is there at once', () => {
    expect(stepSeat(0.99, 1, 1)).toBe(1);
    expect(stepSeat(0.01, 0, 1)).toBe(0);
    expect(stepSeat(1, 1, 0.016)).toBe(1);
    expect(stepSeat(0, 1, 0.016, { reduced: true })).toBe(1);
    expect(stepSeat(1, 0, 0.016, { reduced: true })).toBe(0);
  });

  it('at rest is the picture as it is: outside or in the seat, the light whole, no blur, the head settled', () => {
    expect(seatLook(0, 0)).toEqual({ inside: false, light: 1, rush: 0, settle: 0 });
    expect(seatLook(1, 1)).toEqual({ inside: true, light: 1, rush: 0, settle: 0 });
    // (and the first frame of either way starts from that picture)
    expect(seatLook(0, 1)).toEqual({ inside: false, light: 1, rush: 0, settle: 0 });
    expect(seatLook(1, 0)).toEqual({ inside: true, light: 1, rush: 0, settle: 0 });
  });

  it('cuts once each way, the cockpit for the ship, under the least of the light', () => {
    for (const [want, cut, ks] of [
      [1, CUT_IN, steps(200)],
      [0, CUT_OUT, steps(200).reverse()],
    ]) {
      const looks = ks.map((k) => seatLook(k, want));
      const flips = looks.filter((l, i) => i > 0 && l.inside !== looks[i - 1].inside).length;
      expect(flips).toBe(1);
      const darkest = Math.min(...looks.map((l) => l.light));
      expect(darkest).toBeCloseTo(DIP, 2);
      expect(seatLook(cut, want).light).toBeCloseTo(DIP, 5);
      // (the frames on either side of the cut are dark too: a pop under it is not seen)
      expect(seatLook(cut - 0.03, want).light).toBeLessThan(0.2);
      expect(seatLook(cut + 0.03, want).light).toBeLessThan(0.2);
    }
    expect(DIP).toBeGreaterThan(0);
    expect(DIP).toBeLessThan(0.15);
  });

  it('goes in at the cut and comes out before it: out, the pull back is seen from outside', () => {
    expect(seatLook(CUT_IN - 0.01, 1).inside).toBe(false);
    expect(seatLook(CUT_IN, 1).inside).toBe(true);
    expect(seatLook(CUT_OUT + 0.01, 0).inside).toBe(true);
    expect(seatLook(CUT_OUT, 0).inside).toBe(false);
    expect(1 - CUT_OUT).toBeLessThan(CUT_IN); // (out, the cut comes sooner)
  });

  it('dims and clears smoothly: no step in the light bigger than a frame can hide', () => {
    for (const want of [0, 1]) {
      const ks = steps(Math.round((want ? SEAT_IN_MS : SEAT_OUT_MS) / (1000 / 60)));
      for (let i = 1; i < ks.length; i++) {
        const a = seatLook(ks[i - 1], want);
        const b = seatLook(ks[i], want);
        expect(Math.abs(a.light - b.light)).toBeLessThan(0.3);
        expect(a.light).toBeGreaterThanOrEqual(DIP - 1e-9);
        expect(a.light).toBeLessThanOrEqual(1);
        expect(a.rush).toBeGreaterThanOrEqual(0);
        expect(a.rush).toBeLessThanOrEqual(1);
      }
    }
  });

  it('blurs outward most at the cut, each way', () => {
    expect(seatLook(CUT_IN, 1).rush).toBeGreaterThan(0.5);
    expect(seatLook(CUT_OUT, 0).rush).toBeGreaterThan(0.3);
    expect(seatLook(CUT_IN, 1).rush).toBeGreaterThan(seatLook(CUT_IN - 0.3, 1).rush);
    expect(seatLook(CUT_IN, 1).rush).toBeGreaterThan(seatLook(CUT_IN + 0.3, 1).rush);
  });

  it('sits you down: the head starts off its rest as the cockpit comes in and settles by the end, and only going in', () => {
    expect(seatLook(CUT_IN, 1).settle).toBe(1);
    const after = steps(40).map((s) => seatLook(CUT_IN + (1 - CUT_IN) * s, 1).settle);
    for (let i = 1; i < after.length; i++) expect(after[i]).toBeLessThanOrEqual(after[i - 1]);
    expect(after.at(-1)).toBe(0);
    expect(seatLook(CUT_IN - 0.01, 1).settle).toBe(0);
    for (const k of steps(20)) expect(seatLook(k, 0).settle).toBe(0);
  });

  it('carries the camera nearly all the way in by the cut, and well out of the hull by the cut on the way back', () => {
    expect(seatTravel(0, 'cockpit')).toBe(0);
    expect(seatTravel(1, 'cockpit')).toBe(1);
    expect(seatTravel(0, 'chase')).toBe(0);
    expect(seatTravel(1, 'chase')).toBe(1);
    expect(seatTravel(CUT_IN, 'cockpit')).toBeGreaterThan(0.85);
    expect(seatTravel(1 - CUT_OUT, 'chase')).toBeGreaterThan(0.5);
    // (it gathers speed going in, not a lurch off the mark; and never goes back on itself)
    expect(seatTravel(0.1, 'cockpit')).toBeLessThan(0.05);
    for (const to of ['cockpit', 'chase']) {
      const ps = steps(60).map((t) => seatTravel(t, to));
      for (let i = 1; i < ps.length; i++) expect(ps[i]).toBeGreaterThanOrEqual(ps[i - 1]);
    }
  });

  it('waits for a cockpit still being built before going in, but not for long', () => {
    expect(boardNow({ ready: true, waitedMs: 0 })).toBe(true);
    expect(boardNow({ ready: false, waitedMs: 0 })).toBe(false);
    expect(boardNow({ ready: false, waitedMs: BOARD_WAIT_MS - 1 })).toBe(false);
    expect(boardNow({ ready: false, waitedMs: BOARD_WAIT_MS })).toBe(true);
    expect(boardNow({ ready: false, waitedMs: 0, reduced: true })).toBe(true);
    expect(BOARD_WAIT_MS).toBeLessThanOrEqual(2000);
  });

  it('blinks a late cockpit in: the light down, the cockpit there at the darkest, the light back', () => {
    expect(blinkLook(0)).toEqual({ shown: false, light: 1 });
    expect(blinkLook(1)).toEqual({ shown: true, light: 1 });
    expect(blinkLook(0.5).shown).toBe(true);
    expect(blinkLook(0.49).shown).toBe(false);
    expect(blinkLook(0.5).light).toBeCloseTo(DIP, 5);
    let b = 0;
    let t = 0;
    while (b < 1 && t < 5) {
      b = stepBlink(b, 1 / 60);
      t += 1 / 60;
    }
    expect(t * 1000).toBeCloseTo(BLINK_MS, -2);
    expect(stepBlink(0, 0.016, { reduced: true })).toBe(1);
    expect(stepBlink(0.99, 1)).toBe(1);
  });

  it('leans in on the ship from the frame V is pressed, and back to exactly none after', () => {
    // (the first frame of a wait already moves the camera)
    expect(stepLean(0, true, 1 / 60)).toBeGreaterThan(0.02);
    let lean = 0;
    for (let i = 0; i < 90; i++) lean = stepLean(lean, true, 1 / 60); // the longest wait
    expect(lean).toBeGreaterThan(0.9);
    expect(lean).toBeLessThanOrEqual(1);
    // (the same at any frame rate)
    let slow = 0;
    for (let i = 0; i < 45; i++) slow = stepLean(slow, true, 1 / 30);
    expect(slow).toBeCloseTo(lean, 5);
    // back out, and the loop let rest: 0 itself, not a tail toward it
    for (let i = 0; i < 120; i++) lean = stepLean(lean, false, 1 / 60);
    expect(lean).toBe(0);
    expect(stepLean(0.6, true, 0.016, { reduced: true })).toBe(0);
    // (a lean, not a move: the ship stays the chase camera's subject)
    expect(SEAT_LEAN).toBeLessThan(0.3);
  });
});

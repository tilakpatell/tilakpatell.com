import { afterEach, describe, expect, it, vi } from 'vitest';
import { DARK_COVER, HITCH, HOLD_AT, OPAQUE_LEAD, SETTLE_AT, STALL, T, atPeak, clampStart, ride, coveredAt, darkAt, flashAt, opaqueAt, handJump, holdJump, holdStart, handJumpTill, jumpCover, jumpHeld, jumpHides, jumpStarted, letHandedGo, onJumpCover, onJumpStart, SETTLE, setJumpCover, streaksIn, swirlOn, FLASH_STOPS, exposureGain, exposureFilter, starOf } from './timeline';

describe('a jump held in its tunnel', () => {
  afterEach(() => vi.useRealTimers());

  it('is held while anyone holds it, and only then', () => {
    expect(jumpHeld()).toBe(false);
    const a = holdJump();
    const b = holdJump();
    expect(jumpHeld()).toBe(true);
    a();
    a(); // (letting go twice is letting go once)
    expect(jumpHeld()).toBe(true);
    b();
    expect(jumpHeld()).toBe(false);
  });

  it('lets go on its own if it is never let go, so the screen is never stuck', () => {
    vi.useFakeTimers();
    holdJump(5000);
    expect(jumpHeld()).toBe(true);
    vi.advanceTimersByTime(5001);
    expect(jumpHeld()).toBe(false);
  });

  it('holds the clock in the tunnel, after the flash, and lets it run on once let go', () => {
    expect(HOLD_AT).toBeGreaterThan(T.flash);
    expect(HOLD_AT).toBeLessThan(T.tunnel);
    // A rendered encounter holds its own overlay independently of a page's loading hold.
    expect(5000 - holdStart(5000, 1000, true)).toBe(HOLD_AT);
    expect(jumpHeld()).toBe(false);
    expect(holdStart(5000, 1000)).toBe(1000);
    const release = holdJump();
    // held: before the hold point, the clock runs; past it, it stays there
    expect(holdStart(1000 + HOLD_AT - 10, 1000)).toBe(1000);
    expect(5000 - holdStart(5000, 1000)).toBe(HOLD_AT);
    release();
    expect(holdStart(5000, 1000)).toBe(1000);
  });
});

describe('a jump held from one page to the next', () => {
  afterEach(() => {
    letHandedGo();
    vi.useRealTimers();
  });

  it('holds the tunnel until the page it was handed to lets it go', () => {
    handJump();
    expect(jumpHeld()).toBe(true);
    expect(5000 - holdStart(5000, 1000)).toBe(HOLD_AT);
    letHandedGo();
    expect(jumpHeld()).toBe(false);
    expect(holdStart(5000, 1000)).toBe(1000);
    letHandedGo(); // (again, or with none held: harmless)
    expect(jumpHeld()).toBe(false);
  });

  it('a second takes the place of the first, and leaves the jumps the galaxy holds alone', () => {
    const own = holdJump();
    handJump();
    handJump();
    letHandedGo();
    expect(jumpHeld()).toBe(true); // (the galaxy's own hold, still on)
    own();
    expect(jumpHeld()).toBe(false);
  });

  it('holds till the page it was handed to says it is ready, and no longer', () => {
    let tell = null;
    let listening = 0;
    const onReady = (fn) => {
      tell = fn;
      listening++;
      return () => listening--;
    };
    handJumpTill(onReady, 8000);
    expect(jumpHeld()).toBe(true);
    expect(listening).toBe(1);
    tell();
    expect(jumpHeld()).toBe(false);
    expect(listening).toBe(0);
  });

  it('lets go at once for a page ready already', () => {
    handJumpTill((fn) => (fn(), () => {}), 8000);
    expect(jumpHeld()).toBe(false);
  });

  it('gives up on a page that never says, and stops listening', () => {
    vi.useFakeTimers();
    let listening = 0;
    handJumpTill(() => (listening++, () => listening--), 8000);
    vi.advanceTimersByTime(7999);
    expect(jumpHeld()).toBe(true);
    vi.advanceTimersByTime(2);
    expect(jumpHeld()).toBe(false);
    expect(listening).toBe(0);
  });

  it('a page ready late lets go nothing of a jump handed on since', () => {
    let tell = null;
    handJumpTill((fn) => ((tell = fn), () => {}), 8000);
    handJump(8000); // (another page's, in its place)
    tell();
    expect(jumpHeld()).toBe(true);
  });

  it('lets go on its own if no page ever does', () => {
    vi.useFakeTimers();
    handJump(8000);
    vi.advanceTimersByTime(7999);
    expect(jumpHeld()).toBe(true);
    vi.advanceTimersByTime(2);
    expect(jumpHeld()).toBe(false);
  });
});

describe("a jump's first frame", () => {
  it('is heard by whoever listens, until they stop', () => {
    const fn = vi.fn();
    const off = onJumpStart(fn);
    jumpStarted();
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    jumpStarted();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('reaches every listener, even one that stops listening as it hears it', () => {
    const a = vi.fn();
    const offB = onJumpStart(() => offB());
    const offA = onJumpStart(a);
    jumpStarted();
    expect(a).toHaveBeenCalledTimes(1);
    offA();
  });
});

describe('a jump hiding the page', () => {
  it('is coming as it is asked for, hides from its flash till its way out, as App says, and is gone after', () => {
    expect(jumpCover()).toBe('none');
    setJumpCover('coming');
    expect([jumpCover(), jumpHides()]).toEqual(['coming', false]);
    setJumpCover('hides');
    expect([jumpCover(), jumpHides()]).toEqual(['hides', true]);
    setJumpCover('none');
    expect([jumpCover(), jumpHides()]).toEqual(['none', false]);
    setJumpCover('nonsense');
    expect(jumpCover()).toBe('none');
  });

  it('tells whoever listens of each change, once, until they stop', () => {
    const fn = vi.fn();
    const off = onJumpCover(fn);
    setJumpCover('coming');
    setJumpCover('coming');
    setJumpCover('hides');
    off();
    setJumpCover('none');
    expect(fn.mock.calls).toEqual([['coming'], ['hides']]);
  });
});

describe("a jump's clock, starved of frames", () => {
  it('runs on with frames on the beat', () => {
    expect(clampStart(1000, 5000, 5016)).toBe(1000);
    expect(clampStart(1000, 5000, 5050)).toBe(1000);
  });

  // (it used to move on 50 ms at most for any frame later than that, so
  // below 20 frames a second every jump played in slow motion, and its
  // sound, on the wall's clock, came apart from its flash: deliberately
  // changed to the stalls alone)
  it('keeps the wall’s time at an ordinary low frame rate, so its sound stays on its flash', () => {
    expect(clampStart(1000, 5000, 5100)).toBe(1000); // (10 a second)
    expect(clampStart(1000, 5000, 5000 + STALL)).toBe(1000);
  });

  it('moves on 50 ms for a stall (a frame over 250 ms late, where the pace stops judging too), so the jump pauses instead of skipping its middle', () => {
    expect(STALL).toBe(250);
    const start = clampStart(1000, 5000, 7000); // (two seconds without a frame)
    expect(7000 - start - (5000 - 1000)).toBe(50);
    expect(clampStart(1000, 5000, 5251)).toBe(1201);
    expect(clampStart(1000, 5000, 5300, 100)).toBe(1200);
  });
});

describe("a jump's clock, through a hitch", () => {
  // (frames `gaps` ms apart → how far the picture moved on each frame, and the lag left)
  const play = (gaps) => {
    let clock = null;
    const steps = [];
    for (const g of gaps) {
      const before = clock?.lag ?? 0;
      clock = ride(clock, g);
      steps.push(g - (clock.lag - before));
    }
    return { steps, lag: clock.lag };
  };

  it('leaves frames on the beat as they are', () => {
    const { steps, lag } = play(Array(60).fill(16.7));
    expect(lag).toBe(0);
    for (const s of steps) expect(s).toBeCloseTo(16.7, 6);
  });

  it('shows a hitch as a few frames, and pays the rest back over the frames after it, so it ends on the wall’s clock', () => {
    const gaps = [...Array(30).fill(16.7), 150, ...Array(30).fill(16.7)];
    const { steps, lag } = play(gaps);
    // (the hitch moves the picture on HITCH.over frames, not nine)
    expect(steps[30]).toBeCloseTo(16.7 * HITCH.over, 6);
    // (and no frame after it moves on more than HITCH.pay over its own)
    for (const s of steps.slice(31)) expect(s).toBeLessThanOrEqual(16.7 * (1 + HITCH.pay) + 1e-9);
    // (all of it paid back, well inside half a second)
    expect(lag).toBe(0);
    const total = steps.reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(gaps.reduce((a, b) => a + b, 0), 6);
    expect(play(gaps.slice(0, 45)).lag).toBe(0);
  });

  it('keeps the wall’s time at an even low frame rate, and leaves a stall to clampStart', () => {
    expect(play(Array(40).fill(100)).lag).toBe(0);
    expect(ride({ usual: 16.7, lag: 0 }, STALL + 1)).toEqual({ usual: 16.7, lag: 0 });
  });
});

describe("a jump's peak", () => {
  it('comes after its flash begins and before its tunnel ends, where a held jump waits', () => {
    expect(atPeak(T.jump + 19)).toBe(false);
    expect(atPeak(T.jump + 20)).toBe(true);
    expect(atPeak(HOLD_AT)).toBe(true);
    expect(atPeak(T.tunnel)).toBe(false); // (an intro skipped to its exit doesn't peak there)
  });

  it('is never stepped over by a clock that moves on whole frames up to a stall', () => {
    for (let t = 0; t < T.jump + 20; t += 7) {
      const next = t + STALL;
      if (next >= T.jump + 20) expect(atPeak(next)).toBe(true);
    }
  });
});

describe("a jump's tunnel swirl", () => {
  it('winds on through the tunnel, and only there', () => {
    expect(swirlOn(0, T.flash - 1, 0.1)).toBe(0);
    expect(swirlOn(0, T.flash, 0.1)).toBeCloseTo(0.09);
    expect(swirlOn(0.3, T.tunnel - 1, 0.1)).toBeCloseTo(0.39);
    expect(swirlOn(0.5, T.tunnel, 0.1)).toBe(0.5);
  });

  it('stops winding while the jump is held, so a held tunnel stops brightening, and goes on once let go', () => {
    const go = holdJump();
    expect(swirlOn(0.45, HOLD_AT, 0.1)).toBe(0.45);
    go();
    expect(swirlOn(0.45, HOLD_AT, 0.1)).toBeCloseTo(0.54);
  });
});

describe('how dark a jump is', () => {
  it('darkens without a step: no frame’s change more than a frame of the steepest ease', () => {
    let was = darkAt(0);
    for (let t = 1; t <= T.end; t++) {
      const now = darkAt(t);
      expect(Math.abs(now - was)).toBeLessThan(0.01);
      was = now;
    }
  });
  it('is clear through the drift so the departing scene stays visible while stars stretch, dims gently, then closes to full dark at the jump', () => {
    expect(darkAt(0)).toBe(0);
    expect(darkAt(T.drift)).toBe(0);
    expect(darkAt(T.jump - DARK_COVER)).toBeCloseTo(0.25, 9);
    expect(darkAt(T.jump)).toBe(1);
    expect(darkAt((T.flash + T.tunnel) / 2)).toBe(1);
    expect(darkAt(T.end)).toBe(0);
  });
});

describe('when the page is under the dark', () => {
  it('is from the final cover ease before the jump till the tunnel opens', () => {
    expect(coveredAt(0)).toBe(false);
    expect(coveredAt(T.drift)).toBe(false);
    expect(coveredAt(T.jump - DARK_COVER - 1)).toBe(false);
    expect(coveredAt(T.jump - DARK_COVER)).toBe(true);
    expect(coveredAt(T.jump)).toBe(true);
    expect(coveredAt(T.tunnel - 1)).toBe(true);
    expect(coveredAt(T.tunnel)).toBe(false);
    for (let t = T.jump - DARK_COVER; t < T.tunnel; t += 10) expect(darkAt(t)).toBeGreaterThanOrEqual(0.25);
  });
});

describe('when the dark hides the page whole', () => {
  it('is from the jump till OPAQUE_LEAD before the tunnel opens, and the dark is total all through it', () => {
    expect(OPAQUE_LEAD).toBe(100);
    expect(opaqueAt(T.jump - 1)).toBe(false);
    expect(opaqueAt(T.jump)).toBe(true);
    expect(opaqueAt(T.tunnel - OPAQUE_LEAD - 1)).toBe(true);
    expect(opaqueAt(T.tunnel - OPAQUE_LEAD)).toBe(false);
    expect(opaqueAt(T.tunnel)).toBe(false);
    for (let t = T.jump; t < T.tunnel - OPAQUE_LEAD; t += 5) expect(darkAt(t)).toBe(1);
  });
  it('holds whole while the jump is held in its tunnel, and lifts before the tunnel opens', () => {
    // (held, the clock stays at HOLD_AT: inside the whole dark)
    expect(opaqueAt(HOLD_AT)).toBe(true);
    // (a world at 30 a second, under its slower beat, draws twice before the tunnel opens)
    expect(OPAQUE_LEAD).toBeGreaterThanOrEqual(2 * (1000 / 30) - 1);
  });
  it('is never whole where it isn’t covered', () => {
    for (let t = 0; t < T.end; t += 5) if (opaqueAt(t)) expect(coveredAt(t)).toBe(true);
  });
});

describe('a jump joined at its flash', () => {
  it('joins a breath before the flash, and comes up from clear rather than going black in a frame', async () => {
    const { JOIN, JOIN_FADE, joinFade, flashAt } = await import('./timeline');
    expect(JOIN).toBeLessThan(T.jump);
    expect(JOIN).toBeGreaterThan(T.drift);
    expect(flashAt(JOIN)).toBe(0); // (the flash rises after it joins)
    expect(joinFade(JOIN, JOIN)).toBe(0);
    expect(joinFade(JOIN + JOIN_FADE / 2, JOIN)).toBeCloseTo(0.5, 9);
    expect(joinFade(JOIN + JOIN_FADE, JOIN)).toBe(1);
    // the flash is well up by the time the dark is all there
    expect(flashAt(JOIN + JOIN_FADE)).toBeGreaterThan(0.3);
    // a jump from the start is as it was
    expect(joinFade(0, 0)).toBe(1);
  });
});

describe('a jump held for its length', () => {
  it('holds from the start to the hold point, then for the seconds asked', async () => {
    const { JOIN, holdFor } = await import('./timeline');
    expect(holdFor(0)).toBe(0);
    expect(holdFor(-1, JOIN)).toBe(0);
    expect(holdFor(2, 0)).toBe(HOLD_AT + 2000);
    expect(holdFor(2, JOIN)).toBe(HOLD_AT - JOIN + 2000);
    expect(holdFor(1, 5000)).toBe(1000);
  });
});

describe('a jump’s tunnel clearing', () => {
  it('clears at the tunnel’s end from where it joined, later by its length, and a held one from the hold point', async () => {
    const { JOIN, clearAfter } = await import('./timeline');
    expect(clearAfter(0)).toBeCloseTo(T.tunnel / 1000, 9);
    expect(clearAfter(2, JOIN)).toBeCloseTo((T.tunnel - JOIN) / 1000 + 2, 9);
    expect(clearAfter(Number.NaN, JOIN)).toBeCloseTo((T.tunnel - JOIN) / 1000, 9);
    expect(clearAfter(0, HOLD_AT)).toBeCloseTo((T.tunnel - HOLD_AT) / 1000, 9);
    expect(clearAfter(0, T.end)).toBe(0);
  });
});

describe('how far the page holding the tunnel has got', () => {
  afterEach(() => letHandedGo());

  it('is none till the page says, then what it says, kept within 0…1', async () => {
    const { heldProgress, setHeldProgress } = await import('./timeline');
    expect(heldProgress()).toBeNull();
    setHeldProgress(0.4);
    expect(heldProgress()).toBe(0.4);
    setHeldProgress(1.3);
    expect(heldProgress()).toBe(1);
    setHeldProgress(-2);
    expect(heldProgress()).toBe(0);
    setHeldProgress(Number.NaN);
    expect(heldProgress()).toBeNull();
    setHeldProgress('half');
    expect(heldProgress()).toBeNull();
  });

  it('goes with the hold the page was handed, and a new hold starts from none', async () => {
    const { heldProgress, setHeldProgress } = await import('./timeline');
    handJump();
    setHeldProgress(0.7);
    letHandedGo();
    expect(heldProgress()).toBeNull();
    setHeldProgress(0.2); // (left by a page that went without letting go)
    handJump();
    expect(heldProgress()).toBeNull();
  });

  it('shows only once the tunnel has been held past four seconds', async () => {
    const { PROGRESS_AFTER, progressShown } = await import('./timeline');
    expect(PROGRESS_AFTER).toBe(4000);
    expect(progressShown(0)).toBe(false);
    expect(progressShown(4000)).toBe(false);
    expect(progressShown(4001)).toBe(true);
  });
});

describe('a ride through the tunnel', () => {
  it('holds it its own 2.2 s past its join, from the start or joined at the flash', async () => {
    const { JOIN, RIDE, holdFor } = await import('./timeline');
    expect(RIDE).toBe(2.2);
    expect(holdFor(RIDE, JOIN)).toBe(HOLD_AT - JOIN + 2200);
    expect(holdFor(RIDE, 0)).toBe(HOLD_AT + 2200);
  });

  it('lasts the longer of its own hold and a page’s', () => {
    vi.useFakeTimers();
    const ride = holdJump(3000);
    handJump(8000);
    vi.advanceTimersByTime(3001);
    expect(jumpHeld()).toBe(true); // (the page’s, still on)
    letHandedGo();
    expect(jumpHeld()).toBe(false);
    const again = holdJump(3000);
    handJump(1000);
    vi.advanceTimersByTime(1001);
    expect(jumpHeld()).toBe(true); // (the ride’s, still on)
    vi.advanceTimersByTime(2000);
    expect(jumpHeld()).toBe(false);
    ride();
    again();
    vi.useRealTimers();
  });
});

describe('the streaks giving way to the tunnel', () => {
  it('shows them whole through the jump’s stretch, then eases them down to a few once inside', () => {
    expect(streaksIn(0)).toBe(1);
    expect(streaksIn(SETTLE.from)).toBe(1);
    expect(streaksIn((SETTLE.from + SETTLE.to) / 2)).toBeLessThan(1);
    expect(streaksIn((SETTLE.from + SETTLE.to) / 2)).toBeGreaterThan(SETTLE.left);
    expect(streaksIn(SETTLE.to)).toBeCloseTo(SETTLE.left, 6);
    expect(streaksIn(60)).toBeCloseTo(SETTLE.left, 6); // (held in the tunnel a minute: none, the owner’s “white lines”)
    let last = 1;
    for (let s = 0; s <= 3; s += 0.05) {
      expect(streaksIn(s)).toBeLessThanOrEqual(last + 1e-9);
      last = streaksIn(s);
    }
  });

  it('starts settling right after peak flash and melts streaks to zero by 1380–1420 ms', () => {
    expect(SETTLE_AT).toBe(T.jump + 30);
    expect(SETTLE.to - SETTLE.from).toBeCloseTo(0.16, 6);
    const doneAt = SETTLE_AT + SETTLE.to * 1000;
    expect(doneAt).toBeGreaterThanOrEqual(1380);
    expect(doneAt).toBeLessThanOrEqual(1420);
    const inside = (T.tunnel - T.flash) / 1000;
    expect(streaksIn(0.06)).toBe(1); // (whole under peak flash: the change is hidden there)
    expect(streaksIn(inside * 0.4)).toBeLessThan(0.5);
    expect(streaksIn(inside * 0.6)).toBeLessThan(0.1);
  });
});

describe('the flash: the exposure blowing out and coming back', () => {
  it('is no change at none and FLASH_STOPS stops at its height, rising all the way', () => {
    expect(exposureGain(0)).toBe(0);
    expect(exposureGain(1)).toBeCloseTo(2 ** FLASH_STOPS - 1, 9);
    expect(exposureGain(2)).toBe(exposureGain(1)); // (held to its height)
    expect(exposureGain(-1)).toBe(0);
    let last = -1;
    for (let f = 0; f <= 1; f += 0.05) {
      expect(exposureGain(f)).toBeGreaterThan(last);
      last = exposureGain(f);
    }
    // a stop each fifth of the way: half way is half the stops, not half the light
    expect(exposureGain(0.5) + 1).toBeCloseTo(2 ** (FLASH_STOPS / 2), 9);
  });

  it('peaks briefly at T.jump + 20 with <= 50 ms above half-power (<= 3 frames at 60 fps)', () => {
    expect(FLASH_STOPS).toBe(3.2);
    expect(flashAt(T.jump - 50)).toBe(0);
    expect(flashAt(T.jump + 20)).toBe(1);
    expect(flashAt(T.flash + 20)).toBe(0);
    let aboveHalfMs = 0;
    for (let t = T.jump - 60; t <= T.flash + 60; t++) {
      if (flashAt(t) > 0.5) aboveHalfMs++;
    }
    expect(aboveHalfMs).toBeLessThanOrEqual(50);
  });

  it('says the same exposure to the page behind the overlay, and nothing once it is over', () => {
    expect(exposureFilter(0)).toBe('');
    expect(exposureFilter(0.001)).toBe(''); // (no filter for what no eye can see)
    expect(exposureFilter(1)).toBe(`brightness(${(2 ** FLASH_STOPS).toFixed(2)})`);
    expect(exposureFilter(0.5)).toBe(`brightness(${(exposureGain(0.5) + 1).toFixed(2)})`);
  });
});

describe('the jump’s stars: as the sky has them', () => {
  const field = Array.from({ length: 4000 }, (_, i) => starOf((i + 0.5) / 4000));
  it('are faint by the many and bright by the few', () => {
    const bright = field.filter((s) => s.glow > 0.9).length;
    const faint = field.filter((s) => s.glow < 0.3).length;
    expect(bright).toBeLessThan(field.length * 0.3);
    expect(faint).toBeGreaterThan(bright);
    expect(Math.min(...field.map((s) => s.glow))).toBeGreaterThan(0);
  });
  it('are wider as they are brighter, never under the line a pixel draws', () => {
    for (let u = 0.01; u < 1; u += 0.05) {
      expect(starOf(u + 0.04).glow).toBeGreaterThan(starOf(u).glow);
      expect(starOf(u + 0.04).size).toBeGreaterThanOrEqual(starOf(u).size);
    }
    expect(starOf(0).size).toBeGreaterThan(0.4);
    expect(starOf(1).size).toBeLessThanOrEqual(1.5);
  });
});

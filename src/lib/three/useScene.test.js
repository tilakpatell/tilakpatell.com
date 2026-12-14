import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { onScreen, watchSeen } from './useScene';

// an IntersectionObserver that hands over what the test says, when it says
function rig(rect) {
  const box = { rect, getBoundingClientRect: () => box.rect };
  const observers = [];
  class IO {
    constructor(cb) {
      this.cb = cb;
      this.watched = new Set();
      this.observed = 0;
      observers.push(this);
    }
    observe(el) {
      this.watched.add(el);
      this.observed += 1;
    }
    unobserve(el) {
      this.watched.delete(el);
    }
    disconnect() {
      this.watched.clear();
    }
    hand(isIntersecting) {
      if (this.watched.has(box)) this.cb([{ isIntersecting, target: box }]);
    }
  }
  const seen = [];
  const stop = watchSeen(box, (on) => seen.push(on), IO);
  return { box, io: observers[0], seen, stop };
}

const ON = { top: 307, bottom: 585, left: 0, right: 530, width: 530, height: 278 };
const BELOW = { top: 1353, bottom: 1631, left: 0, right: 530, width: 530, height: 278 };

describe('onScreen', () => {
  it('is a box with some of it inside the window', () => {
    expect(onScreen(ON, 1280, 800)).toBe(true);
    expect(onScreen(BELOW, 1280, 800)).toBe(false);
    expect(onScreen({ ...ON, top: -300, bottom: -22 }, 1280, 800)).toBe(false);
    expect(onScreen({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }, 1280, 800)).toBe(false); // (not laid out)
  });
});

describe('watchSeen', () => {
  beforeAll(() => vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 800 }));
  afterAll(() => vi.unstubAllGlobals());

  it('says what the observer says', () => {
    const { io, seen, box } = rig(BELOW);
    io.hand(false);
    box.rect = ON;
    io.hand(true);
    box.rect = BELOW;
    io.hand(false);
    expect(seen).toEqual([false, true, false]);
  });

  it('looks again at a stale "off screen" for a box that is on screen as it comes', () => {
    // (the way back to a page: the entry worked out before the scroll was put back, handed over after)
    const { io, seen } = rig(ON);
    io.hand(false);
    expect(seen).toEqual([]); // not taken
    expect(io.observed).toBe(2); // observed again: its first entry is worked out anew
    io.hand(true);
    expect(seen).toEqual([true]);
  });

  it('looks again once, not in a loop, when the observer still says off screen', () => {
    // (a box the rect calls on screen and the observer doesn't: clipped by a scrolling box)
    const { io, seen } = rig(ON);
    io.hand(false);
    io.hand(false);
    io.hand(false);
    expect(io.observed).toBe(2);
    expect(seen).toEqual([false, false]);
    // seen once more, it may look again the next time it goes
    io.hand(true);
    io.hand(false);
    expect(io.observed).toBe(3);
  });

  it('stops', () => {
    const { io, seen, stop } = rig(BELOW);
    stop();
    io.hand(true);
    expect(seen).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { COVER, FOOT, HULL, WEIGHT, footAt, hullSize, landingSpot } from './landingSpot.js';

const VIEW = { w: 1440, h: 900 };
const box = (left, top, right, bottom, weight = WEIGHT.text) => ({ left, top, right, bottom, weight });
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// Home at 1440 by 900, as the browser lays it out: the nav, the name’s two lines, the
// paragraph under it, the buttons and the portrait in the right column.
const HOME = {
  title: { left: 186, top: 200, right: 578, bottom: 430 },
  blocked: [
    box(178, 16, 1310, 72, WEIGHT.control),
    box(186, 200, 548, 305),
    box(190, 325, 578, 430),
    box(184, 480, 745, 575),
    box(184, 602, 812, 642),
    box(184, 678, 370, 728, WEIGHT.control),
    box(382, 678, 516, 728, WEIGHT.control),
    box(962, 256, 1304, 684, WEIGHT.media),
  ],
};

describe('the hull’s size on a page', () => {
  it('is a share of the screen’s width, held between its least and its most', () => {
    expect(hullSize(1440)).toBeCloseTo(1440 * HULL.share);
    expect(hullSize(320)).toBe(HULL.least);
    expect(hullSize(3840)).toBe(HULL.most);
  });

  it('is well under the 445 px it used to reach, on every screen', () => {
    for (let w = 300; w <= 4000; w += 50) {
      expect(hullSize(w)).toBeGreaterThanOrEqual(HULL.least);
      expect(hullSize(w)).toBeLessThanOrEqual(HULL.most);
    }
    expect(HULL.most).toBeLessThan(300);
  });

  it('reads a width that is no number as the least', () => {
    expect(hullSize(NaN)).toBe(HULL.least);
    expect(hullSize(undefined)).toBe(HULL.least);
  });
});

describe('where the ship comes down on a page', () => {
  it('lands beside the title, on its last line, when that ground is clear', () => {
    const size = hullSize(VIEW.w);
    const spot = landingSpot({ view: VIEW, size, ...HOME });
    const foot = footAt(spot, size);
    expect(foot.left).toBeGreaterThan(HOME.title.right);
    expect(foot.bottom).toBeCloseTo(HOME.title.bottom, 5);
    for (const b of HOME.blocked) expect(overlaps(foot, b), JSON.stringify(b)).toBe(false);
  });

  it('never comes down on the portrait, however wide the screen', () => {
    for (const w of [1024, 1180, 1280, 1440, 1680, 1920]) {
      const k = w / 1440;
      const scale = (r) => ({ ...r, left: r.left * k, right: r.right * k });
      const size = hullSize(w);
      const blocked = HOME.blocked.map(scale);
      const foot = footAt(landingSpot({ view: { w, h: 900 }, size, title: scale(HOME.title), blocked }), size);
      expect(overlaps(foot, blocked.at(-1)), `at ${w}`).toBe(false);
    }
  });

  it('goes to the nearest clear ground when the place beside the title is taken', () => {
    const size = hullSize(VIEW.w);
    const taken = box(600, 180, 940, 460, WEIGHT.media);
    const blocked = [...HOME.blocked, taken];
    const foot = footAt(landingSpot({ view: VIEW, size, title: HOME.title, blocked }), size);
    for (const b of blocked) expect(overlaps(foot, b), JSON.stringify(b)).toBe(false);
  });

  it('keeps the whole footprint on the screen', () => {
    for (const title of [HOME.title, { left: 1300, top: 820, right: 1430, bottom: 890 }, { left: 0, top: -400, right: 300, bottom: -300 }]) {
      const size = hullSize(VIEW.w);
      const foot = footAt(landingSpot({ view: VIEW, size, title, blocked: [] }), size);
      expect(foot.left).toBeGreaterThanOrEqual(0);
      expect(foot.top).toBeGreaterThanOrEqual(0);
      expect(foot.right).toBeLessThanOrEqual(VIEW.w);
      expect(foot.bottom).toBeLessThanOrEqual(VIEW.h);
    }
  });

  it('covers words before it covers a picture, on a page with no clear ground', () => {
    const size = hullSize(VIEW.w);
    const words = box(0, 0, 720, 900, WEIGHT.text);
    const picture = box(720, 0, 1440, 900, WEIGHT.media);
    const foot = footAt(landingSpot({ view: VIEW, size, title: { left: 800, top: 300, right: 1000, bottom: 400 }, blocked: [words, picture] }), size);
    expect(foot.right).toBeLessThanOrEqual(720);
  });

  it('covers decoration before words, and takes clear ground before either', () => {
    const size = hullSize(VIEW.w);
    const title = { left: 184, top: 185, right: 711, bottom: 293 };
    const decor = box(771, 100, 1360, 440, WEIGHT.decor);
    const words = box(0, 440, 1440, 900, WEIGHT.text);
    const onDecor = footAt(landingSpot({ view: VIEW, size, title, blocked: [decor, words, box(0, 0, 770, 440, WEIGHT.text)] }), size);
    expect(onDecor.left).toBeGreaterThanOrEqual(771 - 1);
    expect(onDecor.bottom).toBeLessThanOrEqual(440 + 1);
    const clear = footAt(landingSpot({ view: VIEW, size, title, blocked: [decor] }), size);
    expect(overlaps(clear, decor)).toBe(false);
    // (all of it covered costs more than the whole screen’s diagonal: proofs/Proofs/LandingSpot.lean’s decor_soft)
    expect(COVER * WEIGHT.decor).toBeGreaterThan(1);
  });

  it('takes clear ground far off over ground a tenth covered beside the title', () => {
    // (COVER times a share covered outweighs the whole screen’s diagonal once the share is over 1 / COVER)
    expect(COVER * 0.1).toBeGreaterThan(1);
  });

  it('is the middle of a screen smaller than the footprint', () => {
    const size = 400;
    const spot = landingSpot({ view: { w: 300, h: 200 }, size, title: { left: 0, top: 0, right: 100, bottom: 40 }, blocked: [] });
    const foot = footAt(spot, size);
    expect((foot.left + foot.right) / 2).toBeCloseTo(150);
    expect((foot.top + foot.bottom) / 2).toBeCloseTo(100);
  });

  it('holds the footprint about the point the scene is drawn from', () => {
    const foot = footAt({ x: 500, y: 400 }, 200);
    expect(foot).toEqual({ left: 500 - FOOT.left * 200, right: 500 + FOOT.right * 200, top: 400 - FOOT.up * 200, bottom: 400 + FOOT.down * 200 });
  });
});

import { describe, expect, it } from 'vitest';
import { BLASTS, blackbody, blastCard, blastFiles, blastFrame, blastKind, blastLight, blastScale, blastTake, darkSeconds, fireballRadius, sixWay, sparkAt, sparkPlan, tileOf } from './blastPlan';

const META = { name: 'vacuum-fighter-1', frames: 48, fps: 30, cols: 7, rows: 7, halfWidth: 1.6, top: 1.6, curve: { heat: Array.from({ length: 48 }, (_, i) => Math.max(0, 1 - i / 20)), temp: Array.from({ length: 48 }, (_, i) => Math.max(0, 1 - i / 30)) } };

describe('blastPlan', () => {
  it('names a size of blast by how big it is', () => {
    expect(blastKind(0.3)).toBe('fighter');
    expect(blastKind(1.5)).toBe('freighter');
    expect(blastKind(6)).toBe('section');
  });

  it('picks one of the library’s takes, and the nearest size it has', () => {
    const lib = { vacuum: { fighter: [1, 2, 3] } };
    expect(blastTake(lib, 'vacuum', 'fighter', 0)).toBe('vacuum-fighter-1');
    expect(blastTake(lib, 'vacuum', 'fighter', 0.99)).toBe('vacuum-fighter-3');
    // (a size not baked yet plays the nearest one that is)
    expect(blastTake(lib, 'vacuum', 'section', 0.5)).toBe('vacuum-fighter-2');
    expect(blastTake(lib, 'air', 'fighter', 0.5)).toBe(null);
    expect(BLASTS.vacuum.fighter.length).toBeGreaterThan(0);
  });

  it('loads the big atlases on Ultra and High, the small ones below: the same picture, lighter', () => {
    const ultra = blastFiles('vacuum-fighter-1', 'ultra');
    const low = blastFiles('vacuum-fighter-1', 'low');
    expect(ultra.pos).toMatch(/vacuum-fighter-1-pos-384\.webp$/);
    expect(low.pos).toMatch(/vacuum-fighter-1-pos-192\.webp$/);
    expect(low.meta).toBe(ultra.meta);
    expect(Object.keys(ultra).sort()).toEqual(['meta', 'mv', 'neg', 'pos']);
  });

  it('plays its frames at the bake’s rate, blending between two, and ends on the last', () => {
    expect(blastFrame(META, 0)).toEqual({ a: 0, b: 1, k: 0, done: false });
    const f = blastFrame(META, 0.5 / 30);
    expect([f.a, f.b, f.k]).toEqual([0, 1, 0.5]);
    expect(blastFrame(META, 1, 2).a).toBe(46); // (twice as fast: 60 frames in, held on its last pair)
    expect(blastFrame(META, 47 / 30).done).toBe(true);
    expect(blastFrame(META, 10).a).toBe(46);
  });

  it('finds a frame’s tile in the atlas, its rows running down', () => {
    expect(tileOf(META, 0)).toEqual([0, 0]);
    expect(tileOf(META, 8)).toEqual([1, 1]);
    expect(tileOf(META, 47)).toEqual([5, 6]);
  });

  it('splits a light into the six ways the bake was lit, turned with the card', () => {
    const up = sixWay([0, 1, 0], 0);
    expect(up.pos).toEqual([0, 1, 0]);
    expect(up.neg).toEqual([0, 0, 0]);
    const right = sixWay([1, 0, 0], 0);
    expect(right.pos[0]).toBe(1);
    // a card turned a quarter turn: what lights the screen's right lights the bake's -y side
    const turned = sixWay([1, 0, 0], Math.PI / 2);
    expect(turned.neg[1]).toBeCloseTo(1, 6);
    expect(turned.pos[0]).toBeCloseTo(0, 6);
    // from behind the blast: its far side
    expect(sixWay([0, 0, -1], 0).neg[2]).toBe(1);
  });

  it('colours its fire as a blackbody does: red, orange, yellow, toward white', () => {
    const cold = blackbody(0.25);
    const warm = blackbody(0.6);
    const hot = blackbody(1);
    expect(cold[0]).toBe(1);
    expect(cold[1]).toBeLessThan(warm[1]);
    expect(warm[1]).toBeLessThan(hot[1]);
    expect(hot[2]).toBeGreaterThan(cold[2]);
    expect(blackbody(0)).toEqual(blackbody(-1));
  });

  it('lights what is near it from its baked heat, fading as it cools', () => {
    const early = blastLight(META, 0);
    const late = blastLight(META, 30 / 30);
    expect(early.strength).toBeGreaterThan(1.7); // (over the bloom's line: a light, not a drawing of one)
    expect(late.strength).toBe(0);
    expect(early.colour[1]).toBeGreaterThan(blastLight(META, 15 / 30).colour[1]);
  });

  it('flashes as it goes up, before its fire has grown: the light is brightest in its first instant', () => {
    const rising = { ...META, curve: { heat: Array.from({ length: 48 }, (_, i) => Math.min(1, i / 7) * Math.max(0, 1 - (i - 7) / 20)), temp: META.curve.temp } };
    const flash = blastLight(rising, 0).strength;
    expect(flash).toBeGreaterThan(blastLight(rising, 7 / 30).strength);
    // (gone in a tenth of a second, leaving the fire's own light)
    expect(blastLight(rising, 0.15).strength).toBeCloseTo(4 * blastLight(rising, 0.15).heat, 1);
    expect(blastLight(rising, 0).colour[2]).toBeGreaterThan(blastLight(rising, 0.3).colour[2]);
  });

  it('flings sparks straight out in vacuum, never slowing; in air they slow and fall', () => {
    const rand = (() => {
      let i = 0;
      return () => ((i += 0.618) % 1);
    })();
    const sparks = sparkPlan(0.4, 'vacuum', rand, 30);
    expect(sparks).toHaveLength(30);
    const s = sparks[0];
    const at = [0, 0, 0];
    const p1 = sparkAt(s, at, 0.5, 'vacuum');
    const p2 = sparkAt(s, at, 1.0, 'vacuum');
    // (as far again in the second half second as the first)
    expect(Math.hypot(...p2.head) / Math.hypot(...p1.head)).toBeCloseTo(2, 5);
    const a1 = sparkAt(s, at, 0.5, 'air');
    const a2 = sparkAt(s, at, 1.0, 'air');
    expect(Math.hypot(...a2.head) / Math.hypot(...a1.head)).toBeLessThan(1.9);
    // its streak is its shutter's worth of flight, and it cools
    expect(p1.heat).toBeGreaterThan(p2.heat);
    expect(Math.hypot(p1.head[0] - p1.tail[0], p1.head[1] - p1.tail[1], p1.head[2] - p1.tail[2])).toBeGreaterThan(0);
  });

  it('sizes the fireball from the dead ship’s length, in metres: the table on #3307', () => {
    expect(fireballRadius(7.24)).toBeCloseTo(11.4, 1); // a TIE
    expect(fireballRadius(90)).toBeCloseTo(90, 0); // a GR-75
    expect(fireballRadius(200)).toBeCloseTo(290, 0); // a Star Destroyer's section
    const x = fireballRadius(13.4); // an X-wing: between the rows, and growing with the ship
    expect(x).toBeGreaterThan(11.4);
    expect(x).toBeLessThan(90);
    expect(fireballRadius(3.62)).toBeCloseTo(5.7, 1); // (past the rows, in proportion)
    expect(fireballRadius(400)).toBeCloseTo(580, 0);
  });

  it('a bigger fireball lasts longer: the CCPS fireball law, about 1.8 s, 14.5 s and 26 s', () => {
    expect(darkSeconds(11.4)).toBeCloseTo(1.76, 1);
    expect(darkSeconds(90)).toBeCloseTo(14.2, 0); // (the law's two branches meet at 30 t, 14.0 s and 14.5 s)
    expect(darkSeconds(290)).toBeCloseTo(26, 0);
    for (const [a, b] of [[5, 11.4], [11.4, 90], [90, 290]]) expect(darkSeconds(b)).toBeGreaterThan(darkSeconds(a));
  });

  it('plays a take at the dead ship’s size and pace, from the size it was baked at', () => {
    const baked = { extentMetres: [36.5, 36.5, 36.5], radiusMetres: 11.4 };
    const tie = blastScale(baked, 7.24);
    expect(tie.half).toBeCloseTo(18.25, 1); // (the card's half width, in metres)
    expect(tie.rate).toBeCloseTo(1, 2);
    const gr75 = blastScale(baked, 90);
    expect(gr75.half).toBeCloseTo((18.25 * 90) / 11.4, 0);
    expect(gr75.rate).toBeCloseTo(darkSeconds(11.4) / darkSeconds(90), 3); // slower
    expect(blastScale({}, 7.24)).toBe(null); // (a take with no stated size: the old sizing)
  });

  it('sizes the card by the frames it blends, each frame’s tile framing only its own gas', () => {
    const meta = { frameMetres: [8, 12, 20, 20], extentMetres: [20, 20, 36] };
    const c = blastCard(meta, 1, 2);
    expect(c.half).toBe(10); // (as wide as the wider of the two)
    expect(c.sa).toBeCloseTo(20 / 12, 6); // (frame 1's tile is that much narrower than the card)
    expect(c.sb).toBe(1);
    expect(blastCard(meta, 0, 1, 2).half).toBe(12); // (at twice the size baked)
    expect(blastCard(meta, 9, 9)).toEqual({ half: 10, sa: 1, sb: 1 }); // (past the last frame: the last)
    // a take framed once for all its frames
    expect(blastCard({ extentMetres: [36.5, 36.5, 36.5] }, 3, 4, 1)).toEqual({ half: 18.25, sa: 1, sb: 1 });
    expect(blastScale({ extentMetres: [36.5, 36.5, 36.5], radiusMetres: 11.4 }, 90).s).toBeCloseTo(90 / 11.4, 2);
  });
});

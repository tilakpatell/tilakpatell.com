import { describe, expect, it } from 'vitest';
import { STAR_LUM, lumOf, starSeen, starStops, starTint } from '../../lib/space/starSky';
import { SYSTEMS, courseTo, distance, liftOf, systemById } from './systems';
import { allWilds } from './wilds';
import { SKY_STARS, aimStars, skyStarsOf, starLum } from './skyStars';

// the atlas as the galaxy's scene hands it over: the named, and every uncharted system
const ATLAS = [...SYSTEMS, ...allWilds()];
const BY_ID = new Map(ATLAS.map((o) => [o.id, o]));
// two skies: one out in the rim, one in the core where the systems crowd
const SKIES = ['tatooine', 'coruscant'].map((id) => ({ sys: systemById(id), sky: skyStarsOf(systemById(id), ATLAS) }));
// how far a system is, its height counted, and the light of it that arrives: its own light falling with the distance
const far = (sys, o) => Math.hypot(distance(sys, o), liftOf(o) - liftOf(sys));
const stopsOf = (sys, o) => starStops(starLum(o), Math.max(far(sys, o), 0.05) ** SKY_STARS.fall, SKY_STARS.light);
// the most any pair of numbers differs by, in two lists (one look for a whole sky, not one a star)
const worst = (got, want) => {
  let w = got.length === want.length ? 0 : Infinity;
  for (let i = 0; i < want.length; i++) w = Math.max(w, Math.abs(got[i] - want[i]));
  return w;
};
// a made-up system, for a sky of a few
const star = (id, pos, stars = ['G'], more = {}) => ({ id, pos, stars, suns: [{ color: '#ffffff', size: 1 }], ...more });
const HERE = { id: 'here', pos: [10, 10], suns: [] };

describe('a system’s light', () => {
  it('is its star’s class’s, and a binary’s both together', () => {
    expect(starLum({ stars: ['G'] })).toBe(STAR_LUM.G);
    expect(starLum({ stars: ['M', 'M'] })).toBeCloseTo(2 * STAR_LUM.M, 12);
    expect(starLum({ stars: ['O', 'K', 'M'] })).toBeCloseTo(STAR_LUM.O + STAR_LUM.K + STAR_LUM.M, 12);
    expect(starLum({ stars: ['G', 'M'] })).toBeGreaterThan(starLum({ stars: ['G'] }));
    // (the classes count, whatever its suns look like in its sky)
    expect(starLum({ stars: ['M'], suns: [{ size: 3 }] })).toBe(STAR_LUM.M);
  });

  it('is a named system’s by its suns’ sizes: a sun of size 1 is a sun like ours', () => {
    expect(starLum({ suns: [{ size: 1 }] })).toBe(lumOf('G'));
    expect(starLum({ suns: [{ size: 2 }] })).toBeCloseTo(4 * lumOf('G'), 12);
    expect(starLum({ suns: [{}] })).toBe(lumOf('G'));
    expect(starLum({ stars: [], suns: [{ size: 1 }, { size: 1 }] })).toBeCloseTo(2 * lumOf('G'), 12);
    const tatooine = systemById('tatooine');
    expect(tatooine.stars).toBeUndefined();
    expect(tatooine.suns).toHaveLength(2);
    expect(starLum(tatooine)).toBeCloseTo(lumOf('G', tatooine.suns[0].size) + lumOf('G', tatooine.suns[1].size), 12);
    // (and one with no sun said is still a sun like ours, not a dark place)
    expect(starLum({ suns: [] })).toBe(lumOf('G'));
    expect(starLum({})).toBe(lumOf('G'));
  });

  it('is some light for every system of the atlas', () => {
    for (const o of ATLAS) expect(starLum(o), o.id).toBeGreaterThan(0);
  });
});

describe('the stars of a system’s sky', () => {
  it('are the atlas’s other systems, each once, never the system itself', () => {
    for (const { sys, sky } of SKIES) {
      expect(sky.count, sys.id).toBeGreaterThan(1000); // (a sky of thousands)
      expect(sky.count).toBeLessThan(ATLAS.length);
      expect(sky.ids).toHaveLength(sky.count);
      expect([sky.dir.length, sky.stops.length, sky.tint.length, sky.seed.length, sky.seen.length]).toEqual([sky.count * 3, sky.count, sky.count * 3, sky.count, sky.count]);
      expect(new Set(sky.ids).size).toBe(sky.count);
      expect(sky.ids.every((id) => BY_ID.has(id))).toBe(true);
      expect(sky.ids).not.toContain(sys.id);
    }
  });

  it('puts each where it lies from the system', () => {
    for (const { sys, sky } of SKIES) {
      const want = new Float32Array(sky.count * 3);
      let off = 0;
      sky.ids.forEach((id, i) => {
        want.set(courseTo(sys, BY_ID.get(id)), i * 3);
        off = Math.max(off, Math.abs(Math.hypot(sky.dir[i * 3], sky.dir[i * 3 + 1], sky.dir[i * 3 + 2]) - 1));
      });
      expect(worst(sky.dir, want), sys.id).toBe(0);
      expect(off).toBeLessThan(1e-6);
    }
  });

  it('has the brightest first, each as bright as its own light makes it from this far', () => {
    for (const { sys, sky } of SKIES) {
      for (let i = 1; i < sky.count; i++) if (sky.stops[i] > sky.stops[i - 1]) expect.fail(`${sys.id}: star ${i} is brighter than the one before it`);
      expect(worst(sky.stops, sky.ids.map((id) => stopsOf(sys, BY_ID.get(id)))), sys.id).toBeLessThan(1e-5);
      expect(worst(sky.seen, Array.from(sky.stops, (s) => starSeen(s).bright))).toBeLessThan(1e-6);
    }
  });

  it('keeps none that would not show at all, and leaves out none that would', () => {
    for (const { sys, sky } of SKIES) {
      expect(Math.min(...sky.seen), sys.id).toBeGreaterThan(0);
      const kept = new Set(sky.ids);
      // (the far side of the galaxy, where it is too faint from here)
      for (const o of ATLAS) if (o.id !== sys.id && !kept.has(o.id)) expect(starSeen(stopsOf(sys, o)).bright, o.id).toBe(0);
    }
    // (a red dwarf a thousand squares off is no star at all, whatever is beside it)
    const sky = skyStarsOf(HERE, [star('lost', [10, 1010], ['M']), star('near', [11, 10]), star('gone', [1010, 10], ['M'])]);
    expect(sky.ids).toEqual(['near']);
    expect(sky.count).toBe(1);
    expect(skyStarsOf(HERE, [star('lost', [10, 1010], ['M'])], { most: 5 }).count).toBe(0);
  });

  it('gives each its star’s own colour, linear, its brightest channel 1', () => {
    for (const { sys, sky } of SKIES) {
      const want = new Float32Array(sky.count * 3);
      let low = Infinity;
      sky.ids.forEach((id, i) => {
        want.set(starTint(BY_ID.get(id).suns[0].color), i * 3);
        const rgb = sky.tint.subarray(i * 3, i * 3 + 3);
        if (Math.max(...rgb) !== 1) expect.fail(`${sys.id}: ${id}’s brightest channel is ${Math.max(...rgb)}`);
        low = Math.min(low, ...rgb);
      });
      expect(worst(sky.tint, want), sys.id).toBe(0);
      expect(low).toBeGreaterThanOrEqual(0);
    }
    // (and they are not all one colour)
    const [{ sky }] = SKIES;
    expect(new Set(sky.ids.map((_, i) => sky.tint.subarray(i * 3, i * 3 + 3).join())).size).toBeGreaterThan(3);
  });

  it('gives each a number of its own in 0…1, the same from anywhere, every time', () => {
    const [a, b] = SKIES.map(({ sky }) => new Map(sky.ids.map((id, i) => [id, sky.seed[i]])));
    for (const v of [...a.values(), ...b.values()]) if (!(v >= 0 && v < 1)) expect.fail(`a seed of ${v}`);
    let both = 0;
    for (const [id, v] of a) {
      if (!b.has(id)) continue;
      both += 1;
      if (b.get(id) !== v) expect.fail(`${id}: ${v} from Tatooine, ${b.get(id)} from Coruscant`);
    }
    expect(both).toBeGreaterThan(1000);
    expect(new Set(a.values()).size).toBeGreaterThan(a.size * 0.9);
    const { sys, sky } = SKIES[0];
    expect(Array.from(skyStarsOf(sys, ATLAS).seed)).toEqual(Array.from(sky.seed));
  });

  it('is the same sky every time, whatever order the atlas comes in', () => {
    const { sys, sky } = SKIES[0];
    const back = skyStarsOf(sys, [...ATLAS].reverse());
    expect(back.ids).toEqual(sky.ids);
    expect(worst(back.dir, sky.dir)).toBe(0);
    expect(worst(back.stops, sky.stops)).toBe(0);
  });

  it('holds no more than `most`, the brightest of them', () => {
    for (const { sys, sky } of SKIES) {
      const few = skyStarsOf(sys, ATLAS, { most: 300 });
      expect(few.count).toBe(300);
      expect(few.ids).toEqual(sky.ids.slice(0, 300));
      expect(Array.from(few.stops)).toEqual(Array.from(sky.stops.subarray(0, 300)));
      expect(few.dir).toHaveLength(900);
      // (room for more than there are: all that show, no more)
      expect(skyStarsOf(sys, ATLAS, { most: 12000 }).count).toBe(sky.count);
      expect(skyStarsOf(sys, ATLAS, { most: 2.9 }).count).toBe(2);
      for (const most of [0, -4]) expect(skyStarsOf(sys, ATLAS, { most }).count).toBe(0);
    }
  });

  it('leaves out the ones it is told to skip (the sky’s beacons), the rest as they were', () => {
    for (const { sys, sky } of SKIES) {
      // (the named, and a few of the brightest: the nearest uncharted are among a sky’s beacons)
      const skip = new Set([...SYSTEMS.map((o) => o.id), ...sky.ids.slice(0, 20)]);
      const rest = skyStarsOf(sys, ATLAS, { skip });
      expect(rest.ids.some((id) => skip.has(id))).toBe(false);
      expect(rest.ids).toEqual(sky.ids.filter((id) => !skip.has(id)));
      expect(rest.count).toBeLessThanOrEqual(sky.count - 20);
      const few = skyStarsOf(sys, ATLAS, { skip, most: 50 });
      expect(few.ids).toEqual(rest.ids.slice(0, 50));
    }
  });

  it('shows the nearer of two alike the brighter, and height is distance too', () => {
    const sky = skyStarsOf(HERE, [star('far', [14, 10]), star('near', [11, 10]), star('high', [11, 10], ['G'], { lift: 2 }), HERE]);
    expect(sky.ids).toEqual(['near', 'high', 'far']);
    const [near, high, away] = sky.stops;
    expect(near).toBeGreaterThan(high);
    expect(high).toBeGreaterThan(away);
    expect(sky.seen[0]).toBeGreaterThan(sky.seen[2]);
    // (four times as far is 8/3 of a stop: distance counts by SKY_STARS.fall, twice over, not by the square)
    expect(near - away).toBeCloseTo(2 * SKY_STARS.fall * Math.log2(4), 5);
    // (and above it, straight up)
    const up = skyStarsOf(HERE, [star('over', [10, 10], ['G'], { lift: 3 })]);
    expect(Array.from(up.dir)).toEqual([0, 1, 0]);
  });

  it('shows the brighter class the brighter from as far, and two suns brighter than one', () => {
    const sky = skyStarsOf(HERE, [star('dwarf', [12, 10], ['M']), star('giant', [10, 12], ['O']), star('pair', [8, 10], ['M', 'M'])]);
    expect(sky.ids).toEqual(['giant', 'pair', 'dwarf']);
    expect(sky.stops[0] - sky.stops[2]).toBeCloseTo(Math.log2(STAR_LUM.O / STAR_LUM.M), 5);
    expect(sky.stops[1] - sky.stops[2]).toBeCloseTo(1, 5);
    // (a blue giant a long way off still outshines a red dwarf next door)
    expect(skyStarsOf(HERE, [star('dwarf', [11, 10], ['M']), star('giant', [16, 10], ['O'])]).ids).toEqual(['giant', 'dwarf']);
  });

  it('draws a system with no sun said white, and one right on top of this one no brighter than a near one can be', () => {
    const sky = skyStarsOf(HERE, [{ id: 'bare', pos: [11, 10] }, star('on', [10, 10]), star('by', [10.05, 10])]);
    const at = Object.fromEntries(sky.ids.map((id, i) => [id, i]));
    expect(Array.from(sky.tint.subarray(at.bare * 3, at.bare * 3 + 3))).toEqual([1, 1, 1]);
    expect(Number.isFinite(sky.stops[at.on])).toBe(true);
    expect(sky.stops[at.on]).toBeCloseTo(sky.stops[at.by], 5);
    expect(skyStarsOf(HERE, []).count).toBe(0);
  });

  it('has a sky’s mix: many faint and few bright, each stop fainter holding more stars', () => {
    for (const { sys, sky } of SKIES) {
      const at = (k) => sky.stops.filter((s) => s >= k).length;
      // (under a tenth of them in the brighter half of the way from its faintest to its brightest, and the
      // middle one of them all in the faintest third of it: whatever the sky's exposure)
      const top = sky.stops[0];
      const low = sky.stops[sky.count - 1];
      expect(at((top + low) / 2), sys.id).toBeGreaterThan(0);
      expect(at((top + low) / 2), sys.id).toBeLessThan(sky.count / 10);
      expect(sky.stops[sky.count >> 1]).toBeLessThan(low + (top - low) / 3);
      for (let k = 6; k > 2; k--) expect(at(k - 1) - at(k), `${sys.id}: the stop under ${k}`).toBeGreaterThan(at(k) - at(k + 1));
    }
  });
});

describe('the stars the nose can be put on', () => {
  it('are the ones at least SKY_STARS.aim bright, in the sky’s order, each with its way', () => {
    expect(Object.isFrozen(SKY_STARS)).toBe(true);
    for (const { sys, sky } of SKIES) {
      const aims = aimStars(sky);
      const bright = sky.ids.filter((_, i) => sky.seen[i] >= SKY_STARS.aim);
      expect(aims.map((s) => s.id), sys.id).toEqual(bright);
      expect(aims.length).toBeGreaterThan(0);
      expect(aims.length).toBeLessThan(sky.count); // (the faintest are a sky, not a place to steer at)
      aims.forEach((s, i) => {
        if (s.id !== sky.ids[i] || s.seen !== sky.seen[i] || s.seen < SKY_STARS.aim) expect.fail(`${sys.id}: aim ${i} is not the sky’s star ${i}`);
        if (worst(s.dir, sky.dir.subarray(i * 3, i * 3 + 3)) !== 0 || Math.abs(Math.hypot(...s.dir) - 1) > 1e-6) expect.fail(`${sys.id}: ${s.id} is not where its star is`);
      });
    }
  });

  it('are none of a sky with nothing bright enough, or with nothing', () => {
    // (red dwarfs in a line, each a quarter farther than the last: the near ones can be steered at, the ones
    // past them are only seen, and the farthest are not there)
    const line = Array.from({ length: 32 }, (_, i) => star(`s${i}`, [10, 10 + 1.25 ** i], ['M']));
    const sky = skyStarsOf(HERE, line);
    const aims = aimStars(sky);
    expect(sky.ids).toEqual(line.slice(0, sky.count).map((o) => o.id));
    expect(aims.map((s) => s.id)).toEqual(line.slice(0, aims.length).map((o) => o.id));
    expect(aims.length).toBeGreaterThan(0);
    expect(sky.count).toBeGreaterThan(aims.length);
    expect(sky.count).toBeLessThan(line.length);
    expect(sky.seen[aims.length - 1]).toBeGreaterThanOrEqual(SKY_STARS.aim);
    expect(sky.seen[aims.length]).toBeLessThan(SKY_STARS.aim);
    expect(aims[0].dir).toEqual([0, 0, 1]);
    // (the seen-only ones alone: nothing to steer at)
    const faint = skyStarsOf(HERE, line.slice(aims.length));
    expect(faint.count).toBe(sky.count - aims.length);
    expect(aimStars(faint)).toEqual([]);
    expect(aimStars(skyStarsOf(HERE, []))).toEqual([]);
  });
});

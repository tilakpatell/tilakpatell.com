import { describe, expect, it } from 'vitest';
import { FULL, GLOWS, HOLES, HOLE_LIGHT, KEY, KEY_LEAP, LIGHTS, SPACE, STARS, WORLD_LIGHT, dayYaw, daySideApproach, holeLight, hueOf, keyEase, lightAt, litBy, shareOf, sunFor, weightOf, worldShare } from './lighting';
import { HOME_RADIUS, POSITIONS, SUN } from './layout';

const FLOOR = 0.9; // (the key's least: lighting.js's)
import { WONDERS } from './deep';
import { orbitOf } from '../../lib/space/milkyway';

const len = (a) => Math.hypot(...a);
const norm = (a) => a.map((v) => v / len(a));
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const close = (want) => ({ asymmetricMatch: (got) => got.every((v, i) => Math.abs(v - want[i]) < 1e-3), toString: () => `close to ${want}` });

describe('which star lights a point', () => {
  it('knows every star: the home sun, the suns out there, both Twins, the pulsar and the dwarf', () => {
    const ids = STARS.map((s) => s.id);
    for (const id of ['sun', 'ember', 'halcyon', 'twins', 'twins-2', 'lantern', 'graveyard']) expect(ids).toContain(id);
    expect(STARS.find((s) => s.id === 'sun').at).toEqual(SUN.at);
  });

  it('weighs a star by the square of its distance, cut softly past its reach', () => {
    const sun = STARS.find((s) => s.id === 'sun');
    // (from where the Sun is: Earth's orbit off, layout.js)
    const out = (d) => [SUN.at[0] + d, SUN.at[1], SUN.at[2]];
    expect(weightOf(sun, out(20000)) / weightOf(sun, out(40000))).toBeCloseTo(4, 3);
    expect(weightOf(sun, out(sun.reach * 1.5 + 1))).toBe(0);
    // (never more than at its own surface)
    expect(weightOf(sun, out(1))).toBeCloseTo(weightOf(sun, out(SUN.r)), 9);
  });

  it('the home sun lights the home system from where it is', () => {
    // (the key points from the Sun to the point: up the ecliptic's tilt from below, milkyway.js's eclipticToMap)
    const l = lightAt([200, 0, 0]);
    const way = [200 - SUN.at[0], -SUN.at[1], -SUN.at[2]];
    const len = Math.hypot(...way);
    expect(l.key.dir).toEqual(close(way.map((v) => v / len)));
    expect(l.key.strength).toBeCloseTo(2.35, 1);
  });

  it('Ember lights its own neighbourhood in its colour', () => {
    const ember = STARS.find((s) => s.id === 'ember');
    const l = lightAt([ember.at[0] + 300, ember.at[1], ember.at[2]]);
    expect(l.key.colour[0]).toBeGreaterThan(l.key.colour[2]); // orange
    expect(l.key.dir).toEqual(close([1, 0, 0]));
  });

  it('between stars the key turns over, never under the floor', () => {
    expect(lightAt([0, 0, -6000]).key.strength).toBeGreaterThanOrEqual(0.9);
    expect(lightAt([0, 0, 8800]).key.strength).toBeGreaterThanOrEqual(0.9);
  });

  it('has a fill opposite when there’s no second star, and a second star’s when there is', () => {
    const l = lightAt([200, 0, 0]);
    expect(dot(l.fill.dir, l.key.dir)).toBeLessThan(0.5);
    expect(l.ambient.length).toBe(3);
    const twins = STARS.filter((s) => s.id.startsWith('twins'));
    const mid = [0, 1, 2].map((i) => (twins[0].at[i] + twins[1].at[i]) / 2 + (i === 1 ? 400 : 0));
    const both = lightAt(mid);
    expect(['twins', 'twins-2']).toContain(both.key.id);
    expect(['twins', 'twins-2']).toContain(both.fill.id);
  });

  it('tints the ambient toward a nebula you’re in', () => {
    const plain = lightAt([200, 0, 0]).ambient;
    const veil = lightAt(WONDERS.find((w) => w.id === 'veil').at).ambient;
    expect(veil).not.toEqual(plain);
  });

  it('a planet’s sun is its own star: Middle-earth’s is Vesper, a station’s the home sun', () => {
    const d = sunFor('middleearth');
    const p = POSITIONS.middleearth;
    const vesper = STARS.find((x) => x.id === 'vesper').at;
    expect(dot(d, norm(vesper.map((v, i) => v - p[i])))).toBeCloseTo(1, 9);
    // (the Sun's own way from the station, wherever the Sun is: not the way to the middle of the ring)
    expect(dot(sunFor('home'), norm(SUN.at.map((v, i) => v - POSITIONS.home[i])))).toBeCloseTo(1, 9);
    // and every world has one, however far out
    for (const id of Object.keys(POSITIONS)) expect(len(sunFor(id))).toBeCloseTo(1, 6);
  });

  it('a nova is a star while it burns', () => {
    const l = lightAt([100, 0, 100], { nova: { at: [120, 0, 100], colour: '#ffffff', strength: 3 } });
    expect(l.key.dir).toEqual(close([-1, 0, 0]));
  });
});

describe('arriving on the day side', () => {
  it('turns the map so a world’s sun is behind the camera (which looks from +z)', () => {
    for (const s of [[1, 0, 0], [0, 0, -1], norm([-0.3, 0.2, 0.8]), sunFor('rickmorty'), sunFor('caribbean')]) {
      const y = dayYaw(s);
      // (three's turn about y: x' = x cos + z sin, z' = −x sin + z cos)
      const x = s[0] * Math.cos(y) + s[2] * Math.sin(y);
      const z = -s[0] * Math.sin(y) + s[2] * Math.cos(y);
      expect(x).toBeCloseTo(0, 9);
      expect(z).toBeGreaterThan(0);
    }
  });

  const at = [0, 0, 0];
  const sun = [1, 0, 0];
  it('from the night side, comes round to the edge of the day', () => {
    const p = daySideApproach(at, sun, 10, [-50, 0, 3]);
    expect(dot(norm(p), sun)).toBeGreaterThanOrEqual(-1e-9);
    expect(len(p)).toBeCloseTo(22, 6);
  });
  it('from the day side, keeps the way it came', () => {
    const p = daySideApproach(at, sun, 10, [30, 0, 40]);
    expect(norm(p)).toEqual(close(norm([30, 0, 40])));
  });
  it('straight from behind, still somewhere on the day side', () => {
    const p = daySideApproach(at, sun, 10, [-30, 0, 0]);
    expect(dot(norm(p), sun)).toBeGreaterThanOrEqual(-1e-9);
  });
});

describe('the worlds in their stars’ light', () => {
  // (the map scaled up puts the worlds thousands out from the home sun: they
  // must still be lit as brightly as the map always lit them)
  it('the key at a world goes by the square of how far it is from its star, never over the old light, never under the floor', () => {
    for (const [id, at] of Object.entries(POSITIONS)) {
      const l = lightAt(at);
      const star = LIGHTS.find((x) => x.id === l.key.id);
      const d = len(at.map((v, i) => v - star.at[i]));
      const want = Math.max(FLOOR, KEY * Math.min(1, (star.full / d) ** 2));
      expect(l.key.strength, id).toBeCloseTo(want, 6);
      expect(l.key.strength, id).toBeLessThanOrEqual(KEY);
      expect(l.key.strength, id).toBeGreaterThanOrEqual(FLOOR);
    }
    // the home system is lit as it always was, and so is a world in a glow
    for (const id of ['home', 'terminal', 'middleearth', 'music', 'rickmorty', 'starwars']) expect(lightAt(POSITIONS[id]).key.strength, id).toBe(KEY);
    // a star's near world and its far one are in different light
    expect(lightAt(POSITIONS.marvel).key.strength).toBe(KEY);
    expect(lightAt(POSITIONS.transformers).key.strength).toBeLessThan(KEY * 0.65);
    // Earth is home, in the Sun's whole light
    expect(lightAt(POSITIONS.travel).key).toMatchObject({ id: 'sun', strength: KEY });
  });
  it('falls away from the home sun by the square: whole across the home system, dusk by two thousand out, the floor past that', () => {
    // (measured from the Sun, straight up off the plane the neighbourhoods lie on, so no other star is nearer: whole
    // out to a fifth past Earth's orbit, which takes in home, then the square, down to the floor, the Sun's all the way)
    const out = (d) => [SUN.at[0], SUN.at[1] + d, SUN.at[2]];
    expect(FULL.sun).toBeCloseTo(1.2 * len(SUN.at), 6);
    expect(lightAt([HOME_RADIUS, 0, 0]).key.strength).toBe(KEY);
    expect(lightAt([0, 0, 0]).key.id).toBe('sun');
    expect(lightAt(out(FULL.sun)).key.strength).toBeCloseTo(KEY, 9);
    expect(lightAt(out(FULL.sun * 1.25)).key.strength).toBeCloseTo(KEY / 1.5625, 6);
    let last = Infinity;
    for (let d = 20000; d < 3000000; d *= 1.2) {
      const k = lightAt(out(d)).key.strength;
      expect(k).toBeLessThanOrEqual(last);
      last = k;
    }
    const dusk = FULL.sun * Math.sqrt(KEY / FLOOR);
    expect(lightAt(out(dusk * 1.01)).key.strength).toBe(FLOOR);
    expect(lightAt(out(dusk * 1.01)).key.id).toBe('sun'); // (dim, and still the Sun's, from its way)
  });
  it('a star’s share is 1 out to its full distance, then the square, then nothing past its reach', () => {
    const ember = STARS.find((x) => x.id === 'ember');
    const from = (d) => [ember.at[0] + d, ember.at[1], ember.at[2]];
    expect(shareOf(ember, from(ember.full * 0.5))).toBe(1);
    expect(shareOf(ember, from(ember.full * 2))).toBeCloseTo(0.25, 9);
    expect(shareOf(ember, from(ember.reach * 1.5))).toBe(0);
    // a light handed in with no full of its own (a nova) is weighed as the map always weighed one
    const nova = { id: 'nova', at: [0, 0, 0], r: 1, strength: 3, reach: 24000 };
    expect(shareOf(nova, [5000, 0, 0])).toBe(1);
    expect(shareOf(nova, [36000, 0, 0])).toBe(0);
  });
  it('a world’s own share: more than the old light close in, the floor’s far out, a glow’s never over 1, none with no star', () => {
    const ember = STARS.find((x) => x.id === 'ember');
    const from = (d) => [ember.at[0] + d, ember.at[1], ember.at[2]];
    expect(worldShare(from(ember.full * 0.5), ember)).toBe(WORLD_LIGHT.most);
    expect(worldShare(from(ember.full), ember)).toBe(1);
    expect(worldShare(from(ember.full * 1.25), ember)).toBeCloseTo(0.64, 9);
    expect(worldShare(from(ember.full * 9), ember)).toBe(WORLD_LIGHT.least);
    expect(WORLD_LIGHT.least).toBeCloseTo(FLOOR / KEY, 12);
    // (no neighbourhood is lit by a glow now: every world has a sun, 2026-12-06; a black hole's disk is a glow still)
    expect(GLOWS).toEqual([]);
    const glow = HOLES[0];
    expect(glow.glow).toBe(true);
    expect(worldShare([glow.at[0] + 100, glow.at[1], glow.at[2]], glow)).toBe(1);
    expect(worldShare([0, 0, 0], null)).toBe(0);
  });
  it('knows which light is a point’s, and that past every reach there is none', () => {
    expect(litBy(POSITIONS.home).id).toBe('sun');
    expect(litBy(POSITIONS.marvel).id).toBe('ember');
    expect(litBy(POSITIONS.middleearth).id).toBe('vesper');
    expect(litBy(POSITIONS.starwars).id).toBe('lodestar'); // (the gate goes round the sun the Maelstrom's glare came from)
    expect(litBy([30 * 120000, 0, -22 * 120000])).toBeNull();
  });
  it('every light has a full distance inside its reach', () => {
    for (const s of LIGHTS) {
      expect(s.full, s.id).toBeGreaterThan(s.r);
      expect(s.full, s.id).toBeLessThan(s.reach);
    }
  });
  it('far out past the stars the light falls toward its floor', () => {
    // (out past the main map's edge on the far side from the Rick and Morty
    // sector, layout.js: past both their suns' reaches since the spread)
    // (and past the Sun's own, which is its whole system's now: five million out)
    const l = lightAt([0, 0, 5000000]);
    expect(l.key.strength).toBeLessThan(1.5);
    expect(l.key.strength).toBeGreaterThanOrEqual(0.9);
  });
});


describe('the light of space on the shade', () => {
  const gold = [1, 0.64, 0.37];
  const out = [30 * 120000, 0, -22 * 120000]; // (past every star: the map's own cool fill)

  it('changes nothing with none, or with its k at nought', () => {
    for (const p of [[200, 0, 0], out]) {
      expect(lightAt(p, { space: null })).toEqual(lightAt(p));
      expect(lightAt(p, { space: { colour: gold, k: 0 } })).toEqual(lightAt(p));
    }
  });

  it('leans the ambient and the cool fill toward its colour, by under a half, and never the key', () => {
    const was = lightAt(out);
    const lit = lightAt(out, { space: { colour: gold, k: 1 } });
    expect(was.fill.id).toBe(null);
    expect(lit.key).toEqual(was.key);
    expect(lit.fill.dir).toEqual(was.fill.dir);
    expect(lit.fill.strength).toBe(was.fill.strength);
    for (let i = 0; i < 3; i++) {
      expect(lit.fill.colour[i]).toBeCloseTo(was.fill.colour[i] + (gold[i] - was.fill.colour[i]) * SPACE.fill, 9);
    }
    // the ambient: SPACE.ambient of the way to the colour at the ambient's own strength, and SPACE.lift up
    const strength = 0.31;
    for (let i = 0; i < 3; i++) expect(lit.ambient[i]).toBeCloseTo((was.ambient[i] + (gold[i] * strength - was.ambient[i]) * SPACE.ambient) * (1 + SPACE.lift), 9);
    expect(lit.ambient[0] / lit.ambient[2]).toBeGreaterThan(was.ambient[0] / was.ambient[2]);
    expect(SPACE.ambient).toBeLessThan(0.5);
    expect(SPACE.fill).toBeLessThan(0.5);
    // (half of it at half)
    const half = lightAt(out, { space: { colour: gold, k: 0.5 } });
    expect(half.fill.colour[0]).toBeCloseTo(was.fill.colour[0] + (gold[0] - was.fill.colour[0]) * SPACE.fill * 0.5, 9);
  });

  it('leaves a second star’s fill alone', () => {
    const twins = STARS.find((s) => s.id === 'twins');
    const p = [twins.at[0] + 400, twins.at[1], twins.at[2]];
    const was = lightAt(p);
    if (was.fill.id !== null) expect(lightAt(p, { space: { colour: gold, k: 1 } }).fill).toEqual(was.fill);
  });
});

describe('a black hole’s light', () => {
  const maw = WONDERS.find((w) => w.kind === 'black-hole');
  const out = (shadows) => [maw.at[0] + maw.r * shadows, maw.at[1], maw.at[2]];

  it('the Maw’s disk lights what’s near it: the key from it, gold, whole close in, at the floor further out, gone far off', () => {
    const near = lightAt(out(12));
    expect(near.key.id).toBe(`glow:${maw.id}`);
    expect(near.key.strength).toBe(KEY);
    expect(near.key.dir).toEqual(close([1, 0, 0])); // (from the hole toward you)
    const [r, g, b] = near.key.colour;
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    // by the square past twice its pull's reach, then the floor, still from it
    expect(lightAt(out(HOLE_LIGHT.full * 1.25)).key.strength).toBeCloseTo(KEY / 1.5625, 6);
    expect(lightAt(out(40))).toMatchObject({ key: { id: `glow:${maw.id}`, strength: FLOOR } });
    // far off, the home sun's dusk as it was
    expect(lightAt(out(HOLE_LIGHT.reach * 1.6)).key.id).toBe('sun');
  });

  it('is a light alone: no star to flare or be eclipsed, and in every list of lights', () => {
    expect(HOLES.map((h) => h.id)).toEqual([`glow:${maw.id}`]);
    for (const h of HOLES) {
      expect(h.glow).toBe(true);
      expect(STARS.map((s) => s.id)).not.toContain(h.id);
      expect(LIGHTS).toContain(h);
    }
    expect(litBy(out(12)).glow).toBe(true);
  });

  it('every black hole lights by its own shadow: the Maw’s is holeLight’s, whole', () => {
    expect(HOLES).toEqual([holeLight(maw)]);
  });

  it('a generated one lights what’s near it too, out in the endless space, as faded in as it’s drawn', () => {
    // (a gargantuan's, far past every hand-made light: things/gargantuans.js's holes() row)
    const h = { id: 'E:9,0,0:w3', at: [4e6, 0, 0], r: 450, disk: 5000 };
    const at = (shadows) => [h.at[0], h.at[1] + h.r * shadows, h.at[2]];
    const lit = (k, p = at(12)) => lightAt(p, { stars: [...LIGHTS, holeLight(h, k)] });
    expect(lit(1).key).toMatchObject({ id: `glow:${h.id}`, strength: KEY });
    expect(lit(1).key.dir).toEqual(close([0, 1, 0]));
    expect(lit(1).key.colour).toEqual(lightAt(out(12)).key.colour); // (gold, as the Maw's)
    // by the square past its own twenty shadows, as the Maw's past its
    expect(lit(1, at(HOLE_LIGHT.full * 1.25)).key.strength).toBeCloseTo(KEY / 1.5625, 6);
    // a little faded in, it still lights you; not at all, and it's the dark between the stars
    expect(lit(0.2).key).toMatchObject({ id: `glow:${h.id}`, strength: KEY });
    expect(lit(0).key.id).not.toBe(`glow:${h.id}`);
    expect(lit(0).key.strength).toBe(FLOOR);
    expect(lightAt(at(12)).key.strength).toBe(FLOOR); // (and so it was, before)
  });
});

describe('the colour a world is lit in', () => {
  it('is its light’s own colour, at a luminance of 1, for any star, glow or black hole', () => {
    for (const l of LIGHTS) {
      const h = hueOf(l.id);
      expect(0.2126 * h[0] + 0.7152 * h[1] + 0.0722 * h[2]).toBeCloseTo(1, 9);
      // (the same colour: its channels in the same ratio as the light's linear colour)
      const c = lightAt(l.at, { stars: [l] }).key.colour;
      expect(h[0] * c[1]).toBeCloseTo(h[1] * c[0], 9);
      expect(h[2] * c[1]).toBeCloseTo(h[1] * c[2], 9);
    }
  });
  it('is none for a light that isn’t there', () => {
    expect(hueOf('nowhere')).toBeNull();
    expect(hueOf(null)).toBeNull();
  });
});

it('inside the Sun’s system the Sun keeps the key from a generated star whose light is less there', () => {
  // (the main belt, 2.4 of Earth's orbit out: an M dwarf a few thousand off outweighed the Sun by strength over the
  // square of the distance, and lit the belt's rocks tungsten orange from the wrong side)
  const belt = [SUN.at[0] + orbitOf(2.4), 0, 0];
  const dwarf = (off) => ({ id: 'E:-1,0:0', at: [belt[0] + off, 0, 0], r: 142, colour: '#ffb070', strength: 0.7, reach: 30000, full: 710, system: { star: { class: 'M' } } });
  const far = lightAt(belt, { stars: [...LIGHTS, dwarf(4000)] });
  expect(weightOf(dwarf(4000), belt)).toBeGreaterThan(weightOf(STARS[0], belt)); // (it does outweigh the Sun)
  expect(far.key.id).toBe('sun');
  expect(far.key.strength).toBeCloseTo(Math.max(0.9, KEY * shareOf(STARS[0], belt)), 9);
  expect(far.fill.id).toBe('E:-1,0:0'); // (and is the second light there, as a second star is)
  // close by it, where its own light is the more, the dwarf has the key
  expect(lightAt([belt[0] + 3500, 0, 0], { stars: [...LIGHTS, dwarf(4000)] }).key.id).toBe('E:-1,0:0');
  // and out in the endless space a generated star keys what is near it as it did
  const out = { ...dwarf(0), at: [5e7, 0, 0] };
  expect(lightAt([5e7 + 600, 0, 0], { stars: [...LIGHTS, out] }).key.id).toBe('E:-1,0:0');
});

it('uses the same adapted stellar spectrum as generated orbit and daylight', () => {
  const key = type => lightAt([200, 0, 0], { stars: [{ ...STARS[0], system: { star: { class: type } } }] }).key;
  expect(key('G').colour).toEqual([1, 1, 1]);
  expect(key('M').colour[0]).toBeGreaterThan(key('M').colour[2]);
  expect(key('B').colour[2]).toBeGreaterThan(key('B').colour[0]);
  expect(key('B').strength).toBeCloseTo(key('M').strength);
});

describe('the key, turning toward its star', () => {
  it('eases as the camera flies, and turns at once after a leap, at the start and for reduced motion', () => {
    const at = [1000, 0, -500];
    // (the pulse drive's 300 a second for a tenth of a second: flown, eased)
    expect(keyEase({ dt: 0.1, from: at, to: [at[0] + 30, at[1], at[2]] })).toBeCloseTo(0.2, 6);
    // (a pose or a jump's arrival in the main belt, 300,000 units on: at once)
    expect(keyEase({ dt: 0.1, from: at, to: [-299268, 0, 205067] })).toBe(Infinity);
    expect(keyEase({ dt: 0.1, from: at, to: [at[0] + KEY_LEAP + 1, at[1], at[2]] })).toBe(Infinity);
    expect(keyEase({ dt: 0.1, from: at, to: [at[0] + KEY_LEAP - 1, at[1], at[2]] })).toBeCloseTo(0.2, 6);
    expect(keyEase({ dt: 0.1, first: true })).toBe(Infinity);
    expect(keyEase({ dt: 0.1, reduced: true, from: at, to: at })).toBe(Infinity);
    // (the key's strength steps by the same k, scene.js's clamp: after a leap it is the new place's at once)
    const step = (from, want, k) => from + Math.max(-k, Math.min(k, want - from));
    expect(step(2.35, 1.18, keyEase({ dt: 0.1, from: at, to: [-299268, 0, 205067] }))).toBeCloseTo(1.18, 6);
    expect(step(2.35, 1.18, keyEase({ dt: 0.1, from: at, to: at }))).toBeCloseTo(2.15, 6);
    // (no place yet: eased)
    expect(keyEase({ dt: 0.05 })).toBeCloseTo(0.1, 6);
  });
});

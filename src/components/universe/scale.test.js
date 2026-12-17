import { orbitOf, starRadius } from '../../lib/space/milkyway';
import { describe, expect, it } from 'vitest';
import { mapLength } from '../../data/hulls';
import { CHASE_FIT, HOME_SCALE, HOME_SPREAD, LENGTH, SHIP_SIZE, SPREAD, SUN_SCALE, WORLD_SCALE, chaseFitOf, sizeOf } from './scale';
import { CREW_IDS } from './crewIds';
import { LENGTH as SHIP_MODEL_LENGTH } from './shipModels';
import { POSITIONS, SUN } from './layout';
import { PLANETS, SHIP } from './ship';
import { TYPES } from './traffic';
import { STAR_DESTROYER } from './setpieces';
import { poseFor } from './poses';
import { HOME_GROWTH, SPREAD as SPREAD_WRITTEN, UNIVERSES, byId } from './universes';
import { WONDERS, reachOf } from './deep';
import { PHONE } from './phone';
import { litBy } from './lighting';

const stations = PLANETS.filter((p) => byId(p.id).kind === 'core');
const worlds = PLANETS.filter((p) => {
  const u = byId(p.id);
  return u.kind === 'fandom' && !u.portal;
});
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

describe('the home system against the ships (scale.js)', () => {
  it('has one ship length, and one ratio for the home system', () => {
    expect(SHIP_MODEL_LENGTH).toBe(LENGTH);
    expect(HOME_SPREAD).toBeCloseTo(Math.cbrt(HOME_SCALE), 9);
    // (universes.js writes HOME_SCALE and SUN_SCALE out, having no imports: Home's base size is 0.6, grown to its true
    // size on the one ruler by HOME_GROWTH, 2026-12-17)
    expect(UNIVERSES.find((u) => u.id === 'home').size).toBeCloseTo(0.6 * 7 * HOME_SCALE * SUN_SCALE * HOME_GROWTH, 9);
    // (and WORLD_SCALE: Middle-earth's base size is 0.66; the gate keeps its own, 5.36 × 28)
    expect(UNIVERSES.find((u) => u.id === 'middleearth').size).toBeCloseTo(0.66 * 28 * WORLD_SCALE, 9);
    expect(UNIVERSES.find((u) => u.id === 'starwars').size).toBeCloseTo(5.36 * 28, 9);
  });

  it('sizes every ship you fly in ship lengths: a fighter one, the Star Destroyer a capital ship beside them', () => {
    expect(Object.keys(SHIP_SIZE).sort()).toEqual([...CREW_IDS].sort());
    // (each its true length, src/data/hulls.js: one ship length each and the Destroyer 3.5 till 2026-12-15, the
    // owner's “Star Destroyer should be scaled correctly”, one mechanism for all)
    for (const kind of ['cruiser', 'xwing', 'falcon', 'rv', 'destroyer']) expect(sizeOf(kind), kind).toBeCloseTo(mapLength(kind) / LENGTH, 9);
    expect(sizeOf('destroyer') / sizeOf('falcon')).toBeCloseTo(1600 / 34.75, 6); // (a capital ship beside them: forty-six Falcons)
    // (anything else, a garage build's kind or junk, is a fighter's)
    for (const kind of [null, undefined, 'nope', '__proto__', 'constructor', 3]) expect(sizeOf(kind)).toBe(1);
    // (the chase camera's framing: a fighter's for every ship but the capital one, which is flown from nearer with
    // the aim down on its hull, and no row for a ship that isn't flown)
    for (const kind of Object.keys(CHASE_FIT)) expect(Object.hasOwn(SHIP_SIZE, kind), kind).toBe(true);
    for (const kind of ['cruiser', 'xwing', 'falcon', 'rv', null, undefined, 'nope', '__proto__', 'constructor', 3]) expect(chaseFitOf(kind), String(kind)).toEqual({ reach: 1, rise: 1 });
    const fit = chaseFitOf('destroyer');
    expect(fit.reach).toBeGreaterThan(0.4); // (nearer than a fighter's four lengths, and never inside its own stern)
    expect(fit.reach).toBeLessThan(1);
    expect(fit.rise).toBeGreaterThanOrEqual(0);
    expect(fit.rise).toBeLessThan(1);
    // and it is one scale with the rest: as long as the traffic's own Destroyers (till 2026-12-15 it was kept far
    // smaller than the smallest station so it could dock; the owner: “if we can't dock we can't; we just linger
    // outside”). Longer than every home station till they grew to their true size, 2026-12-17: a home station is
    // a town now, two and a half to three Destroyers across, and the Destroyer still docks at none (it has no mouth)
    expect(LENGTH * sizeOf('destroyer')).toBeCloseTo(TYPES.destroyer.size, 9);
    for (const s of stations) expect((2 * s.r) / (LENGTH * sizeOf('destroyer')), s.id).toBeGreaterThan(2.5);
  });

  it('keeps the sizes in order: ship, station, world, star', () => {
    const smallestWorld = Math.min(...worlds.map((w) => w.r));
    const biggestWorld = Math.max(...worlds.map((w) => w.r));
    const biggestStation = Math.max(...stations.map((s) => s.r));
    // a world bigger than a station (3.7 before the stations grew; 1.25 between; four till the worlds grew half
    // again, 2026-12-08; about six till the stations grew to their true size, 2026-12-17: the worlds are drawn on
    // the system law, the stations on the one ruler)
    expect(smallestWorld / biggestStation).toBeGreaterThan(1);
    expect((2 * smallestWorld) / LENGTH).toBeGreaterThan(350);
    // and every deep-space star bigger than every world
    const stars = WONDERS.filter((w) => w.kind === 'star');
    expect(stars.length).toBeGreaterThan(0);
    for (const s of stars) expect(s.r, s.id).toBeGreaterThan(biggestWorld);
  });

  it('draws the great things of deep space bigger than any world', () => {
    const biggestWorld = Math.max(...worlds.map((w) => w.r));
    const big = (id, r) => expect(r, id).toBeGreaterThan(biggestWorld * 1.2);
    for (const w of WONDERS) {
      if (w.kind === 'star' || w.kind === 'gas-giant' || w.kind === 'ice-giant' || w.kind === 'nebula') big(w.id, w.r);
      if (w.kind === 'binary') {
        big(w.id, w.r);
        big(`${w.id}'s second sun`, w.pair.r);
        expect(w.pair.apart, w.id).toBeGreaterThan(w.r + w.pair.r); // (two suns, not one inside the other)
      }
      // a black hole's shadow, the black sphere you see, and its disk round it
      if (w.kind === 'black-hole') {
        big(w.id, w.r);
        expect(w.disk, w.id).toBeGreaterThan(4 * w.r);
      }
      // a pulsar and a white dwarf are small stars, as they are: their glare
      // and their field of wrecks still reach further than any world
      if (w.kind === 'pulsar' || w.kind === 'graveyard') big(w.id, reachOf(w));
    }
    big('the Star Wars gate', UNIVERSES.find((u) => u.portal).size);
  });

  // (the Citadel three times any station across, and the Vault's phone taller than one, till the home stations grew to
  // their true size, 2026-12-17: each is now about as big as Home, and its own true size is its holder's to rule,
  // docs/superpowers/left/universe/the-citadel-and-the-vaults-phone-against-the-grown-stations.md)
  it('keeps a star bigger than its own planets, and the Citadel about as big as the biggest station', () => {
    for (const w of WONDERS.filter((x) => x.kind === 'star')) for (const p of w.planets) expect(p.r, w.id).toBeLessThan(w.r / 2);
    const citadel = WONDERS.find((w) => w.kind === 'citadel');
    for (const s of stations) expect(citadel.r).toBeGreaterThan(0.85 * s.r);
  });

  it('keeps the phone in the Vault (the way to Dickansh’s world) as tall as three quarters of the biggest station', () => {
    const home = stations.find((s) => s.id === 'home');
    // (its height, 1.15 of its scale each way; phone.test.js keeps it inside the Vault's skin)
    expect(2 * PHONE.scale * 1.15).toBeGreaterThan(0.75 * 2 * home.r);
  });

  it('draws every station far bigger than the ship, and the sun bigger again', () => {
    for (const s of stations) expect((2 * s.r) / LENGTH).toBeGreaterThan(80);
    const home = stations.find((s) => s.id === 'home');
    expect((2 * home.r) / LENGTH).toBeGreaterThan(90);
    const biggest = Math.max(...stations.map((s) => s.r));
    expect(SUN.r).toBeGreaterThan(3.5 * biggest);
  });

  // (0.16 when the map was first drawn, 0.09 by 2026-10-05, 0.16 to 0.18 with
  // the ring out past the bigger sun's brightest glow, 0.11 to 0.13 since it moved out
  // past where the glow fades, 2026-12-12: the owner's "further from the sun",
  // the price of it a station a little smaller across the gap)
  it('gives the stations room, but not so much they shrink to specks across it', () => {
    // each station against the gap to the next one round the ring
    const ring = stations.map((s) => ({ ...s, a: Math.atan2(s.at[2], s.at[0]) })).sort((a, b) => a.a - b.a);
    ring.forEach((s, i) => {
      const next = ring[(i + 1) % ring.length];
      expect((2 * s.r) / flat(s.at, next.at)).toBeGreaterThan(0.07); // (0.072 to 0.083 on the ring of 1,600, 2026-12-17)
    });
  });

  it('keeps every station smaller than any world, and Earth at the ring’s middle under the ceiling; the Sun is the law’s size, an orbit off', () => {
    const smallest = Math.min(...worlds.map((w) => w.r));
    for (const s of stations) expect(s.r).toBeLessThan(smallest);
    // (what stands at home must leave the ship room over it: it was the sun, it is Earth)
    expect(worlds.find((w) => w.id === 'travel').r).toBeLessThan(SHIP.ceiling - 20);
    // the Sun: 109.2 Earths across on the 0.6 power every system is drawn on (lib/space/milkyway.js), bigger than any world
    expect(SUN.r).toBeCloseTo(starRadius(1), 9);
    expect(Math.round(SUN.r)).toBe(1437);
    expect(Math.hypot(...SUN.at)).toBeCloseTo(orbitOf(1), 6);
    for (const w of worlds) expect(SUN.r, w.id).toBeGreaterThan(w.r * 10);
  });

  // (a sun out-sizes every world it lights, by a fifth, and the home sun every
  // world there is, by a fifth again. Held to 75 by its glow and the ceiling,
  // it fell behind the worlds grown half again, 2026-12-08; the owner asked it
  // bigger, 2026-12-09, and the whole home system grew about it by SUN_SCALE,
  // so the glow, the ceiling and the parked view hold as they were:
  // decisions/2026-12-09-the-home-sun-out-sizes-every-world-again.md)
  it('keeps the stations out of the brightest of the sun’s glow, and a sun bigger than any world it lights', () => {
    const ring = flat(POSITIONS.home, SUN.at);
    expect(ring / SUN.r).toBeGreaterThan(2.5); // (sun.js's corona fades from 2.2 of its radius out: layout.js's RING_OUT, homeRing.test.js)
    for (const w of worlds) {
      const s = litBy(w.at);
      expect(Boolean(s && !s.glow), w.id).toBe(true); // (a star, not a neighbourhood's glow)
      expect(s.r, `${w.id}, by ${s.id}`).toBeGreaterThan(1.2 * w.r);
    }
    // the home sun over the biggest world (88.2 since 2026-12-08), as the other stars are
    expect(SUN.r).toBeGreaterThan(1.2 * Math.max(...worlds.map((w) => w.r)));
  });

  // (parking backs off with a station's size, so the parked view gains least:
  // the next station along was 0.55 of the ship on screen at the old scale,
  // 0.97 with the stations grown, 0.87 with the ring out past the bigger sun,
  // 0.65 with it out past where the sun's glow fades, 2026-12-12; 0.5 with the
  // stations their true size on the ring of 1,600, 2026-12-17)
  it('from parked at a station, the next one along looks about as big as the ship', () => {
    const p = poseFor('station');
    const ship = LENGTH / Math.hypot(...p.at.map((v, i) => v - p.eye[i]));
    const others = stations.filter((s) => s.id !== 'home');
    const nearest = others.reduce((a, b) => (flat(a.at, p.eye) < flat(b.at, p.eye) ? a : b));
    const station = 2 * Math.atan(nearest.r / Math.hypot(...nearest.at.map((v, i) => v - p.eye[i])));
    expect(station / ship).toBeGreaterThan(0.45);
  });

  // (a station till 2026-12-15; the orchestrator's ruling, with every hull at
  // its true length, src/data/hulls.js: a Star Destroyer's 1,600 m may out-size
  // a small station, as it would, but never a world)
  it('no ship out-sizes the smallest world: not the traffic’s Star Destroyer, nor the set piece’s', () => {
    const smallest = Math.min(...worlds.map((w) => 2 * w.r));
    for (const [kind, t] of Object.entries(TYPES)) expect(t.size, kind).toBeLessThan(smallest);
    expect(STAR_DESTROYER).toBeLessThan(smallest);
  });
});

describe('the gaps between the places (scale.js’s SPREAD)', () => {
  it('spreads the map six times, and universes.js writes the same number out', () => {
    expect(SPREAD).toBe(6);
    expect(SPREAD_WRITTEN).toBe(SPREAD);
  });
});

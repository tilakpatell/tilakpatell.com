import { describe, expect, it } from 'vitest';
import { HOME_AT, HOME_BAND, POSITIONS, REACH, SUN } from './layout';
import { MAW } from './maw';
import { bandAt, roomIn } from './ship';
import { BELT_AU, ENDLESS_POSE_NAMES, FIRST_POSES, FIRST_POSE_NAMES, POSE_NAMES, poseFor } from './poses';
import { MAIN_BELT, densityField } from './mainBelt';
import { auOf, mapToEcliptic } from '../../lib/space/milkyway';
import { RIM } from './layout';
import { UNIVERSE, fullSector } from '../expanse/shared/gen';
import { HOME_RADIUS } from './layout';
import { WONDERS } from './deep';
import { insideOf } from './nebula/rules';
import { ARRIVAL_GIANT } from '../expanse/shared/gen';
import { ARRIVAL_FRAME, STATIONS, arrivalPark, arrivalShot } from './arrival/parks';
import { CHASE, FOV } from './flight';

const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const norm = (a) => a.map((v) => v / len(a));
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

const add3 = (a, d, k) => a.map((v, i) => v + d[i] * k);

describe('the fixed poses', () => {
  it('knows every pose the spec names', () => {
    // (home-sunward, 2026-12-15: home looking out at the Sun an orbit off, the pose its size from home is checked by)
    expect(POSE_NAMES).toEqual(['overview', 'falcon-sun', 'home-sunward', 'middleearth-limb', 'rickmorty', 'gaming', 'caribbean', 'middleearth', 'breakingbad', 'office', 'belt', 'maw', 'landing-middleearth', 'station', 'far-rim', 'in-nebula', 'veil-side', 'belt-sun']);
    for (const name of POSE_NAMES) expect(poseFor(name)).toBeTruthy();
    expect(poseFor('nowhere')).toBeNull();
  });

  it('puts a planet pose on its day side, dist reaches out', () => {
    for (const name of ['middleearth-limb', 'rickmorty', 'gaming', 'caribbean', 'middleearth', 'breakingbad', 'office']) {
      const p = poseFor(name);
      const planet = POSITIONS[p.planet];
      // (on the level line to the Sun: a ship by a hand-made world flies in the map's own band, and the Sun, over the
      // map's plane by the ecliptic's tilt, lights that side of it from above)
      const level = (v) => norm([v[0], 0, v[2]]);
      expect(dot(level(sub(p.at, planet)), level(sub(SUN.at, planet)))).toBeGreaterThan(0.85);
      expect(len(sub(p.at, planet)) / REACH[p.planet]).toBeCloseTo(p.dist, 1);
    }
  });

  it('faces the ship at the planet and looks at its middle from behind the ship', () => {
    const p = poseFor('rickmorty');
    const planet = POSITIONS.rickmorty;
    // ship.js's heading: forward is (−sin h, −cos h)
    const ahead = [-Math.sin(p.heading), 0, -Math.cos(p.heading)];
    expect(dot(ahead, norm([planet[0] - p.at[0], 0, planet[2] - p.at[2]]))).toBeGreaterThan(0.999);
    expect(p.look).toEqual(planet);
    // the eye is further from the planet than the ship (behind it), and close to it
    expect(len(sub(p.eye, planet))).toBeGreaterThan(len(sub(p.at, planet)));
    expect(len(sub(p.eye, p.at))).toBeLessThan(5);
  });

  it('takes a sun and positions from outside (the local star, once there is one)', () => {
    const positions = { ...POSITIONS, gaming: [100, 0, 0] };
    const p = poseFor('gaming', { positions, sun: [100, 0, 1000] });
    expect(norm(sub(p.at, [100, 0, 0]))[2]).toBeCloseTo(1, 3);
  });

  it('puts the belt poses in the main belt round the Sun, where its rocks are thickest, not round Earth', () => {
    const density = densityField({ sunAt: SUN.at });
    for (const name of ['belt', 'belt-sun']) {
      const { at } = poseFor(name);
      const au = auOf(Math.hypot(at[0] - SUN.at[0], at[1] - SUN.at[1], at[2] - SUN.at[2]));
      expect(au, name).toBeGreaterThan(MAIN_BELT.inner);
      expect(au, name).toBeLessThan(MAIN_BELT.outer);
      expect(density.at(...at), name).toBeGreaterThan(0.6);
    }
    expect(BELT_AU).toBe(2.4);
  });

  it('keeps the maw pose out of its pull, with the Maw in view', () => {
    const p = poseFor('maw');
    expect(len(sub(p.at, MAW.at))).toBeGreaterThan(MAW.reach);
    // the Maw is ahead of the eye, within the lens’s half-width
    const toMaw = norm(sub(MAW.at, p.eye));
    const view = norm(sub(p.look, p.eye));
    expect(dot(toMaw, view)).toBeGreaterThan(Math.cos(0.5));
  });

  it('puts the sun behind the ship at belt-sun too, out in the belt and low over it', () => {
    const p = poseFor('belt-sun');
    expect(dot(norm(sub(p.at, p.eye)), norm(sub(SUN.at, p.eye)))).toBeGreaterThan(0.97);
    // (out in the main belt, 2.4 AU, and low over its middle: within a hundredth of the way out of its plane; the
    // Sun's own plane, the ecliptic tilted onto the map, lib/space/milkyway.js's mapToEcliptic)
    const d = mapToEcliptic(sub(p.at, SUN.at));
    const out = Math.hypot(d[0], d[2]);
    expect(auOf(out)).toBeGreaterThan(MAIN_BELT.inner);
    expect(auOf(out)).toBeLessThan(MAIN_BELT.outer);
    expect(Math.abs(d[1])).toBeLessThan(out * 0.05);
  });
  it('puts the sun behind the ship at falcon-sun, the eye a few lengths off', () => {
    const p = poseFor('falcon-sun');
    expect(p.look).toEqual(p.at);
    const toShip = norm(sub(p.at, p.eye));
    const toSun = norm(sub(SUN.at, p.eye));
    expect(dot(toShip, toSun)).toBeGreaterThan(0.97);
    expect(len(sub(p.eye, p.at))).toBeLessThan(2);
    // clear of the belt's rocks (well above them), under the ceiling, looking down a little
    // (over the Sun's own plane, the ecliptic tilted onto the map, and inside the band a ship flies in there)
    const d = mapToEcliptic(sub(p.at, SUN.at));
    expect(d[1]).toBeGreaterThan(HOME_BAND.height * 2);
    expect(roomIn(bandAt(...p.at), p.at[1])).toBeGreaterThan(5);
    expect(mapToEcliptic(sub(p.eye, SUN.at))[1]).toBeGreaterThan(d[1]);
  });

  it('parks at the Home station facing it, nose on its mouth, the eye behind the ship', () => {
    const p = poseFor('station');
    const c = POSITIONS.home;
    const ahead = [-Math.sin(p.heading), 0, -Math.cos(p.heading)];
    // (looking along the nose, level, at the mouth: at the station's middle till it grew to its true size, 2026-12-17)
    expect(dot(norm(sub(p.look, p.eye)), norm(sub(add3(p.at, ahead, 40), p.eye)))).toBeGreaterThan(1 - 1e-9);
    expect(dot(ahead, norm([c[0] - p.at[0], 0, c[2] - p.at[2]]))).toBeGreaterThan(0.99);
    expect(len(sub(p.eye, c))).toBeGreaterThan(len(sub(p.at, c)));
  });

  it('says where the map view and the landing are', () => {
    expect(poseFor('overview').view).toBe('map');
    expect(poseFor('landing-middleearth').foot).toBe('middleearth');
  });

  it('looks out from the home system’s edge at the furthest world', () => {
    const rim = poseFor('far-rim');
    expect(Math.hypot(rim.at[0], rim.at[2])).toBeCloseTo(HOME_RADIUS + 60, 6);
    const to = norm(sub(POSITIONS[rim.toward], rim.at));
    expect(Math.hypot(...POSITIONS[rim.toward])).toBeGreaterThan(20000);
    expect(-Math.sin(rim.heading) * to[0] - Math.cos(rim.heading) * to[2]).toBeGreaterThan(0.99);
  });
});

describe('the nebula poses', () => {
  it('puts in-nebula inside the Cradle’s gas, the eye too', () => {
    const p = poseFor('in-nebula');
    const w = WONDERS.find((x) => x.id === 'cradle');
    const cradle = { id: 'cradle', at: w.at, r: w.cloud, form: 'nursery' };
    expect(insideOf([cradle], p.at).depth).toBeGreaterThan(0.5);
    expect(insideOf([cradle], p.eye)).not.toBeNull();
    expect(p.look).toEqual(w.at);
  });
  it('puts veil-side 20,000 off, the Veil right of the middle, still in view 5,000 to the right', () => {
    const p = poseFor('veil-side');
    const veil = WONDERS.find((w) => w.id === 'veil').at;
    const view = norm(sub(p.look, p.eye));
    const off = Math.acos(dot(view, norm(sub(veil, p.eye))));
    expect(off).toBeGreaterThan(0.08);
    expect(off).toBeLessThan(0.13);
    // (right of the middle: the Veil on the view's right-hand side)
    const right = norm([-view[2], 0, view[0]]);
    expect(dot(right, norm(sub(veil, p.eye)))).toBeGreaterThan(0);
    const moved = p.eye.map((v, i) => v + right[i] * 5000);
    expect(Math.acos(dot(view, norm(sub(veil, moved))))).toBeLessThan(0.45); // (inside the lens's half-width at 16:9)
  });
});

describe('the endless space’s poses', () => {
  it('are measured on their own, the baseline’s fourteen left as they were', () => {
    expect(ENDLESS_POSE_NAMES).toEqual(['old-rim', 'above-core', 'expanse-system', 'expanse-station']);
    for (const n of ENDLESS_POSE_NAMES) expect(POSE_NAMES).not.toContain(n);
  });

  it('is past where the rim was, heading out; 50,000 above the core; in the first generated system past it', () => {
    expect(poseFor('old-rim').at[0]).toBe(RIM.outer + 500);
    expect(poseFor('above-core').at).toEqual([0, 50000, 0]);
    const p = poseFor('expanse-system');
    const s = fullSector(UNIVERSE, 1, 0, 0).systems[0];
    expect(p.system).toBe(s.id);
    expect(Math.hypot(...sub(p.at, s.at))).toBeLessThan(s.reach);
  });
});

describe('the generated station’s pose (lane 3)', () => {
  it('is parked at E:1,0’s first station, facing it, the same each time, and holds no sector', async () => {
    const { UNIVERSE, fullSector, stationsOf } = await import('../expanse/shared/gen');
    const { ENDLESS_POSES } = await import('./poses');
    const st = stationsOf(fullSector(UNIVERSE, 1, 0, 0, { things: false }))[0];
    const p = poseFor('expanse-station');
    expect(p.station).toBe(st.id);
    expect(Math.hypot(p.at[0] - st.at[0], p.at[2] - st.at[2])).toBeLessThanOrEqual(1.5 * st.size + 4 + 1e-6); // (level: the park is a ship's height above its middle)
    const to = [st.at[0] - p.at[0], st.at[2] - p.at[2]];
    const l = Math.hypot(...to);
    expect((-Math.sin(p.heading) * to[0] - Math.cos(p.heading) * to[1]) / l).toBeGreaterThan(0.99);
    expect(poseFor('expanse-station')).toEqual(p);
    expect(Object.values(ENDLESS_POSES['expanse-station']).every((v) => !Array.isArray(v) || v.length === 3)).toBe(true);
    expect(JSON.stringify(ENDLESS_POSES['expanse-station'])).not.toMatch(/systems|stations|planets/);
  });
});

describe('the arrival’s pose (lane 4c)', () => {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // flight.js's project maths, from an eye looking at a point with y up, on a w × h canvas with the lens shift
  const seen = (point, eye, look, { w, h, rect }) => {
    const f = norm(sub(look, eye));
    const r = norm(cross(f, [0, 1, 0]));
    const u = cross(r, f);
    const d = sub(point, eye);
    const z = dot(d, f);
    const t = Math.tan((FOV * Math.PI) / 360);
    return { x: ((dot(d, r) / (z * t * (w / h)) + 1) / 2) * w + rect.sx, y: ((1 - dot(d, u) / (z * t)) / 2) * h + rect.sy, z };
  };

  it('is a desktop’s arrival, with no turn and its distance as made', () => {
    const p = poseFor('arrival');
    const { ship } = arrivalPark({ view: ARRIVAL_FRAME });
    expect(p).toMatchObject({ name: 'arrival', arrival: true });
    [ship.x, ship.y, ship.z].forEach((v, i) => expect(Math.abs(p.at[i] - v)).toBeLessThan(1e-9));
    expect(Math.abs(p.heading - ship.heading)).toBeLessThan(1e-12);
    expect(poseFor('arrival')).toEqual(p); // (the same each time)
  });

  it('frames it as the chase camera does: CHASE.dist behind and above the ship, looking CHASE.tilt down along the nose', () => {
    const p = poseFor('arrival');
    expect(len(sub(p.eye, p.at))).toBeCloseTo(CHASE.dist, 9);
    const view = norm(sub(p.look, p.eye));
    // (the nose pitched to frame Home, since the arrival became the start, 2026-12-17: level till then)
    expect(Math.asin(-view[1])).toBeCloseTo(CHASE.tilt - arrivalPark({ view: ARRIVAL_FRAME }).ship.pitch, 9);
    const nose = [-Math.sin(p.heading), 0, -Math.cos(p.heading)];
    expect(dot(norm([view[0], 0, view[2]]), nose)).toBeGreaterThan(1 - 1e-12);
    expect(dot(norm(sub(p.at, p.eye)), view)).toBeGreaterThan(0.99); // (the ship ahead of the eye, in the middle of the view)
  });

  it('sees Home, Earth, the giant and the stations where the arrival’s own shot has them, within 2% of the open part, the Sun out of shot above', () => {
    const p = poseFor('arrival');
    const shot = arrivalShot(arrivalPark({ view: ARRIVAL_FRAME }), ARRIVAL_FRAME);
    const { rect } = ARRIVAL_FRAME;
    const near = (a, b, what) => {
      expect(Math.abs(a.x - b.x) / rect.w, `${what} across`).toBeLessThanOrEqual(0.02);
      expect(Math.abs(a.y - b.y) / rect.h, `${what} down`).toBeLessThanOrEqual(0.02);
    };
    // (the shot opens on Home, the start's station, since 2026-12-17: on home, the ring's middle, where Earth is, till then)
    near(seen(POSITIONS.home, p.eye, p.look, ARRIVAL_FRAME), shot.world, 'Home');
    for (const id of STATIONS) near(seen(POSITIONS[id], p.eye, p.look, ARRIVAL_FRAME), shot.stations.find((s) => s.id === id), id);
    const sun = seen(SUN.at, p.eye, p.look, ARRIVAL_FRAME);
    const earth = seen(HOME_AT, p.eye, p.look, ARRIVAL_FRAME);
    // (Earth beside Home, in front; the giant out of the open part: it stood over Earth till 2026-12-17)
    const giant = seen(ARRIVAL_GIANT.at, p.eye, p.look, ARRIVAL_FRAME);
    expect(earth.z).toBeGreaterThan(0);
    expect(earth.x).toBeGreaterThan(rect.x);
    expect(earth.x).toBeLessThan(rect.x + rect.w);
    expect(giant.z <= 0 || giant.x < rect.x || giant.x > rect.x + rect.w).toBe(true);
    // (the Sun lights the opening from above, out of shot, at the ecliptic's real tilt: the orchestrator's ruling, 16 Dec)
    expect(sun.z <= 0 || sun.y + shot.sun.r < rect.y).toBe(true);
  });

  it('is a table of its own, named only: not one of the baseline’s or the endless space’s', () => {
    expect(FIRST_POSE_NAMES).toEqual(['arrival']);
    expect(Object.keys(FIRST_POSES)).toEqual(FIRST_POSE_NAMES);
    expect(Object.values(FIRST_POSES.arrival).every((v) => v === null || typeof v !== 'object')).toBe(true); // (no rows held: the park is made when asked)
    expect(POSE_NAMES).not.toContain('arrival');
    expect(ENDLESS_POSE_NAMES).not.toContain('arrival');
  });
});

describe('the sky’s poses', () => {
  it('are found from the space’s own numbers, the same each time, nose on what they look at', async () => {
    const { SKY_POSE_NAMES } = await import('./poses');
    const { HEART } = await import('./sky/place');
    const { regionLook } = await import('../../lib/space/gas');
    expect(SKY_POSE_NAMES).toEqual(['heartward', 'heart', 'region-edge', 'region-in', 'region-other', 'between', 'galaxy-near']);
    for (const n of SKY_POSE_NAMES) {
      const p = poseFor(n);
      expect(poseFor(n)).toEqual(p);
      for (const v of [...p.at, ...p.eye, ...p.look, p.heading]) expect(Number.isFinite(v)).toBe(true);
    }
    const toHeart = (n) => Math.hypot(HEART[0] - poseFor(n).at[0], HEART[2] - poseFor(n).at[2]);
    expect(toHeart('heart')).toBeLessThan(toHeart('heartward'));
    expect(toHeart('heartward')).toBeCloseTo(Math.hypot(HEART[0], HEART[2]) / 2, 0);
    const ahead = (p) => [-Math.sin(p.heading), -Math.cos(p.heading)];
    const h = poseFor('heartward');
    const l = Math.hypot(HEART[0] - h.at[0], HEART[2] - h.at[2]);
    expect((ahead(h)[0] * (HEART[0] - h.at[0]) + ahead(h)[1] * (HEART[2] - h.at[2])) / l).toBeGreaterThan(0.999);
    // (the same body from outside and from inside, and a reef's for the other)
    expect(poseFor('region-in').body).toBe(poseFor('region-edge').body);
    expect(poseFor('region-in').at[0]).toBeGreaterThan(poseFor('region-edge').at[0]);
    const [rx, rz] = poseFor('region-other').body.split(':')[1].split(',').map(Number);
    expect(regionLook(rx, rz).kind).toBe('reef');
    expect(poseFor('region-other').body).not.toBe(poseFor('region-edge').body);
    // (out between the galaxies: in none, so there is no band, only the deep field and the near galaxies)
    const { BAND_OUT, galaxyAt, discOver } = await import('./sky/place');
    const out = poseFor('between').at;
    expect(discOver(galaxyAt(out), out)).toBeGreaterThan(BAND_OUT[1]);
    // (and four reaches off a spiral, level with it, nose on its heart)
    const { galaxyById } = await import('../../lib/space/galaxies');
    const near = poseFor('galaxy-near');
    const g = galaxyById(near.galaxy);
    expect(g.kind).toBe('spiral');
    expect(Math.hypot(...g.at.map((v, i) => v - near.at[i])) / g.reach).toBeCloseTo(4, 6);
    expect(near.look).toEqual(g.at);
  });
});

describe('the light’s poses', () => {
  it('are found from the generator’s own rows, the same each time: an inner and an outer world of one star, two rogues, the Wanderer', async () => {
    const { LIGHT_POSE_NAMES } = await import('./poses');
    expect(LIGHT_POSE_NAMES).toEqual(['marvel', 'travel', 'travel-day', 'inner-world', 'outer-world', 'rogue-core', 'rogue-rim', 'wanderer', 'vesper', 'chorus', 'schism']);
    for (const n of LIGHT_POSE_NAMES) {
      const p = poseFor(n);
      expect(p, n).toBeTruthy();
      expect(poseFor(n)).toEqual(p);
      for (const v of [...p.at, ...p.eye, ...p.look, p.heading]) expect(Number.isFinite(v), n).toBe(true);
      // looking at the world, from outside it
      expect(Math.hypot(...p.at.map((v, i) => v - p.look[i])), n).toBeGreaterThan(50);
    }
    const inner = poseFor('inner-world');
    const outer = poseFor('outer-world');
    expect(inner.world).not.toBe(outer.world);
    expect(inner.world.split(':').slice(0, 2)).toEqual(outer.world.split(':').slice(0, 2));
    expect(poseFor('rogue-core').world).not.toBe(poseFor('rogue-rim').world);
    // (the rim's rogue is nine sectors out, past where any hand-made star's light is a sun's)
    expect(Math.hypot(...poseFor('rogue-rim').at)).toBeGreaterThan(8 * 120000);
    expect(poseFor('wanderer').world).toBe('wanderer');
    // a star's nearest world and its farthest, as any planet's pose
    expect(poseFor('marvel').planet).toBe('marvel');
    expect(poseFor('travel').planet).toBe('travel');
  });
});

describe('the night side’s poses', () => {
  it('put the ship behind a world, its own star past it, the camera looking at its dark side', async () => {
    const { NIGHT_POSE_NAMES } = await import('./poses');
    const { sunFor } = await import('./lighting');
    expect(NIGHT_POSE_NAMES).toEqual(['middleearth-night', 'inner-night']);
    const me = poseFor('middleearth-night');
    const planet = POSITIONS.middleearth;
    const star = sunFor('middleearth');
    const level = norm([star[0], 0, star[2]]);
    // (its own star, not the home sun's way: a fandom's world goes round a deep star)
    expect(dot(norm(sub(me.at, planet)), level)).toBeLessThan(-0.85);
    expect(dot(norm(sub(me.eye, planet)), level)).toBeLessThan(-0.85);
    expect(len(sub(me.at, planet)) / REACH.middleearth).toBeCloseTo(2.4, 1);
    expect(me.look).toEqual(planet);
    const inner = poseFor('inner-night');
    const s = fullSector(UNIVERSE, 1, 0, 0, { things: false }).systems[0];
    expect(inner.world).toBe(s.planets[0].id);
    expect(inner.world).toBe(poseFor('inner-world').world);
    const toStar = norm(sub([s.at[0], 0, s.at[2]], [inner.look[0], 0, inner.look[2]]));
    expect(dot(norm(sub([inner.at[0], 0, inner.at[2]], [inner.look[0], 0, inner.look[2]])), toStar)).toBeLessThan(-0.85);
  });
});

describe('the traced light’s pose', () => {
  it('parks the ship behind a world from its own star, one radius off the shadow’s axis: on its edge', async () => {
    const { TRACE_POSE_NAMES } = await import('./poses');
    const { sunFor } = await import('./lighting');
    const { byId } = await import('./universes');
    expect(TRACE_POSE_NAMES).toEqual(['middleearth-edge']);
    const me = poseFor('middleearth-edge');
    const planet = POSITIONS.middleearth;
    const star = sunFor('middleearth');
    const level = norm([star[0], 0, star[2]]);
    const off = sub(me.at, planet);
    const along = dot(off, level);
    expect(along).toBeLessThan(0); // (behind it)
    const across = Math.sqrt(Math.max(0, dot(off, off) - along * along));
    expect(across).toBeCloseTo(byId('middleearth').size, 6);
    expect(me.look).toEqual(me.at); // (on the hull, close)
    expect(len(sub(me.eye, me.at))).toBeLessThan(1.5);
  });
});

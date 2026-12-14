import { describe, expect, it } from 'vitest';
import { BAND, DOOR, GRADE, POOL, SHAPES, doorShare, gradeAt, gradeOf, isLive, lampNow, lampsOf, lightProblems, pickLamps, poolOf, pulseOf, reflectOf, rgbOf, sharesAt, smooth, waveOf } from './homeLights';
import { INDOORS } from './insideLight';
import { homeInteriorOf, homeThingsOf } from './homePlan';
import { STATIONS } from './home';

const plan = homeInteriorOf('experience');
const hall = plan.rooms.find((r) => r.id === 'hall');
const door = plan.doors.find((d) => d.id === 'lobby-hall');
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

describe('the pool', () => {
  it('has a row a quality level, never fewer lights on a higher one', () => {
    const levels = ['low', 'mid', 'high', 'ultra'];
    for (let i = 1; i < levels.length; i++) {
      expect(POOL[levels[i]].spots).toBeGreaterThanOrEqual(POOL[levels[i - 1]].spots);
      expect(POOL[levels[i]].points).toBeGreaterThanOrEqual(POOL[levels[i - 1]].points);
    }
    expect(POOL.low.shadow).toBe(false);
    expect(POOL.mid.shadow).toBe(false);
    expect(POOL.high.shadow).toBe(true);
    expect(POOL.ultra.shadow).toBe(true);
    expect(poolOf('nothing')).toBe(POOL.high);
  });
});

describe('a grade', () => {
  it('is the indoors’ three lights where a room says nothing', () => {
    const g = gradeOf({ id: 'x' }, 'hall', '#ff0000');
    expect(g.key).toBe(INDOORS.key.intensity);
    expect(g.fill).toBe(INDOORS.fill.intensity);
    expect(g.ambient).toBe(INDOORS.ambient.intensity);
    expect(g.exposure).toBe(1);
    expect(g.keyColour).toEqual(rgbOf(INDOORS.key.colour));
    // (the fill the station’s colour, lifted a quarter toward white: insideLight.js’s)
    expect(g.fillColour[0]).toBeCloseTo(1);
    expect(g.fillColour[1]).toBeCloseTo(0.25);
  });
  it('is the base under a room’s own', () => {
    const s = { id: 'x', grade: { base: { key: 1, haze: 0.5 }, rooms: { hall: { key: 0.3 } } } };
    expect(gradeOf(s, 'hall').key).toBe(0.3);
    expect(gradeOf(s, 'hall').haze).toBe(0.5);
    expect(gradeOf(s, 'bay').key).toBe(1);
    expect(gradeOf(s, 'bay').ambient).toBe(GRADE.ambient);
  });
  it('reads a colour as linear light', () => {
    expect(rgbOf('#ffffff')).toEqual([1, 1, 1]);
    expect(rgbOf('#000')).toEqual([0, 0, 0]);
    expect(rgbOf('#808080')[0]).toBeCloseTo(0.2159, 3);
    expect(rgbOf('nonsense')).toEqual([1, 1, 1]);
  });
  it('gives the reflections’ room the station’s colour where it names none', () => {
    expect(reflectOf({ id: 'x' }, '#ff0000').band).toEqual(rgbOf('#ff0000'));
    expect(reflectOf({ id: 'x', grade: { reflect: { band: '#00ff00', walls: '#ffffff' } } }, '#ff0000').band).toEqual(rgbOf('#00ff00'));
    expect(reflectOf({ id: 'x', grade: { reflect: { walls: '#ffffff' } } }).walls).toEqual([1, 1, 1]);
  });
});

describe('through a door', () => {
  it('the next room has half the light in the doorway and none DOOR away', () => {
    expect(doorShare(0)).toBe(0.5);
    expect(doorShare(DOOR)).toBe(0);
    expect(doorShare(DOOR * 4)).toBe(0);
    let was = 0.5;
    for (let u = 0; u <= DOOR; u += 0.05) {
      const s = doorShare(u);
      expect(s).toBeLessThanOrEqual(was + 1e-12);
      expect(s).toBeGreaterThanOrEqual(0);
      was = s;
    }
    expect(smooth(-1)).toBe(0);
    expect(smooth(2)).toBe(1);
  });
  it('the shares sum to one, all yours away from a door', () => {
    const mid = { x: hall.x, z: hall.z, room: 'hall' };
    expect(sharesAt(plan, mid)).toEqual({ hall: 1 });
    for (let dz = -DOOR - 1; dz <= DOOR + 1; dz += 0.25) {
      const me = { x: door.x + 0.4, z: door.z + dz, room: dz > 0 ? 'lobby' : 'hall' };
      const s = sharesAt(plan, me);
      expect(sum(s)).toBeCloseTo(1, 12);
      for (const v of Object.values(s)) expect(v).toBeGreaterThanOrEqual(0);
    }
  });
  it('is the same either side of the doorway: nothing jumps as you step through', () => {
    const a = sharesAt(plan, { x: door.x, z: door.z + 1e-6, room: 'lobby' });
    const b = sharesAt(plan, { x: door.x, z: door.z - 1e-6, room: 'hall' });
    expect(a.hall).toBeCloseTo(b.hall, 5);
    expect(a.lobby).toBeCloseTo(b.lobby, 5);
    expect(a.hall).toBeCloseTo(0.5, 5);
  });
  it('a wall beside the door is not the door', () => {
    const s = sharesAt(plan, { x: door.x + door.w / 2 + DOOR + 0.5, z: door.z - 0.9, room: 'hall' });
    expect(s).toEqual({ hall: 1 });
  });
  it('the grade eases from one room’s to the next, between the two all the way', () => {
    const s = { id: 'experience', grade: { rooms: { hall: { key: 0.3, exposure: 0.8 }, lobby: { key: 2, exposure: 1 } } } };
    let was = null;
    for (let dz = DOOR + 0.5; dz >= -DOOR - 0.5; dz -= 0.1) {
      const g = gradeAt(s, plan, { x: door.x, z: door.z + dz, room: dz > 0 ? 'lobby' : 'hall' });
      expect(g.key).toBeGreaterThanOrEqual(0.3 - 1e-9);
      expect(g.key).toBeLessThanOrEqual(2 + 1e-9);
      if (was !== null) {
        expect(g.key).toBeLessThanOrEqual(was + 1e-9); // (only ever toward the hall’s)
        expect(Math.abs(g.key - was)).toBeLessThan(0.1); // (no step: 3/(4R) of the gap a metre at most)
      }
      was = g.key;
    }
    expect(gradeAt(s, plan, { x: door.x, z: door.z + DOOR + 0.5, room: 'lobby' }).key).toBe(2);
    expect(gradeAt(s, plan, { x: door.x, z: door.z - DOOR - 0.5, room: 'hall' }).key).toBe(0.3);
    expect(gradeAt(s, plan, { x: door.x, z: door.z, room: 'hall' }).key).toBeCloseTo(1.15, 6);
  });
});

describe('which lamps the pool takes', () => {
  const row = (i) => ({ kind: 'spot', room: 'hall', at: [0, 6, hall.z - 14 + i * 4], to: [0, 0, hall.z - 14 + i * 4], colour: '#ffffff', strength: 100, reach: 10 });
  const lamps = lampsOf({ id: 'experience', hall: STATIONS.experience.hall, things() {}, lights: Array.from({ length: 8 }, (_, i) => row(i)) });
  const pool = { spots: 3, points: 1, shadow: true };
  it('makes each row whole', () => {
    expect(lamps).toHaveLength(8);
    expect(lamps[0].angle).toBeGreaterThan(0);
    expect(lamps[0].colour).toEqual([1, 1, 1]);
    expect(lamps[0].focus).toEqual({ x: 0, z: hall.z - 14 });
    expect(new Set(lamps.map((l) => l.id)).size).toBe(8);
  });
  it('never more than the pool has, the nearest first', () => {
    const got = pickLamps(lamps, pool, { x: 0, z: hall.z - 14, room: 'hall' });
    expect(got.spots).toHaveLength(3);
    expect(got.points).toHaveLength(0);
    expect(got.spots[0].lamp).toBe(lamps[0]);
    expect(got.spots[0].k).toBe(1);
  });
  it('every lamp where there are no more than the pool', () => {
    const got = pickLamps(lamps.slice(0, 2), pool, { x: 3, z: hall.z, room: 'hall' });
    expect(got.spots.map((s) => s.k)).toEqual([1, 1]);
  });
  it('a lamp leaves the pool at nothing: walked the hall’s length, no lamp’s light steps', () => {
    const k = new Map();
    let worst = 0;
    for (let z = hall.z - 15; z <= hall.z + 15; z += 0.02) {
      const got = pickLamps(lamps, pool, { x: 0.3, z, room: 'hall' });
      const now = new Map(got.spots.map((s) => [s.lamp.id, s.k]));
      for (const l of lamps) {
        const b = now.get(l.id) ?? 0;
        if (k.has(l.id)) worst = Math.max(worst, Math.abs(k.get(l.id) - b));
        k.set(l.id, b);
      }
    }
    // (smoothstep’s slope is 3/2 at most, the edge and the lamp each move 0.02 m a step: 2 · 0.02 · 1.5 / BAND)
    expect(worst).toBeLessThan((2 * 0.02 * 1.5) / BAND + 1e-9);
  });
  it('lights nothing of a room you are not in, and a room beyond a door only as you near it', () => {
    const far = pickLamps(lamps, pool, { x: 0, z: 10, room: 'bay' });
    expect(far.spots).toHaveLength(0);
    const at = pickLamps(lamps, pool, { x: door.x, z: door.z + 0.5, room: 'lobby' }, sharesAt(plan, { x: door.x, z: door.z + 0.5, room: 'lobby' }));
    expect(at.spots.length).toBeGreaterThan(0);
    for (const s of at.spots) expect(s.k).toBeLessThanOrEqual(0.5);
  });
  it('your shadow is the nearest spot’s, and gone halfway between two', () => {
    const under = pickLamps(lamps, pool, { x: 0, z: hall.z - 14 + 8, room: 'hall' });
    expect(under.shadow.lamp).toBe(lamps[2]);
    expect(under.shadow.k).toBe(1);
    const between = pickLamps(lamps, pool, { x: 0, z: hall.z - 14 + 10, room: 'hall' });
    expect(between.shadow.k).toBeCloseTo(0, 9);
    expect(pickLamps(lamps, { ...pool, shadow: false }, { x: 0, z: hall.z, room: 'hall' }).shadow).toBe(null);
  });
  it('a strip’s light is the point of it beside you', () => {
    const strip = lampsOf({ id: 'experience', hall: STATIONS.experience.hall, things() {}, lights: [{ kind: 'strip', room: 'hall', from: [0, hall.z - 10], to: [0, hall.z + 10], colour: '#ffffff', strength: 20, reach: 6 }] });
    const got = pickLamps(strip, pool, { x: 2, z: hall.z + 3, room: 'hall' });
    expect(got.points).toHaveLength(1);
    expect(got.points[0].at.x).toBe(0);
    expect(got.points[0].at.z).toBeCloseTo(hall.z + 3);
    const past = pickLamps(strip, pool, { x: 2, z: hall.z + 14, room: 'hall' });
    expect(past.points[0].at.z).toBeCloseTo(hall.z + 10);
  });
});

describe('every station’s own light', () => {
  for (const [id, station] of Object.entries(STATIONS))
    it(`${id}: its rows and grades are sound`, () => {
      const p = homeInteriorOf(id);
      expect(lightProblems(station, p, homeThingsOf(id, p, station))).toEqual([]);
    });
  it('says what is wrong with a row', () => {
    const bad = { id: 'experience', hall: STATIONS.experience.hall, things() {}, lights: [{ kind: 'spot', room: 'nowhere', at: [0, 1, 0], to: [0, 0, 0], strength: 1, reach: 1 }, { kind: 'point', room: 'hall', at: [0, 99, hall.z], strength: -1, reach: 4 }], grade: { rooms: { attic: {} }, base: { key: -1 } } };
    const said = lightProblems(bad);
    expect(said.some((s) => s.includes('no such room'))).toBe(true);
    expect(said.some((s) => s.includes('over the ceiling'))).toBe(true);
    expect(said.some((s) => s.includes('strength'))).toBe(true);
    expect(said.some((s) => s.includes('grade.rooms.attic'))).toBe(true);
    expect(said.some((s) => s.includes('base.key'))).toBe(true);
  });
  it('measures a raised room’s floor and ceiling from its own deck', () => {
    const raised = homeInteriorOf('resume').rooms.find((r) => (r.y ?? 0) > 0);
    const at = (y) => ({ kind: 'point', room: raised.id, at: [raised.x, y, raised.z], strength: 1, reach: 4 });
    const lit = (y) => lightProblems({ ...STATIONS.resume, lights: [at(y)], grade: undefined });
    expect(lit(raised.y + 1)).toEqual([]);
    expect(lit(raised.y + raised.h + 0.5).some((s) => s.includes('over the ceiling'))).toBe(true);
    expect(lit(raised.y - 1).some((s) => s.includes('under the floor'))).toBe(true);
  });
  it('Experience is lit as a museum: a warm spot a role’s case, the timeline’s glow, dark walls', () => {
    const lamps = lampsOf('experience');
    const cases = homeThingsOf('experience').props.filter((x) => x.piece === 'case');
    const spots = lamps.filter((l) => l.kind === 'spot');
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) expect(spots.some((s) => Math.hypot(s.to[0] - c.x, s.to[2] - c.z) < 1.5)).toBe(true);
    for (const s of spots) expect(s.colour[0]).toBeGreaterThan(s.colour[2]); // (warm)
    expect(lamps.some((l) => l.kind === 'strip')).toBe(true);
    expect(gradeOf('experience', 'hall').key).toBeLessThan(GRADE.key / 2);
    expect(gradeOf('experience', 'bay').key).toBe(GRADE.key);
  });
});

describe('a lamp that moves, pulses or answers a flag', () => {
  const station = (rows) => ({ id: 'x', lights: rows });
  const tiny = { rooms: [{ id: 'hall', x: 0, z: 0, w: 10, d: 10, h: 6 }], doors: [] };
  const one = (row) => lampsOf(station([row]), tiny)[0];
  const spot = { kind: 'spot', room: 'hall', at: [0, 5, 0], to: [0, 0, 0], colour: '#ffffff', strength: 100, reach: 8 };

  it('a wave stays in [−1, 1] whatever its shape', () => {
    for (const shape of SHAPES) for (let u = -3; u < 3; u += 0.0137) expect(Math.abs(waveOf(shape, u))).toBeLessThanOrEqual(1);
  });
  it('a pulse is 1 ± its depth, never below nothing, and held at its mean while calm', () => {
    const p = { period: 2, depth: 0.4 };
    for (let t = 0; t < 8; t += 0.05) {
      const f = pulseOf(p, t);
      expect(f).toBeGreaterThanOrEqual(0.6 - 1e-9);
      expect(f).toBeLessThanOrEqual(1.4 + 1e-9);
      expect(pulseOf({ ...p, depth: 1, shape: 'flicker' }, t)).toBeGreaterThanOrEqual(0);
      expect(pulseOf(p, t, true)).toBe(1);
    }
    expect(pulseOf(undefined, 3)).toBe(1);
    // (a sine's mean over its period is its own strength)
    let sum = 0;
    for (let i = 0; i < 400; i++) sum += pulseOf(p, (i / 400) * 2);
    expect(sum / 400).toBeCloseTo(1, 6);
  });
  it('a still row is itself, untouched', () => {
    const l = one(spot);
    expect(isLive(l)).toBe(false);
    expect(lampNow(l, 5)).toBe(l);
  });
  it('a path moves the lamp, its aim with it, and what it lights', () => {
    const l = one({ ...spot, path: (t) => ({ at: [t, 5, 0] }) });
    const n = lampNow(l, 2);
    expect(n.at).toEqual([2, 5, 0]);
    expect(n.to).toEqual([2, 0, 0]);
    expect(n.focus).toEqual({ x: 2, z: 0 });
    expect(n.strength).toBe(100);
    expect(n.shine).toBe(100);
    // (its row is left as it was)
    expect(l.at).toEqual([0, 5, 0]);
  });
  it('a path’s k is how much of its light shows; the pool still takes it by where it is', () => {
    const l = one({ ...spot, path: (t, said) => ({ k: said.on ?? 0 }) });
    const n = lampNow(l, 0, { on: 0 });
    expect(n.shine).toBe(0);
    expect(n.strength).toBe(100);
    const got = pickLamps([n], { spots: 1, points: 0 }, { x: 0, z: 0, room: 'hall' });
    expect(got.spots[0].lamp).toBe(n);
    expect(lampNow(l, 0, { on: 0.5 }).shine).toBe(50);
  });
  it('a flag mixes the row from its off to its own', () => {
    const l = one({ kind: 'point', room: 'hall', at: [0, 3, 0], colour: '#00ff00', strength: 40, reach: 8, flag: 'core', off: { colour: '#ff0000', strength: 10 } });
    expect(lampNow(l, 0, { core: 0 }).colour).toEqual(rgbOf('#ff0000'));
    expect(lampNow(l, 0, { core: 0 }).shine).toBe(10);
    expect(lampNow(l, 0, { core: 1 }).colour).toEqual(rgbOf('#00ff00'));
    expect(lampNow(l, 0, { core: 1 }).shine).toBe(40);
    const half = lampNow(l, 0, { core: 0.5 });
    expect(half.shine).toBe(25);
    expect(half.colour[0]).toBeCloseTo(0.5);
    expect(half.colour[1]).toBeCloseTo(0.5);
    // (a flag nobody says: the row as written)
    expect(lampNow(l, 0, {}).shine).toBe(40);
    // (and past its ends, held to them)
    expect(lampNow(l, 0, { core: 3 }).shine).toBe(40);
  });
  it('the light given never passes its strength times 1 + depth, nor falls below nothing', () => {
    const l = one({ kind: 'point', room: 'hall', at: [0, 3, 0], colour: '#ffffff', strength: 40, reach: 8, pulse: { period: 0.3, depth: 0.5, shape: 'flicker' }, path: (t) => ({ k: (Math.sin(t) + 1) / 2 }), flag: 'f', off: { strength: 60 } });
    for (let t = 0; t < 20; t += 0.07)
      for (const f of [0, 0.3, 1]) {
        const n = lampNow(l, t, { f });
        expect(n.shine).toBeGreaterThanOrEqual(0);
        expect(n.shine).toBeLessThanOrEqual(60 * 1.5 + 1e-9);
      }
  });
  it('says what is wrong with a row that moves or pulses', () => {
    const bad = (row) => lightProblems(station([row]), tiny);
    expect(bad({ ...spot, path: (t) => ({ at: [t, 5, 0] }) }).some((s) => s.includes('moves out of its room'))).toBe(true);
    expect(bad({ ...spot, path: () => ({ at: [0, 9, 0] }) }).some((s) => s.includes('over the ceiling'))).toBe(true);
    expect(bad({ ...spot, path: () => ({ k: 2 }) }).some((s) => s.includes('k is 0 to 1'))).toBe(true);
    expect(bad({ ...spot, path: 'crane' }).some((s) => s.includes('path is'))).toBe(true);
    expect(bad({ ...spot, pulse: { period: 0 } }).some((s) => s.includes('period'))).toBe(true);
    expect(bad({ ...spot, pulse: { period: 1, depth: 2 } }).some((s) => s.includes('depth'))).toBe(true);
    expect(bad({ ...spot, pulse: { period: 1, shape: 'strobe' } }).some((s) => s.includes('shape'))).toBe(true);
    expect(bad({ ...spot, off: { strength: 1 } }).some((s) => s.includes('off without a flag'))).toBe(true);
    expect(bad({ kind: 'strip', room: 'hall', from: [0, 0], to: [1, 0], strength: 1, reach: 2, path: () => ({}) }).some((s) => s.includes('strip does not move'))).toBe(true);
    // (a spot that turns draws its own look, or none)
    const turning = { ...spot, path: (t) => ({ to: [Math.sin(t) * 3, 0, 0] }) };
    expect(bad(turning).some((s) => s.includes('turns on its path'))).toBe(true);
    expect(bad({ ...turning, fitting: false, cone: 0, pool: 0 })).toEqual([]);
    expect(bad({ ...spot, path: (t) => ({ at: [Math.sin(t) * 3, 5, 0] }), pulse: { period: 2 }, flag: 'f', off: { colour: '#ff0000', strength: 3 } })).toEqual([]);
  });
});

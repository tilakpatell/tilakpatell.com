import { describe, expect, it, vi } from 'vitest';
import { AXES, KEYS, SHARED_KEYS } from './keys';
import { BOARD, DOWN_KEYS, LEAVE_FADE, STEP_OUT, TOUCH_WORDS, WALK_AXES, WALK_KEYS, createFlightLanding, flyKeys, pressed, walkInput } from './landing';
import { createFooting } from './footing';
import { LAND, LEAVE, LIFT, TOUCH } from '../../../lib/land/flight/touchdown';
import { FOOT_WORDS, LAND_WORDS, createJump } from '../../universe/shared/foot';

// a flat field at 40 m, a generated place's spec, the universe's walk over it
const FLAT = 40;
const flat = { heightAt: () => FLAT };
const SPEC = { id: 'e:1,0:0:1', name: 'Selimo', water: null };

// the landing on a fake clock, its tells kept; a frame's snapshot is the
// runtime's, its keys bound as the phase binds them: `held` the codes down,
// `press` those that went down this frame
function rig({ field = flat, walkable = true, canLeave = true, climbOut = false, spec = SPEC, who = () => null, crew = () => null, solidsAt } = {}) {
  const told = [];
  let t = 0;
  const groundAt = (x, z) => field.heightAt(x, z);
  const footing = createFooting(spec, { heightAt: groundAt });
  const landing = createFlightLanding({ spec, field, groundAt, footing, walkable, canLeave, climbOut, who, crew, solidsAt, tell: (type, data) => told.push({ type, ...data }), now: () => t });
  let ship = { x: 0, y: FLAT + 300, z: 0, pitch: 0, yaw: 0, roll: 0, speed: 100 };
  const r = {
    landing,
    told,
    footing,
    walker: null,
    get ship() {
      return ship;
    },
    set ship(s) {
      ship = { ...ship, ...s };
    },
    step(dt = 0.1, { held = [], press = [], stick = { x: 0, y: 0 }, touch = 0, pad = null, tapped = {} } = {}) {
      t += dt;
      const { keys, axes } = landing.keys();
      const down = new Set([...held, ...press]);
      const action = (name) => (keys[name] ?? []).some((c) => down.has(c));
      const axis = (name) => (axes[name] ? (action(axes[name][1]) ? 1 : 0) - (action(axes[name][0]) ? 1 : 0) : 0);
      const out = landing.step(ship, { keys: down, pressed: new Set(press), action, axis, stick, pad, tapped }, dt, touch);
      ship = out.ship;
      r.walker = out.walker;
      return out;
    },
    // frames of 0.1 s until the phase is `phase`, or `limit` of them
    until(phase, limit = 400, opts) {
      for (let i = 0; i < limit && landing.phase !== phase; i++) r.step(0.1, opts);
      return landing.phase;
    },
    // the phases the page was told, in order, each change once
    phases: () => told.filter((e) => e.type === 'landing').map((e) => e.phase).filter((p, i, all) => i === 0 || all[i - 1] !== p),
  };
  return r;
}

// parked: set down on the flat ground from 300 m
function parked(opts) {
  const r = rig(opts);
  r.step(0.1, { press: ['KeyL'] });
  r.until('down');
  return r;
}

describe('the flight’s landing: its keys', () => {
  it('flies with exactly today’s keys on a named world, and adds L and T where it can', () => {
    expect(flyKeys({ walkable: false, canLeave: false })).toEqual({ ...KEYS, ...SHARED_KEYS });
    expect(flyKeys({ walkable: true, canLeave: false })).toEqual({ ...KEYS, ...SHARED_KEYS, land: ['KeyL'] });
    expect(flyKeys({ walkable: true, canLeave: true })).toEqual({ ...KEYS, ...SHARED_KEYS, land: ['KeyL'], takeoff: ['KeyT'] });
    expect(DOWN_KEYS).toEqual({ out: ['KeyG'], takeoff: ['KeyT'], faster: KEYS.faster, rise: ['KeyS', 'ArrowDown'] });
    expect(Object.keys(WALK_KEYS).sort()).toEqual(['back', 'board', 'forward', 'jump', 'left', 'right', 'run', 'shoot', 'stepL', 'stepR', 'swap']);
    expect(WALK_AXES).toEqual({ move: ['back', 'forward'], turn: ['left', 'right'], strafe: ['stepL', 'stepR'] });
    expect(LEAVE_FADE).toBe(0.6);
    expect(BOARD).toBe(14);
    expect(STEP_OUT).toEqual({ side: 9, back: 2 });
  });

  it('reads a press, never a key held', () => {
    expect(pressed({ pressed: new Set(['KeyG']) }, ['KeyG'])).toBe(true);
    expect(pressed({ keys: new Set(['KeyG']), pressed: new Set() }, ['KeyG'])).toBe(false);
    expect(pressed(null, ['KeyG'])).toBe(false);
    expect(pressed({ pressed: null }, ['KeyG'])).toBe(false);
  });

  it('walks from the keys and the stick, a jump once a press', () => {
    const snap = (held, stick = { x: 0, y: 0 }) => {
      const action = (name) => (WALK_KEYS[name] ?? []).some((c) => held.includes(c));
      return { action, axis: (n) => (action(WALK_AXES[n][1]) ? 1 : 0) - (action(WALK_AXES[n][0]) ? 1 : 0), stick };
    };
    const jump = createJump();
    expect(walkInput(snap(['KeyW', 'ShiftLeft']), jump)).toMatchObject({ move: 1, turn: 0, strafe: 0, run: true });
    expect(walkInput(snap(['KeyA', 'KeyE']), jump)).toMatchObject({ move: 0, turn: -1, strafe: 1, run: false });
    // (the stick: up walks on, to the side turns, as it flies the ship)
    expect(walkInput(snap([], { x: 0.5, y: -0.5 }), jump)).toMatchObject({ move: 0.5, turn: 0.5 });
    expect(walkInput(snap(['KeyW'], { x: 0, y: -1 }), jump).move).toBe(1);
    // (the jump is createJump's: one a key-down)
    const once = createJump();
    const first = walkInput(snap(['Space']), once).jump;
    expect(first).toBe(once.press);
    once.press.ground(true, 0.01);
    expect(once.press.take()).toBe(true);
    walkInput(snap(['Space']), once);
    once.press.ground(true, 0.01);
    expect(once.press.take()).toBe(false);
  });
});

describe('the flight’s landing', () => {
  it('lands, gets out and boards again with controller presses', () => {
    const r = rig();
    r.step(0.1, { tapped: { x: true } });
    expect(r.landing.phase).toBe('land');
    r.until('down');
    r.step(0.1, { tapped: { x: true } });
    expect(r.landing.phase).toBe('walk');
    r.step(0.1, { tapped: { x: true } });
    expect(r.landing.phase).toBe('down');
  });

  it('sets down where L finds flat ground, and only low and slow', () => {
    const r = rig();
    r.ship = { y: FLAT + 600 };
    r.step(0.1, { press: ['KeyL'] });
    expect(r.landing.phase).toBe('fly');
    expect(r.landing.land()).toBeNull();
    r.ship = { y: FLAT + 300, speed: 200 };
    r.step(0.1, { press: ['KeyL'] });
    expect(r.landing.phase).toBe('fly');
    expect(r.landing.info().can.land).toBe(false);
    r.ship = { x: 12, z: -7, speed: 100 };
    r.step();
    expect(r.landing.info().can.land).toBe(true);
    expect(r.landing.land()).toEqual([12, -7]);
    expect(r.landing.phase).toBe('land');
    // (on the wall clock: still coming down a frame short of the path's end)
    for (let i = 0; i < Math.round((LAND.glide + LAND.settle) / 0.1) - 1; i++) r.step();
    expect(r.landing.phase).toBe('land');
    r.until('down');
    expect(r.landing.phase).toBe('down');
    // (the flat ground's nearest spot is where it was pressed)
    expect(r.ship).toMatchObject({ x: 12, z: -7, speed: 0, pitch: 0, roll: 0 });
    expect(r.ship.y).toBeCloseTo(FLAT + LAND.rest, 9);
    // (and held there, parked)
    for (let i = 0; i < 30; i++) r.step();
    expect(r.ship.y).toBeCloseTo(FLAT + LAND.rest, 9);
    expect(r.landing.land()).toBeNull();
  });

  it('says when there’s nowhere flat, in its line alone', () => {
    const r = rig({ field: { heightAt: (x) => x } });
    r.step();
    const landings = () => r.told.filter((e) => e.type === 'landing').length;
    const was = landings();
    r.step(0.1, { press: ['KeyL'] });
    expect(r.landing.phase).toBe('fly');
    expect(r.told.filter((e) => e.type === 'toast').map((e) => e.text)).toEqual([LAND_WORDS.rough]);
    // (the HUD shows nothing for it but the line: it's told no `rough`, and no 'landing' for one,
    // neither as L is refused nor as the ship flies on past the grid's step)
    expect(r.landing.info()).not.toHaveProperty('rough');
    r.ship = { x: LAND.step + 1 };
    r.step();
    expect(landings()).toBe(was);
    expect(r.landing.info().can.land).toBe(true);
    expect(r.landing.land()).toBeNull();
  });

  it('walks round what stands on the ground, never through it', () => {
    // (a tree's trunk 2 m round, 12 m ahead of where the walker steps out, and the walk straight at it)
    let tree = null;
    const asked = [];
    const r = rig({ solidsAt: (x, z, y) => (asked.push([x, z, y]), tree ? [tree] : []) });
    r.step(0.1, { press: ['KeyL'] });
    r.until('down');
    r.step(0.1, { press: ['KeyG'] });
    const at = r.footing.at(r.walker);
    const yaw = r.footing.yaw(r.walker);
    const ahead = [-Math.sin(yaw), -Math.cos(yaw)];
    tree = { x: at[0] + ahead[0] * 12, z: at[2] + ahead[1] * 12, r: 2 };
    for (let i = 0; i < 120; i++) r.step(0.1, { held: ['KeyW'] });
    const now = r.footing.at(r.walker);
    expect(Math.hypot(now[0] - tree.x, now[2] - tree.z)).toBeGreaterThanOrEqual(tree.r);
    // (asked where the walker stands, its feet's height with it)
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.at(-1)[2]).toBeCloseTo(FLAT, 6);
  });

  it('gets out, walks, and gets back in only by the ship', () => {
    for (const yaw of [0, Math.PI / 2, -2.2]) {
      const r = rig();
      r.ship = { yaw };
      r.step(0.1, { press: ['KeyL'] });
      r.until('down');
      const ship = r.ship;
      expect(r.landing.info().can).toMatchObject({ out: true, takeoff: true, in: false, land: false });
      r.step(0.1, { press: ['KeyG'] });
      expect(r.landing.phase).toBe('walk');
      // 9 m to the ship's left and 2 m back (its nose is −sin yaw, −cos yaw), facing as it does
      const at = r.footing.at(r.walker);
      const left = [-Math.cos(ship.yaw), Math.sin(ship.yaw)];
      const back = [Math.sin(ship.yaw), Math.cos(ship.yaw)];
      expect(at[0]).toBeCloseTo(ship.x + left[0] * STEP_OUT.side + back[0] * STEP_OUT.back, 3);
      expect(at[2]).toBeCloseTo(ship.z + left[1] * STEP_OUT.side + back[1] * STEP_OUT.back, 3);
      expect(at[1]).toBeCloseTo(FLAT, 9);
      const turn = (r.footing.yaw(r.walker) - ship.yaw + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      expect(Math.abs(turn)).toBeLessThan(1e-3);
      expect(r.landing.info().can.in).toBe(true);
      expect(r.landing.info().back.dist).toBeCloseTo(Math.hypot(STEP_OUT.side, STEP_OUT.back), 2);
      // G 40 m off does nothing
      r.landing.teleport(ship.x + 40, ship.z);
      expect(r.landing.info().can.in).toBe(false);
      r.step(0.1, { press: ['KeyG'] });
      expect(r.landing.phase).toBe('walk');
      expect(r.landing.board()).toBe(false);
      // within BOARD it gets back in
      r.landing.teleport(ship.x + BOARD - 1, ship.z);
      r.step(0.1, { press: ['KeyG'] });
      expect(r.landing.phase).toBe('down');
      expect(r.walker).toBeNull();
      expect(r.ship).toEqual(ship);
    }
  });

  it('walks round the parked ship, never into it', () => {
    const r = parked();
    const ship = r.ship;
    r.landing.out();
    expect(r.landing.phase).toBe('walk');
    // (stood 20 m behind the ship's middle, walking straight at it)
    r.landing.teleport(ship.x, ship.z + 20);
    let nearest = Infinity;
    for (let i = 0; i < 200; i++) {
      r.step(0.05, { held: ['KeyW'] });
      const at = r.footing.at(r.walker);
      nearest = Math.min(nearest, Math.hypot(at[0] - ship.x, at[2] - ship.z));
    }
    expect(nearest).toBeGreaterThanOrEqual(6 - 1e-6);
    expect(r.ship).toEqual(ship);
  });

  it('acts on a press, never while held', () => {
    // G held for ten frames from 'down': one way out
    const g = parked();
    const was = g.phases().length;
    for (let i = 0; i < 10; i++) g.step(0.1, { held: ['KeyG'], press: i === 0 ? ['KeyG'] : [] });
    expect(g.landing.phase).toBe('walk');
    expect(g.phases().slice(was)).toEqual(['walk']);
    // L held: one landing, never begun again
    const l = rig();
    l.step();
    const from = l.phases().length;
    for (let i = 0; i < 10; i++) l.step(0.1, { held: ['KeyL'], press: i === 0 ? ['KeyL'] : [] });
    expect(l.phases().slice(from)).toEqual(['land']);
    expect(l.until('down')).toBe('down');
    // T held from 'down': one lift
    const t = parked();
    const before = t.phases().length;
    for (let i = 0; i < 10; i++) t.step(0.1, { held: ['KeyT'], press: i === 0 ? ['KeyT'] : [] });
    expect(t.phases().slice(before)).toEqual(['lift']);
  });

  it('takes off and climbs out to orbit, telling the page once', () => {
    const r = parked();
    const y0 = r.ship.y;
    r.step(0.1, { press: ['KeyT'] });
    expect(r.landing.phase).toBe('lift');
    // (straight up first)
    for (let i = 0; i < Math.round(LIFT.rise / 0.1); i++) r.step();
    expect(r.ship.y - y0).toBeCloseTo(LIFT.up, 6);
    expect(r.until('leave')).toBe('leave');
    for (let i = 0; i < 40; i++) r.step();
    expect(r.told.filter((e) => e.type === 'leave')).toHaveLength(1);
    expect(r.told.filter((e) => e.type === 'toast' && e.text === LAND_WORDS.leaving(SPEC.name))).toHaveLength(1);
    expect(r.phases().slice(-3)).toEqual(['down', 'lift', 'leave']);
    // (and held, out of reach of the keys)
    expect(r.landing.keys()).toEqual({ keys: {}, axes: {} });
  });

  it('flies on from the ground', () => {
    for (const how of [{ press: ['ShiftLeft'] }, { touch: 1 }]) {
      const r = parked();
      r.step(0.1, how);
      expect(r.landing.phase).toBe('lift');
      expect(r.until('fly')).toBe('fly');
      expect(r.phases()).not.toContain('leave');
      expect(r.told.filter((e) => e.type === 'leave')).toHaveLength(0);
      // (flying, climbing away, with the speed the climb gave it)
      expect(r.ship.speed).toBeGreaterThan(0);
      expect(r.ship.pitch).toBeGreaterThan(0.8);
    }
  });

  it('lifts off on a press of the touch throttle, never on one still held as it settles', () => {
    const r = rig();
    r.step(0.1, { press: ['KeyL'], touch: 1 });
    expect(r.until('down', 400, { touch: 1 })).toBe('down');
    for (let i = 0; i < 10; i++) r.step(0.1, { touch: 1 });
    expect(r.landing.phase).toBe('down');
    r.step(0.1, { touch: 0 });
    expect(r.landing.phase).toBe('down');
    r.step(0.1, { touch: 1 });
    expect(r.landing.phase).toBe('lift');
  });

  it('leaves the air by climbing when it came from the universe, or at once from the menu', () => {
    const r = rig({ climbOut: true });
    r.ship = { y: FLAT + LEAVE.alt - 1 };
    r.step();
    expect(r.landing.phase).toBe('fly');
    r.ship = { y: FLAT + LEAVE.alt };
    r.step();
    expect(r.landing.phase).toBe('leave');
    expect(r.told.filter((e) => e.type === 'leave')).toHaveLength(1);
    const m = rig({ climbOut: true });
    m.step();
    expect(m.landing.info().can.leave).toBe(true);
    expect(m.landing.takeoff()).toBe(true);
    expect(m.landing.phase).toBe('leave');
    const k = rig({ climbOut: true });
    k.step(0.1, { press: ['KeyT'] });
    expect(k.landing.phase).toBe('leave');
  });

  it('keeps the sky open for a flight it didn’t come down to', () => {
    const r = rig({ climbOut: false });
    r.ship = { y: FLAT + LEAVE.alt * 2 };
    for (let i = 0; i < 20; i++) r.step();
    expect(r.landing.phase).toBe('fly');
    expect(r.landing.takeoff()).toBe(true);
    expect(r.landing.phase).toBe('leave');
  });

  it('never lands on or leaves a named world', () => {
    const r = rig({ walkable: false, canLeave: false, climbOut: false, spec: { id: 'hoth', name: 'Hoth', water: null } });
    r.step(0.1, { press: ['KeyL'] });
    r.step(0.1, { press: ['KeyT'] });
    expect(r.landing.land()).toBeNull();
    expect(r.landing.takeoff()).toBe(false);
    r.ship = { y: FLAT + LEAVE.alt * 3 };
    r.step();
    expect(r.landing.phase).toBe('fly');
    expect(r.landing.info().can).toMatchObject({ land: false, leave: false });
    expect(r.landing.keys()).toEqual({ keys: { ...KEYS, ...SHARED_KEYS }, axes: AXES });
    expect(r.told.filter((e) => e.type !== 'landing')).toEqual([]);
  });

  it('gives each phase its own keys', () => {
    const r = rig();
    r.step();
    const fly = r.landing.keys();
    for (const k of ['jump', 'board', 'stepL', 'stepR', 'out', 'forward']) expect(fly.keys[k], k).toBeUndefined();
    expect(fly.keys.fire).toEqual(['Space']);
    expect(fly.axes).toEqual(AXES);
    r.step(0.1, { press: ['KeyL'] });
    expect(r.landing.keys()).toEqual({ keys: {}, axes: {} });
    r.until('down');
    expect(Object.keys(r.landing.keys().keys).sort()).toEqual(['faster', 'out', 'rise', 'takeoff']);
    expect(r.landing.keys().axes).toEqual({});
    r.step(0.1, { press: ['KeyG'] });
    const walk = r.landing.keys();
    for (const k of ['fire', 'build', 'unbuild', 'faster', 'land', 'takeoff', 'noseDown']) expect(walk.keys[k], k).toBeUndefined();
    expect(walk).toEqual({ keys: WALK_KEYS, axes: WALK_AXES });
    // (no code is bound twice in any phase)
    for (const { keys } of [fly, walk, { keys: DOWN_KEYS }]) {
      const codes = Object.values(keys).flat();
      expect(new Set(codes).size, JSON.stringify(keys)).toBe(codes.length);
    }
    r.landing.board();
    r.step(0.1, { press: ['ShiftLeft'] });
    expect(r.landing.keys()).toEqual({ keys: {}, axes: {} });
  });

  it('tells the page what it can do as it changes, at most four times a second', () => {
    const r = parked();
    r.landing.out();
    r.step();
    const from = r.told.length;
    for (let i = 0; i < 40; i++) r.step(0.05, { held: ['KeyW'] });
    const tells = r.told.slice(from).filter((e) => e.type === 'landing');
    expect(tells.length).toBeGreaterThan(2);
    expect(tells.length).toBeLessThanOrEqual(2 * 4 + 1);
    // (the way back, on the chart)
    const at = r.footing.at(r.walker);
    expect(r.landing.info().back.dist).toBeCloseTo(Math.hypot(at[0] - r.ship.x, at[2] - r.ship.z), 9);
    expect(tells.at(-1)).toMatchObject({ phase: 'walk', back: { dist: expect.any(Number) } });
  });

  it('weighs what it would tell field by field, never writing it out each frame', () => {
    let who = null;
    const named = rig({ walkable: false, canLeave: false, spec: { id: 'hoth', name: 'Hoth', water: null } });
    const walking = parked({ who: () => who });
    walking.landing.out();
    const json = vi.spyOn(JSON, 'stringify');
    try {
      for (let i = 0; i < 20; i++) named.step();
      for (let i = 0; i < 20; i++) walking.step(0.05, { held: ['KeyW'] });
      expect(json).not.toHaveBeenCalled();
    } finally {
      json.mockRestore();
    }
    expect(named.told.filter((e) => e.type === 'landing')).toHaveLength(1);
    // (each field still told as it changes: who stepped out, once the crew's face is in)
    who = 'Millennium Falcon';
    for (let i = 0; i < 6; i++) walking.step(0.05);
    expect(walking.told.filter((e) => e.type === 'landing').at(-1)).toMatchObject({ phase: 'walk', ship: 'Millennium Falcon' });
  });

  it('tells the HUD who’s out, and again when the other one is played', () => {
    let crew = { who: 'Rick', mate: 'Morty', armed: true };
    const r = rig({ crew: () => crew });
    expect(r.landing.info().crew).toBeNull(); // (flying: nobody's out)
    r.step(0.1, { press: ['KeyL'] });
    r.until('down');
    r.step(0.1, { press: ['KeyG'] });
    expect(r.landing.phase).toBe('walk');
    expect(r.landing.info().crew).toEqual(crew);
    for (let i = 0; i < 4; i++) r.step(0.3);
    const before = r.told.filter((e) => e.type === 'landing').length;
    r.step(0.3);
    expect(r.told.filter((e) => e.type === 'landing')).toHaveLength(before); // (nothing changed: nothing told)
    crew = { who: 'Morty', mate: 'Rick', armed: true };
    r.step(0.3);
    expect(r.told.filter((e) => e.type === 'landing')).toHaveLength(before + 1);
    expect(r.told.at(-1).crew).toEqual(crew);
  });

  it('walks round the ship with one list of what’s in the way, where the ship is', () => {
    const r = parked();
    const step = r.footing.step;
    const lists = [];
    r.footing.step = (w, input, dt, obstacles) => {
      lists.push(obstacles);
      return step(w, input, dt, obstacles);
    };
    r.landing.out();
    for (let i = 0; i < 3; i++) r.step(0.05, { held: ['KeyW'] });
    expect(lists).toHaveLength(3);
    expect(lists[2]).toBe(lists[0]);
    expect(lists[0]).toEqual([{ x: r.ship.x, z: r.ship.z, r: 6 }]);
  });

  it('works out where the walker is once a step, for all that reads it', () => {
    const r = parked();
    const at = r.footing.at;
    let asked = 0;
    r.footing.at = (w) => (asked++, at(w));
    r.landing.out();
    expect(asked).toBe(1);
    expect(r.landing.at()).toEqual(at(r.landing.walker));
    for (let i = 0; i < 20; i++) {
      asked = 0;
      const out = r.step(0.05, { held: ['KeyW'] });
      // (its own, the HUD's way back, and what's told: four times a second, a step in five here)
      expect(asked, `step ${i}`).toBe(1);
      expect(out.place).toEqual(at(out.walker));
      // (and read between steps, as the origin and the checks do, from there)
      expect(r.landing.at()).toEqual(out.place);
      expect(r.landing.info().back.dist).toBeCloseTo(Math.hypot(out.place[0] - r.ship.x, out.place[2] - r.ship.z), 9);
      expect(asked, `step ${i}`).toBe(1);
    }
    expect(r.told.filter((e) => e.type === 'landing').length).toBeGreaterThan(2);
    r.landing.teleport(r.ship.x + 30, r.ship.z);
    expect(r.landing.at()).toEqual(at(r.landing.walker));
    expect(r.landing.board()).toBe(false);
    r.landing.teleport(r.ship.x + 8, r.ship.z);
    expect(r.landing.board()).toBe(true);
    expect(r.landing.at()).toBeNull();
    expect(r.step().place).toBeNull();
  });

  it('walks at the universe’s pace on the flight’s ground', () => {
    const r = parked();
    r.landing.out();
    const a = r.footing.at(r.landing.walker);
    for (let i = 0; i < 100; i++) r.step(0.05, { held: ['KeyW'] });
    const b = r.footing.at(r.walker);
    const gone = Math.hypot(b[0] - a[0], b[2] - a[2]);
    // (five seconds of the universe's walk, its first steps speeding up)
    expect(gone).toBeGreaterThan(5 * 1.6);
    expect(gone).toBeLessThan(5 * 1.8 + 1e-6);
    expect(b[1]).toBeCloseTo(FLAT, 9);
  });

  it('answers the HUD’s buttons as it answers the keys', () => {
    const r = rig();
    r.step();
    expect(r.landing.land()).toEqual([0, 0]);
    r.until('down');
    expect(r.landing.out()).toBe(true);
    expect(r.landing.out()).toBe(false);
    expect(r.landing.board()).toBe(true);
    expect(r.landing.takeoff()).toBe(true);
    expect(r.landing.phase).toBe('lift');
    expect(FOOT_WORDS.takeoff).toBe('Take off');
  });
});

describe('the flight’s landing by hand', () => {
  const low = { y: FLAT + 4, speed: 10, pitch: 0, vy: -5 };

  it('lets a slow, level ship down onto flat ground and parks it there', () => {
    const r = rig();
    r.ship = low;
    expect(r.landing.touch(r.ship)).toBe(true);
    expect(r.landing.phase).toBe('land');
    expect(r.told.some((e) => e.type === 'toast' && e.text === TOUCH_WORDS.down)).toBe(true);
    r.step(TOUCH + 0.1);
    expect(r.landing.phase).toBe('down');
    expect(r.ship.y).toBeCloseTo(FLAT + LAND.rest, 6);
    expect(r.ship.x).toBe(0);
  });

  it('won’t touch down fast, nose-down, on rough ground, or where nobody lands', () => {
    const fast = rig();
    expect(fast.landing.touch({ ...fast.ship, ...low, speed: 200 })).toBe(false);
    const dive = rig();
    expect(dive.landing.touch({ ...dive.ship, ...low, pitch: -0.8 })).toBe(false);
    const rough = rig({ field: { heightAt: (x) => x * 0.6 } });
    expect(rough.landing.touch({ ...rough.ship, ...low })).toBe(false);
    expect(rough.told.filter((e) => e.type === 'toast' && e.text === LAND_WORDS.rough)).toHaveLength(1);
    // (said once in a while, not every frame it skims)
    expect(rough.landing.touch({ ...rough.ship, ...low })).toBe(false);
    expect(rough.told.filter((e) => e.type === 'toast' && e.text === LAND_WORDS.rough)).toHaveLength(1);
    const named = rig({ walkable: false, canLeave: false });
    expect(named.landing.touch({ ...named.ship, ...low })).toBe(false);
    expect(named.landing.phase).toBe('fly');
  });

  it('rises straight up off the ground into a hover on S, and flies from there', () => {
    const r = parked();
    expect(r.landing.info().can.rise).toBe(true);
    const at = { ...r.ship };
    r.step(0.1, { press: ['KeyS'] });
    expect(r.landing.phase).toBe('lift');
    r.until('fly');
    expect(r.ship.y).toBeCloseTo(at.y + LIFT.up, 6);
    expect(r.ship.x).toBeCloseTo(at.x, 6);
    expect(r.ship.speed).toBe(0);
  });
});

describe('the arrival: the way in flown before the stick is handed over', () => {
  // an arrival as ./arrive/plan.js gives one: a path on the clock, its end, and when the stick may be had
  const fake = ({ T = 3, still = null, end = 'fly' } = {}) => ({
    kind: end === 'down' ? 'crash' : 'smooth',
    T,
    still,
    at: (t) => ({ ship: { x: 0, y: FLAT + 300 - t * 10, z: -t * 100, pitch: -0.2, yaw: 0, roll: 0.1, speed: 100 }, camera: end === 'down' ? { at: [0, 0, 0], look: [0, 0, -1], fov: 56 } : null, beat: t < 1 ? 'out' : 'dive' }),
    end: { phase: end, ship: end === 'down' ? { x: 5, y: FLAT + 2.5, z: -300, pitch: 0, yaw: 1, roll: 0, speed: 0, vy: 0 } : { x: 0, y: FLAT + 270, z: -300, pitch: -0.16, yaw: 0, roll: 0, speed: 110, vy: -17 } },
  });

  it('flies its own path, no key acting and the HUD offering nothing, then hands over to flight at its end', () => {
    const r = rig();
    expect(r.landing.arrive(fake())).toBe(true);
    expect(r.landing.phase).toBe('arrive');
    // (its clock starts with its first step: the first frame shown, whatever the readying took)
    r.step(5);
    expect(r.ship.z).toBeCloseTo(0, 6);
    r.step(0.5, { press: ['KeyL', 'KeyT', 'KeyG'], tapped: { x: true, y: true } });
    expect(r.landing.phase).toBe('arrive');
    expect(r.ship.z).toBeCloseTo(-50, 6);
    expect(r.landing.arriving()).toMatchObject({ beat: 'out', kind: 'smooth' });
    const told = r.told.filter((e) => e.type === 'landing').at(-1);
    expect(told.phase).toBe('arrive');
    expect(Object.values(told.can).some(Boolean)).toBe(false);
    r.until('fly', 40);
    expect(r.ship).toMatchObject({ x: 0, y: FLAT + 270, z: -300, speed: 110 });
    expect(r.landing.arriving()).toBeNull();
    expect(r.phases()).toEqual(['arrive', 'fly']);
  });

  it('hears every key while arriving, so a press can take the stick, and binds none of the walk', () => {
    const r = rig();
    r.landing.arrive(fake());
    const { keys, axes } = r.landing.keys();
    expect(keys.land).toEqual(['KeyL']);
    expect(keys.out).toEqual(DOWN_KEYS.out);
    expect(axes).toEqual({});
  });

  it('hands a crash over parked the moment it is at rest, its camera’s glide playing on till anything is pressed', () => {
    const r = rig();
    r.landing.arrive(fake({ T: 10, still: 2, end: 'down' }));
    r.step(0.1);
    r.step(1, { press: ['KeyW'] });
    expect(r.landing.phase).toBe('arrive');
    r.step(1.5);
    // (at rest: parked, the wreck's own buttons offered, by touch too)
    expect(r.landing.phase).toBe('down');
    expect(r.ship).toMatchObject({ x: 5, z: -300, speed: 0 });
    const told = r.told.filter((e) => e.type === 'landing').at(-1);
    expect(told.phase).toBe('down');
    expect(told.can).toMatchObject({ out: true, takeoff: true, rise: true });
    // (the glide round onto it plays on behind them)
    expect(r.landing.arriving()).toMatchObject({ kind: 'crash', camera: { fov: 56 } });
    r.step(0.5);
    expect(r.landing.arriving()?.t).toBeGreaterThan(2.5);
    // (a tap of the stick lets the camera go, and lifts nothing)
    r.step(0.1, { stick: { x: 0.8, y: 0 } });
    expect(r.landing.phase).toBe('down');
    expect(r.landing.arriving()).toBeNull();
    // (and the wreck's buttons work as from any landing)
    r.step(0.1, { press: ['KeyG'] });
    expect(r.landing.phase).toBe('walk');
  });

  it('lets the crash’s camera go at its glide’s end, untouched', () => {
    const r = rig();
    r.landing.arrive(fake({ T: 4, still: 2, end: 'down' }));
    r.step(0.1);
    r.step(2.5);
    expect(r.landing.phase).toBe('down');
    expect(r.landing.arriving()).not.toBeNull();
    r.step(2);
    expect(r.landing.arriving()).toBeNull();
    expect(r.landing.phase).toBe('down');
  });

  it('lands with L after a smooth arrival, on a clock of its own', () => {
    const r = rig();
    r.landing.arrive(fake({ T: 1 }));
    r.until('fly', 20);
    r.ship = { y: FLAT + 200, speed: 100, pitch: 0, roll: 0 };
    r.step(0.1, { press: ['KeyL'] });
    expect(r.landing.phase).toBe('land');
    r.step(0.1);
    // (the glide begun from where it was, not from the arrival's clock)
    expect(r.ship.y).toBeGreaterThan(FLAT + 150);
    expect(r.until('down')).toBe('down');
  });

  it('lifts off from a wreck as from any landing', () => {
    const r = rig();
    r.landing.arrive(fake({ T: 1, end: 'down' }));
    r.until('down', 20);
    r.step(0.1, { press: ['KeyR'] });
    expect(r.landing.phase).toBe('lift');
    r.until('fly');
    expect(r.ship.y).toBeGreaterThan(FLAT + LIFT.up);
  });

  it('hands a skim over flying on from where it is', () => {
    const r = rig();
    r.landing.arrive(fake({ T: 10, still: 1 }));
    r.step(0.1);
    r.step(1.2, { press: ['KeyW'] });
    expect(r.landing.phase).toBe('fly');
    expect(r.ship.z).toBeCloseTo(-120, 6);
  });

  it('parks at a pose straight away, and is begun only from flight', () => {
    const r = rig();
    expect(r.landing.parkAt({ x: 1, y: FLAT + 2.5, z: 2, pitch: 0.1, yaw: 0, roll: 0.2, speed: 4 })).toBe(true);
    expect(r.landing.phase).toBe('down');
    r.step(0.1);
    expect(r.ship).toMatchObject({ x: 1, z: 2, pitch: 0, roll: 0, speed: 0 });
    expect(r.landing.arrive(fake())).toBe(false);
    expect(rig().landing.arrive(null)).toBe(false);
  });
});

describe('the pair out on foot: the other one of the crew beside you (lib/pair.js)', () => {
  const two = () => parked({ crew: () => ({ who: 'Rick', mate: 'Morty', armed: true }) });
  const apart2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

  it('has nobody beside you where the crew is one, or until the crew is known', () => {
    const r = parked();
    r.step(0.1, { press: ['KeyG'] });
    r.step(0.1);
    expect(r.landing.phase).toBe('walk');
    expect(r.landing.mate).toBeNull();
    expect(r.landing.mateAt()).toBeNull();
  });

  it('sets him down beside you, keeps up as you walk off, and stands near you when you stop', () => {
    const r = two();
    r.step(0.1, { press: ['KeyG'] });
    r.step(0.1);
    expect(r.landing.mate).not.toBeNull();
    expect(apart2(r.landing.mateAt(), r.landing.at())).toBeLessThan(3);
    const start = r.landing.at();
    for (let i = 0; i < 80; i++) r.step(0.1, { held: ['KeyW'] });
    expect(apart2(r.landing.at(), start)).toBeGreaterThan(5);
    expect(apart2(r.landing.mateAt(), r.landing.at())).toBeLessThan(6);
    for (let i = 0; i < 60; i++) r.step(0.1);
    expect(apart2(r.landing.mateAt(), r.landing.at())).toBeLessThan(3);
  });

  it('goes aboard when you do', () => {
    const r = two();
    r.step(0.1, { press: ['KeyG'] });
    r.step(0.1);
    r.step(0.1, { press: ['KeyG'] });
    expect(r.landing.phase).toBe('down');
    expect(r.landing.mate).toBeNull();
  });

  it('swaps: you play him from where he stood, and the one you left carries on from where you stood', () => {
    const r = two();
    r.step(0.1, { press: ['KeyG'] });
    r.step(0.1);
    const me = r.landing.at();
    const him = r.landing.mateAt();
    expect(r.landing.swapPair()).toBe(true);
    expect(r.landing.at()).toEqual(him);
    expect(r.landing.mateAt()).toEqual(me);
  });
});

describe('the Star Destroyer on a dry site', () => {
  it('disembarks and reboards by the hull’s side and can only lift to orbit', () => {
    const r = rig();
    r.landing.parkAt({ ...r.ship, y: FLAT + LAND.rest, capital: true });
    expect(r.landing.info().can).toMatchObject({ rise: false, takeoff: true, out: true });
    r.step(0.1, { press: ['KeyS', 'KeyR'], touch: 1 });
    expect(r.landing.phase).toBe('down');
    expect(r.landing.rise()).toBe(false);
    expect(r.landing.out()).toBe(true);
    r.step(0.1);
    expect(Math.abs(r.landing.at()[0])).toBeGreaterThan(480);
    expect(r.landing.board()).toBe(true);
    expect(r.landing.takeoff()).toBe(true);
    expect(r.until('leave')).toBe('leave');
    expect(r.ship.y).toBeGreaterThan(FLAT + 800);
  });
});

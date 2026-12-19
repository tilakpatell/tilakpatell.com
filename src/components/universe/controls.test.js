import { describe, expect, it } from 'vitest';
import { CONTROLS, DEAD, DEFAULTS, KEY_EASE, MARKERS, POINT, STICK, STICK_CURVE, dragAims, dragSteers, easeKeys, keyAxes, keyFlies, pointBy, pointInput, PAD_CAPS, PAD_PRESSES, padActive, padAxes, padPresses, padSticks, pointStep, readControls, stickInput } from './controls';
import { OPEN_SPACE, noseOf, spawn, step } from './ship';

describe('the flying settings', () => {
  it('keeps which places wear a bracket: the route by default, and nothing it does not know', () => {
    expect(DEFAULTS.markers).toBe('route');
    expect(MARKERS).toEqual(['route', 'all', 'off']);
    for (const m of MARKERS) expect(readControls({ markers: m }).markers).toBe(m);
    expect(readControls({ markers: 'loud' }).markers).toBe('route');
    expect(readControls({ markers: 3 }).markers).toBe('route');
  });

  it('start as they come, and come back that way from anything unreadable', () => {
    expect(readControls(null)).toEqual(DEFAULTS);
    expect(readControls('nonsense')).toEqual(DEFAULTS);
    expect(readControls({ turn: 'fast', invert: 'yes', dragUp: 'sideways', ad: 'hover' })).toEqual(DEFAULTS); // (strafe is a real choice now: below)
  });

  it('defaults long jumps to direct for old saves and remembers the choice to fly in hops', () => {
    expect(readControls({}).longJump).toBe('direct');
    expect(readControls({ longJump: 'unknown' }).longJump).toBe('direct');
    expect(readControls({ longJump: 'hops' }).longJump).toBe('hops');
  });

  it('keep a difficulty, normal as it comes and for anything unknown', () => {
    expect(DEFAULTS.difficulty).toBe('normal');
    expect(readControls({ difficulty: 'outlaw' }).difficulty).toBe('outlaw');
    expect(readControls({ difficulty: 'impossible' }).difficulty).toBe('normal');
  });

  it('keep what was set, inside each slider’s range', () => {
    const c = readControls({ turn: 1.4, pitch: 99, roll: 1.5, level: 0, drag: -3, assist: 0, camera: 1.2, invert: true, dragUp: 'speed', ad: 'turn' });
    expect(c.turn).toBe(1.4);
    expect(c.pitch).toBe(CONTROLS.pitch.max);
    expect(c.drag).toBe(CONTROLS.drag.min);
    expect(c.roll).toBe(1.5);
    expect(c.level).toBe(0); // (self-levelling can be off altogether)
    expect(c.assist).toBe(0); // (and aim assist)
    expect(c.camera).toBe(1.2);
    expect(c.invert).toBe(true);
    expect(c.dragUp).toBe('speed');
    expect(c.ad).toBe('turn');
  });

  it('has every default inside its own range', () => {
    for (const [k, r] of Object.entries(CONTROLS)) {
      expect(DEFAULTS[k], k).toBeGreaterThanOrEqual(r.min);
      expect(DEFAULTS[k], k).toBeLessThanOrEqual(r.max);
    }
  });
});

describe('dragging to fly', () => {
  it('reaches a full turn at the stick’s length, sooner the higher the sensitivity', () => {
    expect(stickInput(STICK, 0, DEFAULTS, 'mouse').turn).toBe(1);
    // (past the dead zone, rescaled and bent by STICK_CURVE so fine moves stay smooth and full throw is 1)
    expect(stickInput(STICK / 2, 0, DEFAULTS, 'mouse').turn).toBeCloseTo(Math.pow((0.5 - DEAD) / (1 - DEAD), STICK_CURVE), 6);
    expect(stickInput(STICK / 2, 0, { ...DEFAULTS, drag: 2 }, 'mouse').turn).toBe(1);
    expect(stickInput(-STICK * 3, 0, DEFAULTS, 'mouse').turn).toBe(-1);
  });

  it('reads a drag inside the dead zone as nothing, each way on its own', () => {
    expect(DEAD).toBeGreaterThan(0);
    const small = STICK * DEAD * 0.9;
    expect(stickInput(small, -small, DEFAULTS, 'mouse')).toEqual({ turn: 0, throttle: 0, climb: 0, roll: 0 });
    expect(stickInput(-small, small, DEFAULTS, 'touch')).toEqual({ turn: 0, throttle: 0, climb: 0, roll: 0 });
    // a turn with a little up in it is a turn and only a turn
    const d = stickInput(STICK, -small, DEFAULTS, 'mouse');
    expect(d.turn).toBe(1);
    expect(d.climb).toBe(0);
    // the dead zone is of the stick’s own length, so the sensitivity shrinks it too
    expect(stickInput(STICK * DEAD * 0.9, 0, { ...DEFAULTS, drag: 2 }, 'mouse').turn).toBeGreaterThan(0);
  });

  it('tips the nose with a mouse, and works the throttle on a touch screen', () => {
    const mouse = stickInput(0, -STICK, DEFAULTS, 'mouse');
    expect(mouse.climb).toBe(1);
    expect(mouse.throttle).toBe(0);
    const touch = stickInput(0, -STICK, DEFAULTS, 'touch');
    expect(touch.throttle).toBe(1);
    expect(touch.climb).toBe(0);
  });

  it('does what the setting says, whatever the pointer', () => {
    expect(stickInput(0, -STICK, { ...DEFAULTS, dragUp: 'speed' }, 'mouse').throttle).toBe(1);
    expect(stickInput(0, -STICK, { ...DEFAULTS, dragUp: 'pitch' }, 'touch').climb).toBe(1);
  });

  it('turns the nose the other way up when inverted (not the throttle)', () => {
    expect(stickInput(0, -STICK, { ...DEFAULTS, invert: true }, 'mouse').climb).toBe(-1);
    expect(stickInput(0, -STICK, { ...DEFAULTS, invert: true }, 'touch').throttle).toBe(1);
  });
});

describe('the keys', () => {
  it('are Battlefront’s as they come: W and S the throttle, A and D the roll, the arrows the nose', () => {
    expect(keyAxes({ up: true }, DEFAULTS)).toEqual({ throttle: 1, turn: 0, climb: 0, roll: 0, strafe: 0 });
    expect(keyAxes({ down: true }, DEFAULTS).throttle).toBe(-1);
    expect(keyAxes({ d: true }, DEFAULTS)).toEqual({ throttle: 0, turn: 0, climb: 0, roll: 1, strafe: 0 });
    expect(keyAxes({ a: true }, DEFAULTS).roll).toBe(-1);
    expect(keyAxes({ right: true }, DEFAULTS).turn).toBe(1);
    expect(keyAxes({ left: true }, DEFAULTS).turn).toBe(-1);
    expect(keyAxes({ pitchUp: true }, DEFAULTS).climb).toBe(1);
    expect(keyAxes({ pitchDown: true }, DEFAULTS).climb).toBe(-1);
    expect(keyAxes({}, DEFAULTS)).toEqual({ throttle: 0, turn: 0, climb: 0, roll: 0, strafe: 0 });
  });

  it('strafe with A and D, and the controller’s left stick side to side, if the settings say', () => {
    const c = { ...DEFAULTS, ad: 'strafe' };
    expect(readControls({ ad: 'strafe' }).ad).toBe('strafe');
    expect(keyAxes({ d: true }, c)).toEqual({ throttle: 0, turn: 0, climb: 0, roll: 0, strafe: 1 });
    expect(keyAxes({ a: true }, c).strafe).toBe(-1);
    const p = padAxes({ lx: -0.6, ly: 0, rx: 0, ry: 0 }, c);
    expect(p.strafe).toBe(-0.6);
    expect(p.roll).toBe(0);
    // (as it comes, never: A and D roll)
    expect(keyAxes({ d: true }, DEFAULTS).strafe).toBe(0);
  });

  it('turn with A and D instead, if the settings say', () => {
    const c = { ...DEFAULTS, ad: 'turn' };
    expect(keyAxes({ d: true }, c)).toEqual({ throttle: 0, turn: 1, climb: 0, roll: 0, strafe: 0 });
    expect(keyAxes({ a: true, left: true }, c).turn).toBe(-1);
  });

  it('turn the nose over when inverted', () => {
    const inv = { ...DEFAULTS, invert: true };
    expect(keyAxes({ pitchUp: true }, inv).climb).toBe(-1);
    expect(keyAxes({ pitchDown: true }, inv).climb).toBe(1);
  });
});

describe('keyFlies', () => {
  const el = (tagName, extra = {}) => ({ tagName, ...extra });
  it('flies from the page itself and from a button', () => {
    expect(keyFlies(null, 'arrowup')).toBe(true);
    expect(keyFlies(el('BODY'), ' ')).toBe(true);
    expect(keyFlies(el('BUTTON'), 'arrowleft')).toBe(true);
    expect(keyFlies(el('BUTTON'), 'enter')).toBe(true);
  });
  it('leaves typing alone', () => {
    expect(keyFlies(el('INPUT', { type: 'text' }), 'arrowleft')).toBe(false);
    expect(keyFlies(el('INPUT', { type: 'range' }), 'arrowleft')).toBe(false);
    expect(keyFlies(el('TEXTAREA'), 'w')).toBe(false);
    expect(keyFlies(el('SELECT'), 'arrowdown')).toBe(false);
    expect(keyFlies(el('DIV', { isContentEditable: true }), 'w')).toBe(false);
  });
  it('lets the arrows fly past a focused checkbox, but not Space', () => {
    const box = el('INPUT', { type: 'checkbox' });
    expect(keyFlies(box, 'arrowup')).toBe(true);
    expect(keyFlies(box, 'arrowleft')).toBe(true);
    expect(keyFlies(box, ' ')).toBe(false);
    expect(keyFlies(box, 'w')).toBe(false);
  });
});

describe('a drag as a stick', () => {
  it('steers on a phone or a tablet, and not on a laptop or a desktop', () => {
    expect(dragSteers({ fine: false })).toBe(true); // a finger first: the drag is the stick
    expect(dragSteers({ fine: true })).toBe(false); // a mouse or a trackpad first: the keys fly it
  });
});

describe('the arrows as a stick pushed over, not thrown', () => {
  const held = (seconds, c = DEFAULTS, dt = 1 / 120) => {
    const mem = { turn: 0, climb: 0 };
    let sum = 0;
    let last = 0;
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      last = easeKeys(mem, { throttle: 0, turn: 1, climb: 0, roll: 0 }, dt, c).turn;
      sum += last * dt;
    }
    return { sum, last };
  };

  it('starts a turn at a fifth of the stick and has all of it in a third of a second', () => {
    const mem = { turn: 0, climb: 0 };
    const first = easeKeys(mem, { throttle: 1, turn: 1, climb: -1, roll: 1 }, 1 / 60, DEFAULTS);
    expect(first.turn).toBeGreaterThanOrEqual(KEY_EASE.from);
    expect(first.turn).toBeLessThan(KEY_EASE.from + 0.01);
    expect(first.climb).toBeCloseTo(-first.turn, 9);
    // (the throttle and the roll are as the keys gave them)
    expect(first.throttle).toBe(1);
    expect(first.roll).toBe(1);
    expect(held(KEY_EASE.over).last).toBeGreaterThan(0.97);
    expect(held(2).last).toBe(1);
  });

  it('makes a tap a nudge with immediate bite while still ramping over KEY_EASE.over', () => {
    // (the stick’s seconds: the angle is the ship’s rate times this)
    expect(held(0.1).sum).toBeGreaterThan(0.1 * KEY_EASE.from);
    expect(held(0.1).sum).toBeLessThan(0.1 * 0.65);
    expect(held(0.05).sum).toBeLessThan(0.05 * 0.55);
    // and a held key gives up a small ease window, once
    expect(1 - held(1).sum).toBeLessThan(0.2);
  });

  it('is nothing the moment the key is up, and starts again the other way', () => {
    const mem = { turn: 0, climb: 0 };
    for (let i = 0; i < 60; i++) easeKeys(mem, { throttle: 0, turn: 1, climb: 0, roll: 0 }, 1 / 60, DEFAULTS);
    expect(easeKeys(mem, { throttle: 0, turn: 0, climb: 0, roll: 0 }, 1 / 60, DEFAULTS).turn).toBe(0);
    for (let i = 0; i < 60; i++) easeKeys(mem, { throttle: 0, turn: 1, climb: 0, roll: 0 }, 1 / 60, DEFAULTS);
    const back = easeKeys(mem, { throttle: 0, turn: -1, climb: 0, roll: 0 }, 1 / 60, DEFAULTS).turn;
    expect(back).toBeLessThan(0);
    expect(back).toBeGreaterThan(-KEY_EASE.from - 0.01);
  });

  it('is a setting: off, a key is the whole stick at once; longer, it takes longer', () => {
    expect(CONTROLS.ease.min).toBe(0);
    expect(DEFAULTS.ease).toBe(1);
    expect(readControls({ ease: 0 }).ease).toBe(0);
    expect(held(1 / 60, { ...DEFAULTS, ease: 0 }).last).toBe(1);
    expect(held(KEY_EASE.over, { ...DEFAULTS, ease: 2 }).last).toBeLessThan(0.65);
    // (settings kept from before it was one fly as they come)
    expect(held(1 / 60, { turn: 1 }).last).toBeLessThan(KEY_EASE.from + 0.05);
  });

  it('comes out the same at any frame rate', () => {
    expect(held(0.2, DEFAULTS, 1 / 30).sum).toBeCloseTo(held(0.2, DEFAULTS, 1 / 144).sum, 2);
  });
});

describe('a mouse drag pointing the nose', () => {
  const PX = 0.001; // radians a pixel
  it('is the mouse’s and the trackpad’s on a laptop or a desktop, never a touch’s, nor a phone’s', () => {
    expect(dragAims('mouse', { fine: true })).toBe(true);
    expect(dragAims('pen', { fine: true })).toBe(true);
    expect(dragAims('touch', { fine: true })).toBe(false);
    expect(dragAims('mouse', { fine: false })).toBe(false);
  });

  it('adds the scaled angle the pointer moved: right is right, up is up, more with the sensitivity', () => {
    const a = pointBy(null, 100, -50, PX, DEFAULTS);
    expect(a.yaw).toBeCloseTo(0.1 * POINT.scale, 9);
    expect(a.pitch).toBeCloseTo(0.05 * POINT.scale, 9);
    expect(a.held).toBe(true);
    pointBy(a, 100, 0, PX, { ...DEFAULTS, drag: 2 });
    expect(a.yaw).toBeCloseTo(0.3 * POINT.scale, 9);
  });

  it('turns over when inverted, points only left and right with the drag set to the throttle, and never winds up', () => {
    expect(pointBy(null, 0, -50, PX, { ...DEFAULTS, invert: true }).pitch).toBeCloseTo(-0.05 * POINT.scale, 9);
    const level = pointBy(null, 80, -50, PX, { ...DEFAULTS, dragUp: 'speed' });
    expect(level.yaw).toBeCloseTo(0.08 * POINT.scale, 9);
    expect(level.pitch).toBe(0);
    const far = pointBy(null, 9000, 9000, PX, DEFAULTS);
    expect(far.yaw).toBe(POINT.most);
    expect(far.pitch).toBe(-POINT.most);
  });

  it('asks for the whole stick far off and less as it closes', () => {
    expect(pointInput({ yaw: 1, pitch: -1 })).toEqual({ turn: 1, climb: -1 });
    const near = pointInput({ yaw: 0.05, pitch: 0 });
    expect(near.turn).toBeCloseTo(0.05 * POINT.gain, 9);
    expect(near.climb).toBe(0);
    expect(pointInput(null)).toEqual({ turn: 0, climb: 0 });
    expect(pointInput(null, { rate: -2, tipRate: 2 })).toEqual({ turn: 0, climb: 0 });
    expect(pointInput({ yaw: 1, pitch: 0 }, null, { turn: 0, climb: 0, roll: 0 }).roll).toBeCloseTo(POINT.bank, 9);
  });

  it('asks for less the faster the nose is already coming round, so it arrives and doesn’t swing past', () => {
    // (coming right at 1 rad/s: the ship's rate is the nose going left)
    const closing = pointInput({ yaw: 0.1, pitch: 0.1 }, { rate: -1, tipRate: 1 });
    expect(closing.turn).toBeCloseTo(0.1 * POINT.gain - POINT.damp, 9);
    expect(closing.climb).toBeCloseTo(0.1 * POINT.gain - POINT.damp, 9);
  });

  // the ship flown by a drag through ship.js's own step, out in the open
  const fly = (yaw, pitch, c = DEFAULTS, { seconds = 3, release = 0.1 } = {}) => {
    let ship = { ...spawn(null, { x: 0, y: 50000, z: 0, heading: 0 }), speed: 3 };
    let aim = pointBy(null, yaw / (PX * POINT.scale), -pitch / (PX * POINT.scale), PX, { ...DEFAULTS, invert: false });
    const dt = 1 / 60;
    let most = 0;
    for (let t = 0; t < seconds; t += dt) {
      if (aim && t >= release) aim.held = false;
      const p = pointInput(aim, ship);
      ship = step(ship, { throttle: 1, turn: p.turn, climb: p.climb, roll: 0, turnRate: c.turn, pitchRate: c.pitch, level: 0 }, dt, [], OPEN_SPACE).ship;
      aim = pointStep(aim, ship, dt);
      most = Math.max(most, Math.acos(Math.min(1, -noseOf(ship)[2])));
    }
    return { ship, aim, most };
  };

  it('ends the nose where the pointer said, and is done', () => {
    const { ship, aim, most } = fly(0.3, 0);
    // (heading grows turning left: a drag to the right is −0.3)
    expect(ship.heading).toBeCloseTo(-0.3, 2);
    expect(Math.abs(ship.pitch)).toBeLessThan(0.005);
    expect(most).toBeLessThan(0.3 * 1.03); // (never past it on the way, to speak of)
    expect(aim).toBe(null);
    const up = fly(0, 0.2);
    expect(up.ship.pitch).toBeCloseTo(0.2, 2);
    expect(Math.abs(up.ship.heading)).toBeLessThan(0.005);
  });

  it('gets there at the settings’ extremes too', () => {
    for (const k of [CONTROLS.turn.min, CONTROLS.turn.max]) {
      const { ship, most } = fly(0.3, 0, { ...DEFAULTS, turn: k, pitch: k }, { seconds: 4 });
      expect(ship.heading, `steering ${k}`).toBeCloseTo(-0.3, 2);
      expect(most, `steering ${k}`).toBeLessThan(0.3 * 1.05);
    }
  });

  it('carries on while held, finishes let go, and gives up on a turn it can’t make', () => {
    const a = pointBy(null, 500, 0, PX, DEFAULTS);
    const still = { rate: 0, tipRate: 0 };
    for (let i = 0; i < 600; i++) expect(pointStep(a, still, 1 / 60)).toBe(a); // (held: for as long as it is)
    a.held = false;
    let left = a;
    let frames = 0;
    while (left && frames < 1000) {
      left = pointStep(left, still, 1 / 60);
      frames++;
    }
    expect(frames / 60).toBeCloseTo(POINT.after, 1);
  });
});

describe('the flight assist setting', () => {
  it('is all of it as it comes, and can be turned off', () => {
    expect(DEFAULTS.flightAssist).toBe(1);
    expect(readControls({ flightAssist: 0 }).flightAssist).toBe(0);
    expect(readControls({ flightAssist: 4 }).flightAssist).toBe(1);
    expect(readControls({ flightAssist: 'lots' }).flightAssist).toBe(1);
  });
});

describe('a controller', () => {
  const pad = (o = {}) => ({ lx: 0, ly: 0, rx: 0, ry: 0, a: false, lb: false, lt: false, rt: false, ltv: 0, rtv: 0, ...o });

  it('is in use only while touched: one plugged in and left alone lets the map rest', () => {
    expect(padActive(null)).toBe(false);
    expect(padActive(pad())).toBe(false); // (the idle pad: no frame drawn for it, and the poll wakes nothing)
    expect(padActive(pad({ lx: 0.3 }))).toBe(true);
    expect(padActive(pad({ ry: -1 }))).toBe(true);
    expect(padActive(pad({ a: true }))).toBe(true);
    expect(padActive(pad({ start: true }))).toBe(true);
    expect(padActive(pad({ ltv: 0.6 }))).toBe(true);
    expect(padActive(pad({ rtv: 0.01 }))).toBe(false); // (a trigger resting a hair off)
  });

  it('is nothing with none plugged in, and all zeros at rest', () => {
    expect(padAxes(null, DEFAULTS)).toBe(null);
    expect(padAxes(pad(), DEFAULTS)).toEqual({ throttle: 0, turn: 0, climb: 0, roll: 0, strafe: 0, boost: false, fire: false });
  });

  it('flies the keys’ way: the left stick the throttle and the roll, the right stick the nose', () => {
    const a = padAxes(pad({ ly: -1, lx: 0.5, rx: -0.4, ry: -0.8 }), DEFAULTS);
    expect(a.throttle).toBe(1);
    expect(a.roll).toBe(0.5);
    expect(a.turn).toBe(-0.4);
    expect(a.climb).toBeCloseTo(0.8, 9); // (the stick pushed up: the nose up)
    // inverted, a flight sim's way; A and D as the turn, the left stick side to side turns too
    expect(padAxes(pad({ ry: -0.8 }), { ...DEFAULTS, invert: true }).climb).toBeCloseTo(-0.8, 9);
    const t = padAxes(pad({ lx: 0.5, rx: 0.8 }), { ...DEFAULTS, ad: 'turn' });
    expect(t.turn).toBe(1);
    expect(t.roll).toBe(0);
  });

  it('boosts on A (the bumpers are the targets now), brakes on the left trigger and fires on the right', () => {
    expect(padAxes(pad({ lb: true }), DEFAULTS).boost).toBe(false);
    expect(padAxes(pad({ a: true }), DEFAULTS).boost).toBe(true);
    expect(padAxes(pad({ ltv: 0.8 }), DEFAULTS).throttle).toBe(-1);
    expect(padAxes(pad({ ly: -1, ltv: 1 }), DEFAULTS).throttle).toBe(0);
    expect(padAxes(pad({ rtv: 0.9 }), DEFAULTS).fire).toBe(true);
    expect(padAxes(pad({ rtv: 0.2 }), DEFAULTS).fire).toBe(false);
  });
});

describe('a controller’s other buttons', () => {
  const pad = (o = {}) => ({ lx: 0, ly: 0, rx: 0, ry: 0, a: false, b: false, x: false, y: false, lb: false, rb: false, lt: false, rt: false, ltv: 0, rtv: 0, start: false, up: false, down: false, left: false, right: false, ...o });

  it('act on the press, once, not while held', () => {
    expect(padPresses(pad({ lb: true }), pad())).toEqual(['prevTarget']);
    expect(padPresses(pad({ lb: true }), pad({ lb: true }))).toEqual([]);
    expect(padPresses(pad({ rb: true }), pad())).toEqual([]); // (RB's a tap or a hold now: controls.target.test.js)
    expect(padPresses(pad({ lb: true, y: true }), null)).toEqual(['prevTarget', 'weapon']);
    expect(padPresses(null, pad())).toEqual([]);
  });

  it('each do what a key does, none on X (cargo/padAct.js: what E does) and none of the sticks’ or the triggers’', () => {
    expect(new Set(Object.values(PAD_PRESSES)).size).toBe(Object.keys(PAD_PRESSES).length);
    expect(PAD_PRESSES.x).toBeUndefined();
    for (const k of ['a', 'rt', 'lt', 'lx']) expect(PAD_PRESSES[k]).toBeUndefined();
    for (const does of Object.values(PAD_PRESSES)) expect(PAD_CAPS[does], does).toBeTruthy();
    expect(PAD_CAPS.act).toBe('X');
  });

  it('say a hand on the sticks, which takes a trip off the autopilot, and not a button', () => {
    expect(padSticks(pad({ lx: 0.4 }))).toBe(true);
    expect(padSticks(pad({ ry: -1 }))).toBe(true);
    expect(padSticks(pad({ a: true, rb: true }))).toBe(false);
    expect(padSticks(null)).toBe(false);
  });
});

describe('a map’s own controller buttons', () => {
  it('are read against the table a map gives (the galaxy’s is galaxy/pad.js’s)', () => {
    const table = { down: 'home', x: 'act' };
    expect(padPresses({ down: true }, {})).toEqual(['scan']);
    expect(padPresses({ down: true }, {}, [], table)).toEqual(['home']);
    expect(padPresses({ x: true }, {}, [], table)).toEqual(['act']);
    expect(padPresses({ x: true }, {})).toEqual([]); // (the universe's X is cargo/padAct.js's)
  });
});

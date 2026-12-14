import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PELLET, createNpcs } from './npc';
import { crossesWall } from './wayRound';
import { lineHold } from './living';

// A figure as the cast makes one, with what npc.js asks of it written down
function figure({ calls = true } = {}) {
  const group = new THREE.Group();
  const log = { update: [], react: [], look: [], play: [], stop: 0 };
  const c = {
    kind: 'gromflomite',
    group,
    height: 1.8,
    update: (t, move, hit, opts) => log.update.push({ t, move, opts }),
    play: (name, opts) => {
      log.play.push([name, opts]);
      return Promise.resolve(true);
    },
    stop: () => log.stop++,
    log,
  };
  if (calls) {
    c.react = (event, ctx) => {
      log.react.push([event, ctx]);
      return { clip: event };
    };
    c.look = (target) => log.look.push(target ? { x: target.x, z: target.z } : null);
  }
  return c;
}

const AREA = { x0: -60, x1: 60, z0: -60, z1: 60 };
// `s` seconds of frames, Morty wherever `at(t)` puts him; what was emitted
function run(N, list, s, at, { t0 = 0, talk = null, dt = 1 / 60, fading = false } = {}) {
  const events = [];
  let t = t0;
  for (let i = 0; i < Math.round(s / dt); i++) {
    t += dt;
    const m = at(t);
    const state = { morty: { face: 0, speed: 0, ...m }, done: [], fading, emit: (name, e) => events.push([name, e]), talk: typeof talk === 'function' ? talk(t) : talk };
    for (const n of list) N.step(n, t, dt, state);
  }
  return { events, t };
}
const last = (c) => c.log.update.at(-1);
const reacts = (c, event) => c.log.react.filter(([e]) => e === event);

describe('a hunter’s body', () => {
  it('runs at Morty on the ground it really covers, its eyes on him', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { hunt: { speed: 4, catchR: 1.1, always: true } } });
    run(N, [n], 1, () => ({ x: 20, z: 0 }));
    const u = last(c);
    expect(u.move).toBeCloseTo(1, 6); // (as it always was)
    expect(u.opts.motion.speed).toBeGreaterThan(3.6);
    expect(u.opts.motion.speed).toBeLessThan(4.4);
    expect(Math.abs(u.opts.motion.side)).toBeLessThan(0.3);
    expect(u.opts.dt).toBeCloseTo(1 / 60, 9);
    const seen = c.log.look.at(-1);
    expect(seen.x).toBeCloseTo(20, 6);
    expect(seen.z).toBeCloseTo(0, 6);
  });

  it('looks about for him with its head once it’s lost him, then gives up', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { hunt: { speed: 3, catchR: 1.1, near: 6, lose: 12 } } });
    const { t } = run(N, [n], 0.5, () => ({ x: 5, z: 0 }));
    expect(n.hunting).toBe(true);
    c.log.look.length = 0;
    const r = run(N, [n], 3, () => ({ x: 40, z: 30 }), { t0: t });
    expect(n.hunting).toBe(false);
    const g = c.group.position;
    const dirs = c.log.look.filter(Boolean).map((p) => Math.atan2(p.x - g.x, p.z - g.z));
    expect(dirs.length).toBeGreaterThan(100);
    expect(Math.max(...dirs) - Math.min(...dirs)).toBeGreaterThan(1);
    run(N, [n], 4, () => ({ x: 40, z: 30 }), { t0: r.t });
    expect(c.log.look.at(-1)).toBe(null);
  });

  it('tells RmWorld what it always told it, and shows it: seen, then caught', () => {
    const N = createNpcs({ id: 'x', area: AREA, words: { caught: 'Got you.', spotted: 'There!' } });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { hunt: { speed: 3, catchR: 1.1, near: 6 } }, id: 'guard', name: 'A guard' });
    const { events } = run(N, [n], 4, () => ({ x: 3, z: 0 }));
    // (its id, and the name its kind gives it for the caption: never the id)
    expect(events[0]).toEqual(['spotted', { area: 'x', who: 'guard', name: 'A guard', text: 'There!' }]);
    expect(events.some(([name, e]) => name === 'caught' && e.text === 'Got you.' && e.who === 'guard' && e.name === 'A guard')).toBe(true);
    expect(reacts(c, 'alert').length).toBe(1);
    expect(reacts(c, 'caught').length).toBeGreaterThan(0);
    expect(reacts(c, 'greet').length).toBe(0); // (a hunter doesn't wave)
  });
});

describe('the Pause Pellet (../adventure/perks.js’s stun)', () => {
  const hunter = { hunt: { speed: 3, catchR: 1.1, always: true } };

  it('holds the nearest hunter after Morty still for its seconds, catching nobody, then he comes on again', () => {
    const N = createNpcs({ id: 'x', area: AREA, words: { caught: 'Got you.' } });
    const near = figure();
    const far = figure();
    near.group.position.set(4, 0, 0); // (the cast stands a figure where it's put: npc.js moves it from there)
    far.group.position.set(-8, 0, 0);
    const a = N.add(near, { x: 4, z: 0, face: 0, ai: hunter, id: 'near', name: 'A guard' });
    const b = N.add(far, { x: -8, z: 0, face: 0, ai: hunter, id: 'far' });
    const { t } = run(N, [a, b], 0.1, () => ({ x: 0, z: 0 }));
    const r = N.pause({ x: 0, z: 0 });
    expect(r).toEqual({ who: 'near', name: 'A guard', hold: PELLET.hold });
    expect(near.log.play.at(-1)[0]).toBe('hit');
    const held = { ...near.group.position };
    // (Morty stands right by him the whole time: he isn't caught by the one held)
    const { events, t: t2 } = run(N, [a], PELLET.hold - 0.3, () => ({ x: held.x + 0.5, z: held.z }), { t0: t });
    expect(events.filter(([name]) => name === 'caught')).toEqual([]);
    // (not a step toward him: at most nudged out of his body, as anyone stood by him is)
    expect(Math.hypot(near.group.position.x - held.x, near.group.position.z - held.z)).toBeLessThan(0.3);
    expect(Math.abs(near.group.position.x - (held.x + 0.5))).toBeGreaterThanOrEqual(0.5 - 1e-6);
    expect(a.hunting).toBe(true); // (still after him)
    // the other one wasn't hit
    expect(b.pausedUntil ?? 0).toBe(0);
    // and once it wears off, he has him
    const after = run(N, [a], 1, () => ({ x: held.x + 0.5, z: held.z }), { t0: t2 });
    expect(after.events.some(([name, e]) => name === 'caught' && e.who === 'near')).toBe(true);
  });

  it('hits nobody out of its reach, nobody not after Morty, and never a duel’s hunter', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const at = (x) => {
      const c = figure();
      c.group.position.set(x, 0, 0);
      return c;
    };
    const away = N.add(at(PELLET.reach + 3), { x: PELLET.reach + 3, z: 0, face: 0, ai: hunter, id: 'away' });
    const idle = N.add(at(2), { x: 2, z: 0, face: 0, ai: { hunt: { speed: 3, catchR: 1.1, near: 1 } }, id: 'idle' });
    const duellist = N.add(at(3), { x: 3, z: 0, face: 0, ai: { hunt: { speed: 2, catchR: 1.7, always: true, duel: { hp: 5, mortyHp: 3 } } }, id: 'duel' });
    run(N, [away, idle, duellist], 0.05, () => ({ x: 0, z: 0 }));
    expect(idle.hunting).toBe(false);
    expect(N.pause({ x: 0, z: 0 })).toBeNull();
    expect(N.pause({})).toBeNull();
  });
});

describe('a duel’s hunter (Hemorrhage, Evil Rick: ./dimensions/duel.js)', () => {
  const duel = { hunt: { speed: 2.3, catchR: 1.7, line: 'Not a man yet.', duel: { hp: 5, mortyHp: 3, task: 'blooddome', unlock: 'blooddome', won: { who: 'Hemorrhage', text: 'Down.' } } } };
  const strikes = (events) => events.filter(([name]) => name === 'strike');
  // (as `run`, with when each was told)
  const timed = (N, list, s, at) => {
    const told = [];
    for (let i = 1; i <= Math.round(s * 60); i++) {
      const t = i / 60;
      const state = { morty: { face: 0, speed: 0, ...at(t) }, done: [], fading: false, emit: (name, e) => told.push([name, e, t]) };
      for (const n of list) N.step(n, t, 1 / 60, state);
    }
    return told;
  };

  it('says the fight’s on once, and strikes on its beat from the first moment Morty’s in reach, the third beating him with its line', () => {
    const N = createNpcs({ id: 'blooddome', area: AREA });
    const n = N.add(figure(), { x: 0, z: 0, face: 0, ai: duel, id: 'hemorrhage' });
    N.hunt(true);
    const events = timed(N, [n], 3, () => ({ x: 1, z: 0 }));
    expect(events.filter(([name]) => name === 'duel').map(([, e]) => e)).toEqual([{ area: 'blooddome', who: 'hemorrhage', name: null, hp: 5, max: 5, mortyHp: 3, mortyMax: 3 }]);
    expect(events.some(([name]) => name === 'spotted')).toBe(false);
    const hits = strikes(events).slice(0, 3);
    expect(hits[0][2]).toBeLessThan(0.05);
    expect(hits[1][2] - hits[0][2]).toBeCloseTo(1.3, 1);
    expect(hits[2][2] - hits[1][2]).toBeCloseTo(1.3, 1);
    expect(hits.map(([, e]) => [e.mortyHp, e.beaten])).toEqual([
      [2, false],
      [1, false],
      [0, true],
    ]);
    expect(hits[2][1].text).toBe('Not a man yet.');
  });

  it('strikes nobody while the screen fades', () => {
    const N = createNpcs({ id: 'blooddome', area: AREA });
    const n = N.add(figure(), { x: 0, z: 0, face: 0, ai: duel, id: 'hemorrhage' });
    N.hunt(true);
    expect(strikes(run(N, [n], 3, () => ({ x: 1, z: 0 }), { fading: true }).events)).toEqual([]);
  });

  it('goes down at nought and stays down through a calm, where one still up goes home with his health back', () => {
    const N = createNpcs({ id: 'blooddome', area: AREA });
    const n = N.add(figure(), { x: 0, z: -6, face: 0, ai: duel, id: 'hemorrhage' });
    N.hunt(true);
    run(N, [n], 0.1, () => ({ x: 0, z: 6 }));
    expect([N.hit('hemorrhage').hp, N.hit('hemorrhage').hp]).toEqual([4, 3]);
    N.calm();
    expect(N.list()[0]).toMatchObject({ hp: null, dead: false });
    N.hunt(true);
    run(N, [n], 0.1, () => ({ x: 0, z: 6 }), { t0: 1 });
    const blows = Array.from({ length: 5 }, () => N.hit('hemorrhage'));
    expect(blows.at(-1)).toMatchObject({ down: true, hp: 0, task: 'blooddome', won: { who: 'Hemorrhage', text: 'Down.' } });
    expect(N.hit('hemorrhage')).toBe(null);
    N.calm();
    expect(N.list()[0]).toMatchObject({ hp: 0, dead: true });
    expect(N.fire({ x: 0, z: 6, face: -Math.PI / 2 })?.at ?? null).toBe(null);
    expect(N.bodies()).toEqual([]);
  });

  it('once he’s down, isn’t set on Morty again, nor is his place: its barks come back', () => {
    const N = createNpcs({ id: 'blooddome', area: AREA });
    const h = N.add(figure(), { x: 0, z: -8, face: 0, ai: duel, id: 'hemorrhage' });
    const c = figure();
    c.group.position.set(-10, 0, -4);
    const s = N.add(c, { x: -10, z: -4, face: 0, ai: { watch: 8, bark: { r: 5, every: 15, lines: ['Who wants to be a man?'] } }, id: 'bsummer' });
    N.hunt(true);
    run(N, [h, s], 0.1, () => ({ x: 0, z: 0 }));
    for (let i = 0; i < 5; i++) N.hit('hemorrhage');
    // (E at the ring after the win)
    N.hunt(true);
    const { events } = run(N, [h, s], 20, () => ({ x: -9, z: -4 }), { t0: 1 });
    expect(N.list().find((o) => o.id === 'hemorrhage')).toMatchObject({ hunting: false, dead: true });
    expect(N.hunting).toBe(false);
    expect(events.filter(([name]) => name === 'bark').length).toBeGreaterThanOrEqual(1);
  });

  it('once he’s down, isn’t set on Morty again by his own near, Morty in reach', () => {
    const N = createNpcs({ id: 'blooddome', area: AREA });
    const h = N.add(figure(), { x: 0, z: -8, face: 0, ai: { hunt: { ...duel.hunt, near: 6 } }, id: 'hemorrhage' });
    N.hunt(true);
    run(N, [h], 0.1, () => ({ x: 0, z: 0 }));
    for (let i = 0; i < 5; i++) N.hit('hemorrhage');
    // (Morty 3 m off his body, inside his near)
    run(N, [h], 1, () => ({ x: 0, z: 3 }), { t0: 1 });
    expect(N.list().find((o) => o.id === 'hemorrhage')).toMatchObject({ dead: true, hunting: false });
  });

  it('once he’s down, says nothing more: no bark from the ground, his hands still', () => {
    const N = createNpcs({ id: 'evilrick', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: -2, face: 0, ai: { ...duel, bark: { r: 9, every: 14, lines: ['Another Morty.'] } }, id: 'evilrick' });
    N.hunt(true);
    run(N, [n], 0.1, () => ({ x: 0, z: 4 }));
    for (let i = 0; i < 5; i++) N.hit('evilrick');
    const says = reacts(c, 'say').length;
    const { events } = run(N, [n], 30, () => ({ x: 0, z: 4 }), { t0: 1 });
    expect(events.filter(([name]) => name === 'bark')).toEqual([]);
    expect(reacts(c, 'say').length).toBe(says);
  });
});

describe('a local’s body', () => {
  const local = (N, c, extra = {}) => N.add(c, { x: 0, z: 0, face: 0, ai: { watch: 8, bark: { r: 4, every: 14, lines: ['Oh, hey, Morty. Brad’s around somewhere.'] }, ...extra }, id: 'jessica' });

  it('waves the first time he comes up, and again only once he’s been well away', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = local(N, c);
    let r = run(N, [n], 2, () => ({ x: 20, z: 0 }));
    expect(reacts(c, 'greet').length).toBe(0);
    r = run(N, [n], 3, (t) => ({ x: Math.max(5, 20 - (t - r.t) * 8), z: 0 }), { t0: r.t });
    const greets = reacts(c, 'greet');
    expect(greets.length).toBe(1);
    expect(greets[0][1].target.x).toBeLessThan(6); // (as he comes within six metres)
    expect(greets[0][1].target.x).toBeGreaterThan(5);
    r = run(N, [n], 2, () => ({ x: 7, z: 0 }), { t0: r.t }); // (still about: no more)
    expect(reacts(c, 'greet').length).toBe(1);
    r = run(N, [n], 1, () => ({ x: 30, z: 0 }), { t0: r.t });
    run(N, [n], 1, () => ({ x: 5, z: 0 }), { t0: r.t + 30 });
    expect(reacts(c, 'greet').length).toBe(2);
  });

  it('talks with its hands for as long as its bark takes to say', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = local(N, c);
    const { events } = run(N, [n], 1, () => ({ x: 3, z: 0 }));
    const bark = events.find(([name]) => name === 'bark');
    expect(bark[1]).toEqual({ area: 'x', who: 'jessica', name: null, text: 'Oh, hey, Morty. Brad’s around somewhere.' });
    const says = reacts(c, 'say');
    expect(says.length).toBe(1);
    expect(says[0][1].hold).toBeCloseTo(lineHold(bark[1].text), 6);
    expect(says[0][1].target.x).toBeCloseTo(3, 6);
  });

  it('keeps its bark to itself while the place’s hunters are after him, and barks again once they’ve stopped', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = local(N, c);
    N.hunt(true);
    let r = run(N, [n], 2, () => ({ x: 3, z: 0 }));
    expect(r.events.filter(([name]) => name === 'bark')).toEqual([]);
    expect(reacts(c, 'say').length).toBe(0);
    N.hunt(false);
    r = run(N, [n], 1, () => ({ x: 3, z: 0 }), { t0: r.t });
    expect(r.events.filter(([name]) => name === 'bark').length).toBe(1);
  });

  it('turns its head and talks with its hands when Morty talks to it, once a word', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { watch: 3 }, id: 'krombopulos' });
    const talk = { id: 'krombopulos', n: 4, hold: 2.5 };
    let r = run(N, [n], 1, () => ({ x: 1.5, z: 0.5 }), { talk });
    expect(reacts(c, 'say').length).toBe(1);
    expect(reacts(c, 'say')[0][1]).toMatchObject({ hold: 2.5 });
    r = run(N, [n], 1, () => ({ x: 1.5, z: 0.5 }), { t0: r.t, talk: { ...talk, id: 'someone-else', n: 5 } });
    run(N, [n], 1, () => ({ x: 1.5, z: 0.5 }), { t0: r.t, talk: { ...talk, n: 6 } });
    expect(reacts(c, 'say').length).toBe(2);
  });
});

describe('a walker’s body', () => {
  it('walks round Morty standing in its way, and still gets where it’s going', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[10, 0], [0, 0]], speed: 1.1, pause: 30 } });
    let closest = Infinity;
    let reached = false;
    for (let i = 0; i < 60 * 14; i++) {
      run(N, [n], 1 / 60, () => ({ x: 5, z: 0 }), { t0: i / 60 });
      const p = c.group.position;
      closest = Math.min(closest, Math.hypot(p.x - 5, p.z));
      if (Math.hypot(p.x - 10, p.z) < 0.5) reached = true;
    }
    expect(closest).toBeGreaterThan(0.6);
    expect(reached).toBe(true);
  });

  it('walks round whoever else stands in its way, as the place says', () => {
    const N = createNpcs({ id: 'x', area: AREA, others: () => [{ x: 5, z: 0, r: 0.3 }] });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[10, 0], [0, 0]], speed: 1.1, pause: 30 } });
    let closest = Infinity;
    for (let i = 0; i < 60 * 14; i++) {
      run(N, [n], 1 / 60, () => ({ x: 40, z: 40 }), { t0: i / 60 });
      closest = Math.min(closest, Math.hypot(c.group.position.x - 5, c.group.position.z));
    }
    expect(closest).toBeGreaterThan(0.5);
    expect(c.group.position.x).toBeGreaterThan(9.5);
  });

  it('steps out of the way of Morty walking at it', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    // (stood at its stop a long while, Morty coming straight down its x)
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[0, 0], [0, 0.01]], speed: 1.1, pause: 60 } });
    const r = run(N, [n], 1, () => ({ x: 8, z: 0 }));
    expect(Math.abs(c.group.position.z)).toBeLessThan(0.05);
    run(N, [n], 3, (t) => ({ x: 8 - (t - 1) * 2.5, z: 0, face: Math.PI, speed: 2.5 }), { t0: r.t });
    expect(Math.abs(c.group.position.z)).toBeGreaterThan(0.6);
  });

  it('paces its feet to how fast it really walks, its turns eased', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[10, 0], [0, 0]], speed: 0.9, pause: 2 } });
    run(N, [n], 3, () => ({ x: 40, z: 40 }));
    const u = last(c);
    expect(u.opts.motion.speed).toBeGreaterThan(0.75);
    expect(u.opts.motion.speed).toBeLessThan(1.05);
    expect(u.move).toBeCloseTo(Math.min(0.5, 0.9 / 2.4), 6); // (as it always was)
  });
});

describe('a figure in shapes', () => {
  it('goes about its business without looks or reactions to call', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure({ calls: false });
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { watch: 8, bark: { r: 4, lines: ['Hi.'] }, wander: [[4, 0], [0, 0]] } });
    expect(() => run(N, [n], 3, () => ({ x: 2, z: 0, speed: 2 }), { talk: { id: n.id, n: 1, hold: 2 } })).not.toThrow();
  });
});

describe('a place settling', () => {
  it('puts everyone home, their heads ahead and their feet still', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { hunt: { speed: 4, catchR: 1.1, always: true } } });
    run(N, [n], 1, () => ({ x: 20, z: 0 }));
    N.calm();
    expect(c.log.look.at(-1)).toBe(null);
    run(N, [n], 1 / 60, () => ({ x: 20, z: 0 }), { t0: 5 });
    expect(last(c).opts.motion.speed).toBeLessThan(1); // (put back home: no stride across the room)
  });
});

describe('a lookout (the vat’s buyers, turned by ./games/freeze.js)', () => {
  // a Gromflomite facing west, Morty's way
  const lookout = () => {
    const N = createNpcs({ id: 'vat', area: AREA });
    const c = figure();
    c.group.rotation.y = Math.PI + Math.PI / 2;
    const n = N.add(c, { x: 0, z: 0, face: Math.PI, ai: { watch: 8, lookout: true, bark: { r: 5, every: 1, lines: ['Where is the crystal, Sanchez?'] } }, id: 'g' });
    return { N, c, n };
  };
  const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const barks = (events) => events.filter(([name]) => name === 'bark');

  it('turns its back on the room while it’s told away, its head off Morty, with no word', () => {
    const { N, c, n } = lookout();
    N.lookout('away');
    const { events } = run(N, [n], 3, () => ({ x: -3, z: 0 }));
    expect(off(c.group.rotation.y, Math.PI + Math.PI + Math.PI / 2)).toBeLessThan(0.05);
    expect(c.log.look.filter(Boolean)).toEqual([]);
    expect(barks(events)).toEqual([]);
    expect(reacts(c, 'greet')).toEqual([]);
  });

  it('faces Morty with its head on him while it’s told to look', () => {
    const { N, c, n } = lookout();
    N.lookout('look');
    run(N, [n], 3, () => ({ x: 0, z: 3 }));
    expect(off(c.group.rotation.y, -Math.PI / 2 + Math.PI / 2)).toBeLessThan(0.05);
    expect(c.log.look.at(-1)).toEqual({ x: 0, z: 3 });
  });

  it('starts at him, once, when it’s seen him move', () => {
    const { N, c, n } = lookout();
    N.lookout('seen');
    run(N, [n], 2, () => ({ x: 0, z: 3 }));
    expect(reacts(c, 'alert')).toHaveLength(1);
  });

  it('watches as it always did when it’s told nothing, and once calmed', () => {
    const plain = lookout();
    const { events } = run(plain.N, [plain.n], 3, () => ({ x: 0, z: 3 }));
    expect(off(plain.c.group.rotation.y, 0)).toBeLessThan(0.05);
    expect(barks(events).length).toBeGreaterThan(0);
    const calmed = lookout();
    calmed.N.lookout('away');
    calmed.N.calm();
    const after = run(calmed.N, [calmed.n], 3, () => ({ x: 0, z: 3 }));
    expect(off(calmed.c.group.rotation.y, 0)).toBeLessThan(0.05);
    expect(barks(after.events).length).toBeGreaterThan(0);
  });
});

describe('nobody walks through anything', () => {
  const at = (c) => c.group.position;
  // (how far into a box { x, z, w, d } a body of radius r is: > 0 inside)
  const into = (p, b, r) => Math.min(b.w / 2 + r - Math.abs(p.x - b.x), b.d / 2 + r - Math.abs(p.z - b.z));

  it('a walker whose way runs through a crate goes round it, never into it', () => {
    const crate = { id: 'crate', x: 5, z: 0, w: 2, d: 2 };
    const N = createNpcs({ id: 'x', area: AREA, hard: { colliders: [{ kind: 'box', ...crate, turn: 0 }], walls: [] } });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[10, 0], [0, 0]], speed: 1.5, pause: 0.1 } });
    let worst = -Infinity;
    for (let s = 0; s < 20; s++) {
      run(N, [n], 0.5, () => ({ x: 40, z: 40 }), { t0: s * 0.5 });
      worst = Math.max(worst, into(at(c), crate, 0.3));
    }
    expect(worst).toBeLessThanOrEqual(1e-6);
  });

  it('nor through the place’s own solids when it has no others', () => {
    const N = createNpcs({ id: 'x', area: AREA, solids: [{ id: 'pillar', x: 3, z: 0, r: 0.5 }] });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[6, 0], [0, 0]], speed: 1.5, pause: 0.1 } });
    let nearest = Infinity;
    for (let s = 0; s < 20; s++) {
      run(N, [n], 0.25, () => ({ x: 40, z: 40 }), { t0: s * 0.25 });
      nearest = Math.min(nearest, Math.hypot(at(c).x - 3, at(c).z));
    }
    expect(nearest).toBeGreaterThanOrEqual(0.8 - 1e-6);
  });

  it('round a fence across its way, to its stop on the far side, never through it', () => {
    // (a fence along z = 0, from x = −3 to 3; its stop on the far side of it: ./wayRound.js)
    const fence = [-3, 0, 3, 0, 0.2];
    const N = createNpcs({ id: 'x', area: AREA, hard: { colliders: [], walls: [fence] } });
    const c = figure();
    c.group.position.set(0, 0, -2);
    const n = N.add(c, { x: 0, z: -2, face: 0, ai: { wander: [[0, 2], [0, -2]], speed: 1.5, pause: 30 } });
    const where = () => ({ x: at(c).x, z: at(c).z });
    let prev = where();
    let arrived = false;
    let lowest = Infinity;
    for (let s = 0; s < 60 && !arrived; s++) {
      run(N, [n], 0.25, () => ({ x: 40, z: 40 }), { t0: s * 0.25 });
      const p = where();
      if (Math.abs(p.x) < 3) lowest = Math.min(lowest, Math.abs(p.z));
      expect(crossesWall(prev, p, [fence]), 'through the fence').toBe(false);
      prev = p;
      arrived = Math.hypot(p.x, p.z - 2) < 0.35;
    }
    expect(arrived, 'came to its stop').toBe(true);
    expect(n.i, 'took the stop, not gave it up').toBe(1);
    // (and never pressed to the fence on the way: a body's room and the fence's half off it, where it's beside it)
    expect(lowest).toBeGreaterThanOrEqual(0.3 + 0.1 - 1e-6);
  });

  it('nor through a wall it can’t get round: held at it, and on to its next stop', () => {
    // (a wall right across the place along z = 0: no way round, so as ever)
    const N = createNpcs({ id: 'x', area: AREA, hard: { colliders: [], walls: [[-60, 0, 60, 0, 0.2]] } });
    const c = figure();
    c.group.position.set(0, 0, -2);
    const n = N.add(c, { x: 0, z: -2, face: 0, ai: { wander: [[0, 2], [0, -2]], speed: 1.5, pause: 0.1 } });
    let nearest = Infinity;
    for (let s = 0; s < 40; s++) {
      run(N, [n], 0.25, () => ({ x: 40, z: 40 }), { t0: s * 0.25 });
      expect(at(c).z, 'this side of it').toBeLessThan(0);
      nearest = Math.min(nearest, -at(c).z);
    }
    // (a wall's thickness is how far its line keeps a body off: 0.2, and the body's 0.3)
    expect(nearest).toBeGreaterThanOrEqual(0.2 + 0.3 - 1e-6);
    expect(nearest).toBeLessThan(0.55);
    expect(n.i, 'gave the stop up').toBeGreaterThan(0);
  });

  it('walks a line that crosses no wall step for step as it did, walls about or none', () => {
    // (the same round, once with no walls and once with a wall off to the side that its line never crosses)
    const walk = (walls) => {
      const N = createNpcs({ id: 'x', area: AREA, hard: { colliders: [], walls } });
      const c = figure();
      c.group.position.set(0, 0, 0);
      const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[10, 0], [0, 4], [0, 0]], speed: 1.3, pause: 0.4 } });
      const steps = [];
      for (let s = 0; s < 80; s++) {
        run(N, [n], 0.25, () => ({ x: 40, z: 40 }), { t0: s * 0.25 });
        steps.push([c.group.position.x, c.group.position.z, c.group.rotation.y, n.i]);
      }
      return { steps, way: n.way };
    };
    const bare = walk([]);
    const walled = walk([[-20, -20, 20, -20, 0.12]]);
    expect(walled.steps).toEqual(bare.steps);
    expect(walled.way, 'laid no way round').toBeNull();
  });

  it('goes into what its own route goes into: its couch', () => {
    const couch = { id: 'couch', x: 4, z: 0, w: 2, d: 1 };
    const N = createNpcs({ id: 'x', area: AREA, solids: [couch] });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[4, 0], [0, 0]], speed: 1.5, pause: 3 } });
    run(N, [n], 4, () => ({ x: 40, z: 40 }));
    expect(Math.hypot(at(c).x - 4, at(c).z)).toBeLessThan(0.35);
  });

  it('walks into Morty no further than his edge, and into no one else', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const a = figure();
    const b = figure();
    const na = N.add(a, { x: 0, z: 0, face: 0, ai: { wander: [[6, 0], [0, 0]], speed: 1.5, pause: 0.1 } });
    const nb = N.add(b, { x: 6, z: 0, face: 0, ai: { wander: [[0, 0], [6, 0]], speed: 1.5, pause: 0.1 } });
    let apart = Infinity;
    let fromMorty = Infinity;
    for (let s = 0; s < 40; s++) {
      run(N, [na, nb], 0.1, () => ({ x: 3, z: 0.2 }), { t0: s * 0.1 });
      apart = Math.min(apart, Math.hypot(at(a).x - at(b).x, at(a).z - at(b).z));
      for (const c of [a, b]) fromMorty = Math.min(fromMorty, Math.hypot(at(c).x - 3, at(c).z - 0.2));
    }
    expect(fromMorty).toBeGreaterThanOrEqual(0.7 - 1e-3);
    expect(apart).toBeGreaterThanOrEqual(0.6 - 0.05);
  });

  it('isn’t kept from Morty while he’s up in the cruiser', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const c = figure();
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[3, 0], [0, 0]], speed: 1.5, pause: 5 } });
    for (let i = 0; i < 240; i++) N.step(n, i / 60, 1 / 60, { morty: { x: 3, z: 0, face: 0, speed: 0 }, flying: true, done: [], emit: () => {} });
    expect(Math.hypot(at(c).x - 3, at(c).z)).toBeLessThan(0.35);
  });

  it('passes a stop it can get no nearer to, rather than pressing at it for ever', () => {
    const wall = { kind: 'box', id: 'wall', x: 5, z: 0, w: 1, d: 30, turn: 0 };
    const N = createNpcs({ id: 'x', area: AREA, hard: { colliders: [wall], walls: [] } });
    const c = figure();
    // (its second stop is past the wall, and it doesn't start in it: not its own)
    const n = N.add(c, { x: 0, z: 0, face: 0, ai: { wander: [[2, 0], [8, 0], [0, 3]], speed: 1.5, pause: 0.1 } });
    run(N, [n], 12, () => ({ x: -40, z: -40 }));
    expect(n.i).toBeGreaterThanOrEqual(2);
    expect(at(c).x).toBeLessThan(5 - 0.5 - 0.3 + 1e-6);
  });

  it('says where its walkers are, for Morty to walk into', () => {
    const N = createNpcs({ id: 'x', area: AREA });
    const placed = (x, z) => {
      const c = figure();
      c.group.position.set(x, 0, z);
      return c;
    };
    N.add(placed(1, 2), { x: 1, z: 2, face: 0, ai: { wander: [[1, 2]], speed: 1 } });
    N.add(placed(5, 5), { x: 5, z: 5, face: 0, ai: { watch: 4 } });
    expect(N.posts()).toEqual([{ id: 'gromflomite', x: 1, z: 2, r: 0.3 }]);
  });
});

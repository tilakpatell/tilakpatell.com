import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { THINGS, createActivities } from './activities';
import { LINES, createLines, lineFor } from './activityLines';

const DT = 1 / 60;
// frames of the controller with the keys as given, the clock running on
const frames = (acts, n, input = {}, t = { clock: 0 }) => {
  for (let i = 0; i < n; i++) acts.frame(DT, (t.clock += DT), input);
};
const said = () => {
  const lines = [];
  return { lines, say: (text) => lines.push(text) };
};

describe('the things you work aboard', () => {
  it('opens the Falcon’s table and station, and the RV’s galley and radio, and nothing else', () => {
    expect(THINGS.falcon).toEqual(['table', 'station']);
    expect(THINGS.rv).toEqual(['galley', 'radio']);
    const f = createActivities({ kind: 'falcon' });
    expect(f.can('table')).toBe(true);
    expect(f.can('bunk')).toBe(false);
    expect(f.open('bunk')).toBe(false);
    expect(createActivities({ kind: 'rv' }).can('radio')).toBe(true);
    expect(createActivities({ kind: 'xwing' }).can('table')).toBe(false);
  });

  it('hangs its props in the build, what is only light casting no shadow', () => {
    const root = new THREE.Group();
    createActivities({ kind: 'falcon' }).attach(root);
    expect(root.getObjectByName('dejarik-holo')).toBeTruthy();
    expect(root.getObjectByName('falcon-console')).toBeTruthy();
    const lightOnly = [];
    root.traverse((o) => o.userData.lightOnly && lightOnly.push(o));
    expect(lightOnly.length).toBeGreaterThan(8);
    for (const o of lightOnly) expect(o.castShadow).toBe(false);
    const coach = new THREE.Group();
    createActivities({ kind: 'rv' }).attach(coach);
    expect(coach.getObjectByName('rv-bench')).toBeTruthy();
    expect(coach.getObjectByName('rv-radio')).toBeTruthy();
  });
});

describe('dejarik against Chewie', () => {
  it('picks a creature, moves it, waits on Chewie’s move, and stands up with S', () => {
    const { lines, say } = said();
    const acts = createActivities({ kind: 'falcon', say });
    expect(acts.open('table', { x: 3.6, z: -5.6 })).toBe(true);
    expect(acts.active()).toBe('table');
    expect(lines[0]).toMatch(/^Han: /);
    expect(acts.prompt()).toMatch(/^Pick up the /);
    const shot = acts.shot();
    expect(shot.pos[1]).toBeGreaterThan(shot.look[1]);
    // (D: the next creature, on the key's edge only)
    const first = acts.prompt();
    frames(acts, 1, { strafe: 1 });
    frames(acts, 5, { strafe: 1 });
    frames(acts, 1, {});
    expect(acts.prompt()).not.toBe(first);
    acts.press();
    expect(acts.prompt()).toMatch(/^(Move it here|Take the )/);
    // (S puts it back)
    frames(acts, 1, { move: -1 });
    frames(acts, 1, {});
    expect(acts.prompt()).toMatch(/^Pick up the /);
    acts.press();
    acts.press();
    expect(acts.prompt()).toBeNull(); // (Chewie's turn: no E)
    frames(acts, 70);
    expect(acts.prompt()).toMatch(/^Pick up the /);
    frames(acts, 1, { move: -1 });
    expect(acts.active()).toBeNull();
  });

  it('closes on Esc and keeps the game for the next sitting', () => {
    const acts = createActivities({ kind: 'falcon' });
    acts.open('table');
    acts.press();
    acts.press();
    frames(acts, 70);
    expect(acts.close()).toBe(true);
    expect(acts.close()).toBe(false);
    expect(acts.shot()).toBeNull();
    acts.open('table');
    expect(acts.prompt()).toMatch(/^Pick up the /);
  });
});

describe('the engineering station', () => {
  // the needle swept with D and A until the station says lock, then E
  const align = (acts) => {
    let dir = 1;
    for (let i = 0; i < 900; i++) {
      if (/^Lock/.test(acts.prompt())) return acts.press();
      if (i % 150 === 149) dir = -dir;
      frames(acts, 1, { strafe: dir });
    }
    throw new Error('never in the band');
  };

  it('aligns three in turn, then sends the shields to full and mends the hull, once a walk', () => {
    const mends = [];
    const ship = { read: () => ({ shield: 40, wear: 0.5 }), mend: (m) => mends.push(m) };
    const { lines, say } = said();
    const acts = createActivities({ kind: 'falcon', ship, say });
    acts.open('station', { x: 4.6, z: -6.2 });
    expect(acts.prompt()).toMatch(/the coolant flow/);
    align(acts);
    expect(acts.prompt()).toMatch(/the power routing/);
    align(acts);
    align(acts);
    expect(mends).toEqual([{ shield: 60, wear: 0.15 }]);
    expect(lines.at(-1)).toMatch(/^Han: /);
    expect(acts.prompt()).toMatch(/^Run the cycle again/);
    // (again, the same walk: the shields, not the hull)
    acts.press();
    for (let i = 0; i < 3; i++) align(acts);
    expect(mends[1]).toEqual({ shield: 60, wear: 0 });
    acts.fresh();
    acts.press();
    for (let i = 0; i < 3; i++) align(acts);
    expect(mends[2].wear).toBe(0.15);
  });

  it('faults a lock out of the band, with a word from the crew', () => {
    const { lines, say } = said();
    const acts = createActivities({ kind: 'falcon', ship: { read: () => ({ shield: 100, wear: 0 }), mend() {} }, say });
    acts.open('station');
    expect(acts.prompt()).toMatch(/^Turn to the band/);
    acts.press();
    expect(lines.at(-1)).toMatch(/^(Han|Chewie): /);
  });
});

describe('the RV’s galley and radio', () => {
  it('lights the hob, says when it is in the green, and lets a batch off', () => {
    const { lines, say } = said();
    const acts = createActivities({ kind: 'rv', say });
    acts.open('galley');
    expect(acts.prompt()).toMatch(/^Light the burner/);
    acts.press();
    expect(lines.at(-1)).toMatch(/^(Jesse|Walt): /);
    expect(acts.prompt()).toMatch(/^Let it off in the green/);
    for (let i = 0; i < 60 * 12 && !lines.some((l) => /green\./.test(l)); i++) frames(acts, 1);
    expect(lines.some((l) => /in the green/.test(l))).toBe(true);
    acts.press();
    expect(lines.at(-1)).toMatch(/^(Walt|Jesse): /);
    expect(acts.prompt()).toBeNull();
  });

  it('runs the scanner through the nearest places, reading each off', () => {
    const { lines, say } = said();
    const places = [
      { id: 'far', name: 'Far Reach', at: [0, 0, -900] },
      { id: 'near', name: 'Near Rock', at: [100, 0, 0] },
    ];
    const acts = createActivities({ kind: 'rv', beacons: () => ({ ship: { x: 0, y: 0, z: 0, heading: 0 }, places }), say, distance: (u) => `${Math.round(u)} u` });
    acts.open('radio');
    frames(acts, 2);
    acts.press();
    expect(lines.at(-1)).toMatch(/^Far Reach · \d{3}\.\d{3} MHz · bearing 000°$/);
    frames(acts, 1, { strafe: 1 });
    expect(lines.at(-1)).toMatch(/^Near Rock · .* bearing 090°$/);
    expect(acts.prompt()).toMatch(/^Next channel/);
    const empty = createActivities({ kind: 'rv', beacons: () => ({ ship: null, places: [] }), say });
    empty.open('radio');
    expect(lines.at(-1)).toMatch(/alone out here/);
  });
});

describe('the crew’s lines', () => {
  it('names who says each, takes them in turn, and is null where there are none', () => {
    for (const thing of Object.values(LINES)) for (const list of Object.values(thing)) for (const [who, words] of list) expect(who && words).toBeTruthy();
    const next = createLines();
    expect(next('table', 'take')).toBe(lineFor('table', 'take', 0));
    expect(next('table', 'take')).toBe(lineFor('table', 'take', 1));
    expect(lineFor('table', 'nothing')).toBeNull();
  });
});

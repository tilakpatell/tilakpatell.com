import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KINDS, feelOf } from './events.js';
import { createFelt } from './felt.js';
import { feelSettings } from './settings.js';

// Every fight's shake the two maps set by hand until now, with the kind and weight it became: `today` is the number
// the line held (the trauma, held at 1 by lib/three/feel.js), `weight` the literal the scene now passes (or a
// stand-in for a weight the scene works out, with its today worked out alike). Each must give today's shake within
// 0.05 (the manager's rule for this piece).
export const SITES = [
  // src/components/universe/scene.js
  ['universe', 'a bump on the hit law (r.shake = 0.15 at full)', 0.15 * 4, 'glance', 0.15 / 0.15],
  ['universe', 'a bump, a light one (r.shake = 0.03)', 0.03 * 4, 'glance', 0.03 / 0.15],
  ['universe', 'the Remover brought down', 0.9, 'blastNear', 0.89],
  ['universe', 'a Citadel generator hit', 0.5, 'blastNear', 0.44],
  ['universe', 'the Citadel falls, near (1.2, held at 1)', 1, 'blastNear', 1],
  ['universe', 'a hunter killed', 0.2, 'kill', 0],
  ['universe', 'a hunter killed (helped)', 0.2, 'kill', 0],
  ['universe', 'a round’s blast, big', 0.6, 'blastNear', 0.56],
  ['universe', 'a round’s blast', 0.3, 'blastNear', 0.22],
  ['universe', 'a hit on you', 0.3, 'hullStruck', 0.43],
  ['universe', 'a hit on you by its weight (h.k = 1)', 0.35, 'hullStruck', 0.5],
  ['universe', 'a hit on you by its weight (h.k = 0.2)', 0.2 * 0.35, 'hullStruck', 0.2 * 0.5],
  ['universe', 'a rock’s crash', 0.9, 'crash', 1],
  ['universe', 'a glance off a body', 0.25, 'glance', 0.42],
  ['universe', 'a crash into a body', 0.9, 'crash', 1],
  ['universe', 'rammed', 0.9, 'crash', 1],
  ['universe', 'a pilot killed', 0.2, 'kill', 0],
  ['universe', 'pulled out of a jump', 0.6, 'blastNear', 0.56],
  ['universe', 'a roamer’s heavy bolt', 0.35, 'hullStruck', 0.5],
  ['universe', 'a turbolaser’s bolt', 0.45, 'hullStruck', 0.64],
  ['universe', 'a capital ship dying', 0.5, 'blastNear', 0.44],
  ['universe', 'a capital ship’s part blown', 0.25, 'blastNear', 0.17],
  ['universe', 'a capital ship killed', 1, 'blastNear', 1],
  ['universe', 'the Remover fires', 0.9, 'blastNear', 0.89],
  ['universe', 'a meteor strikes', 0.5, 'blastNear', 0.44],
  ['universe', 'a blast that hurts (damage 6)', 0.4 + 6 / 60, 'blastNear', 1 / 3 + 6 / 54],
  ['universe', 'a blast that hurts (damage 30)', 0.4 + 30 / 60, 'blastNear', 1 / 3 + 30 / 54],
  ['universe', 'a blast within 90', 0.35, 'blastNear', 0.28],
  ['universe', 'hurt on foot', 0.08, 'hitOnYou', 0.16],
  // src/components/galaxy/scene.js
  ['galaxy', 'a round’s blast, big', 0.6, 'blastNear', 0.56],
  ['galaxy', 'a round’s blast', 0.3, 'blastNear', 0.22],
  ['galaxy', 'a kill', 0.2, 'kill', 0],
  ['galaxy', 'a hunter killed', 0.2, 'kill', 0],
  ['galaxy', 'a hit on you', 0.3, 'hullStruck', 0.43],
  ['galaxy', 'a glance', 0.25, 'glance', 0.42],
  ['galaxy', 'a crash', 0.9, 'crash', 1],
  ['galaxy', 'rammed', 0.9, 'crash', 1],
  ['galaxy', 'thrown out of a jump', 0.8, 'blastNear', 0.78],
  ['galaxy', 'thrown off a tractor’s ship', 0.7, 'crash', 0.5],
  ['galaxy', 'a pilot killed', 0.2, 'kill', 0],
];

describe('the maps’ shakes on the table', () => {
  it('gives every site today’s shake within 0.05', () => {
    for (const [map, what, today, kind, weight] of SITES) {
      expect(KINDS, `${map}: ${what}`).toContain(kind);
      expect(Math.abs(feelOf(kind, weight).shake - today), `${map}: ${what}`).toBeLessThanOrEqual(0.05);
    }
  });

  it('calls the table at every site with a kind it has and a weight in nought to one', () => {
    for (const [file, n] of [['src/components/universe/scene.js', 25], ['src/components/galaxy/scene.js', 10]]) {
      const src = readFileSync(file, 'utf8');
      const calls = [...src.matchAll(/felt\('(\w+)', ([^)]+?)(?:, [^)]+)?\)\)/g)];
      // (and the hit in `hurt`, its kind by whether the shields held it: a kind each side)
      const chosen = [...src.matchAll(/felt\(state\.shield < THROUGH \? '(\w+)' : '(\w+)', ([\d.]+)\)\)/g)];
      expect(chosen.length, file).toBe(1);
      for (const [, a, b] of chosen) for (const k of [a, b]) expect(KINDS).toContain(k);
      expect(calls.length + chosen.length, file).toBe(n);
      for (const [, kind, w] of calls) {
        expect(KINDS, `${file}: ${kind}`).toContain(kind);
        const literal = Number(w.split(' ? ')[0]);
        if (Number.isFinite(literal)) expect(literal >= 0 && literal <= 1, `${file}: ${w}`).toBe(true);
      }
    }
  });
});

describe('felt: a scene’s one call', () => {
  const pad = () => {
    const p = { connected: true, played: [] };
    p.vibrationActuator = { playEffect: (t, e) => (p.played.push(e), Promise.resolve()) };
    return p;
  };
  const rumbleOn = (p) => ({ play: (r) => r && p.played.push(r) });

  it('gives the shake to add, and plays the rumble on the pad', () => {
    const p = pad();
    const felt = createFelt({ rumble: rumbleOn(p) });
    expect(felt('hullStruck', 1)).toBeCloseTo(feelOf('hullStruck', 1).shake);
    expect(p.played).toEqual([feelOf('hullStruck', 1).rumble]);
  });

  it('gives no shake with motion reduced, and still rumbles', () => {
    const p = pad();
    const felt = createFelt({ reduced: true, rumble: rumbleOn(p) });
    expect(felt('crash', 1)).toBe(0);
    expect(p.played).toHaveLength(1);
  });

  it('shakes but does not rumble for what was not yours (a mate’s kill)', () => {
    const p = pad();
    const felt = createFelt({ rumble: rumbleOn(p) });
    expect(felt('kill', 0, false)).toBeCloseTo(0.2);
    expect(p.played).toHaveLength(0);
  });

  it('works with no rumble at all, and reads its settings from the one place', () => {
    expect(createFelt()('blastNear', 1)).toBeCloseTo(1);
    expect(feelSettings()).toEqual({ shake: 1, flash: 1, pause: 1, rumble: 1 });
    expect(createFelt({ settings: () => ({ shake: 0.5 }) })('blastNear', 1)).toBeCloseTo(0.5);
  });
});

describe('the maps’ hitstops, from the table', () => {
  it('holds a kill 60 ms and a crash 90, as before', async () => {
    const { HITSTOP } = await import('../../components/universe/flightRig.js');
    expect(HITSTOP).toEqual({ crash: 90, kill: 60 });
  });
});

describe('felt: the kick and the film', () => {
  it('hands the kick its degrees and what it points at, and the film its answer', () => {
    const kicks = [];
    const films = [];
    const felt = createFelt({ kick: (deg, at) => kicks.push([deg, at]), film: { hit: (f) => films.push(f) } });
    felt('hullStruck', 1);
    expect(kicks).toEqual([[feelOf('hullStruck', 1).kick.deg, 'hit']]);
    expect(films).toEqual([feelOf('hullStruck', 1).film]);
    felt('shieldsStruck', 1);
    expect(kicks[1]).toEqual([feelOf('shieldsStruck', 1).kick.deg, 'hit']);
    expect(films[1]).toBe(null); // (a hit the shields take moves the film not at all)
  });

  it('gives no kick with motion reduced, nor for a kind with none', () => {
    const kicks = [];
    createFelt({ reduced: true, kick: (deg) => kicks.push(deg) })('hullStruck', 1);
    createFelt({ kick: (deg) => kicks.push(deg) })('blastNear', 1);
    expect(kicks).toEqual([]);
  });

  it('kicks and films nothing for what was not yours', () => {
    const kicks = [];
    const films = [];
    createFelt({ kick: (d) => kicks.push(d), film: { hit: (f) => films.push(f) } })('hullStruck', 1, false);
    expect([kicks, films]).toEqual([[], []]);
  });
});

describe('felt: the pause and what a scene imports', () => {
  it('gives a kind’s pause with the visitor’s settings, kept with motion reduced', async () => {
    const felt = createFelt({ reduced: true });
    expect(felt.pause('kill', 0)).toBe(60);
    expect(felt.pause('kill', 1)).toBe(100);
    expect(createFelt({ settings: () => ({ pause: 0 }) }).pause('kill', 1)).toBe(0);
  });

  it('hands a scene the kick, the film and the critical vignette from one file', async () => {
    const m = await import('./felt.js');
    expect(typeof m.createKick).toBe('function');
    expect(typeof m.createFilm).toBe('function');
    expect(typeof m.bySize).toBe('function');
    expect(m.criticalVignette()).toBeCloseTo(feelOf('critical', 1).film.vignette);
    expect(m.criticalVignette({ flash: 0 })).toBe(0);
  });
});

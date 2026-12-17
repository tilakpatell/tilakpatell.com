// The table of what a player can do in each fight, held to the code that
// binds it today: where a module under src/lib or src/runtime exports its
// bindings the test reads them, and where a scene keeps a key map as a
// literal the test reads the scene as text. The scenes' own modules are held
// to it from outside both, in scripts/hands-table.test.mjs (src/lib imports
// no page: docs/health/RULES.md). What no test can read (a key compared inline in a handler) is listed
// in the evidence (docs/superpowers/evidence/combat-ui/2026-12-17-the-hands.md).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FIGHTS, PLACES, ACTIONS, KINDS, PAD_INPUTS, MOUSE, WHENS, isKeyCode, actionsOf, actionOf } from './actions';
import { PAD_CAPS } from '../padInUse';
import { helmInput } from '../../runtime/imperial/capital/helmRules';

// a scene's key map, `const NAME = { … };` on one line, as { key: value } (e.key lower case → what it means)
function literalMap(file, name) {
  const text = readFileSync(new URL(file, import.meta.url), 'utf8');
  const line = text.split('\n').find((l) => l.startsWith(`const ${name} = {`) || l.startsWith(`export const ${name} = Object.freeze({`));
  if (!line) throw new Error(`${name} not found in ${file}`);
  const out = {};
  for (const m of line.matchAll(/(?:'([^']*)'|([A-Za-z0-9]+)):\s*(?:'([^']*)'|null)/g)) out[m[1] ?? m[2]] = m[3] ?? null;
  return out;
}

// e.key, lower case, as on a QWERTY layout → the KeyboardEvent.code that types it
const CODE_OF_KEY = (key) => {
  if (key === ' ') return ['Space'];
  if (key === 'shift') return ['ShiftLeft', 'ShiftRight'];
  if (key === 'enter') return ['Enter'];
  if (key === 'escape') return ['Escape'];
  if (/^arrow/.test(key)) return [`Arrow${key[5].toUpperCase()}${key.slice(6)}`];
  if (/^[a-z]$/.test(key)) return [`Key${key.toUpperCase()}`];
  if (/^[0-9]$/.test(key)) return [`Digit${key}`];
  throw new Error(`no code for ${key}`);
};

describe('the table', () => {
  it('has every fight', () => {
    expect(FIGHTS).toEqual(['flight', 'gunner', 'helm', 'battery', 'sortie', 'duel', 'foot']);
    expect(PLACES).toEqual([...FIGHTS, 'menu', 'map', 'talk']);
    for (const f of FIGHTS) expect(actionsOf(f).length).toBeGreaterThan(0);
  });

  it('holds every fight among its places, and every place in its actions', () => {
    for (const f of FIGHTS) expect(PLACES).toContain(f);
    expect(Object.keys(ACTIONS).sort()).toEqual([...PLACES].sort());
  });

  it('has every fight read in, beyond its way out', () => {
    for (const f of FIGHTS) expect(actionsOf(f).filter((a) => a.id !== 'out').length, f).toBeGreaterThan(0);
  });

  it('gives every action its whole shape', () => {
    for (const f of PLACES) {
      const ids = new Set();
      for (const a of actionsOf(f)) {
        expect(ids.has(a.id), `${f}.${a.id} twice`).toBe(false);
        ids.add(a.id);
        expect(a.id).toMatch(/^[a-z][A-Za-z0-9]*$/);
        // two or three words (a fourth only for a short word: “Nose up”, “Go in or land”), sentence case
        expect(a.name.split(' ').length, `${f}.${a.id}: ${a.name}`).toBeLessThanOrEqual(4);
        expect(a.name[0], a.name).toBe(a.name[0].toUpperCase());
        expect(a.name.slice(1), a.name).toBe(a.name.slice(1).replace(/\b[A-Z][a-z]/g, (s) => s.toLowerCase()));
        expect(KINDS).toContain(a.kind);
        expect(Array.isArray(a.keys)).toBe(true);
        for (const k of a.keys) expect(isKeyCode(k), `${f}.${a.id}: ${k}`).toBe(true);
        expect(Array.isArray(a.pad)).toBe(true);
        for (const p of a.pad) expect(PAD_INPUTS, `${f}.${a.id}: ${p}`).toContain(p);
        expect(a.touch === null || typeof a.touch === 'string').toBe(true);
        if ('mouse' in a) expect(MOUSE).toContain(a.mouse);
        if ('with' in a) expect(PAD_INPUTS).toContain(a.with);
        expect(Array.isArray(a.unread)).toBe(true);
        for (const h of a.unread) expect(['keys', 'pad', 'touch'], `${f}.${a.id}`).toContain(h);
        if (a.unread.includes('pad')) expect(a.pad.length, `${f}.${a.id}: an unread pad names a button`).toBeGreaterThan(0);
        expect(typeof a.toggle).toBe('boolean');
        expect(typeof a.change).toBe('boolean');
        if (a.toggle) expect(a.kind, `${f}.${a.id}: only a hold can be a toggle`).toBe('hold');
        if ('held' in a) for (const [h, t] of Object.entries(a.held)) expect(['keys', 'pad'].includes(h) && t > 0, `${f}.${a.id}: held ${h}`).toBe(true);
        if ('when' in a) expect(WHENS).toContain(a.when);
        if ('shift' in a) expect(a.shift).toBe(true);
        if (a.kind === 'axis') {
          expect(typeof a.axis).toBe('string');
          expect([-1, 1]).toContain(a.sign);
        }
      }
    }
  });

  it('marks a pad unread only where no code reads one: the Destroyer’s stations and the duel', () => {
    const unread = (f) => actionsOf(f).filter((a) => a.unread.includes('pad')).map((a) => a.id);
    expect(unread('flight')).toEqual(['todo', 'confirm']);
    // (the foot's controller is read today for the walk, the look, the burst and the act; the rest is the characters lane's to wire)
    expect(actionsOf('foot').filter((a) => a.pad.length && !a.unread.includes('pad')).map((a) => a.id)).toEqual(['forward', 'back', 'stepLeft', 'stepRight', 'lookLeft', 'lookRight', 'burst', 'act', 'out']);
    expect(unread('gunner')).toEqual([]);
    for (const f of ['helm', 'battery', 'sortie', 'duel']) for (const a of actionsOf(f)) if (a.pad.length) expect(a.unread, `${f}.${a.id}`).toContain('pad');
  });

  it('never lets the way out be changed, and has one in every fight', () => {
    for (const f of FIGHTS) {
      const out = actionsOf(f).filter((a) => a.keys.includes('Escape'));
      expect(out.length, f).toBeGreaterThan(0);
      for (const a of out) expect(a.change, `${f}.${a.id}`).toBe(false);
    }
  });

  it('is frozen', () => {
    expect(Object.isFrozen(ACTIONS)).toBe(true);
    expect(Object.isFrozen(actionOf('flight', 'boost'))).toBe(true);
    expect(Object.isFrozen(actionOf('flight', 'boost').keys)).toBe(true);
  });
});

describe('flight, held to the universe map’s code', () => {
  const KEYS = literalMap('../../components/universe/scene.js', 'KEYS');
  // the scene's own names for what its keys hold → the table's actions
  const HELD = { up: 'throttleUp', down: 'throttleDown', a: 'rollLeft', d: 'rollRight', left: 'turnLeft', right: 'turnRight', pitchUp: 'noseUp', pitchDown: 'noseDown', boost: 'boost', fire: 'fire' };

  it('has each of the scene’s held keys on the action it holds', () => {
    for (const [key, held] of Object.entries(KEYS)) {
      const a = actionOf('flight', HELD[held]);
      expect(a, `${key} → ${held}`).toBeTruthy();
      for (const code of CODE_OF_KEY(key)) expect(a.keys, `${key} → ${a.id}`).toContain(code);
    }
  });



  it('has the galaxy’s key map as the universe map’s', () => {
    expect(literalMap('../../components/galaxy/scene.js', 'KEYS')).toEqual(KEYS);
  });

  it('agrees with PAD_CAPS on which button each control is', () => {
    // PAD_CAPS names a standard pad's control as the Xbox legend; the table's button is the reading's name
    const LEGEND = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', start: 'Start', back: 'View', l3: 'L3', r3: 'R3', up: '↑', down: '↓', left: '←', right: '→', 'ly-': 'LS', 'ly+': 'LS', 'lx-': 'LS', 'lx+': 'LS', 'ry-': 'RS', 'ry+': 'RS', 'rx-': 'RS', 'rx+': 'RS' };
    // PAD_CAPS's names that are another fight's or another map's (home: the galaxy's ↓), or name an axis's stick
    const AS = { throttle: 'throttleUp', nose: 'noseUp', brake: 'throttleDown', menu: 'out' };
    for (const [name, cap] of Object.entries(PAD_CAPS)) {
      const a = actionOf('flight', AS[name] ?? name);
      expect(a, name).toBeTruthy();
      expect(a.pad.map((p) => LEGEND[p]), `${name}`).toContain(cap);
    }
  });


});

describe('the gunner’s seats, held to ride.js', () => {
  it('keeps every key the gunner’s table names (ride.js’s KEPT)', () => {
    const text = readFileSync(new URL('../../components/universe/ride/ride.js', import.meta.url), 'utf8');
    const line = text.split('\n').find((l) => l.startsWith('const KEPT = new Set(['));
    const kept = new Set([...line.matchAll(/'([^']*)'/g)].flatMap((m) => CODE_OF_KEY(m[1])));
    for (const a of actionsOf('gunner')) for (const k of a.keys) expect(kept.has(k), `${a.id}: ${k}`).toBe(true);
  });
});

describe('the helm, held to helmRules.js and tour.js', () => {
  const steer = (codes) => helmInput((c) => (codes.includes(c) ? 1 : 0), null);
  const AXIS = { wheel: 'yaw', pitch: 'pitch', engines: 'throttle' };

  it('steers the ship from each axis’s keys as helmInput does', () => {
    for (const a of actionsOf('helm').filter((x) => x.kind === 'axis')) {
      for (const k of a.keys) expect(Math.sign(steer([k])[AXIS[a.axis]]), `${a.id}: ${k}`).toBe(a.sign);
    }
  });

  it('readies each heavy attack on tour.js’s ATTACK_KEYS', () => {
    const keys = literalMap('../../runtime/imperial/tour.js', 'ATTACK_KEYS');
    expect(Object.keys(keys).length).toBe(5);
    for (const [code, id] of Object.entries(keys)) expect(actionOf('helm', id)?.keys, id).toEqual([code]);
  });
});

describe('on foot, held to the scene’s FOOT_KEYS and footInput.js', () => {
  const KEYS = literalMap('../../components/universe/scene.js', 'KEYS');
  const FOOT_KEYS = { ...KEYS, ...literalMap('../../components/universe/scene.js', 'FOOT_KEYS') };
  const HELD = { up: 'forward', down: 'back', left: 'lookLeft', right: 'lookRight', strafeL: 'stepLeft', strafeR: 'stepRight', boost: 'run', jump: 'burst' };

  it('has each held key on the action it holds today, or on the one the table moved it to, marked unread', () => {
    for (const [key, held] of Object.entries(FOOT_KEYS)) {
      if (held === null) continue; // (F: footKey's own, the trigger)
      for (const code of CODE_OF_KEY(key)) {
        const owner = actionsOf('foot').find((a) => a.keys.includes(code));
        expect(owner, `${key} → ${held}`).toBeTruthy();
        if (owner.id !== HELD[held]) expect(owner.unread, `${key}: today ${held}, in the table ${owner.id}`).toContain('keys');
      }
    }
  });


});

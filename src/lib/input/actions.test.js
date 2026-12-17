// The table of what a player can do in each fight, held to the code that
// binds it today: where a module exports its bindings the test reads them,
// and where a scene keeps a key map as a literal the test reads the scene as
// text. What no test can read (a key compared inline in a handler) is listed
// in the evidence (docs/superpowers/evidence/combat-ui/2026-12-17-the-hands.md).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FIGHTS, ACTIONS, KINDS, PAD_INPUTS, MOUSE, isKeyCode, actionsOf, actionOf } from './actions';
import { PAD_CAPS } from '../padInUse';
import { PAD_PRESSES, padAxes, DEFAULTS as FLIGHT_DEFAULTS } from '../../components/universe/controls';
import { AID_KEYS, AID_PAD } from '../../components/universe/market/aidUse';
import { PAD_ACT, PAD_DUMP } from '../../components/universe/cargo/padAct';
import { GALAXY_PRESSES } from '../../components/galaxy/pad';
import { PLANET_KEY } from '../../components/universe/cataclysm/arms';
import { FOOT_PRESSES, footInputOf } from '../../components/universe/footInput';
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
    for (const f of FIGHTS) expect(actionsOf(f).length).toBeGreaterThan(0);
  });

  it('has every fight read in, beyond its way out', () => {
    for (const f of FIGHTS) expect(actionsOf(f).filter((a) => a.id !== 'out').length, f).toBeGreaterThan(0);
  });

  it('gives every action its whole shape', () => {
    for (const f of FIGHTS) {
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
        expect(Array.isArray(a.unread)).toBe(true);
        for (const h of a.unread) expect(['keys', 'pad', 'touch'], `${f}.${a.id}`).toContain(h);
        if (a.unread.includes('pad')) expect(a.pad.length, `${f}.${a.id}: an unread pad names a button`).toBeGreaterThan(0);
        expect(typeof a.toggle).toBe('boolean');
        expect(typeof a.change).toBe('boolean');
        if (a.toggle) expect(a.kind, `${f}.${a.id}: only a hold can be a toggle`).toBe('hold');
        if (a.kind === 'axis') {
          expect(typeof a.axis).toBe('string');
          expect([-1, 1]).toContain(a.sign);
        }
      }
    }
  });

  it('marks a pad unread only where no code reads one: the Destroyer’s stations and the duel, and the gunner’s pick', () => {
    const unread = (f) => actionsOf(f).filter((a) => a.unread.includes('pad')).map((a) => a.id);
    expect(unread('flight')).toEqual([]);
    expect(unread('foot')).toEqual([]);
    expect(unread('gunner')).toEqual(['pick']);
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

  it('names each pad press as controls.js’s PAD_PRESSES does', () => {
    // (the menu is the table's way out, `out`)
    for (const [button, does] of Object.entries(PAD_PRESSES)) expect(actionOf('flight', does === 'menu' ? 'out' : does)?.pad, `${button} → ${does}`).toContain(button);
  });

  it('names each of the galaxy’s pad presses as GALAXY_PRESSES does', () => {
    for (const [button, does] of Object.entries(GALAXY_PRESSES)) expect(actionOf('flight', does === 'menu' ? 'out' : does)?.pad, `${button} → ${does}`).toContain(button);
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

  it('flies the ship from the pad as padAxes does', () => {
    const c = FLIGHT_DEFAULTS;
    const push = (over) => padAxes({ lx: 0, ly: 0, rx: 0, ry: 0, a: false, rt: false, lt: false, ltv: 0, rtv: 0, ...over }, c);
    const STICK = { 'lx-': { lx: -1 }, 'lx+': { lx: 1 }, 'ly-': { ly: -1 }, 'ly+': { ly: 1 }, 'rx-': { rx: -1 }, 'rx+': { rx: 1 }, 'ry-': { ry: -1 }, 'ry+': { ry: 1 }, lt: { lt: true, ltv: 1 } };
    const AXIS = { throttle: 'throttle', roll: 'roll', turn: 'turn', nose: 'climb' };
    for (const a of actionsOf('flight').filter((x) => x.kind === 'axis')) {
      for (const p of a.pad) {
        const out = push(STICK[p]);
        expect(Math.sign(out[AXIS[a.axis]]), `${a.id}: ${p}`).toBe(a.sign);
      }
    }
    expect(push({ a: true }).boost).toBe(true);
    expect(actionOf('flight', 'boost').pad).toEqual(['a']);
    expect(push({ rt: true, rtv: 1 }).fire).toBe(true);
    expect(actionOf('flight', 'fire').pad).toEqual(['rt']);
  });

  it('takes the aids, the act, the jettison and the planet’s power from their modules', () => {
    for (const [key, good] of Object.entries(AID_KEYS)) expect(actionOf('flight', good === 'cells' ? 'cell' : 'pack').keys).toContain(`Digit${key}`);
    for (const [button, good] of Object.entries(AID_PAD)) expect(actionOf('flight', good === 'cells' ? 'cell' : 'pack').pad).toContain(button);
    expect(actionOf('flight', 'act').pad).toContain(PAD_ACT.button);
    expect(actionOf('flight', 'jettison').pad).toContain(PAD_DUMP.button);
    expect(actionOf('flight', 'planetPower').keys).toContain(CODE_OF_KEY(PLANET_KEY)[0]);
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
  const HELD = { up: 'forward', down: 'back', left: 'turnLeft', right: 'turnRight', strafeL: 'stepLeft', strafeR: 'stepRight', boost: 'run', jump: 'jump' };

  it('has each held key on the action it holds', () => {
    for (const [key, held] of Object.entries(FOOT_KEYS)) {
      if (held === null) continue; // (F: footKey's own, the trigger)
      const a = actionOf('foot', HELD[held]);
      expect(a, `${key} → ${held}`).toBeTruthy();
      for (const code of CODE_OF_KEY(key)) expect(a.keys, `${key} → ${a.id}`).toContain(code);
    }
  });

  it('walks from the pad as footInputOf does', () => {
    const pad = (over) => ({ lx: 0, ly: 0, rx: 0, ry: 0, a: false, lt: false, ltv: 0, ...over });
    const STICK = { 'lx-': { lx: -1 }, 'lx+': { lx: 1 }, 'ly-': { ly: -1 }, 'ly+': { ly: 1 }, 'rx-': { rx: -1 }, 'rx+': { rx: 1 } };
    const AXIS = { walk: 'move', turn: 'turn', side: 'strafe' };
    for (const a of actionsOf('foot').filter((x) => x.kind === 'axis')) {
      for (const p of a.pad) expect(Math.sign(footInputOf({ pad: pad(STICK[p]) })[AXIS[a.axis]]), `${a.id}: ${p}`).toBe(a.sign);
    }
    expect(footInputOf({ pad: pad({ lt: true, ltv: 1 }) }).run).toBe(true);
    expect(actionOf('foot', 'run').pad).toEqual(['lt']);
    expect(footInputOf({ pad: pad({ a: true }) }).jump).toBe(true);
    expect(actionOf('foot', 'jump').pad).toEqual(['a']);
  });

  it('names each pad press as FOOT_PRESSES does', () => {
    const AS = { out: 'board', swap: 'swap', todo: 'todo' };
    for (const [button, does] of Object.entries(FOOT_PRESSES)) expect(actionOf('foot', AS[does])?.pad, `${button} → ${does}`).toContain(button);
  });
});

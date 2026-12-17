// The hands' table (src/lib/input/actions.js) held to the scenes' own
// modules that export a binding, and the wired fights' handlers to the names
// press.js hands them (at the foot): the universe map's and the galaxy's pad
// presses, the pad's flight and the walk, the aids, the act, the jettison
// and the planet's power. It lives here, outside both, because src/lib
// imports no page (docs/health/RULES.md, "Layers"); what src/lib and the
// runtime export, and the scenes' key maps read as text, are held in
// src/lib/input/actions.test.js.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { qwertyKey } from '../src/lib/input/press.js';
import { actionsOf, actionOf } from '../src/lib/input/actions.js';
import { PAD_PRESSES, padAxes, DEFAULTS as FLIGHT_DEFAULTS } from '../src/components/universe/controls.js';
import { AID_KEYS, AID_PAD } from '../src/components/universe/market/aidUse.js';
import { PAD_ACT } from '../src/components/universe/cargo/padAct.js';
import { GALAXY_PRESSES } from '../src/components/galaxy/pad.js';
import { PLANET_KEY } from '../src/components/universe/cataclysm/arms.js';
import { FOOT_PRESSES, footInputOf } from '../src/components/universe/footInput.js';

// a letter or a digit as e.key gives it → its KeyboardEvent.code on a QWERTY layout
const CODE_OF_KEY = (key) => (/^[a-z]$/.test(key) ? [`Key${key.toUpperCase()}`] : /^[0-9]$/.test(key) ? [`Digit${key}`] : []);

describe('flight, held to the scenes’ modules', () => {
  it('names each pad press as controls.js’s PAD_PRESSES does', () => {
    // (the menu is the table's way out, `out`)
    for (const [button, does] of Object.entries(PAD_PRESSES)) expect(actionOf('flight', does === 'menu' ? 'out' : does)?.pad, `${button} → ${does}`).toContain(button);
  });

  it('names each of the galaxy’s pad presses as GALAXY_PRESSES does', () => {
    for (const [button, does] of Object.entries(GALAXY_PRESSES)) expect(actionOf('flight', does === 'menu' ? 'out' : does)?.pad, `${button} → ${does}`).toContain(button);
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
    expect(actionOf('flight', 'jettison').pad).toEqual([]); // (View is the map; the jettison is K held, and a row of the menu)
    expect(actionOf('flight', 'planetPower').keys).toContain(CODE_OF_KEY(PLANET_KEY)[0]);
  });

});

describe('on foot, held to footInput.js', () => {
  it('walks from the pad as footInputOf does', () => {
    const pad = (over) => ({ lx: 0, ly: 0, rx: 0, ry: 0, a: false, lt: false, ltv: 0, ...over });
    const STICK = { 'lx-': { lx: -1 }, 'lx+': { lx: 1 }, 'ly-': { ly: -1 }, 'ly+': { ly: 1 }, 'rx-': { rx: -1 }, 'rx+': { rx: 1 } };
    const AXIS = { walk: 'move', turn: 'turn', side: 'strafe' };
    for (const a of actionsOf('foot').filter((x) => x.kind === 'axis' && !x.unread.includes('pad'))) {
      for (const p of a.pad) expect(Math.sign(footInputOf({ pad: pad(STICK[p]) })[AXIS[a.axis]]), `${a.id}: ${p}`).toBe(a.sign);
    }
    // (LT runs today; the table moves the run to L3 and makes LT the aim, both unread until the characters lane wires them)
    expect(footInputOf({ pad: pad({ lt: true, ltv: 1 }) }).run).toBe(true);
    expect(actionOf('foot', 'run').unread).toContain('pad');
    expect(footInputOf({ pad: pad({ a: true }) }).jump).toBe(true);
    expect(actionOf('foot', 'burst').pad).toEqual(['a']);
  });

  it('has each of FOOT_PRESSES’ buttons on an action of the foot’s', () => {
    // (X is the act, as today; Y and B are the cycle and the power in the table, unread, where today they swap and open the things to do)
    for (const button of Object.keys(FOOT_PRESSES)) expect(actionsOf('foot').some((a) => a.pad.includes(button)), button).toBe(true);
    expect(actionOf('foot', 'act').pad).toContain('x');
    expect(actionOf('foot', 'act').unread).not.toContain('pad');
  });
});

// Flight on both maps and the gunner's seats read their keys through
// lib/input/press.js: each scene's handler compares the name press.js gives
// an action's key. Here every action with a key is found compared in its
// scene (or held through its key map, `KEYS`, or by the seat's own names),
// so nothing in a wired fight is left “not yet read from the table”.
const source = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const compares = (text, name) => text.includes(`key === '${name}'`) || text.includes(`key === "${name}"`);
const inKeyMap = (text, name) => {
  const line = text.split('\n').find((l) => l.startsWith('const KEYS = {'));
  return new RegExp(`(?:'${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'|\\b${name}\\b):`).test(line ?? '');
};

describe('the wired fights compare what press.js hands them', () => {
  const MAPS = { universe: '../src/components/universe/scene.js', galaxy: '../src/components/galaxy/scene.js' };
  // (read elsewhere by name: the aids by aidUse.js's AID_KEYS, the weapons by number in one test, the planet's power by PLANET_KEY, the menu by the page)
  const ELSEWHERE = new Set(['cell', 'pack', 'weapon2', 'weapon3', 'planetPower', 'out']);

  for (const [map, file] of Object.entries(MAPS)) {
    it(`flight on the ${map} map`, () => {
      const text = source(file);
      for (const a of actionsOf('flight')) {
        if (ELSEWHERE.has(a.id) || (a.maps && !a.maps.includes(map)) || a.unread.includes('keys') || a.when) continue;
        for (const code of a.keys) {
          const name = qwertyKey(code);
          expect(compares(text, name) || inKeyMap(text, name), `${map}: ${a.id} (${code} → '${name}')`).toBe(true);
        }
      }
    });
  }

  it('the gunner’s seats', () => {
    const text = source('../src/components/universe/ride/ride.js') + source('../src/components/universe/ride/gunnerHands.js');
    for (const a of actionsOf('gunner')) {
      for (const code of a.keys) {
        const name = qwertyKey(code);
        expect(compares(text, name) || text.includes(`'${name}'`), `${a.id} (${code} → '${name}')`).toBe(true);
      }
    }
  });
});

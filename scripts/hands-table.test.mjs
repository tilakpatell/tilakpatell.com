// The hands' table (src/lib/input/actions.js) held to the scenes' own
// modules that export a binding: the universe map's and the galaxy's pad
// presses, the pad's flight and the walk, the aids, the act, the jettison
// and the planet's power. It lives here, outside both, because src/lib
// imports no page (docs/health/RULES.md, "Layers"); what src/lib and the
// runtime export, and the scenes' key maps read as text, are held in
// src/lib/input/actions.test.js.
import { describe, expect, it } from 'vitest';
import { actionsOf, actionOf } from '../src/lib/input/actions.js';
import { PAD_PRESSES, padAxes, DEFAULTS as FLIGHT_DEFAULTS } from '../src/components/universe/controls.js';
import { AID_KEYS, AID_PAD } from '../src/components/universe/market/aidUse.js';
import { PAD_ACT, PAD_DUMP } from '../src/components/universe/cargo/padAct.js';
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
    expect(actionOf('flight', 'jettison').pad).toContain(PAD_DUMP.button);
    expect(actionOf('flight', 'planetPower').keys).toContain(CODE_OF_KEY(PLANET_KEY)[0]);
  });

});

describe('on foot, held to footInput.js', () => {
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

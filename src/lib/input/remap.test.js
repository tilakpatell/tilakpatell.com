import { describe, expect, it } from 'vitest';
import { FIGHTS, PLACES, actionOf, actionsOf } from './actions';
import { STORE_VERSION, defaults, bindingsOf, clash, conflictsFor, rebind, reset, swapBinding, writeStore, readStore } from './remap';

// a small seeded generator, so a property runs the same each time (no new dependency for it)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const CODES = ['KeyA', 'KeyB', 'KeyC', 'KeyH', 'KeyI', 'KeyN', 'KeyO', 'KeyY', 'Digit8', 'Digit9', 'Space', 'Enter', 'ArrowUp', 'Semicolon', 'Comma'];
const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'up', 'down', 'l3', 'r3'];

describe('the bindings in force', () => {
  it('are the table’s with nothing changed', () => {
    for (const f of FIGHTS) {
      const b = bindingsOf(f, {});
      for (const a of actionsOf(f)) {
        expect(b[a.id].keys).toEqual([...a.keys]);
        expect(b[a.id].pad).toEqual([...a.pad]);
        expect(b[a.id].toggle).toBe(false);
      }
      expect(defaults(f)).toEqual(b);
    }
  });

  it('lay a change over the default, one hand at a time', () => {
    const changes = rebind({}, 'flight', 'boost', 'keys', ['KeyB']);
    const b = bindingsOf('flight', changes);
    expect(b.boost.keys).toEqual(['KeyB']);
    expect(b.boost.pad).toEqual(['a']);
    expect(b.fire).toEqual(defaults('flight').fire);
  });

  it('never change the way out, nor take a change for an action or a fight there is not', () => {
    let changes = rebind({}, 'flight', 'out', 'keys', ['KeyO']);
    expect(bindingsOf('flight', changes).out.keys).toEqual(['Escape']);
    changes = rebind(changes, 'flight', 'nothing', 'keys', ['KeyO']);
    changes = rebind(changes, 'nowhere', 'boost', 'keys', ['KeyO']);
    expect(bindingsOf('flight', changes)).toEqual(defaults('flight'));
  });

  it('refuse a key or a button they cannot name, and Escape for anything', () => {
    const changes = rebind({}, 'flight', 'fire', 'keys', ['Escape', 'NotAKey', 'KeyH']);
    expect(bindingsOf('flight', changes).fire.keys).toEqual(['KeyH']);
    const pad = rebind({}, 'flight', 'fire', 'pad', ['zz', 'lb']);
    expect(bindingsOf('flight', pad).fire.pad).toEqual(['lb']);
  });

  it('make a hold a toggle only where the table allows it', () => {
    let changes = rebind({}, 'flight', 'boost', 'toggle', true);
    expect(bindingsOf('flight', changes).boost.toggle).toBe(true);
    changes = rebind(changes, 'flight', 'fire', 'toggle', true);
    expect(bindingsOf('flight', changes).fire.toggle).toBe(false);
  });

  it('do not change what they were given', () => {
    const before = rebind({}, 'flight', 'boost', 'keys', ['KeyB']);
    const copy = JSON.parse(JSON.stringify(before));
    rebind(before, 'flight', 'fire', 'keys', ['KeyH']);
    reset(before, 'flight', 'boost');
    expect(before).toEqual(copy);
  });
});

describe('a clash', () => {
  it('names two actions of one fight on one key or one button', () => {
    let changes = rebind({}, 'flight', 'boost', 'keys', ['KeyF']);
    // (beside the one the defaults have, the pad’s ↓: below)
    expect(clash(bindingsOf('flight', changes), 'flight')).toEqual([{ hand: 'keys', input: 'KeyF', actions: ['boost', 'fire'] }, ...clash(defaults('flight'), 'flight')]);
    changes = rebind(changes, 'flight', 'weapon', 'pad', ['rt']);
    expect(clash(bindingsOf('flight', changes), 'flight')).toContainEqual({ hand: 'pad', input: 'rt', actions: ['fire', 'weapon'] });
  });

  it('tells a chord from its button alone', () => {
    // (the crew’s power is B, the big one LB with B: no clash)
    expect(clash(defaults('flight'), 'flight').map((c) => c.input)).not.toContain('b');
    const b = bindingsOf('flight', rebind({}, 'flight', 'weapon', 'pad', ['b']));
    expect(clash(b, 'flight')).toContainEqual({ hand: 'pad', input: 'b', actions: ['weapon', 'power'] });
  });

  it('is found across the maps when one of the two is on both', () => {
    // (two actions share a key only where their maps differ: the scan is the universe map’s, the jump on both)
    expect(actionOf('flight', 'scan').maps).toEqual(['universe']);
    const changes = rebind({}, 'flight', 'scan', 'keys', ['KeyJ']);
    expect(clash(bindingsOf('flight', changes), 'flight').map((c) => c.actions)).toContainEqual(['jump', 'scan']);
  });

  it('tells a tap from a hold of the same input, and play from the screen of a loss', () => {
    // (the pad’s ↓: the scan on a tap, the gate home held; Space: the boost in play, to fly again on a loss)
    const found = clash(defaults('flight'), 'flight').map((c) => c.input);
    expect(found).not.toContain('down');
    expect(found).not.toContain('Space');
    const held = bindingsOf('flight', rebind({}, 'flight', 'weapon', 'pad', ['down']));
    expect(clash(held, 'flight').map((c) => c.actions)).toContainEqual(['weapon', 'scan']);
  });

  it('is none in any place’s defaults', () => {
    for (const p of PLACES) expect(clash(defaults(p), p), p).toEqual([]);
  });
});

describe('the way back', () => {
  it('takes one action back to its default, or a whole fight', () => {
    let changes = rebind({}, 'flight', 'boost', 'keys', ['KeyB']);
    changes = rebind(changes, 'flight', 'fire', 'pad', ['lb']);
    changes = rebind(changes, 'foot', 'run', 'toggle', true);
    const one = reset(changes, 'flight', 'boost');
    expect(bindingsOf('flight', one).boost).toEqual(defaults('flight').boost);
    expect(bindingsOf('flight', one).fire.pad).toEqual(['lb']);
    const all = reset(changes, 'flight');
    expect(bindingsOf('flight', all)).toEqual(defaults('flight'));
    expect(bindingsOf('foot', all).run.toggle).toBe(true);
  });

  it('is the default after any change and its undo (a property, 500 runs)', () => {
    const r = rng(17);
    for (let i = 0; i < 500; i++) {
      const f = pick(r, FIGHTS);
      const a = pick(r, actionsOf(f));
      const hand = pick(r, ['keys', 'pad', 'toggle']);
      const value = hand === 'keys' ? [pick(r, CODES)] : hand === 'pad' ? [pick(r, BUTTONS)] : r() < 0.5;
      // some changes already standing in other fights and actions
      let before = {};
      for (let j = Math.floor(r() * 4); j > 0; j--) {
        const g = pick(r, FIGHTS);
        before = rebind(before, g, pick(r, actionsOf(g)).id, 'keys', [pick(r, CODES)]);
      }
      const done = rebind(before, f, a.id, hand, value);
      const undone = reset(done, f, a.id);
      expect(bindingsOf(f, undone)[a.id]).toEqual(defaults(f)[a.id]);
      for (const g of FIGHTS) for (const b of actionsOf(g)) if (!(g === f && b.id === a.id)) expect(bindingsOf(g, undone)[b.id]).toEqual(bindingsOf(g, before)[b.id]);
    }
  });
});

describe('the stored form', () => {
  it('has a version, and reads back what it wrote', () => {
    let changes = rebind({}, 'flight', 'boost', 'keys', ['KeyB']);
    changes = rebind(changes, 'gunner', 'zoom', 'toggle', true);
    const stored = writeStore(changes);
    expect(stored.v).toBe(STORE_VERSION);
    expect(readStore(JSON.parse(JSON.stringify(stored)))).toEqual(changes);
  });

  it('gives the defaults for anything it cannot read', () => {
    for (const raw of [null, undefined, 3, 'x', [], {}, { v: STORE_VERSION + 1, fights: { flight: { boost: { keys: ['KeyB'] } } } }, { v: STORE_VERSION, fights: 'no' }]) expect(readStore(raw)).toEqual({});
  });

  it('keeps what it can of a store half spoilt, and drops the rest', () => {
    const raw = { v: STORE_VERSION, fights: { flight: { boost: { keys: ['KeyB', 7] }, out: { keys: ['KeyO'] }, fire: 'no', made: { keys: ['KeyH'] } }, nowhere: { boost: { keys: ['KeyB'] } } } };
    expect(readStore(raw)).toEqual({ flight: { boost: { keys: ['KeyB'] } } });
  });
});

describe('conflicts and swapping', () => {
  it('lists conflicts for one action and hand without unrelated clashes', () => {
    const changes = rebind({}, 'flight', 'boost', 'keys', ['KeyF']);
    const bindings = bindingsOf('flight', changes);
    expect(conflictsFor(bindings, 'flight', 'boost', 'keys')).toEqual([{ input: 'KeyF', actions: ['fire'] }]);
    expect(conflictsFor(bindings, 'flight', 'boost', 'pad')).toEqual([]);
    expect(conflictsFor(bindings, 'flight', 'weapon', 'keys')).toEqual([]);
  });

  it('swaps two changeable actions cleanly without mutating prior state', () => {
    const before = rebind({}, 'flight', 'boost', 'keys', ['KeyF']);
    const snapshot = JSON.parse(JSON.stringify(before));
    const { changes, swapped } = swapBinding(before, 'flight', 'boost', 'keys', 'KeyF', ['Space']);
    expect(before).toEqual(snapshot);
    expect(swapped).toEqual(['fire']);
    const after = bindingsOf('flight', changes);
    expect(after.boost.keys).toEqual(['KeyF']);
    expect(after.fire.keys).toEqual(['Space']);
    expect(conflictsFor(after, 'flight', 'boost', 'keys')).toEqual([]);
  });

  it('swaps controller buttons cleanly and refuses fixed actions or invalid keys', () => {
    const pad = swapBinding({}, 'flight', 'weapon', 'pad', 'rt');
    expect(pad.swapped).toEqual(['fire']);
    expect(bindingsOf('flight', pad.changes).weapon.pad).toEqual(['rt']);
    expect(bindingsOf('flight', pad.changes).fire.pad).toEqual(['y']);
    const fixed = swapBinding({}, 'flight', 'boost', 'keys', 'Escape');
    expect(fixed.swapped).toEqual([]);
    expect(fixed.changes).toEqual({});
  });
});

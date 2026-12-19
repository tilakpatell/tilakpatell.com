import { afterEach, describe, expect, it } from 'vitest';
import { FIGHTS, actionsOf } from './actions';
import { BUTTON_CAPS, capOf, keyLegend, learnKey } from './caps';
import { rebind, bindingsOf } from './remap';
import { PAD_CAPS, setPadInUse } from '../padInUse';

afterEach(() => setPadInUse(false));

describe('a key’s legend', () => {
  it('is the layout’s, where the browser can say it', () => {
    const azerty = new Map([['KeyW', 'z'], ['KeyQ', 'a'], ['Semicolon', 'm']]);
    expect(keyLegend('KeyW', azerty)).toBe('Z');
    expect(keyLegend('Semicolon', azerty)).toBe('M');
    expect(keyLegend('KeyE', azerty)).toBe('E'); // (a code the map does not hold: its own letter)
  });

  it('is the code’s own letter or name otherwise', () => {
    const want = { KeyW: 'W', Digit4: '4', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab', BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '’', Backquote: '`', Minus: '-', Equal: '=', Backslash: '\\', Backspace: 'Backspace', ControlLeft: 'Ctrl', AltRight: 'Alt' };
    for (const [code, cap] of Object.entries(want)) expect(keyLegend(code), code).toBe(cap);
  });

  it('is learnt from a key’s own e.key as it is pressed, where the browser has no layout map', () => {
    let learnt = learnKey(null, 'KeyW', 'z');
    learnt = learnKey(learnt, 'KeyQ', 'A');
    expect(keyLegend('KeyW', null, learnt)).toBe('Z');
    expect(keyLegend('KeyQ', null, learnt)).toBe('A');
    expect(keyLegend('KeyE', null, learnt)).toBe('E');
    // (the layout map, where there is one, comes first)
    expect(keyLegend('KeyW', new Map([['KeyW', 'w']]), learnt)).toBe('W');
  });

  it('learns only a key that types one character, and nothing from a dead key or a name', () => {
    const before = learnKey(null, 'KeyW', 'z');
    for (const [code, key] of [['KeyW', 'Dead'], ['KeyW', 'Unidentified'], ['KeyW', ''], ['KeyW', ' '], ['ShiftLeft', 'Shift'], ['ArrowUp', 'ArrowUp'], ['Digit4', 'Process'], [undefined, 'q'], ['KeyW', undefined]]) {
      expect(learnKey(before, code, key)).toBe(before);
    }
    expect(learnKey(before, 'KeyW', 'z')).toBe(before); // (nothing new: the same map back)
    const after = learnKey(before, 'Digit2', 'é');
    expect(after).not.toBe(before);
    expect(keyLegend('Digit2', null, after)).toBe('É');
    expect(keyLegend('KeyW', null, before)).toBe('Z');
  });

  it('never names the arrows or the spacebar by the layout (a layout map holds characters, not those)', () => {
    expect(keyLegend('Space', new Map([['Space', ' ']]))).toBe('Space');
  });
});

describe('what a prompt shows', () => {
  it('in the keys’ hand is the first key bound', () => {
    expect(capOf('flight', 'boost', { hand: 'keys' })).toBe('Space');
    expect(capOf('flight', 'act', { hand: 'keys' })).toBe('E');
    expect(capOf('battery', 'next', { hand: 'keys' })).toBe(']');
  });

  it('follows a changed key', () => {
    const bindings = bindingsOf('flight', rebind({}, 'flight', 'act', 'keys', ['KeyH']));
    expect(capOf('flight', 'act', { hand: 'keys', bindings })).toBe('H');
    const pad = bindingsOf('flight', rebind({}, 'flight', 'act', 'pad', ['y']));
    expect(capOf('flight', 'act', { hand: 'pad', bindings: pad, family: 'playstation' })).toBe('△');
  });

  it('on an Xbox pad is today’s PAD_CAPS', () => {
    const AS = { throttle: 'throttleUp', nose: 'noseUp', brake: 'throttleDown', menu: 'out' };
    for (const [name, cap] of Object.entries(PAD_CAPS)) {
      for (const family of ['xbox']) {
        const bindings = name === 'brake' ? bindingsOf('flight', rebind({}, 'flight', 'throttleDown', 'pad', ['lt'])) : undefined;
        expect(capOf('flight', AS[name] ?? name, { hand: 'pad', family, bindings }), `${name}, ${family}`).toBe(cap);
      }
    }
  });

  it('on a pad the browser cannot name is a place on the diamond for a face button', () => {
    expect(capOf('flight', 'boost', { hand: 'pad', family: 'generic' })).toBe('◆↓');
    expect(capOf('flight', 'weapon', { hand: 'pad', family: 'generic' })).toBe('◆↑');
    expect(capOf('flight', 'fire', { hand: 'pad', family: 'generic' })).toBe('RT');
    expect(capOf('flight', 'map', { hand: 'pad', family: 'generic' })).toBe('Select');
  });

  it('shows both buttons of a chord', () => {
    expect(capOf('flight', 'ultimate', { hand: 'pad', family: 'xbox' })).toBe('LB+B');
    expect(capOf('flight', 'planetPower', { hand: 'pad', family: 'playstation' })).toBe('L1+□');
  });

  it('on a PlayStation pad is its own legend', () => {
    expect(capOf('flight', 'boost', { hand: 'pad', family: 'playstation' })).toBe('✕');
    expect(capOf('flight', 'fire', { hand: 'pad', family: 'playstation' })).toBe('R2');
    expect(capOf('flight', 'out', { hand: 'pad', family: 'playstation' })).toBe('Options');
    expect(capOf('flight', 'map', { hand: 'pad', family: 'playstation' })).toBe('Create'); // (View is the map everywhere)
  });

  it('has a cap for every button in every family', () => {
    for (const family of Object.keys(BUTTON_CAPS)) for (const caps of [BUTTON_CAPS[family]]) for (const a of FIGHTS.flatMap(actionsOf)) for (const p of a.pad) expect(caps[p], `${family}: ${p}`).toBeTruthy();
  });

  it('is nothing by touch (the control is its own prompt), and nothing for a hand an action has not', () => {
    expect(capOf('flight', 'boost', { hand: 'touch' })).toBe(null);
    expect(capOf('helm', 'target', { hand: 'pad', family: 'xbox' })).toBe(null); // (the grammar’s RB, not read aboard yet)
    expect(capOf('flight', 'weapon1', { hand: 'pad', family: 'xbox' })).toBe(null); // (no button: the cycle picks)
    expect(capOf('duel', 'guard', { hand: 'keys' })).toBe(null); // (the right button alone, today)
    expect(capOf('flight', 'nothing', { hand: 'keys' })).toBe(null);
  });

  it('wears the hand padInUse.js says when no hand is given', () => {
    expect(capOf('flight', 'fire')).toBe('F');
    setPadInUse(true);
    expect(capOf('flight', 'fire', { family: 'xbox' })).toBe('RT');
    expect(capOf('flight', 'fire', { family: 'playstation' })).toBe('R2');
  });
});

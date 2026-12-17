import { describe, expect, it } from 'vitest';
import { pressOf, qwertyKey } from './press';
import { bindingsOf, defaults, rebind } from './remap';
import { actionsOf } from './actions';

describe('a place’s QWERTY name', () => {
  it('is what e.key gives on a QWERTY board, lower case', () => {
    const want = { KeyW: 'w', KeyE: 'e', Digit4: '4', Space: ' ', ShiftLeft: 'shift', ShiftRight: 'shift', Enter: 'enter', Escape: 'escape', ArrowUp: 'arrowup', ArrowLeft: 'arrowleft', Tab: 'tab', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Comma: ',' };
    for (const [code, key] of Object.entries(want)) expect(qwertyKey(code), code).toBe(key);
    expect(qwertyKey('IntlBackslash')).toBe(null);
  });
});

describe('a press in a fight', () => {
  const flight = defaults('flight');

  it('is today’s key on a QWERTY board with nothing changed', () => {
    for (const a of actionsOf('flight')) for (const code of a.keys) expect(pressOf('flight', flight, code), `${a.id}: ${code}`).toBe(qwertyKey(code));
  });

  it('is read by place: the key at W’s place is the throttle whatever it types', () => {
    // (an AZERTY board types 'z' at KeyW and 'w' at KeyZ: the scene is handed the place’s name)
    expect(pressOf('flight', flight, 'KeyW', 'z')).toBe('w');
    expect(pressOf('flight', flight, 'KeyZ', 'w')).toBe('z');
  });

  it('follows a changed key, and a key moved away does nothing', () => {
    const b = bindingsOf('flight', rebind({}, 'flight', 'fire', 'keys', ['KeyN']));
    expect(pressOf('flight', b, 'KeyN')).toBe('f');
    expect(pressOf('flight', b, 'KeyF')).toBe(null);
  });

  it('keeps a second key’s own name where the scene tells them apart (Enter beside E)', () => {
    expect(pressOf('flight', flight, 'Enter')).toBe('enter');
    expect(pressOf('flight', flight, 'ShiftRight')).toBe('shift');
    const b = bindingsOf('flight', rebind({}, 'flight', 'act', 'keys', ['KeyN', 'Enter']));
    expect(pressOf('flight', b, 'KeyN')).toBe('e');
    expect(pressOf('flight', b, 'Enter')).toBe('enter');
  });

  it('hands a key the table does not know its place’s name, or what it typed', () => {
    expect(pressOf('flight', flight, 'KeyC', 'c')).toBe('c');
    expect(pressOf('flight', flight, 'KeyY', 'z')).toBe('y');
    expect(pressOf('flight', flight, 'IntlBackslash', '<')).toBe('<');
    expect(pressOf('flight', flight, undefined, undefined)).toBe(null);
  });

  it('takes a key given to an action that has none today as that action’s', () => {
    // (the gunner’s aim has no key today; given one, it is the aim’s, by its first default or its id)
    const b = bindingsOf('gunner', rebind({}, 'gunner', 'pick', 'keys', ['KeyN']));
    expect(pressOf('gunner', b, 'KeyN')).toBe('t');
  });
});

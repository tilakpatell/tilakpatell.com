import { expect, it } from 'vitest';
import { createRoadPad } from './roadPad';

it('addresses the selected companion and a challenge limits only their dialogue', () => {
  const read = createRoadPad();
  const step = (pad, tapped = {}) => read({ pad, tapped }, 'bree', ['frodo', 'sam'], true, 2);
  step({});
  expect(step({ rb: true }, { rb: true }).who).toBe('sam');
  expect(step({ lt: true, y: true }).reply).toBe('Give me some space.');
  step({ lt: true });
  expect(step({ lt: true, a: true }).talk).toBeNull();
  step({});
  step({ lb: true }, { lb: true });
  expect(step({ lt: true, a: true }).talk).toBe('frodo');
});

it('selects a companion from the keyboard before the desktop focus gesture', () => {
  const desktop = { held: false, step: id => ({ target: id, action: 'talk', owns: true }) };
  const read = createRoadPad(undefined, desktop);
  const step = key => read({ pressed: new Set([key]) }, 'bree', ['frodo', 'sam'], true, 0);
  expect(step('BracketRight').talk).toBe('sam');
  desktop.held = true;
  expect(step('BracketLeft').talk).toBe('sam');
});

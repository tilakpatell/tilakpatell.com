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

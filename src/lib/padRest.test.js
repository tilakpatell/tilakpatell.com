import { expect, it } from 'vitest';
import { createPadRest } from './padRest';

it('waits for the new owner to see the controller released, including its analog trigger', () => {
  const read = createPadRest();
  const p = { index: 0 };
  expect(read(p, false)).toBe(p);
  expect(read({ ...p, x: true }, true)).toBeNull();
  expect(read({ ...p, ltv: 0.75 }, false)).toBeNull();
  expect(read(p, false)).toBe(p);
  const tapped = { ...p, a: true };
  expect(read(tapped, false)).toBe(tapped);
  expect(read({ index: 1, a: true }, false)).toBeNull();
  expect(read(null, false)).toBeNull();
  expect(read({ index: 1, lx: -1 }, false)).toBeNull();
});

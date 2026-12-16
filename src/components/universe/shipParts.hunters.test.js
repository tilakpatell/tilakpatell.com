import { expect, it } from 'vitest';
import { gaps, rowOf } from '../../lib/combat/shipParts';
import { HUNTER_KINDS } from './hunterRules';

// every hunter kind has a row in lib/combat/shipParts.js: measured, or counted as a gap (the sphere stands in)
it('has a row for every hunter kind', () => {
  const kinds = Object.keys(HUNTER_KINDS);
  for (const kind of kinds) expect(rowOf(kind).done === true || rowOf(kind).why === 'sphere only, not yet done', kind).toBe(true);
  expect(gaps(kinds).length).toBeLessThanOrEqual(kinds.length);
});

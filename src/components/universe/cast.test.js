// The cast's rules (src/lib/npc) know nothing of this world, so what they
// copy from it is pinned here, where both can be read.
import { describe, expect, it } from 'vitest';
import { SPACE_STRENGTHS } from '../../lib/npc/persona';
import { TRAITS } from './hunterRules';

describe('the cast and the universe agree', () => {
  it('names a space strength for every hunter trait, and no other', () => {
    expect([...SPACE_STRENGTHS]).toEqual([...TRAITS]);
  });
});

// The cast's rules (src/lib/npc) know nothing of this world, so what they
// copy from it, and what they must agree with, is pinned here, where both can be read.
import { describe, expect, it } from 'vitest';
import { createLines, crewRules } from '../../lib/npc/lines';
import { SPACE_STRENGTHS } from '../../lib/npc/persona';
import { CREWS, linesFor } from './crews';
import { TRAITS } from './hunterRules';

describe('the cast and the universe agree', () => {
  it('names a space strength for every hunter trait, and no other', () => {
    expect([...SPACE_STRENGTHS]).toEqual([...TRAITS]);
  });

  it('says through the matcher every line a crew’s npc table says through linesFor', () => {
    let asked = 0;
    for (const crew of CREWS) {
      const lines = createLines(crewRules(crew));
      for (const [id, subs] of Object.entries(crew.npc ?? {})) {
        for (const [sub, f] of Object.entries(subs)) {
          const topics = [undefined, 'nobody-asked', ...(Array.isArray(f) ? [] : Object.keys(f))];
          for (const more of topics) {
            const want = linesFor(crew, 'npc', id, sub, more);
            const got = lines.ask({ concept: sub, who: id, ...(more === undefined ? {} : { topic: more }) });
            expect(got?.say ?? null).toBe(want);
            asked++;
          }
        }
      }
    }
    expect(asked).toBeGreaterThan(100);
  });
});

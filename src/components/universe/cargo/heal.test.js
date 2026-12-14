import { describe, expect, it } from 'vitest';
import { createHeal } from './heal';

describe('the chips heal with their rock’s rest', () => {
  it('clears a rock’s chips when its rest ends, once', () => {
    const empty = new Set(['a']);
    const h = createHeal((id) => empty.has(id));
    expect(h.see(['a'])).toEqual([]);
    empty.delete('a');
    expect(h.see(['a'])).toEqual(['a']);
    expect(h.see(['a'])).toEqual([]);
  });

  it('keeps the chips of a rock pressed but never mined out', () => {
    const h = createHeal(() => false);
    expect(h.see(['b'])).toEqual([]);
    expect(h.see(['b'])).toEqual([]);
  });

  it('heals a rock mined out after its first chips, and only it', () => {
    const empty = new Set();
    const h = createHeal((id) => empty.has(id));
    h.see(['a', 'b']);
    empty.add('a');
    expect(h.see(['a', 'b'])).toEqual([]);
    empty.delete('a');
    expect(h.see(['a', 'b'])).toEqual(['a']);
  });

  it('forgets a rock whose chips went another way, so it isn’t healed twice', () => {
    const empty = new Set(['a']);
    const h = createHeal((id) => empty.has(id));
    h.see(['a']);
    h.see([]);
    empty.delete('a');
    expect(h.see(['a'])).toEqual([]);
  });
});

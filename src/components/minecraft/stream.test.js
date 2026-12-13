import { describe, expect, it } from 'vitest';
import { AROUND, EDITED, remeshAsks } from './stream.js';

describe('Minecraft, an edit’s asks to be meshed again', () => {
  const all = () => true;

  it('asks for the edited chunk first, at a lower number than the eight round it', () => {
    const asks = remeshAsks([[0, 0]], all);
    expect(asks).toHaveLength(9);
    expect(asks[0]).toEqual({ key: '0,0', cx: 0, cz: 0, priority: EDITED });
    expect(asks.slice(1).every((a) => a.priority === AROUND)).toBe(true);
    expect(EDITED).toBeLessThan(AROUND);
    // (the queue serves lower numbers first, and loads are at 0 or more)
    expect(AROUND).toBeLessThan(0);
  });

  it('an edit on a border: both chunks first, their neighbours once each', () => {
    const asks = remeshAsks([[0, 0], [1, 0]], all);
    expect(asks.slice(0, 2).map((a) => [a.key, a.priority])).toEqual([['0,0', EDITED], ['1,0', EDITED]]);
    expect(asks).toHaveLength(12);
    expect(new Set(asks.map((a) => a.key)).size).toBe(12);
  });

  it('asks only for chunks the world holds', () => {
    const held = new Set(['0,0', '1,0']);
    expect(remeshAsks([[0, 0]], (k) => held.has(k)).map((a) => a.key)).toEqual(['0,0', '1,0']);
  });
});

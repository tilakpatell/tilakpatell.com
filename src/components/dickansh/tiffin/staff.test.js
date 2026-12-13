import { describe, expect, it } from 'vitest';
import { CLIP } from '../herocrowd';
import { KINDS, STAFF_CLIPS, restingKind } from './staff';
import { NODES } from './plan';

describe('the Tiffin House’s people', () => {
  it('bakes a clip for every kind they’re put in, so none falls back to the first', () => {
    for (const k of KINDS) expect(STAFF_CLIPS).toContain(CLIP[k]);
  });

  it('rests the manager on his counter and the server waiting at the pass, and nowhere else', () => {
    expect(restingKind('server', 'stand', ...NODES.pass)).toBe('wait');
    expect(restingKind('manager', 'stand', ...NODES.manager)).toBe('counter');
    expect(restingKind('server', 'stand', NODES.pass[0] - 3, NODES.pass[1])).toBe('stand'); // (at a table)
    expect(restingKind('server', 'carry', ...NODES.pass)).toBe('carry'); // (only a rest becomes a lean)
    expect(restingKind('guest3', 'stand', ...NODES.pass)).toBe('stand');
  });
});

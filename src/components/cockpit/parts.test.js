import { describe, expect, it } from 'vitest';
import { partUrl } from './parts';

describe('the cockpit parts', () => {
  it('takes the cut for the level', () => {
    expect(partUrl('switches', 'ultra')).toMatch(/models\/cockpit\/parts\/switcheshq\.glb$/);
    expect(partUrl('switches', 'mid')).toMatch(/models\/cockpit\/parts\/switches\.glb$/);
    expect(partUrl('switches', 'low')).toMatch(/models\/cockpit\/parts\/switcheslo\.glb$/);
  });
});

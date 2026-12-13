import { afterEach, describe, expect, it } from 'vitest';
import { onTrail, publishTrail, trailNow } from './trailstore';

afterEach(() => publishTrail([]));

describe('the trail’s store', () => {
  it('starts at the first stop and tells its listeners when the trail moves, not otherwise', () => {
    expect(trailNow().next.id).toBe('gate');
    const heard = [];
    const stop = onTrail((p) => heard.push(p.next?.id ?? 'done'));
    publishTrail(['trail:gate']);
    publishTrail(['trail:gate', 'towels']);
    stop();
    publishTrail([]);
    expect(heard).toEqual(['museum']);
  });
});

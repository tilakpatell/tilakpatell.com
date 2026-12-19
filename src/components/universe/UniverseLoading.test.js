import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The map's loading card under a jump's dark (the crossing home from the
// Curve or the galaxy, held in its portal till the map is up): the jump is
// the loading, and the card stays down under it, so it never fades out over
// the map as the jump opens. The launch is still told how far it has got.
describe('the map’s loading card, under a jump', () => {
  const src = readFileSync(new URL('./UniverseLoading.jsx', import.meta.url), 'utf8');

  it('is down while a jump hides the page, and up again if the jump lets go first', () => {
    expect(src).toMatch(/const covered = useSyncExternalStore\(onJumpCover, jumpHides, jumpHides\);/);
    expect(src).toMatch(/shown=\{!on && !covered\}/);
  });

  it('tells the launch how far the map has got all the same', () => {
    expect(src).toMatch(/if \(loading\) mapProgress\(progress\.value, progress\.step\);/);
  });
});

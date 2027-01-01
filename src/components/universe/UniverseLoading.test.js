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
    expect(src).toMatch(/shown=\{first && !covered\}/);
  });

  it('tells the launch how far the map has got all the same, while it is a first load', () => {
    expect(src).toMatch(/if \(loading && first\) mapProgress\(progress\.value, progress\.step\);/);
  });
});

// The map drawn once, its loading card never comes back over the flight: not
// for a lag spike, a quality step, nor a lost context made good again (then a
// quiet word in a corner, role status, not the veil). Before 2026-12-19 a lost
// context brought "Charting the universe" up over the flight for seconds.
describe('the map’s loading card, once the map has drawn', () => {
  const src = readFileSync(new URL('./UniverseLoading.jsx', import.meta.url), 'utf8');

  it('is a first load only: useWorld’s loadingShown, with what the map says it has drawn', () => {
    expect(src).toMatch(/hasDrawn = false, recovering = false/);
    expect(src).toMatch(/const first = loadingShown\(\{ on, hasDrawn \}\);/);
    expect(src).toMatch(/usePrepareWait\(module, progress, Boolean\(loading && first\)\)/);
  });

  it('says it is restoring in a corner, a status line and not the veil', () => {
    expect(src).toMatch(/restoringShown\(\{ on, hasDrawn, recovering \}\) && \(/);
    expect(src).toMatch(/className="notice universe-recovering" role="status" aria-live="polite"/);
    expect(src).not.toMatch(/universe-recovering[^\n]*universe-loading/);
  });

  it('is told by the map what it has drawn, and whether it is being made again', () => {
    const map = readFileSync(new URL('./UniverseMap.jsx', import.meta.url), 'utf8');
    expect(map).toMatch(/status, hasDrawn, recovering \} = useWorld\(/);
    expect(map).toMatch(/const meant = meantNow \|\| \(hasDrawn && recovering\);/);
    expect(map).toMatch(/hasDrawn=\{hasDrawn\} recovering=\{recovering\}/);
    // (the launch is told the map is drawing again once it has drawn, so its own veil stays down too)
    expect(map).toMatch(/if \(!meant \|\| on \|\| hasDrawn\) \{/);
  });

  it('passes patience.onSkip through to LoadingVeil so Go in anyway emits prepare-skip', () => {
    expect(src).toMatch(/waiting=\{patience\.waiting\}/);
    expect(src).toMatch(/onSkip=\{patience\.onSkip\}/);
  });
});

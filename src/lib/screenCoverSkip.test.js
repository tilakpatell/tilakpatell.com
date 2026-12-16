import { describe, expect, it } from 'vitest';
import { COVER_SKIP_EVERY, createCoverSkip, setScreenOpaque } from './screenCover';

describe('a world that draws its own frames, under a whole cover', () => {
  it('renders the first beat under it, then every fourth, and the first after it', () => {
    let opaque = false;
    const skip = createCoverSkip(COVER_SKIP_EVERY, () => opaque);
    expect(skip()).toBe(false);
    opaque = true;
    const under = Array.from({ length: 9 }, () => skip());
    expect(under).toEqual([false, true, true, true, false, true, true, true, false]);
    opaque = false;
    expect(skip()).toBe(false);
    opaque = true;
    expect(skip()).toBe(false); // (a new cover: its first beat drawn again)
  });

  it('reads the page’s own say by default', () => {
    const skip = createCoverSkip();
    const owner = {};
    setScreenOpaque(owner, true);
    expect([skip(), skip()]).toEqual([false, true]);
    setScreenOpaque(owner, false);
    expect(skip()).toBe(false);
  });
});

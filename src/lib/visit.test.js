import { afterEach, describe, expect, it, vi } from 'vitest';
import { INTRO_EVENT, INTRO_KEY, replayIntro } from './visit';

afterEach(() => vi.unstubAllGlobals());

describe('the visit', () => {
  it('keeps the key index.html reads', () => {
    expect(INTRO_KEY).toBe('tp-intro');
  });

  it('asks for the intro again with an event', () => {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    const heard = vi.fn();
    page.addEventListener(INTRO_EVENT, heard);
    replayIntro();
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

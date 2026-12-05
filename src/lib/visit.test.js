// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { INTRO_EVENT, INTRO_KEY, replayIntro } from './visit';

describe('the visit', () => {
  it('keeps the key index.html reads', () => {
    expect(INTRO_KEY).toBe('tp-intro');
  });

  it('asks for the intro again with an event', () => {
    const heard = vi.fn();
    window.addEventListener(INTRO_EVENT, heard);
    replayIntro();
    window.removeEventListener(INTRO_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

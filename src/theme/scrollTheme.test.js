import { afterEach, describe, expect, it, vi } from 'vitest';
import { sectionColour } from './scrollTheme';

describe('following the section under a scroll', () => {
  afterEach(() => vi.useRealTimers());

  it('wears the section on arrival and follows each one on a bigger screen', () => {
    const wear = vi.fn();
    const page = new EventTarget();
    const colours = sectionColour(wear, false, page);
    colours.show('aws');
    page.dispatchEvent(new Event('scroll'));
    colours.show('rtx');
    expect(wear.mock.calls).toEqual([['aws'], ['rtx']]);
    colours.dispose();
  });

  it('on a phone, changes once when the finger and page have both stopped', () => {
    vi.useFakeTimers();
    const wear = vi.fn();
    const page = new EventTarget();
    const colours = sectionColour(wear, true, page);
    colours.show('aws');
    expect(wear).toHaveBeenCalledWith('aws');
    for (const id of ['bose', 'rtx', 'pendar']) {
      page.dispatchEvent(new Event('scroll'));
      colours.show(id);
      vi.advanceTimersByTime(100);
    }
    page.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(120);
    expect(wear).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(150);
    expect(wear.mock.calls).toEqual([['aws'], ['pendar']]);
    colours.dispose();
  });

  it('coalesces the feed moving the address but clears a pending colour on a click', () => {
    vi.useFakeTimers();
    const wear = vi.fn();
    const page = new EventTarget();
    const colours = sectionColour(wear, true, page);
    page.dispatchEvent(new Event('scroll'));
    colours.show('travel');
    colours.show(null);
    colours.show('rtx');
    expect(wear).not.toHaveBeenCalled();
    colours.reset();
    vi.runAllTimers();
    expect(wear.mock.calls).toEqual([[null]]);
    colours.show('bose');
    expect(wear).toHaveBeenLastCalledWith('bose');
    colours.dispose();
  });

  it('waits for native scrollend even when a long frame interrupted the events', () => {
    vi.useFakeTimers();
    const wear = vi.fn();
    const page = new EventTarget();
    page.onscrollend = null;
    const colours = sectionColour(wear, true, page);
    page.dispatchEvent(new Event('scroll'));
    colours.show('travel');
    vi.advanceTimersByTime(400);
    expect(wear).not.toHaveBeenCalled();
    page.dispatchEvent(new Event('scrollend'));
    vi.advanceTimersByTime(120);
    page.dispatchEvent(new Event('scroll'));
    colours.show('rtx');
    vi.advanceTimersByTime(300);
    expect(wear).not.toHaveBeenCalled();
    page.dispatchEvent(new Event('scrollend'));
    vi.advanceTimersByTime(220);
    expect(wear.mock.calls).toEqual([['rtx']]);
    colours.dispose();
  });

  it('does not change a new page’s colour after leaving', () => {
    vi.useFakeTimers();
    const wear = vi.fn();
    const page = new EventTarget();
    const colours = sectionColour(wear, true, page);
    page.dispatchEvent(new Event('scroll'));
    colours.show('bose');
    colours.dispose();
    vi.runAllTimers();
    expect(wear).not.toHaveBeenCalled();
  });
});

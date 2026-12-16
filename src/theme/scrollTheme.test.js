import { afterEach, describe, expect, it, vi } from 'vitest';
import { sectionColour, wearColour } from './scrollTheme';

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

describe('wearing a colour', () => {
  // <html> as wearColour reads it: its data, its classes
  const html = (attrs = {}) => {
    const classes = new Set();
    return {
      dataset: { ...attrs },
      hasAttribute(name) { return name.replace(/^data-/, '') in this.dataset; },
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), get length() { return classes.size; } },
    };
  };
  const frames = () => {
    const queue = [];
    return { frame: (cb) => queue.push(cb), cancel: vi.fn(), run: () => queue.splice(0).forEach((cb) => cb()) };
  };

  it('holds the fades off for two frames on a big screen', () => {
    const root = html();
    const f = frames();
    wearColour(root, 'github', f.frame, f.cancel);
    expect(root.dataset.theme).toBe('github');
    expect(root.classList.contains('theme-switching')).toBe(true);
    f.run();
    expect(root.classList.contains('theme-switching')).toBe(true);
    f.run();
    expect(root.classList.contains('theme-switching')).toBe(false);
  });

  it('puts on a phone’s colour in one change, with no guard to take off', () => {
    const root = html({ handheld: '' });
    const f = frames();
    wearColour(root, 'aws', f.frame, f.cancel);
    expect(root.dataset.theme).toBe('aws');
    expect(root.classList.contains('theme-switching')).toBe(false);
    f.run();
    expect(root.classList.length).toBe(0);
  });
});

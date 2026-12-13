import { describe, expect, it } from 'vitest';
import { createStill, holdsStill } from './still';

describe('whether the flight holds still', () => {
  it('holds under the menu when nobody else is over the planet', () => {
    expect(holdsStill({ menu: true, online: false })).toBe(true);
  });

  it('flies on with no menu up, and online whatever is up: the others fly on, and so do you', () => {
    expect(holdsStill({ menu: false, online: false })).toBe(false);
    expect(holdsStill({ menu: true, online: true })).toBe(false);
    expect(holdsStill()).toBe(false);
  });
});

describe('the flight held still under its menu', () => {
  it('runs on while nothing holds it: every frame stepped, drawn and asked for', () => {
    const hold = createStill();
    expect(hold.on).toBe(false);
    expect(hold.draws()).toBe(true);
    hold.drawn();
    expect(hold.draws()).toBe(true);
    expect(hold.wants()).toBe(true);
  });

  it('held, draws one frame and then asks for none', () => {
    const hold = createStill();
    expect(hold.set(true)).toBe(true);
    expect(hold.on).toBe(true);
    expect(hold.draws()).toBe(true);
    expect(hold.wants()).toBe(true);
    hold.drawn();
    expect(hold.draws()).toBe(false);
    expect(hold.wants()).toBe(false);
  });

  it('draws the present frame as it is let go, and runs on', () => {
    const hold = createStill();
    hold.set(true);
    hold.drawn();
    expect(hold.set(false)).toBe(true);
    expect(hold.on).toBe(false);
    expect(hold.draws()).toBe(true);
    expect(hold.wants()).toBe(true);
  });

  it('says whether a call changed anything, so a frame is asked for once', () => {
    const hold = createStill();
    expect(hold.set(false)).toBe(false);
    expect(hold.set(true)).toBe(true);
    expect(hold.set(true)).toBe(false);
  });

  it('draws again, once, when what is shown under the menu changes: a resize, the view turned', () => {
    const hold = createStill();
    hold.set(true);
    hold.drawn();
    hold.stale();
    expect(hold.draws()).toBe(true);
    expect(hold.wants()).toBe(true);
    hold.drawn();
    expect(hold.wants()).toBe(false);
  });

  it('keeps the frames coming for a controller, whose Start shuts the menu through the world’s step, and still draws none', () => {
    const hold = createStill();
    hold.set(true);
    hold.drawn();
    expect(hold.wants({ pad: true })).toBe(true);
    expect(hold.draws()).toBe(false);
  });
});

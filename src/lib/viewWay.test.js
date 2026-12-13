import { afterEach, describe, expect, it } from 'vitest';
import { WAY, afterWay, crossing, endWay, glideFrom, hostWays, liftAt, onViewWay, setWayPhase, takeWay, viewWay, wayView } from './viewWay';

const rect = (left, top, width = 160, height = 34) => ({ left, top, width, height, right: left + width, bottom: top + height });
const screen = { width: 1280, height: 800 };

afterEach(() => {
  endWay();
  hostWays(null);
});

describe('which moves cross from one view to the other', () => {
  it('names the view a move goes to, from the pages to the map and back', () => {
    expect(crossing('/home', '/universe/home')).toBe('universe');
    expect(crossing('/experience/aws', '/universe')).toBe('universe');
    expect(crossing('/universe/projects', '/projects')).toBe('classic');
    expect(crossing('/universe', '/resume?print=1')).toBe('classic');
  });

  it('leaves a move inside one view alone', () => {
    expect(crossing('/home', '/experience')).toBeNull();
    expect(crossing('/universe', '/universe/home')).toBeNull();
  });

  it('leaves a world and the front door to their own ways', () => {
    expect(crossing('/scranton', '/universe')).toBeNull();
    expect(crossing('/universe', '/scranton')).toBeNull();
    expect(crossing('/home', '/')).toBeNull(); // (the launch's, or the classic site's own home)
    expect(crossing('/', '/home')).toBeNull();
  });
});

describe('when the veil lifts', () => {
  it('waits out its own cover, however soon the next page is up', () => {
    expect(liftAt({ started: 1000, arrived: 1010 })).toBe(1000 + WAY.cover);
  });

  it('gives a page that came later its first frames under it', () => {
    expect(liftAt({ started: 1000, arrived: 2500 })).toBe(2500 + WAY.settle);
  });

  it('never outstays its longest, the page up or not', () => {
    expect(liftAt({ started: 1000 })).toBe(1000 + WAY.most);
    expect(liftAt({ started: 1000, arrived: 1000 + WAY.most })).toBe(1000 + WAY.most);
  });

  it('is faster than the jumps: covered and lifted in under a second when the page is ready', () => {
    expect(WAY.cover + WAY.settle + WAY.lift).toBeLessThan(1000);
    expect(WAY.glide).toBeGreaterThanOrEqual(WAY.lift); // (the switch is still on its way as the veil goes)
  });
});

describe('the switch’s glide', () => {
  it('starts where it was pressed, lined up by its left edge and its middle', () => {
    // the nav's switch, 34 high at 190 in, to the map's top row, 36 high at 92 in
    expect(glideFrom(rect(190, 20), rect(92, 14, 150, 36), screen)).toEqual({ x: 98, y: 5 });
  });

  it('has nothing to do when it lands where it was, or either end is not on the screen', () => {
    expect(glideFrom(rect(100, 20), rect(100.4, 20), screen)).toBeNull();
    expect(glideFrom(null, rect(100, 20), screen)).toBeNull();
    expect(glideFrom(rect(100, 20), null, screen)).toBeNull();
    expect(glideFrom(rect(100, -80), rect(100, 20), screen)).toBeNull(); // (the nav was put away for reading)
    expect(glideFrom(rect(100, 20, 0, 0), rect(100, 20), screen)).toBeNull(); // (not drawn)
  });
});

describe('a way, one at a time', () => {
  it('is not taken with no host in the shell to play it, or where the host says not now', () => {
    expect(takeWay({ view: 'universe', to: '/universe', from: '/home', now: 0 })).toBe(false);
    hostWays(() => false); // (a phone, or less motion)
    expect(takeWay({ view: 'universe', to: '/universe', from: '/home', now: 0 })).toBe(false);
    expect(viewWay()).toBeNull();
  });

  it('is taken once, says which view it goes to, and lets a second wait its turn', () => {
    hostWays(() => true);
    let heard = 0;
    const off = onViewWay(() => heard++);
    expect(takeWay({ view: 'universe', to: '/universe/home', from: '/home', now: 5 })).toBe(true);
    expect(viewWay()).toMatchObject({ view: 'universe', to: '/universe/home', from: '/home', started: 5, phase: 'cover' });
    expect(wayView()).toBe('universe');
    expect(takeWay({ view: 'classic', to: '/home', from: '/universe', now: 6 })).toBe(false);
    setWayPhase('lift');
    expect(viewWay().phase).toBe('lift');
    endWay();
    expect(viewWay()).toBeNull();
    expect(wayView()).toBeNull();
    expect(heard).toBe(3);
    off();
  });

  it('says what it was taken for once it has gone: at once with none on', () => {
    hostWays(() => true);
    const said = [];
    afterWay(() => said.push('now'));
    takeWay({ view: 'classic', to: '/home', from: '/universe', now: 0 });
    afterWay(() => said.push('after'));
    expect(said).toEqual(['now']);
    endWay();
    expect(said).toEqual(['now', 'after']);
    endWay(); // (harmless with none)
    expect(said).toEqual(['now', 'after']);
  });

  it('lets go of what was waiting on a host that went', () => {
    hostWays(() => true);
    takeWay({ view: 'classic', to: '/home', from: '/universe', now: 0 });
    hostWays(null);
    expect(viewWay()).toBeNull();
  });
});

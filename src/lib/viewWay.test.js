import { afterEach, describe, expect, it } from 'vitest';
import { WAY, afterWay, crossing, endWay, glideFrom, goAcross, hostWays, keepScroll, liftAt, mayFetchMap, mayProbeMap, onViewWay, scrollFor, setWayPhase, takeWay, viewWay, wayLine, wayView } from './viewWay';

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
  it('waits out its own cover, however soon the next view has drawn', () => {
    expect(liftAt({ started: 1000, drawn: 1010 })).toBe(1000 + WAY.cover);
  });

  it('lifts on a drawn frame: a view that drew later has a moment more under it, and then it goes', () => {
    expect(liftAt({ started: 1000, drawn: 2500 })).toBe(2500 + WAY.settle);
    expect(WAY.settle).toBeLessThanOrEqual(64); // (a few frames, not a wait)
  });

  it('a page that never draws is not waited on for ever', () => {
    expect(liftAt({ started: 1000 })).toBe(1000 + WAY.most);
    expect(liftAt({ started: 1000, drawn: 1000 + WAY.most })).toBe(1000 + WAY.most);
  });

  it('a map still being made keeps the veil, far longer, and it says how far along it is', () => {
    expect(liftAt({ started: 1000, making: true })).toBe(1000 + WAY.making);
    expect(WAY.making).toBeGreaterThan(WAY.most * 3);
    expect(liftAt({ started: 1000, making: true, drawn: 9000 })).toBe(9000 + WAY.settle);
  });

  it('is faster than the jumps: covered and lifted in under a second when the view is ready', () => {
    expect(WAY.cover + WAY.settle + WAY.lift).toBeLessThan(1000);
    expect(WAY.glide).toBeGreaterThanOrEqual(WAY.lift); // (the switch is still on its way as the veil goes)
  });
});

describe('the veil’s line while the map is made', () => {
  it('nothing while there is nothing to wait for', () => {
    expect(wayLine({ state: 'none', value: 0, step: 'load' })).toBe(null);
    expect(wayLine({ state: 'drawing', value: 1, step: 'load' })).toBe(null);
  });
  it('how far along, never going back', () => {
    expect(wayLine({ state: 'loading', value: 0.42, step: 'shaders' })).toEqual({ value: 0.42, percent: 42, step: 'shaders', waiting: false });
    expect(wayLine({ state: 'ready', value: 1, step: 'first draw' })).toEqual({ value: 1, percent: 100, step: 'first draw', waiting: false });
  });
  it('no number yet: it waits, and says so with a moving bar', () => {
    expect(wayLine({ state: 'loading', value: 0, step: 'load' })).toEqual({ value: 0, percent: 0, step: 'load', waiting: true });
  });
});

describe('the classic page keeps its scroll', () => {
  it('kept as the page is left for the map, given back to the same page', () => {
    keepScroll({ path: '/changes', y: 840 });
    expect(scrollFor('/changes')).toBe(840);
  });
  it('once: a second arrival starts at the top', () => {
    keepScroll({ path: '/changes', y: 840 });
    scrollFor('/changes');
    expect(scrollFor('/changes')).toBe(null);
  });
  it('another page starts at its top, and the kept one is forgotten', () => {
    keepScroll({ path: '/changes', y: 840 });
    expect(scrollFor('/home')).toBe(null);
    expect(scrollFor('/changes')).toBe(null);
  });
  it('in the feed, kept from its own page’s top: the feed begins at that page on the way back', () => {
    // (read down from /experience into /projects: the page is 2400 px down the feed, the visitor 300 px into it)
    keepScroll({ path: '/projects', y: 2700, top: 2400 });
    // (back at /projects, the feed begins there: its page is at the top)
    expect(scrollFor('/projects', 0)).toBe(300);
    keepScroll({ path: '/projects', y: 2700, top: 2400 });
    expect(scrollFor('/projects', 96)).toBe(396);
  });
  it('nothing worth keeping at the top', () => {
    keepScroll({ path: '/home', y: 0 });
    expect(scrollFor('/home')).toBe(null);
  });
});

describe('who has the map’s code fetched ahead on a classic page', () => {
  const ok = { phone: false, three: true, ask: false, view: 'classic' };
  it('looks up the chip and the world’s cost only for Classic on a bigger screen', () => {
    expect(mayProbeMap(false, 'classic')).toBe(true);
    expect(mayProbeMap(true, 'classic')).toBe(false);
    for (const view of ['world', 'universe']) expect(mayProbeMap(false, view)).toBe(false);
  });
  it('a bigger screen that may have the map', () => {
    expect(mayFetchMap(ok)).toBe(true);
  });
  it('never a phone', () => {
    expect(mayFetchMap({ ...ok, phone: true })).toBe(false);
  });
  it('not a device that is asked first (a limited budget, Data Saver, software drawing)', () => {
    expect(mayFetchMap({ ...ok, ask: true })).toBe(false);
  });
  it('not with 3D off, and not where WebGL is missing', () => {
    expect(mayFetchMap({ ...ok, three: false })).toBe(false);
  });
  it('only from a classic page: the map has it, and a world has its own to fetch', () => {
    expect(mayFetchMap({ ...ok, view: 'universe' })).toBe(false);
    expect(mayFetchMap({ ...ok, view: 'world' })).toBe(false);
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
    expect(takeWay({ view: 'classic', to: '/home', from: '/universe', now: 7 })).toBe(true);
    expect(viewWay()).toMatchObject({ view: 'classic', to: '/home', from: '/universe', started: 7, phase: 'cover' });
    endWay();
    expect(viewWay()).toBeNull();
    expect(wayView()).toBeNull();
    expect(heard).toBe(5);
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

describe('a move made in code (the tour’s)', () => {
  const router = () => {
    const went = [];
    const navigate = (to, options) => went.push(options ? [to, options] : [to]);
    return { went, navigate };
  };

  it('takes the way across the views, and leaves the router to the way’s host', () => {
    hostWays(() => true);
    const { went, navigate } = router();
    expect(goAcross(navigate, '/universe/projects', undefined, { from: '/projects', at: 7 })).toBe(true);
    expect(went).toEqual([]);
    expect(viewWay()).toMatchObject({ view: 'universe', to: '/universe/projects', from: '/projects', started: 7, phase: 'cover' });
  });

  it('takes it for a place given as a path and a query, from an address with one', () => {
    hostWays(() => true);
    const { went, navigate } = router();
    goAcross(navigate, { pathname: '/home', search: '?tour=x' }, undefined, { from: '/universe?at=1', at: 0 });
    expect(went).toEqual([]);
    expect(viewWay()).toMatchObject({ view: 'classic', to: '/home?tour=x', from: '/universe' });
  });

  it('tells the router at once inside one view, a world, or where no way may play', () => {
    hostWays(() => true);
    const { went, navigate } = router();
    goAcross(navigate, '/travel', { replace: true }, { from: '/home', at: 0 });
    goAcross(navigate, '/universe/home', undefined, { from: '/universe', at: 0 });
    goAcross(navigate, '/tatooine', undefined, { from: '/home', at: 0 });
    expect(viewWay()).toBeNull();
    hostWays(() => false); // (a phone, or less motion)
    goAcross(navigate, '/universe', undefined, { from: '/home', at: 0 });
    expect(viewWay()).toBeNull();
    expect(went).toEqual([['/travel', { replace: true }], ['/universe/home'], ['/tatooine'], ['/universe']]);
  });

  it('lets a move across go while another way plays, as a second press is', () => {
    hostWays(() => true);
    const { went, navigate } = router();
    takeWay({ view: 'universe', to: '/universe', from: '/home', now: 0 });
    expect(goAcross(navigate, '/projects', undefined, { from: '/universe', at: 1 })).toBe(true);
    expect(went).toEqual([]);
    expect(viewWay()).toMatchObject({ to: '/universe', from: '/home' });
  });
});

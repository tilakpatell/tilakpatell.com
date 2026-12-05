import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOOR_INTRO, INTRO_EVENT, INTRO_KEY, atFrontDoor, doorFor, markSeen, replayIntro, resetVisit, seenBefore } from './visit';
import { START_KEY } from './view';

afterEach(() => {
  vi.unstubAllGlobals();
  resetVisit();
});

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

describe('the front door', () => {
  const door = (v) => doorFor({ hash: '#/', ...v });

  it('is the address with no page in it', () => {
    for (const hash of ['', '#', '#/']) expect(atFrontDoor(hash), hash).toBe(true);
    for (const hash of ['#/home', '#/universe', '#/universe/marvel', '#/?universe=on', '#/scranton']) expect(atFrontDoor(hash), hash).toBe(false);
  });

  it('gives a first visit the welcome, whatever a link left behind', () => {
    expect(door({ seen: null, start: null })).toBe('welcome');
    expect(door({ seen: null, start: 'home' })).toBe('welcome');
    expect(door({ seen: null, start: 'universe' })).toBe('welcome');
    expect(doorFor()).toBe('welcome');
  });

  it('sends a return who picked the classic site straight to it', () => {
    expect(door({ seen: '1', start: 'home' })).toBe('classic');
  });

  it('sends a return who picked the universe straight into the arrival', () => {
    expect(door({ seen: '1', start: 'universe' })).toBe('arrive');
  });

  it('gives a return with no pick kept the welcome’s return face', () => {
    expect(door({ seen: '1', start: null })).toBe('welcome-back');
    expect(door({ seen: '1', start: 'somewhere' })).toBe('welcome-back');
  });

  it('gives a phone the classic site, first visit or return', () => {
    for (const seen of [null, '1']) for (const start of [null, 'home', 'universe']) expect(door({ seen, start, phone: true })).toBe('classic');
  });

  it('does nothing anywhere but the front door', () => {
    for (const hash of ['#/home', '#/universe', '#/universe/marvel', '#/scranton'])
      for (const phone of [false, true]) for (const seen of [null, '1']) expect(doorFor({ seen, start: 'universe', phone, hash })).toBe(null);
  });

  it('lets a scripted return straight in, and shows a scripted first visit the welcome', () => {
    for (const start of [null, 'home', 'universe']) expect(door({ seen: '1', start, scripted: true })).toBe(null);
    expect(door({ seen: null, scripted: true })).toBe('welcome');
  });

  it('covers the page for a welcome or an arrival, and for nothing else', () => {
    expect(DOOR_INTRO).toEqual({ welcome: '1', 'welcome-back': 'back', arrive: 'go' });
    expect(DOOR_INTRO.classic).toBeUndefined();
  });
});

describe('whether this visitor has been before', () => {
  const page = (kept) => {
    const store = new Map(Object.entries(kept));
    vi.stubGlobal('window', { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
    return store;
  };

  it('is read as the page starts, and stays the answer once the visit is marked', () => {
    const store = page({});
    markSeen();
    expect(store.get(INTRO_KEY)).toBe('1');
    // (a first visit is still one after its own welcome has been marked)
    expect(seenBefore()).toBe(false);
  });

  it('knows a return', () => {
    page({ [INTRO_KEY]: '1' });
    expect(seenBefore()).toBe(true);
  });

  it('calls it a first visit where nothing can be kept', () => {
    vi.stubGlobal('window', {
      get localStorage() {
        throw new Error('denied');
      },
    });
    expect(seenBefore()).toBe(false);
    expect(() => markSeen()).not.toThrow();
  });
});

// index.html's first script decides the door before anything loads, with its
// own copy of the rule: this runs the copy against the rule, every case.
describe('index.html’s copy of the door', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const copy = /\/\/ door: begin([\s\S]*?)\/\/ door: end/.exec(html)?.[1] ?? '';
  const theirs = new Function(`${copy}; return { doorFor: doorFor, INTRO: INTRO };`)();

  it('gives the same answer for every visitor', () => {
    for (const hash of ['', '#', '#/', '#/home', '#/universe', '#/universe/marvel', '#/?universe=on'])
      for (const seen of [null, '1'])
        for (const start of [null, 'home', 'universe'])
          for (const phone of [false, true])
            for (const scripted of [false, true]) {
              const v = { seen, start, phone, hash, scripted };
              expect(theirs.doorFor(v), JSON.stringify(v)).toBe(doorFor(v));
            }
  });

  it('marks the page the same way, and reads the same keys', () => {
    expect(theirs.INTRO).toEqual(DOOR_INTRO);
    expect(html).toContain(`'${INTRO_KEY}'`);
    expect(html).toContain(`'${START_KEY}'`);
    // (the pick as lib/view's saveStart writes it)
    expect(html).toContain(`'${JSON.stringify('home')}'`);
    expect(html).toContain(`'${JSON.stringify('universe')}'`);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACK_FRESH, dropLanded, landedOn, noteBack, noteLanded, readBack, readLanded, takeBack, takeHomeArrival } from './homeLanded';

const LANDED = { id: 'experience', to: '/experience', place: 'Experience', crew: ['Han', 'Chewie'], kind: 'falcon', picture: 'data:image/webp;base64,AAAA', colour: '#ffa53d' };

describe('who landed on a page, as kept', () => {
  it('keeps a good record, and makes the rest of it good', () => {
    expect(readLanded(LANDED)).toEqual(LANDED);
    const odd = readLanded({ id: 'home', to: '/', crew: 'Han', picture: 'https://example.com/x.png', colour: 'orange' });
    expect(odd).toEqual({ id: 'home', to: '/', place: 'home', crew: [], kind: null, picture: null, colour: '#9fb4ff' });
  });

  it('throws away one with no station or no page of the site', () => {
    expect(readLanded(null)).toBeNull();
    expect(readLanded({ to: '/experience' })).toBeNull();
    expect(readLanded({ id: 'experience', to: 'https://example.com' })).toBeNull();
  });

  it('drops a picture too big to keep, never the rest', () => {
    const got = readLanded({ ...LANDED, picture: `data:image/webp;base64,${'A'.repeat(400000)}` });
    expect(got.picture).toBeNull();
    expect(got.crew).toEqual(['Han', 'Chewie']);
  });

  it('takes the way back only while it is fresh', () => {
    expect(readBack({ id: 'terminal', way: 'launch', at: 1000 }, 1000 + BACK_FRESH - 1)).toEqual({ id: 'terminal', way: 'launch' });
    expect(readBack({ id: 'terminal', way: 'launch', at: 1000 }, 1000 + BACK_FRESH)).toBeNull();
    expect(readBack({ id: 'terminal', way: 'walk', at: 2000 }, 1000)).toBeNull();
    expect(readBack({ at: 1000 }, 1000)).toBeNull();
  });

  it('goes back to walk the station only when asked, the launch otherwise', () => {
    expect(readBack({ id: 'projects', way: 'walk', at: 1000 }, 1000)).toEqual({ id: 'projects', way: 'walk' });
    expect(readBack({ id: 'projects', at: 1000 }, 1000)).toEqual({ id: 'projects', way: 'launch' }); // (kept before there were two ways)
    expect(readBack({ id: 'projects', way: 'page', at: 1000 }, 1000)).toEqual({ id: 'projects', way: 'launch' });
  });
});

describe('the tab’s record of a landing', () => {
  let kept;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal('window', { sessionStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows the landing on its own page and the pages under it, nowhere else', () => {
    noteLanded(LANDED);
    expect(landedOn('/experience')).toEqual(LANDED);
    expect(landedOn('/experience/aws')).toEqual(LANDED);
    expect(landedOn('/experiences')).toBeNull();
    expect(landedOn('/projects')).toBeNull();
    dropLanded();
    expect(landedOn('/experience')).toBeNull();
  });

  const dress = { kind: 'falcon', build: { hull: 'custom' }, loadout: { paint: 'gold' }, tiers: { engines: 2 }, looks: { han: {} }, level: 'mid' };
  it.each(['smooth', 'crash'])('carries the dressed ship, speed and %s outcome only into the flight navigation', mode => {
    const arrival = { mode, speed: mode === 'crash' ? 12 : 3.8, dress };
    const ticket = noteLanded({ ...LANDED, arrival });
    expect(typeof ticket).toBe('string');
    expect(landedOn('/experience').arrival).toEqual(arrival);
    for (const [path, key] of [['/experience', undefined], ['/experience', 'old'], ['/experience/aws', ticket], ['/projects', ticket]]) {
      expect(takeHomeArrival(path, key)).toBeNull();
    }
    expect(takeHomeArrival('/experience', ticket)).toEqual(arrival);
    expect(takeHomeArrival('/experience', ticket)).toBeNull();
    expect(landedOn('/experience').crew).toEqual(LANDED.crew);
  });

  it('replaces an old flight with a walk through the screen, or clears it on dismissal', () => {
    const flight = { ...LANDED, arrival: { mode: 'crash', speed: 14, dress } };
    const first = noteLanded(flight);
    expect(noteLanded(LANDED)).toBeNull();
    expect(takeHomeArrival('/experience', first)).toBeNull();
    expect(landedOn('/experience')).toEqual(LANDED);
    const second = noteLanded(flight);
    expect(second).not.toBe(first);
    dropLanded();
    expect(takeHomeArrival('/experience', second)).toBeNull();
  });

  it('keeps an older card with no usable approach, without playing a landing', () => {
    for (const arrival of [null, { mode: 'crash', speed: NaN, dress }, { mode: 'docked', speed: 0, dress }, { mode: 'smooth', speed: 1, dress: { kind: 'xwing' } }]) {
      expect(noteLanded({ ...LANDED, arrival })).toBeNull();
      expect(landedOn('/experience')).toEqual(LANDED);
    }
  });

  it('gives the way back once', () => {
    noteBack('terminal');
    expect(takeBack()).toEqual({ id: 'terminal', way: 'launch' });
    expect(takeBack()).toBeNull();
    noteBack('about', 'walk');
    expect(takeBack()).toEqual({ id: 'about', way: 'walk' });
    expect(takeBack()).toBeNull();
  });

  it('keeps the names when the picture will not fit in the store', () => {
    let first = true;
    window.sessionStorage.setItem = (k, v) => {
      if (first) {
        first = false;
        throw new Error('quota');
      }
      kept.set(k, v);
    };
    noteLanded(LANDED);
    expect(landedOn('/experience')).toEqual({ ...LANDED, picture: null });
  });

  it('is quiet with no store at all', () => {
    vi.stubGlobal('window', {
      get sessionStorage() {
        throw new Error('denied');
      },
    });
    expect(() => noteLanded(LANDED)).not.toThrow();
    expect(landedOn('/experience')).toBeNull();
    expect(takeBack()).toBeNull();
  });
});

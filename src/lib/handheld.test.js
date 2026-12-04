import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIG_SCREEN_EVENT, LET_IN_KEY, PHONE_UA, SHORT_SIDE, handheld, isHandheld, openBigScreen, readLetIn, resetHandheld } from './handheld';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const PIXEL = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

describe('telling a phone from everything bigger', () => {
  it('knows a phone, by its name or its touch, on a small screen', () => {
    expect(isHandheld({ ua: IPHONE, touchPoints: 5, coarse: true, shortSide: 390 })).toBe(true);
    expect(isHandheld({ ua: PIXEL, touchPoints: 5, coarse: true, shortSide: 412 })).toBe(true);
    // a folded foldable, and a phone asking for the desktop site
    expect(isHandheld({ ua: PIXEL, coarse: true, shortSide: 344 })).toBe(true);
    expect(isHandheld({ ua: WINDOWS, touchPoints: 5, coarse: true, shortSide: 393 })).toBe(true);
  });

  it('lets a tablet in: an iPad, an Android tablet, an unfolded foldable', () => {
    expect(isHandheld({ ua: IPAD_DESKTOP, touchPoints: 5, coarse: true, shortSide: 744 })).toBe(false); // the iPad mini
    expect(isHandheld({ ua: IPAD_DESKTOP, touchPoints: 5, coarse: true, shortSide: 820 })).toBe(false);
    expect(isHandheld({ ua: ANDROID_TABLET, touchPoints: 10, coarse: true, shortSide: 800 })).toBe(false);
    expect(isHandheld({ ua: PIXEL, touchPoints: 5, coarse: true, shortSide: SHORT_SIDE })).toBe(false);
  });

  it('lets a computer in, whatever size its window', () => {
    expect(isHandheld({ ua: WINDOWS, shortSide: 1080 })).toBe(false);
    // (a desktop browser's screen is its monitor; and a small one without touch is still a computer)
    expect(isHandheld({ ua: WINDOWS, shortSide: 540 })).toBe(false);
    expect(isHandheld({ ua: WINDOWS, touchPoints: 10, shortSide: 1080 })).toBe(false);
  });

  it('lets in a device that says nothing of its screen', () => {
    expect(isHandheld({ ua: IPHONE, coarse: true, shortSide: 0 })).toBe(false);
    expect(isHandheld()).toBe(false);
  });
});

describe('letting a phone into the universe for a visit', () => {
  it('reads the address first, then what was kept', () => {
    expect(readLetIn('?universe=on')).toBe(true);
    expect(readLetIn('', '#/galaxy?universe=on')).toBe(true);
    expect(readLetIn('?universe=off', '', 'on')).toBe(false);
    expect(readLetIn('', '', 'on')).toBe(true);
    expect(readLetIn('', '', null)).toBe(false);
  });
});

describe('this device', () => {
  const store = new Map();
  const phone = (search = '', hash = '') => ({
    location: { search, hash },
    navigator: { userAgent: IPHONE, maxTouchPoints: 5 },
    matchMedia: () => ({ matches: true }),
    screen: { width: 390, height: 844 },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    store.clear();
    resetHandheld();
  });

  it('is a phone, looked at once', () => {
    vi.stubGlobal('window', phone());
    expect(handheld()).toBe(true);
    // (landscape: the short side is the same)
    resetHandheld();
    vi.stubGlobal('window', { ...phone(), screen: { width: 844, height: 390 } });
    expect(handheld()).toBe(true);
  });

  it('keeps ?universe=on for the rest of the visit', () => {
    vi.stubGlobal('window', phone('?universe=on'));
    expect(handheld()).toBe(false);
    expect(store.get(LET_IN_KEY)).toBe('on');
    resetHandheld();
    vi.stubGlobal('window', phone());
    expect(handheld()).toBe(false);
    resetHandheld();
    vi.stubGlobal('window', phone('?universe=off'));
    expect(handheld()).toBe(true);
    expect(store.has(LET_IN_KEY)).toBe(false);
  });

  it('is never a phone where there is no window', () => {
    vi.stubGlobal('window', undefined);
    expect(handheld()).toBe(false);
  });

  it('asks the shell to say a place needs a bigger screen', () => {
    const heard = [];
    vi.stubGlobal('window', { dispatchEvent: (e) => heard.push([e.type, e.detail]) });
    openBigScreen('Hogwarts');
    openBigScreen();
    expect(heard).toEqual([
      [BIG_SCREEN_EVENT, { name: 'Hogwarts' }],
      [BIG_SCREEN_EVENT, { name: null }],
    ]);
  });
});

// index.html's first script decides before anything loads (no intro on a
// phone), with its own copy of the rule: the same numbers, the same names.
describe('index.html’s copy of the rule', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  it('has the same short side, phone names and key', () => {
    expect(html).toContain(`< ${SHORT_SIDE}`);
    expect(html).toContain(`/${PHONE_UA.source}/i`);
    expect(html).toContain(`'${LET_IN_KEY}'`);
    expect(html).toContain('universe=on');
  });
});

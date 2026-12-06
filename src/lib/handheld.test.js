import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIG_SCREEN_EVENT, SHORT_SIDE, handheld, isHandheld, openBigScreen } from './handheld';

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

const phone = {
  navigator: { userAgent: IPHONE, maxTouchPoints: 5 },
  matchMedia: () => ({ matches: true }),
  screen: { width: 390, height: 844 },
};
const oldSession = { getItem: (key) => key === 'tp-universe-phone' ? 'on' : null };

describe('this device', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps a phone on Classic in either orientation, including old links and sessions', () => {
    for (const [search, hash] of [['?universe=on', '#/'], ['', '#/galaxy?universe=on'], ['', '#/universe']]) {
      vi.stubGlobal('window', { ...phone, location: { search, hash }, sessionStorage: oldSession });
      expect(handheld()).toBe(true);
    }
    vi.stubGlobal('window', { ...phone, screen: { width: 844, height: 390 } });
    expect(handheld()).toBe(true);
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
    openBigScreen('Hogwarts', '/hogwarts');
    expect(heard).toEqual([
      [BIG_SCREEN_EVENT, { name: 'Hogwarts', path: null }],
      [BIG_SCREEN_EVENT, { name: null, path: null }],
      [BIG_SCREEN_EVENT, { name: 'Hogwarts', path: '/hogwarts' }],
    ]);
  });
});

// The first paint runs before modules load. Exercise its decision, including
// a returning visitor's old override, against the actual browser classifier.
describe('index.html’s first paint', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  it('opens Classic on phones and leaves the welcome for larger screens', () => {
    for (const device of [phone, { ...phone, screen: { width: 844, height: 390 } }, { ...phone, screen: { width: 600, height: 800 } },
      { ...phone, screen: { width: 480, height: 720 }, navigator: { userAgent: WINDOWS }, matchMedia: () => ({ matches: false }) }]) {
      const dataset = {};
      const history = { replaceState: vi.fn() };
      const location = { search: '?universe=on', hash: '#/', pathname: '/' };
      runInNewContext(script, {
        ...device, window: device, location, history,
        document: { documentElement: { dataset } }, localStorage: { getItem: () => null }, sessionStorage: oldSession,
      });
      if (handheld(device)) {
        expect(history.replaceState).toHaveBeenCalledWith(null, '', '/?universe=on#/home');
        expect(dataset.intro).toBeUndefined();
      } else {
        expect(history.replaceState).not.toHaveBeenCalled();
        expect(dataset.intro).toBe('1');
      }
    }
  });
});

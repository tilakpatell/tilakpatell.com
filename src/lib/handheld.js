// A phone, as against everything bigger. The universe and its worlds are
// built for a laptop, a desktop or a tablet; on a phone the site is the
// classic pages alone, and the way to the universe says it needs a bigger
// screen (components/handheld; the owner's word, 2026-12-04). lib/device's
// `phone` counts tablets with phones, since they share a tier; this is
// narrower: a touch screen under SHORT_SIDE CSS pixels on its short side.
// An iPad (744 and up), an Android tablet (600 and up) or an unfolded
// foldable is not one, and nor is a desktop browser in a narrow window (no
// touch, no phone's name).
//
//   isHandheld({ ua, touchPoints, coarse, shortSide }) → boolean (pure)
//   readLetIn(search, hash, stored) → boolean (?universe=on in the address, or kept for the visit)
//   handheld() → this device, looked at once; false once let in
//   openBigScreen(name) → asks the shell to say so (components/handheld)
//
// index.html's first script keeps a copy of the rule, to skip the intro
// before anything loads; handheld.test.js holds the two to the same numbers.

export const SHORT_SIDE = 600;
export const PHONE_UA = /Android|iPhone|iPod|Mobile|Silk|Kindle|Opera Mini|IEMobile/i;
// 'on': a phone let into the universe for the visit (a QA script, or the
// owner trying it), by ?universe=on in the address
export const LET_IN_KEY = 'tp-universe-phone';
export const BIG_SCREEN_EVENT = 'tp:big-screen';

export function isHandheld({ ua = '', touchPoints = 0, coarse = false, shortSide = 0 } = {}) {
  if (!(shortSide > 0) || shortSide >= SHORT_SIDE) return false;
  return PHONE_UA.test(ua) || coarse || touchPoints > 0;
}

const fromAddress = (search = '', hash = '') => new URLSearchParams(search).get('universe') ?? new URLSearchParams(String(hash).split('?')[1] ?? '').get('universe');

// (the address first, either way; then what was kept)
export function readLetIn(search = '', hash = '', stored = null) {
  const q = fromAddress(search, hash);
  if (q != null) return q === 'on';
  return stored === 'on';
}

const session = {
  get() {
    try {
      return window.sessionStorage.getItem(LET_IN_KEY);
    } catch {
      return null;
    }
  },
  set(on) {
    try {
      if (on) window.sessionStorage.setItem(LET_IN_KEY, 'on');
      else window.sessionStorage.removeItem(LET_IN_KEY);
    } catch {
      /* storage unavailable: it lasts for this page */
    }
  },
};

let cached = null;

export function handheld() {
  if (cached != null) return cached;
  if (typeof window === 'undefined') return false;
  const { search, hash } = window.location;
  const asked = fromAddress(search, hash);
  if (asked != null) session.set(asked === 'on');
  const nav = window.navigator ?? {};
  const shortSide = Math.min(window.screen?.width || 0, window.screen?.height || 0);
  cached =
    !readLetIn(search, hash, session.get()) &&
    isHandheld({ ua: nav.userAgent ?? '', touchPoints: nav.maxTouchPoints ?? 0, coarse: window.matchMedia?.('(pointer: coarse)').matches ?? false, shortSide });
  return cached;
}

// Look again from scratch (the tests).
export function resetHandheld() {
  cached = null;
}

// `name` is the place that was asked for ("Hogwarts"), or nothing for the
// universe as a whole.
export function openBigScreen(name = null) {
  window.dispatchEvent(new CustomEvent(BIG_SCREEN_EVENT, { detail: { name } }));
}

// The same screen rule for the site and the standalone game players.
// Use the screen so rotation and a narrow desktop window don't change it.
export const SHORT_SIDE = 600;
export const PHONE_UA = /Android|iPhone|iPod|Mobile|Silk|Kindle|Opera Mini|IEMobile/i;

export function isHandheld({ ua = '', touchPoints = 0, coarse = false, shortSide = 0 } = {}) {
  return shortSide > 0 && shortSide < SHORT_SIDE && (PHONE_UA.test(ua) || coarse || touchPoints > 0);
}

export function handheld(win = globalThis.window) {
  if (!win) return false;
  return isHandheld({
    ua: win.navigator?.userAgent,
    touchPoints: win.navigator?.maxTouchPoints,
    coarse: win.matchMedia?.('(pointer: coarse)')?.matches,
    shortSide: Math.min(win.screen?.width || 0, win.screen?.height || 0),
  });
}

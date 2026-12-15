/* global window, document, requestAnimationFrame */
// Same phone and native scroll as classic-perf.mjs. Keep recording through
// the foot of the feed even when the scroll runs past the 15 s chart.
export const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
};

export function scrollHome() {
  return new Promise((resolve) => {
    const gaps = [];
    const start = performance.now();
    let last = start;
    let steps = 0;
    let done = false;
    const tick = (now) => {
      if (now > last) {
        gaps.push(now - last);
        last = now;
      }
      if (!done) requestAnimationFrame(tick);
      else resolve({ start, frames: gaps.length, max: Math.max(...gaps), over50: gaps.filter((ms) => ms > 50).length, screens: steps, foot: steps > 0 && atFoot() });
    };
    const atFoot = () => Boolean(document.querySelector('.feed-end')) && window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2;
    const step = () => {
      if (atFoot() || steps >= 120) {
        done = true;
        return;
      }
      steps++;
      window.scrollBy({ top: window.innerHeight * 0.9, behavior: 'smooth' });
      setTimeout(step, 400);
    };
    requestAnimationFrame(tick);
    step();
  });
}

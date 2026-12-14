// The HUD's speed read-out, every map's: the bar's fill and its mark, and the
// figure, from the scene's speed record ({ v, top, boosting, set, nudging }:
// universe/speedLook.js's readSpeed). flightHud.js writes it into the flight
// cluster (the universe map's and the galaxy's); a map with the kit's plain
// HUD (the Curve's) writes it with createSpeedReadout.
//
//   speedShown(sp) → { fill, boost, set, nudge, n }: whole numbers, compared
//     before anything is written: `fill` the bar in fiftieths, `set` the
//     throttle set's mark in fiftieths (-1: none), `nudge` the touch stick
//     moving it, `n` the figure (the speed's tenths, or -1 - the set's)
//   speedText(n) → 'SPD 123' or, while the stick moves the set, 'SET 45'
//   createSpeedReadout() → write(bar, figure, sp): onto a `.fc-speed` bar and
//     its `.fc-speed-n` figure, only what changed

export function speedShown(sp) {
  const fill = sp.top > 0 ? Math.round(Math.min(1, Math.abs(sp.v) / sp.top) * 50) : 0;
  const set = Number.isFinite(sp.set) && sp.top > 0 ? Math.round(Math.min(1, Math.max(0, sp.set) / sp.top) * 50) : -1;
  const nudge = set >= 0 && Boolean(sp.nudging);
  const n = nudge ? -1 - Math.round(Math.max(0, sp.set) * 10) : Math.round(Math.abs(sp.v) * 10);
  return { fill, boost: Boolean(sp.boosting), set, nudge, n };
}

export const speedText = (n) => (n < 0 ? `SET ${-1 - n}` : `SPD ${n}`);

const flag = (el, name, on) => (on ? el.setAttribute(name, '') : el.removeAttribute(name));

export function createSpeedReadout() {
  let was = null;
  return (bar, figure, sp) => {
    const s = speedShown(sp);
    if (bar) {
      if (s.fill !== was?.fill) bar.style.setProperty('--v', String(s.fill / 50));
      if (s.boost !== was?.boost) flag(bar, 'data-boost', s.boost);
      if (s.set !== was?.set) {
        flag(bar, 'data-set', s.set >= 0);
        if (s.set >= 0) bar.style.setProperty('--set', String(s.set / 50));
      }
      if (s.nudge !== was?.nudge) flag(bar, 'data-nudge', s.nudge);
    }
    if (figure && s.n !== was?.n) figure.textContent = speedText(s.n);
    was = s;
  };
}

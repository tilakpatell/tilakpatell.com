// A capital ship in a world's air: drawn at its true length and held with its
// keel at least KEEL_CLEAR metres over the highest ground under it. The owner,
// 2026-12-15: “the scale is totally wrong for the star destroyer”; the standing
// rule is true scale, a 1,600 m hull, and in a planet's air its keel at least
// 300 m over the ground. Pure (no three.js): the scene hands in its height.
//
// keelHold(heightAt(x, z) → y, at [x, z], yaw, metres, { below, width }) → the
//   height of the hull's lowest point, so the keel clears every sample of the
//   ground along and across its footprint by KEEL_CLEAR
// centreHold(heightAt, [x, y, z], yaw, metres, { below }) → the y its centre
//   is drawn at: as asked, or raised till its keel clears
// holdsAloft(metres) → whether a hull that long holds station overhead rather
//   than setting down (HOLD_FROM metres and longer)

export const KEEL_CLEAR = 300; // metres
export const HOLD_FROM = 400; // metres: a frigate's and up hold station; a freighter sets down
export const BELOW = 0.2; // the share of a hull's length its keel hangs below its middle (a wedge: deep at the tower, less forward)
const WIDTH = 0.55; // the share of its length a wedge is across, at its widest

export const holdsAloft = (metres) => Number.isFinite(metres) && metres >= HOLD_FROM;

export function keelHold(heightAt, at, yaw, metres, { width = WIDTH } = {}) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let top = -Infinity;
  for (let i = -4; i <= 4; i++) {
    for (let j = -2; j <= 2; j++) {
      const along = (i / 4) * metres * 0.5;
      const across = (j / 2) * metres * width * 0.5 * (1 - Math.abs(i) / 8);
      const h = heightAt(at[0] + fx * along - fz * across, at[1] + fz * along + fx * across);
      if (Number.isFinite(h) && h > top) top = h;
    }
  }
  return (Number.isFinite(top) ? top : 0) + KEEL_CLEAR;
}

export const centreHold = (heightAt, at, yaw, metres, { below = BELOW } = {}) => Math.max(at[1], keelHold(heightAt, [at[0], at[2]], yaw, metres) + below * metres);

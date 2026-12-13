// The paper plane's flight down the Scranton page (./PaperPlane.jsx): one
// cubic a swoop, from the middle out to one side and back across, each a
// step further down. `flightPath` is the SVG path the dotted trail draws;
// `flightSamples` is the same curve as points every few pixels along it,
// which the plane is placed by. They are worked out here, not read back
// from the path: the browser's getPointAtLength walks the path from its
// start on every call, a second and more for a page-tall flight.

// the swoops: where the flight starts, then each leg's end, for a box w × h
function legsOf(w, h) {
  // it keeps near the middle of the page, swinging out either side
  const reach = w < 640 ? 0.3 : 0.24;
  const left = w * (0.5 - reach);
  const right = w * (0.5 + reach);
  const step = Math.max(380, Math.min(560, h / 8));
  const start = [w * 0.5, 40];
  const legs = [];
  let y = start[1];
  let i = 0;
  while (y + step < h - 40) {
    const ny = y + step;
    legs.push([i % 2 ? left : right, ny]);
    y = ny;
    i += 1;
  }
  return { start, step, legs };
}

export function flightPath(w, h) {
  const { start, step, legs } = legsOf(w, h);
  let [x, y] = start;
  let d = `M ${x} ${y}`;
  for (const [nx, ny] of legs) {
    d += ` C ${x} ${y + step * 0.5}, ${nx} ${ny - step * 0.5}, ${nx} ${ny}`;
    x = nx;
    y = ny;
  }
  return d;
}

// A leg's cubic has its handles straight down from the start and straight up
// from the end, half a step each, so it is x easing across by smoothstep and
// y going down by 1.5t − 1.5t² + t³ of the step (never back up).
const across = (t) => t * t * (3 - 2 * t);
const down = (t) => t * (1.5 - 1.5 * t + t * t);

// pieces a leg is cut into to measure it: a leg is 380–560 px down and less
// than its width across, so a piece is a few pixels of nearly straight curve
const PIECES = 512;

// x and y every `every` pixels along the path from its start (as many as fit,
// the start included): y only ever increases
export function flightSamples(w, h, every = 4) {
  const { start, step, legs } = legsOf(w, h);
  const X = [start[0]];
  const Y = [start[1]];
  let next = every; // the length along the path the next sample is at
  let walked = 0;
  let [x0, y0] = start;
  for (const [x1, y1] of legs) {
    const dx = x1 - x0;
    let px = x0;
    let py = y0;
    for (let k = 1; k <= PIECES; k++) {
      const t = k / PIECES;
      const qx = x0 + dx * across(t);
      const qy = y0 + step * down(t);
      const len = Math.hypot(qx - px, qy - py);
      // the samples in this piece, placed on the curve by their share of it
      while (next <= walked + len) {
        const s = (k - 1 + (next - walked) / len) / PIECES;
        X.push(x0 + dx * across(s));
        Y.push(y0 + step * down(s));
        next += every;
      }
      walked += len;
      px = qx;
      py = qy;
    }
    x0 = x1;
    y0 = y1;
  }
  return { X, Y, length: walked };
}

// Rick’s portal as one fluid, wherever it is drawn: the numbers its materials
// share, with no Three.js and no React (so it is tested on its own). The
// fluid is Houdini’s (scripts/houdini/ships/portal_v3.py, solved once and
// staged in public/portal-swirl-v2/): 64 frames looping at 24 a second in an
// 8 × 8 atlas, a face 2 × PORTAL_HALF lip radii across and a tunnel wall that
// tiles both ways. Each atlas packs three channels:
//
//   swirl / tunnel   R relief (the liquid’s height), G mask (the liquid’s
//                    silhouette, 0 outside), B pigment (0 a dark bubble
//                    pocket, 0.5 toxic green, 0.88 an acid vein, 1 the core)
//   flow             R, G the optical flow, 0.5 + v / (2 · flowTop), in face
//                    units a frame; B the boiling glint and curl highlight
//
//   PORTAL_BASE, PORTAL_HALF, PORTAL_FRAMES, PORTAL_COLS, PORTAL_ROWS, PORTAL_FPS
//   PORTAL_LEVELS, PORTAL_FLOW_LEVELS: the atlas cell for each detail level
//   PORTAL_FLOW_TOP, TUNNEL_FLOW_TOP, TUNNEL_DOMAIN: the flow’s scale
//   PORTAL_PEAK: the most linear light a face gives before bloom
//   PORTAL_SOURCE_PALETTE, PORTAL_BLUE_PALETTE: the ramp, six stops
//   swirlUrls(level) → { swirl, flow }; tunnelUrls(level) → { tunnel, flow }
//   flipbookAt(t, { frames, rate, phase }) → { a, b, k }
//   cellOf(i, cols, rows) → { u, v, w, h }: frame i’s cell in texture space
//   doorMood(seed) → { phase, turn, rate }: one door’s own moment and angle
//   portalRadius(lip) → the funnel radius that draws a lip `lip` across
//   rampAt(x, palette) → [r, g, b], linear; softPeak(rgb, ceiling) → [r, g, b]

export const PORTAL_BASE = '/portal-swirl-v2';
// the face reaches this many lip radii from its eye (the scalloped rim and its drops)
export const PORTAL_HALF = 1.42;
export const PORTAL_FRAMES = 64;
export const PORTAL_COLS = 8;
export const PORTAL_ROWS = 8;
export const PORTAL_FPS = 24;
// (public/portal-swirl-v2/swirl.json’s and tunnel.json’s flowTop; the tunnel tiles a domain 1 across)
export const PORTAL_FLOW_TOP = 0.08198577165603638;
export const TUNNEL_FLOW_TOP = 0.04009702801704407;
export const TUNNEL_DOMAIN = 1;
export const PORTAL_PEAK = 1.45;

// the atlas cell, in texels, each detail level loads (lib/detail.js’s levels)
export const PORTAL_LEVELS = Object.freeze({ low: 256, mid: 256, high: 512, ultra: 512 });
export const PORTAL_FLOW_LEVELS = Object.freeze({ low: 128, mid: 128, high: 256, ultra: 256 });

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const stop = (at, hex, linear, name) => Object.freeze({ at, hex, linear: Object.freeze(linear), name });

// The show’s portal, its colours as the source paints them: a deep void-emerald
// in the bubbles’ cavities, the swirl’s dark arm, the electric toxic green of
// its body, a neon chartreuse, the acid yellow-green of its veins and the hot
// core. Linear, as the shaders take them (each the sRGB hex, near enough).
export const PORTAL_SOURCE_PALETTE = Object.freeze([
  stop(0.0, '#032408', [0.001, 0.022, 0.003], 'cavity'),
  stop(0.26, '#0e7016', [0.006, 0.16, 0.009], 'arm'),
  stop(0.5, '#3dd614', [0.045, 0.62, 0.012], 'body'),
  stop(0.74, '#8afa1a', [0.28, 0.96, 0.018], 'chartreuse'),
  stop(0.9, '#dbff38', [0.72, 1.0, 0.055], 'vein'),
  stop(1.0, '#faffbd', [0.95, 1.0, 0.42], 'core'),
]);
// the blue door (the RV’s, and a blue portal where a caller asks for one): the same stops in blue
export const PORTAL_BLUE_PALETTE = Object.freeze([
  stop(0.0, '#020a24', [0.001, 0.003, 0.018], 'cavity'),
  stop(0.26, '#0a2a8a', [0.003, 0.023, 0.254], 'arm'),
  stop(0.5, '#1a6ae0', [0.01, 0.144, 0.745], 'body'),
  stop(0.74, '#3ad0ff', [0.042, 0.631, 1.0], 'chartreuse'),
  stop(0.9, '#a8f0ff', [0.392, 0.871, 1.0], 'vein'),
  stop(1.0, '#eaffff', [0.823, 1.0, 1.0], 'core'),
]);

// the sRGB hex a stop names, as linear light (for the palette’s test)
export const hexLinear = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));

const sizeOf = (table, level) => table[level] ?? table.high;
export function swirlUrls(level = 'high') {
  return { swirl: `${PORTAL_BASE}/swirl-${sizeOf(PORTAL_LEVELS, level)}.webp`, flow: `${PORTAL_BASE}/flow-${sizeOf(PORTAL_FLOW_LEVELS, level)}.webp` };
}
export function tunnelUrls(level = 'high') {
  return { tunnel: `${PORTAL_BASE}/tunnel-${sizeOf(PORTAL_LEVELS, level)}.webp`, flow: `${PORTAL_BASE}/tunnel-flow-${sizeOf(PORTAL_FLOW_LEVELS, level)}.webp` };
}

// The two frames either side of `t` seconds and how far between them: the
// shaders do the same sum (sw_frame), this is it for a test and for a caller
// that steps frames itself.
export function flipbookAt(t, { frames = PORTAL_FRAMES, rate = PORTAL_FPS, phase = 0 } = {}) {
  const f = t * rate + phase;
  const whole = Math.floor(f);
  const a = ((whole % frames) + frames) % frames;
  return { a, b: (a + 1) % frames, k: f - whole };
}

// Frame i’s cell in texture space, u right and v up (the atlas’s first row is
// its top: three flips an image as it uploads it, so v = 1 is the top).
export function cellOf(i, cols = PORTAL_COLS, rows = PORTAL_ROWS) {
  const c = i % cols;
  const r = Math.floor(i / cols);
  return { u: c / cols, v: 1 - (r + 1) / rows, w: 1 / cols, h: 1 / rows };
}

const fract = (x) => x - Math.floor(x);
// One door’s own moment in the loop, its turn and its pace, from its seed:
// two doors open side by side never boil in step. (The shaders read the same
// phase and turn from uSeed: fract(seed · φ) of the loop, seed · the golden angle.)
export function doorMood(seed = 0) {
  return {
    phase: fract(seed * 0.6180339) * PORTAL_FRAMES,
    turn: (seed * 2.39996) % (Math.PI * 2),
    rate: 0.92 + 0.16 * fract(seed * 0.7548777),
  };
}

// a funnel of this radius draws a lip `lip` across (the face reaches PORTAL_HALF lips)
export const portalRadius = (lip = 1) => lip * PORTAL_HALF;

const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const mix3 = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
// The ramp the shaders paint pigment through (sw_ramp): each stop eased into the next.
export function rampAt(x, palette = PORTAL_SOURCE_PALETTE) {
  let c = palette[0].linear;
  for (let i = 1; i < palette.length; i++) c = mix3(c, palette[i].linear, smooth(palette[i - 1].at, palette[i].at, x));
  return c;
}

// The shoulder every face and wall passes its light through (sw_peak): under
// the knee it is left alone; over it the brightest channel is eased toward
// `ceiling` and the others scaled with it, so the hue holds (a hot green stays
// green, never olive or cream) however the bloom and the film take it.
export const PEAK_KNEE = 0.85;
export function softPeak(rgb, ceiling = PORTAL_PEAK) {
  const peak = Math.max(...rgb);
  if (peak <= PEAK_KNEE) return rgb.slice();
  const span = ceiling - PEAK_KNEE;
  const eased = PEAK_KNEE + span * (1 - Math.exp(-(peak - PEAK_KNEE) / span));
  return rgb.map((v) => (v * eased) / peak);
}

// The light on a landing by day. The scene lights everything by the stars
// (../lighting.js's lightAt: the star nearest where you are), and on the
// ground under a day sky that light kept the star's colour as it is seen
// from space, so the crew, the people and the houses stood lavender under
// Middle-earth's blue sky and its white sun. Here each light takes the
// sky's own colours instead: the key the sun's, the fill the zenith's (the
// sky overhead, lighting what the sun doesn't), the ambient the sky's
// whole dome (its zenith and horizon together).
//
// Only the colour turns: each light keeps its brightness (its luma), so a
// landing is no brighter or darker for it, and the shade's colour that the
// house look takes from the ambient (lib/three/house's shadowFor) goes
// with the sky too. By `day`, the share of the day sky showing (0 by night,
// and in space: the stars' light as it was), and never all the way
// (DAYLIGHT.share), so a red star's landing is still a touch warm.
//
// daylit(light, sky, out) → out { key, fill, ambient } (linear [r, g, b])
//   light: lightAt's { key: { colour }, fill: { colour }, ambient };
//   sky: the foot scene's `sky` ({ day, colours: { zenith, horizon, sun },
//   each { r, g, b } or [r, g, b] }), or null; out: filled in and returned,
//   so a frame makes nothing new
//
// Pure: no three.js.

export const DAYLIGHT = {
  // how far toward the sky's colours each light turns, in full day
  share: 0.85,
};

const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toRgb = (c, out) => {
  out[0] = Array.isArray(c) ? c[0] : c.r;
  out[1] = Array.isArray(c) ? c[1] : c.g;
  out[2] = Array.isArray(c) ? c[2] : c.b;
  return out;
};

// `to`'s hue at `from`'s brightness, `k` of the way there
function turned(from, to, k, out) {
  const have = luma(to);
  const s = have > 1e-6 ? luma(from) / have : 0;
  for (let i = 0; i < 3; i++) out[i] = from[i] + (to[i] * s - from[i]) * k;
  return out;
}

const sun = [0, 0, 0];
const zenith = [0, 0, 0];
const dome = [0, 0, 0];

export function daylit(light, sky, out = { key: [0, 0, 0], fill: [0, 0, 0], ambient: [0, 0, 0] }) {
  const k = sky?.colours ? clamp01(sky.day ?? 0) * DAYLIGHT.share : 0;
  const c = sky?.colours;
  if (k > 0) {
    toRgb(c.sun, sun);
    toRgb(c.zenith, zenith);
    toRgb(c.horizon, dome);
    for (let i = 0; i < 3; i++) dome[i] = (dome[i] + zenith[i]) / 2;
  }
  turned(light.key.colour, sun, k, out.key);
  turned(light.fill.colour, zenith, k, out.fill);
  turned(light.ambient, dome, k, out.ambient);
  return out;
}

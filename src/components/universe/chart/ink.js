// The nav map's chart in the colours of the HUD round it. The chart was
// navigation's blue whatever it was drawn in, so in a Falcon's amber menu, a
// cruiser's green one or a world's skin it was a bright blue window on the
// wrong page. Now its ground is the menu's own dark (the dress's or the
// skin's background, held as dark as space), and its lines, its words and
// its glow are the menu's accent, quietened toward grey so the places' own
// colours are still what reads. With nothing to go by it's the house's blue.
// navmap.css says where the two colours come from (`--chart-accent`,
// `--chart-ground`); NavChart.jsx reads them, paint.js paints with this.
// Pure.
//
// parseColour(css) → [r, g, b] | null: '#rgb', '#rrggbb', 'rgb(…)' or
//   'rgba(…)' in either syntax (the alpha let go); null for anything else
// chartInk({ accent, ground }) → { top, foot, line, major, text, glow, lit }:
//   each 'r, g, b', for paint.js's rgba(); top and foot the ground's two
//   ends, line the grid, major a sector's edge and the horizon, text the
//   words on the plane, glow the plane's own light, lit the sector under the
//   focus. HOUSE_INK with neither readable.

export const HOUSE_INK = Object.freeze({ top: '4, 8, 23', foot: '1, 3, 10', line: '126, 196, 255', major: '168, 222, 255', text: '176, 220, 255', glow: '90, 140, 240', lit: '96, 170, 255' });

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
export function parseColour(css) {
  if (typeof css !== 'string') return null;
  const s = css.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(s);
  return fn ? [fn[1], fn[2], fn[3]].map((v) => clamp(Number(v))) : null;
}

const rgbOf = (s) => s.split(',').map(Number);
const mix = (a, b, k) => a.map((v, i) => clamp(v * k + b[i] * (1 - k)));
const str = (c) => c.join(', ');
// (how bright a colour reads, 0 to 1)
const light = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
// (a colour no brighter than `most`: scaled down whole, so it keeps its hue)
const atMost = (c, most) => {
  const l = light(c);
  return l > most ? c.map((v) => clamp((v * most) / l)) : c;
};
// (and at least `least`: toward white, for words on the dark)
const atLeast = (c, least) => {
  let out = c;
  for (let k = 0.15; light(out) < least && k <= 1.001; k += 0.15) out = mix([255, 255, 255], c, k);
  return out;
};

const GREY = [196, 204, 216]; // (the grey the accent is quietened toward)
const SPACE = [3, 5, 10]; // (the dark the ground is drawn into)

export function chartInk({ accent = null, ground = null } = {}) {
  const a = parseColour(accent);
  const g = parseColour(ground);
  if (!a && !g) return HOUSE_INK;
  const glowOf = a ?? [90, 140, 240];
  // the ground: the menu's own dark, half into space's, and never past a dim night whatever the skin
  const base = atMost(mix(g ?? [4, 8, 23], SPACE, 0.5), 0.045);
  const foot = atMost(mix(base, [0, 0, 0], 0.4), light(base));
  const line = a ? atLeast(mix(a, GREY, 0.55), 0.42) : rgbOf(HOUSE_INK.line);
  const major = a ? atLeast(mix(a, [236, 240, 246], 0.5), 0.6) : rgbOf(HOUSE_INK.major);
  const text = a ? atLeast(mix(a, [232, 236, 242], 0.45), 0.62) : rgbOf(HOUSE_INK.text);
  return { top: str(base), foot: str(foot), line: str(line), major: str(major), text: str(text), glow: str(atMost(glowOf, 0.7)), lit: str(a ? mix(a, GREY, 0.7) : rgbOf(HOUSE_INK.lit)) };
}

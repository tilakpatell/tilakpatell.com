// What a picture of a stern says of its engines, read off its pixels: pure,
// tested (engine-samples.test.mjs), shared by the stage that draws them
// (scripts/preview/engines.html) and the run that keeps the numbers
// (scripts/engine-shots.mjs). A picture is RGBA bytes as the canvas shows
// them (sRGB, after the film), `w` wide; a bell is a circle on it, its
// centre (cx, cy) and its radius r in pixels.
//
// luminance(px, i) → the pixel at byte i as relative luminance, 0…1 (the sRGB taken back to light)
// ring(px, w, h, cx, cy, r0, r1) → { mean, max, n } of the luminance between two radii
// profile(px, w, h, cx, cy, r) → { centre, mid, rim, lip, past, falls, flat, clipsPast }: the bell from its
//   throat to its lip. `falls`: the centre is brighter than the middle and the middle than the rim, by FALL at
//   least each; `flat`: the rim is within FLAT of the centre (a disc, no depth); `clipsPast`: a pixel past the
//   lip (1.05 to 1.5 radii) at WHITE or over
// bloomReach(bloomed, flat, w, h, cx, cy, r) → { px, bells }: how far past the lip the bloom still adds SEEN
//   or more of light, in pixels and in the bell's own widths (the same frame drawn with its bloom and without)
// clippedShare(px, mask) → the share of the masked pixels whose three channels are all at CLIP or over
// verdict(bell) → what reads as wrong of a measured bell, in words: [] when nothing does

export const FALL = 0.04; // the least a bell falls from its centre to its middle, and from there to its rim
export const FLAT = 0.1; // a rim within this of the centre is a flat disc
export const WHITE = 0.98; // luminance from which a pixel is white
export const SEEN = 0.02; // the least light the bloom adds that the eye still finds on black
export const CLIP = 250; // a channel's byte from which it is clipped
export const BLOOM_MOST = 1; // the bloom's reach past the lip, in the bell's own widths, at the most
export const HULL_CLIP_MOST = 0.02; // the share of a hull's pixels the sun may clip

const lin = (b) => {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const luminance = (px, i) => 0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2]);

export function ring(px, w, h, cx, cy, r0, r1) {
  let sum = 0;
  let max = 0;
  let n = 0;
  const x0 = Math.max(0, Math.floor(cx - r1));
  const x1 = Math.min(w - 1, Math.ceil(cx + r1));
  const y0 = Math.max(0, Math.floor(cy - r1));
  const y1 = Math.min(h - 1, Math.ceil(cy + r1));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < r0 || d > r1) continue;
      const l = luminance(px, (y * w + x) * 4);
      sum += l;
      if (l > max) max = l;
      n++;
    }
  return { mean: n ? sum / n : 0, max, n };
}

const round = (v, places = 3) => +v.toFixed(places);

export function profile(px, w, h, cx, cy, r) {
  // (a bell a few pixels across still gets a sample: never a ring thinner than a pixel)
  const band = Math.max(0.75, r * 0.08);
  const at = (k) => ring(px, w, h, cx, cy, Math.max(0, r * k - band), r * k + band);
  const centre = ring(px, w, h, cx, cy, 0, Math.max(1, r * 0.12)).mean;
  const mid = at(0.5).mean;
  const rim = at(0.88).mean;
  const lip = at(1).mean;
  const past = ring(px, w, h, cx, cy, r * 1.05, Math.max(r * 1.5, r + 2));
  return {
    centre: round(centre),
    mid: round(mid),
    rim: round(rim),
    lip: round(lip),
    past: round(past.mean),
    falls: centre - mid >= FALL && mid - rim >= FALL,
    flat: Math.abs(centre - rim) < FLAT,
    clipsPast: past.max >= WHITE,
  };
}

export function bloomReach(bloomed, flat, w, h, cx, cy, r) {
  // (per pixel, in light: what the bloom added)
  const added = (i) => Math.max(0, luminance(bloomed, i) - luminance(flat, i));
  let reach = 0;
  const most = Math.max(w, h);
  for (let d = 0; d < most; d += 1) {
    const r0 = r + d;
    let sum = 0;
    let n = 0;
    const steps = Math.max(16, Math.round(2 * Math.PI * r0));
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * 2 * Math.PI;
      const x = Math.round(cx + Math.cos(a) * r0 - 0.5);
      const y = Math.round(cy + Math.sin(a) * r0 - 0.5);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      sum += added((y * w + x) * 4);
      n++;
    }
    if (!n) break;
    if (sum / n >= SEEN) reach = d + 1;
    else if (d > reach + 3) break; // (three clear rings past the last lit one: it has ended)
  }
  return { px: reach, bells: round(reach / Math.max(2 * r, 1e-6), 2) };
}

export function clippedShare(px, mask) {
  let hull = 0;
  let clipped = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    hull++;
    if (px[i * 4] >= CLIP && px[i * 4 + 1] >= CLIP && px[i * 4 + 2] >= CLIP) clipped++;
  }
  return hull ? round(clipped / hull, 4) : 0;
}

export function verdict(bell) {
  const wrong = [];
  if (bell.px.r < 3) return ['too small on the screen to measure'];
  if (!bell.falls) wrong.push(bell.flat ? 'a flat disc: no falloff from throat to rim' : 'no steady falloff from throat to rim');
  if (bell.clipsPast) wrong.push('white past the lip');
  if (bell.bloom.bells > BLOOM_MOST) wrong.push(`bloom reaches ${bell.bloom.bells} bell widths past the lip`);
  if (bell.beside.light !== null && bell.fiftyMetres.light !== null && !(bell.beside.light > bell.fiftyMetres.light + 0.002)) wrong.push('the hull beside it is no brighter than 50 m off');
  if (bell.beside.light !== null && bell.beside.light < 0.002) wrong.push('the hull beside it takes no light from it');
  return wrong;
}

// Saturn's rings as the photoreal ring draws a ring (ringProfile.js's
// shape), from the strips scripts/ring-maps.mjs measured: the optical depth
// from Cassini's occultation of β Centauri (UVIS, a kilometre a sample), the
// particles' albedo solved from Voyager 2's lit scan through the same sums the
// ring is drawn with (ringLight.js), the dust where Saturn has it (the D and C
// rings, the Cassini division, the F ring) and Cassini's own hue. So Saturn's
// ring is lit as every ring is, its lit face, its unlit face and its backlit
// glow, and keeps every gap and ringlet the spacecraft saw. Pure.
//
// RING_SATURN: { inner, outer (km, the strips' span), albedoB (the B ring's
//   particles' albedo the scan is scaled to), voyager: { mu0, mu, cosPhase }
//   (Voyager 2's lit scan's geometry, near enough) }
// saturnDust(r) → the share of fine dust at r km from Saturn's middle
// saturnProfile({ colour, light, width }) → { seed, family: 'saturn', width,
//   tau, alpha, bright, dust, tint, hue (RGB a sample, its largest 1), mean }:
//   colour RGBA and light RGB, 8-bit, one row each, as ring-maps.mjs writes them

import { ringReflect } from './ringLight';

export const RING_SATURN = Object.freeze({
  inner: 74000,
  outer: 141000,
  albedoB: 0.6,
  voyager: Object.freeze({ mu0: 0.14, mu: 0.5, cosPhase: 0.5 }),
});

// (the D ring inside 74,490 km, the C ring to 92,000, the Cassini division 117,580 to 122,170, the F ring at 140,220)
const band = (r, a, b, soft) => Math.min(1, Math.max(0, (r - a + soft) / (2 * soft))) * Math.min(1, Math.max(0, (b - r + soft) / (2 * soft)));
export function saturnDust(r) {
  const D = 1 - Math.min(1, Math.max(0, (r - 74000) / 980));
  const C = band(r, 74490, 92000, 400);
  const division = band(r, 117580, 122170, 300);
  const F = Math.exp(-(((r - 140220) / 250) ** 2));
  return Math.min(0.95, 0.01 + 0.03 * band(r, 122170, 136780, 300) + 0.6 * D + 0.22 * C + 0.28 * division + 0.9 * F);
}

const toLinear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export function saturnProfile({ colour, light, width }) {
  const { inner, outer, voyager } = RING_SATURN;
  const tau = new Float32Array(width);
  const alpha = new Float32Array(width);
  const bright = new Float32Array(width);
  const dust = new Float32Array(width);
  const tint = new Float32Array(width);
  const hue = new Float32Array(width * 3);
  const raw = new Float32Array(width);
  const rOf = (i) => inner + ((i + 0.5) / width) * (outer - inner);
  for (let i = 0; i < width; i++) {
    const r = rOf(i);
    tau[i] = (light[i * 3 + 2] / 255) * 5;
    alpha[i] = 1 - Math.exp(-tau[i]);
    dust[i] = saturnDust(r);
    tint[i] = Math.min(1, tau[i]);
    // (what the sums give at Voyager's angles for particles that lose nothing; the scan over it is their albedo, to a scale)
    const white = ringReflect({ tau: tau[i], albedo: 1, dust: dust[i], mu0: voyager.mu0, mu: voyager.mu, cosPhase: voyager.cosPhase, lit: true });
    raw[i] = white > 1e-3 && tau[i] > 0.01 ? light[i * 3] / 255 / white : NaN;
    const lin = [0, 1, 2].map((c) => toLinear(colour[i * 4 + c]));
    const m = Math.max(...lin);
    for (let c = 0; c < 3; c++) hue[i * 3 + c] = m > 1e-4 ? lin[c] / m : 1;
  }
  // (scaled so the B ring's middle has Saturn's B ring's albedo)
  const mid = [];
  for (let i = 0; i < width; i++) if (rOf(i) > 100000 && rOf(i) < 115000 && Number.isFinite(raw[i])) mid.push(raw[i]);
  mid.sort((a, b) => a - b);
  const k = mid.length ? RING_SATURN.albedoB / mid[mid.length >> 1] : 1;
  let mean = 0;
  for (let i = 0; i < width; i++) {
    bright[i] = Number.isFinite(raw[i]) ? Math.min(0.95, Math.max(0.05, raw[i] * k)) : 0.3;
    mean += alpha[i];
  }
  return { seed: 0, family: 'saturn', width, tau, alpha, bright, dust, tint, hue, mean: mean / width };
}

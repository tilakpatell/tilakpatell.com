#!/usr/bin/env node
// Deterministic high-resolution native 2K PBR WebP texture baker for the
// Imperial II ventral capture bay (src/lib/three/destroyerFixtures.js).
//
// Outputs under public/textures/imperial/bay/:
//   bulkhead.{color,normal,arm}.webp        (2048x2048; color q=92, normal/arm lossless)
//   bulkhead.{color,normal,arm}.lo.webp     (1024x1024; color q=92, normal/arm lossless)
//   rib.{color,normal,arm}.webp             (2048x2048; color q=92, normal/arm lossless)
//   rib.{color,normal,arm}.lo.webp          (1024x1024; color q=92, normal/arm lossless)
//   light.{color,emissive}.webp             (1024x1024; q=92)
//   light.{color,emissive}.lo.webp          (512x512; q=92)
//   magfield.webp                           (1024x1024 RGBA; q=92)
//   magfield.lo.webp                        (512x512 RGBA; q=92)
//
// Usage: node scripts/bake-imperial-bay-textures.mjs

import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public/textures/imperial/bay');
mkdirSync(OUT_DIR, { recursive: true });

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
const toByte = (v) => clamp(Math.round(v * 255), 0, 255);
const wrapIdx = (i, s) => ((i % s) + s) % s;

// Fast deterministic periodic hash & value noise (seamless across [0, period)).
function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u, v, px, py, seed) {
  const x = u * px;
  const y = v * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ax = wrapIdx(x0, px);
  const bx = wrapIdx(x0 + 1, px);
  const ay = wrapIdx(y0, py);
  const by = wrapIdx(y0 + 1, py);
  const v00 = hash2(ax, ay, seed);
  const v10 = hash2(bx, ay, seed);
  const v01 = hash2(ax, by, seed);
  const v11 = hash2(bx, by, seed);
  return lerp(lerp(v00, v10, sx), lerp(v01, v11, sx), sy);
}

function fbmPeriodic(u, v, basePx, basePy, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePx;
  let py = basePy;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(u, v, px, py, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

// Separable periodic box blur (2 passes approximate Gaussian cleanly in O(N)).
function boxBlurPeriodic(src, size, radius) {
  const tmp = new Float32Array(size * size);
  const dst = new Float32Array(size * size);
  const w = radius * 2 + 1;
  const inv = 1 / w;
  for (let y = 0; y < size; y++) {
    const row = y * size;
    let acc = 0;
    for (let k = -radius; k <= radius; k++) acc += src[row + wrapIdx(k, size)];
    for (let x = 0; x < size; x++) {
      tmp[row + x] = acc * inv;
      acc += src[row + wrapIdx(x + radius + 1, size)] - src[row + wrapIdx(x - radius, size)];
    }
  }
  for (let x = 0; x < size; x++) {
    let acc = 0;
    for (let k = -radius; k <= radius; k++) acc += tmp[wrapIdx(k, size) * size + x];
    for (let y = 0; y < size; y++) {
      dst[y * size + x] = acc * inv;
      acc += tmp[wrapIdx(y + radius + 1, size) * size + x] - tmp[wrapIdx(y - radius, size) * size + x];
    }
  }
  return dst;
}

// Derive multi-radius crevice AO directly from the heightfield.
function computeCreviceAO(height, size, radii = [5, 18, 52], weights = [0.46, 0.34, 0.20]) {
  const blurs = radii.map((r) => boxBlurPeriodic(height, size, r));
  const ao = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    let occ = 0;
    const h = height[i];
    for (let k = 0; k < blurs.length; k++) {
      const diff = blurs[k][i] - h;
      if (diff > 0) occ += diff * weights[k];
    }
    ao[i] = clamp(1 - occ * 2.85, 0.24, 1.0);
  }
  return ao;
}

// Sobel OpenGL tangent-space normal map (+X right, +Y up, +Z out) with seamless wrap.
function computeNormalRGB(height, size, strength) {
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    const ym = wrapIdx(y - 1, size) * size;
    const y0 = y * size;
    const yp = wrapIdx(y + 1, size) * size;
    for (let x = 0; x < size; x++) {
      const xm = wrapIdx(x - 1, size);
      const xp = wrapIdx(x + 1, size);
      const tl = height[ym + xm];
      const t = height[ym + x];
      const tr = height[ym + xp];
      const l = height[y0 + xm];
      const r = height[y0 + xp];
      const bl = height[yp + xm];
      const b = height[yp + x];
      const br = height[yp + xp];
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      // Texture row 0 is top (V=1 in WebGL flipY=true), so positive +Y points UP (row-1).
      const dy = (tl + 2 * t + tr - (bl + 2 * b + br)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (y0 + x) * 3;
      rgb[idx] = toByte(nx * inv * 0.5 + 0.5);
      rgb[idx + 1] = toByte(ny * inv * 0.5 + 0.5);
      rgb[idx + 2] = toByte(nz * inv * 0.5 + 0.5);
    }
  }
  return rgb;
}

// Halve an RGB normal map cleanly while re-normalising every output vector to unit length.
function downsampleNormalRGB(src, size) {
  const half = size >> 1;
  const dst = new Uint8Array(half * half * 3);
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (let oy = 0; oy < 2; oy++) {
        for (let ox = 0; ox < 2; ox++) {
          const idx = ((y * 2 + oy) * size + (x * 2 + ox)) * 3;
          sx += src[idx] / 255 * 2 - 1;
          sy += src[idx + 1] / 255 * 2 - 1;
          sz += src[idx + 2] / 255 * 2 - 1;
        }
      }
      const len = Math.hypot(sx, sy, sz) || 1;
      const out = (y * half + x) * 3;
      dst[out] = toByte((sx / len) * 0.5 + 0.5);
      dst[out + 1] = toByte((sy / len) * 0.5 + 0.5);
      dst[out + 2] = toByte((sz / len) * 0.5 + 0.5);
    }
  }
  return dst;
}

// Clean box downsample for linear packed data maps (ARM).
function downsampleRGB(src, size) {
  const half = size >> 1;
  const dst = new Uint8Array(half * half * 3);
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let oy = 0; oy < 2; oy++) {
        for (let ox = 0; ox < 2; ox++) {
          const idx = ((y * 2 + oy) * size + (x * 2 + ox)) * 3;
          r += src[idx];
          g += src[idx + 1];
          b += src[idx + 2];
        }
      }
      const out = (y * half + x) * 3;
      dst[out] = Math.round(r * 0.25);
      dst[out + 1] = Math.round(g * 0.25);
      dst[out + 2] = Math.round(b * 0.25);
    }
  }
  return dst;
}

// Signed distance to a rounded rectangle centred at (0,0) with half-extents (hx, hy).
function sdRoundRect(px, py, hx, hy, r) {
  const qx = Math.abs(px) - hx + r;
  const qy = Math.abs(py) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Bolt dimple with chamfered washer ring.
function boltHeight(dx, dy, rOuter, rInner) {
  const d = Math.hypot(dx, dy);
  if (d > rOuter) return 0;
  if (d > rInner) return 0.14 * smooth(rOuter, rInner, d);
  return -0.22 * smooth(rInner, rInner * 0.35, d);
}

// ---------------------------------------------------------------------------
// 1. Imperial-II Durasteel Bulkhead Armor Plating (2048x2048 seamless)
// ---------------------------------------------------------------------------
function bakeBulkhead(size = 2048) {
  const height = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 3);
  const rough = new Float32Array(size * size);
  const metal = new Float32Array(size * size);

  const majorCols = 4;
  const majorRows = 4;

  // Precompute deterministic per-bay layout specs.
  const baySpecs = [];
  for (let by = 0; by < majorRows; by++) {
    for (let bx = 0; bx < majorCols; bx++) {
      const r0 = hash2(bx, by, 101);
      const r1 = hash2(bx, by, 202);
      const r2 = hash2(bx, by, 303);
      baySpecs.push({
        splitX: r0 < 0.33 ? 0.38 : r0 < 0.66 ? 0.62 : 0.5,
        splitY: r1 < 0.4 ? 0.42 : r1 < 0.8 ? 0.6 : 0.5,
        hasVent: (bx + by * 3) % 5 === 1,
        hasHatch: r2 > 0.48 && (bx + by * 3) % 5 !== 1,
        hasConduit: r1 > 0.68,
        darkBay: r0 > 0.82,
        tone: (r2 - 0.5) * 0.14,
      });
    }
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const byF = v * majorRows;
    const by = Math.floor(byF) % majorRows;
    const ly = byF - Math.floor(byF);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const bxF = u * majorCols;
      const bx = Math.floor(bxF) % majorCols;
      const lx = bxF - Math.floor(bxF);
      const idx = y * size + x;
      const spec = baySpecs[by * majorCols + bx];

      // Subtle directional brushed steel grain & multi-scale periodic grime noise.
      const grainX = fbmPeriodic(u, v, 32, 256, 3, 17);
      const grainY = fbmPeriodic(u, v, 256, 32, 2, 53);
      const macro = fbmPeriodic(u, v, 8, 8, 4, 311);
      const micro = fbmPeriodic(u, v, 64, 64, 3, 709);
      const streak = fbmPeriodic(u, v * 0.5, 48, 6, 4, 919);

      // Major structural bay expansion channel with beveled rim.
      const edgeX = Math.min(lx, 1 - lx);
      const edgeY = Math.min(ly, 1 - ly);
      const majorD = Math.min(edgeX, edgeY);
      const majorChannel = smooth(0.014, 0.032, majorD);
      const majorLip = smooth(0.032, 0.048, majorD) - smooth(0.056, 0.072, majorD);

      let h = 0.24 + 0.56 * majorChannel + 0.05 * majorLip;

      // Sub-plate staggered bevel grid inside each major bay.
      const rowShift = by % 2 === 0 ? 0.0 : 0.04;
      const sx = clamp(spec.splitX + rowShift, 0.3, 0.7);
      const sy = spec.splitY;
      const subDistX = Math.abs(lx - sx);
      const subDistY = Math.abs(ly - sy);
      const subChannel = smooth(0.006, 0.018, Math.min(subDistX, subDistY));
      h = lerp(h * 0.72, h, majorChannel < 0.99 ? 1.0 : subChannel);

      // Individual sub-plate height offset for crisp shadow catchers.
      const px = lx < sx ? 0 : 1;
      const py = ly < sy ? 0 : 1;
      const pRand = hash2(bx * 2 + px, by * 2 + py, 419);
      const plateStep = (pRand - 0.5) * 0.09;
      if (majorChannel > 0.5 && subChannel > 0.5) h += plateStep;

      // Optional recessed inspection hatch with chamfered corners and pull pocket.
      let hatchMask = 0;
      if (spec.hasHatch && lx > 0.14 && lx < 0.44 && ly > 0.14 && ly < 0.44) {
        const dH = sdRoundRect(lx - 0.29, ly - 0.29, 0.125, 0.115, 0.018);
        const rim = smooth(0.012, -0.004, dH);
        const groove = 1 - smooth(0.002, 0.011, Math.abs(dH));
        h -= 0.14 * groove;
        h += 0.07 * rim;
        hatchMask = rim;
        // Recessed latch handle slot.
        const dLatch = sdRoundRect(lx - 0.29, ly - 0.355, 0.045, 0.016, 0.005);
        if (dLatch < 0) h -= 0.20 * smooth(0.0, -0.006, dLatch);
      }

      // Optional horizontal exhaust louver grille bay.
      let ventMask = 0;
      if (spec.hasVent && lx > 0.56 && lx < 0.89 && ly > 0.12 && ly < 0.42) {
        const dV = sdRoundRect(lx - 0.725, ly - 0.27, 0.145, 0.125, 0.012);
        if (dV < 0.012) {
          const inner = smooth(0.004, -0.006, dV);
          const slatPhase = ((ly - 0.145) / 0.25) * 9.0;
          const slatFrac = slatPhase - Math.floor(slatPhase);
          const slatRamp = slatFrac < 0.65 ? slatFrac / 0.65 : 0.05;
          h = lerp(h, 0.10 + 0.34 * slatRamp, inner);
          ventMask = inner;
        }
      }

      // Optional recessed vertical service conduit channel.
      let conduitMask = 0;
      if (spec.hasConduit && lx > 0.78 && lx < 0.86 && ly > 0.52 && ly < 0.90) {
        const dC = sdRoundRect(lx - 0.82, ly - 0.71, 0.032, 0.175, 0.008);
        if (dC < 0.008) {
          const inner = smooth(0.004, -0.004, dC);
          const ridge = 0.5 + 0.5 * Math.sin(ly * Math.PI * 64);
          h = lerp(h, 0.22 + 0.18 * (1 - Math.abs(lx - 0.82) / 0.032) + 0.04 * ridge, inner);
          conduitMask = inner;
        }
      }

      // Recessed corner hex bolts & seam rivet lines.
      let boltMask = 0;
      const borderNearX = Math.min(Math.abs(lx - 0.068), Math.abs(lx - 0.932));
      const borderNearY = Math.min(Math.abs(ly - 0.068), Math.abs(ly - 0.932));
      if (majorChannel > 0.8) {
        if (borderNearX < 0.022 && ly > 0.09 && ly < 0.91) {
          const spacing = 0.135;
          const dy = ((ly - 0.09) % spacing) - spacing * 0.5;
          const bh = boltHeight(borderNearX, dy, 0.011, 0.0055);
          if (bh !== 0) {
            h += bh;
            boltMask = Math.max(boltMask, 1);
          }
        }
        if (borderNearY < 0.022 && lx > 0.09 && lx < 0.91) {
          const spacing = 0.135;
          const dx = ((lx - 0.09) % spacing) - spacing * 0.5;
          const bh = boltHeight(dx, borderNearY, 0.011, 0.0055);
          if (bh !== 0) {
            h += bh;
            boltMask = Math.max(boltMask, 1);
          }
        }
      }

      // Micro surface noise & brushed steel relief.
      h += (grainX - 0.5) * 0.018 + (grainY - 0.5) * 0.012 + (micro - 0.5) * 0.022;
      height[idx] = clamp(h, 0, 1);

      // Material shading: calibrated Imperial blue-grey durasteel (ESB/Rogue One look).
      const darkScale = spec.darkBay ? 0.72 : 1.0;
      const baseTone = (0.31 + spec.tone + (pRand - 0.5) * 0.07 + (macro - 0.5) * 0.06) * darkScale;
      let r = baseTone * 0.92;
      let g = baseTone * 0.98;
      let b = baseTone * 1.09;

      // Brushed directional steel modulation.
      const brush = (grainX - 0.5) * 0.045 + (grainY - 0.5) * 0.025;
      r += brush;
      g += brush;
      b += brush * 1.05;

      let ro = 0.48 + (macro - 0.5) * 0.14 + (grainX - 0.5) * 0.08 + (pRand - 0.5) * 0.09;
      let me = 0.34 + (pRand - 0.5) * 0.14;

      // Darken conduits & louver wells.
      if (ventMask > 0) {
        r = lerp(r, 0.10, ventMask * 0.78);
        g = lerp(g, 0.115, ventMask * 0.78);
        b = lerp(b, 0.135, ventMask * 0.78);
        ro = lerp(ro, 0.56, ventMask);
        me = lerp(me, 0.65, ventMask);
      }
      if (conduitMask > 0) {
        r = lerp(r, 0.14, conduitMask * 0.7);
        g = lerp(g, 0.155, conduitMask * 0.7);
        b = lerp(b, 0.18, conduitMask * 0.7);
        ro = lerp(ro, 0.42, conduitMask);
        me = lerp(me, 0.72, conduitMask);
      }
      if (hatchMask > 0) {
        r *= 0.94;
        g *= 0.95;
        b *= 0.97;
      }

      // Muted, heavily weathered Imperial caution stripe datum band along bottom major row.
      if (by === 3 && ly > 0.80 && ly < 0.875 && majorChannel > 0.85 && subChannel > 0.75) {
        const stripe = ((u * 24 + ly * 1.6) % 1) < 0.5;
        const paintWear = smooth(0.32, 0.74, micro * 0.65 + macro * 0.35);
        const mask = smooth(0.80, 0.806, ly) * smooth(0.875, 0.869, ly) * (1 - paintWear * 0.65);
        if (stripe) {
          r = lerp(r, 0.48, mask * 0.82);
          g = lerp(g, 0.37, mask * 0.82);
          b = lerp(b, 0.17, mask * 0.82);
        } else {
          r = lerp(r, 0.11, mask * 0.78);
          g = lerp(g, 0.12, mask * 0.78);
          b = lerp(b, 0.14, mask * 0.78);
        }
        ro = lerp(ro, 0.64, mask);
        me = lerp(me, 0.12, mask);
      }

      // Vertical exhaust soot & oil-drip streaks starting below horizontal seams & louvers.
      const seamDrip = Math.exp(-ly * 5.2) * (0.4 + 0.6 * streak);
      const streakMask = clamp((seamDrip * 0.72 + Math.max(0, streak - 0.58) * 1.1) * (1 - hatchMask * 0.25), 0, 0.78);
      if (streakMask > 0.01) {
        r = lerp(r, 0.085, streakMask * 0.58);
        g = lerp(g, 0.082, streakMask * 0.58);
        b = lerp(b, 0.088, streakMask * 0.58);
        ro = lerp(ro, 0.78, streakMask * 0.72);
        me = lerp(me, 0.14, streakMask * 0.65);
      }

      // Deep channel grime.
      const grime = 1 - Math.min(majorChannel, subChannel);
      if (grime > 0) {
        r = lerp(r, 0.075, grime * 0.76);
        g = lerp(g, 0.082, grime * 0.76);
        b = lerp(b, 0.095, grime * 0.76);
        ro = lerp(ro, 0.82, grime);
        me = lerp(me, 0.20, grime);
      }

      // Exposed bare-metal edge scuffs along raised bevel rims.
      const bevelEdge = clamp(Math.max(majorLip * 1.3, (1 - smooth(0.014, 0.032, Math.abs(Math.min(subDistX, subDistY) - 0.016))) * 0.55), 0, 1);
      const chipNoise = smooth(0.46, 0.78, micro * 0.6 + grainX * 0.4);
      const edgeWear = bevelEdge * chipNoise;
      if (edgeWear > 0.02) {
        r = lerp(r, 0.52, edgeWear * 0.72);
        g = lerp(g, 0.56, edgeWear * 0.72);
        b = lerp(b, 0.62, edgeWear * 0.72);
        ro = lerp(ro, 0.26, edgeWear * 0.85);
        me = lerp(me, 0.88, edgeWear * 0.85);
      }

      if (boltMask > 0) {
        r = lerp(r, 0.22, 0.42);
        g = lerp(g, 0.25, 0.42);
        b = lerp(b, 0.29, 0.42);
        ro = lerp(ro, 0.34, 0.6);
        me = lerp(me, 0.84, 0.7);
      }

      const o = idx * 3;
      color[o] = toByte(r);
      color[o + 1] = toByte(g);
      color[o + 2] = toByte(b);
      rough[idx] = clamp(ro, 0.24, 0.86);
      metal[idx] = clamp(me, 0.08, 0.94);
    }
  }

  const ao = computeCreviceAO(height, size, [5, 18, 52], [0.46, 0.34, 0.20]);
  const arm = new Uint8Array(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    arm[i * 3] = toByte(ao[i]);
    arm[i * 3 + 1] = toByte(rough[i]);
    arm[i * 3 + 2] = toByte(metal[i]);
  }
  const normal = computeNormalRGB(height, size, 6.2);
  return { size, color, normal, arm };
}

// ---------------------------------------------------------------------------
// 2. Riveted Structural Gantry Girder & Launch Rail Steel (2048x2048 seamless)
// ---------------------------------------------------------------------------
function bakeRib(size = 2048) {
  const height = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 3);
  const rough = new Float32Array(size * size);
  const metal = new Float32Array(size * size);

  const baysX = 4;
  const baysY = 4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const fy = (v * baysY) % 1;
    const iy = Math.floor(v * baysY);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fx = (u * baysX) % 1;
      const ix = Math.floor(u * baysX);
      const idx = y * size + x;

      const grain = fbmPeriodic(u, v, 24, 192, 3, 29);
      const micro = fbmPeriodic(u, v, 64, 64, 3, 457);
      const grimeNoise = fbmPeriodic(u, v, 12, 12, 4, 613);

      // Horizontal flanged girder bands + vertical stiffener ribs.
      const flangeTop = fx < 0.16 || fx > 0.84;
      const midRail = Math.abs(fx - 0.5) < 0.085;
      const crossWeb = fy < 0.13 || fy > 0.87;
      // Diagonal triangular stiffening gussets across the girder web.
      const diagA = Math.abs((fx - 0.5) - (fy - 0.5) * 0.72) < 0.055;
      const diagB = Math.abs((fx - 0.5) + (fy - 0.5) * 0.72) < 0.055;

      let h = 0.24;
      let zone = 'web';
      if (diagA || diagB) {
        h = 0.54;
        zone = 'gusset';
      }
      if (crossWeb) {
        h = Math.max(h, 0.70);
        zone = 'flange';
      }
      if (flangeTop) {
        h = 0.82;
        zone = 'rail';
      }
      if (midRail) {
        h = 0.76;
        zone = 'track';
      }

      // Machined groove down the hydraulic clamp guide track.
      if (Math.abs(fx - 0.5) < 0.026) {
        h = 0.34;
        zone = 'groove';
      }

      // Bundled service conduit cables running inside the recessed web flanking mid-rail.
      const c1 = Math.abs(fx - 0.28);
      const c2 = Math.abs(fx - 0.34);
      const c3 = Math.abs(fx - 0.68);
      let cableMask = 0;
      if (!crossWeb && (c1 < 0.024 || c2 < 0.022 || c3 < 0.024)) {
        const d = Math.min(c1 / 0.024, c2 / 0.022, c3 / 0.024);
        const cyl = Math.sqrt(Math.max(0, 1 - d * d));
        const ribBand = 0.04 * (Math.sin(fy * Math.PI * 36) > 0.65 ? 1 : 0);
        h = Math.max(h, 0.32 + 0.26 * cyl + ribBand);
        cableMask = 1;
      }

      // Heavy rivet lines along girder flanges & cross-webs.
      let rivet = 0;
      if (flangeTop) {
        const rx = Math.min(Math.abs(fx - 0.08), Math.abs(fx - 0.92));
        const ry = ((fy * 6) % 1) - 0.5;
        const bh = boltHeight(rx, ry * 0.16, 0.022, 0.011);
        if (bh !== 0) {
          h += bh * 1.15;
          rivet = 1;
        }
      }
      if (crossWeb && Math.abs(fx - 0.5) > 0.14 && Math.abs(fx - 0.5) < 0.36) {
        const ry = Math.min(Math.abs(fy - 0.065), Math.abs(fy - 0.935));
        const rx = ((fx * 8) % 1) - 0.5;
        const bh = boltHeight(rx * 0.125, ry, 0.018, 0.009);
        if (bh !== 0) {
          h += bh * 1.05;
          rivet = 1;
        }
      }

      // Crisp chamfer near flange edges.
      const bevelFade = (zone === 'rail' ? Math.min(Math.abs(fx - 0.16), Math.abs(fx - 0.84)) : 1) * 18;
      if (zone === 'rail' && bevelFade < 1) h -= (1 - bevelFade) * 0.10;

      h += (grain - 0.5) * 0.024 + (micro - 0.5) * 0.022;
      height[idx] = clamp(h, 0, 1);

      const cellVar = (hash2(ix, iy, 821) - 0.5) * 0.06;
      let r = 0.34 + cellVar;
      let g = 0.38 + cellVar;
      let b = 0.44 + cellVar;
      let ro = 0.44;
      let me = 0.58;

      if (zone === 'web') {
        r *= 0.62;
        g *= 0.64;
        b *= 0.68;
        ro = 0.66;
        me = 0.42;
      } else if (zone === 'gusset') {
        r *= 0.88;
        g *= 0.90;
        b *= 0.94;
        ro = 0.50;
        me = 0.56;
      } else if (zone === 'rail') {
        // Machined wear tracks along outer rail contact faces.
        const scrape = smooth(0.32, 0.78, grain) * 0.5 + 0.5;
        r = lerp(r, 0.56, 0.32 * scrape);
        g = lerp(g, 0.60, 0.32 * scrape);
        b = lerp(b, 0.66, 0.32 * scrape);
        ro = lerp(0.42, 0.24, scrape * 0.8);
        me = lerp(0.68, 0.90, scrape * 0.8);
      } else if (zone === 'track') {
        r = 0.46;
        g = 0.50;
        b = 0.56;
        ro = 0.28;
        me = 0.86;
      } else if (zone === 'groove') {
        r = 0.12;
        g = 0.13;
        b = 0.15;
        ro = 0.76;
        me = 0.35;
      }

      if (cableMask) {
        r = 0.14;
        g = 0.155;
        b = 0.18;
        ro = 0.52;
        me = 0.38;
      }

      // Corner carbon/grease grime.
      const dirt = smooth(0.45, 0.85, grimeNoise) * (zone === 'web' || zone === 'groove' ? 0.65 : 0.32);
      r = lerp(r, 0.08, dirt);
      g = lerp(g, 0.08, dirt);
      b = lerp(b, 0.09, dirt);
      ro = lerp(ro, 0.78, dirt);
      me = lerp(me, 0.18, dirt);

      if (rivet) {
        r = 0.48;
        g = 0.51;
        b = 0.56;
        ro = 0.32;
        me = 0.84;
      }

      const o = idx * 3;
      color[o] = toByte(r + (micro - 0.5) * 0.04);
      color[o + 1] = toByte(g + (micro - 0.5) * 0.04);
      color[o + 2] = toByte(b + (micro - 0.5) * 0.04);
      rough[idx] = clamp(ro + (micro - 0.5) * 0.06, 0.22, 0.86);
      metal[idx] = clamp(me, 0.14, 0.94);
    }
  }

  const ao = computeCreviceAO(height, size, [5, 16, 48], [0.48, 0.32, 0.20]);
  const arm = new Uint8Array(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    arm[i * 3] = toByte(ao[i]);
    arm[i * 3 + 1] = toByte(rough[i]);
    arm[i * 3 + 2] = toByte(metal[i]);
  }
  const normal = computeNormalRGB(height, size, 6.8);
  return { size, color, normal, arm };
}

// ---------------------------------------------------------------------------
// 3. Recessed Imperial Fluorescent Diffuser Grille (1024x1024 clamped)
// ---------------------------------------------------------------------------
function bakeLight(size = 1024) {
  const color = new Uint8Array(size * size * 3);
  const emissive = new Uint8Array(size * size * 3);
  const cols = 4;
  const rows = 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const fy = (v * rows) % 1;
    const ry = Math.floor(v * rows);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fx = (u * cols) % 1;
      const rx = Math.floor(u * cols);
      const o = (y * size + x) * 3;
      const brushed = fbmPeriodic(u, v, 64, 16, 2, 131);

      const outerBezel = u < 0.025 || u > 0.975 || v < 0.055 || v > 0.945;
      const mullion = fx < 0.055 || fx > 0.945 || fy < 0.085 || fy > 0.915;

      if (outerBezel || mullion) {
        const shade = outerBezel ? 0.14 : 0.18;
        const c = shade + (brushed - 0.5) * 0.03;
        color[o] = toByte(c * 0.94);
        color[o + 1] = toByte(c * 0.98);
        color[o + 2] = toByte(c * 1.06);
        emissive[o] = 0;
        emissive[o + 1] = 0;
        emissive[o + 2] = 0;
        continue;
      }

      // Normalize interior pod coordinates [0, 1].
      const px = (fx - 0.055) / 0.89;
      const py = (fy - 0.085) / 0.83;

      // Dark metallic pitched louver slats crossing each pod vertically/horizontally.
      const slats = 7;
      const slatPos = (px * slats) % 1;
      const isSlat = slatPos < 0.22;
      const crossRib = Math.abs(py - 0.5) < 0.03;

      if (isSlat || crossRib) {
        const edgeHighlight = !crossRib && slatPos > 0.17 ? 0.12 : 0.0;
        const c = 0.13 + edgeHighlight + (brushed - 0.5) * 0.025;
        color[o] = toByte(c * 0.90);
        color[o + 1] = toByte(c * 0.98);
        color[o + 2] = toByte(c * 1.12);
        // Very soft bounced rim light on the slat bevel closest to the glowing tubes.
        const bounce = edgeHighlight * 0.55;
        emissive[o] = toByte(bounce * 0.72);
        emissive[o + 1] = toByte(bounce * 0.88);
        emissive[o + 2] = toByte(bounce * 1.0);
        continue;
      }

      // Twin fluorescent tube luminance falloff with soft acrylic diffuser frost.
      const tubeA = Math.exp(-(((py - 0.27) / 0.22) ** 2));
      const tubeB = Math.exp(-(((py - 0.73) / 0.22) ** 2));
      const horizFalloff = 1 - 0.28 * ((px - 0.5) * 2) ** 2;
      const edgeAO = smooth(0.0, 0.14, slatPos - 0.22) * smooth(1.0, 0.88, slatPos);
      const podVar = 0.88 + 0.12 * hash2(rx, ry, 557);
      const lum = clamp((0.36 + 0.64 * Math.max(tubeA, tubeB)) * horizFalloff * (0.68 + 0.32 * edgeAO) * podVar, 0.18, 1.0);

      // Base color slightly muted cool-white diffuser; emissive drives the HDR 6800K bloom.
      color[o] = toByte(lum * 0.82);
      color[o + 1] = toByte(lum * 0.88);
      color[o + 2] = toByte(lum * 0.95);
      // Cool cyan tint toward diffuser edges for cinematic filmic realism.
      const tint = 1 - lum;
      emissive[o] = toByte(lum * lerp(0.95, 0.72, tint));
      emissive[o + 1] = toByte(lum * lerp(0.98, 0.90, tint));
      emissive[o + 2] = toByte(lum * 1.0);
    }
  }
  return { size, color, emissive };
}

// ---------------------------------------------------------------------------
// 4. Atmospheric Mag-Con Containment Field (1024x1024 RGBA)
// ---------------------------------------------------------------------------
function bakeMagField(size = 1024) {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o = (y * size + x) * 4;

      // Crisp perimeter containment barrier frame glowing strongest at the bay lips.
      const edgeD = Math.min(u, 1 - u, v, 1 - v);
      const frame = Math.exp(-edgeD * 18.0);
      const innerRim = Math.exp(-((edgeD - 0.048) ** 2) / 0.00045) * 0.6;

      // Delicate tiled hexagonal energy lattice across the containment plane.
      const s = 32.0;
      const gx = u * s;
      const gy = v * s * 1.1547;
      const hx = (gx % 1) - 0.5;
      const hy = (gy % 1) - 0.5;
      const hShift = ((gx + 0.5) % 1) - 0.5;
      const hShiftY = ((gy + 0.5) % 1) - 0.5;
      const d1 = Math.max(Math.abs(hx), Math.abs(hx) * 0.5 + Math.abs(hy) * 0.866);
      const d2 = Math.max(Math.abs(hShift), Math.abs(hShift) * 0.5 + Math.abs(hShiftY) * 0.866);
      const hexEdge = smooth(0.41, 0.495, Math.min(d1, d2));

      // Fine vertical scan shimmer & soft plasma clouds.
      const scan = 0.5 + 0.5 * Math.sin(v * Math.PI * 192);
      const shimmer = fbmPeriodic(u, v, 10, 10, 4, 991);
      const plasma = fbmPeriodic(u, v, 4, 24, 3, 271);

      const coreAlpha = 0.14 + 0.12 * shimmer + 0.06 * hexEdge + 0.045 * scan * plasma;
      const alpha = clamp(coreAlpha + frame * 0.72 + innerRim * 0.36, 0.08, 0.94);

      const glowMix = clamp(frame * 0.9 + innerRim * 0.5 + hexEdge * 0.35 + plasma * 0.25, 0, 1);
      const r = lerp(0.26, 0.78, glowMix);
      const g = lerp(0.70, 0.94, glowMix);
      const b = 1.0;

      rgba[o] = toByte(r);
      rgba[o + 1] = toByte(g);
      rgba[o + 2] = toByte(b);
      rgba[o + 3] = toByte(alpha);
    }
  }
  return { size, rgba };
}

async function saveRawWebp(name, data, width, height, channels, opts) {
  const file = join(OUT_DIR, name);
  await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
    raw: { width, height, channels },
  })
    .webp(opts)
    .toFile(file);
  const bytes = statSync(file).size;
  console.log(`wrote ${name.padEnd(28)} ${width}x${height}  ${channels === 4 ? 'RGBA' : 'RGB '}  ${opts.lossless ? 'lossless' : `q=${opts.quality}   `}  ${(bytes / 1024).toFixed(1).padStart(7)} KB  (${bytes} B)`);
  return { name, width, height, bytes };
}

async function main() {
  const manifest = [];
  console.log('Baking Imperial II ventral bay PBR WebP textures...');

  const bh = bakeBulkhead(2048);
  manifest.push(await saveRawWebp('bulkhead.color.webp', bh.color, 2048, 2048, 3, { quality: 92, effort: 4 }));
  manifest.push(await saveRawWebp('bulkhead.normal.webp', bh.normal, 2048, 2048, 3, { lossless: true, effort: 4 }));
  manifest.push(await saveRawWebp('bulkhead.arm.webp', bh.arm, 2048, 2048, 3, { lossless: true, effort: 4 }));

  const bhColorLo = await sharp(Buffer.from(bh.color.buffer), { raw: { width: 2048, height: 2048, channels: 3 } })
    .resize(1024, 1024, { kernel: sharp.kernel.lanczos3 })
    .raw()
    .toBuffer();
  manifest.push(await saveRawWebp('bulkhead.color.lo.webp', bhColorLo, 1024, 1024, 3, { quality: 92, effort: 4 }));
  manifest.push(await saveRawWebp('bulkhead.normal.lo.webp', downsampleNormalRGB(bh.normal, 2048), 1024, 1024, 3, { lossless: true, effort: 4 }));
  manifest.push(await saveRawWebp('bulkhead.arm.lo.webp', downsampleRGB(bh.arm, 2048), 1024, 1024, 3, { lossless: true, effort: 4 }));

  const rb = bakeRib(2048);
  manifest.push(await saveRawWebp('rib.color.webp', rb.color, 2048, 2048, 3, { quality: 92, effort: 4 }));
  manifest.push(await saveRawWebp('rib.normal.webp', rb.normal, 2048, 2048, 3, { lossless: true, effort: 4 }));
  manifest.push(await saveRawWebp('rib.arm.webp', rb.arm, 2048, 2048, 3, { lossless: true, effort: 4 }));

  const rbColorLo = await sharp(Buffer.from(rb.color.buffer), { raw: { width: 2048, height: 2048, channels: 3 } })
    .resize(1024, 1024, { kernel: sharp.kernel.lanczos3 })
    .raw()
    .toBuffer();
  manifest.push(await saveRawWebp('rib.color.lo.webp', rbColorLo, 1024, 1024, 3, { quality: 92, effort: 4 }));
  manifest.push(await saveRawWebp('rib.normal.lo.webp', downsampleNormalRGB(rb.normal, 2048), 1024, 1024, 3, { lossless: true, effort: 4 }));
  manifest.push(await saveRawWebp('rib.arm.lo.webp', downsampleRGB(rb.arm, 2048), 1024, 1024, 3, { lossless: true, effort: 4 }));

  const lt = bakeLight(1024);
  manifest.push(await saveRawWebp('light.color.webp', lt.color, 1024, 1024, 3, { quality: 92, effort: 4 }));
  manifest.push(await saveRawWebp('light.emissive.webp', lt.emissive, 1024, 1024, 3, { quality: 92, effort: 4 }));
  const ltColorLo = await sharp(Buffer.from(lt.color.buffer), { raw: { width: 1024, height: 1024, channels: 3 } })
    .resize(512, 512, { kernel: sharp.kernel.lanczos3 }).raw().toBuffer();
  const ltEmitLo = await sharp(Buffer.from(lt.emissive.buffer), { raw: { width: 1024, height: 1024, channels: 3 } })
    .resize(512, 512, { kernel: sharp.kernel.lanczos3 }).raw().toBuffer();
  manifest.push(await saveRawWebp('light.color.lo.webp', ltColorLo, 512, 512, 3, { quality: 92, effort: 4 }));
  manifest.push(await saveRawWebp('light.emissive.lo.webp', ltEmitLo, 512, 512, 3, { quality: 92, effort: 4 }));

  const mf = bakeMagField(1024);
  manifest.push(await saveRawWebp('magfield.webp', mf.rgba, 1024, 1024, 4, { quality: 92, effort: 4 }));
  const mfLo = await sharp(Buffer.from(mf.rgba.buffer), { raw: { width: 1024, height: 1024, channels: 4 } })
    .resize(512, 512, { kernel: sharp.kernel.lanczos3 }).raw().toBuffer();
  manifest.push(await saveRawWebp('magfield.lo.webp', mfLo, 512, 512, 4, { quality: 92, effort: 4 }));

  const totalBytes = manifest.reduce((acc, m) => acc + m.bytes, 0);
  console.log(`Done: ${manifest.length} files, ${(totalBytes / (1024 * 1024)).toFixed(2)} MB total.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

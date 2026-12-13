// A tiling plate set for a station’s hull, drawn from a height field: panels
// of many sizes split from the square, recessed seams between them, and on
// some panels a hatch, a run of louvres or a row of rivets. Pure: typed arrays
// in and out, no three and no canvas, so scripts/bake-station-plates.mjs (which
// writes the pictures) and the tests share it.
//
//   panelLayout({ n, seed, min })   → [{ x, y, w, h }]: the n × n square split into
//                                      panels no side under `min` texels, covering it once
//   plateFields({ n, panels, seed, worn, tone, hatches, louvres, rivets })
//                                    → { height, colour, normal, rough, ao, metal }:
//                                      Float32Arrays, n × n (colour and normal three a texel),
//                                      every one tiling (the seams meet across the edges)
//
// The normal is OpenGL’s (+y toward the top of the picture, as the ambientCG
// set it replaces had it); the occlusion is the seams’ and recesses’ (1 open).

export function rand(seed) {
  let s = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The square split again and again across its longer side, at a third to two
// thirds, until a piece is too small to split or chosen to stay whole.
export function panelLayout({ n = 1024, seed = 'plates', min = 64 } = {}) {
  const r = rand(seed);
  const out = [];
  const todo = [{ x: 0, y: 0, w: n, h: n, depth: 0 }];
  while (todo.length) {
    const p = todo.pop();
    const across = p.w >= p.h;
    const side = across ? p.w : p.h;
    const keep = side < min * 2 || (p.depth > 3 && r() < 0.12 + p.depth * 0.05);
    if (keep) {
      out.push({ x: p.x, y: p.y, w: p.w, h: p.h });
      continue;
    }
    // (on an 8-texel grid, so seams line up the way a real model’s do)
    const cut = Math.max(min, Math.min(side - min, Math.round((side * (0.33 + r() * 0.34)) / 8) * 8));
    const d = p.depth + 1;
    if (across) todo.push({ x: p.x, y: p.y, w: cut, h: p.h, depth: d }, { x: p.x + cut, y: p.y, w: p.w - cut, h: p.h, depth: d });
    else todo.push({ x: p.x, y: p.y, w: p.w, h: cut, depth: d }, { x: p.x, y: p.y + cut, w: p.w, h: p.h - cut, depth: d });
  }
  return out;
}

// value noise that tiles with period `cells` across n texels
function noiseField(n, cells, r) {
  const g = new Float32Array(cells * cells).map(() => r());
  const out = new Float32Array(n * n);
  const s = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) {
    const fy = (y / n) * cells;
    const y0 = Math.floor(fy);
    const ty = s(fy - y0);
    const ya = y0 % cells;
    const yb = (y0 + 1) % cells;
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * cells;
      const x0 = Math.floor(fx);
      const tx = s(fx - x0);
      const xa = x0 % cells;
      const xb = (x0 + 1) % cells;
      const a = g[ya * cells + xa] + (g[ya * cells + xb] - g[ya * cells + xa]) * tx;
      const b = g[yb * cells + xa] + (g[yb * cells + xb] - g[yb * cells + xa]) * tx;
      out[y * n + x] = a + (b - a) * ty;
    }
  }
  return out;
}

// a box blur of radius k, wrapping (twice: near a gaussian)
function blur(src, n, k) {
  let a = src;
  for (let pass = 0; pass < 2; pass++) {
    const h = new Float32Array(n * n);
    const v = new Float32Array(n * n);
    const span = k * 2 + 1;
    for (let y = 0; y < n; y++) {
      let sum = 0;
      for (let i = -k; i <= k; i++) sum += a[y * n + ((i + n) % n)];
      for (let x = 0; x < n; x++) {
        h[y * n + x] = sum / span;
        sum += a[y * n + ((x + k + 1) % n)] - a[y * n + ((x - k + n) % n)];
      }
    }
    for (let x = 0; x < n; x++) {
      let sum = 0;
      for (let i = -k; i <= k; i++) sum += h[((i + n) % n) * n + x];
      for (let y = 0; y < n; y++) {
        v[y * n + x] = sum / span;
        sum += h[((y + k + 1) % n) * n + x] - h[((y - k + n) % n) * n + x];
      }
    }
    a = v;
  }
  return a;
}

const SEAM = 1.6; // a seam’s half-width in texels at 1,024 (its floor)
const BEVEL = 1.8; // the panel’s edge rounding down into it

// how far below the panel a point `d` texels in from its edge sits: the seam’s
// floor, a bevel up out of it, the panel’s face
export function seamDepth(d, scale = 1) {
  const w = SEAM * scale;
  const b = BEVEL * scale;
  if (d <= w) return 1;
  if (d >= w + b) return 0;
  const t = (d - w) / b;
  return 1 - t * t * (3 - 2 * t);
}

export function plateFields({ n = 1024, panels, seed = 'plates', worn = 0.3, tone = 0.07, hatches = 0.2, louvres = 0.1, rivets = 0.3 } = {}) {
  const r = rand(`${seed}:fields`);
  const k = n / 1024; // (texel sizes are given at 1,024)
  const height = new Float32Array(n * n);
  const shade = new Float32Array(n * n).fill(1); // a panel’s own tone
  const gloss = new Float32Array(n * n).fill(0.5); // a panel’s own roughness
  const metal = new Float32Array(n * n).fill(1);
  const seam = new Float32Array(n * n); // how far into a seam or recess (for the dirt that gathers there)
  const SEAM_DEEP = 0.5;
  const dig = (x, y, depth, into = 1) => {
    const i = (((y % n) + n) % n) * n + (((x % n) + n) % n);
    height[i] -= depth;
    seam[i] = Math.max(seam[i], into);
  };
  for (const p of panels) {
    const lift = r() < 0.2 ? (r() < 0.5 ? 0.12 : -0.08) : 0;
    const t = 1 - tone + r() * tone * 2 - (r() < 0.08 ? tone * 1.5 : 0);
    const g = 0.36 + r() * 0.22 + (r() < 0.12 ? 0.18 : 0);
    const m = r() < 0.15 ? 0.6 : 1;
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        const d = Math.min(x - p.x, p.x + p.w - 1 - x, y - p.y, p.y + p.h - 1 - y) + 0.5;
        const s = seamDepth(d, k);
        const i = y * n + x;
        height[i] = lift * (1 - s) - SEAM_DEEP * s;
        seam[i] = s;
        shade[i] = t;
        gloss[i] = g;
        metal[i] = m;
      }
    // what a panel carries, if anything
    const roll = r();
    const inner = { x: p.x + 10 * k, y: p.y + 10 * k, w: p.w - 20 * k, h: p.h - 20 * k };
    if (roll < hatches && p.w > 60 * k && p.h > 60 * k) {
      // a hatch: an inset rectangle, a thin seam round it, a recessed grip at one end
      const hw = Math.round(inner.w * (0.45 + r() * 0.35));
      const hh = Math.round(inner.h * (0.45 + r() * 0.35));
      const hx = Math.round(inner.x + (inner.w - hw) / 2);
      const hy = Math.round(inner.y + (inner.h - hh) / 2);
      for (let y = hy; y < hy + hh; y++)
        for (let x = hx; x < hx + hw; x++) {
          const d = Math.min(x - hx, hx + hw - 1 - x, y - hy, hy + hh - 1 - y) + 0.5;
          const s = seamDepth(d, k * 0.6);
          if (s > 0) dig(x, y, 0.35 * s, s * 0.8);
        }
      const gw = Math.max(4, Math.round(hw * 0.22));
      const gx = hx + Math.round((hw - gw) / 2);
      const gy = hy + Math.round(hh * 0.12);
      for (let y = gy; y < gy + Math.max(3, Math.round(5 * k)); y++) for (let x = gx; x < gx + gw; x++) dig(x, y, 0.25, 0.6);
    } else if (roll < hatches + louvres && p.w > 40 * k && p.h > 40 * k && Math.max(p.w, p.h) < 200 * k) {
      // louvres: parallel slots across the panel, along its longer side
      const along = p.w >= p.h;
      const span = along ? inner.h : inner.w;
      const step = Math.max(4, Math.round(7 * k));
      for (let o = step; o < span - step / 2; o += step)
        for (let a = 0; a < (along ? inner.w : inner.h); a++)
          for (let w = 0; w < Math.max(2, Math.round(3 * k)); w++) {
            const x = along ? inner.x + a : inner.x + o + w;
            const y = along ? inner.y + o + w : inner.y + a;
            dig(x, y, 0.3 * (w === 0 ? 0.6 : 1), 0.7);
          }
    } else if (roll < hatches + louvres + rivets) {
      // rivets: small domes along two edges, a little in
      const step = Math.max(6, Math.round(12 * k));
      const inset = 6 * k;
      const rr = 1.7 * k;
      const dome = (cx, cy) => {
        for (let y = Math.floor(cy - rr - 1); y <= cy + rr + 1; y++)
          for (let x = Math.floor(cx - rr - 1); x <= cx + rr + 1; x++) {
            const q = Math.hypot(x - cx, y - cy) / rr;
            if (q < 1) {
              const i = (((y % n) + n) % n) * n + (((x % n) + n) % n);
              height[i] += 0.3 * Math.sqrt(1 - q * q);
            }
          }
      };
      for (let x = p.x + inset * 2; x < p.x + p.w - inset * 2; x += step) {
        dome(x, p.y + inset);
        dome(x, p.y + p.h - 1 - inset);
      }
    }
  }

  // wear: a broad mottle, fine grain, and on a worn set streaks running down
  const mottle = noiseField(n, 16, r);
  const fine = noiseField(n, 128, r);
  const streak = noiseField(n, 32, r);
  const cav = blur(height, n, Math.max(1, Math.round(4 * k)));
  const colour = new Float32Array(n * n * 3);
  const rough = new Float32Array(n * n);
  const ao = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      // (the streaks: a column’s noise stretched down the picture)
      const st = streak[((Math.floor(y / 8) * 8) % n) * n + x] * 0.5 + streak[i] * 0.5;
      const grime = worn * (0.35 * mottle[i] + 0.65 * Math.max(0, st - 0.45) * 2);
      // occlusion: how far below its blurred neighbourhood a texel sits (the seams’ and the recesses’ shut sky)
      const shut = Math.max(0, cav[i] - height[i]);
      ao[i] = Math.max(0.25, 1 - shut * 1.6 - seam[i] * 0.18);
      const base = shade[i] * (0.97 - grime * 0.1 + (fine[i] - 0.5) * 0.04) * (1 - seam[i] * 0.35);
      colour[i * 3] = base;
      colour[i * 3 + 1] = base;
      colour[i * 3 + 2] = base * 1.01;
      rough[i] = Math.min(0.95, gloss[i] + grime * 0.22 + (fine[i] - 0.5) * 0.08 + seam[i] * 0.25);
    }

  const normal = new Float32Array(n * n * 3);
  const S = 3.2; // (the field’s units against a texel: how steep a seam’s wall reads)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = (height[y * n + ((x + 1) % n)] - height[y * n + ((x - 1 + n) % n)]) / 2;
      const dy = (height[((y + 1) % n) * n + x] - height[((y - 1 + n) % n) * n + x]) / 2;
      // (+y toward the picture’s top: the row below is lower in v)
      const nx = -dx * S;
      const ny = dy * S;
      const l = Math.hypot(nx, ny, 1);
      normal[i * 3] = nx / l;
      normal[i * 3 + 1] = ny / l;
      normal[i * 3 + 2] = 1 / l;
    }
  return { height, colour, normal, rough, ao, metal };
}

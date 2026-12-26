// A planetary ring's structure across its width, from its seed alone, so each
// ringed world wears its own: how much it blocks (normal optical depth τ) at
// each radius, how bright its particles are, how much of it is fine dust and
// how dirty its ice is. Held to what Voyager and Cassini measured of Saturn,
// Uranus and Neptune (Esposito 2006, Colwell et al. 2009, Tiscareno et al.
// 2007): broad zones (a faint inner ring of plateaus, a dense irregular one, a
// cleared division with ringlets, an outer ring rung by density waves), gaps
// cleared and edges cut at a moon's Lindblad resonances, narrow dense
// ringlets, and dust where nothing holds it. Pure (no three.js), so it runs in
// Node; the ring's shader reads it as a strip (expanse/scene/ringPhoto.js).
//
// RING_PROFILE: { width (samples across: the finest feature, a density wave's
//   last crest or a ringlet's edge, a 4,096th of the span, gets four),
//   finest, families: { name: weight }, banding: { B, A: [with τ's grain, its own] }:
//   how far the particles' albedo wanders across the dense rings, as log-brightness gains }
// ringProfile(seed, { width, spread }) → Profile:
//   { seed, family, width, tau, alpha, bright, dust, tint (Float32Array each, one
//     sample a texel, inner edge first), moons: [{ at, mass }], gaps, ringlets,
//     waves: [{ at, L, cycles, amp }], zones (an icy ring's: [{ k: 'C' | 'B' | 'D' | 'A', a, b }])
//     in u (0 inner edge … 1 outer), mean (α over the span) }
//   seed: an unsigned 32-bit integer; spread: outer ÷ inner radius, where the
//   moons' resonances fall (1.8 if not given). `alpha` is 1 − e^−τ, the share a
//   ray straight through is stopped, which averages right when a texel or a mip
//   level holds many samples; `bright` the particles' single-scattering albedo;
//   `dust` the share of the light scattered by grains near a wavelength across
//   (forward-scattering: they glow with the sun behind); `tint` 0 grey … 1 tan.
//   A narrower `width` box-filters the same ring (a weaker card's strip)
// ringTauAt(profile, u) → τ there (nearest sample), for the CPU's own reads
// ringPack(profile) → Float32Array, RGBA a texel: alpha, bright, dust, tint

export const RING_PROFILE = Object.freeze({
  width: 16384,
  finest: 1 / 4096,
  families: Object.freeze({ icy: 0.6, ringlets: 0.25, dusty: 0.15 }),
  banding: Object.freeze({ B: [0.6, 0.9], A: [0.2, 0.35] }),
});

// mulberry32: a small seeded stream, the same in every browser
function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (e0, e1, x) => {
  const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
};

// value noise along the radius, its lattice from the seed: smooth between knots
function noise1(rnd, knots = 4096) {
  const v = new Float32Array(knots + 1);
  for (let i = 0; i <= knots; i++) v[i] = rnd() * 2 - 1;
  return (x) => {
    const f = ((x % knots) + knots) % knots;
    const i = Math.floor(f);
    let k = f - i;
    k = k * k * (3 - 2 * k);
    return v[i] + (v[i + 1] - v[i]) * k;
  };
}

// 1/f noise from `big` down to `small` (in u): each octave half the last's size, `fall` its weight
function fbm(rnd, big, small, fall = 0.62) {
  const octaves = [];
  for (let s = big, a = 1; s >= small; s /= 2, a *= fall) octaves.push({ s, a, n: noise1(rnd) });
  const norm = octaves.reduce((m, o) => m + o.a, 0);
  return (u) => {
    let t = 0;
    for (const o of octaves) t += o.a * o.n(u / o.s);
    return t / norm;
  };
}

// a band from a to b, its edges `soft` wide (u)
const edge = (u, at, soft) => smooth(at - soft / 2, at + soft / 2, u);
const band = (u, a, b, soft) => edge(u, a, soft) * (1 - edge(u, b, soft));

// The zones of a Saturn-like ring, inner to outer: C (faint, plateaus), B (dense,
// irregular), D the division (cleared, ringlets, a ramp), A (density waves, an
// Encke-like gap). Each τ, albedo, dust and tint is drawn about Saturn's own.
const ZONES = {
  C: { tau: [0.05, 0.16], bright: [0.2, 0.3], dust: [0.15, 0.3], tint: [0.1, 0.3], width: [0.12, 0.26] },
  B: { tau: [1.2, 3.5], bright: [0.55, 0.7], dust: [0.0, 0.03], tint: [0.75, 1], width: [0.24, 0.4] },
  D: { tau: [0.06, 0.18], bright: [0.25, 0.35], dust: [0.2, 0.4], tint: [0.15, 0.35], width: [0.03, 0.08] },
  A: { tau: [0.4, 0.9], bright: [0.45, 0.6], dust: [0.02, 0.06], tint: [0.55, 0.8], width: [0.18, 0.3] },
};

function layIcy(rnd, ctx) {
  const pick = (r) => lerp(r[0], r[1], rnd());
  const order = [];
  if (rnd() < 0.75) order.push('C');
  order.push('B');
  if (rnd() < 0.85) order.push('D');
  order.push('A');
  // (now and then a second dense ring outside the first, one a moon has not yet cleared)
  if (rnd() < 0.2) order.push('D', 'B');
  const zones = order.map((k) => ({ k, ...Object.fromEntries(Object.entries(ZONES[k]).map(([name, r]) => [name, pick(r)])) }));
  const end = rnd() < 0.6 ? 0.965 : 1; // (room outside for an F-like ringlet)
  const start = rnd() * 0.04;
  const total = zones.reduce((m, z) => m + z.width, 0);
  let at = start;
  for (const z of zones) {
    z.a = at;
    at += (z.width / total) * (end - start);
    z.b = at;
  }
  const span = ctx.spread - 1;
  const rOf = (u) => 1 + u * span; // (radius ÷ the inner edge's)
  const uOf = (r) => (r - 1) / span;
  // the moons outside it, whose resonances cut its edges, clear its gaps and raise its waves; the
  // first and heaviest where its 2:1 falls on the dense ring's outer edge, as Mimas holds the B ring's
  const dense = zones.find((z) => z.k === 'B');
  const moons = [{ at: uOf(rOf(dense.b) * Math.pow(2, 2 / 3)), mass: 1 }];
  const more = 1 + Math.floor(rnd() * 3);
  for (let i = 0; i < more; i++) moons.push({ at: 1.02 + rnd() * 0.6, mass: 0.2 + rnd() * 0.7 });
  return { zones, moons, end, rOf, uOf };
}

function buildIcy(rnd, ctx, out) {
  const { zones, moons, end, rOf, uOf } = layIcy(rnd, ctx);
  const { n, u, finest } = ctx;
  const grain = { B: fbm(rnd, 0.06, finest * 2), A: fbm(rnd, 0.05, finest * 4), C: fbm(rnd, 0.08, finest * 4) };
  // the particles' brightness across the dense rings: on the lit face a ring thicker than τ ≈ 1
  // is as bright as its particles, so Cassini's banded B ring is its albedo's doing, brightest
  // where it is densest (Cuzzi et al. 2009), down to its finest ringlets; the A ring's milder.
  // (from a stream of its own, so the rest of each seed's ring is as it was)
  const own = stream((ctx.seed ^ 0x9e3779b9) >>> 0);
  const albedo = { B: fbm(own, 0.03, finest * 2, 0.85), A: fbm(own, 0.03, finest * 2, 0.8) };
  const brightOf = (z, x) => {
    if (z.k === 'B') return Math.min(0.9, z.bright * Math.exp(RING_PROFILE.banding.B[0] * grain.B(x) + RING_PROFILE.banding.B[1] * albedo.B(x)));
    if (z.k === 'A') return Math.min(0.9, z.bright * Math.exp(RING_PROFILE.banding.A[0] * grain.A(x) + RING_PROFILE.banding.A[1] * albedo.A(x)));
    return z.bright;
  };
  const plateaus = [];
  const ringlets = [];
  const gaps = [];
  const waves = [];
  for (const z of zones) {
    const across = z.b - z.a;
    if (z.k === 'C') {
      const m = 3 + Math.floor(rnd() * 9);
      for (let i = 0; i < m; i++) {
        const w = lerp(0.0015, 0.007, rnd());
        const c = lerp(z.a + w, z.b - w, rnd());
        plateaus.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.25, 0.5, rnd()) });
      }
    }
    if (z.k === 'D') {
      const m = 1 + Math.floor(rnd() * 5);
      for (let i = 0; i < m; i++) {
        const w = lerp(0.0006, 0.003, rnd());
        const c = lerp(z.a + 0.1 * across, z.a + 0.7 * across, rnd());
        ringlets.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.4, 1.6, rnd()), dust: 0.05, bright: z.bright + 0.15 });
      }
    }
    if (z.k === 'A') {
      // an Encke-like gap a moonlet holds open, a dusty ringlet in it, and a Keeler-like one near the edge
      const w = lerp(0.003, 0.009, rnd());
      const c = lerp(z.a + 0.7 * across, z.a + 0.88 * across, rnd());
      gaps.push({ a: c - w / 2, b: c + w / 2, soft: finest * 2 });
      ringlets.push({ a: c - w * 0.08, b: c + w * 0.08, tau: lerp(0.05, 0.15, rnd()), dust: 0.9, bright: 0.4 });
      if (rnd() < 0.7) {
        const k = z.b - lerp(0.02, 0.06, rnd()) * across;
        gaps.push({ a: k - 0.0006, b: k + 0.0006, soft: finest });
      }
    }
  }
  // what Cassini resolved at its true widths (Colwell et al. 2009, by Saturn's span of some 62,000 km
  // from the C ring's inner edge to the A ring's outer, u 0.0016 a 100 km): the C ring's plateaus,
  // a hundred to a thousand km across and brighter than the ring between, its narrow dense ringlets
  // and the gaps they sit in; the Cassini division's own faint ringlets, so it is never a clean
  // black gap. (from the own stream: the rest of each seed's ring is as it was)
  const span = (km) => km / 62000;
  for (const z of zones) {
    const across = z.b - z.a;
    if (z.k === 'C') {
      for (let i = 0, m = 10 + Math.floor(own() * 14); i < m; i++) {
        const w = span(lerp(100, 1000, own() ** 1.5));
        const c = lerp(z.a + w, z.b - w, own());
        plateaus.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.15, 0.45, own()) });
      }
      for (let i = 0, m = 2 + Math.floor(own() * 4); i < m; i++) {
        const w = span(lerp(20, 100, own()));
        const c = lerp(z.a + 0.1 * across, z.b - 0.05 * across, own());
        const g = w * lerp(4, 10, own());
        gaps.push({ a: c - g / 2, b: c + g / 2, soft: finest });
        ringlets.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.6, 2, own()), dust: 0.1, bright: z.bright + 0.1 });
      }
    }
    if (z.k === 'D') {
      for (let i = 0, m = 3 + Math.floor(own() * 5); i < m; i++) {
        const w = span(lerp(30, 250, own()));
        const c = lerp(z.a + 0.05 * across, z.a + 0.75 * across, own());
        ringlets.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.08, 0.3, own()), dust: 0.15, bright: z.bright + 0.08 });
      }
    }
  }
  // the moons' inner Lindblad resonances, m:(m−1) at r = a ((m−1)/m)^(2/3): a strong one in a
  // dense zone clears a gap; the rest each raise a density wave that runs outward and dies
  for (const moon of moons) {
    const a = rOf(moon.at);
    for (let m = 2; m <= 40; m++) {
      const at = uOf(a * Math.pow((m - 1) / m, 2 / 3));
      if (at <= 0.002 || at >= end) continue;
      const z = zones.find((q) => at >= q.a && at < q.b);
      if (!z || z.k === 'C' || z.k === 'D') continue;
      const strength = moon.mass / Math.sqrt(m);
      if (moon !== moons[0] && strength > 0.45 && m < 5) {
        gaps.push({ a: at, b: at + lerp(0.002, 0.006, rnd()) * strength, soft: finest * 2 });
        continue;
      }
      if (strength < 0.12) continue;
      // L: how far it runs before it is damped; its cycles held so its last crest is resolved
      const L = lerp(0.003, 0.012, rnd()) * Math.min(1, strength * 1.5);
      const cycles = Math.min(L / (finest * 1.5), lerp(6, 22, rnd()));
      waves.push({ at, L, cycles, amp: Math.min(0.55, 0.25 + 0.4 * strength) * (z.k === 'B' ? 0.5 : 1) });
    }
  }
  // an F-like ringlet outside, narrow and dusty
  if (end < 1) {
    const c = lerp(end + 0.012, 0.99, rnd());
    const w = lerp(0.0008, 0.0025, rnd());
    ringlets.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.3, 1.0, rnd()), dust: 0.75, bright: 0.5 });
  }
  const softOf = zones.map((z, j) => (z.k === 'B' ? finest : lerp(0.002, 0.01, (j * 0.37) % 1)));
  for (let i = 0; i < n; i++) {
    const x = u[i];
    let tau = 0;
    let bright = 0.35;
    let dust = 0.95;
    let tint = 0.3;
    let wsum = 0;
    for (let j = 0; j < zones.length; j++) {
      const z = zones[j];
      // (the dense ring's outer edge sharp, held by its resonance; the rest softer)
      const w = band(x, z.a, z.b, softOf[j]);
      if (w <= 0) continue;
      let t = z.tau;
      if (z.k === 'B') t *= Math.exp(1.1 * grain.B(x)) * (0.75 + 0.5 * smooth(z.a, z.a + 0.3 * (z.b - z.a), x));
      if (z.k === 'A') t *= Math.exp(0.35 * grain.A(x)) * (0.85 + 0.25 * (x - z.a) / (z.b - z.a));
      if (z.k === 'C') t *= Math.exp(0.5 * grain.C(x));
      // (the division's ramp up into the ring outside it)
      if (z.k === 'D') t *= 1 + 3 * smooth(z.a + 0.7 * (z.b - z.a), z.b, x);
      tau += w * t;
      const k = w / (wsum + w);
      bright = lerp(bright, brightOf(z, x), k);
      dust = lerp(dust, z.dust, k);
      tint = lerp(tint, z.tint, k);
      wsum += w;
    }
    // (the faint dusty sheet everywhere, thicker inside, as Saturn's D ring)
    out.tau[i] = tau + 0.002 * (1 - smooth(0, 0.06, x)) + 0.0006;
    out.bright[i] = bright;
    out.dust[i] = dust;
    out.tint[i] = tint;
  }
  // (each feature over its own samples alone)
  const over = (a, b, fn) => {
    const i0 = Math.max(0, Math.floor(a * n) - 1);
    const i1 = Math.min(n - 1, Math.ceil(b * n) + 1);
    for (let i = i0; i <= i1; i++) fn(i, u[i]);
  };
  for (const p of plateaus) over(p.a - finest, p.b + finest, (i, x) => (out.tau[i] += band(x, p.a, p.b, finest * 2) * p.tau));
  for (const wv of waves) {
    over(wv.at, wv.at + wv.L * 1.6, (i, x) => {
      const k = Math.max(0, x - wv.at) / wv.L;
      // (nonlinear: crests sharp and troughs broad, the mean kept; the wavelength shortening outward)
      const shape = Math.pow((1 + Math.cos(Math.PI * wv.cycles * k * k)) / 2, 3) / 0.3125 - 1;
      const env = (1 - Math.exp(-6 * k)) * Math.exp(-2 * k ** 4);
      out.tau[i] *= Math.max(0.05, 1 + wv.amp * env * shape);
    });
  }
  for (const g of gaps) over(g.a - g.soft, g.b + g.soft, (i, x) => (out.tau[i] *= 1 - band(x, g.a, g.b, g.soft) * 0.995));
  for (const r of ringlets) {
    over(r.a - finest, r.b + finest, (i, x) => {
      const w = band(x, r.a, r.b, finest);
      out.tau[i] += w * r.tau;
      out.dust[i] = lerp(out.dust[i], r.dust, w);
      out.bright[i] = lerp(out.bright[i], r.bright, w);
    });
  }
  return { moons, gaps, ringlets, waves, zones: zones.map(({ k, a, b }) => ({ k, a, b })) };
}

// Uranus-like: narrow, dense, dark ringlets in a faint dusty sheet, the outermost broadest
function buildRinglets(rnd, ctx, out) {
  const { n, u, finest } = ctx;
  const m = 5 + Math.floor(rnd() * 9);
  const ringlets = [];
  for (let i = 0; i < m; i++) {
    const c = lerp(0.04, 0.9, (i + 0.2 + 0.6 * rnd()) / m);
    const w = lerp(0.0008, 0.006, rnd());
    ringlets.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.4, 2.5, rnd()) });
  }
  const c = lerp(0.93, 0.98, rnd());
  const w = lerp(0.008, 0.02, rnd());
  ringlets.push({ a: c - w / 2, b: c + w / 2, tau: lerp(1, 3, rnd()) });
  const sheet = fbm(rnd, 0.1, finest * 8);
  const dark = lerp(0.08, 0.2, rnd());
  for (let i = 0; i < n; i++) {
    const x = u[i];
    let tau = 0.002 * Math.exp(1.2 * sheet(x)) * band(x, 0.02, 0.97, 0.03);
    let k = 0;
    for (const r of ringlets) {
      const b = band(x, r.a, r.b, finest);
      tau += b * r.tau;
      k = Math.max(k, b);
    }
    out.tau[i] = tau + 1e-4;
    out.bright[i] = lerp(0.3, dark, k);
    out.dust[i] = lerp(0.9, 0.02, k);
    out.tint[i] = 0.1;
  }
  return { moons: [], gaps: [], ringlets, waves: [] };
}

// Jupiter- or Neptune-like: broad faint sheets of dust, a few denser narrow rings
function buildDusty(rnd, ctx, out) {
  const { n, u, finest } = ctx;
  const sheets = [];
  const k = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < k; i++) {
    const a = rnd() * 0.7;
    sheets.push({ a, b: Math.min(1, a + lerp(0.1, 0.5, rnd())), tau: lerp(0.004, 0.04, rnd()), soft: lerp(0.02, 0.1, rnd()) });
  }
  const narrow = [];
  const m = 1 + Math.floor(rnd() * 3);
  for (let i = 0; i < m; i++) {
    const c = lerp(0.3, 0.97, rnd());
    const w = lerp(0.001, 0.004, rnd());
    narrow.push({ a: c - w / 2, b: c + w / 2, tau: lerp(0.05, 0.3, rnd()) });
  }
  const grain = fbm(rnd, 0.08, finest * 8);
  for (let i = 0; i < n; i++) {
    const x = u[i];
    let tau = 0;
    for (const s of sheets) tau += band(x, s.a, s.b, s.soft) * s.tau;
    tau *= Math.exp(0.6 * grain(x));
    let kk = 0;
    for (const r of narrow) {
      const b = band(x, r.a, r.b, finest);
      tau += b * r.tau;
      kk = Math.max(kk, b);
    }
    out.tau[i] = tau + 1e-4;
    out.bright[i] = lerp(0.35, 0.25, kk);
    out.dust[i] = lerp(0.95, 0.5, kk);
    out.tint[i] = 0.5;
  }
  return { moons: [], gaps: [], ringlets: narrow, waves: [] };
}

const BUILD = { icy: buildIcy, ringlets: buildRinglets, dusty: buildDusty };
const SS = 2; // samples a texel, box-filtered as α (what blocks light averages; τ does not)

export function ringProfile(seed, { width = RING_PROFILE.width, spread = 1.8 } = {}) {
  const rnd = stream(seed);
  let roll = rnd();
  let family = 'icy';
  for (const [name, w] of Object.entries(RING_PROFILE.families)) {
    family = name;
    if ((roll -= w) < 0) break;
  }
  const n = width * SS;
  const u = new Float32Array(n);
  for (let i = 0; i < n; i++) u[i] = (i + 0.5) / n;
  const fine = { tau: new Float32Array(n), bright: new Float32Array(n), dust: new Float32Array(n), tint: new Float32Array(n) };
  // (the finest feature is held to the span, not to the strip: a narrower strip is the same ring box-filtered)
  const ctx = { n, u, finest: RING_PROFILE.finest, spread: Math.max(1.05, spread), seed: seed >>> 0 };
  const parts = BUILD[family](rnd, ctx, fine);
  const out = { seed: seed >>> 0, family, width, tau: new Float32Array(width), alpha: new Float32Array(width), bright: new Float32Array(width), dust: new Float32Array(width), tint: new Float32Array(width), ...parts, mean: 0 };
  let mean = 0;
  for (let i = 0; i < width; i++) {
    let a = 0;
    let b = 0;
    let d = 0;
    let t = 0;
    for (let s = 0; s < SS; s++) {
      const j = i * SS + s;
      const al = 1 - Math.exp(-fine.tau[j]);
      a += al;
      // (brightness, dust and tint weighted by what scatters: a gap's sample counts for little)
      b += fine.bright[j] * al;
      d += fine.dust[j] * al;
      t += fine.tint[j] * al;
    }
    const al = a / SS;
    out.alpha[i] = al;
    out.tau[i] = -Math.log(Math.max(1e-7, 1 - al));
    out.bright[i] = a > 0 ? b / a : fine.bright[i * SS];
    out.dust[i] = a > 0 ? d / a : fine.dust[i * SS];
    out.tint[i] = a > 0 ? t / a : fine.tint[i * SS];
    mean += al;
  }
  out.mean = mean / width;
  return out;
}

export function ringTauAt(profile, u) {
  if (!(u >= 0 && u < 1)) return 0;
  return profile.tau[Math.min(profile.width - 1, Math.floor(u * profile.width))];
}

export function ringPack(profile) {
  const { width } = profile;
  const data = new Float32Array(width * 4);
  for (let i = 0; i < width; i++) {
    data[i * 4] = profile.alpha[i];
    data[i * 4 + 1] = profile.bright[i];
    data[i * 4 + 2] = profile.dust[i];
    data[i * 4 + 3] = profile.tint[i];
  }
  return data;
}

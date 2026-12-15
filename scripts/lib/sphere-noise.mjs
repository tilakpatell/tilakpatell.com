// Smooth noise in three dimensions from a seed, for maps made on a sphere:
// sampled at a point of the sphere (or of the sphere stretched), it has no
// seam at the map's edge and no pinch at a pole. Gradient noise on a
// lattice (Perlin's improved noise, 2002: his fade curve and twelve edge
// gradients), with the lattice's order drawn from the seed.
//
//   seeded(name) → { random(), at(x, y, z) → about −1 to 1 }
//   fbm(noise, x, y, z, octaves) → octaves of it summed, each twice as fine and half as strong, about −1 to 1

export function seeded(name) {
  // (the seed: FNV-1a of the name; the stream: mulberry32)
  let h = 2166136261;
  for (const ch of String(name)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  let a = h >>> 0;
  const random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const perm = new Uint8Array(512);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (hash, x, y, z) => {
    const g = hash & 15;
    const u = g < 8 ? x : y;
    const v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return ((g & 1) === 0 ? u : -u) + ((g & 2) === 0 ? v : -v);
  };
  const at = (x, y, z) => {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const fz = Math.floor(z);
    const X = fx & 255;
    const Y = fy & 255;
    const Z = fz & 255;
    x -= fx;
    y -= fy;
    z -= fz;
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = perm[X] + Y;
    const AA = perm[A] + Z;
    const AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y;
    const BA = perm[B] + Z;
    const BB = perm[B + 1] + Z;
    const mix = (t, a0, b0) => a0 + t * (b0 - a0);
    return mix(
      w,
      mix(v, mix(u, grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z)), mix(u, grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z))),
      mix(v, mix(u, grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1)), mix(u, grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1))),
    );
  };
  return { random, at };
}

export function fbm(noise, x, y, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let top = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise.at(x, y, z);
    top += amp;
    x = x * 2 + 17.13;
    y = y * 2 + 5.71;
    z = z * 2 + 9.37;
    amp *= 0.5;
  }
  return sum / top;
}

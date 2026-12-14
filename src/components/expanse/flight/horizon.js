// The ground's own shade, baked in the terrain worker as each leaf is made:
// for every vertex, how much of the sun reaches it past the ground between
// it and the sun (the horizon toward the sun against the sun's height), and
// how much of the sky it sees (the horizon all round). A drift's lee side,
// a valley under a ridge and a crater's floor go dark from the land's own
// heights, kilometres of it, with no shadow map. The sun never moves while
// an authored planet is flown (the fifty's sun is fixed), so there a leaf's
// light is baked once, with it. A generated planet's sun turns with its day
// (./skyLook.js), so its leaf keeps the horizon itself instead: the land's
// height against the sky toward each of the two ways the sun is low in, its
// rising and its setting (`ways`), as an angle a byte (CODE), and the shader
// sets the sun's own height against it each frame (./flightShade.js). Nothing
// is baked again as the day turns.
//
// The horizon is read on every `every`th vertex (and the last), bilinearly
// between, from the planet's field (the same heights the leaf is made of),
// at distances
// growing by REACH.grow from REACH.first steps, so a fine leaf sees the
// drift beside it and the ridge a few hundred metres off, and a coarse one
// the range kilometres away. A skirt vertex takes its edge vertex's light.
// Pure: runs in Node and in ./terrain.worker.js.
//
//   sunSeen(tanSun, tanHorizon, soft) → 0…1: the sun over the horizon, soft at the edge
//   skyOpen(tans) → 0…1: the sky seen, 1 − the mean sine of the horizon all round
//   everyFor(n) → how sparsely the horizon is read on a leaf of n × n
//   leafLight({ leaf, n, heights, heightAt, sun, every }) → Uint8Array, two a vertex
//     (the sun's share, the sky's), in makeLeaf's order: the grid, then the skirt
//   leafLight({ …, ways: [[x, z], [x, z]] }) → Uint8Array, three a vertex (the horizon toward
//     each way as codeOf's byte, the sky's share): a sun that moves
//   codeOf(angle) → 0…255, angleOf(byte) → radians: the horizon's angle a byte (CODE)
//   seenFrom(sunEl, horizon, soft) → 0…1: the sun over a horizon, by their angles (the shader's line)

// the sun's horizon: the first sample `first` grid steps out, each next `grow` times further
export const REACH = { first: 1.5, grow: 1.75, sun: 9, sky: [3, 9], dirs: 6 };
// radians either side of the horizon over which the sun comes in (its disc, and the samples' own grain)
export const SOFT = 0.04;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// the horizon's angle a byte: from CODE.from radians (a drop: nothing in the way) over CODE.span,
// 0.36° a step, an eighth of SOFT
export const CODE = { from: -0.3, span: 1.6 };
export const codeOf = (angle) => Math.round(Math.min(1, Math.max(0, (angle - CODE.from) / CODE.span)) * 255);
export const angleOf = (byte) => CODE.from + (byte / 255) * CODE.span;
export const seenFrom = (sunEl, horizon, soft = SOFT) => smooth(-soft, soft, sunEl - horizon);

export const sunSeen = (tanSun, tanHorizon, soft = SOFT) => smooth(-soft, soft, Math.atan(tanSun) - Math.atan(tanHorizon));

export function skyOpen(tans) {
  if (!tans.length) return 1;
  let s = 0;
  for (const t of tans) s += t > 0 ? t / Math.sqrt(1 + t * t) : 0;
  return Math.min(1, Math.max(0, 1 - s / tans.length));
}

// the edge ring as makeLeaf walks it, for the skirt's order
export function ringOf(n) {
  const ring = [];
  for (let ix = 0; ix < n; ix++) ring.push([ix, 0]);
  for (let iz = 1; iz < n; iz++) ring.push([n - 1, iz]);
  for (let ix = n - 2; ix >= 0; ix--) ring.push([ix, n - 1]);
  for (let iz = n - 2; iz >= 1; iz--) ring.push([0, iz]);
  return ring;
}

// (every fourth vertex of High's 65-vertex grid, every second of the 33: about 10 ms a leaf
// in the worker either way, against 9 ms for the leaf itself; every second of the 65 was 50)
export const everyFor = (n) => (n >= 65 ? 4 : 2);

export function leafLight({ leaf, n, heights, heightAt, sun, ways = null, every = everyFor(n), contact = false }) {
  if (ways) return leafHorizons({ leaf, n, heights, heightAt, ways, every, contact });
  const step = leaf.size / (n - 1);
  const flat = Math.hypot(sun[0], sun[2]);
  const sx = flat > 1e-6 ? sun[0] / flat : 0, sz = flat > 1e-6 ? sun[2] / flat : 0;
  const tanSun = flat > 1e-6 ? sun[1] / flat : sun[1] >= 0 ? 1e6 : -1e6;
  // (the field everywhere, not the leaf's triangles inside it: two leaves that share an edge then
  // read the same ground from it and agree on its light exactly)
  const at = heightAt;
  const dirs = Array.from({ length: REACH.dirs }, (_, k) => [Math.cos((k * 2 * Math.PI) / REACH.dirs), Math.sin((k * 2 * Math.PI) / REACH.dirs)]);
  // the coarse points: every `every`th vertex, and the last
  const idx = [];
  for (let i = 0; i < n - 1; i += every) idx.push(i);
  idx.push(n - 1);
  const m = idx.length;
  const sunAt = new Float32Array(m * m), skyAt = new Float32Array(m * m);
  const tans = new Array(REACH.dirs);
  for (let b = 0; b < m; b++)
    for (let a = 0; a < m; a++) {
      const ix = idx[a], iz = idx[b];
      const x = leaf.x0 + ix * step, z = leaf.z0 + iz * step;
      const h0 = heights[iz * n + ix];
      let top = -Infinity;
      if (flat > 1e-6) {
        let d = REACH.first * step;
        for (let k = 0; k < REACH.sun; k++, d *= REACH.grow) top = Math.max(top, (at(x + sx * d, z + sz * d) - h0) / d);
      }
      sunAt[b * m + a] = sunSeen(tanSun, top);
      for (let k = 0; k < REACH.dirs; k++) {
        let t = -Infinity;
        for (const r of REACH.sky) t = Math.max(t, (at(x + dirs[k][0] * r * step, z + dirs[k][1] * r * step) - h0) / (r * step));
        tans[k] = t;
      }
      skyAt[b * m + a] = skyOpen(tans);
    }
  // where a vertex falls between the coarse points
  const cell = new Int32Array(n), frac = new Float32Array(n);
  for (let i = 0, a = 0; i < n; i++) {
    while (a < m - 2 && idx[a + 1] <= i) a++;
    cell[i] = a;
    frac[i] = (i - idx[a]) / (idx[a + 1] - idx[a]);
  }
  const ring = ringOf(n);
  const out = new Uint8Array((n * n + ring.length) * 2);
  const put = (v, ix, iz) => {
    const a = cell[ix], b = cell[iz], fu = frac[ix], fv = frac[iz];
    const lerp2 = (f) => (f[b * m + a] * (1 - fu) + f[b * m + a + 1] * fu) * (1 - fv) + (f[(b + 1) * m + a] * (1 - fu) + f[(b + 1) * m + a + 1] * fu) * fv;
    let direct = lerp2(sunAt), sky = lerp2(skyAt);
    // On generated ground a short contact pass uses heights the worker
    // already has. No sampling the procedural field again. Fade to the
    // shared horizon at the boundary so neighbouring leaves still agree.
    const pad = Math.min(ix, iz, n-1-ix, n-1-iz);
    if (contact && pad > 0) {
      const h = heights[v];
      // The opposing pairs cancel the local tangent plane. Concave
      // gullies lose skylight, while an open slope keeps its sky.
      const east = Math.max(0, heights[v-1]+heights[v+1]-2*h);
      const north = Math.max(0, heights[v-n]+heights[v+n]-2*h);
      const cavity = (east+north)/(2*step);
      const strength = Math.min(1,pad*.5);
      sky *= 1 - .36*strength*smooth(.014,.42,cavity);
      if (direct > .001 && flat > 1e-6) {
        let horizon = -Infinity;
        const count = Math.min(pad, 6);
        for (let j=1; j<=count; j++) {
          const x = ix+j*sx, z = iz+j*sz;
          const u = Math.min(n-2,Math.floor(x)), w = Math.min(n-2,Math.floor(z));
          const m = u+w*n, fx = x-u, fz = z-w;
          const first = heights[m]*(1-fx)+heights[m+1]*fx;
          const next = heights[m+n]*(1-fx)+heights[m+n+1]*fx;
          horizon = Math.max(horizon, (first+(next-first)*fz-h)/(step*j));
        }
        const visible = sunSeen(tanSun,horizon,SOFT*1.28);
        direct -= strength*Math.max(0,direct-visible);
      }
    }
    out[v * 2] = Math.round(direct * 255);
    out[v * 2 + 1] = Math.round(sky * 255);
  };
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) put(iz * n + ix, ix, iz);
  ring.forEach(([ix, iz], k) => {
    const top = iz * n + ix, v = n * n + k;
    out[v * 2] = out[top * 2];
    out[v * 2 + 1] = out[top * 2 + 1];
  });
  return out;
}

// the same, for a sun that moves: the horizon toward each way as an angle, the sky's share
function leafHorizons({ leaf, n, heights, heightAt, ways, every, contact }) {
  const step = leaf.size / (n - 1);
  const at = heightAt;
  const dirs = Array.from({ length: REACH.dirs }, (_, k) => [Math.cos((k * 2 * Math.PI) / REACH.dirs), Math.sin((k * 2 * Math.PI) / REACH.dirs)]);
  const idx = [];
  for (let i = 0; i < n - 1; i += every) idx.push(i);
  idx.push(n - 1);
  const m = idx.length;
  // (one way twice, a world that never turns: read once)
  const same = ways[0][0] === ways[1][0] && ways[0][1] === ways[1][1];
  const topAt = [new Float32Array(m * m), new Float32Array(m * m)], skyAt = new Float32Array(m * m);
  const tans = new Array(REACH.dirs);
  for (let b = 0; b < m; b++)
    for (let a = 0; a < m; a++) {
      const ix = idx[a], iz = idx[b];
      const x = leaf.x0 + ix * step, z = leaf.z0 + iz * step;
      const h0 = heights[iz * n + ix];
      for (let w = 0; w < 2; w++) {
        if (w && same) {
          topAt[1][b * m + a] = topAt[0][b * m + a];
          break;
        }
        const [sx, sz] = ways[w];
        let top = -Infinity;
        let d = REACH.first * step;
        for (let k = 0; k < REACH.sun; k++, d *= REACH.grow) top = Math.max(top, (at(x + sx * d, z + sz * d) - h0) / d);
        topAt[w][b * m + a] = Math.atan(top);
      }
      for (let k = 0; k < REACH.dirs; k++) {
        let t = -Infinity;
        for (const r of REACH.sky) t = Math.max(t, (at(x + dirs[k][0] * r * step, z + dirs[k][1] * r * step) - h0) / (r * step));
        tans[k] = t;
      }
      skyAt[b * m + a] = skyOpen(tans);
    }
  const cell = new Int32Array(n), frac = new Float32Array(n);
  for (let i = 0, a = 0; i < n; i++) {
    while (a < m - 2 && idx[a + 1] <= i) a++;
    cell[i] = a;
    frac[i] = (i - idx[a]) / (idx[a + 1] - idx[a]);
  }
  const ring = ringOf(n);
  const out = new Uint8Array((n * n + ring.length) * 3);
  const put = (v, ix, iz) => {
    const a = cell[ix], b = cell[iz], fu = frac[ix], fv = frac[iz];
    const lerp2 = (f) => (f[b * m + a] * (1 - fu) + f[b * m + a + 1] * fu) * (1 - fv) + (f[(b + 1) * m + a] * (1 - fu) + f[(b + 1) * m + a + 1] * fu) * fv;
    let sky = lerp2(skyAt);
    const pad = Math.min(ix, iz, n - 1 - ix, n - 1 - iz);
    const strength = contact && pad > 0 ? Math.min(1, pad * 0.5) : 0;
    const h = heights[v];
    if (strength) {
      // (the cavity's share of the sky, as the fixed sun's leaf has it)
      const east = Math.max(0, heights[v - 1] + heights[v + 1] - 2 * h);
      const north = Math.max(0, heights[v - n] + heights[v + n] - 2 * h);
      sky *= 1 - 0.36 * strength * smooth(0.014, 0.42, (east + north) / (2 * step));
    }
    for (let w = 0; w < 2; w++) {
      let top = lerp2(topAt[w]);
      if (strength) {
        // the near ground on the leaf's own heights, toward this way: the horizon no lower than it,
        // faded to the shared one at the leaf's edge so neighbours agree
        const [sx, sz] = ways[w];
        let near = -Infinity;
        const count = Math.min(pad, 6);
        for (let j = 1; j <= count; j++) {
          const x = ix + j * sx, z = iz + j * sz;
          const u = Math.min(n - 2, Math.max(0, Math.floor(x))), q = Math.min(n - 2, Math.max(0, Math.floor(z)));
          const k = u + q * n, fx = x - u, fz = z - q;
          const first = heights[k] * (1 - fx) + heights[k + 1] * fx;
          const next = heights[k + n] * (1 - fx) + heights[k + n + 1] * fx;
          near = Math.max(near, (first + (next - first) * fz - h) / (step * j));
        }
        top += strength * Math.max(0, Math.atan(near) - top);
      }
      out[v * 3 + w] = codeOf(top);
    }
    out[v * 3 + 2] = Math.round(sky * 255);
  };
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) put(iz * n + ix, ix, iz);
  ring.forEach(([ix, iz], k) => {
    const top = iz * n + ix, v = n * n + k;
    for (let c = 0; c < 3; c++) out[v * 3 + c] = out[top * 3 + c];
  });
  return out;
}

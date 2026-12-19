// The castle’s weathering as shader nodes, kept out of materials.js: what makes
// Scottish ashlar read as old stone and Highland slate as wet slate.
//
//   ashlarWeather(p, n, { noise, seed, wet }) → { tone: vec3 node (a multiplier on the stone’s colour),
//     streak: node 0…1 (rain-run dampness, to darken and wet) }
//     p: the world position; n: the world normal. World-space macro patches of warm sandstone,
//     cool grey, and lichen; crisp rain runs under every ledge and sill; the undersides in shade.
//   creviceShade(n) → node 0…1: how much a face is shut in (a fold of a buttress, an arris): the
//     world normal’s change across the pixel, a cheap curvature, and what faces down
//   slateTone(uv, { hash, seed }) → vec3 node: a cool blue-slate shift tile by tile and roof by roof
//   slateRough(base, uv, { hash, seed }) → node: the roughness broken up tile by tile (0.24…0.52 wet or dry by `base`)
//   shingleHeight(uv) → node (metres): each tile’s thick lip down its course and its edge, the relief the scan lacks

import { abs, float, floor, fract, fwidth, length, max, mix, smoothstep, vec2, vec3 } from 'three/tsl';

export function ashlarWeather(p, n, { noise, seed }) {
  // patches a few tens of metres across: sandstone warm here, granite grey there, lichen yellow-green on the old
  const broad = noise(p.mul(vec3(0.021, 0.034, 0.021)).add(vec3(5.3, 1.1, 8.7)), seed).mul(0.5).add(0.5);
  const warm = smoothstep(0.35, 0.7, broad);
  const lichen = smoothstep(0.62, 0.82, noise(p.mul(vec3(0.11, 0.2, 0.11)).add(vec3(11, 3, 2)), seed).mul(0.5).add(0.5)).mul(0.35);
  let tone = mix(vec3(0.86, 0.9, 0.97), vec3(1.07, 1.0, 0.88), warm);
  tone = mix(tone, vec3(0.8, 0.88, 0.62), lichen);
  // rain runs: thin vertical lines, each beginning under something (a sill or a ledge: where the stone
  // is level with a ledge’s height, a run starts), long, dark at the head and fading down the wall
  const cols = noise(vec3(p.x.add(p.z).mul(3.1), p.y.mul(0.045), p.z.sub(p.x).mul(2.3)), seed).mul(0.5).add(0.5);
  const thin = smoothstep(0.6, 0.78, cols);
  const length1 = noise(vec3(p.x.mul(0.7).add(p.z.mul(0.7)), p.y.mul(0.09), 4.2), seed).mul(0.5).add(0.5);
  const streak = thin.mul(smoothstep(0.25, 0.7, length1)).mul(float(1).sub(abs(n.y)));
  return { tone, streak };
}

// (the world normal’s change over a pixel is a curvature: sharp at an arris, a buttress’s fold, a string
// course’s lip, where the wall turns on itself and the sky does not reach; and what faces down is in shade)
export function creviceShade(n) {
  const turn = length(fwidth(n));
  const fold = smoothstep(0.02, 0.5, turn);
  const under = smoothstep(0.1, -0.7, n.y);
  return max(fold.mul(0.6), under.mul(0.55)).clamp(0, 0.8);
}

export function slateTone(uv, { hash, seed }) {
  const tiles = uv.mul(vec2(3.2, 5.5));
  const t = hash(vec3(floor(tiles), 6.1), seed);
  // (a roof’s own cast: the same slate quarry on one roof, a different run on the next, by its metre block)
  const roof = hash(vec3(floor(uv.mul(0.09)), 2.2), seed);
  const cool = mix(vec3(0.84, 0.93, 1.1), vec3(1.04, 1.0, 0.96), t.mul(0.7).add(roof.mul(0.3)));
  return cool;
}

export function slateRough(base, uv, { hash, seed }) {
  const tiles = uv.mul(vec2(3.2, 5.5));
  const t = hash(vec3(floor(tiles), 8.3), seed);
  // (a tile weathered dull, a tile still smooth and glinting)
  return base.add(t.sub(0.5).mul(0.26)).clamp(0.24, 0.52);
}

export function shingleHeight(uv) {
  const tiles = uv.mul(vec2(3.2, 5.5));
  const row = fract(tiles.y);
  const col = abs(fract(tiles.x.add(floor(tiles.y).mul(0.5))).sub(0.5));
  // the lip: a ramp up the course, dropping at its edge; a hair’s groove at the joint between tiles
  const px = fwidth(tiles.y).add(fwidth(tiles.x));
  const fade = smoothstep(0.7, 0.2, px);
  const lip = smoothstep(0.0, 0.85, row).mul(0.006).sub(smoothstep(0.9, 1.0, row).mul(0.004));
  const joint = smoothstep(0.46, 0.5, col).mul(0.003);
  return lip.sub(joint).mul(fade);
}

// The scan's packed ARM map (r: occlusion, g: roughness, b: metal) read triplanar by world position, `p` already in
// repeats of the scan: three reads weighted by how squarely the face looks along each axis
export function armTriplanar(tex, p, n) {
  const w = abs(n).pow(4);
  const k = w.div(w.x.add(w.y).add(w.z).max(1e-4));
  return tex.sample(p.zy).mul(k.x).add(tex.sample(p.xz).mul(k.y)).add(tex.sample(p.xy).mul(k.z));
}

// The grounds’ ground, drawn: one ground map over the whole of it (lib/three
// /groundmapNodes: its colours painted once from the baked land, land.js;
// its heights for the blades, the lake’s shallows and the house’s bounce),
// a cover map beside it (forest, moor, the worn ways, the strand: which
// photo scan a point wears), and two kinds of mesh over the field:
//
//   the far ground  one mesh out to the far hills (SKIRT), FAR_STEP metres a
//                   cell over the ground and coarser past it, always drawn;
//                   where a near cell is built its vertices sink out of the
//                   way (`near(rects)`), the cell’s border on the far
//                   ground’s own heights, so the two meet with no crack
//   a near cell     CELL metres square, NEAR_STEP a vertex, the field
//                   exactly inside it (cells.js builds three round you)
//
// The material is the house’s Lambert painted by the map, with the scans
// close up (the soils’ way, middleearth/road/soil.js: grass on the lawns,
// the needles under the forest, gravel on the ways and the strand, rock
// where it is steep, each at two sizes, fading with distance), snow lying
// on what is level when the winter comes (`snow`), darker in the rain.
//
//   CELL, FAR_STEP, NEAR_STEP
//   paintFor(land) → (x, z, out) → grass: the ground map’s paint (pure)
//   createGroundMaps(land, { tier, detail }) → { groundMap, coverMap, surfaceDetail, dispose }
//   createGroundMaterial({ house, groundMap, coverMap, surfaceDetail, tier, sink, after }) → { material, uniforms: { uSnow, uWet, uRects }, near(rects), dispose }
//   farGeometry(land, { tier }) → BufferGeometry
//   cellJob(land, i, j, { tier }) → a generator returning the cell’s BufferGeometry

import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { If, abs, cameraPosition, cameraViewMatrix, dFdx, dFdy, dot, float, length, mat2, mix, normalWorldGeometry, normalize, positionLocal, positionWorld, pow, select, sin, smoothstep, texture, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import groundDetailUrl from './textures/ground-detail.webp?url';
import { budget } from '../../../lib/device';
import { createGroundMap } from '../../../lib/three/groundmapNodes';
import { loadScan, scanOf } from '../../../lib/three/scansNodes';
import { onColor, onNormal, onPosition } from '../../../lib/three/hookNodes';
import { DROWNED, HALF, LAKE, SKIRT, noise2 } from './terrain';
import { PLAN } from './castle/plan';
import { createJaggedCliff } from './jaggedCliffNode';
import { createHighlands } from './highlands';

export const CELL = 200; // m
export const FAR_STEP = { low: 20, mid: 10, high: 10, ultra: 10 };
export const NEAR_STEP = { low: 4, mid: 2, high: 2, ultra: 1 };
const SINK = 40; // m a far vertex under a built cell drops

const C = (hex) => new THREE.Color(hex).toArray(); // linear
// (the lawns a Highland summer’s: lighter and a little yellower than they were, which read as a dark, even green in full sun)
const LAWN = [C(0x52692f), C(0x66813a), C(0x8aa452)];
const LAWN_DRY = C(0x9c9548); // (gone to straw)
const LAWN_WET = C(0x34522f); // (dark and a little blue)
const FOREST = C(0x2e2e1e);
const NEEDLES = C(0x4a3a26);
const HEATHER = [C(0x5a3c4c), C(0x7a5266)];
const BRACKEN = C(0x7a5a30);
const MOORGRASS = C(0x6a6640);
const ROCK = [C(0x51545b), C(0x918977)];
const SHINGLE = [C(0x756c61), C(0xa49c8d)];
// (the strand at the water and the bed under it a little lighter: at dusk the shore at your feet was a black band)
const WET = C(0x5a544a);
const SILT = C(0x443e32);
const DIRT = C(0x7c6a4c);
// the hills past the ground’s edge, where the map has no paint: heather and moor grass from a way off
const HILL = [C(0x5c4a50), C(0x66663e)];

const mixTo = (o, a, b, t) => {
  o[0] = a[0] + (b[0] - a[0]) * t;
  o[1] = a[1] + (b[1] - a[1]) * t;
  o[2] = a[2] + (b[2] - a[2]) * t;
};
const clamp01 = (x) => (x > 0 ? (x < 1 ? x : 1) : 0);

// Under the glasshouses' glass (castle/plan.js's glasshouses): 1 on the floor inside right to the walls (a blade
// at the gable came up through the floor), easing to 0 just outside them; and 1 under the benches down either side, where the floor is damp from the pots. (pure)
const GLASSHOUSES = PLAN.filter((p) => p.kind === 'glasshouse');
const BENCH_OFF = 3.25; // m off a glasshouse's middle line to its benches' (grounds/greenhouses.js's BENCH.off)
export function underGlass(x, z) {
  for (const g of GLASSHOUSES) {
    const c = Math.cos(g.turn ?? 0);
    const sn = Math.sin(g.turn ?? 0);
    const dx = x - g.at[0];
    const dz = z - g.at[1];
    const u = Math.abs(dx * c - dz * sn);
    const v = Math.abs(dx * sn + dz * c);
    const inside = clamp01((g.len / 2 + 0.3 - u) / 0.4) * clamp01((g.w / 2 + 0.3 - v) / 0.4);
    if (inside > 0) return { inside, damp: inside * clamp01(1 - Math.abs(v - BENCH_OFF) / 0.9) };
  }
  return null;
}
const FLOOR_GRAVEL = C(0x77695a);
const FLOOR_DAMP = C(0x4b4035);

// The ground’s colour at a point and how much grass stands there. The
// lawns three greens by a slow noise; the forest’s floor dark under the
// pines, brown with needles; the moor heather in its late purple with
// bracken and moor grass through it; rock grey where it is steep; the
// strand shingle, wet and dark at the water; the bed silt under the lake;
// the worn ways bare earth.
export function paintFor(land) {
  const cv = {};
  return (x, z, out) => {
    const h = land.heightAt(x, z);
    land.coverAt(x, z, cv);
    const n = noise2(x / 41, z / 41, 3) * 0.5 + noise2(x / 9, z / 9, 7) * 0.25;
    // the lawn
    // (the low lawns by the pitch and the greenhouses not the darkest of the three: the height leans it, the noise decides)
    const t = clamp01(0.5 + n * 1.3 + (h - 20) / 160);
    if (t < 0.5) mixTo(out, LAWN[0], LAWN[1], t * 2);
    else mixTo(out, LAWN[1], LAWN[2], (t - 0.5) * 2);
    // (and a lawn is not one green: drier patches gone to straw on the rises, wetter ones darker and bluer in the
    // hollows, by a noise some sixty metres across; and the turf along a worn way trodden thin and paler)
    const wet = noise2(x / 63, z / 63, 17) + (12 - h) / 90;
    // (accents, not the lawn's tone: a kept lawn by a castle is green, the straw only in the driest patches)
    if (wet > 0.12) mixTo(out, out, LAWN_WET, clamp01((wet - 0.12) * 3) * 0.6);
    else if (wet < -0.22) mixTo(out, out, LAWN_DRY, clamp01((-0.22 - wet) * 4) * 0.55);
    const trodden = land.pathAt(x, z);
    if (trodden < 5) mixTo(out, out, LAWN_DRY, clamp01((5 - trodden) / 4) * 0.35);
    let grass = 1;
    // the forest’s floor
    if (cv.forest > 0) {
      const floor = [0, 0, 0];
      mixTo(floor, FOREST, NEEDLES, clamp01(0.5 + n * 1.4));
      mixTo(out, out, floor, cv.forest);
      grass -= cv.forest * 0.75;
    }
    // the moor
    if (cv.moor > 0) {
      const m = [0, 0, 0];
      const k = noise2(x / 23, z / 23, 11);
      mixTo(m, HEATHER[0], HEATHER[1], clamp01(0.5 + k));
      if (k < -0.15) mixTo(m, m, BRACKEN, clamp01((-0.15 - k) * 3));
      if (k > 0.35) mixTo(m, m, MOORGRASS, clamp01((k - 0.35) * 3));
      mixTo(out, out, m, cv.moor);
      grass -= cv.moor * 0.35;
    }
    if (cv.rock > 0) {
      // Tilted beds remain visible on the far crags, beyond the scan’s reach.
      const seam = Math.sin(h * 0.54 + x * 0.024 - z * 0.041 + n * 1.6);
      const mineral = [0, 0, 0];
      mixTo(mineral, ROCK[0], ROCK[1], clamp01(0.48 + seam * 0.22 + n * 0.45));
      mixTo(out, out, mineral, cv.rock);
      grass -= cv.rock;
    }
    // the strand, the water’s edge and the bed
    if (h < 3.6) {
      const s = clamp01((3.6 - h) / 1.9) * clamp01(1 - land.shoreAt(x, z) / 34);
      const stones = [0, 0, 0];
      mixTo(stones, SHINGLE[0], SHINGLE[1], clamp01(0.48 + n * 1.25));
      mixTo(out, out, stones, s);
      grass -= s;
      if (h < 0.6) mixTo(out, out, WET, clamp01((0.6 - h) / 0.8));
      if (h < LAKE) mixTo(out, out, SILT, clamp01(-h / 3));
    }
    // under the glass: no grass, a floor of packed gravel, darker and damp under the benches
    const glass = underGlass(x, z);
    if (glass) {
      const floor = [0, 0, 0];
      mixTo(floor, FLOOR_GRAVEL, FLOOR_DAMP, glass.damp);
      mixTo(out, out, floor, glass.inside);
      grass -= glass.inside;
    }
    // the worn ways
    const d = land.pathAt(x, z);
    if (d < 1.2) {
      const worn = clamp01((1.2 - d) / 1.4) * (0.85 + noise2(x / 3, z / 3, 13) * 0.15);
      mixTo(out, out, DIRT, worn);
      grass -= worn;
    }
    return clamp01(grass);
  };
}

// the cover map’s texel: forest, moor, the ways, the strand (0…255 each)
function coverOf(land, x, z, cv) {
  land.coverAt(x, z, cv);
  const h = land.heightAt(x, z);
  const way = Math.max(clamp01((1.2 - land.pathAt(x, z)) / 1.4), underGlass(x, z)?.inside ?? 0);
  const strand = h < 2.5 ? clamp01((2.5 - h) / 2.2) : 0;
  return [cv.forest, cv.moor, Math.max(way, strand), cv.rock];
}

const AREA = { x0: -HALF, z0: -HALF, w: 2 * HALF, d: 2 * HALF };

export function createGroundMaps(land, { tier = 'high', detail = true } = {}) {
  const size = tier === 'low' ? 512 : 1024;
  const groundMap = createGroundMap({ area: { ...AREA }, size, heightSize: 512, paint: paintFor(land), height: (x, z) => land.heightAt(x, z) });
  const cs = 512;
  const px = new Uint8Array(cs * cs * 4);
  const cv = {};
  for (let j = 0; j < cs; j++) {
    const z = AREA.z0 + ((j + 0.5) / cs) * AREA.d;
    for (let i = 0; i < cs; i++) {
      const x = AREA.x0 + ((i + 0.5) / cs) * AREA.w;
      const c = coverOf(land, x, z, cv);
      const k = (j * cs + i) * 4;
      for (let q = 0; q < 4; q++) px[k + q] = Math.round(clamp01(c[q]) * 255);
    }
  }
  const coverMap = new THREE.DataTexture(px, cs, cs, THREE.RGBAFormat, THREE.UnsignedByteType);
  coverMap.wrapS = coverMap.wrapT = THREE.ClampToEdgeWrapping;
  coverMap.magFilter = THREE.LinearFilter;
  coverMap.minFilter = THREE.LinearFilter;
  coverMap.needsUpdate = true;
  // RGB holds the contrast of three CC0 Poly Haven scans at a two-metre scale:
  // Grass Ground, Dry River Pebbles (Amal Kumar, diffuse × occlusion), Rock Face.
  // One filtered texture supplies the near and far meshes on the lowest tier.
  const neutral = detail ? blank(128, 128, 128) : null;
  const surfaceDetail = neutral && texture(neutral);
  let detailMap;
  let disposed = false;
  if (surfaceDetail && typeof document !== 'undefined') {
    detailMap = new THREE.TextureLoader().load(groundDetailUrl, (loaded) => {
      if (!disposed) surfaceDetail.value = loaded;
    });
    detailMap.wrapS = detailMap.wrapT = THREE.RepeatWrapping;
    // the tier's anisotropy (16 on a desktop): the ground is seen at a slant
    detailMap.anisotropy = budget().aniso;
  }
  return {
    groundMap,
    coverMap,
    surfaceDetail,
    dispose() {
      disposed = true;
      groundMap.dispose();
      coverMap.dispose();
      neutral?.dispose();
      detailMap?.dispose();
    },
  };
}

const blank = (r, g, b) => {
  const t = new THREE.DataTexture(Uint8Array.from([r, g, b, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; // (nearest = unfilterable: no sampler for .grad())
  t.needsUpdate = true;
  return t;
};
const ROLES = { grass: 'grass', floor: 'needles', way: 'gravel', steep: 'rock' };
const NEAR = 26; // m: the scans whole to here
const FAR = 140; // m: gone by here
const TURN = mat2(0.8, -0.6, 0.6, 0.8);
const LUMA = vec3(0.2126, 0.7152, 0.0722);
const HUE = 0.3;
// How finely a scan is read where the ground runs away from the eye. The
// scans are detail over the ground map’s paint, gone by FAR metres, and at
// the site’s sixteen each read of one is sixteen: on the pitch, a level
// lawn seen along its length, that was two fifths of the frame (measured:
// 959 ms a frame at sixteen, 729 at four, 527 at one). Four on high; the
// sixteen stays on ultra.
export const SCAN_ANISO = { mid: 2, high: 4, ultra: 16 };

// `night` (a uniform node, 0…1, the grounds' windows' night): on low, which has no grade at the end of its chain,
// the ground takes the grade's moonlight itself (drained toward a cold blue-grey by the night), so a low lawn at
// midnight is not the green of noon under a dark sky. (Mid and up: the chain's grade does it, for everything.)
export function createGroundMaterial({ house = null, groundMap, coverMap, surfaceDetail, tier = 'high', sink = false, after = null, night = null }) {
  const raw = house ? house.material({ color: 0xffffff }) : new MeshLambertNodeMaterial({ color: 0xffffff });
  const m = raw;
  const uSnow = uniform(0);
  const uWet = uniform(0);
  const uCover = texture(coverMap);
  const rect = { x0: AREA.x0, z0: AREA.z0, w: AREA.w, d: AREA.d };
  const coverAt = (xz) => uCover.sample(xz.sub(vec2(rect.x0, rect.z0)).div(vec2(rect.w, rect.d)).clamp(0, 1));
  const nodes = { ...groundMap.uniforms, uCover, uSnow, uWet };

  // the far ground: under a built near cell, its vertices dropped out of the way
  const rects = uniformArray([new THREE.Vector4(1e9, 1e9, 1e9, 1e9), new THREE.Vector4(1e9, 1e9, 1e9, 1e9), new THREE.Vector4(1e9, 1e9, 1e9, 1e9), new THREE.Vector4(1e9, 1e9, 1e9, 1e9)], 'vec4');
  if (sink)
    onPosition(
      m,
      (p) => {
        let drop = float(0);
        for (let i = 0; i < 4; i++) {
          const r = rects.element(i);
          // (strictly inside: a vertex on the border keeps its height, so the cell meets it)
          const inside = p.x.greaterThan(r.x.add(0.01)).and(p.x.lessThan(r.z.sub(0.01))).and(p.z.greaterThan(r.y.add(0.01))).and(p.z.lessThan(r.w.sub(0.01)));
          drop = select(inside, float(SINK), drop);
        }
        return vec3(p.x, p.y.sub(drop), p.z);
      },
      'grounds:sink',
      { rects },
    );

  const scans = tier !== 'low';
  // (the crags' own look: stepped beds, vertical joints, rain streaks and moss; jaggedCliffNode.js)
  const crag = scans ? createJaggedCliff({ tier }) : null;
  const hills = scans ? createHighlands() : null;
  const trueFace = tier === 'high' || tier === 'ultra';
  const u = {};
  const aniso = SCAN_ANISO[tier] ?? 4;
  const softened = []; // [texture, the anisotropy it had]
  let gone = false;
  if (scans)
    for (const [key, role] of Object.entries(ROLES)) {
      u[key] = { map: texture(blank(146, 146, 146)), normal: texture(blank(128, 128, 255)), k: uniform(new THREE.Vector3(0.5, 0.573, 0)) };
      const row = scanOf(role);
      if (!row) continue;
      // (`after`: a promise the scans wait on, when the visit opens somewhere else first: the arrival's station)
      Promise.resolve(after).then(() => (gone ? null : loadScan(role))).then((got) => {
        if (!got || gone) return;
        // (the scans are the page’s, shared with every world: put back as they were on leaving)
        for (const t of [got.map, got.normalMap]) {
          if (!t || !(t.anisotropy > aniso)) continue;
          softened.push([t, t.anisotropy]);
          t.anisotropy = aniso;
          t.needsUpdate = true;
        }
        u[key].map.value = got.map;
        if (got.normalMap) u[key].normal.value = got.normalMap;
        u[key].k.value.set(1 / (row.metres ?? 2), Math.pow(row.mean ?? 0.8, 2.2), got.normalMap ? 1 : 0);
      });
      Object.assign(nodes, { [`${key}Map`]: u[key].map, [`${key}N`]: u[key].normal, [`${key}K`]: u[key].k });
    }
  const near = () => smoothstep(NEAR, FAR, length(positionWorld.sub(cameraPosition))).oneMinus();
  // (which way the ground faces, for which scan is read from which side and how steep it is. The cells' normals
  // are their vertices', averaged over a two-metre grid, so down a crag's face they still lean up toward the flat
  // above and below it, and the scan laid from above won there, drawn out down the face in streaks. On high and up
  // the face's own normal, from the position's change across the pixel (the slopes are taken anyway), steers the
  // reads; the light still takes the smooth one)
  const faceNormal = () => (trueFace ? normalize(dFdx(positionWorld).cross(dFdy(positionWorld))).abs() : normalize(normalWorldGeometry).abs());
  const steepOf = () => smoothstep(0.3, 0.55, faceNormal().y.oneMinus());
  // A point reads only the scans it wears. Every scan at every size on every
  // pixel was thirty reads a pixel and three fifths of the frame (measured:
  // docs/superpowers/evidence/hogwarts/README.md): a lawn a hundred metres
  // off read the cliff's rock six times to multiply by nought. So each read
  // but the lawn's, which nearly every point wears, sits behind the weight
  // it is mixed by, and since a read inside a branch has no neighbours to
  // take its mip level from, the slopes of the ground's position across the
  // screen are taken once, before any branch, and handed to each read in one
  // (`grad`). The lawn's own reads stay outside any branch and take theirs
  // from their neighbours, which is the cheaper read where there is a choice.
  const CUT = 0.004;
  const slopes = () => ({ dx: dFdx(positionWorld.xz).toVar(), dy: dFdy(positionWorld.xz).toVar(), px: dFdx(positionWorld).toVar(), py: dFdy(positionWorld).toVar() });
  const weights = () => {
    const w = pow(faceNormal(), vec3(4)).toVar();
    w.divAssign(w.x.add(w.y).add(w.z));
    return w;
  };
  // (a flat scan at its own size and, turned, at a third of it, multiplied: no tile repeats on a lawn; `s` a size over it all)
  // (`g`: the slopes, for a read inside a branch; none for one outside)
  const flat = (key, g = null, s = 1) => {
    const { map, k } = u[key];
    const xz = positionWorld.xz;
    const ka = k.x.mul(s);
    const kb = ka.mul(0.37);
    const a = (g ? map.sample(xz.mul(ka)).grad(g.dx.mul(ka), g.dy.mul(ka)) : map.sample(xz.mul(ka))).rgb;
    const b = (g ? map.sample(TURN.mul(xz).mul(kb)).grad(TURN.mul(g.dx).mul(kb), TURN.mul(g.dy).mul(kb)) : map.sample(TURN.mul(xz).mul(kb))).rgb;
    const c = mix(a, a.mul(b).div(k.y.max(0.05)), 0.5).div(k.y.max(0.05));
    return mix(vec3(dot(c, LUMA)), c, HUE);
  };
  // (the rock from three sides by the slope's facing; `s` a size and `shift` a slide of the point it is read at)
  const tri = (key, g, w, s = 1, shift = null) => {
    const { map, k } = u[key];
    const ks = k.x.mul(s);
    const q = (shift ? positionWorld.mul(s).add(shift) : positionWorld.mul(s)).mul(k.x);
    const gx = g.px.mul(ks);
    const gy = g.py.mul(ks);
    const c = map.sample(q.zy).grad(gx.zy, gy.zy).rgb.mul(w.x).add(map.sample(q.xz).grad(gx.xz, gy.xz).rgb.mul(w.y)).add(map.sample(q.xy).grad(gx.xy, gy.xy).rgb.mul(w.z)).div(k.y.max(0.05));
    return mix(vec3(dot(c, LUMA)), c, HUE);
  };

  onColor(
    m,
    (d) => {
      const xz = positionWorld.xz;
      const c = d.rgb.mul(groundMap.groundColour(xz)).toVar();
      // (past the map’s edge its last row of paint was drawn out over every hill behind it, in stripes; there the
      // hills take a moor’s colour of their own, heather below and moor grass above, in bands that follow the slope)
      const past = smoothstep(-30, 90, abs(xz.x).max(abs(xz.y)).sub(HALF));
      const band = sin(positionWorld.y.mul(0.045).add(xz.x.mul(0.011)).add(xz.y.mul(0.007))).mul(0.5).add(0.5);
      if (hills) {
        // (the far range: heather, slate crags, snow in the gullies, layered cool haze; highlands.js)
        If(past.greaterThan(0.004), () => {
          const look = hills.look(positionWorld, normalWorldGeometry, { camera: cameraPosition, snow: uSnow });
          c.assign(mix(c, d.rgb.mul(look), past));
        });
      } else c.assign(mix(c, d.rgb.mul(mix(vec3(...HILL[0]), vec3(...HILL[1]), band)), past));
      // (the map is painted from above: down a cliff its paint, a metre of it across, was drawn out over the whole
      // face in streaks, green and brown. Where the ground is steep the paint gives way to the rock's own tone,
      // and the rock's scan, read from three sides, carries the face)
      const cliff = smoothstep(0.42, 0.7, faceNormal().y.oneMinus());
      c.assign(mix(c, d.rgb.mul(mix(vec3(...ROCK[0]), vec3(...ROCK[1]), 0.45)), cliff.mul(0.85).mul(hills ? past.oneMinus() : float(1))));
      if (scans) {
        const cv = coverAt(xz).toVar();
        const g = slopes();
        const w = weights();
        const close = near().toVar();
        const rocky = steepOf().max(cv.w.mul(0.8)).toVar();
        const wooded = smoothstep(0.3, 0.8, cv.x).toVar();
        const worn = smoothstep(0.2, 0.7, cv.z).toVar();
        const detail = flat('grass').toVar();
        If(close.greaterThan(CUT), () => {
          If(wooded.greaterThan(CUT), () => {
            detail.assign(mix(detail, flat('floor', g), wooded));
          });
          If(worn.greaterThan(CUT), () => {
            detail.assign(mix(detail, flat('way', g), worn));
          });
          // (the rock at its own size and at a third of it turned, multiplied: no tile repeats on a cliff)
          If(rocky.greaterThan(CUT), () => {
            const rock = tri('steep', g, w).mul(tri('steep', g, w, 0.33, vec3(17.3, 5.1, 9.7))).mul(0.95);
            detail.assign(mix(detail, rock, rocky));
          });
        });
        c.mulAssign(mix(vec3(1), detail, close.mul(0.85)));
        // (a cliff seen from across the water: the rock’s scan at seven times its size, never faded,
        // and its strata, so a crag reads as rock at any distance and not as a grey slope)
        If(rocky.greaterThan(CUT), () => {
          const big = tri('steep', g, w, 0.14);
          const strata = sin(positionWorld.y.mul(0.85).add(big.x.mul(3))).mul(0.12).add(1);
          c.mulAssign(mix(vec3(1), big.mul(strata).mul(1.05), rocky.mul(0.85)));
          // (and the crag over it: ledges, joints, streaks, moss, the scree at the foot; the snow keeps its own)
          const r = crag.shade(positionWorld, normalize(normalWorldGeometry), { mask: rocky.mul(smoothstep(760, 240, length(positionWorld.sub(cameraPosition)))), keep: uSnow.mul(0.7), base: float(LAKE) });
          c.assign(mix(c, r.albedo.mul(d.rgb).mul(mix(float(1), dot(c, LUMA).mul(1.4).add(0.35), 0.35)), r.weight.mul(0.85)));
        });
        // (and the lawns the same way: the grass’s scan at five times its size, never faded, so a lawn
        // a hundred metres off is mown turf in patches and not a flat green)
        c.mulAssign(mix(vec3(1), flat('grass', null, 0.2), float(1).sub(rocky).mul(wooded.oneMinus()).mul(0.6)));
      }
      if (surfaceDetail) {
        const y = positionWorld.y;
        const strand = smoothstep(-3, -0.4, y).mul(smoothstep(1.2, 3.6, y).oneMinus());
        // A little of the height in the UV keeps steep rock from smearing vertically.
        const uv = xz.mul(0.46).add(vec2(y.mul(0.19), y.mul(0.32)));
        const detail = surfaceDetail.sample(uv).rgb.sub(0.5).toVar();
        const close = smoothstep(12, 100, length(positionWorld.sub(cameraPosition))).oneMinus();
        if (scans) {
          c.mulAssign(float(1).add(detail.g.mul(strand).mul(close).mul(1.45)));
        } else {
          const stone = smoothstep(0.12, 0.48, normalize(normalWorldGeometry).y.oneMinus());
          const grain = mix(mix(detail.r, detail.g, strand), detail.b, stone);
          c.mulAssign(float(1).add(grain.mul(close).mul(1.65)));
        }
      }
      // the wet: darker; the snow: lying on what is level and above the water, thin where it is steep
      c.mulAssign(mix(float(1), float(0.78), uWet));
      const level = smoothstep(0.72, 0.9, normalize(normalWorldGeometry).y);
      const dry = smoothstep(0.2, 0.9, positionWorld.y);
      const drift = smoothstep(-0.4, 0.5, groundMap.groundGrass(xz).add(level).sub(0.6));
      const snowed = mix(c, vec3(0.82, 0.85, 0.9), uSnow.mul(level).mul(dry).mul(drift.mul(0.5).add(0.5)));
      if (scans || !night) return snowed;
      // (softer than the grade's: in the material's linear colour the same drain reads a teal, not a grey-blue)
      return mix(snowed, vec3(0.74, 0.8, 0.95).mul(dot(snowed, vec3(0.2126, 0.7152, 0.0722))), night.mul(0.6));
    },
    'grounds:soil',
    nodes,
  );
  if (scans)
    onNormal(
      m,
      (normal) => {
        const xz = positionWorld.xz;
        const cv = coverAt(xz).toVar();
        const g = slopes();
        const close = near().toVar();
        const steep = steepOf().toVar();
        const n = normalize(normalWorldGeometry).toVar();
        const bent = vec3(0).toVar(); // (what the scans add to the normal, in the view's frame)
        // the lawns’, the forest floor’s and the ways’ relief on what is level, close up
        const k = close.mul(close).mul(steep.oneMinus()).mul(0.5).mul(uSnow.oneMinus()).toVar();
        const unpacked = (texel, key) => texel.xyz.mul(2).sub(1).mul(u[key].k.z);
        const t = unpacked(u.grass.normal.sample(xz.mul(u.grass.k.x)), 'grass').toVar();
        If(k.greaterThan(CUT), () => {
          const read = (key) => unpacked(u[key].normal.sample(xz.mul(u[key].k.x)).grad(g.dx.mul(u[key].k.x), g.dy.mul(u[key].k.x)), key);
          const wooded = smoothstep(0.3, 0.8, cv.x);
          const worn = smoothstep(0.2, 0.7, cv.z);
          If(wooded.greaterThan(CUT), () => {
            t.assign(mix(t, read('floor'), wooded));
          });
          If(worn.greaterThan(CUT), () => {
            t.assign(mix(t, read('way'), worn));
          });
        });
        bent.addAssign(cameraViewMatrix.mul(vec4(t.x.mul(k), 0, t.y.mul(k), 0)).xyz);
        // the rock’s relief on what is steep, triplanar (Ben Golus’s whiteout blend), near at its own
        // size and, never faded, at seven times it, so a cliff takes the light as broken rock
        const rocky = steep.max(cv.w.mul(0.8)).mul(uSnow.mul(0.6).oneMinus()).toVar();
        If(rocky.greaterThan(CUT), () => {
          const w = weights();
          const udn = (size, s) => {
            const ks = u.steep.k.x.mul(size);
            const q = positionWorld.mul(ks);
            const gx = g.px.mul(ks);
            const gy = g.py.mul(ks);
            const unpack = (at, ax, ay) => u.steep.normal.sample(at).grad(ax, ay).xyz.mul(2).sub(1).mul(u.steep.k.z);
            const tx = unpack(q.zy, gx.zy, gy.zy);
            const ty = unpack(q.xz, gx.xz, gy.xz);
            const tz = unpack(q.xy, gx.xy, gy.xy);
            return normalize(vec3(tx.xy.mul(s).add(n.zy), n.x).zyx.mul(w.x).add(vec3(ty.xy.mul(s).add(n.xz), n.y).xzy.mul(w.y)).add(vec3(tz.xy.mul(s).add(n.xy), n.z).mul(w.z)));
          };
          // (each less the slope’s own normal: with no relief a read gives that back, so past the scans’ reach the near one is nought and is not read)
          const rockN = udn(0.14, float(0.7)).sub(n).toVar();
          If(close.greaterThan(CUT), () => {
            rockN.addAssign(udn(1, close.mul(0.9)).sub(n));
          });
          bent.addAssign(cameraViewMatrix.mul(vec4(rockN.mul(rocky), 0)).xyz);
          const r = crag.shade(positionWorld, n, { mask: rocky.mul(smoothstep(700, 220, length(positionWorld.sub(cameraPosition)))), keep: uSnow.mul(0.7), base: float(LAKE) });
          bent.addAssign(cameraViewMatrix.mul(vec4(r.normal.sub(n).mul(2.2), 0)).xyz);
        });
        return normalize(normal.add(bent));
      },
      'grounds:relief',
      nodes,
    );
  void positionLocal;
  return {
    material: m,
    uniforms: { uSnow, uWet },
    // the near cells’ rects [x0, z0, x1, z1], up to four
    near(list) {
      for (let i = 0; i < 4; i++) {
        const r = list[i];
        rects.array[i].set(...(r ?? [1e9, 1e9, 1e9, 1e9]));
      }
    },
    dispose() {
      gone = true;
      crag?.dispose();
      for (const [t, was] of softened.splice(0)) {
        t.anisotropy = was;
        t.needsUpdate = true;
      }
      m.dispose();
    },
  };
}

// the far ground’s grid lines along an axis: FAR_STEP apart over the ground,
// coarser out to the skirt, every line a cell’s border falls on among them
function farLines(step, crestStep) {
  // Most of the skirt lies below the skyline. Spend the extra samples on the
  // outer 200 metres where the height field rises into the Highland range.
  const skirt = [];
  for (let v = SKIRT; v > HALF; v -= v > SKIRT - 200 ? crestStep : 100) skirt.push(v);
  const out = skirt.map((v) => -v);
  for (let v = -HALF; v <= HALF + 1e-6; v += step) out.push(Math.round(v * 1000) / 1000);
  return out.concat(skirt.reverse());
}

export function farGeometry(land, { tier = 'high' } = {}) {
  const lines = farLines(FAR_STEP[tier] ?? 10, tier === 'low' ? 25 : 20);
  const n = lines.length;
  const pos = new Float32Array(n * n * 3);
  const middle = (n - 1) / 2;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3;
      // Even spacing round each square ring keeps its corners as detailed as
      // its middle. On the playable grid the rings have the original spacing.
      const ring = Math.max(Math.abs(i - middle), Math.abs(j - middle));
      const gap = ring ? lines[middle + ring] / ring : 0;
      const x = (i - middle) * gap;
      const z = (j - middle) * gap;
      pos[k] = x;
      pos[k + 1] = land.heightAt(x, z);
      pos[k + 2] = z;
    }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  // (on low, a cell of the grid with all of it deep under the water is left out: the water hides it)
  const drowned = tier === 'low' ? (a) => {
    const b = a + 3, c = a + n * 3, d = c + 3;
    return underAll(land,
      Math.min(pos[a], pos[b], pos[c], pos[d]), Math.min(pos[a + 2], pos[b + 2], pos[c + 2], pos[d + 2]),
      Math.max(pos[a], pos[b], pos[c], pos[d]), Math.max(pos[a + 2], pos[b + 2], pos[c + 2], pos[d + 2]));
  } : () => false;
  let q = 0;
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      if (drowned(a * 3)) continue;
      idx[q++] = a;
      idx[q++] = a + n;
      idx[q++] = a + 1;
      idx[q++] = a + 1;
      idx[q++] = a + n;
      idx[q++] = a + n + 1;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(q < idx.length ? idx.slice(0, q) : idx, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// whether the land over a rectangle lies DROWNED metres under the water or
// deeper everywhere in it, read every 5 m (the land’s own samples are 4 m
// apart, and the water’s depth is read off a map of them)
const DEEP = LAKE - DROWNED;
export function underAll(land, x0, z0, x1, z1) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / 5));
  const nz = Math.max(1, Math.ceil((z1 - z0) / 5));
  for (let b = 0; b <= nz; b++)
    for (let a = 0; a <= nx; a++) if (land.heightAt(x0 + ((x1 - x0) * a) / nx, z0 + ((z1 - z0) * b) / nz) >= DEEP) return false;
  return true;
}

// A near cell: (i, j) of the ground’s CELL-metre cells from its north-west
// corner, NEAR_STEP a vertex, the field exactly inside it and its border on
// the far ground’s own heights (read between that grid’s vertices), so the
// two meet with no crack where the far ground sinks under it.
export function cellRect(i, j) {
  const x0 = -HALF + i * CELL;
  const z0 = -HALF + j * CELL;
  return [x0, z0, x0 + CELL, z0 + CELL];
}

export function* cellJob(land, i, j, { tier = 'high', exact = null } = {}) {
  const step = NEAR_STEP[tier] ?? 2;
  const far = FAR_STEP[tier] ?? 10;
  const [x0, z0] = cellRect(i, j);
  const n = Math.round(CELL / step) + 1;
  const pos = new Float32Array(n * n * 3);
  const field = exact ?? land.heightAt;
  // (the border between the far grid’s vertices, as that mesh draws it)
  const border = (x, z, alongX) => {
    if (alongX) {
      const a = Math.floor((x - x0) / far) * far + x0;
      const t = (x - a) / far;
      return land.heightAt(a, z) * (1 - t) + land.heightAt(a + far, z) * t;
    }
    const a = Math.floor((z - z0) / far) * far + z0;
    const t = (z - a) / far;
    return land.heightAt(x, a) * (1 - t) + land.heightAt(x, a + far) * t;
  };
  for (let b = 0; b < n; b++) {
    const z = z0 + b * step;
    for (let a = 0; a < n; a++) {
      const x = x0 + a * step;
      const k = (b * n + a) * 3;
      pos[k] = x;
      pos[k + 2] = z;
      if (b === 0 || b === n - 1) pos[k + 1] = border(x, z, true);
      else if (a === 0 || a === n - 1) pos[k + 1] = border(x, z, false);
      else pos[k + 1] = field(x, z);
    }
    if (b % 10 === 9) yield;
  }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  // (on low, as the far ground: a square all deep under the water is left out, its four corners and its middle read)
  const low = tier === 'low';
  const y = (a, b) => pos[(b * n + a) * 3 + 1];
  let q = 0;
  for (let b = 0; b < n - 1; b++)
    for (let a = 0; a < n - 1; a++) {
      if (low && Math.max(y(a, b), y(a + 1, b), y(a, b + 1), y(a + 1, b + 1), field(x0 + (a + 0.5) * step, z0 + (b + 0.5) * step)) < DEEP) continue;
      const p = b * n + a;
      idx[q++] = p;
      idx[q++] = p + n;
      idx[q++] = p + 1;
      idx[q++] = p + 1;
      idx[q++] = p + n;
      idx[q++] = p + n + 1;
    }
  yield;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(q < idx.length ? idx.slice(0, q) : idx, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

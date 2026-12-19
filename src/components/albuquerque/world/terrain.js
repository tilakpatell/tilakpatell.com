// The ground Albuquerque stands on: the desert floor, the road surfaces and
// the mountains round the valley.
//
// The desert floor has no texture laid over it: its colour and its relief are
// worked out per pixel from where the point is in the world, reading one
// small tiling noise image at four scales (a quarter of a mile down to a
// hand's width), so it never repeats and stays sharp under the wheels. Sand,
// red washes, pale caliche, cracked mud, wind ripples, and gravel thrown off
// along the roads. The roads' asphalt and the dirt track are painted once
// (lib/texture) with their own normal and roughness maps.
//
// On High and Ultra a scan lies under that (`groundScan`: Poly Haven's dry
// ground with rocks, CC0, already the Road's and Cybertron's, through
// scripts/cc0.mjs): its pebbles and grit in the colour, as a change about
// its own mean so the painted desert keeps its colours from far off, and its
// relief in the normal, 2.6 m a repeat, a second copy turned a quarter and
// shifted blended in by a slow noise, so the repeat is never seen.

import * as THREE from 'three';
import { bufferCanvas, rng, surfaceMaps, tileCells, tileFbm, tileNoise } from '../../../lib/texture';
import { loadTexture } from '../../../lib/three/textures';
import { meanColour } from '../../../lib/three/core';

const lin = (hex) => new THREE.Color(hex);

export function groundMaterial({ noise, roads, bump = true }) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const uniforms = {
    uNoise: { value: noise },
    uRoadSeg: { value: roads.map((r) => new THREE.Vector4(r.a.x, r.a.z, r.b.x, r.b.z)) },
    uRoadW: { value: roads.map((r) => r.w / 2) },
    uSandA: { value: lin(0xbd9469) },
    uSandB: { value: lin(0xe1bf8c) },
    uWash: { value: lin(0x9e5938) },
    uCaliche: { value: lin(0xecdcc0) },
    uGravel: { value: lin(0x74675a) },
  };
  mat.defines = { ABQ_ROADS: roads.length, ...(bump ? { ABQ_BUMP: 1 } : {}) };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAbqWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAbqWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vAbqWorld;
        uniform sampler2D uNoise;
        uniform vec4 uRoadSeg[ABQ_ROADS];
        uniform float uRoadW[ABQ_ROADS];
        uniform vec3 uSandA, uSandB, uWash, uCaliche, uGravel;
        #ifdef ABQ_SCAN
        uniform sampler2D uScanMap, uScanNormal;
        uniform vec3 uScanMean;
        // the scan's two copies' weight here, and each copy's place in it
        float abqScanW(vec2 p) { return smoothstep(0.3, 0.7, texture2D(uNoise, p * 0.013 + 0.5).b); }
        vec2 abqScanUv(vec2 p) { return p / 2.6; }
        vec2 abqScanUv2(vec2 p) { vec2 u = p / 2.6; return vec2(-u.y, u.x) + vec2(0.37, 0.61); }
        #endif
        // metres past the nearest road's edge (negative under the road)
        float abqRoad(vec2 p) {
          float d = 1e4;
          for (int i = 0; i < ABQ_ROADS; i++) {
            vec2 a = uRoadSeg[i].xy;
            vec2 ab = uRoadSeg[i].zw - a;
            float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
            d = min(d, length(p - (a + ab * t)) - uRoadW[i]);
          }
          return d;
        }
        float abqRipple(vec2 p, float warp) {
          return sin((p.x * 0.9 + p.y * 0.35) * 2.4 + warp * 14.0) * 0.5 + 0.5;
        }
        // the relief, 0 to 1: swells, lumps, grit, ripples, and cracks cut in
        float abqHeight(vec2 p) {
          vec4 a = texture2D(uNoise, p * 0.021);
          vec4 b = texture2D(uNoise, p * 0.17);
          vec4 g = texture2D(uNoise, p * 1.3);
          float crack = smoothstep(0.86, 0.98, b.b) * smoothstep(0.62, 0.8, a.g);
          float pebble = (1.0 - smoothstep(0.2, 0.55, texture2D(uNoise, p * 0.9).b)) * step(0.62, g.r);
          return a.r * 0.4 + b.r * 0.3 + g.a * 0.14 + pebble * 0.25 + abqRipple(p, a.r) * 0.08 - crack * 0.4;
        }
        vec3 abqPerturb(vec3 pos, vec3 nrm, vec2 dH, float face) {
          vec3 sx = normalize(dFdx(pos));
          vec3 sy = normalize(dFdy(pos));
          vec3 r1 = cross(sy, nrm);
          vec3 r2 = cross(nrm, sx);
          float det = dot(sx, r1) * face;
          vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
          return normalize(abs(det) * nrm - grad);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 abqP = vAbqWorld.xz;
        vec4 abqM = texture2D(uNoise, abqP * 0.0031);
        vec4 abqA = texture2D(uNoise, abqP * 0.021 + abqM.rg * 0.35);
        vec4 abqB = texture2D(uNoise, abqP * 0.17);
        vec4 abqG = texture2D(uNoise, abqP * 1.3);
        vec3 abqCol = mix(uSandA, uSandB, smoothstep(0.3, 0.7, abqM.r));
        float abqWash = smoothstep(0.5, 0.78, abqA.g);
        float abqCaliche = smoothstep(0.56, 0.84, abqA.r * abqM.g + 0.24 * abqB.r);
        abqCol = mix(abqCol, uWash, abqWash * 0.58);
        abqCol = mix(abqCol, uCaliche, abqCaliche * 0.56);
        float abqCrack = smoothstep(0.86, 0.98, abqB.b) * smoothstep(0.62, 0.8, abqA.g);
        abqCol *= 1.0 - abqCrack * 0.4;
        abqCol *= 0.8 + 0.36 * abqG.a * (0.5 + 0.5 * abqB.r);
        float abqPebble = (1.0 - smoothstep(0.2, 0.55, texture2D(uNoise, abqP * 0.9).b)) * step(0.62, abqG.r);
        abqCol = mix(abqCol, uGravel * (0.9 + 0.8 * abqG.a), abqPebble * 0.55);
        abqCol *= 1.0 - 0.07 * abqRipple(abqP, abqA.r) * smoothstep(0.4, 0.7, abqM.r);
        float abqEdge = abqRoad(abqP);
        float abqShoulder = 1.0 - smoothstep(0.0, 2.6 + 3.2 * abqA.r, abqEdge);
        abqCol = mix(abqCol, uGravel * (0.72 + 0.5 * abqG.a), abqShoulder * 0.7);
        #ifdef ABQ_SCAN
        {
          float w = abqScanW(abqP);
          vec3 sc = mix(texture2D(uScanMap, abqScanUv(abqP)).rgb, texture2D(uScanMap, abqScanUv2(abqP)).rgb, w);
          abqCol *= mix(vec3(1.0), sc / uScanMean, 0.85 * (1.0 - abqShoulder * 0.5));
        }
        #endif
        diffuseColor.rgb *= abqCol;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `#include <roughnessmap_fragment>
        // Loose sand is matte. Exposed stones and packed mineral crust catch grazing light.
        float abqFirm = max(abqCaliche * 0.75, max(abqPebble, abqShoulder * 0.55));
        roughnessFactor *= mix(0.92 + 0.07 * abqB.r, 0.72 + 0.12 * abqG.a, abqFirm);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        #ifdef ABQ_BUMP
        {
          float fade = 1.0 - smoothstep(50.0, 240.0, length(vViewPosition));
          float h0 = abqHeight(abqP);
          vec2 dH = vec2(abqHeight(abqP + dFdx(abqP)) - h0, abqHeight(abqP + dFdy(abqP)) - h0) * 0.7 * fade;
          normal = abqPerturb(-vViewPosition, normal, dH, faceDirection);
        }
        #endif
        #ifdef ABQ_SCAN
        {
          // (a floor's frame: u along x, v along z, up its normal; the turned
          // copy's slope turned back)
          float w = abqScanW(abqP);
          vec2 a = texture2D(uScanNormal, abqScanUv(abqP)).xy * 2.0 - 1.0;
          vec2 b = texture2D(uScanNormal, abqScanUv2(abqP)).xy * 2.0 - 1.0;
          vec2 t = mix(a, vec2(b.y, -b.x), w) * 0.9;
          normal = normalize(normal + (viewMatrix * vec4(t.x, 0.0, t.y, 0.0)).xyz);
        }
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => `abq-ground-${roads.length}-${bump}-${mat.defines.ABQ_SCAN ? 'scan' : ''}`;
  mat.userData.abqGround = uniforms;
  return mat;
}

// The scan's two maps and its colour's mean (linear), or null if they don't
// load (the desert is then as it was). 0.66 MB, High and Ultra only.
export async function loadGroundScan(renderer) {
  const dir = `${import.meta.env.BASE_URL}games/tex/desert-ground`;
  try {
    const [map, normalMap] = await Promise.all([loadTexture(`${dir}/color.webp`, { renderer, color: true, wrap: true }), loadTexture(`${dir}/normal.webp`, { renderer, color: false, wrap: true })]);
    return { map, normalMap, mean: meanColour(map) ?? new THREE.Color(0.3, 0.25, 0.2) };
  } catch {
    return null;
  }
}

// The scan under the desert (see the top), once its maps are in: `mean` its
// colour map's mean, linear, which the detail is taken about.
export function groundScan(mat, { map, normalMap, mean }) {
  const u = mat.userData.abqGround;
  if (!u || !map || !normalMap) return mat;
  u.uScanMap = { value: map };
  u.uScanNormal = { value: normalMap };
  u.uScanMean = { value: mean };
  mat.defines.ABQ_SCAN = 1;
  mat.needsUpdate = true;
  return mat;
}

// One painted surface as three textures.
export function maps(size, surface, { repeat = [1, 1], strength = 3, aniso = 8 } = {}) {
  const m = surfaceMaps(size, surface, { strength });
  const tex = (data, srgb) => {
    const t = new THREE.CanvasTexture(bufferCanvas(data, size));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: tex(m.color, true), normalMap: tex(m.normal, false), roughnessMap: tex(m.rough, false) };
}

// Asphalt: sun-greyed binder, stone showing through, cracks sealed with tar,
// and the darker lanes the tyres polish.
export function asphaltMaps(size = 512, aniso = 8) {
  const tone = tileFbm(3, { base: 3, octaves: 5 });
  const fine = tileFbm(8, { base: 48, octaves: 2 });
  const stone = tileCells(5, 120);
  const cracks = tileCells(21, 4);
  const warp = tileFbm(13, { base: 6, octaves: 3 });
  const worn = tileFbm(17, { base: 2, octaves: 3 });
  return maps(
    size,
    (u, v) => {
      const w = warp(u, v) * 0.06;
      const c = cracks(u + w, v - w);
      // only the worn stretches crack, and the cracks are sealed with tar
      const old = Math.max(0, Math.min(1, (worn(u, v) - 0.5) * 6));
      const crack = Math.max(0, 1 - c.edge * 70) * old;
      const tar = Math.max(0, 1 - c.edge * 26) * 0.5 * old;
      const s = stone(u, v);
      const chip = s.near < 0.3 ? 1 : 0;
      const t = tone(u, v);
      let g = 62 + t * 30 + fine(u, v) * 14 + chip * (6 + s.edge * 14);
      g *= 1 - tar * 0.4 - crack * 0.5;
      return { r: g * 1.02, g, b: g * 0.97, h: 0.55 + chip * 0.12 + fine(u, v) * 0.1 - crack * 0.5 - tar * 0.06, rough: 0.92 - tar * 0.4 - chip * 0.05 + t * 0.05 };
    },
    { strength: 1.8, aniso },
  );
}

// The dirt track out to the RV: packed earth, two ruts, stones.
export function dirtMaps(size = 512, aniso = 8) {
  const tone = tileFbm(31, { base: 3, octaves: 5 });
  const fine = tileFbm(37, { base: 40, octaves: 2 });
  const stone = tileCells(41, 26);
  const wob = tileNoise(43, 6);
  return maps(
    size,
    (u, v) => {
      const sway = (wob(v * 6, 0.5) - 0.5) * 0.05;
      const rut = Math.max(Math.exp(-(((u + sway - 0.27) / 0.075) ** 2)), Math.exp(-(((u + sway - 0.73) / 0.075) ** 2)));
      const s = stone(u, v);
      const pebble = s.near < 0.13 && s.edge > 0.25 ? 1 - s.near / 0.13 : 0;
      const t = tone(u, v);
      const k = 0.78 + t * 0.34 + fine(u, v) * 0.14 - rut * 0.2 + pebble * 0.16;
      return { r: 176 * k, g: 136 * k, b: 96 * k, h: 0.5 + t * 0.2 + fine(u, v) * 0.1 - rut * 0.34 + pebble * 0.3, rough: 0.96 - rut * 0.12 };
    },
    { strength: 3.4, aniso },
  );
}

// Sidewalk concrete: one slab a tile (a metre and a half), its joints cut
// in, broom-finished, with the odd stain and patch.
export function concreteMaps(size = 256, aniso = 8) {
  const tone = tileFbm(51, { base: 2, octaves: 4 });
  const fine = tileFbm(53, { base: 64, octaves: 2 });
  const stain = tileFbm(57, { base: 3, octaves: 3 });
  return maps(
    size,
    (u, v) => {
      const joint = Math.min(u, 1 - u, v, 1 - v);
      const groove = joint < 0.014 ? 1 : 0;
      const broom = Math.sin(v * size * 1.7) * 0.5 + 0.5;
      const t = tone(u, v);
      const dirty = Math.max(0, (stain(u, v) - 0.62) * 3);
      let g = 172 + t * 26 + fine(u, v) * 14 + broom * 4 - dirty * 30 - groove * 70;
      return { r: g * 1.02, g, b: g * 0.95, h: 0.6 + fine(u, v) * 0.05 + broom * 0.02 - groove * 0.5, rough: 0.9 - dirty * 0.1 };
    },
    { strength: 2, aniso },
  );
}

// Pavers, in a running bond: terracotta and sand, a plaza's floor. A tile is 2.4 m.
export function paverMaps(size = 256, aniso = 8) {
  const tone = tileFbm(61, { base: 4, octaves: 3 });
  const rnd = rng(67);
  const shade = Array.from({ length: 16 * 8 }, () => rnd());
  return maps(
    size,
    (u, v) => {
      const row = Math.floor(v * 16);
      const x = u * 8 + (row % 2) * 0.5;
      const col = Math.floor(x) % 8;
      const fx = x - Math.floor(x);
      const fy = v * 16 - row;
      const joint = Math.min(fx, 1 - fx) < 0.05 || Math.min(fy, 1 - fy) < 0.09;
      const k = shade[row * 8 + col];
      const base = k < 0.55 ? [178, 112, 78] : k < 0.85 ? [196, 160, 118] : [150, 92, 66];
      const t = 0.86 + tone(u, v) * 0.22;
      return joint ? { r: 110, g: 100, b: 90, h: 0.3, rough: 1 } : { r: base[0] * t, g: base[1] * t, b: base[2] * t, h: 0.62, rough: 0.85 };
    },
    { strength: 2.4, aniso },
  );
}

// Gravel, the yard kind: pale crushed stone with rust and grey in it. A tile is 2 m.
export function gravelMaps(size = 256, aniso = 8) {
  const cells = tileCells(71, 46);
  const rnd = tileNoise(73, 46);
  return maps(
    size,
    (u, v) => {
      const c = cells(u, v);
      const k = rnd(u * 46, v * 46);
      const stone = c.near < 0.42 ? 1 - c.near / 0.42 : 0;
      const base = k < 0.33 ? [196, 170, 138] : k < 0.66 ? [150, 146, 140] : [172, 120, 86];
      const sh = 0.55 + stone * 0.55;
      return { r: base[0] * sh, g: base[1] * sh, b: base[2] * sh, h: 0.3 + stone * 0.6, rough: 0.95 };
    },
    { strength: 3, aniso },
  );
}

// ── the mountains ──

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// A wall of rock all the way round, built as a ring of rows: `shape(a, t)`
// gives the height at heading `a` and `t` of the way back, and `paint` its
// colour.
function ring({ inner, depth, around, rows, shape, paint, floor = -10 }) {
  const pos = new Float32Array((around + 1) * (rows + 1) * 3);
  const col = new Float32Array((around + 1) * (rows + 1) * 3);
  const c = new THREE.Color();
  let k = 0;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const t = j / rows;
      const r = inner + t * depth;
      const y = j === 0 ? floor : shape(a, t);
      pos[k] = Math.cos(a) * r;
      pos[k + 1] = y;
      pos[k + 2] = Math.sin(a) * r;
      paint(c, a, t, y);
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
      k += 3;
    }
  const idx = [];
  const w = around + 1;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < around; i++) {
      const p = j * w + i;
      idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w); // facing the valley
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The Sandias in the east, granite that goes pink in a low sun, lower hills
// the rest of the way round, and in front of them the mesas: flat-topped,
// banded red and cream, with skirts of fallen rock.
export function createMountains() {
  const big = tileNoise(61, 24);
  const mid = tileNoise(67, 96);
  const gully = tileNoise(71, 512);
  const turn = (a) => a / (Math.PI * 2);
  const east = (a) => Math.max(0, Math.cos(a));

  const crest = (a) => {
    const e = east(a);
    const n = big(turn(a) * 24, 0.5) * 0.6 + mid(turn(a) * 96, 0.5) * 0.4;
    return 22 + e ** 1.6 * 104 * (0.62 + n * 0.7) + (1 - e) * (10 + n * 30);
  };
  const granite = new THREE.Color(0xa27d74);
  const forest = new THREE.Color(0x626b59);
  const limestone = new THREE.Color(0xc6b2a0);
  const foot = new THREE.Color(0xb39778);
  const far = ring({
    inner: 700,
    depth: 260,
    around: 420,
    rows: 9,
    shape: (a, t) => {
      const up = smooth(0, 0.62, t) ** 0.85 * (1 - 0.3 * smooth(0.62, 1, t));
      const cut = 1 - 0.24 * gully(turn(a) * 512, t * 3) * smooth(0.05, 0.5, t);
      return crest(a) * up * cut - 6;
    },
    paint: (c, a, t, y) => {
      const hgt = y / 120;
      const rock = mid(turn(a) * 96, t * 3);
      const fissure = gully(turn(a) * 512, t * 3);
      c.copy(foot).lerp(granite, smooth(0.05, 0.3, hgt));
      c.lerp(forest, smooth(0.25, 0.5, hgt) * (1 - smooth(0.6, 0.8, hgt)) * rock * east(a));
      c.lerp(limestone, smooth(0.64, 0.94, hgt + (rock - 0.5) * 0.16));
      c.multiplyScalar(0.94 + 0.22 * rock - 0.19 * fissure);
    },
  });

  // mesas: where a slow noise is high there's one, with a flat top
  const where = tileNoise(83, 18);
  const tall = tileNoise(89, 18);
  const lip = tileNoise(97, 160);
  const mesaAt = (a) => smooth(0.56, 0.66, where(turn(a) * 18, 0.5)) * (1 - east(a) * 0.85);
  const top = (a) => mesaAt(a) * (30 + tall(turn(a) * 18 + 0.37, 0.5) * 46);
  const bands = [0xa56140, 0xc99a70, 0x7f5440, 0xb87a54, 0xd7bf9d, 0x8e543b].map((h) => new THREE.Color(h));
  const talus = new THREE.Color(0xbb946d);
  const near = ring({
    inner: 500,
    depth: 150,
    around: 360,
    rows: 10,
    floor: -4,
    shape: (a, t) => {
      const h = top(a);
      const wob = (lip(turn(a) * 160, t * 2) - 0.5) * 0.06;
      const skirt = smooth(0, 0.2, t) * 0.26;
      const cliff = smooth(0.2 + wob, 0.3 + wob, t) * 0.74;
      const back = 1 - smooth(0.72, 1, t);
      return h * (skirt + cliff) * back - 2 + smooth(0, 0.3, t) * 3;
    },
    paint: (c, a, t, y) => {
      const h = Math.max(1, top(a));
      const stone = lip(turn(a) * 160, 0.3);
      const grain = lip(turn(a) * 160, t * 6);
      const band = Math.floor(y / 6.5 + stone * 1.4);
      c.copy(talus).lerp(bands[((band % bands.length) + bands.length) % bands.length], smooth(0.2, 0.38, y / h));
      c.multiplyScalar(0.83 + 0.14 * stone + 0.2 * grain);
    },
  });

  // shaded smooth: each ring's rows share their corners, so the slopes roll and the cliffs still turn where they turn
  const graniteMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.83, metalness: 0 });
  const mesaMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(far, graniteMaterial), new THREE.Mesh(near, mesaMaterial));
  return {
    group,
    dispose() {
      far.dispose();
      near.dispose();
      graniteMaterial.dispose();
      mesaMaterial.dispose();
    },
  };
}

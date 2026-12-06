// What stands on the city's roofs, drawn from ./roofs.js: stair and lift
// houses, water tanks on legs, chillers and ducts, aerials and dishes,
// skylights, solar panels, terraces with chairs under a parasol, gardens,
// the window cleaners' cranes, billboards and signs of letters, helipads;
// and, for the whole city, the crowns' caps and the red lights that warn
// aircraft off the tall towers. Everything is a few instanced shapes in
// one draw a shape (a box, a cylinder, a cone, a pyramid, a ball, a picture
// off one sheet of lettering, the lights as points), each roof thing a few
// of them, plus the Downtown City MegaKit's air-conditioning unit through
// the kit's pool. Near the camera (a tile at a time, set as it comes within
// reach and freed as it goes) each thing whole; further off its biggest
// pieces as plain boxes, so a far roof is not bare; past that, nothing.
// At night the signs are neon, the boards floodlit, the skylights and the
// terraces lit, the helipads ringed in green and the warning lights blink;
// none of it in the burnt city. A tower hit hard enough to lose its top
// loses its roof too (`setDamage`), till it is mended.
//
//   createRoofKit(world, { tier }) → { group, ready, update(camera, dt, t),
//     setNight(k), setDimension({ ruins }), setDamage(id, d), stats, dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { lumpy } from '../../../lib/three/grain';
import { STAGES } from './demolish';
import { ACCENTS, ATLAS, BOARDS, PAD_CELL, PAD_RECT, ROOFS, SIGNS, boardCell, boardRect, roofOf, signCell, signRect, skylineOf } from './roofs';

// by tier: whole within `near`, the big pieces as boxes within `far`, the
// unit's kit bands, and whether the fine bits (doors, rails, chairs) are drawn
const TIERS = {
  low: { near: 240, far: 1500, bands: [25, 80], fine: false, shadows: false },
  mid: { near: 480, far: 2600, bands: [40, 140], fine: true, shadows: false },
  high: { near: 720, far: Infinity, bands: [60, 220], fine: true, shadows: true },
  ultra: { near: 1000, far: Infinity, bands: [100, 360], fine: true, shadows: true },
};
const UNIT = 1.6; // the kit's unit drawn at this (./streetKit.js's)
const SHAPES = ['box', 'cyl', 'cone', 'pyr', 'ball'];

// ── colours (linear, as three keeps them) ──
const col = (hex) => new THREE.Color(hex).toArray();
const C = {
  concrete: col(0xa7a59f),
  stone: col(0xb9ae98),
  brick: col(0x7c4b3b),
  dark: col(0x2b2d31),
  steel: col(0x8e939a),
  pale: col(0xc9ccd0),
  wood: col(0x7a5636),
  tankWood: col(0x6e4c31),
  roofTar: col(0x34302c),
  glass: col(0x6f8ea6),
  panel: col(0x1f2f4a),
  white: col(0xe9e9e6),
  deck: col(0x8b6a4a),
  soil: col(0x4d3a2a),
  green: [col(0x3f6b2b), col(0x4f7d33), col(0x355f2b), col(0x5d8436)],
  parasol: [col(0xd8442f), col(0xf0e6cf), col(0x2f7f8f), col(0xe2b33c), col(0x3b5c9a)],
  chair: [col(0xe8e4da), col(0x2e2f33), col(0x9c5a3c)],
  yellow: col(0xe2b100),
  caps: [col(0x5f8f7a), col(0x4a4f57), col(0xb8913c), col(0x6f8ea6), col(0xd8d4cb)], // copper gone green, slate, gilt, glass, white stone
  needle: col(0xb7bcc4),
};
const glowOf = (hex, k) => new THREE.Color(hex).multiplyScalar(k).toArray();
const WARM = glowOf(0xffc98a, 1.4);
const BEACON = glowOf(0xff2418, 5);
const PADLIGHT = glowOf(0x5dff7a, 3);
const NONE = [0, 0, 0];

// ── the sheet of lettering: the signs' names, the boards, the helipad's markings ──
function drawAtlas() {
  const cv = document.createElement('canvas');
  cv.width = ATLAS.w;
  cv.height = ATLAS.h;
  const g = cv.getContext('2d');
  const fit = (text, w, px, weight = '800') => {
    let size = px;
    g.font = `${weight} ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    const m = g.measureText(text).width;
    if (m > w) size = Math.floor((px * w) / m);
    g.font = `${weight} ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    return size;
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // (the signs: letters standing free, white so each tower's colour is theirs, a dark edge to read against the sky)
  SIGNS.forEach((name, i) => {
    const c = signCell(i);
    fit(name, c.w - 24, 92);
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(30,30,34,1)';
    g.strokeText(name, c.x + c.w / 2, c.y + c.h / 2 + 4);
    g.fillStyle = '#ffffff';
    g.fillText(name, c.x + c.w / 2, c.y + c.h / 2 + 4);
  });
  BOARDS.forEach((b, i) => {
    const c = boardCell(i);
    g.fillStyle = b.paper;
    g.fillRect(c.x, c.y, c.w, c.h);
    g.strokeStyle = b.ink;
    g.lineWidth = 8;
    g.strokeRect(c.x + 10, c.y + 10, c.w - 20, c.h - 20);
    g.fillStyle = b.ink;
    fit(b.name, c.w - 60, 88);
    g.fillText(b.name, c.x + c.w / 2, c.y + c.h * 0.42);
    fit(b.line, c.w - 70, 34, '600');
    g.fillText(b.line, c.x + c.w / 2, c.y + c.h * 0.76);
  });
  {
    const c = PAD_CELL;
    const cx = c.x + c.w / 2;
    const cy = c.y + c.h / 2;
    g.fillStyle = '#3b3e44';
    g.beginPath();
    g.arc(cx, cy, c.w / 2 - 2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#f2c230';
    g.lineWidth = 12;
    g.beginPath();
    g.arc(cx, cy, c.w / 2 - 22, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#f4f4f0';
    g.font = '900 150px Arial, sans-serif';
    g.fillText('H', cx, cy + 6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ── what each thing is made of: parts in its own frame (x across, z out of its front, y up) ──
// [shape, x, y, z, w, h, d, colour, glow, tilt (about its x), fine]
function partsOf(t, b) {
  const P = [];
  const add = (shape, x, y, z, w, h, d, c, g = NONE, tilt = 0, fine = false) => P.push([shape, x, y, z, w, h, d, c, g, tilt, fine]);
  const wall = b.kind === 'brick' ? C.brick : b.kind === 'stone' ? C.stone : C.concrete;
  const v = t.v ?? 0;
  switch (t.kind) {
    case 'stair':
      add('box', 0, 0, 0, t.w, t.h, t.d, wall);
      add('box', 0, t.h, 0, t.w + 0.3, 0.22, t.d + 0.3, C.roofTar);
      add('box', 0, 0, t.d / 2, 1, 2.1, 0.08, C.dark, NONE, 0, true);
      add('box', 0, 2.25, t.d / 2 + 0.05, 0.3, 0.15, 0.1, C.white, WARM, 0, true);
      break;
    case 'lift':
      add('box', 0, 0, 0, t.w, t.h, t.d, wall);
      add('box', 0, t.h - 1.2, 0, t.w + 0.12, 0.8, t.d + 0.12, C.dark, NONE, 0, true);
      add('box', 0, t.h, 0, t.w + 0.3, 0.25, t.d + 0.3, C.roofTar);
      break;
    case 'tank':
      for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) add('box', x, 0, z, 0.24, 4, 0.24, C.dark);
      add('box', 0, 3.8, 0, 4.2, 0.25, 4.2, C.dark, NONE, 0, true);
      add('cyl', 0, 4.05, 0, 4, 3.3, 4, v < 0.7 ? C.tankWood : C.steel);
      add('cone', 0, 7.35, 0, 4.4, 1.25, 4.4, C.roofTar);
      add('box', 1.9, 0, 0, 0.3, 7.3, 0.08, C.dark, NONE, 0, true); // (the ladder)
      break;
    case 'cooler':
      add('box', 0, 0, 0, t.w, t.h - 0.3, t.d, C.pale);
      add('cyl', -1, t.h - 0.3, 0, 1.6, 0.3, 1.6, C.dark);
      add('cyl', 1, t.h - 0.3, 0, 1.6, 0.3, 1.6, C.dark);
      break;
    case 'unit':
      add('box', 0, 0, 0, t.w + 0.2, 0.15, t.d, C.dark, NONE, 0, true);
      break;
    case 'duct':
      add('box', 0, 0.2, 0, t.w, t.h - 0.2, t.d, C.steel);
      add('box', t.w / 2 - 0.35, 0, 0, 0.7, t.h + 0.5, t.d, C.steel);
      for (const x of [-t.w / 4, t.w / 4]) add('box', x, 0, 0, 0.15, 0.2, t.d + 0.2, C.dark, NONE, 0, true);
      break;
    case 'skylight':
      add('box', 0, 0, 0, t.w + 0.2, 0.25, t.d + 0.2, C.dark);
      add('box', 0, 0.25, 0, t.w, t.h - 0.25, t.d, C.glass, t.lit ? WARM : NONE);
      break;
    case 'dish':
      add('cyl', 0, 0, 0, 0.25, 1.3, 0.25, C.steel);
      add('cone', 0, 1.1, 0.3, 2.2, 0.7, 2.2, C.white, NONE, 2.1);
      break;
    case 'aerial':
      add('cyl', 0, 0, 0, 0.14, t.h, 0.14, C.steel);
      add('box', 0, t.h * 0.72, 0, 1.4, 0.06, 0.06, C.steel, NONE, 0, true);
      add('box', 0, t.h * 0.88, 0, 1, 0.06, 0.06, C.steel, NONE, 0, true);
      add('box', 0, 0, 0, 0.5, 0.2, 0.5, C.dark, NONE, 0, true);
      break;
    case 'solar':
      for (const x of [-1.05, 1.05]) {
        add('box', x, 0, -1.2, 0.12, 0.5, 0.12, C.steel, NONE, 0, true);
        add('box', x, 0.35, 0, 1.9, 0.07, 3.8, C.panel, NONE, -0.4);
      }
      break;
    case 'chairs': {
      add('box', 0, 0, 0, t.w, 0.12, t.d, C.deck);
      add('cyl', 0, 0.12, 0, 0.9, 0.7, 0.9, C.chair[1], NONE, 0, true);
      add('cyl', 0, 0.12, 0, 0.08, 2.2, 0.08, C.white);
      add('cone', 0, 1.95, 0, 3, 0.55, 3, C.parasol[Math.floor(v * C.parasol.length)], WARM.map((c) => c * 0.25));
      for (let k = 0; k < t.n; k++) {
        const a = (k / t.n) * Math.PI * 2 + v;
        const [x, z] = [Math.cos(a) * 1.35, Math.sin(a) * 1.35];
        const c = C.chair[(k + Math.floor(v * 3)) % C.chair.length];
        add('box', x, 0.12, z, 0.55, 0.42, 0.55, c, NONE, 0, true);
        add('box', x * 1.22, 0.12, z * 1.22, 0.5, 0.95, 0.5, c, NONE, 0, true);
      }
      break;
    }
    case 'garden': {
      add('box', 0, 0, 0, t.w, 0.55, t.d, C.soil);
      add('box', 0, 0.55, 0, t.w - 0.3, 0.06, t.d - 0.3, C.green[1]);
      const n = Math.max(2, Math.round((t.w * t.d) / 9));
      for (let k = 0; k < Math.min(n, 7); k++) {
        const a = (k * 2.39996 + v * 6) % (Math.PI * 2);
        const r = Math.sqrt((k + 0.5) / n) * 0.38;
        const s = 0.9 + ((k * 7 + Math.floor(v * 10)) % 5) * 0.25;
        add('ball', Math.cos(a) * r * t.w, 0.5, Math.sin(a) * r * t.d, s, s * 0.9, s, C.green[(k + Math.floor(v * 4)) % 4]);
      }
      if (t.w * t.d > 30) {
        add('cyl', 0, 0.55, 0, 0.25, 1.6, 0.25, C.wood);
        add('ball', 0, 1.6, 0, 2.6, 2.4, 2.6, C.green[2]);
      }
      break;
    }
    case 'bmu':
      add('box', 0, 0, 0, 2.2, 1.2, 1.4, C.yellow);
      add('box', 0, 1.2, 0, 0.4, 1.8, 0.4, C.yellow);
      add('box', 0, 2.9, 0.4, 0.3, 0.3, 3, C.yellow);
      break;
    case 'billboard': {
      const bh = t.w / 2;
      for (const x of [-t.w / 3, t.w / 3]) add('box', x, 0, -0.1, 0.3, 1.8, 0.3, C.dark);
      add('box', 0, 1.8, -0.15, t.w, bh, 0.25, C.dark);
      add('box', 0, 1.6, 0.35, t.w, 0.08, 0.8, C.dark, NONE, 0, true);
      for (const x of [-t.w / 4, t.w / 4]) add('box', x, 1.68, 0.65, 0.5, 0.2, 0.25, C.white, WARM, 0, true);
      add('quad', 0, 1.8, 0, t.w, bh, 1, null);
      break;
    }
    case 'sign': {
      const sh = t.w / 4;
      for (const x of [-t.w * 0.42, 0, t.w * 0.42]) add('box', x, 0, -0.2, 0.18, t.h - 0.1, 0.18, C.dark);
      add('box', 0, t.h - sh - 0.15, -0.2, t.w, 0.2, 0.2, C.dark);
      add('quad', 0, t.h - sh, 0, t.w, sh, 1, null);
      break;
    }
    case 'helipad':
      add('box', 0, 0, 0, t.w + 0.6, 0.25, t.d + 0.6, C.dark);
      add('quad', 0, 0.27, 0, t.w, t.d, 1, null, NONE, -Math.PI / 2);
      break;
    case 'pyramid':
      add('pyr', 0, 0, 0, t.w, t.h, t.d, C.caps[t.tone % C.caps.length]);
      break;
    case 'needle':
      add('cone', 0, 0, 0, t.w, t.h, t.d, C.needle);
      break;
  }
  return P;
}
// a thing's biggest pieces, seen from across the city
function farOf(t, b) {
  const wall = b.kind === 'brick' ? C.brick : b.kind === 'stone' ? C.stone : C.concrete;
  if (t.kind === 'stair' || t.kind === 'lift') return [['box', 0, 0, 0, t.w, t.h, t.d, wall]];
  if (t.kind === 'tank') return [['box', 0, 3.8, 0, 3.6, 4.6, 3.6, t.v < 0.7 ? C.tankWood : C.steel]];
  if (t.kind === 'cooler') return [['box', 0, 0, 0, t.w, t.h, t.d, C.pale]];
  if (t.kind === 'garden') return [['box', 0, 0, 0, t.w, 1.2, t.d, C.green[0]]];
  if (t.kind === 'billboard') return [['box', 0, 1.8, 0, t.w, t.w / 2, 0.4, BOARD_FAR[t.pic]]];
  if (t.kind === 'helipad') return [['box', 0, 0, 0, t.w, 0.3, t.d, C.dark]];
  return [];
}
const BOARD_FAR = BOARDS.map((b) => col(Number.parseInt(b.paper.slice(1), 16)));

export function createRoofKit(world, { tier = 'mid' } = {}) {
  const T = TIERS[tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'roof-kit';
  const uniforms = { uLight: { value: 0 }, uLive: { value: 1 }, uTime: { value: 0 }, uNight: { value: 0 } };
  const stats = { near: 0, far: 0, parts: 0, lights: 0 };
  let gone = false;

  // the parts' material: each instance its colour, and a light of its own at night (aGlow)
  const partMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.05 });
  partMat.onBeforeCompile = (sh) => {
    sh.uniforms.uLight = uniforms.uLight;
    sh.uniforms.uNight = uniforms.uNight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    // (darkened at night as the towers' walls are, ./facade.js, or a roof's things glare off it)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLight;\nuniform float uNight;\nvarying vec3 vGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.5 * uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * uLight;');
  };
  partMat.customProgramCacheKey = () => 'inv-roof-part';
  const geos = {
    box: (() => {
      const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
      g.setIndex(Array.from(g.index.array).filter((_, i) => i < 18 || i >= 24)); // (no bottoms)
      return g;
    })(),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7, 1, false).translate(0, 0.5, 0),
    cone: new THREE.ConeGeometry(0.5, 1, 8, 1, true).translate(0, 0.5, 0),
    pyr: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    ball: lumpy(0.5, { detail: 2, seed: 9, amount: 0.18 }).translate(0, 0.5, 0), // (a roof garden's shrub)
  };
  const meshes = {};
  function meshFor(shape, n) {
    let m = meshes[shape];
    if (m && m.instanceMatrix.count >= n) return m;
    const cap = Math.max(64, Math.ceil(n * 1.4));
    if (m) {
      group.remove(m);
      m.dispose();
    }
    const geo = geos[shape].clone();
    geo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    m = new THREE.InstancedMesh(geo, partMat, cap);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.count = 0;
    m.frustumCulled = false; // (spread over the whole city, changing as he flies: culled whole, it would be wrong)
    m.castShadow = T.shadows;
    m.receiveShadow = true;
    m.name = `roof:${shape}`;
    meshes[shape] = m;
    group.add(m);
    return m;
  }

  // the pictures: signs, boards, the helipads' markings, off one sheet
  const atlas = typeof document === 'undefined' ? null : drawAtlas();
  const quadMat = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, alphaTest: 0.5, roughness: 0.6 });
  quadMat.onBeforeCompile = (sh) => {
    sh.uniforms.uLight = uniforms.uLight;
    sh.uniforms.uNight = uniforms.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRect;\nattribute float aLit;\nvarying float vLit;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = aRect.xy + uv * aRect.zw;\n#endif\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv = aRect.xy + uv * aRect.zw;\n#endif\nvLit = aLit;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLight;\nuniform float uNight;\nvarying float vLit;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.5 * uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLit * uLight;\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance *= vColor;\n#endif');
  };
  quadMat.customProgramCacheKey = () => 'inv-roof-quad';
  let quads = null;
  function quadsFor(n) {
    if (quads && quads.instanceMatrix.count >= n) return quads;
    const cap = Math.max(64, Math.ceil(n * 1.4));
    if (quads) {
      group.remove(quads);
      quads.dispose();
    }
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geo.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
    quads = new THREE.InstancedMesh(geo, quadMat, cap);
    quads.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    quads.count = 0;
    quads.frustumCulled = false;
    quads.name = 'roof:pictures';
    group.add(quads);
    return quads;
  }

  // the lights: the warning lights' red, blinking at night and dim by day; the helipads' green, at night only
  const lightMat = new THREE.PointsMaterial({ size: 2.5, sizeAttenuation: false, vertexColors: true, toneMapped: false, fog: false });
  lightMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uNight = uniforms.uNight;
    sh.uniforms.uLive = uniforms.uLive;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aBlink;\nuniform float uTime;\nuniform float uNight;\nuniform float uLive;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        float on = aBlink.y > 0.0 ? mix(0.12, 1.0, step(fract(uTime * aBlink.y + aBlink.x), 0.22)) : 1.0;
        vColor *= mix(aBlink.z, on, uNight) * uLive;`,
      )
      .replace('gl_PointSize = size;', 'gl_PointSize = clamp(700.0 / max(-mvPosition.z, 1.0), size, size * 4.0);\nvColor *= mix(1.0 - smoothstep(250.0, 450.0, -mvPosition.z), 1.0, uNight);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (length(gl_PointCoord - 0.5) > 0.5 || max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) < 0.02) discard;');
  };
  lightMat.customProgramCacheKey = () => 'inv-roof-lights';
  const lightGeo = new THREE.BufferGeometry();
  const lights = new THREE.Points(lightGeo, lightMat);
  lights.frustumCulled = false;
  lights.name = 'roof:lights';
  group.add(lights);

  // ── the records: each building's parts, worked out once ──
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const Qt = new THREE.Quaternion();
  const P = new THREE.Vector3();
  const S = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0);
  // one thing's parts placed in the city: [{ shape, m, c, g }] and its pictures and lights
  function place(t, b, list, out, fine) {
    const yaw = (t.q ?? 0) * (Math.PI / 2);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    for (const [shape, x, y, z, w, h, d, c, g, tilt, isFine] of list) {
      if (isFine && !fine) continue;
      // (three's turn about up: local (x, z) to the city's)
      P.set(t.x + x * cy + z * sy, t.y + y, t.z - x * sy + z * cy);
      Q.setFromAxisAngle(UP, yaw);
      if (tilt) Q.multiply(Qt.setFromAxisAngle(X, tilt));
      if (shape === 'quad') {
        // (a flat one: its middle on the spot, as the plane is drawn from its foot)
        if (tilt) P.add(new THREE.Vector3(0, 0, d / 2).applyAxisAngle(UP, yaw));
        S.set(w, tilt ? d : h, 1);
        const kind = t.kind;
        const rect = kind === 'billboard' ? boardRect(t.pic) : kind === 'sign' ? signRect(t.name) : PAD_RECT;
        const colour = kind === 'sign' ? new THREE.Color(ACCENTS[t.accent ?? 0]).toArray() : [1, 1, 1];
        out.quads.push({ id: b.id, m: M.compose(P, Q, S).toArray(), rect, lit: kind === 'sign' ? 3.2 : kind === 'billboard' ? 0.7 : 0.35, c: colour });
        continue;
      }
      S.set(w, h, d);
      out.parts.push({ id: b.id, shape, m: M.compose(P, Q, S).toArray(), c, g: g ?? NONE });
    }
  }
  function unitsOf(t, b, out) {
    const yaw = (t.q ?? 0) * (Math.PI / 2);
    for (let k = 0; k < t.n; k++) {
      const x = (k - (t.n - 1) / 2) * 1.5;
      out.units.push({ id: b.id, x: t.x + x * Math.cos(yaw), y: t.y + 0.15, z: t.z - x * Math.sin(yaw), yaw: yaw + (t.v > 0.5 ? Math.PI : 0), scale: UNIT });
    }
  }
  const empty = () => ({ parts: [], quads: [], units: [] });
  const nearCache = new Map(); // tile → its things whole
  const farCache = new Map(); // tile → their big pieces
  function nearOf(key) {
    if (!nearCache.has(key)) {
      const out = empty();
      for (const id of world.roofTiles?.get(key) ?? []) {
        const b = world.buildings[id];
        for (const t of roofOf(b)) {
          place(t, b, partsOf(t, b), out, T.fine);
          if (t.kind === 'unit') unitsOf(t, b, out);
        }
      }
      nearCache.set(key, out);
    }
    return nearCache.get(key);
  }
  function farOfTile(key) {
    if (!farCache.has(key)) {
      const out = empty();
      for (const id of world.roofTiles?.get(key) ?? []) {
        const b = world.buildings[id];
        for (const t of roofOf(b)) place(t, b, farOf(t, b), out, false);
      }
      farCache.set(key, out);
    }
    return farCache.get(key);
  }
  // the whole city's: the crowns' caps, the towers' signs, the warning lights
  const sky = empty();
  const beacons = [];
  for (const b of world.buildings) {
    for (const t of skylineOf(b)) {
      if (t.kind === 'beacon') beacons.push({ id: b.id, p: [t.x, t.y, t.z], c: BEACON, blink: [t.phase, t.rate, 0.25] });
      else place(t, b, partsOf(t, b), sky, true);
    }
    // (a helipad's ring of green)
    for (const t of roofOf(b))
      if (t.kind === 'helipad')
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          beacons.push({ id: b.id, p: [t.x + Math.cos(a) * (t.w / 2 + 0.1), t.y + 0.4, t.z + Math.sin(a) * (t.w / 2 + 0.1)], c: PADLIGHT, blink: [0, 0, 0] });
        }
  }

  // ── the kit's air-conditioning ──
  const kit = loadKit('city');
  let units = null;
  const ready = kit.manifest
    .then(() => {
      if (gone) return;
      units = createPool(kit, 'Prop_ACUnit', { bands: T.bands, reach: T.near * 0.8, cap: 512, shadows: false });
      group.add(units.group);
      for (const key of nearTiles) setUnits(key);
    })
    .catch((e) => console.warn(`roof kit: ${e?.message ?? e}`));
  function setUnits(key) {
    units?.set(key, nearOf(key).units.filter((u) => !off.has(u.id)));
  }

  // ── streaming and writing ──
  const off = new Set(); // the buildings whose tops are gone: nothing on their roofs
  let nearTiles = new Set();
  let farTiles = new Set();
  let dirty = true;
  const last = { x: Infinity, z: Infinity };
  function want(cx, cz, r) {
    const out = new Set();
    if (!(r > 0)) return out;
    const R = Math.min(r, 1e5) + ROOFS.tile * 0.71;
    const i0 = Math.floor((cx - R) / ROOFS.tile);
    const j0 = Math.floor((cz - R) / ROOFS.tile);
    for (let i = i0; i <= Math.floor((cx + R) / ROOFS.tile); i++)
      for (let j = j0; j <= Math.floor((cz + R) / ROOFS.tile); j++) {
        const key = `${i},${j}`;
        if (world.roofTiles?.has(key) && Math.hypot((i + 0.5) * ROOFS.tile - cx, (j + 0.5) * ROOFS.tile - cz) < R) out.add(key);
      }
    return out;
  }
  function stream(cx, cz) {
    if (Math.hypot(cx - last.x, cz - last.z) < 25 && !dirty) return;
    last.x = cx;
    last.z = cz;
    const nearNow = want(cx, cz, T.near);
    const farNow = T.far === Infinity ? new Set(world.roofTiles?.keys() ?? []) : want(cx, cz, T.far);
    const same = (a, b) => a.size === b.size && [...a].every((k) => b.has(k));
    if (!dirty && same(nearNow, nearTiles) && same(farNow, farTiles)) return;
    for (const key of nearTiles) if (!nearNow.has(key)) units?.free(key);
    for (const key of nearNow) if (!nearTiles.has(key)) setUnits(key);
    nearTiles = nearNow;
    farTiles = farNow;
    dirty = false;
    write();
  }
  function write() {
    const parts = [...sky.parts];
    const pics = [...sky.quads];
    for (const key of farTiles) {
      const src = nearTiles.has(key) ? nearOf(key) : farOfTile(key);
      for (const p of src.parts) parts.push(p);
      for (const q of src.quads) pics.push(q);
    }
    const by = Object.fromEntries(SHAPES.map((s) => [s, []]));
    for (const p of parts) if (!off.has(p.id)) by[p.shape].push(p);
    for (const shape of SHAPES) {
      const list = by[shape];
      const m = meshFor(shape, list.length);
      const glow = m.geometry.attributes.aGlow;
      list.forEach((p, i) => {
        m.instanceMatrix.array.set(p.m, i * 16);
        m.instanceColor.array.set(p.c, i * 3);
        glow.array.set(p.g, i * 3);
      });
      m.count = list.length;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      glow.needsUpdate = true;
    }
    const live = pics.filter((q) => !off.has(q.id));
    const qm = quadsFor(live.length);
    live.forEach((q, i) => {
      qm.instanceMatrix.array.set(q.m, i * 16);
      qm.instanceColor.array.set(q.c, i * 3);
      qm.geometry.attributes.aRect.array.set(q.rect, i * 4);
      qm.geometry.attributes.aLit.array[i] = q.lit;
    });
    qm.count = live.length;
    qm.instanceMatrix.needsUpdate = qm.instanceColor.needsUpdate = true;
    qm.geometry.attributes.aRect.needsUpdate = qm.geometry.attributes.aLit.needsUpdate = true;
    const on = beacons.filter((l) => !off.has(l.id));
    lightGeo.setAttribute('position', new THREE.Float32BufferAttribute(on.flatMap((l) => l.p), 3));
    lightGeo.setAttribute('color', new THREE.Float32BufferAttribute(on.flatMap((l) => l.c), 3));
    lightGeo.setAttribute('aBlink', new THREE.Float32BufferAttribute(on.flatMap((l) => l.blink), 3));
    stats.near = nearTiles.size;
    stats.far = farTiles.size - nearTiles.size;
    stats.parts = parts.length;
    stats.lights = on.length;
  }

  let night = 0;
  let live = 1;
  const light = () => {
    uniforms.uNight.value = night;
    uniforms.uLive.value = live;
    uniforms.uLight.value = night * live;
  };

  return {
    group,
    ready,
    stats,
    // each frame, the camera in the city's own frame (./city.js), `t` the clock for the blinking
    update(camera, dt = 0, t = 0) {
      if (gone) return;
      uniforms.uTime.value = t;
      stream(camera.position.x, camera.position.z);
      units?.update(camera, dt);
    },
    setNight(k) {
      night = k;
      light();
    },
    // the burnt city: nothing lit, no warning lights (there is nobody to keep them on)
    setDimension({ ruins = 0 } = {}) {
      live = ruins > 0 ? 0 : 1;
      light();
    },
    // a tower's damage (./demolish.js): past the first stage its top is bitten off, and its roof with it
    setDamage(id, d) {
      const was = off.has(id);
      const now = d >= STAGES[0];
      if (was === now) return;
      if (now) off.add(id);
      else off.delete(id);
      const b = world.buildings[id];
      const key = b && `${Math.floor(b.x / ROOFS.tile)},${Math.floor(b.z / ROOFS.tile)}`;
      if (key && nearTiles.has(key)) setUnits(key);
      dirty = true;
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      units?.dispose();
      kit.dispose();
      for (const m of Object.values(meshes)) {
        m.geometry.dispose();
        m.dispose();
      }
      if (quads) {
        quads.geometry.dispose();
        quads.dispose();
      }
      for (const g of Object.values(geos)) g.dispose();
      lightGeo.dispose();
      for (const m of [partMat, quadMat, lightMat]) m.dispose();
      atlas?.dispose();
    },
  };
}

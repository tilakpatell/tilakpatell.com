// kit.js on the node renderer: the same kit, every export with its
// signature, its materials node materials with the same settings and flags.
// The helpers are kit.js’s, copied, not imported: kit.js holds the blinkers’
// and the glass’s onBeforeCompile, and importing it would bring their GLSL
// into a node world. So this file keeps its own list of what it made, and
// its freeKit frees that (kit.js’s frees kit.js’s).
//
// What differs on the node renderer, and why:
// - The blinkers’ chunk swap (each light’s on or off from its phase and the
//   time) is the material’s colourNode, line for line; uTime is a uniform
//   node on `material.uniforms` (the GLSL’s reached it through
//   userData.shader once compiled), and tick() writes it as before.
// - The glass’s swap (the dirt mixing in the light, the alpha thickening at
//   grazing angles) is its colourNode and opacityNode; uDirt and uLight are
//   on `material.uniforms`, and userData.setLight writes uLight as before.
//
// What the cockpits are built from: seeded randomness, textures painted on
// canvases at load (panel plates and their seams, consoles of buttons and
// labels, wear), the shared materials, glass that reads as glass from the
// inside, little screens that redraw themselves, and status lights that
// blink. Nothing here is downloaded: a cockpit’s surfaces are drawn by its
// own code, so they stay sharp up close and cost no bandwidth.

import * as THREE from 'three';
import { paintPlates } from './panelFinish';
import { paintConsole } from './consoleFinish';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { abs, attribute, dot, float, fract, materialColor, mix, positionViewDirection, pow, step, texture, transformNormalToView, normalLocal, uniform, uv } from 'three/tsl';
import { sharpen } from '../../lib/three/textures';

// A seeded random number source (mulberry32), so a cockpit is the same
// every time.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const owned = new Set();
// Everything a cockpit made here, freed in one go when it's let go.
export function freeKit() {
  for (const t of owned) t.dispose();
  owned.clear();
}

// A texture painted by `draw(ctx, w, h)` on a canvas. `aniso` left out
// takes the device tier's (lib/device: 16 on a desktop, 4 on a phone).
export function painted(w, h, draw, { srgb = true, repeat = null, aniso = null, mips = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  sharpen(t, { aniso });
  t.generateMipmaps = mips;
  if (!mips) t.minFilter = THREE.LinearFilter;
  owned.add(t);
  return t;
}

const hex = (c) => `#${new THREE.Color(c).getHexString()}`;
// a colour `k` of the way to black (k < 0) or white (k > 0)
export function shade(c, k) {
  const col = new THREE.Color(c);
  return hex(k < 0 ? col.lerp(new THREE.Color(0, 0, 0), -k) : col.lerp(new THREE.Color(1, 1, 1), k));
}

// Hull plating: plates of slightly different tones, dark seams between them,
// rivets along the edges, grime collecting low on each plate and scuffs.
// Returns { map, bump, rough } to share between materials.
export function platingMaps(options) {
  return paintPlates(painted, rng, options);
}

// A plated material from platingMaps, repeated `rx` × `ry` times.
export function plated(maps, { rx = 1, ry = 1, color = 0xffffff, metalness = 0.92, bump = 0.6, ...extra } = {}) {
  const rep = (t) => {
    if (!t) return null;
    const c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    owned.add(c);
    return c;
  };
  const finish = rep(maps.rough);
  return new MeshStandardNodeMaterial({ color, map: rep(maps.map), bumpMap: rep(maps.bump), bumpScale: bump, roughnessMap: finish, metalnessMap: finish, roughness: 1, metalness, ...extra });
}

// A console's face: rows of square buttons and round knobs, small labels,
// little grilles and the odd slot, drawn on a dark panel; and its glow (the
// lit buttons, for the emissive map). `lit` is how many of the buttons are
// lit. Returns { map, glow, bump }.
export function consoleMaps(options) {
  return paintConsole(painted, rng, shade, options);
}

// A console's material from consoleMaps; `glow` scales its lit buttons.
export function consoleMat(maps, { glow = 1.6, roughness = 0.78, metalness = 0.85, color = 0xffffff } = {}) {
  return new MeshStandardNodeMaterial({ color, map: maps.map, emissiveMap: maps.glow, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: glow, bumpMap: maps.bump, bumpScale: 0.85, roughnessMap: maps.bump, metalnessMap: maps.bump, roughness, metalness });
}

// A small screen that redraws itself: `draw(ctx, w, h, t)` about `fps` times a
// second while its cockpit is shown. Emissive, so it lights up the dark.
export function screen(w, h, draw, { px = 256, fps = 12, glow = 1.4 } = {}) {
  const ch = Math.round((px * h) / w);
  const c = document.createElement('canvas');
  c.width = px;
  c.height = ch;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  sharpen(tex);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  owned.add(tex);
  draw(g, px, ch, 0);
  const mat = new MeshBasicNodeMaterial({ map: tex, toneMapped: false, color: new THREE.Color(glow, glow, glow) });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  let last = -1;
  return {
    mesh,
    tick(t) {
      const f = Math.floor(t * fps);
      if (f === last) return;
      last = f;
      draw(g, px, ch, t);
      tex.needsUpdate = true;
    },
  };
}

// Status lights: small emissive dots that blink each at its own pace, all
// one draw. `spots` are [x, y, z] in the parent's space; `colors` cycle.
export function blinkers(spots, { size = 0.006, colors = ['#ff4a3d', '#58e07a', '#ffb02e', '#5cc8ff'], seed = 5, normal = [0, 0, 1] } = {}) {
  const r = rng(seed);
  const geo = new THREE.CircleGeometry(size, 10);
  geo.lookAt(new THREE.Vector3(...normal));
  const mat = new MeshBasicNodeMaterial({ toneMapped: false });
  const phase = new Float32Array(spots.length * 2);
  const uTime = uniform(0);
  mat.uniforms = { uTime };
  // (begin_vertex's line: on or off, worked out a vertex, as the GLSL did)
  const aBlink = attribute('aBlink', 'vec2');
  const vOn = step(aBlink.y, fract(uTime.mul(aBlink.x.mul(1.4).add(0.25)).add(aBlink.x.mul(9.1)))).toVarying('vOn');
  // (color_fragment's: the instance's colour, lit or dimmed)
  mat.colorNode = materialColor.mul(mix(0.08, 2.4, vOn));
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  spots.forEach((p, i) => {
    m.makeTranslation(p[0], p[1], p[2]);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.set(colors[i % colors.length]));
    phase[i * 2] = r();
    phase[i * 2 + 1] = 0.25 + r() * 0.6; // how much of the cycle it's dark
  });
  geo.setAttribute('aBlink', new THREE.InstancedBufferAttribute(phase, 2));
  mesh.frustumCulled = false;
  return {
    mesh,
    tick(t) {
      uTime.value = t;
    },
  };
}

// Glass seen from inside: nearly clear face on, a faint tint and reflection
// thickening towards grazing angles, smudges and fine scratches that catch
// the light. Cheap (no transmission pass). Draw it last.
export function glassMat({ tint = '#b9d2e6', opacity = 0.035, rim = 0.14, smudge = 0.5, seed = 9 } = {}) {
  const r = rng(seed);
  const dirt = painted(
    256,
    256,
    (g, W, H) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) {
        const x = r() * W;
        const y = r() * H;
        const rad = 8 + r() * 40;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, `rgba(255,255,255,${0.12 + r() * 0.2})`);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 60; i++) {
        const x = r() * W;
        const y = r() * H;
        const a = r() * Math.PI;
        const l = 4 + r() * 22;
        g.lineWidth = 0.5;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    },
    { srgb: false },
  );
  const mat = new MeshBasicNodeMaterial({ color: tint, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, toneMapped: true });
  const uDirt = texture(dirt);
  const uLight = uniform(new THREE.Color(1, 1, 1));
  mat.uniforms = { uDirt, uLight };
  // (the GLSL's vGN: the geometry's normal in view space, unflipped on the back face; abs() makes it either way)
  const vGN = transformNormalToView(normalLocal).toVarying('vGN');
  const facing = abs(dot(vGN.normalize(), positionViewDirection));
  const fres = pow(float(1).sub(facing), 3);
  const d = uDirt.sample(uv().mul(2)).r;
  mat.colorNode = mix(materialColor.rgb, uLight, d.mul(0.6));
  // (to three places, as the GLSL wrote them in)
  const fixed = (x) => Number(x.toFixed(3));
  mat.opacityNode = float(fixed(opacity)).add(fres.mul(fixed(rim))).add(d.mul(fixed(smudge * 0.12)));
  // how the light outside catches the smudges (the tunnel's blue, the portal's green)
  mat.userData.setLight = (c) => uLight.value.copy(c);
  return mat;
}

// A soft round glow, for lamps, flares and engine light.
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  glowTex = painted(
    128,
    128,
    (g, W) => {
      const gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.18, 'rgba(255,255,255,0.55)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, W);
    },
    { mips: true },
  );
  owned.delete(glowTex); // kept for the whole visit
  return glowTex;
}

export function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new SpriteNodeMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  return s;
}

// A tube along points (a Catmull-Rom curve through them).
export function tubeAlong(points, radius, { segs = 32, radial = 8, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  return new THREE.TubeGeometry(curve, segs, radius, radial, closed);
}

// A rounded box (a box with its edges bevelled), for consoles and seats.
export function roundedBox(w, h, d, r = 0.02, seg = 3) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.9, bevelSegments: seg, curveSegments: seg * 2 });
  geo.translate(0, 0, -(d - r * 2) / 2);
  return geo;
}

// Planar UVs for a geometry, from its own x/y (or another pair of axes),
// scaled so one unit of texture covers `size` units of model.
export function planarUV(geo, { axes = ['x', 'y'], size = 1 } = {}) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const a = axes.map((k) => ({ x: 0, y: 1, z: 2 })[k]);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.array[i * 3 + a[0]] / size;
    uv[i * 2 + 1] = pos.array[i * 3 + a[1]] / size;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

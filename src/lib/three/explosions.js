// What burns: a ship shot down goes up in a blast solved ahead in Houdini
// (scripts/houdini/ships/blast_bake.py) and played here as a flipbook the
// scene lights: its gas's light from six ways (lit by the scene's sun from
// wherever it is and by the ambient round it), its fire's own light,
// coloured by the temperature the bake shows the eye (a blackbody's colours,
// ./fx/blastPlan.js), and its frames slid along their motion so its 48
// frames play smooth. In vacuum (the universe) the gas swells evenly with no
// rise and thins fast, and its sparks fly straight and never slow; in air
// the ball climbs and the sparks slow and fall. Every level plays it: the
// lower ones load smaller atlases and fling fewer sparks (the same picture,
// lighter); `pop` is the lighter one.
//
// The card faces the eye and each pixel is drawn at the depth of the ball's
// near side, so a hull through a blast cuts it along a curve, not a straight
// line. Its fire is hotter than white: the scene's bloom makes the light
// round it; nothing is drawn blurred to fake one. Pooled: a few blasts made
// once and reused, a draw a blast and one for all the sparks while they
// play, and nothing after.
//
// createExplosions({ parent, small, pool, level, family, light, kindOf, load })
//   → { burst(at, size, tint), update(dt, camera, height), setMode('full' | 'pop'),
//   active, glows(into), meshes, ready, dispose }:
//   `light` is the scene's sun and ambient ({ key, ambient }: a
//   DirectionalLight and an AmbientLight; none lights it from the eye's
//   upper left); `kindOf(size)` which size of bake a blast `size` across
//   plays (./fx/blastPlan.js's blastKind, in the universe's map units);
//   `glows` what each live blast lights round it ({ at, size, colour,
//   strength }: its fire's colour and how far past white it burns, from its
//   baked heat) for a light of its own (lib/three/light/lightPool.js);
//   `load(name, level)` → Promise<{ pos, neg, mv, meta }> (tests give their own)

import * as THREE from 'three';
import { assetUrl } from '../assetBase';
import { BLASTS, blackbody, blastFiles, blastFrame, blastKind, blastLight, blastTake, sixWay, sparkAt, sparkPlan, tileOf } from './fx/blastPlan';

const RADIUS = 1.1; // the gas's full radius over the blast's size (2.2 times its size across)
const SPARKS = 28; // a blast's, on the full level
const ALBEDO = [0.36, 0.33, 0.3]; // its soot's
const FIRE = 10; // its fire at its hottest, in whites
const SELF = 0.35; // how much its fire lights its own smoke, over its strength
const BB = 8; // the blackbody's steps handed to the shader
const UPPER_LEFT = new THREE.Vector3(-0.5, 0.7, 0.5).normalize();

const BLAST_VERT = /* glsl */ `
uniform float uRadius;
varying vec2 vP;
varying vec3 vCentre;
void main() {
  vP = position.xy;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vCentre = mv.xyz;
  mv.xy += position.xy * uRadius;
  gl_Position = projectionMatrix * mv;
}`;
const BLAST_FRAG = /* glsl */ `
uniform sampler2D uPos;
uniform sampler2D uNeg;
uniform sampler2D uMv;
uniform vec2 uGrid;
uniform vec2 uTileA;
uniform vec2 uTileB;
uniform float uK;
uniform float uMotion;
uniform float uLightTop;
uniform float uHeatTop;
uniform vec3 uSunPos;
uniform vec3 uSunNeg;
uniform vec3 uSunCol;
uniform vec3 uAmb;
uniform vec3 uAlbedo;
uniform vec3 uTint;
uniform float uFire;
uniform float uSelf;
uniform float uFade;
uniform vec2 uSpin;
uniform float uRadius;
uniform float uHalf;
uniform vec3 uBB[${BB}];
varying vec2 vP;
varying vec3 vCentre;
vec2 tileUv(vec2 tile, vec2 q) {
  return vec2((tile.x + q.x) / uGrid.x, (uGrid.y - 1.0 - tile.y + q.y) / uGrid.y);
}
vec3 bb(float u) {
  float x = clamp(u, 0.0, 1.0) * float(${BB - 1});
  int i = int(floor(x));
  return mix(uBB[i], uBB[min(i + 1, ${BB - 1})], fract(x));
}
void main() {
  // the card's point in the bake's frame: turned back by the card's spin
  vec2 p = vec2(vP.x * uSpin.x + vP.y * uSpin.y, -vP.x * uSpin.y + vP.y * uSpin.x);
  vec2 q = p * 0.5 + 0.5;
  if (any(lessThan(q, vec2(0.004))) || any(greaterThan(q, vec2(0.996)))) discard;
  // each frame slid along its gas's motion toward the moment between them
  vec2 vA = (texture2D(uMv, tileUv(uTileA, q)).rg * 2.0 - 1.0) * uMotion;
  vec2 vB = (texture2D(uMv, tileUv(uTileB, q)).rg * 2.0 - 1.0) * uMotion;
  vec2 qa = clamp(q - vA * uK, 0.004, 0.996);
  vec2 qb = clamp(q + vB * (1.0 - uK), 0.004, 0.996);
  vec4 P = mix(texture2D(uPos, tileUv(uTileA, qa)), texture2D(uPos, tileUv(uTileB, qb)), uK);
  vec4 N = mix(texture2D(uNeg, tileUv(uTileA, qa)), texture2D(uNeg, tileUv(uTileB, qb)), uK);
  float seenT = mix(texture2D(uMv, tileUv(uTileA, qa)).a, texture2D(uMv, tileUv(uTileB, qb)).a, uK);
  // the six ways it was lit (sqrt-encoded), weighed by where the sun is
  vec3 lp = P.rgb * P.rgb * uLightTop;
  vec3 ln = N.rgb * N.rgb * uLightTop;
  float sun = dot(lp, uSunPos) + dot(ln, uSunNeg);
  float around = (lp.r + lp.g + lp.b + ln.r + ln.g + ln.b) / 6.0;
  float alpha = P.a * uFade;
  vec3 col = uAlbedo * (sun * uSunCol + around * (uAmb + uSelf * bb(0.7)));
  // its fire: the heat the eye sees, the colour of the temperature it sees
  float heat = N.a * N.a * uHeatTop;
  col += bb(seenT) * uTint * heat * uFire;
  gl_FragColor = vec4(col * uFade, alpha);
  // at the depth of the ball's near side (the gas's own radius is uRadius / uHalf)
  float rg = uRadius / uHalf;
  vec2 off = vP * uRadius;
  float dz = sqrt(max(0.0, rg * rg - dot(off, off)));
  vec4 clip = projectionMatrix * vec4(vCentre.xy + off, vCentre.z + dz, 1.0);
  gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);
}`;

// the sparks: each a streak from where it was a shutter ago to where it is,
// at least a pixel wide (and dimmer by as much as it was widened)
const SPARK_VERT = /* glsl */ `
attribute vec3 aHead;
attribute vec3 aTail;
attribute vec2 aHW;
uniform float uPixel;
varying float vHeat;
varying vec2 vUv;
void main() {
  vec4 h = modelViewMatrix * vec4(aHead, 1.0);
  vec4 t = modelViewMatrix * vec4(aTail, 1.0);
  vec2 d = h.xy / max(-h.z, 1e-4) - t.xy / max(-t.z, 1e-4);
  vec2 dir = length(d) > 1e-6 ? normalize(d) : vec2(1.0, 0.0);
  vec2 n = vec2(-dir.y, dir.x);
  float along = position.x * 0.5 + 0.5;
  vec4 p = mix(t, h, along);
  float w = max(aHW.y, uPixel * max(-p.z, 1e-4) * 0.75);
  p.xy += n * position.y * w + dir * position.x * w;
  vHeat = aHW.x * aHW.y / w;
  vUv = vec2(along, position.y);
  gl_Position = projectionMatrix * p;
}`;
const SPARK_FRAG = /* glsl */ `
uniform vec3 uBB[${BB}];
varying float vHeat;
varying vec2 vUv;
vec3 bb(float u) {
  float x = clamp(u, 0.0, 1.0) * float(${BB - 1});
  int i = int(floor(x));
  return mix(uBB[i], uBB[min(i + 1, ${BB - 1})], fract(x));
}
void main() {
  float across = exp(-vUv.y * vUv.y * 3.0);
  float head = mix(0.2, 1.0, vUv.x);
  float k = across * head;
  gl_FragColor = vec4(bb(0.25 + 0.6 * clamp(vHeat, 0.0, 1.0)) * vHeat * (2.0 + 14.0 * vHeat) * k, 0.0);
}`;

const bbTable = () => Array.from({ length: BB }, (_, i) => new THREE.Color(...blackbody(i / (BB - 1))));

// a take's atlases and JSON: decoded as they are (no premultiplying: their alphas carry heat and temperature)
function loadBlast(name, level) {
  const files = blastFiles(name, level);
  const bitmaps = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const tex = (url) =>
    new Promise((resolve, reject) =>
      bitmaps.load(
        assetUrl(url),
        (bitmap) => {
          const t = new THREE.Texture(bitmap);
          t.flipY = false;
          t.colorSpace = THREE.NoColorSpace;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.generateMipmaps = true;
          t.needsUpdate = true;
          resolve(t);
        },
        undefined,
        reject,
      ),
    );
  return Promise.all([tex(files.pos), tex(files.neg), tex(files.mv), fetch(assetUrl(files.meta)).then((r) => r.json())]).then(([pos, neg, mv, meta]) => ({ pos, neg, mv, meta }));
}

export function createExplosions({ parent, small = false, pool = 6, level = small ? 'low' : 'high', family = 'vacuum', light = null, kindOf = blastKind, load = loadBlast, library = BLASTS } = {}) {
  const n = small ? Math.max(2, Math.floor(pool / 2)) : pool;
  const quad = new THREE.PlaneGeometry(2, 2);
  const takes = new Map(); // name → { pos, neg, mv, meta } once loaded
  const names = Object.values(library[family] ?? {}).flatMap((list, i) => list.map((t) => `${family}-${Object.keys(library[family])[i]}-${t}`));
  const ready = Promise.all(names.map((name) => load(name, level).then((got) => takes.set(name, got), () => null))).then(() => takes.size);
  const table = bbTable();
  const blasts = Array.from({ length: n }, () => {
    const u = {
      uPos: { value: null }, uNeg: { value: null }, uMv: { value: null }, uGrid: { value: new THREE.Vector2(1, 1) }, uTileA: { value: new THREE.Vector2() }, uTileB: { value: new THREE.Vector2() },
      uK: { value: 0 }, uMotion: { value: 0 }, uLightTop: { value: 1 }, uHeatTop: { value: 1 }, uSunPos: { value: new THREE.Vector3() }, uSunNeg: { value: new THREE.Vector3() },
      uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uAlbedo: { value: new THREE.Color(...ALBEDO) }, uTint: { value: new THREE.Color(1, 1, 1) },
      uFire: { value: FIRE }, uSelf: { value: 0 }, uFade: { value: 1 }, uSpin: { value: new THREE.Vector2(1, 0) }, uRadius: { value: 0 }, uHalf: { value: 1.6 }, uBB: { value: table },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: BLAST_VERT, fragmentShader: BLAST_FRAG, uniforms: u, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false });
    const mesh = new THREE.Mesh(quad, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.name = 'blast';
    parent?.add(mesh);
    return { mesh, u, live: false, t: 0, size: 0, tint: null, name: null, rate: 1, spin: 0, at: new THREE.Vector3(), sparks: [] };
  });
  // every blast's sparks, one draw
  const most = SPARKS * n;
  const sparkGeo = new THREE.InstancedBufferGeometry();
  sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  sparkGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const head = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  const tail = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  const hw = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2);
  for (const a of [head, tail, hw]) a.setUsage(THREE.DynamicDrawUsage);
  sparkGeo.setAttribute('aHead', head);
  sparkGeo.setAttribute('aTail', tail);
  sparkGeo.setAttribute('aHW', hw);
  sparkGeo.instanceCount = 0;
  const sparkMat = new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: { uPixel: { value: 0.001 }, uBB: { value: table } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const sparks = new THREE.Mesh(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  sparks.visible = false;
  sparks.renderOrder = 7;
  sparks.name = 'blast-sparks';
  parent?.add(sparks);

  let mode = 'full';
  let next = 0;
  let rand = 0x9e3779b9;
  const r = () => {
    rand = (rand * 1664525 + 1013904223) >>> 0;
    return rand / 4294967296;
  };
  const toSun = new THREE.Vector3();
  const sunCol = new THREE.Color();
  const amb = new THREE.Color();
  const at3 = [0, 0, 0];

  const lightOf = (b, t) => {
    const meta = takes.get(b.name)?.meta;
    if (!meta) return null;
    const l = blastLight(meta, t, b.rate);
    const k = b.tint ? 0.3 : 0;
    const tint = b.tint ?? [1, 1, 1];
    return { strength: l.strength, colour: [l.colour[0] * (1 - k + k * tint[0]), l.colour[1] * (1 - k + k * tint[1]), l.colour[2] * (1 - k + k * tint[2])] };
  };

  return {
    // `at` in the parent's space; `size` across, the parent's units; `tint` [r, g, b] or null
    burst(at, size, tint = null) {
      if (!(size > 0)) return;
      const name = blastTake(library, family, kindOf(size), r());
      if (!name) return;
      const b = blasts[next];
      next = (next + 1) % n;
      Object.assign(b, { live: true, t: 0, size, tint, name, rate: 0.92 + r() * 0.16, spin: r() * Math.PI * 2 });
      b.at.copy(at);
      b.mesh.position.copy(at);
      b.sparks = sparkPlan(size, family, r, mode === 'pop' || small ? SPARKS / 2 : SPARKS);
    },
    setMode(m) {
      mode = m === 'pop' ? 'pop' : 'full';
    },
    get active() {
      return blasts.filter((b) => b.live).length;
    },
    get ready() {
      return ready;
    },
    glows(into = []) {
      into.length = 0;
      for (const b of blasts) {
        if (!b.live) continue;
        const l = lightOf(b, b.t);
        if (l && l.strength > 0) into.push({ at: b.at, size: b.size, colour: l.colour, strength: l.strength });
      }
      return into;
    },
    update(dt, camera = null, height = globalThis.innerHeight ?? 1080) {
      // the sun and the ambient, in the eye's frame
      if (camera) {
        if (light?.key) {
          toSun.copy(light.key.position);
          if (light.key.target) toSun.sub(light.key.target.position);
          toSun.normalize();
        } else toSun.copy(UPPER_LEFT).applyQuaternion(camera.quaternion);
        toSun.transformDirection(camera.matrixWorldInverse);
        // (a pixel's height a unit from the eye: the sparks are never drawn thinner than it)
        sparkMat.uniforms.uPixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 50) / 2)) / Math.max(1, height);
      } else toSun.copy(UPPER_LEFT);
      // (a light's irradiance over pi: what a white matte surface facing it gives back, as the bake's were lit by pi)
      if (light?.key) sunCol.copy(light.key.color).multiplyScalar(light.key.intensity / Math.PI);
      else sunCol.setRGB(0.75, 0.73, 0.7);
      if (light?.ambient) amb.copy(light.ambient.color).multiplyScalar(light.ambient.intensity);
      else amb.setRGB(0.08, 0.09, 0.12);
      let ns = 0;
      for (const b of blasts) {
        if (b.live) b.t += dt;
        const take = b.live ? takes.get(b.name) : null;
        const meta = take?.meta;
        if (b.live && meta && blastFrame(meta, b.t, b.rate).done) b.live = false;
        // (a blast whose take is still loading waits for it; one never loaded is gone in two seconds)
        if (b.live && !meta && b.t > 2) b.live = false;
        b.mesh.visible = Boolean(b.live && meta);
        if (!b.live) continue;
        // its sparks, whether its take is here or not
        at3[0] = b.at.x;
        at3[1] = b.at.y;
        at3[2] = b.at.z;
        for (const s of b.sparks) {
          const now = sparkAt(s, at3, b.t, family);
          if (now.heat <= 0.01) continue;
          head.setXYZ(ns, ...now.head);
          tail.setXYZ(ns, ...now.tail);
          hw.setXY(ns, now.heat, now.width);
          ns++;
        }
        if (!meta) continue;
        const f = blastFrame(meta, b.t, b.rate);
        const u = b.u;
        u.uPos.value = take.pos;
        u.uNeg.value = take.neg;
        u.uMv.value = take.mv;
        u.uGrid.value.set(meta.cols, meta.rows);
        u.uTileA.value.set(...tileOf(meta, f.a));
        u.uTileB.value.set(...tileOf(meta, f.b));
        u.uK.value = f.k;
        u.uMotion.value = meta.motion;
        u.uLightTop.value = meta.light;
        u.uHeatTop.value = 1;
        u.uHalf.value = meta.halfWidth;
        u.uRadius.value = RADIUS * b.size * meta.halfWidth;
        u.uSpin.value.set(Math.cos(b.spin), Math.sin(b.spin));
        const w = sixWay([toSun.x, toSun.y, toSun.z], b.spin);
        u.uSunPos.value.set(...w.pos);
        u.uSunNeg.value.set(...w.neg);
        u.uSunCol.value.copy(sunCol);
        u.uAmb.value.copy(amb);
        const l = lightOf(b, b.t);
        u.uSelf.value = SELF * (l?.strength ?? 0);
        if (b.tint) u.uTint.value.setRGB(0.7 + 0.3 * b.tint[0], 0.7 + 0.3 * b.tint[1], 0.7 + 0.3 * b.tint[2]);
        else u.uTint.value.setRGB(1, 1, 1);
        // (and out in its last tenth, so it never stops on a frame)
        u.uFade.value = Math.min(1, (meta.frames - 1 - b.t * meta.fps * b.rate) / (0.1 * meta.frames));
      }
      sparkGeo.instanceCount = ns;
      sparks.visible = ns > 0;
      head.needsUpdate = tail.needsUpdate = hw.needsUpdate = true;
    },
    // for the warm-up: every blast's and the sparks' shader made before the
    // first fight (they're hidden until then)
    get meshes() {
      return [...blasts.map((b) => b.mesh), sparks];
    },
    dispose() {
      for (const b of blasts) {
        b.mesh.removeFromParent();
        b.mesh.material.dispose();
      }
      quad.dispose();
      sparks.removeFromParent();
      sparkGeo.dispose();
      sparkMat.dispose();
      for (const t of takes.values()) for (const k of ['pos', 'neg', 'mv']) t[k]?.dispose?.();
      takes.clear();
    },
  };
}

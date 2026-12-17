// The explosion player without its look (../explosions.js says what it
// draws): the takes' loading, the pool, each blast's frames, light and
// fade, the sparks' flight, with its two materials handed in:
// blastMaterial(table) and sparkMaterial(table) → materials whose `uniforms`
// hold the same names (../explosions.js's GLSL, ./blastNodes.js's nodes),
// `table` the blackbody's BB colours.
//
// createExplosionsWith({ blastMaterial, sparkMaterial }, opts) → what
// ../explosions.js's createExplosions returns
//   (opts.metresOf(size): the dead ship's length in metres from a burst's
//   size, by default the map's (data/hulls.js's MAP_METRE); a take that
//   states its size is played as big and as slow as that ship's fireball,
//   blastPlan.js's blastScale)

import * as THREE from 'three';
import { assetUrl } from '../../assetBase';
import { MAP_METRE } from '../../../data/hulls';
import { BLASTS, blackbody, blastFiles, blastFrame, blastKind, blastCard, blastLight, blastScale, blastTake, sixWay, sparkAt, sparkPlan, tileOf } from './blastPlan';

const RADIUS = 1.1; // the gas's full radius over the blast's size (2.2 times its size across)
const SPARKS = 28; // a blast's, on the full level
const ALBEDO = [0.36, 0.33, 0.3]; // its soot's
const FIRE = 10; // its fire at its hottest, in whites
const SELF = 0.35; // how much its fire lights its own smoke, over its strength
export const BB = 8; // the blackbody's steps handed to the shader
const UPPER_LEFT = new THREE.Vector3(-0.5, 0.7, 0.5).normalize();

export const bbTable = () => Array.from({ length: BB }, (_, i) => new THREE.Color(...blackbody(i / (BB - 1))));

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

export function createExplosionsWith({ blastMaterial, sparkMaterial }, { parent, small = false, pool = 6, level = small ? 'low' : 'high', family = 'vacuum', light = null, kindOf = blastKind, metresOf = (size) => size / MAP_METRE, load = loadBlast, library = BLASTS } = {}) {
  const n = small ? Math.max(2, Math.floor(pool / 2)) : pool;
  const quad = new THREE.PlaneGeometry(2, 2);
  const takes = new Map(); // name → { pos, neg, mv, meta } once loaded
  const names = Object.values(library[family] ?? {}).flatMap((list, i) => list.map((t) => `${family}-${Object.keys(library[family])[i]}-${t}`));
  const ready = Promise.all(names.map((name) => load(name, level).then((got) => takes.set(name, got), () => null))).then(() => takes.size);
  const table = bbTable();
  const blasts = Array.from({ length: n }, () => {
    const mat = blastMaterial(table);
    const u = mat.uniforms;
    u.uAlbedo.value.setRGB(...ALBEDO);
    u.uFire.value = FIRE;
    const mesh = new THREE.Mesh(quad, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.name = 'blast';
    parent?.add(mesh);
    return { mesh, u, live: false, t: 0, size: 0, metres: 0, tint: null, name: null, rate: 1, jitter: 1, scale: undefined, spin: 0, at: new THREE.Vector3(), sparks: [] };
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
  const sparkMat = sparkMaterial(table);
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
      const jitter = 0.92 + r() * 0.16;
      Object.assign(b, { live: true, t: 0, size, metres: metresOf(size), tint, name, rate: jitter, jitter, scale: undefined, spin: r() * Math.PI * 2 });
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
        // (as big and as slow as the dead ship's fireball, once its take says the size it was baked at)
        if (meta && b.scale === undefined) {
          b.scale = blastScale(meta, b.metres);
          b.rate = b.jitter * (b.scale?.rate ?? 1);
        }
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
        // (the card: in metres, as wide as the wider of the two frames it blends, turned to the parent's units by the
        // ship's own size, each frame's tile drawn at its own scale on it; for a take with no stated size, as before)
        const card = b.scale ? blastCard(meta, f.a, f.b, b.scale.s) : null;
        u.uRadius.value = card ? (card.half * b.size) / b.metres : RADIUS * b.size * meta.halfWidth;
        u.uScaleA.value = card?.sa ?? 1;
        u.uScaleB.value = card?.sb ?? 1;
        // (the gas's own radius is the card's over this: a take framed frame by frame nearly fills its card)
        u.uHalf.value = meta.frameMetres ? 1.1 : meta.halfWidth;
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

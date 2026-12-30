// Shared shader-free groundwork core for ./groundwork.js (classic GLSL) and
// ./groundworkNodes.js (node renderer). Neither GLSL nor three/tsl is imported
// here, so a 'nodes' closure reaches zero GLSL and a classic bundle stays small.

import * as THREE from 'three';

const LIT = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isMeshMatcapMaterial);
const materialsOf = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);

function floorBox(floor) {
  const box = new THREE.Box3();
  for (const root of floor) box.expandByObject(root);
  return box;
}

const sunA = new THREE.Vector3();
const sunB = new THREE.Vector3();
function sunDirection(sun, out = new THREE.Vector3()) {
  if (sun?.isDirectionalLight) {
    sun.getWorldPosition(sunA);
    sun.target.getWorldPosition(sunB);
    out.subVectors(sunA, sunB);
  } else if (sun?.isVector3) out.copy(sun);
  else out.set(0.4, 0.8, 0.3);
  if (out.lengthSq() < 1e-9) out.set(0, 1, 0);
  return out.normalize();
}

function meshesUnder(roots, but) {
  const out = [];
  const visit = (o) => {
    if (but.has(o)) return;
    if (o.isMesh) out.push(o);
    for (const c of o.children) visit(c);
  };
  for (const r of roots) visit(r);
  return out;
}

const FOLLOW = 0.17; // about 10°

export function shouldRebake(baked, now, threshold = FOLLOW) {
  if (!baked || !now) return false;
  return baked.angleTo(now) > threshold;
}

function blankMask() {
  const t = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

export function createGroundWorld(
  { BAKE_TIERS, bakeFloorTexture, heightFromPixels, bounceOn, createBlobShadows, floorShadow, setFloorMask, setFloorTime, standIn, matcapFor, canBake: checkBake, prepareScene = null },
  { renderer, scene, floor = [], area = null, sun = null, casters = null, skip = [], movers = [], shade = 0x3a2c22, sunFloor = 0, bounce = {}, height = null, tier = 'mid', matcap = [], lights = null, blobOpacity = 0.75, auto = false, follow = true, clip = false, keepShadows = false, sunPass = false } = {},
) {
  const box = floorBox(floor);
  if (!area) {
    const c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
    const s = box.isEmpty() ? new THREE.Vector3(100, 0, 100) : box.getSize(new THREE.Vector3());
    const w = Math.min(240, s.x || 100);
    const d = Math.min(240, s.z || 100);
    area = { x0: c.x - w / 2, z0: c.z - d / 2, w, d };
  }
  const range = box.isEmpty() ? [-1, 1] : [box.min.y - 0.5, box.max.y + 0.5];
  const roots = casters ?? [scene];
  const hemi = (() => {
    let h = null;
    scene.traverse((o) => (!h && o.isHemisphereLight ? (h = o) : null));
    return h;
  })();
  const sunLight = sun?.isDirectionalLight ? sun : null;

  const hadShadows = renderer.shadowMap?.enabled;
  const canBake = Boolean(checkBake(renderer));
  prepareScene?.(scene);
  if (!keepShadows && !sunPass && canBake) {
    if (renderer.shadowMap) renderer.shadowMap.enabled = false;
    scene.traverse((o) => {
      if (o.isLight && o.castShadow) o.castShadow = false;
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        if (hadShadows) for (const m of materialsOf(o)) m.needsUpdate = true;
      }
    });
  }

  const blank = blankMask();
  const mask = { areas: [{ texture: blank, ...area }], times: [{ tod: 0.5, channel: keepShadows ? 3 : 0 }], shade: new THREE.Color(shade), sunFloor, range };
  setFloorTime(mask, 0.5, 1);

  const floorMeshes = new Set();
  for (const r of floor) r.traverse((o) => o.isMesh && floorMeshes.add(o));
  const moverRoots = new Set(movers.map((m) => m.object).filter(Boolean));
  const skipRoots = new Set(skip.filter(Boolean));

  if (matcap.length && canBake) {
    const rig = lights ?? { sun: sunLight, hemi };
    const swapped = new Map();
    for (const o of meshesUnder(matcap, new Set([...floorMeshes, ...moverRoots]))) {
      if (floorMeshes.has(o)) continue;
      const mats = materialsOf(o).map((m) => {
        if (!swapped.has(m)) swapped.set(m, matcapFor(m, renderer, rig));
        return swapped.get(m);
      });
      o.material = Array.isArray(o.material) ? mats : mats[0];
    }
  }

  for (const o of floorMeshes) for (const m of materialsOf(o)) floorShadow(m, mask);
  const bounceColor = bounce === false ? null : bounce.color?.isColor ? bounce.color : bounce.color != null ? new THREE.Color(bounce.color) : (hemi?.groundColor ?? new THREE.Color(0x8a6a4a));
  const bounced = [];
  const bounceMat = (m) => {
    if (!bounceColor || !LIT(m) || m.userData?.bounce) return;
    bounceOn(m, { color: bounceColor, strength: bounce.strength, height: bounce.height, mask });
    bounced.push(m.userData.bounce);
  };
  const staticMats = new Set();
  const stood = [];
  const notStatic = new Set([...floorMeshes, ...moverRoots, ...skipRoots]);
  for (const o of meshesUnder(roots, notStatic)) for (const m of materialsOf(o)) staticMats.add(m);
  for (const m of staticMats) bounceMat(m);
  const groundMover = (root) => {
    for (const o of meshesUnder([root], new Set())) {
      if (!sunPass) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
      for (const m of materialsOf(o)) {
        bounceMat(m);
        if (LIT(m) && !staticMats.has(m) && !m.userData?.standIn) {
          standIn(m, mask);
          stood.push(m.userData.standIn);
          if (landed) m.userData.standIn.uMoverRange.value.set(landed.range[0] - 2, landed.range[1] + 8);
        }
      }
    }
  };
  let landed = null;
  for (const r of moverRoots) groundMover(r);

  let baked = null;
  const low = box.isEmpty() ? 0 : box.min.y;
  const floorAt = height ?? ((x, z) => (baked ? (heightFromPixels(baked.pixels, baked.size, baked.area, baked.range, x, z) ?? low) : low));
  const blobs = createBlobShadows({ color: mask.shade, max: Math.max(16, movers.length + 16), ground: floorAt, opacity: blobOpacity });
  scene.add(blobs.mesh);
  const tracked = movers.filter((m) => m.object).map((m) => ({ object: m.object, size: m.size ?? [1, 1], lift: m.lift ?? 0, contact: m.contact ?? null }));
  let active = true;
  const sunDir = new THREE.Vector3();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const shown = (o) => {
    let x = o;
    for (; x.parent; x = x.parent) if (!x.visible) return false;
    return x === scene && x.visible;
  };

  let disposed = false;
  let job = null;
  let on = true;
  let keptTex = null;
  const keptStrength = new Map();
  const floorU = () => {
    for (const o of floorMeshes) for (const m of materialsOf(o)) if (m.userData?.floorShadow) return m.userData.floorShadow;
    return null;
  };
  let abort = null;
  const stats = { ms: 0, passes: 0, baked: false, started: false };
  let bakedDir = null;

  const land = (result) => {
    if (disposed) {
      result.dispose();
      return false;
    }
    const old = landed;
    landed = result;
    baked = result.pixels ? result : null;
    setFloorMask(mask, 0, result.texture);
    if (!on) {
      keptTex = result.texture;
      const fu = floorU();
      if (fu) fu.uMask.value[0] = blank;
    }
    for (const u of bounced) {
      if (u.uBounceMask) u.uBounceMask.value = result.texture;
      u.uBounceRange?.value.set(result.range[0], result.range[1]);
    }
    for (const u of stood) u.uMoverRange.value.set(result.range[0] - 2, result.range[1] + 8);
    old?.dispose();
    Object.assign(stats, { ms: result.ms, passes: result.passes, baked: true, landedAt: Math.round(performance.now()) });
    return true;
  };

  const bake = () => {
    if (job) return job;
    if (disposed) return Promise.resolve(false);
    abort = { aborted: false };
    stats.started = true;
    stats.startedAt = Math.round(performance.now());
    bakedDir = sunDirection(sun, new THREE.Vector3());
    const preset = BAKE_TIERS[tier] ?? BAKE_TIERS.mid;
    job = bakeFloorTexture(renderer, scene, {
      area,
      floor,
      casters: roots,
      skip: [...skipRoots, ...moverRoots, blobs.mesh],
      sun: keepShadows ? null : bakedDir.clone(),
      size: preset.size,
      sunSamples: preset.sun,
      skySamples: preset.sky,
      shadowSize: preset.shadow,
      range,
      signal: abort,
    })
      .then((result) => (result ? land(result) : false))
      .catch(() => false)
      .finally(() => {
        job = null;
      });
    return job;
  };

  return {
    mask,
    blobs,
    stats,
    bake,
    get enabled() {
      return on;
    },
    set enabled(v) {
      const want = Boolean(v);
      if (want === on) return;
      on = want;
      const fu = floorU();
      if (!on) {
        keptTex = fu?.uMask.value[0] ?? null;
        if (fu) fu.uMask.value[0] = blank;
        for (const u of bounced) {
          keptStrength.set(u, u.uBounceStrength.value);
          u.uBounceStrength.value = 0;
        }
        blobs.mesh.visible = false;
      } else {
        if (fu && keptTex) fu.uMask.value[0] = keptTex;
        for (const u of bounced) if (keptStrength.has(u)) u.uBounceStrength.value = keptStrength.get(u);
        blobs.mesh.visible = true;
      }
    },
    rebake(next) {
      if (next) sun = next;
      if (abort) abort.aborted = true;
      const pending = job;
      return (pending ?? Promise.resolve()).then(() => bake());
    },
    track(object, size = [1, 1], { lift = 0, contact = null } = {}) {
      if (!object || tracked.some((t) => t.object === object)) return;
      groundMover(object);
      tracked.push({ object, size, lift, contact });
    },
    untrack(object) {
      const i = tracked.findIndex((t) => t.object === object);
      if (i >= 0) tracked.splice(i, 1);
    },
    update() {
      blobs.setSun(sunDirection(sun, sunDir), sunDir.y > 0.05 ? 1 : 0.5);
      if (auto && !stats.started) {
        if (floor.every((f) => shown(f))) bake();
      } else if (follow && !keepShadows && !job && stats.baked && floor.every((f) => shown(f)) && shouldRebake(bakedDir, sunDir)) bake();
      blobs.clear();
      if (clip && !floor.every((f) => shown(f))) {
        if (active) for (const t of tracked) if (t.contact) t.contact.visible = true;
        active = false;
        return;
      }
      active = true;
      let i = 0;
      for (const t of tracked) {
        if (t.contact) t.contact.visible = true;
        if (!shown(t.object)) continue;
        t.object.getWorldPosition(p);
        if (clip && !(p.x >= area.x0 && p.x <= area.x0 + area.w && p.z >= area.z0 && p.z <= area.z0 + area.d)) continue;
        t.object.getWorldQuaternion(q);
        e.setFromQuaternion(q, 'YXZ');
        const above = p.y - floorAt(p.x, p.z) - t.lift;
        if (above < -2) continue;
        blobs.set(i++, p, Math.max(0, above), 0, t.size, e.y);
        if (t.contact) t.contact.visible = false;
      }
    },
    dispose() {
      disposed = true;
      if (abort) abort.aborted = true;
      blobs.mesh.removeFromParent();
      blobs.dispose();
      landed?.dispose();
      landed = null;
      blank.dispose();
    },
  };
}

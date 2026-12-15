// The system’s first sun, using the map’s ship-sized PCF shadow. A capital
// beside the camera gets the same light and depth pass as the ship you fly.
// Fit after both have moved, before the space pass. Neither the sun’s
// position nor the direction read by the cockpit and the house look moves.
import * as THREE from 'three';
import { createHeroShadow, fitOf, heroSignature, heroSphere, shadowRoles } from '../../lib/three/light/heroShadow';
import { SIZE } from './battles';

const SIZES = { low: 512, mid: 1024, high: 2048, ultra: 4096 };
const takes = (o) => shadowRoles(o.material).receive;

// A part modelled as one open sheet (a fin, a wing's skin, a panel) casts
// nothing under three's default, which draws a one-sided material's back faces
// into the map: its front is toward the sun. A 3 m sheet over a slab darkened no
// pixel so (scripts/hull-acne.mjs). So a material only open parts wear (OPEN or
// more of its edges, vertices welded by place, owned by one triangle) casts
// from both sides. Its lit face then goes into the map too and acned on itself,
// up to 88% of it (a 25° sun, 4,096), on the texel's normal offset alone; in a
// depth material of its own pushed back by its slope (SHEET_DEPTH: three keeps
// a custom one's offset and sets only its side) it acned on none, at any sun or
// size. A closed hull keeps the back faces and three's own depth pass, and so
// does a sheet that shares a closed part's material: three takes the shadow's
// side from the material drawn, even over a custom depth material.
export const OPEN = 0.02;
export const SHEET_DEPTH = { factor: 4, units: 4 };
// (one a material: three writes the drawn material's map and cut-out onto a
// custom depth material at each draw but makes its shader once, so a grille
// sharing a plain sheet's would cast solid. A depth material is the mesh's,
// not each of its materials': a mesh with an array of them takes its first
// open one's for every group, so its groups' cut-outs share one shader and its
// closed groups take the offset too, their side still the back faces)
const sheetDepths = new WeakMap();
export function sheetDepthMaterial(material) {
  if (!sheetDepths.has(material)) sheetDepths.set(material, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, polygonOffset: true, polygonOffsetFactor: SHEET_DEPTH.factor, polygonOffsetUnits: SHEET_DEPTH.units }));
  return sheetDepths.get(material);
}

const shares = new WeakMap();
export function openShare(geometry) {
  if (shares.has(geometry)) return shares.get(geometry);
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const n = index ? index.count : pos.count;
  const ids = new Map();
  const id = (i) => {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    if (!ids.has(k)) ids.set(k, ids.size);
    return ids.get(k);
  };
  const edges = new Map();
  for (let t = 0; t + 2 < n; t += 3) {
    const v = [0, 1, 2].map((j) => id(index ? index.getX(t + j) : t + j));
    for (let j = 0; j < 3; j++) {
      const a = v[j];
      const b = v[(j + 1) % 3];
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  let alone = 0;
  for (const c of edges.values()) if (c === 1) alone++;
  const share = edges.size ? alone / edges.size : 0;
  shares.set(geometry, share);
  return share;
}

function castBothSides(group) {
  const open = new Map();
  group.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    const isOpen = openShare(o.geometry) >= OPEN;
    for (const m of [].concat(o.material)) if (m.side === THREE.FrontSide && (m.shadowSide == null || m.userData.bothSides)) open.set(m, (open.get(m) ?? true) && isOpen);
  });
  for (const [m, only] of open) {
    if (!only) continue;
    m.shadowSide = THREE.DoubleSide;
    m.userData.bothSides = true;
  }
  group.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh || o.customDepthMaterial !== undefined) return;
    const both = [].concat(o.material).find((m) => m.userData.bothSides);
    if (both) o.customDepthMaterial = sheetDepthMaterial(both);
  });
}

function dress(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    const { cast, receive } = shadowRoles(o.material);
    o.castShadow = cast;
    o.receiveShadow = receive;
  });
  castBothSides(group);
}

// A fitted capital’s origin is its centre and size is its length. Allow
// for the corners of the wings, and skip a whole hidden battle or system.
function shown(holder, scene) {
  for (let o = holder; o; o = o.parent) {
    if (!o.visible) return false;
    if (o === scene) return true;
  }
  return false;
}

export function createHullShadow(renderer, key, detail) {
  const maps = renderer.shadowMap;
  const saved = { enabled: maps.enabled, type: maps.type, needsUpdate: maps.needsUpdate };
  const limit = renderer.capabilities?.maxTextureSize ?? 4096;
  const base = Math.min(SIZES[detail] ?? SIZES.low, limit);
  const shadow = createHeroShadow(key, { size: base });
  const depth = key.shadow;
  const bounds = { at: new THREE.Vector3() };
  const centre = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const dressed = new WeakSet();
  let of, signature, age = 0, size = base;

  maps.enabled = true;
  maps.type = THREE.PCFShadowMap;
  depth.autoUpdate = false;
  depth.intensity = 0;
  depth.needsUpdate = true; // initialise the sampler in the warm-up draw

  function fighter(hero) {
    if (!shown(hero, key.parent)) return null;
    const sig = heroSignature(hero);
    if (of !== hero || sig !== signature || age++ >= 120) {
      of = hero;
      signature = sig;
      age = 0;
      dress(hero);
      heroSphere(hero, bounds, takes);
    }
    if (!bounds.reach) return null;
    hero.updateWorldMatrix(true, false);
    centre.copy(bounds.at).applyMatrix4(hero.matrixWorld);
    return { at: centre.toArray(), r: bounds.reach * hero.matrixWorld.getMaxScaleOnAxis() };
  }

  function capital(camera, slots) {
    camera.getWorldPosition(eye);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let near = Infinity, best = null;
    for (const slot of slots) {
      if (!slot.model || !Object.hasOwn(SIZE, slot.kind) || !shown(slot.model, key.parent)) continue;
      slot.holder.getWorldPosition(sphere.center);
      sphere.radius = 0.6 * slot.size * slot.holder.matrixWorld.getMaxScaleOnAxis();
      const distance = sphere.center.distanceTo(eye);
      if (distance >= near || distance > 3 * sphere.radius || !frustum.intersectsSphere(sphere)) continue;
      near = distance;
      best = { at: sphere.center.toArray(), r: sphere.radius, model: slot.model };
    }
    if (best && !dressed.has(best.model)) {
      dress(best.model); // includes every LOD, and the next cut when it arrives
      dressed.add(best.model);
    }
    return best;
  }

  function sleep() {
    depth.intensity = 0;
    depth.needsUpdate = false;
  }

  return {
    sleep,
    frame(camera, hero, slots) {
      const own = fighter(hero);
      const hull = capital(camera, slots);
      if (!own && !hull) return sleep();
      const fit = own && hull ? fitOf(own, hull, { reach: Infinity }) : own ?? hull;
      maps.enabled = true;
      maps.type = THREE.PCFShadowMap;
      maps.needsUpdate = true;
      shadow.setSize(size);
      shadow.fit(centre.fromArray(fit.at), fit.r);
      depth.intensity = 1;
      depth.needsUpdate = true;
    },
    setStep(step) {
      size = step >= 2 && (detail === 'low' || detail === 'mid') ? base / 2 : base;
    },
    dispose() {
      sleep();
      key.castShadow = false;
      depth.dispose();
      depth.map = null;
      Object.assign(maps, saved);
    },
  };
}

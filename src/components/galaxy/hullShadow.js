// The system’s first sun, using the map’s ship-sized shadow. A capital
// beside the camera gets the same light and depth pass as the ship you fly.
// Fit after both have moved, before the space pass. Neither the sun’s
// position nor the direction read by the cockpit and the house look moves.
// Its edge is the sun's true size (lib/three/light/starShadow.js) and a
// planet's shadow falls on it a point at a time (traced.js, ./eclipse.js):
// both ride lib/three/light/finish.js's compile hook, which a receiving hull
// takes in part (`parts: ['traced']`), nothing of the map's look with them.
import * as THREE from 'three';
import { SHADOW_TYPE, createHeroShadow, fitOf, heroSignature, heroSphere, shadowRoles } from '../../lib/three/light/heroShadow';
import { teachFinish } from '../../lib/three/light/finish';
import { castBothSides } from '../../lib/three/light/sheetShadow';
import { SIZE } from './battles';

// the sun's angular radius as the sky draws it: a disc 0.06 to 0.075 of the half-side (sky.js's SUN_FRAG,
// its middle 0.0675) on a quad SUN_R · 0.11 · size across each half, SUN_R away
export const SUN_DISC = 0.0675 * 0.11;
export const sunAngle = (size = 1) => Math.atan(SUN_DISC * Math.max(0, size));

const SIZES = { low: 512, mid: 1024, high: 2048, ultra: 4096 };
// what of the finish a galaxy hull takes: the traced eclipse and specular anti-aliasing (beside the star's edge)
export const TAKES = Object.freeze(['traced', 'aa']);
const takes = (o) => shadowRoles(o.material).receive;

// (the Star Destroyer's hull reads open, 11% of its edges a single triangle's,
// so the sheet rules would cast all of it from both sides: unmeasured on a hull
// that size, so it keeps three's back faces until its own lane measures it)
function dress(group, detail, { sheets = true } = {}) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    const { cast, receive } = shadowRoles(o.material);
    o.castShadow = cast;
    o.receiveShadow = receive;
    if (receive) for (const m of [o.material].flat()) teachFinish(m, { parts: TAKES, pcss: detail });
  });
  if (sheets) castBothSides(group);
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
  maps.type = SHADOW_TYPE;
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
      dress(hero, detail);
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
      best = { at: sphere.center.toArray(), r: sphere.radius, model: slot.model, kind: slot.kind };
    }
    if (best && !dressed.has(best.model)) {
      dress(best.model, detail, { sheets: best.kind !== 'destroyer' }); // includes every LOD, and the next cut when it arrives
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
    // sun: the first sun's size (systems.js's `size`), for its edge
    frame(camera, hero, slots, sun = 1) {
      const own = fighter(hero);
      const hull = capital(camera, slots);
      if (!own && !hull) return sleep();
      const fit = own && hull ? fitOf(own, hull, { reach: Infinity }) : own ?? hull;
      maps.enabled = true;
      maps.type = SHADOW_TYPE;
      maps.needsUpdate = true;
      shadow.setSize(size);
      shadow.star(sunAngle(sun));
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

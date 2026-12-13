// The cabin rig's lights (rig.js says what they are each frame): a key and a
// fill, directional, a sky-and-floor hemisphere, and the practicals, point
// lights at the lamps that are really there, as many as the tier lights.
//
//   createRigLights({ kind, tier, lamps, over, shadows }) → { group, look,
//     apply(input), lamps (the lit ones), dispose() }
//   lamps: [{ at: [x, y, z], range, share }] (where each lamp is, how far it
//   reaches and its share of the look's strength), most important first;
//   over: the station's own look (its glass), laid on the ship's (rig.js's lookOf)
//   apply(input): rig.js's stepRig input; the state set is returned
//
// bindRig(handles, kind, { full }) → { apply(input), dispose() }: a cockpit's
//   own lights driven by the same rig, each kept at the strength its cockpit
//   gives it this frame and turned, coloured and scaled from there (the key
//   round its target toward the star, at the map's share of `full`, through
//   the glass; the fill toward the map's; the hemisphere by the exposure and
//   the look's `cabHemi`; the practicals by the flicker, the alarm and the
//   exposure, pulled red by the alarm). handles: { key, fill, hemi, practicals }
//   from the cockpit's build; any may be missing.
// shipLight(light, ship) → { key, fill }: the map's lights (toward each, in the
//   world's axes, the map turned by `yaw`) in the ship's own frame, as the rig takes them

import * as THREE from 'three';
import { kelvin, lookOf, practicalsFor, stepRig } from './rig';

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const shipQ = new THREE.Quaternion();
const yawQ = new THREE.Quaternion();
const euler = new THREE.Euler();
const tmp = new THREE.Vector3();
const ZERO = new THREE.Vector3();

export function shipLight(light, ship) {
  shipQ.setFromEuler(euler.set(ship.pitch || 0, ship.heading || 0, -(ship.bank || 0), 'YXZ'));
  yawQ.setFromAxisAngle(Y_AXIS, light.yaw ?? 0).multiply(shipQ).invert();
  const rgb = (c) => [c.r, c.g, c.b];
  return {
    key: { dir: tmp.copy(light.key).applyQuaternion(yawQ).toArray(), colour: rgb(light.keyColour), intensity: light.keyIntensity },
    fill: { dir: tmp.copy(light.fill).applyQuaternion(yawQ).toArray(), colour: rgb(light.fillColour), intensity: light.fillIntensity },
  };
}

export function bindRig(handles = {}, kind = null, { full = 1 } = {}) {
  const look = lookOf(kind);
  // (a light's strength before the rig: what its cockpit set it to this frame,
  // or, where the cockpit left it alone, what it was before the rig last scaled it)
  const held = (light) => light && { light, base: light.intensity, set: null, colour: light.color.clone(), reach: light.target ? Math.max(1, light.position.distanceTo(light.target.position)) : 4 };
  const key = held(handles.key);
  const fill = held(handles.fill);
  const hemi = held(handles.hemi);
  const floorColour = handles.hemi?.groundColor?.clone();
  const boostColour = new THREE.Color(...look.boost);
  const lamps = (handles.practicals ?? []).filter(Boolean).map(held);
  const alarmColour = new THREE.Color().setRGB(...look.alarm.colour);
  const fillColour = new THREE.Color();
  const scale = (h, k) => {
    if (h.set !== null && h.light.intensity !== h.set) h.base = h.light.intensity;
    h.light.intensity = h.set = h.base * k;
  };
  let was = null;
  return {
    apply(input) {
      const s = stepRig(was, input, look);
      was = s;
      if (key) {
        const target = key.light.target?.position ?? ZERO;
        key.light.position.copy(target).addScaledVector(tmp.set(...s.key.dir), key.reach);
        key.light.color.setRGB(...s.key.colour);
        scale(key, s.key.intensity / (look.key * full));
      }
      if (fill) {
        const target = fill.light.target?.position ?? ZERO;
        fill.light.position.copy(target).addScaledVector(tmp.set(...s.fill.dir), fill.reach);
        fill.light.color.copy(fill.colour).lerp(fillColour.setRGB(...s.fill.colour), 0.5);
        scale(fill, s.fill.intensity / look.fill);
      }
      if (hemi) {
        if (floorColour) hemi.light.groundColor.copy(floorColour).lerp(boostColour, s.hemi.warmth);
        scale(hemi, s.exposure * (look.cabHemi ?? 1));
      }
      const lampK = s.practical.intensity / look.lamp.intensity;
      for (const lamp of lamps) {
        lamp.light.color.copy(lamp.colour).lerp(alarmColour, s.alarm * 0.85);
        scale(lamp, lampK);
      }
      return s;
    },
    dispose() {
      if (floorColour) hemi.light.groundColor.copy(floorColour);
      for (const h of [key, fill, hemi, ...lamps]) if (h && h.set !== null) h.light.intensity = h.base;
    },
  };
}

export function createRigLights({ kind, tier = 'mid', lamps = [], over = null, shadows = false } = {}) {
  const look = lookOf(kind, over);
  const group = new THREE.Group();
  group.name = 'cabin-rig';
  const key = new THREE.DirectionalLight(0xffffff, 0);
  const fill = new THREE.DirectionalLight(0xffffff, 0);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0);
  key.castShadow = Boolean(shadows);
  if (key.castShadow) {
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.05;
    key.shadow.camera.far = 6;
    for (const side of ['left', 'bottom']) key.shadow.camera[side] = -1.4;
    for (const side of ['right', 'top']) key.shadow.camera[side] = 1.4;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
  }
  group.add(key, key.target, fill, fill.target, hemi);
  const lit = lamps.slice(0, practicalsFor(tier, lamps.length)).map((lamp) => {
    const light = new THREE.PointLight(0xffffff, 0, lamp.range ?? 2.2, 2);
    light.position.set(...lamp.at);
    group.add(light);
    return { light, share: lamp.share ?? 1, accent: Boolean(lamp.accent) };
  });
  let was = null;
  const colour = new THREE.Color();
  return {
    group,
    look,
    lamps: lit,
    probeLamps: lamps.map(({ at, accent, share = 1 }) => ({
      at,
      colour: ((accent && look.accent) || kelvin(look.lamp.kelvin)).map((v) => v * look.lamp.intensity * share),
    })),
    apply(input) {
      const s = stepRig(was, input, look);
      was = s;
      key.position.set(...s.key.dir).multiplyScalar(4);
      key.color.setRGB(...s.key.colour);
      key.intensity = s.key.intensity;
      fill.position.set(...s.fill.dir).multiplyScalar(4);
      fill.color.setRGB(...s.fill.colour);
      fill.intensity = s.fill.intensity;
      hemi.color.setRGB(...s.hemi.sky);
      hemi.groundColor.setRGB(...s.hemi.ground);
      hemi.intensity = s.hemi.intensity;
      for (const lamp of lit) {
        // (an instrument's lamp keeps the look's accent, unless the alarm's pulsing)
        lamp.light.color.setRGB(...s.practical.colour);
        if (lamp.accent && s.practical.accent) {
          lamp.light.color.setRGB(...s.practical.accent).lerp(colour.setRGB(...look.alarm.colour), s.alarm * 0.85);
        }
        lamp.light.intensity = s.practical.intensity * lamp.share;
      }
      return s;
    },
    dispose() {
      key.shadow?.map?.dispose();
      group.removeFromParent();
    },
  };
}

// What is seen through a shop's window on Hogsmeade's street, drawn along
// the ray from the eye so it is the street beyond the pane, not a picture on
// it (it moves against the frame as you walk past, as a view does): the sky
// by the hour, and below it the far side's roofs, walls and lit windows, the
// setts; through old glass that wavers a little, with the room's own warm
// light caught faintly on the pane where you see it slantwise. Unlit: it is
// the light coming in. Where it stood, a pane was one flat colour.
//
//   paneMaterial({ hour, grime, warm }) → MeshBasicNodeMaterial
//     grime: 0 clean … 1 the Hog's Head's   warm: the room's lamplight, caught on the glass
//   dayOf(hour) → 0 night … 1 day (dawn and dusk between)
//
// (TSL's hash takes its seed as a whole number: small ones give values near nought and negative ones nought, so
// the seeds here are scaled and offset well clear of both)

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, atan, cameraPosition, color, dot, float, floor, fract, hash, mix, mx_noise_float, normalWorld, normalize, positionWorld, pow, smoothstep, uniform, vec3 } from 'three/tsl';

export const dayOf = (h) => Math.min(Math.max((h - 5.5) / 2.5, 0), 1) * Math.min(Math.max((20.5 - h) / 2.5, 0), 1);

export function paneMaterial({ hour = 14, grime = 0, warm = '#ffcf98' } = {}) {
  const m = new MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide });
  m.userData.noHouse = true;
  const uDay = uniform(dayOf(hour));
  // the ray through the pane, bent a little by the old glass's waves
  const ray = normalize(positionWorld.sub(cameraPosition));
  const wave = vec3(mx_noise_float(positionWorld.mul(11)), mx_noise_float(positionWorld.mul(11).add(7.3)), 0).mul(0.012);
  const d = normalize(ray.add(wave));
  const el = d.y;
  const az = atan(d.x, d.z);
  // the sky: day's blue paling to the horizon, or night's, with the dusk's warmth low in it between
  const zenith = mix(vec3(0.03, 0.05, 0.12), vec3(0.32, 0.48, 0.74), uDay);
  const horizon = mix(vec3(0.1, 0.12, 0.2), vec3(0.74, 0.8, 0.86), uDay);
  const dusk = uDay.mul(float(1).sub(uDay)).mul(4);
  const sky = mix(mix(horizon, vec3(0.9, 0.62, 0.4), dusk.mul(0.5)), zenith, smoothstep(0.0, 0.55, el));
  // the street: across it, roofs of different heights against the sky, their windows lit at dusk and after,
  // and the setts below
  const lot = floor(az.mul(9));
  const roof = hash(lot.mul(37).add(4100)).mul(0.22).add(0.1);
  // (each roof's slates a darker band at its top)
  const slate = el.greaterThan(roof.sub(0.045));
  const wall = el.lessThan(roof);
  const face = slate.select(mix(vec3(0.07, 0.07, 0.09), vec3(0.2, 0.21, 0.25), uDay), mix(vec3(0.2, 0.16, 0.12), vec3(0.5, 0.42, 0.33), uDay).mul(hash(lot.mul(43).add(5200)).mul(0.4).add(0.8)));
  const cellU = fract(az.mul(9 * 4));
  const cellV = fract(el.mul(28));
  const lit = smoothstep(0.35, 0.2, abs(cellU.sub(0.5))).mul(smoothstep(0.32, 0.18, abs(cellV.sub(0.5)))).mul(hash(floor(az.mul(36)).mul(31).add(floor(el.mul(28)).mul(577)).add(90000)).greaterThan(0.55).select(float(1), float(0)));
  const windowGlow = mix(face, slate.select(face, vec3(1.0, 0.72, 0.38)), lit.mul(float(1).sub(uDay).mul(0.9).add(0.1)));
  const street = mix(vec3(0.06, 0.06, 0.07), vec3(0.34, 0.32, 0.3), uDay);
  const scene = el.lessThan(-0.02).select(street, wall.select(windowGlow, sky));
  // the pane itself: the room's lamplight caught where you look across it, and the grime of the years
  const slant = pow(float(1).sub(abs(dot(normalWorld, ray))), 3);
  const caught = mix(scene, color(warm), slant.mul(0.35));
  // (grime dims what comes through as well as browning it)
  m.colorNode = mix(caught.mul(1 - grime * 0.7), vec3(0.24, 0.2, 0.13).mul(mix(float(0.4), float(1), uDay)), grime * 0.6);
  m.userData.day = uDay;
  m.userData.setHour = (h) => (uDay.value = dayOf(h));
  return m;
}

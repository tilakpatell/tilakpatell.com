// What is seen through a room's glass, drawn along the ray from the eye so it
// is the world beyond the pane, not a picture on it (it moves against the
// frame as you walk past, as a view does): the sky by the hour, and below it
// a street's far roofs and lit windows, a glasshouse's leaves under its
// glazing bars, or a lawn's blades from below them; through old glass that wavers a little, with the room's own
// warm light caught faintly on the pane where you see it slantwise. Unlit:
// it is the light coming in. Where it stood, a pane was one flat colour
// (the Hogsmeade shops), a painting of clouds (Professor Sprout's office) or
// of grass (Hufflepuff's round windows).
//
//   paneMaterial({ beyond: 'street' | 'glasshouse' | 'lawn', hour, grime, warm }) → MeshBasicNodeMaterial
//     grime: 0 clean … 1 the Hog's Head's   warm: the room's lamplight, caught on the glass
//   dayOf(hour) → 0 night … 1 day (dawn and dusk between)

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, atan, cameraPosition, color, dot, float, floor, fract, hash, max, mix, mx_noise_float, normalWorld, normalize, positionWorld, pow, smoothstep, uniform, uv, vec3 } from 'three/tsl';

export const dayOf = (h) => Math.min(Math.max((h - 5.5) / 2.5, 0), 1) * Math.min(Math.max((20.5 - h) / 2.5, 0), 1);

export function paneMaterial({ beyond = 'street', hour = 14, grime = 0, warm = '#ffcf98' } = {}) {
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
  let scene;
  if (beyond === 'glasshouse') {
    // the glasshouse: leaves massed against its glass, darker near, the roof's glazing bright overhead, the bars
    // across all of it in rows
    const leafy = smoothstep(0.05, 0.3, mx_noise_float(d.mul(5.5)).add(mx_noise_float(d.mul(13)).mul(0.4)));
    const deep = smoothstep(0.1, 0.35, mx_noise_float(d.mul(3).add(2.1)));
    const light = mix(vec3(0.46, 0.56, 0.4), vec3(0.8, 0.86, 0.74), smoothstep(-0.1, 0.6, el)).mul(mix(float(0.35), float(1), uDay));
    const leaves = mix(vec3(0.16, 0.27, 0.12), vec3(0.06, 0.12, 0.05), deep).mul(mix(float(0.3), float(1), uDay));
    // (the bars' shadows soft, and drawn along the straight ray: the old glass's waves would bend them)
    const rAz = atan(ray.x, ray.z);
    const bars = max(smoothstep(-0.02, 0.03, abs(fract(rAz.mul(3.2)).sub(0.5)).sub(0.47)), smoothstep(-0.02, 0.025, abs(fract(ray.y.mul(4.5)).sub(0.5)).sub(0.475)));
    scene = mix(mix(light, leaves, leafy.mul(smoothstep(0.7, 0.1, el))), vec3(0.05, 0.06, 0.05), bars.mul(0.55)).mul(0.72);
  } else if (beyond === 'lawn') {
    // the lawn at the glass (a window at the grass's height, from below it): blades of different heights close
    // against the pane, their tips catching the sun, a few dandelions standing over them, the sky beyond
    // (the grass is at the glass, so it is drawn on the pane's own face, uv, each layer shifted a little against
    // the ray for the depth it stands behind the glass; finer than the old glass's waves, so they don't bend it)
    const layer = (freq, lo, hi, depth, seed) => {
      const n = uv().x.add(ray.x.mul(depth)).mul(freq);
      const v = uv().y.add(ray.y.mul(depth));
      const blade = floor(n);
      const across = abs(fract(n).sub(0.5)).mul(2);
      const tall = hash(blade.mul(13).add(seed * 1000 + 7000)).mul(hi - lo).add(lo);
      return { blade, tall, v, on: v.lessThan(tall.mul(float(1).sub(across.mul(0.85)))) };
    };
    const back = layer(95, 0.5, 0.85, 0.22, 3);
    const front = layer(30, 0.4, 0.95, 0.06, 41);
    const tint = (b, dark, lightC) => mix(dark, lightC, smoothstep(b.tall.mul(0.15), b.tall, b.v)).mul(hash(b.blade.mul(17).add(61000)).mul(0.4).add(0.7)).mul(mix(float(0.25), float(1), uDay));
    const backC = tint(back, vec3(0.06, 0.16, 0.04), vec3(0.3, 0.55, 0.14));
    const frontC = tint(front, vec3(0.1, 0.26, 0.05), vec3(0.52, 0.82, 0.24));
    const hu = uv().x.add(ray.x.mul(0.14)).mul(4);
    // (hash wants large seeds: it gives small whole numbers values near nought)
    const head = floor(hu);
    const hx = fract(hu).sub(hash(head.mul(37).add(1105)).mul(0.6).add(0.2));
    const hy = uv().y.add(ray.y.mul(0.14)).sub(hash(head.mul(41).add(2209)).mul(0.16).add(0.72));
    const flower = smoothstep(0.25, 0.35, hash(head.mul(53).add(3313))).mul(smoothstep(1.0, 0.8, hx.mul(hx).mul(16).add(hy.mul(hy).mul(220))));
    const gold = vec3(0.95, 0.74, 0.1).mul(mix(float(0.3), float(1), uDay));
    // (the sky beyond warm and bright low down, where the sun comes through the blades)
    const lawnSky = mix(sky, vec3(1.0, 0.94, 0.78).mul(mix(float(0.2), float(1), uDay)), smoothstep(1.0, 0.4, uv().y).mul(0.6));
    const grass = mix(front.on.select(frontC, back.on.select(backC, lawnSky)), gold, flower);
    scene = grass;
  } else {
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
    scene = el.lessThan(-0.02).select(street, wall.select(windowGlow, sky));
  }
  if (beyond === 'glasshouse') scene = mix(scene, sky, smoothstep(0.55, 0.9, el).mul(0.4));
  // the pane itself: the room's lamplight caught where you look across it, and the grime of the years
  const slant = pow(float(1).sub(abs(dot(normalWorld, ray))), 3);
  const caught = mix(scene, color(warm), slant.mul(0.35));
  // (grime dims what comes through as well as browning it)
  m.colorNode = mix(caught.mul(1 - grime * 0.7), vec3(0.24, 0.2, 0.13).mul(mix(float(0.4), float(1), uDay)), grime * 0.6);
  m.userData.day = uDay;
  m.userData.setHour = (h) => (uDay.value = dayOf(h));
  return m;
}

// The Black Lake through the Slytherin glass (docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md): green water lit from above and
// darker below, the light moving in it, weed swaying up from the bed, a
// shoal of small fish turning past now and then, an eel, and every so often
// the giant squid’s arm going slowly across. Drawn along the ray from the
// eye, so it is the water beyond the glass, not a picture on it; and the
// same moving light thrown into the room (`caustics`), on the floor and the
// ceiling near the glass.
//
//   lakeMaterial(uSquid) → a material for the glass (uSquid: 0 → 1 as the squid crosses; over 1, gone)
//   caustics({ from, axis, reach, k }) → a material for a plane laid over the floor or the ceiling: the lake’s
//     light moving on it, brightest at `from` (the glass, as a world `axis` coordinate) and gone `reach` metres in

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, atan, cameraPosition, clamp, float, fract, length, mix, mx_fractal_noise_float, normalize, positionWorld, sin, smoothstep, time, vec2, vec3 } from 'three/tsl';

export function lakeMaterial(uSquid) {
  const m = new MeshBasicNodeMaterial({ fog: false });
  m.userData.noHouse = true;
  const d = normalize(positionWorld.sub(cameraPosition));
  // (the water seen along the ray: up is the surface’s light, down the dark of the deep)
  const az = atan(d.z, d.x);
  const el = d.y;
  const depth = mix(vec3(0.01, 0.06, 0.03), vec3(0.09, 0.36, 0.2), smoothstep(-0.7, 0.6, el));
  const shafts = smoothstep(0.55, 0.95, mx_fractal_noise_float(vec3(az.mul(6), el.mul(0.5), time.mul(0.08)), 2).mul(0.5).add(0.5)).mul(smoothstep(-0.2, 0.7, el)).mul(0.3);
  const caustic = mx_fractal_noise_float(vec3(az.mul(14), el.mul(9), time.mul(0.25)), 3).mul(0.5).add(0.5);
  const light = smoothstep(0.6, 0.88, caustic).mul(smoothstep(-0.1, 0.6, el)).mul(0.25);
  // weed: ribbons up from the bed, swaying, nearer ones darker
  const sway = sin(el.mul(7).add(time.mul(0.6)).add(az.mul(3))).mul(0.03);
  const weed = smoothstep(0.035, 0.0, abs(fract(az.mul(9).add(sway)).sub(0.5))).mul(smoothstep(0.05, -0.45, el));
  const weed2 = smoothstep(0.05, 0.0, abs(fract(az.mul(4.3).add(sway.mul(1.6)).add(0.37)).sub(0.5))).mul(smoothstep(-0.15, -0.6, el));
  // a shoal: little dark slivers in a loose cloud drifting across, now and then
  const pass = fract(time.mul(0.021));
  const cx = mix(float(-1.6), float(1.6), pass);
  const cloud = smoothstep(0.5, 0.15, length(vec2(az.sub(cx).mul(1.2), el.sub(0.12).mul(2.2))));
  const grain = vec2(az.mul(70).sub(time.mul(1.4)), el.mul(80).add(sin(az.mul(20).add(time)).mul(0.6)));
  const fish = smoothstep(0.82, 0.9, mx_fractal_noise_float(vec3(grain, time.mul(0.3)), 1).mul(0.5).add(0.5)).mul(cloud);
  // an eel: a long dark wave low down, once a minute
  const ep = fract(time.mul(0.017).add(0.5));
  const ex = az.sub(mix(float(2), float(-2), ep));
  const eel = smoothstep(0.012, 0.0, abs(el.add(0.32).sub(sin(ex.mul(18).add(time.mul(3))).mul(0.025)))).mul(smoothstep(0.35, 0.0, abs(ex)));
  // the squid’s arm: a dark curl across, as uSquid goes 0 → 1
  const sx = az.sub(uSquid.mul(3.2).sub(1.6));
  const curl = abs(el.sub(float(0.18).add(sin(sx.mul(7).add(time)).mul(0.1)))).sub(smoothstep(0.5, 0.0, abs(sx)).mul(0.05));
  const arm = smoothstep(0.02, 0.0, curl).mul(smoothstep(0.6, 0.2, abs(sx)));
  const dark = clamp(weed.mul(0.6).add(weed2.mul(0.75)).add(fish.mul(0.7)).add(eel.mul(0.8)).add(arm.mul(0.85)), 0, 0.92);
  m.colorNode = depth.add(vec3(0.3, 0.6, 0.45).mul(light.add(shafts))).mul(float(1).sub(dark));
  return m;
}

export function caustics({ from = 0, axis = 'z', reach = 5, k = 0.22 } = {}) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  m.userData.noHouse = true;
  const p = positionWorld.xz.mul(0.9);
  const n = mx_fractal_noise_float(vec3(p, time.mul(0.35)), 3).mul(0.5).add(0.5);
  const n2 = mx_fractal_noise_float(vec3(p.mul(1.9).add(7), time.mul(0.5)), 2).mul(0.5).add(0.5);
  const net = smoothstep(0.58, 0.72, n).mul(smoothstep(0.45, 0.7, n2));
  const near = smoothstep(float(reach), 0.0, abs((axis === 'x' ? positionWorld.x : positionWorld.z).sub(from)));
  m.colorNode = vec3(0.35, 0.95, 0.65).mul(net.mul(near).mul(k));
  return m;
}

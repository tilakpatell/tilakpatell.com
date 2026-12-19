// The Road’s sky: a dome round the camera whose colour is a TSL function
// of the view’s direction, set each frame from daylight.js’s light. The
// gradient by the sun’s height, the sun’s disc and its halo, the stars as
// the sun goes down, two layers of cloud drifting, and Mordor’s pall as a
// dark lid coming from one side. Every number is a uniform, so the ride
// changes the sky without a recompile. Under the Ring (`vision`, hooks.js’s
// uVision) the clouds stretch into streaks along the vision’s wind and race,
// and the sky drains toward a cold grey. In a storm (`murk`) the dome is
// lost in the fog.
//
//   createSky({ radius, vision }) → { mesh, uniforms, set(light), wind(angle), update(camera, dt), dispose }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, clamp, dot, float, floor, max, mix, normalize, positionLocal, pow, smoothstep, step, uniform, vec2, vec3 } from 'three/tsl';
import { noiseWith } from '../../../lib/three/noiseNodes';

const NIGHT = new THREE.Color(0.008, 0.012, 0.035);
const DAY = new THREE.Color(0.22, 0.42, 0.78);
const LID = new THREE.Color(0.09, 0.035, 0.025);
const STAR_GRID = 260; // cells round the dome a star may sit in

export function createSky({ radius = 2500, vision = uniform(0) } = {}) {
  const u = {
    sunDir: uniform(new THREE.Vector3(0, 0.3, 1)),
    sunCol: uniform(new THREE.Color(1, 0.95, 0.85)),
    horizon: uniform(new THREE.Color(0.75, 0.8, 0.85)),
    day: uniform(1),
    stars: uniform(0),
    pall: uniform(0),
    pallFrom: uniform(new THREE.Vector3(1, 0.2, 0)),
    drift: uniform(0),
    seed: uniform(new THREE.Vector3(3.1, 7.7, 1.3)),
    vision,
    windDir: uniform(new THREE.Vector2(1, 0)),
    murk: uniform(0),
  };
  const { noise, hash13 } = noiseWith(u.seed, { octaves: 3 });

  const colour = Fn(() => {
    const dir = normalize(positionLocal);
    const up = max(dir.y, 0);
    const zenith = mix(vec3(NIGHT.r, NIGHT.g, NIGHT.b), vec3(DAY.r, DAY.g, DAY.b), u.day);
    const sky = mix(u.horizon, zenith, pow(up, 0.55)).toVar();
    // the halo round the sun and the low sun’s glow along the horizon
    const c = max(dot(dir, u.sunDir), 0);
    const low = smoothstep(0.5, 0.0, u.sunDir.y).mul(smoothstep(-0.25, 0.0, u.sunDir.y));
    sky.addAssign(u.sunCol.mul(pow(c, 6).mul(low.mul(0.5).add(0.12))));
    // the Mie glow: light scattered forward by the haze, a tight bright lobe round the sun and a wide
    // warm one that grows as the sun lowers (a golden hour's amber), then the horizon's own band of it,
    // warmest on the sun's side and thinning upward (the aerial perspective, never a flat grey)
    const warm = vec3(1.0, 0.56, 0.26);
    const day = u.day.mul(smoothstep(-0.12, 0.08, u.sunDir.y));
    sky.addAssign(u.sunCol.mul(pow(c, 28).mul(0.42).add(pow(c, 3).mul(0.1).mul(low.add(0.25)))).mul(day));
    const sideOn = max(dot(normalize(dir.xz.add(vec2(1e-4, 0))), normalize(u.sunDir.xz.add(vec2(1e-4, 0)))), 0);
    const band = pow(float(1).sub(up), 7);
    sky.addAssign(warm.mul(band).mul(pow(sideOn, 2.2).mul(0.55).add(0.1)).mul(low.mul(0.9).add(0.05)).mul(day));
    sky.assign(mix(sky, u.horizon.mul(0.5).add(sky.mul(0.5)), band.mul(0.4)));
    // layers of cloud, flattened onto a ceiling over the land: a high thin cirrus drawn out along the wind,
    // and the low cumulus lit on the sun's side (a sample toward the sun that is thinner than this one is
    // an edge facing the light; a thicker one, its shade), thin edges silvered, the undersides cool
    const flat0 = dir.xz.div(max(dir.y, 0.06));
    // (the vision’s streaks: the cloud stretched along its wind, so the noise runs long that way)
    const along = dot(flat0, u.windDir);
    const flat = flat0.sub(u.windDir.mul(along.mul(u.vision.mul(0.8))));
    const thickness = (f) => noise(vec3(f.mul(0.9).add(vec2(u.drift, 0)), 0), u.seed).mul(0.65).add(noise(vec3(f.mul(2.3).add(vec2(u.drift.mul(1.7), 3)), 1), u.seed).mul(0.35));
    const toSun = normalize(u.sunDir.xz.add(vec2(1e-4, 0))).mul(0.16);
    const d0 = thickness(flat);
    const d1 = thickness(flat.add(toSun));
    const cover = smoothstep(0.45, 0.75, d0).mul(smoothstep(0.0, 0.25, dir.y));
    const facing = clamp(d0.sub(d1).mul(5.5).add(0.55), 0, 1).mul(u.day);
    const thin = float(1).sub(smoothstep(0.5, 0.92, d0));
    const shade = mix(u.horizon.mul(0.5), vec3(DAY.r, DAY.g, DAY.b).mul(0.45).add(u.horizon.mul(0.22)), 0.4).mul(u.day.mul(0.5).add(0.5));
    const lit = u.sunCol.mul(1.2).add(0.12);
    const body = mix(shade, lit, facing).add(u.sunCol.mul(pow(c, 5)).mul(thin.mul(0.9).add(0.12)).mul(day));
    // (cirrus: its own stretched coordinates, over the clear sky and thinning with the cumulus)
    const wp = vec2(dot(flat0, u.windDir), dot(flat0, vec2(u.windDir.y.negate(), u.windDir.x)));
    const cirrus = smoothstep(0.52, 0.9, noise(vec3(wp.mul(vec2(0.22, 1.7)).add(vec2(u.drift.mul(0.6), 9)), 2), u.seed))
      .mul(smoothstep(0.04, 0.38, dir.y))
      .mul(0.4)
      .mul(float(1).sub(cover));
    sky.assign(mix(sky, u.sunCol.mul(0.9).add(0.14).mul(u.day.mul(0.75).add(0.25)).add(u.horizon.mul(0.12)), cirrus));
    sky.assign(mix(sky, body, cover.mul(0.86)));
    // the stars, where the sky is dark enough and no cloud covers them (none
    // in a dusk still bright: they come out as the sky round them darkens)
    const cell = floor(dir.mul(STAR_GRID));
    const dark = smoothstep(0.16, 0.04, dot(sky, vec3(0.2126, 0.7152, 0.0722)));
    const star = step(0.9965, hash13(cell, u.seed)).mul(u.stars).mul(dark).mul(smoothstep(0.02, 0.2, dir.y)).mul(cover.oneMinus());
    sky.addAssign(vec3(star.mul(0.9)));
    // the sun’s disc, above the horizon only
    const disc = smoothstep(0.9994, 0.9997, c).mul(smoothstep(-0.03, 0.02, u.sunDir.y));
    sky.addAssign(u.sunCol.mul(disc.mul(6)));
    // Mordor’s lid: the side it comes from and the top of the sky darken
    const lid = smoothstep(-0.4, 0.6, dot(dir, normalize(u.pallFrom)).add(up.mul(0.6))).mul(u.pall);
    sky.assign(mix(sky, vec3(LID.r, LID.g, LID.b).add(u.sunCol.mul(0.04)), lid.clamp(0, 0.95)));
    sky.assign(mix(sky, vec3(0.55, 0.6, 0.7).mul(dot(sky, vec3(0.2126, 0.7152, 0.0722)).mul(1.3)), u.vision.mul(0.7)));
    // a storm’s murk: the whole dome lost in the fog’s colour (the white-out on the Redhorn)
    sky.assign(mix(sky, u.horizon, u.murk));
    // under the horizon: the haze, darker downward
    return mix(u.horizon.mul(0.7), sky, step(float(0), dir.y).max(smoothstep(-0.08, 0.0, dir.y)));
  });

  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  material.colorNode = colour();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  const dir = new THREE.Vector3();
  return {
    mesh,
    uniforms: u,
    set(light) {
      const { az, el, colour: c } = light.sun;
      dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      u.sunDir.value.copy(dir);
      u.sunCol.value.setRGB(c[0], c[1], c[2]);
      u.horizon.value.setRGB(...light.fog.colour);
      u.day.value = Math.min(1, Math.max(0, (el + 0.15) / 0.45));
      u.stars.value = light.stars;
      u.pall.value = light.pall.amount;
      u.pallFrom.value.set(...light.pall.from);
      u.murk.value = light.murk ?? 0;
    },
    wind(angle) {
      u.windDir.value.set(Math.cos(angle), Math.sin(angle));
    },
    update(camera, dt = 0) {
      mesh.position.copy(camera.position);
      // (the clouds race under the Ring)
      u.drift.value += dt * 0.004 * (1 + 12 * u.vision.value);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

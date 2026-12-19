// A fire in a grate, a hearth or under a cauldron (the Great Hall’s two,
// every common room’s, the kitchens’ ranges, the Potions dungeon’s), built to
// the playbook’s §5: not a gradient card but turbulent, feathered flame.
//
//  - flames: a few cards, each a domain-warped, eroded body with vertical
//    filaments streaking through it, its heat read through a blackbody ramp
//    (4500 K white-gold core → 2200 K amber → 900 K crimson edge, all HDR for
//    the selective bloom), every edge fading to nothing before the card’s own;
//  - soot: dark translucent smoke curling above the tips (normal-blended, so it
//    darkens what is behind it, the one thing additive light cannot do);
//  - embers: sparks that leave the tongues, drift on the draught and cool from
//    white to crimson as they climb, each a tiny streak;
//  - the bed: charred logs with their cracks glowing, and a bed of coals;
//  - a real light that flickers with it (a weaker one on mid, none on low).
//  Three draws and a light however many tongues; the logs and embers a few more.
//
//   createFire({ at: [x, y, z], w, h, tongues, tier, colour, light, logs, embers }) → { group, light, step(dt), set({ on, k }), dispose() }
//     on: lit or out (Incendio’s business, Lane E); k: how high it burns, 0…1
//     colour: the lamp’s and, if not a flame’s own hue (a cauldron’s green), the ramp’s
//     logs: charred logs lie in the grate (default true from a metre wide; false where the room has its own)

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { abs, attribute, cameraProjectionMatrix, float, fract, instanceIndex, length, mix, modelViewMatrix, mx_fractal_noise_float, mx_noise_float, positionGeometry, positionLocal, pow, sin, smoothstep, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { blackbody, isWarm, tinted } from './blackbody';

const EMBERS = { low: 6, mid: 14, high: 26, ultra: 34 };

export function createFire({ at = [0, 0, 0], w = 1.1, h = 1.0, tongues = 4, tier = 'high', colour = '#ff8a3c', light = true, logs = w >= 1, embers = true } = {}) {
  const group = new THREE.Group();
  group.name = 'hogwarts:fire';
  group.position.set(...at);
  const uK = uniform(1);
  const base = new THREE.Color(colour);
  const ramp = isWarm(colour) ? blackbody : (heat) => tinted(heat, base.toArray());
  const disposables = [];
  const own = (x) => {
    disposables.push(x);
    return x;
  };

  // ---- the tongues: [x offset, its width, its height, its seed]
  const seeds = new Float32Array(tongues * 4);
  for (let i = 0; i < tongues; i++) {
    const t = tongues === 1 ? 0.5 : i / (tongues - 1);
    const mid = 1 - Math.abs(t - 0.5) * 1.2;
    seeds.set([(t - 0.5) * w * 0.8, w * (0.4 + 0.25 * mid), h * (0.62 + 0.5 * mid), i * 3.17 + 1], i * 4);
  }
  const tongueAttr = new THREE.InstancedBufferAttribute(seeds, 4);
  const geo = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  geo.setAttribute('aTongue', tongueAttr);
  const a = attribute('aTongue', 'vec4');
  const breathe = uK.mul(0.5).add(0.5);

  const flameMat = own(new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  flameMat.userData.noHouse = true;
  // the card: up the world’s up, across the view, its size the tongue’s
  const centre = modelViewMatrix.mul(vec4(a.x, positionGeometry.y.mul(a.z).mul(breathe), 0, 1));
  flameMat.vertexNode = cameraProjectionMatrix.mul(centre.add(vec4(positionGeometry.x.mul(a.y), 0, 0, 0)));
  const p = uv();
  const x = p.x.sub(0.5).mul(2);
  const y = p.y;
  // the body wanders more the higher it climbs; the second octave tears its edge
  const n1 = mx_fractal_noise_float(vec3(x.mul(1.3).add(a.w), y.mul(1.5).sub(time.mul(2.1)), a.w.mul(0.7)), 3);
  const n2 = mx_fractal_noise_float(vec3(x.mul(3.2).add(a.w.mul(2)), y.mul(2.5).sub(time.mul(3.7)), time.mul(0.35)), 3);
  const xs = x.sub(n1.mul(0.5).mul(y.add(0.12)));
  const reach = pow(float(1).sub(y), 0.8).mul(0.6).add(0.03);
  // (two or three lobes in each tongue, tips that lick away on their own noise)
  const lobes = sin(xs.mul(6.5).add(a.w.mul(1.9)).add(n2.mul(1.6))).mul(0.5).add(0.5);
  const body = smoothstep(0, 0.4, reach.sub(abs(xs)).add(n2.mul(0.2).mul(y.add(0.25))).sub(lobes.mul(0.1).mul(y)))
    .mul(smoothstep(1, 0.3, y.add(n1.mul(0.3)).add(lobes.mul(0.08))))
    .mul(smoothstep(0, 0.07, y));
  // the filaments: streaks that run up the flame, brighter than the gaps between them
  const filament = mx_noise_float(vec3(xs.mul(9), y.mul(1.2).sub(time.mul(4.4)), a.w)).mul(0.5).add(0.5);
  const streak = filament.mul(0.7).add(0.45);
  // heat: hottest low and in the middle of the body, cooling to crimson at its torn edge
  const heat = body.mul(float(1).sub(y.mul(0.7))).mul(streak).mul(1.35).add(pow(body, 4).mul(0.18));
  // (nothing reaches the card’s own edge: the wander is held inside it)
  const guard = smoothstep(1, 0.72, abs(x)).mul(smoothstep(1, 0.86, y));
  flameMat.colorNode = ramp(heat).mul(pow(body, 1.15)).mul(guard).mul(0.92).mul(uK);
  const flames = new THREE.InstancedMesh(geo, flameMat, tongues);
  const ident = new THREE.Matrix4();
  for (let i = 0; i < tongues; i++) flames.setMatrixAt(i, ident);
  flames.frustumCulled = false;
  flames.renderOrder = 6;
  group.add(flames);

  // ---- the soot: dark smoke curling off the tips, over the tongues’ own height again
  const sootGeo = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  sootGeo.setAttribute('aTongue', tongueAttr);
  const sootMat = own(new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  sootMat.userData.noHouse = true;
  const sootCentre = modelViewMatrix.mul(vec4(a.x.add(sin(time.mul(0.7).add(a.w)).mul(0.04)), positionGeometry.y.mul(a.z).mul(1.15).add(a.z.mul(0.5).mul(breathe)), 0, 1));
  sootMat.vertexNode = cameraProjectionMatrix.mul(sootCentre.add(vec4(positionGeometry.x.mul(a.y).mul(1.2), 0, 0, 0)));
  const sy = uv().y;
  const sx = uv().x.sub(0.5).mul(2);
  const curl = mx_fractal_noise_float(vec3(sx.mul(1.7).add(a.w), sy.mul(1.4).sub(time.mul(0.9)), a.w.mul(0.3)), 3);
  const plume = smoothstep(0.75, 0.0, abs(sx.sub(curl.mul(0.55).mul(sy.add(0.2)))).mul(sy.mul(0.9).add(0.55)));
  const wisp = mx_noise_float(vec3(sx.mul(3.4), sy.mul(2.2).sub(time.mul(1.4)), a.w)).mul(0.5).add(0.5);
  sootMat.colorNode = mix(vec3(0.05, 0.016, 0.004), vec3(0.008, 0.007, 0.006), smoothstep(0, 0.5, sy));
  sootMat.opacityNode = plume.mul(wisp.mul(0.7).add(0.15)).mul(smoothstep(0, 0.22, sy)).mul(smoothstep(1, 0.5, sy)).mul(0.34).mul(uK);
  const soot = new THREE.InstancedMesh(sootGeo, sootMat, tongues);
  for (let i = 0; i < tongues; i++) soot.setMatrixAt(i, ident);
  soot.frustumCulled = false;
  soot.renderOrder = 5;
  group.add(soot);

  // ---- the embers: sparks that leave the tongues, cooling as they climb
  const count = embers ? Math.max(4, Math.round(((EMBERS[tier] ?? 14) * Math.min(w, 1.6)) / 1.2)) : 0;
  let sparks = null;
  if (count) {
    const sg = own(new THREE.PlaneGeometry(1, 1));
    const ed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) ed.set([(Math.random() - 0.5) * w * 0.7, Math.random(), 0.25 + Math.random() * 0.4, 0.6 + Math.random() * 0.8], i * 4);
    sg.setAttribute('aEmber', new THREE.InstancedBufferAttribute(ed, 4));
    const e = attribute('aEmber', 'vec4');
    const sm = own(new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sm.userData.noHouse = true;
    const life = fract(time.mul(e.z).add(e.y));
    const rise = life.mul(h).mul(2.4).mul(float(0.55).add(e.w.mul(0.45)));
    // (the draught takes them sideways, more the higher they are, on a turn of their own)
    const drift = sin(time.mul(e.w.mul(1.3).add(0.8)).add(e.y.mul(40))).mul(0.22).add(sin(time.mul(2.7).add(e.y.mul(90))).mul(0.06));
    const pos = modelViewMatrix.mul(vec4(e.x.add(drift.mul(life.add(0.1)).mul(w)), rise.add(0.05), 0, 1));
    const size = float(0.011).mul(e.w).mul(life.oneMinus().mul(0.8).add(0.2));
    sm.vertexNode = cameraProjectionMatrix.mul(pos.add(vec4(positionGeometry.x.mul(size), positionGeometry.y.mul(size).mul(life.oneMinus().mul(2.4).add(1)), 0, 0)));
    const dot = length(uv().sub(0.5)).mul(2);
    const spark = smoothstep(1, 0.1, dot);
    const flick = sin(time.mul(18).add(e.y.mul(60))).mul(0.25).add(0.75);
    sm.colorNode = ramp(life.oneMinus().mul(1.25).sub(0.05)).mul(spark).mul(flick).mul(smoothstep(1, 0.8, life)).mul(1.4).mul(uK);
    sparks = new THREE.InstancedMesh(sg, sm, count);
    for (let i = 0; i < count; i++) sparks.setMatrixAt(i, ident);
    sparks.frustumCulled = false;
    sparks.renderOrder = 7;
    group.add(sparks);
  }

  // ---- the bed: coals, and charred logs with their cracks aglow
  const bedGeo = own(new THREE.PlaneGeometry(w * 1.3, w * 0.6).rotateX(-Math.PI / 2));
  const bedMat = own(new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  bedMat.userData.noHouse = true;
  const r = length(uv().sub(0.5).mul(vec2(1, 2)));
  const cracks = mx_noise_float(vec3(uv().mul(vec2(11, 7)), time.mul(0.08))).abs().oneMinus();
  const coal = smoothstep(0.7, 0.96, cracks).mul(mx_fractal_noise_float(vec3(uv().mul(5), time.mul(0.5)), 2).mul(0.3).add(0.8));
  bedMat.colorNode = ramp(coal.mul(0.55).add(smoothstep(0.5, 0, r).mul(0.18))).mul(smoothstep(0.5, 0.1, r)).mul(0.85).mul(uK);
  const bed = new THREE.Mesh(bedGeo, bedMat);
  bed.position.y = 0.035;
  bed.renderOrder = 4;
  group.add(bed);

  let logMesh = null;
  if (logs) {
    const rad = Math.min(0.085, 0.05 + w * 0.025);
    const lg = own(new THREE.CylinderGeometry(rad * 0.82, rad, w * 0.74, 8, 6).rotateZ(Math.PI / 2));
    const lm = own(new MeshStandardNodeMaterial({ color: 0x0b0806, roughness: 0.92, metalness: 0 }));
    const lp = positionGeometry;
    // charred bark: crazed along its length, the cracks between the plates glowing a crimson to amber
    const crack = mx_noise_float(vec3(lp.x.mul(7), lp.y.mul(22), lp.z.mul(22))).abs().oneMinus();
    const plates = smoothstep(0.78, 0.97, crack);
    const pulse = sin(time.mul(2.3).add(lp.x.mul(5)).add(instanceIndex.mul(2.1))).mul(0.12).add(0.9);
    lm.colorNode = mix(vec3(0.012, 0.01, 0.009), vec3(0.04, 0.03, 0.025), mx_noise_float(lp.mul(30)).mul(0.5).add(0.5));
    lm.emissiveNode = blackbody(plates.mul(0.5).add(plates.mul(smoothstep(0.35, 0.0, positionLocal.y.abs())).mul(0.1))).mul(plates).mul(pulse).mul(0.9).mul(uK);
    logMesh = new THREE.InstancedMesh(lg, lm, 3);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const put = (i, px, py, pz, ry, rz = 0) => logMesh.setMatrixAt(i, m.compose(new THREE.Vector3(px, py, pz), q.setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(1, 1, 1)));
    put(0, 0, rad + 0.01, -w * 0.1, 0.06);
    put(1, 0.02, rad + 0.01, w * 0.12, -0.08);
    put(2, 0, rad * 2.5, 0, Math.PI / 2 + 0.2, 0.05);
    logMesh.frustumCulled = false;
    logMesh.castShadow = false;
    group.add(logMesh);
  }

  let lamp = null;
  const power = { low: 0, mid: 6, high: 12, ultra: 14 }[tier] ?? 10;
  if (light && power) {
    lamp = new THREE.PointLight(base, power, 12, 1.7);
    lamp.position.set(0, h * 0.45, 0.35);
    group.add(lamp);
  }
  let t = Math.random() * 10;
  let k = 1;
  let on = true;
  const visible = () => {
    flames.visible = soot.visible = bed.visible = on;
    if (sparks) sparks.visible = on;
    if (logMesh) logMesh.visible = true; // (the logs stay, charred and dark, when the fire is out; their glow is `uK`)
  };
  return {
    group,
    light: lamp,
    step(dt) {
      t += dt;
      // (a fire’s light never sits still: a slow swell, a quick gutter, the odd gust)
      const gust = Math.max(0, Math.sin(t * 2.1 + Math.sin(t * 0.7) * 3)) ** 6;
      if (lamp) lamp.intensity = on ? power * k * (0.78 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 17.3 + 1) + 0.04 * Math.sin(t * 31) + 0.12 * gust) : 0;
    },
    set({ on: o = on, k: kk = k } = {}) {
      on = Boolean(o);
      k = Math.max(0, Math.min(1, kk));
      uK.value = on ? k : 0;
      visible();
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
      for (const m of [flames, soot, sparks, logMesh]) m?.dispose?.();
      group.removeFromParent();
    },
  };
}

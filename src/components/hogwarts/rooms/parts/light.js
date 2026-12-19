// Light a room can afford (the design’s §4.4 and §4.14): no room’s light
// casts a shadow, so what a shadow would have said is drawn. The window’s
// light lying on the floor (a pointed patch barred by its mullions, the
// moon’s by night, the sun’s by day), the dark under a table or a bench, a
// torch’s warm wash up the stone behind it. Each kind is one draw a room.
//
//   createPools(spots, { colour }) → { mesh, set({ k, colour }), dispose() }
//     spots: [{ at: [x, y, z] (the window’s foot on the floor’s edge), w, h, ry (the window’s turn), lean, lights }]
//     a window w wide and h high throws its light `lean` × h along the floor into the room
//   createShades(rects, { k }) → { mesh, dispose() }
//     rects: [{ at: [x, y, z], w, d, ry, k }]: a soft dark, w × d, just over the floor at y
//   createFlames(spots, { w, h, colour }) → { mesh, set({ k }), dispose() }
//     spots: [[x, y, z]] (a flame’s foot): torches’ and cressets’ fires, turned to the eye, all one draw
//   createWashes(spots, { colour }) → { mesh, set({ k }), dispose() }
//     spots: [{ at: [x, y, z], ry, w, h }]: a glow on the wall behind a flame, flickering on its own phase

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, attribute, cameraProjectionMatrix, float, fract, fwidth, instanceIndex, length, max, min, modelViewMatrix, mx_fractal_noise_float, mx_noise_float, positionGeometry, pow, sin, smoothstep, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

import { blackbody, isWarm, tinted } from './blackbody';

const place = (mesh, list, each) => {
  const m = new THREE.Matrix4();
  list.forEach((s, i) => mesh.setMatrixAt(i, each(s, m)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
};

// (how much brighter the floor under a patch is, at k 1: times the light's colour; it read as k alone when added)
const LIFT = 8;

export function createPools(spots, { colour = '#8fa6d8' } = {}) {
  // a unit patch on the floor: x across the window (−0.5…0.5), z from the wall (0) into the room (1)
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const uK = uniform(1);
  const uColour = uniform(new THREE.Color(colour));
  // (the floor lit by it, not painted over: what is under it times one and the light, so the flags' joints and
  // grain show through the patch; added, a strong patch was a white shape laid on the floor)
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, fog: false });
  mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.DstColorFactor;
  mat.blendDst = THREE.OneFactor;
  mat.userData.noHouse = true;
  const aLights = attribute('aLights', 'float');
  // (the plane’s uv: x across, y 1 at the wall … 0 at the far end: the window’s head lands farthest)
  const p = uv();
  const up = p.y.oneMinus();
  // a pointed head: the patch narrows over its last third
  const half = smoothstep(0.68, 1, up).oneMinus().pow(0.6).mul(0.5);
  const across = abs(p.x.sub(0.5));
  const edge = half.sub(across);
  const inside = smoothstep(0.012, up.mul(0.025).add(0.03), edge).mul(smoothstep(0, 0.04, up));
  // the mullions’ shadows between the lights, and the saddle bars’ across them
  const panes = p.x.mul(aLights);
  const bars = up.mul(7);
  const mullDist = min(fract(panes), fract(panes).oneMinus());
  const saddleDist = abs(fract(bars).sub(0.5));
  const mull = smoothstep(0.026, fwidth(panes).add(0.052), mullDist).mul(0.82).add(0.18);
  const saddle = smoothstep(0.023, fwidth(bars).add(0.042), saddleDist).mul(0.47).add(0.53);
  // softer and fainter the farther the light has travelled
  const dust = mx_noise_float(vec3(p.mul(vec2(3, 9)), 0)).mul(0.14).add(0.9);
  const scatter = smoothstep(0, 0.11, edge).mul(smoothstep(0, 0.1, up)).mul(0.14);
  const beam = inside.mul(mull).mul(saddle).mul(0.86).add(scatter);
  mat.colorNode = uColour.mul(beam).mul(dust).mul(up.mul(0.58).oneMinus()).mul(uK).mul(LIFT);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  mesh.count = spots.length;
  geo.setAttribute('aLights', new THREE.InstancedBufferAttribute(Float32Array.from(spots.map((s) => s.lights ?? 2)), 1));
  const q = new THREE.Quaternion();
  const up3 = new THREE.Vector3(0, 1, 0);
  place(mesh, spots, (s, m) => m.compose(new THREE.Vector3(...s.at), q.setFromAxisAngle(up3, s.ry ?? 0), new THREE.Vector3(s.w, 1, s.h * (s.lean ?? 0.9))));
  mesh.renderOrder = 2;
  mesh.name = 'hogwarts:pools';
  return {
    mesh,
    set({ k = uK.value, colour: c = null } = {}) {
      uK.value = k;
      if (c) uColour.value.set(c);
      mesh.visible = k > 0.004;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose?.();
      mesh.removeFromParent();
    },
  };
}

export function createShades(rects, { k = 0.62 } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new MeshBasicNodeMaterial({ color: 0x000000, transparent: true, depthWrite: false, fog: false });
  mat.userData.noHouse = true;
  const aK = attribute('aShade', 'float');
  // a rounded dark: full under the thing, gone at the patch’s edge
  const r = length(max(abs(uv().sub(0.5)).mul(2).sub(0.55), 0)).div(0.45);
  mat.opacityNode = pow(smoothstep(1, 0, r), 1.5).mul(aK);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, rects.length));
  mesh.count = rects.length;
  geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(Float32Array.from(rects.map((s) => (s.k ?? 1) * k)), 1));
  const q = new THREE.Quaternion();
  const up3 = new THREE.Vector3(0, 1, 0);
  place(mesh, rects, (s, m) => m.compose(new THREE.Vector3(s.at[0], s.at[1] + 0.012, s.at[2]), q.setFromAxisAngle(up3, s.ry ?? 0), new THREE.Vector3(s.w, 1, s.d)));
  mesh.renderOrder = 1;
  mesh.name = 'hogwarts:shades';
  return {
    mesh,
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose?.();
      mesh.removeFromParent();
    },
  };
}

export function createWashes(spots, { colour = '#ff9a4a' } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const uK = uniform(1);
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  mat.userData.noHouse = true;
  const ph = float(instanceIndex).mul(2.39);
  const breath = sin(time.mul(3.7).add(ph));
  const flick = breath.mul(0.06)
    .add(sin(time.mul(8.3).add(ph.mul(1.7))).mul(0.075))
    .add(sin(time.mul(17.9).add(ph.mul(2.3))).mul(0.035))
    .add(0.88);
  // brightest just above the flame (a third up the card), falling away up the wall
  const p = uv();
  const sway = sin(time.mul(4.1).add(ph.mul(2.1))).mul(0.023);
  const c = p.sub(vec2(sway.add(0.5), breath.mul(0.018).add(0.32)));
  const r = length(c.mul(vec2(2.2, 1.6)));
  const falloff = smoothstep(0, 1, r).oneMinus();
  const rim = falloff.pow(1.7).mul(0.64);
  const heart = falloff.pow(3.5).mul(0.46);
  const edge = smoothstep(0, 0.16, p.y).mul(smoothstep(0.83, 1, p.y).oneMinus());
  const base = new THREE.Color(colour);
  const spill = vec3(base.r, base.g, base.b).mul(rim)
    .add(vec3(base.r, base.g * 1.35, base.b * 1.7).mul(heart));
  mat.colorNode = spill.mul(edge).mul(flick).mul(uK);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  mesh.count = spots.length;
  const q = new THREE.Quaternion();
  const up3 = new THREE.Vector3(0, 1, 0);
  place(mesh, spots, (s, m) => m.compose(new THREE.Vector3(...s.at), q.setFromAxisAngle(up3, s.ry ?? 0), new THREE.Vector3(s.w ?? 2.4, s.h ?? 3.4, 1)));
  mesh.renderOrder = 2;
  mesh.name = 'hogwarts:washes';
  return {
    mesh,
    set({ k = uK.value } = {}) {
      uK.value = k;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose?.();
      mesh.removeFromParent();
    },
  };
}

export function createFlames(spots, { w = 0.42, h = 0.62, colour = '#ff8a3c' } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const uK = uniform(1);
  const seeds = new Float32Array(spots.length * 4);
  spots.forEach((s, i) => seeds.set([s[0], s[1], s[2], i * 3.17 + 1], i * 4));
  geo.setAttribute('aFlame', new THREE.InstancedBufferAttribute(seeds, 4));
  const a = attribute('aFlame', 'vec4');
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
  mat.userData.noHouse = true;
  // the card: up the world’s up, across the view
  const centre = modelViewMatrix.mul(vec4(a.x, a.y.add(positionGeometry.y.mul(h)), a.z, 1));
  mat.vertexNode = cameraProjectionMatrix.mul(centre.add(vec4(positionGeometry.x.mul(w), 0, 0, 0)));
  const p = uv();
  const n = mx_fractal_noise_float(vec3(p.x.mul(2.6).add(a.w), p.y.mul(1.8).sub(time.mul(1.9)), a.w), 3);
  const sway = n.mul(0.24).mul(p.y);
  const width = pow(float(1).sub(p.y), 0.8).mul(0.46).add(0.02);
  const body = smoothstep(1, 0.15, abs(p.x.sub(0.5).add(sway)).div(width)).mul(smoothstep(1.05, 0.25, p.y.add(n.mul(0.35)))).mul(smoothstep(0, 0.08, p.y));
  // (§5: the heat read through the blackbody ramp, a white-gold core in an amber body and a crimson, feathered edge;
  // filaments streak up it on their own noise, and its tip is torn away by the draught, never a clean teardrop)
  const base = new THREE.Color(colour);
  const strand = mx_noise_float(vec3(p.x.mul(9).add(a.w), p.y.mul(2.2).sub(time.mul(3.4)), a.w.mul(0.7))).mul(0.5).add(0.5);
  const heat = pow(body, 1.4).mul(float(1.05).sub(p.y.mul(0.55))).mul(strand.mul(0.45).add(0.75)).add(pow(body, 6).mul(0.35));
  const ramp = isWarm(colour) ? blackbody(heat) : tinted(heat, base.toArray());
  mat.colorNode = ramp.mul(body.mul(0.6).add(0.4)).mul(smoothstep(0.02, 0.2, body)).mul(uK);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  mesh.count = spots.length;
  place(mesh, spots, (_, m) => m.identity());
  mesh.renderOrder = 6;
  mesh.name = 'hogwarts:flames';
  return {
    mesh,
    set({ k = uK.value } = {}) {
      uK.value = k;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose?.();
      mesh.removeFromParent();
    },
  };
}

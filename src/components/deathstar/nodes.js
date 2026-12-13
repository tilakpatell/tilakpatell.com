// The Death Star's own shaders on the node renderer (lane FL3): the hero's
// two ShaderMaterials (./DeathStar3D.js before the port) as TSL, the same
// pictures and the same uniform names, and the post chain both pictures
// draw through (the runtime's node chain, rt.gfx.post, in place of a
// composer of their own).
//
// atmosphere(radius, color, sun) → Mesh: a shell lit at its rim, brighter
//   on the sunny side (the GLSL's: its view-space normal and view direction
//   and its world normal interpolated as the vertex shader wrote them, then
//   the same sum), additive, its alpha the glow's
// starField({ pos, col, size, seed }, ratio) → Sprite: the stars, a soft
//   round dot each, twinkling. A Points' gl_PointSize is a Sprite with a
//   count on the node renderer (three's PointsNodeMaterial over instanced
//   attributes, as galaxy/nodes/worldParts.js's skylanes): `sizeNode` the
//   GLSL's size × dpr × 1.6 in the drawing buffer's pixels, over three's
//   DPR, which the sprite multiplies by again. `material.uniforms.time` and
//   `.dpr` are uniform nodes, written by the frame code as before; the
//   instanced attributes are on `userData.attributes`, a geometry to free.
// chain(gfx, scene, camera, { strength, radius, threshold }) → { render(),
//   setBloom(on), post, dispose() }: the scene, bloom, then the tone map and
//   the sRGB encoding (the composer's RenderPass, HouseBloomPass and
//   OutputPass), the scene drawn into a plain buffer as the composer's was
//   (samples 0). The bloom is the composer's (`composer: true`: three's
//   UnrealBloomPass composites three times its strength, at its buffers'
//   sizes, and the runtime's chain draws it so: runtime/webgpu.js's
//   composerGlow). Without bloom the chain is built again without it (a node
//   chain's passes are fixed when it is built), the old one drawn till the
//   new one is ready.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { abs, dot, float, instancedBufferAttribute, length, max, modelNormalMatrix, modelViewMatrix, modelWorldMatrix, normalLocal, normalize, positionLocal, pow, sin, fract, screenDPR, smoothstep, uniform, uv, varying, vec4 } from 'three/tsl';

export function atmosphere(radius, color, sun) {
  const uniforms = { glow: uniform(new THREE.Color(color)), sun: uniform(sun.clone().normalize()) };
  const m = new MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  // (normalised in the vertex shader and interpolated as it is, as the GLSL had them)
  const vN = varying(normalize(modelNormalMatrix.mul(normalLocal)), 'vN');
  const vV = varying(normalize(modelViewMatrix.mul(vec4(positionLocal, 1)).xyz.negate()), 'vV');
  const vW = varying(normalize(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz), 'vW');
  const f = float(1).sub(abs(dot(vN, vV)));
  const toSun = dot(vW, uniforms.sun);
  const day = max(0, toSun);
  const lit = float(0.15).add(smoothstep(-0.25, 0.6, toSun).mul(0.85));
  const a = pow(f, 2.6).mul(1.4).add(pow(f, 8).mul(1.8)).mul(lit).add(day.mul(0.05));
  m.colorNode = uniforms.glow.mul(a);
  m.opacityNode = a;
  m.uniforms = uniforms;
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 32), m);
}

export function starField({ pos, col, size, seed }, ratio) {
  const n = size.length;
  const uniforms = { time: uniform(0), dpr: uniform(ratio) };
  const g = new THREE.BufferGeometry();
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.InstancedBufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  const m = new PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: false });
  const aSeed = instancedBufferAttribute(g.getAttribute('aSeed'));
  m.positionNode = instancedBufferAttribute(g.getAttribute('aPos'));
  // gl_PointSize, in the drawing buffer's pixels (three's sprite multiplies by the DPR again)
  m.sizeNode = instancedBufferAttribute(g.getAttribute('aSize')).mul(uniforms.dpr).mul(1.6).div(screenDPR);
  const twinkle = varying(float(0.75).add(sin(uniforms.time.mul(float(0.6).add(fract(aSeed).mul(1.8))).add(aSeed)).mul(0.25)), 'vT');
  const vC = varying(instancedBufferAttribute(g.getAttribute('aColor')), 'vC');
  // (gl_PointCoord's distance from the middle: the sprite's uv)
  const a = smoothstep(0.5, 0, length(uv().sub(0.5)));
  m.colorNode = vC.mul(twinkle).mul(a);
  m.opacityNode = a;
  m.uniforms = uniforms;
  const s = new THREE.Sprite(m);
  s.count = n;
  // (the attributes held by a geometry of their own, to free: the sprite keeps three's quad)
  s.userData.attributes = g;
  s.frustumCulled = false;
  return s;
}

export function chain(gfx, scene, camera, { strength, radius, threshold }) {
  let bloom = true;
  const make = () =>
    gfx.post([
      { kind: 'render', scene, camera, samples: 0 },
      ...(bloom ? [{ kind: 'bloom', strength, radius, threshold, composer: true }] : []),
      { kind: 'output' },
    ]);
  let post = make();
  let next = null; // (the chain being built, drawn from once it's ready: no frame without a picture)
  return {
    render: () => post.render(),
    setBloom(on) {
      if (on === bloom) return;
      bloom = on;
      next?.dispose();
      const made = (next = make());
      Promise.resolve(made.ready).then(
        () => {
          if (next !== made) return;
          next = null;
          post.dispose();
          post = made;
        },
        () => {},
      );
    },
    get post() {
      return post;
    },
    dispose: () => {
      next?.dispose();
      next = null;
      post.dispose();
    },
  };
}

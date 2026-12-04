// trail.js on the node renderer. An engine's exhaust: a thin plume of light laid behind it as it flies,
// in its ship's colour with a white-hot core along its middle, soft at its
// edges, narrow at the nozzle, swelling a little, then thinning to nothing,
// longer the faster it goes, up to a flame's length (`length`, in map units:
// seen from behind and above, anything longer runs off the bottom of the
// screen). Rick's cruiser's ripples like portal plasma and
// sheds sparks of portal green when it boosts.
// It always turns its face to the camera (so it never shows as a flat strip
// edge-on or end-on) and is gone well before it reaches the camera (by
// four fifths of the way from its engine to the lens, so riding close
// behind, it never fills the screen). One draw a plume; a ship has one for
// each engine.
//
// Boosting (`stretch` above 1), it draws out longer, a little wider and
// hotter, as an afterburner's flame does.
//
// With `cap` ({ length, peak }: engines.js's capPlume, for the ship you
// fly), the plume is never longer than cap.length at any stretch, and its
// middle never brighter than cap.peak (linear luminance): the boost draws it
// out, but doesn't brighten it. Without (the galaxy's), as it always was.
//
// createTrail({ width, life, length, wobble, sparks, cap }) → { mesh, setColors(color, core),
//   update(dt, t, nozzle, amount, camera, stretch, aft?), clear(), dispose() }
// (mesh carries the sparks too, as a child)
// `nozzle`, `camera` and the optional unit stern direction `aft` share the mesh’s parent space.
//
// What differs on the node renderer: the plume is a MeshBasicNodeMaterial
// whose colourNode is the GLSL’s fragment shader, line for line; the
// sparks were points sized by gl_PointSize, and the node renderer draws a
// point one pixel wide, so a spark is a sprite instanced once a point
// (three’s PointsNodeMaterial on a Sprite with a count, its place and its
// life instance attributes), its sizeNode the GLSL’s gl_PointSize. The
// uniforms keep their names, as uniform nodes on `material.uniforms`, so
// the frame writes `.value` as before; the flags are the same.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { abs, attribute, clamp, distance, instancedBufferAttribute, length, positionGeometry, positionView, pow, screenDPR, sin, smoothstep, uniform, uv } from 'three/tsl';
import { animateTrailSparks, createTrailRibbon } from './trailRibbon.js';


// (GLSL’s smoothstep with its edges reversed, as nodes: WGSL’s is undefined there)
const fall = (a, b, x) => smoothstep(b, a, x).oneMinus();

// VERT and FRAG, as nodes
function plumeColour(u) {
  const vFade = attribute('aFade', 'float').toVarying('vFade');
  const vSide = attribute('aSide', 'float').toVarying('vSide');
  const vAlong = attribute('aAlong', 'float').toVarying('vAlong');
  const vDist = distance(positionGeometry, u.uCam).toVarying('vDist');
  // 1 down the middle, 0 at the edges (clamped: with multisampling a pixel at
  // the edge can be shaded from just outside it, and pow() below zero is NaN)
  const across = clamp(abs(vSide).oneMinus(), 0, 1);
  const body = across.mul(across).mul(across.mul(2).oneMinus().add(2)); // across² (3 − 2 across)
  const core = pow(across, 7).mul(vAlong.oneMinus());
  // a flicker running back along it (busier for the plasma)
  const flick = sin(vAlong.mul(u.uWobble.mul(30).add(24)).sub(u.uTime.mul(u.uWobble.mul(20).add(34)))).mul(0.18).add(0.82);
  const near = smoothstep(0.45, 1.5, vDist); // gone before it reaches the camera
  return u.uColor.mul(body).add(u.uCore.mul(core)).mul(vFade).mul(vFade).mul(flick).mul(near);
}

// SPARK_VERT and SPARK_FRAG, as nodes: `position` and `life` instance attributes
function sparkMaterial(u, position, life) {
  const material = new PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: false, forceSinglePass: true });
  material.positionNode = position;
  const vLife = life.toVarying('vLife');
  // gl_PointSize, in the drawing buffer’s pixels (three’s sprite multiplies by the DPR again)
  material.sizeNode = clamp(u.uDpr.mul(life.mul(1.6).add(0.9)).mul(positionView.z.negate().reciprocal().mul(5)), 0, u.uDpr.mul(6)).div(screenDPR);
  const d = length(uv().sub(0.5));
  const a = fall(0.5, 0.0, d).mul(vLife).mul(vLife);
  material.colorNode = u.uColor.mul(a);
  material.uniforms = u;
  return material;
}

// sparks: a few motes shed at the nozzle, drifting and dying (in the parent's space)
function sparkCloud(count) {
  const pos = new Float32Array(count * 3);
  const lifeAttr = new Float32Array(count);
  // (instance attributes, under the GLSL’s names, held by a geometry of our own to free)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.InstancedBufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(lifeAttr, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = sparkMaterial({ uColor: uniform(new THREE.Color()), uDpr: uniform(1) }, instancedBufferAttribute(geo.attributes.position), instancedBufferAttribute(geo.attributes.aLife));
  const points = new THREE.Sprite(mat);
  points.count = count;
  return animateTrailSparks(points, geo);
}

export function createTrail(look = {}) {
  const { wobble = 0, sparks = 0 } = look;
  const uniforms = {
    uColor: uniform(new THREE.Color()),
    uCore: uniform(new THREE.Color()),
    uCam: uniform(new THREE.Vector3()),
    uTime: uniform(0),
    uWobble: uniform(wobble),
  };
  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true, // (added light: one pass draws the same as two)
    fog: false, // (as the ShaderMaterial took none)
  });
  mat.colorNode = plumeColour(uniforms);
  mat.uniforms = uniforms;
  return createTrailRibbon(look, mat, sparks ? sparkCloud(sparks) : null);
}

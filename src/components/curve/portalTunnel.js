// The goo tunnel seen down through Rick’s portal home (portalDraw.js hangs it
// behind the face). A short trumpet of a tube, its mouth the portal’s lip,
// narrowing away to a pale light at its far end, the show’s flat colour:
// bands of goo in the shared portal’s greens (lib/three/rickPortal.js’s
// inks), each cut from the next by a thin dark ink line, wound once round the
// tube and running away down it, so the eye is drawn in. It lies on the far
// side of the face from wherever the camera is (the vertex shader turns it
// round), and only what is seen through the mouth is drawn (each point is
// kept only if the line of sight to it crosses the face inside the lip), so
// from the side or behind there is nothing round the portal but its own
// glow. It is drawn over the face’s middle and fades out before the lip, so
// the lip, its splashes and its glow stay the face’s own. One draw: 24 sides
// by 6 rings, 288 triangles, one plain shader.
//
// createPortalTunnel(lip) → { mesh, set(t), dispose() }: lip, the face’s nominal lip radius (its mesh’s units)

import * as THREE from 'three';
import { RICK_PORTAL_NOISE } from '../../lib/three/rickPortal';

// the profile, in lip radii: how wide at each depth, from the mouth (1 wide) to the light at the far end
const PROFILE = [
  [1, 0],
  [0.86, 0.55],
  [0.67, 1.3],
  [0.47, 2.2],
  [0.3, 3.1],
  [0.17, 3.8],
  [0, 4.0],
];
const SIDES = 24;

const VERT = /* glsl */ `
uniform float uLip;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vMid;
varying vec3 vAxis;
varying float vLip;
void main() {
  vec3 mid = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 axis = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  // (the tube is made along +z: turned to run away from the camera, whichever side of the face it is on)
  vec3 p = position;
  p.z *= dot(cameraPosition - mid, axis) >= 0.0 ? -1.0 : 1.0;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vUv = uv;
  vWorld = w.xyz;
  vMid = mid;
  vAxis = axis;
  vLip = uLip * length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vMid;
varying vec3 vAxis;
varying float vLip;
${RICK_PORTAL_NOISE}
void main() {
  // where the line of sight to this point crosses the face: only what is seen through the mouth
  vec3 ray = vWorld - cameraPosition;
  float den = dot(ray, vAxis);
  float k = abs(den) > 1e-6 ? dot(vMid - cameraPosition, vAxis) / den : -1.0;
  if (k <= 0.0 || k >= 1.0) discard;
  float m = length(cameraPosition + ray * k - vMid) / vLip;
  if (m > 0.88) discard;
  float z = vUv.y; // 0 at the mouth, 1 at the far end
  float a = vUv.x * 6.2831853;
  vec2 ring = vec2(cos(a), sin(a));
  // the throat's wall: the portal's gas wound once round and running away down it, glowing by how much of it
  // there is (the portal's face as light: lib/three/rickPortal.js), hotter the deeper, to the light at its end
  float wob = rf_fbm(ring * 1.4 + vec2(z * 2.6 - uTime * 0.35, uTime * 0.1)) - 0.5;
  float b = 0.5 + 0.5 * sin(6.2831853 * (z * 6.5 + vUv.x - uTime * 0.9 + wob * 0.7));
  // (the grain round the wall, closed where the lathe's first side meets its last: the same noise a turn on,
  // blended across the turn, so no seam runs down the throat below its middle)
  vec2 gq = vec2(vUv.x * 9.0 + wob, z * 14.0 - uTime * 1.6);
  float grain = mix(rf_fbm(gq), rf_fbm(gq - vec2(9.0, 0.0)), vUv.x);
  float dens = smoothstep(0.25, 0.85, b * 0.6 + grain * 0.4);
  float heat = dens * dens * (0.35 + 1.6 * z);
  vec3 c = mix(mix(vec3(0.012, 0.16, 0.02), vec3(0.13, 1.0, 0.09), smoothstep(0.0, 0.45, heat)), vec3(0.72, 1.0, 0.42), smoothstep(0.45, 1.5, heat));
  vec3 light = c * (0.03 + 2.1 * heat) + vec3(0.8, 1.0, 0.58) * smoothstep(0.78, 1.0, z) * 9.0;
  // over the face’s middle, gone before its lip
  gl_FragColor = vec4(light, 1.0) * rf_fall(0.86, 0.6, m);
}`;

export function createPortalTunnel(lip) {
  const geo = new THREE.LatheGeometry(
    PROFILE.map(([r, z]) => new THREE.Vector2(r * lip, z * lip)),
    SIDES,
  ).rotateX(Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLip: { value: lip } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines: { OCTAVES: 2 },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'curve-portal-tunnel';
  mesh.renderOrder = 1; // (over the face, which it is seen through)
  mesh.frustumCulled = false; // (turned round in its shader: its bounds aren’t where three.js would think)
  mesh.visible = false;
  return {
    mesh,
    set(t) {
      mat.uniforms.uTime.value = t;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

// Astra's skyfield.js. 40 pc cells travel with the viewer. A 79 pc outer
// radius leaves a dark guard band inside the 5×5×5 window at every crossing.
// Keep these faint stars below the navigable systems and out of their ID book.
import * as THREE from 'three';
import { ASTRA_SKY_LIGHT } from './astraLight';
import { PC_PER_DRIFT } from './catalogFrame';
import { BAND_DRIFT } from './place';
import { skyMaterial } from './shaders';

const vertexShader = /* glsl */ `
uniform vec3 uSector, uPc, uResidents;
uniform float uDpr;
varying vec3 vColour;
varying float vBloom;
uvec4 starHash4(uvec4 x) {
  x = (x ^ (x >> 16u)) * 0x7feb352du;
  x = (x ^ (x >> 15u)) * 0x846ca68bu;
  return x ^ (x >> 16u);
}
void main() {
  int i = gl_VertexID / PER_CELL;
  ivec3 di = ivec3(i % 5, (i / 5) % 5, i / 25) - 2;
  uvec3 cell = uvec3(ivec3(uSector) + di);
  uint seed = (cell.x * 873856193u) ^ (cell.y * 19349663u) ^ (cell.z * 83492791u)
    ^ (uint(uResidents.z) * 97471127u) ^ uint(gl_VertexID % PER_CELL);
  vec4 base = vec4(starHash4(seed + uvec4(71,523,1261,2803))) / 4294967295.;
  vec3 rel = (vec3(di) + base.xyz) * 40. - uPc;
  float d = max(.0001, length(rel));
  float t = base.w;
  float absolute = t < .063 ? -2.8 + 4.4 * sqrt(t/.063) : 1.6 + 6.7 * pow(t,.83);
  float mag = absolute + 5. * log2(d * .1) * .30103;
  float flux = exp2(clamp((5.1 - mag) * .904, -11., 7.));
  float life = 1. - smoothstep(59.,79.,d);
  float energy = min(2.25,flux) * life * .55 * uResidents.x * uResidents.y;
  if (energy < .018) {
    gl_Position = vec4(3.,3.,3.,1.);
    gl_PointSize = 1.;
    return;
  }
  vec4 optics = vec4(starHash4(seed + uvec4(3329,4112,7049,8629))) / 4294967295.;
  float heat = t < .036 && optics.x < .53 ? .12 : clamp(.81 - t*.7 + .34*(optics.y-.5),0.,1.);
  vec3 rgb = mix(vec3(1.,.61,.34),vec3(1.,.96,.88),smoothstep(.01,.55,heat));
  rgb = mix(rgb,vec3(.58,.76,1.),smoothstep(.55,.97,heat));
  vColour = rgb * min(energy,.62);
  vBloom = clamp(flux*.2,0.,1.);
  gl_PointSize = max(3., uDpr * (4.15 + min(15.,2.98*pow(flux,.414))));
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(rel/d * 5095.,1.);
  gl_Position = vec4(clip.xy,clip.w*.99999,clip.w);
}`;

// A compact photosphere and a broader, dimmer halo. Heat and apparent
// magnitude affect the ratio of the two. Both star draws share the profile.
const profile = /* glsl */ `
float starLight(float r, float bloom) {
  return exp(-r * (13. + 26.*bloom)) + (.086 + .082*bloom) * exp(-r * 5.8);
}`;
const fragmentShader = /* glsl */ `
${ASTRA_SKY_LIGHT}
${profile}
varying vec3 vColour;
varying float vBloom;
void main() {
  vec2 q = (gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(astraSkyLight(vColour * starLight(dot(q,q), vBloom)), 1.);
  #include <colorspace_fragment>
}`;

// The live stars keep their true class, light falloff, focus beat and
// antialiasing floor. Map the core width from pixels to Astra's profile.
export const LIVE_STAR_FRAG = /* glsl */ `
${profile}
varying vec3 vColor;
varying float vBig;
varying float vPx;
varying float vWant;
void main() {
  vec2 p = (gl_PointCoord - .5) * vPx;
  float natural = .2 * vWant;
  float sigma = max(natural, .65);
  float radius = sigma * sqrt(2. * (13. + 26.*vBig));
  float r = dot(p,p) / (radius * radius);
  float gain = min(1., natural / .65 + .4);
  float mask = 1. - smoothstep(.16,.25,dot(p,p) / (vPx*vPx));
  gl_FragColor = vec4(vColor * starLight(r,vBig) * gain * mask, 1.);
  #include <colorspace_fragment>
}`;

// Astra's catalogue hash, scoped to a particular universe.
function fieldSeed(universe, galaxy) {
  let n = 2166136261;
  for (const ch of universe + '/' + galaxy) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return (n >>> 0) % 65521;
}

export function createNeighbours(level, universe, uDpr) {
  const count = level === 'ultra' ? 384 : 192;
  const uSector = { value: new THREE.Vector3() };
  const uPc = { value: new THREE.Vector3() };
  const uResidents = { value: new THREE.Vector3() };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(125 * count * 3), 3));
  const material = skyMaterial({
    name: 'sky.neighbours', vertexShader, fragmentShader,
    uniforms: { uSector, uPc, uResidents, uDpr }, defines: { PER_CELL: count },
    blending: THREE.AdditiveBlending, transparent: true, depthTest: true,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'Astra stellar neighbours';
  points.frustumCulled = points.visible = false;
  points.renderOrder = -19.1;
  let host = null;
  return {
    points,
    update(vantage, catalogGain = 0) {
      const { galaxy, disc, axis, band } = vantage;
      const gain = band * (1 - catalogGain);
      points.visible = gain > 0;
      if (!points.visible) return;
      if (host !== galaxy) {
        host = galaxy;
        uResidents.value.z = fieldSeed(universe, galaxy);
      }
      // Only the density follows the disc's tilt. Holding cell addresses in
      // map axes avoids a spinning foreground as the viewer passes the core.
      const [x, y, z] = disc.eye;
      const h = x * axis[0] + y * axis[1] + z * axis[2];
      const radius = Math.sqrt(Math.max(0, x*x + y*y + z*z - h*h));
      const thickness = disc.kind === 'elliptical' ? .48 : .071;
      uResidents.value.x = gain;
      uResidents.value.y = .42 + 1.58 * Math.exp(-1.67 * radius - Math.abs(h) / thickness);
      // Split in double precision before uploading the camera to the GPU.
      uPc.value.fromArray(disc.eye).multiplyScalar(disc.reach * PC_PER_DRIFT / BAND_DRIFT);
      uSector.value.copy(uPc.value).multiplyScalar(1 / 40).floor();
      uPc.value.addScaledVector(uSector.value, -40);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

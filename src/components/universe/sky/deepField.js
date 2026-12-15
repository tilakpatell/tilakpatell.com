// The deep field, drawn: ./deep.js's rows as one set of quads on the sky,
// behind the near field's galaxies (./galaxyField.js). Each is a small
// galaxy seen as it is turned to you: an ellipse along its disc (a round
// cloud of old stars stays nearly round), its heart's old light in the
// middle and its arms' young light round it, a hint of its arms where it is
// big enough on the screen to show them. Where each lies, how big it is
// drawn and how bright are the near field's rules worked out on the chip
// from the ship's place (./deep.js's DEEP_GLSL), so a cruise moves none of
// it on the page; the rows are made again only once a galaxy's cell is
// crossed, a slab of cells a frame, and the old ones drawn till then.
//
// The near field's galaxies are hidden here (hide), so none is drawn twice,
// and the band's plane dims what lies behind it (setBand: ./deep.js's
// avoidance).
//
// createDeepField({ small, level }) → { mesh, most, rings, setPlace([x, y, z], toward = it, { quick }) (drawn
//   from the first, made for the second's cell: a jump's far end; quick, a whole build at once, nobody watching),
//   setBand({ axis, band, near }), hide(ids) (the galaxies the near field draws), rows() → as last made,
//   settled() → no build under way, dispose() }

import * as THREE from 'three';
import { SECTOR } from '../../../lib/space/address';
import { GALAXY_CELL, galaxyCell } from '../../../lib/space/galaxies';
import { DEEP_GLSL, bandWidth, deepBuild, deepMost, deepRings } from './deep';
import { HOME_GALAXY } from './place';
import { SEEN_GLSL, STOPS_PER_MAG, seenUniforms } from './seen';
import { skyMaterial } from './shaders';
import { ASTRA_SKY_LIGHT } from './astraLight';

const SKY_R = 5200 * 0.98; // (behind the near field's galaxies, at 0.985, inside the band's sphere)
const KIND = { spiral: 0, barred: 1, elliptical: 2, ring: 3 };
const SLABS = 1; // a frame, on a cruise
const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const DEEP_VERT = /* glsl */ `
attribute vec3 aAt;    // its middle, less the place the rows were made from
attribute vec2 aReach; // its disc's radius, and 1 when the near field draws it
attribute vec4 aShape; // kind, arms, wind, its own number
attribute vec3 aU;     // its disc's two ways (unit): its axis is the one across them
attribute vec3 aV;
attribute vec3 aOld;
attribute vec3 aYoung;
uniform vec3 uPlace;   // the ship, less the same place
uniform float uReach;  // the field's, in the map's units
uniform vec3 uAxis;    // the band's plane, how much band there is and how wide it is (./deep.js's avoidance)
uniform float uBand;
uniform float uWidth;
varying vec2 vUv;
varying vec4 vShape;
varying vec3 vOld;
varying vec3 vYoung;
varying float vShow;
#ifdef ASTRA_DEEP
uniform vec2 uViewport;
#endif
${DEEP_GLSL}
void main() {
  vUv = position.xy;
  vShape = aShape;
  vOld = aOld;
  vYoung = aYoung;
  vec3 to = aAt - uPlace;
  float dist = max(length(to), 1.0);
  vec3 dir = to / dist;
  float span = atan(aReach.x, dist);
  float show = deepLight(span) * deepFade(dist, uReach) * avoidance(dot(dir, uAxis), uWidth, uBand) * deepInside(uBand) * (1.0 - aReach.y);
  vec4 mv = modelViewMatrix * vec4(dir * ${glsl(SKY_R)}, 1.0);
  // (seen as it is turned: its disc an ellipse whose short way is its axis on the sky; a cloud of old stars is no disc)
  vec3 n = normalize((modelViewMatrix * vec4(cross(aU, aV), 0.0)).xyz);
  vec3 c = normalize(mv.xyz);
  float face = abs(dot(n, c));
  vec2 across = n.xy - c.xy * dot(n, c);
  vec2 along = dot(across, across) > 1e-8 ? normalize(vec2(-across.y, across.x)) : vec2(1.0, 0.0);
  float cloud = step(1.5, aShape.x) * step(aShape.x, 2.5);
  float ratio = max(face, mix(0.28, 0.65, cloud));
  float size = tan(deepDrawn(span)) * ${glsl(SKY_R)};
  #ifdef ASTRA_DEEP
  // Astra's unresolved catalog galaxies. Convert the angular radius to a
  // representative distance in millions of light-years for its flux law.
  float distanceMly = .05 / max(tan(span), .00001);
  float luminosity = floor(9. * aShape.w) / 6.;
  float flux = clamp(.25 / (.001 + distanceMly * distanceMly * .003), .015, 15.) * (.3 + luminosity);
  float pixels = max(.74, uViewport.y / 1220.) * (1.3 + min(7., pow(flux,.46))) * 2.4;
  vec4 p = projectionMatrix * mv;
  p.xy += (along * position.x + vec2(-along.y, along.x) * position.y * max(.67, ratio)) * pixels / uViewport * p.w;
  vShow = min(2.1, flux) * show;
  #else
  mv.xy += (along * position.x + vec2(-along.y, along.x) * position.y * ratio) * size;
  // (as much light in less sky, edge on: lifted, as the near field's are)
  vShow = show / max(ratio, 0.45);
  vec4 p = projectionMatrix * mv;
  #endif
  gl_Position = show > 0.002 ? vec4(p.xy, p.w * 0.99999, p.w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const DEEP_FRAG = /* glsl */ `
uniform float uGain;
${SEEN_GLSL}
varying vec2 vUv;
varying vec4 vShape;
varying vec3 vOld;
varying vec3 vYoung;
varying float vShow;
${ASTRA_SKY_LIGHT}
void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  #ifdef ASTRA_DEEP
  float profile = exp(-r*r*25.) + .13*exp(-r*r*5.5);
  gl_FragColor = vec4(astraSkyLight(vec3(.87,.81,.74)*profile*vShow) * uGain * seenAmp(${STOPS_PER_MAG.toFixed(6)}), 1.);
  #else
  float kind = vShape.x;
  float cloud = step(1.5, kind) * step(kind, 2.5);
  // its heart's old light, most of it in the middle, and round it its disc's, faint: young where it has arms,
  // old where it is a cloud (so far off, a galaxy is its heart and a haze: the drawn size is its reach)
  float heart = exp(-r * r * mix(70.0, 22.0, cloud));
  float disc = exp(-r * mix(5.5, 4.5, cloud)) * (1.0 - smoothstep(0.5, 1.0, r));
  vec3 col = vOld * heart * 0.75 + mix(mix(vYoung, vec3(1.0), 0.3), vOld, 0.35 + 0.65 * cloud) * disc * 0.22;
  // (its arms, or a ring's round, only where a pixel is a small part of it: on a smaller one they are a shimmer)
  float px = fwidth(r);
  float seen = (1.0 - cloud) * (1.0 - smoothstep(0.035, 0.09, px));
  if (seen > 0.0) {
    float th = atan(vUv.y, vUv.x);
    float arm = 0.5 + 0.5 * cos(vShape.y * (th - vShape.w * 6.2832 - vShape.z * log(r + 0.05)));
    float rr = (r - 0.55) / 0.13;
    float ring = step(2.5, kind) * exp(-rr * rr);
    col += mix(vYoung, vec3(1.0), 0.3) * (disc * arm * arm * arm * (1.0 - step(2.5, kind)) + ring * 0.4) * seen * 0.3;
  }
  gl_FragColor = vec4(col * vShow * uGain * seenAmp(${STOPS_PER_MAG.toFixed(6)}), 1.0);
  #endif
  #include <colorspace_fragment>
}`;

export function createDeepField({ small = false, level = null } = {}) {
  const aperture = !small && ['mid', 'high', 'ultra'].includes(level);
  const rings = deepRings({ small, level });
  const most = deepMost(rings);
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(2, 2);
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.instanceCount = 0;
  const make = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(most * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const attrs = { at: make('aAt', 3), reach: make('aReach', 2), shape: make('aShape', 4), u: make('aU', 3), v: make('aV', 3), old: make('aOld', 3), young: make('aYoung', 3) };
  const material = skyMaterial({
    name: 'sky.deep',
    vertexShader: DEEP_VERT,
    fragmentShader: DEEP_FRAG,
    defines: aperture ? { ASTRA_DEEP: 1 } : {},
    uniforms: {
      ...(aperture && { uViewport: { value: new THREE.Vector2(1, 1) } }),
      uPlace: { value: new THREE.Vector3() },
      uReach: { value: rings * GALAXY_CELL * SECTOR },
      uAxis: { value: new THREE.Vector3(0, 1, 0) },
      uBand: { value: 0 },
      uWidth: { value: bandWidth(0) },
      ...seenUniforms(),
      uGain: { value: 0.55 },
    },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -19.7;
  if (aperture) mesh.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    const size = material.uniforms.uViewport.value;
    if (target) size.set(target.width, target.height);
    else renderer.getDrawingBufferSize(size);
  };
  let gone = false;
  let rows = [];
  let origin = null; // (the place the rows drawn were made from)
  let build = null;
  let index = new Map(); // (a galaxy's id → its instance)
  let hidden = new Set();

  const writeHidden = () => {
    const a = attrs.reach.array;
    index.forEach((i, id) => {
      a[i * 2 + 1] = hidden.has(id) ? 1 : 0;
    });
    attrs.reach.needsUpdate = true;
  };
  const write = () => {
    index = new Map();
    rows.forEach((g, i) => {
      attrs.at.array.set(g.at, i * 3);
      attrs.reach.array.set([g.reach, 0], i * 2);
      attrs.shape.array.set([KIND[g.kind] ?? 0, g.arms, g.wind, g.seed], i * 4);
      attrs.u.array.set(g.u, i * 3);
      attrs.v.array.set(g.v, i * 3);
      attrs.old.array.set(g.old, i * 3);
      attrs.young.array.set(g.young, i * 3);
      index.set(g.id, i);
    });
    geometry.instanceCount = rows.length;
    for (const a of Object.values(attrs)) a.needsUpdate = true;
    writeHidden();
  };
  const ok = (p) => [0, 1, 2].every((i) => Number.isFinite(p?.[i]));
  const sameCell = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  return {
    mesh,
    most,
    rings,
    setPlace(point, toward = point, { quick = false } = {}) {
      if (gone || !ok(point)) return;
      const want = ok(toward) ? toward : point;
      // (a build for another cell than the one wanted is let go: a jump on top of a cruise)
      if (build && !sameCell(build.cell, galaxyCell(want))) build = null;
      if (!build && (!origin || !sameCell(galaxyCell(origin), galaxyCell(want)))) build = deepBuild(want, { rings, home: HOME_GALAXY });
      if (build && build.step(quick ? 2 * rings + 1 : SLABS)) {
        rows = build.rows;
        origin = build.origin;
        build = null;
        write();
      }
      if (origin) material.uniforms.uPlace.value.set(point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]);
    },
    setBand({ axis = null, band = 1, near = 0 } = {}) {
      if (gone) return;
      if (axis) material.uniforms.uAxis.value.set(axis[0], axis[1], axis[2]).normalize();
      material.uniforms.uBand.value = band;
      material.uniforms.uWidth.value = bandWidth(near);
    },
    hide(ids = []) {
      if (gone) return;
      const next = new Set(ids);
      if (next.size === hidden.size && [...next].every((id) => hidden.has(id))) return;
      hidden = next;
      writeHidden();
    },
    rows: () => rows,
    settled: () => gone || !build,
    dispose() {
      if (gone) return;
      gone = true;
      build = null;
      geometry.dispose();
      plane.dispose();
      material.dispose();
    },
  };
}

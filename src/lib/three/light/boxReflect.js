// A cube taken from one point, read as if it were the box round that point.
// Taken from one point, a cube reflects near things from the wrong place: a
// panel a hand's width from a wall would show what the camera saw past it.
// So, as Battlefront II's local reflection volumes do (BFEngine's
// LocalIBLEntity, the web port's box reflections), a cube comes with its box:
// a reflected ray is followed from the point shaded to the box's wall, and the
// cube read towards where it meets it from where it was taken. A rough
// surface's blur is wide enough not to care, so the rougher, the more of the
// plain direction (the port's `locality`); and a point outside the box, or
// near its walls, eases back to it. Knows no world: a cockpit's cabin
// (../../../components/cockpit/liveProbe.js) is one box.
//
//   BOX_FADE                     how deep the ease back runs inside the walls (the box's units)
//   boxReflect                   GLSL: the box's uniforms and boxReflectAt(world, r, roughness)
//   BOX_VIEW                     GLSL: boxReflect(r, roughness), from a lit material's view ray
//   boxUniforms() → { probeToBox, probeHalf, probeAt, probeBoxed }   probeBoxed 0: read unboxed
//   boxed(material, uniforms)    a lit material reads its environment through the box: its own
//                                hooks kept and run first, its programs apart from the unboxed
//                                one's, and still safe for ../depthMask.js if it was
//   boxRay({ p, d, half, at, roughness }) → { dir, t, k }   the GLSL's sums (pure, tested): in
//                                the box's frame, `p` the point, `d` the ray (a unit), `at`
//                                where the cube was taken; `t` how far to the wall, `k` how much
//                                of the boxed direction is taken
//
// What the sums keep is proved in proofs/Proofs/SpaceLight.lean: the ray from
// a point in the box meets its wall and leaves it nowhere before; the share
// taken lies in [0, 1], all of it deep inside on a mirror, none at full
// roughness or outside the box.

import * as THREE from 'three';

export const BOX_FADE = 0.25;

export const boxReflect = /* glsl */ `
uniform mat4 probeToBox;
uniform vec3 probeHalf;
uniform vec3 probeAt;
uniform float probeBoxed;
vec3 boxReflectAt( const in vec3 world, const in vec3 r, const in float roughness ) {
  if ( probeBoxed < 0.5 ) return r;
  vec3 p = ( probeToBox * vec4( world, 1.0 ) ).xyz;
  vec3 d = normalize( mat3( probeToBox ) * r );
  // (no axis exactly zero: the slabs’ divisions stay finite)
  d += vec3( equal( d, vec3( 0.0 ) ) ) * 1e-5;
  vec3 far = max( ( probeHalf - p ) / d, ( - probeHalf - p ) / d );
  float t = min( min( far.x, far.y ), far.z );
  vec3 boxed = normalize( p + d * t - probeAt );
  // the rougher, the less it matters; outside the box or near its walls, none
  float a = roughness * roughness;
  vec3 out_ = max( abs( p ) - ( probeHalf - ${BOX_FADE.toFixed(2)} ), 0.0 );
  float inside = 1.0 - clamp( length( out_ ) / ${BOX_FADE.toFixed(2)}, 0.0, 1.0 );
  float k = inside * ( 1.0 - smoothstep( 0.0, 1.0, a ) ) * step( 0.0, t );
  return normalize( mix( r, transpose( mat3( probeToBox ) ) * boxed, k ) );
}
`;

// (a lit material's: the point shaded from the camera's place and the view ray back)
export const BOX_VIEW = /* glsl */ `
vec3 boxReflect( const in vec3 r, const in float roughness ) {
  return boxReflectAt( cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz, r, roughness );
}
`;

export const boxUniforms = () => ({
  probeToBox: { value: new THREE.Matrix4() },
  probeHalf: { value: new THREE.Vector3(1, 1, 1) },
  probeAt: { value: new THREE.Vector3() },
  probeBoxed: { value: 0 },
});

const UNBOX = 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );';
const BOX = 'reflectVec = boxReflect( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ), roughness );';

export function boxed(m, uniforms) {
  m.userData.boxed = true;
  const before = m.onBeforeCompile;
  // (only the fragment shader's reflection changes: a material whose depth
  // ../depthMask.js could draw before still draws the same depth)
  if (before === THREE.Material.prototype.onBeforeCompile || m.userData.maskSafe) m.userData.maskSafe = true;
  const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
  const was = ownKey ? null : String(before ?? '');
  m.onBeforeCompile = (shader, renderer) => {
    before?.call(m, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', `${boxReflect}${BOX_VIEW}\n#include <envmap_physical_pars_fragment>`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(UNBOX, BOX));
  };
  m.customProgramCacheKey = () => `${ownKey ? ownKey.call(m) : was}|boxed`;
  m.needsUpdate = true;
}

const smooth01 = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export function boxRay({ p, d, half, at, roughness }) {
  const dd = d.map((v) => (v === 0 ? 1e-5 : v));
  const far = [0, 1, 2].map((i) => Math.max((half[i] - p[i]) / dd[i], (-half[i] - p[i]) / dd[i]));
  const t = Math.min(far[0], far[1], far[2]);
  const hit = [0, 1, 2].map((i) => p[i] + dd[i] * t - at[i]);
  const hl = Math.hypot(...hit) || 1;
  const a = roughness * roughness;
  const out = [0, 1, 2].map((i) => Math.max(Math.abs(p[i]) - (half[i] - BOX_FADE), 0));
  const inside = 1 - Math.min(1, Math.max(0, Math.hypot(...out) / BOX_FADE));
  const k = inside * (1 - smooth01(a)) * (t >= 0 ? 1 : 0);
  const mixed = [0, 1, 2].map((i) => d[i] + (hit[i] / hl - d[i]) * k);
  const ml = Math.hypot(...mixed) || 1;
  return { dir: mixed.map((v) => v / ml), t, k };
}

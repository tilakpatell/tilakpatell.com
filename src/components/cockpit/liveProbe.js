// What a cockpit’s metal, paint and glass reflect, and the light they take
// from round about, from the place itself as it is now: a cube taken from the
// seat of what’s really out there (the planet, the jump’s tunnel, the desert
// at dusk) and of the cabin round it, prefiltered for every roughness (three’s
// PMREM) and set as the cabin’s environment. Its finest mips are the glints
// on chrome and the canopy’s frame; its roughest are the cabin’s diffuse
// light: the planet’s glow on the dash, the tunnel’s blue on your sleeves,
// the cabin lit by its own lit screens a frame late (a bounce of light, the
// way Battlefront II’s baked irradiance gives its rooms theirs). ./cabin.js’s
// painted sphere stays the environment until the first is taken, and on the
// levels without one.
//
// Taken from one point, a cube reflects near things from the wrong place: a
// panel a hand’s width from the dash would show what the seat sees past it.
// So, as Battlefront II’s local reflection volumes do (BFEngine’s
// LocalIBLEntity, the web port’s box reflections), a cabin’s cube comes with
// its box: a reflected ray is followed from the point shaded to the box’s
// wall, and the cube read towards where it meets it from where it was taken.
// A rough surface’s blur is wide enough not to care, so the rougher, the
// more of the plain direction (the port’s `locality`); and a point outside
// the box, or near its walls, eases back to it.
//
// Everyone in the cabin is in it too (Chewie in the dash’s varnish); the
// characters’ own materials read it unboxed (skinned, they move about the
// box’s frame), as they always read the painted one.
//
//   createLiveProbe({ renderer, pmrem, size }) → {
//     texture,                 null until the first take
//     box(root, eye)           the cabin’s box: `root`’s bounds about the seat
//     take(outside, inside, at) the cube from `at` (world), and its filtering
//     fit(root)                every lit material under `root` reads it boxed
//     dispose() }
//   sharpen(root, anisotropy): every picture under `root` sharp at a slant
//   boxReflect: the GLSL, for tests

import * as THREE from 'three';

// how far round the seat a cabin’s box reaches at most (m): a vehicle’s
// bounds take in its outside parts too (a wing, the hood)
const REACH = [2.2, 1.6, 2.6];
// how deep the fade back to the plain direction runs inside the box’s walls (m)
const FADE = 0.25;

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
  vec3 out_ = max( abs( p ) - ( probeHalf - ${FADE.toFixed(2)} ), 0.0 );
  float inside = 1.0 - clamp( length( out_ ) / ${FADE.toFixed(2)}, 0.0, 1.0 );
  float k = inside * ( 1.0 - smoothstep( 0.0, 1.0, a ) ) * step( 0.0, t );
  return normalize( mix( r, transpose( mat3( probeToBox ) ) * boxed, k ) );
}
`;
// (a lit material’s: the point shaded from the camera’s place and the view ray back)
const BOX_VIEW = /* glsl */ `
vec3 boxReflect( const in vec3 r, const in float roughness ) {
  return boxReflectAt( cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz, r, roughness );
}
`;
// The canopy’s glass (./kit.js’s glassMat): the cabin and what’s out there
// mirrored in it by Fresnel’s share, a twentieth or so face on (two faces of
// glass) and nearly all of it at a graze, added over the glass’s own tint
// and smudges rather than faded with them, so a near-clear pane still shows
// the lit consoles in it against the dark.
const GLASS = /* glsl */ `
vec3 gv = normalize( vGlassW - cameraPosition );
vec3 gn = normalize( vGlassN );
gn = dot( gn, gv ) > 0.0 ? - gn : gn;
vec3 gr = boxReflectAt( vGlassW, reflect( gv, gn ), 0.05 );
float gf = 0.08 + 0.92 * pow( 1.0 - abs( dot( gn, gv ) ), 5.0 );
vec3 shine = textureCubeUV( envMap, envMapRotation * gr, 0.04 ).rgb * gf * glassShine;
gl_FragColor = vec4( gl_FragColor.rgb * gl_FragColor.a + shine, gl_FragColor.a );
`;

const LIT = (m) => m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial);

export function createLiveProbe({ renderer, pmrem, size = 128 }) {
  const cubeTarget = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  // one cube camera a pass, each with its pass’s depth range
  const far = new THREE.CubeCamera(0.3, 6000, cubeTarget);
  // (its filter’s program made now, not on the first take)
  pmrem.compileCubemapShader();
  const near = new THREE.CubeCamera(0.02, 40, cubeTarget);
  for (const c of [far, near]) {
    c.coordinateSystem = renderer.coordinateSystem;
    c.updateCoordinateSystem();
  }
  let filtered = null;
  const uniforms = {
    probeToBox: { value: new THREE.Matrix4() },
    probeHalf: { value: new THREE.Vector3(1, 1, 1) },
    probeAt: { value: new THREE.Vector3() },
    probeBoxed: { value: 0 },
  };
  const cabin = { root: null, centre: new THREE.Vector3() };
  const _b = new THREE.Box3();
  const _t = new THREE.Matrix4();
  const _inv = new THREE.Matrix4();

  const probe = {
    texture: null,
    uniforms,
    box(root, eye) {
      // the bounds in the root’s own frame, held to REACH about the seat
      cabin.root = root;
      root.updateMatrixWorld(true);
      _inv.copy(root.matrixWorld).invert();
      _b.makeEmpty();
      root.traverse((o) => {
        if (!o.isMesh || !o.geometry || o.isSkinnedMesh || !o.visible) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(_inv);
        _b.union(box);
      });
      const [ex, ey, ez] = eye;
      const lo = new THREE.Vector3(ex - REACH[0], ey - REACH[1], ez - REACH[2]);
      const hi = new THREE.Vector3(ex + REACH[0], ey + REACH[1], ez + REACH[2]);
      if (_b.isEmpty()) _b.set(lo, hi);
      else _b.set(_b.min.max(lo), _b.max.min(hi));
      _b.getCenter(cabin.centre);
      _b.getSize(uniforms.probeHalf.value).multiplyScalar(0.5);
      uniforms.probeAt.value.set(ex, ey, ez).sub(cabin.centre);
      // (boxed from the first take: ./cabin.js’s sphere isn’t taken from anywhere)
      uniforms.probeBoxed.value = 0;
    },
    take(outside, inside, at) {
      far.position.copy(at);
      near.position.copy(at);
      far.updateMatrixWorld(true);
      near.updateMatrixWorld(true);
      const auto = renderer.autoClear;
      const target = renderer.getRenderTarget();
      const xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      renderer.autoClear = false;
      for (let face = 0; face < 6; face++) {
        renderer.setRenderTarget(cubeTarget, face);
        renderer.clear();
        renderer.render(outside, far.children[face]);
        renderer.clearDepth();
        renderer.render(inside, near.children[face]);
      }
      renderer.setRenderTarget(target);
      renderer.autoClear = auto;
      renderer.xr.enabled = xr;
      filtered = pmrem.fromCubemap(cubeTarget.texture, filtered);
      probe.texture = filtered.texture;
      uniforms.probeBoxed.value = cabin.root ? 1 : 0;
      // the box where the cabin is now (it shakes and banks with the ride)
      if (cabin.root) {
        cabin.root.updateMatrixWorld();
        uniforms.probeToBox.value.copy(cabin.root.matrixWorld).multiply(_t.makeTranslation(cabin.centre)).invert();
      }
      return probe.texture;
    },
    fit(root) {
      const seen = new Set();
      root.traverse((o) => {
        if (o.isSkinnedMesh) return;
        for (const m of [o.material].flat()) {
          if (!m || seen.has(m) || m.userData.boxed) continue;
          seen.add(m);
          if (m.userData.glass && probe.texture) glazed(m, probe.texture, uniforms);
          else if (LIT(m) && !m.envMap) boxed(m, uniforms);
        }
      });
    },
    dispose() {
      cubeTarget.dispose();
      filtered?.dispose();
      filtered = null;
      probe.texture = null;
    },
  };
  return probe;
}

// Every picture under `root` sharp at a slant (a dash seen edge-on from the
// seat smeared to its mips’ blur without): `anisotropy` taps at the most.
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'bumpMap', 'clearcoatNormalMap'];
export function sharpen(root, anisotropy) {
  root.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const k of MAPS) {
        const t = m[k];
        if (t?.isTexture && t.anisotropy < anisotropy) {
          t.anisotropy = anisotropy;
          t.needsUpdate = true;
        }
      }
    }
  });
}

// The canopy’s glass reading the cube (GLASS): three’s own reflection off
// (`reflectivity` 0), the pane’s light premultiplied by its alpha in the
// shader and the reflection added over it, blended to match.
function glazed(m, texture, uniforms) {
  m.userData.boxed = true;
  m.envMap = texture;
  m.reflectivity = 0;
  m.combine = THREE.AddOperation;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  const shine = { glassShine: { value: m.userData.shine ?? 1 } };
  const before = m.onBeforeCompile;
  const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
  m.onBeforeCompile = (shader, renderer) => {
    before?.call(m, shader, renderer);
    Object.assign(shader.uniforms, uniforms, shine);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vGlassW;\nvarying vec3 vGlassN;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGlassW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvGlassN = mat3( modelMatrix ) * normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vGlassW;\nvarying vec3 vGlassN;\nuniform float glassShine;\n#include <cube_uv_reflection_fragment>\n${boxReflect}\nvoid main() {`)
      .replace('#include <premultiplied_alpha_fragment>', GLASS);
  };
  m.customProgramCacheKey = () => `${ownKey ? ownKey.call(m) : String(before ?? '')}|glazed`;
  m.needsUpdate = true;
}

// A lit material reading the cabin’s cube through its box (boxReflect), its
// own shader changes kept and run first, and its programs apart from the
// unboxed one’s.
function boxed(m, uniforms) {
  m.userData.boxed = true;
  const before = m.onBeforeCompile;
  const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
  const was = ownKey ? null : String(before ?? '');
  m.onBeforeCompile = (shader, renderer) => {
    before?.call(m, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', `${boxReflect}${BOX_VIEW}\n#include <envmap_physical_pars_fragment>`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = boxReflect( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ), roughness );'));
  };
  m.customProgramCacheKey = () => `${ownKey ? ownKey.call(m) : was}|boxed`;
  m.needsUpdate = true;
}

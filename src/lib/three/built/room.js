// A built room on the classic renderer: what its materials take of it. A
// room is a box and a point in it. A cube is taken from that point of the
// room as it is lit (./probe.js), and every lit material standing in the
// room reads that cube as the box round it (lib/three/light/boxReflect.js:
// a reflection lines up with the walls it shows), which is also the room’s
// only fill light: no ambient, no hemisphere. A floor reads the mirror’s
// picture (./mirror.js) in place of the cube where it is smooth enough, the
// picture slid by the floor’s own relief and blurred by its roughness; and
// every surface with a normal map wears the fine grain close to (./maps.js’s
// grain()), so a wall a metre from the eye is not a blur of its tile.
//
// The method is the owner’s reference station’s (its kit.js): one
// onBeforeCompile, here in the fragment shader alone, so the depth a
// material draws is what it was. ./roomNodes.js is its twin on the node
// renderer; ./roomRules.js holds the numbers both read.
//
//   PAD: metres the box read is wider than the room, each way
//   mirrorUniforms() → { tMirror, uMirrorMatrix, uMirrorStrength }: one set a place, the mirror’s (./mirror.js)
//   grainUniform(texture) → { tGrain }: one a place
//   createRoom({ min, max, probe, env?, mirror, grain }) → {
//     min, max, probe (Vector3s);  uniforms: the box’s (boxReflect.js’s boxUniforms, set)
//     contains(point, pad?) → whether a point stands in it
//     wear(material) → the room’s own copy of a shared material (the same one each time), patched and
//       wearing the room’s cube; a material that is not a standard one is handed back as it is
//     adopt(root) → every mesh under root given the room’s copy of its material
//     setEnv(texture) → the room’s cube, on every copy;  materials() → the copies
//     dispose() → the copies freed (the shared ones are their library’s)
//   }
//     env: the room’s own factor on how strongly its cube is read (1)
//   A material’s userData says what it takes (./library.js sets them): floor (the mirror), grain
//   ([scale, lean, rough], or none), env (its own factor on the cube).

import * as THREE from 'three';
import { BOX_FADE, boxed, boxUniforms } from '../light/boxReflect';
import { MIRROR } from './roomRules';

export const PAD = BOX_FADE + 0.05;

export const mirrorUniforms = () => ({ tMirror: { value: null }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorStrength: { value: 0 } });
export const grainUniform = (texture = null) => ({ tGrain: { value: texture } });

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const TAPS = MIRROR.taps.map(([dx, dy, w]) => `mirror_ += min( textureLod( tMirror, muv_ + vec2( ${f(dx)}, ${f(dy)} ) * mpx_, mlod_ ).rgb, vec3( ${f(MIRROR.most)} ) ) * ${f(w)};`).join('\n\t\t');

const PARS = /* glsl */ `
#ifdef ROOM_MIRROR
	uniform sampler2D tMirror;
	uniform mat4 uMirrorMatrix;
	uniform float uMirrorStrength;
#endif
#ifdef ROOM_GRAIN
	uniform sampler2D tGrain;
	uniform vec3 uGrain;
#endif
`;
// (the fine grain read twice, a tile and a little under a quarter of one, so it never shows its own repeat)
const ROUGH = /* glsl */ `
#ifdef ROOM_GRAIN
	vec4 grain_ = texture2D( tGrain, vNormalMapUv * uGrain.x );
	grain_ = mix( grain_, texture2D( tGrain, vNormalMapUv * uGrain.x * 0.23 + 0.37 ), 0.35 );
	roughnessFactor = clamp( roughnessFactor + ( grain_.b - 0.5 ) * uGrain.z, 0.04, 1.0 );
	diffuseColor.rgb *= 1.0 + ( grain_.b - 0.5 ) * uGrain.z * 0.9;
#endif
`;
const LEAN = /* glsl */ `mapN.xy *= normalScale;
	#ifdef ROOM_GRAIN
		mapN.xy += ( grain_.xy * 2.0 - 1.0 ) * uGrain.y;
	#endif`;
const REFLECT = /* glsl */ `
#ifdef ROOM_MIRROR
	{
		vec3 mworld_ = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
		vec4 mclip_ = uMirrorMatrix * vec4( mworld_, 1.0 );
		vec3 mnormal_ = transformDirectionByInverseViewMatrix( normal, viewMatrix );
		vec2 muv_ = mclip_.xy / mclip_.w + mnormal_.xz * ${f(MIRROR.lean)};
		float mlod_ = material.roughness * ${f(MIRROR.blur)};
		vec2 mpx_ = ( ${f(MIRROR.spread[0])} + mlod_ * ${f(MIRROR.spread[1])} ) / vec2( textureSize( tMirror, 0 ) );
		vec3 mirror_ = vec3( 0.0 );
		${TAPS}
		float mshare_ = uMirrorStrength * ( 1.0 - smoothstep( ${f(MIRROR.fade[0])}, ${f(MIRROR.fade[1])}, material.roughness ) );
		radiance = mix( radiance, mirror_, mshare_ );
	}
#endif
`;

function patch(shader) {
  const u = this.userData.room;
  if (!u) return;
  if (this.defines?.ROOM_MIRROR !== undefined) Object.assign(shader.uniforms, u.mirror);
  if (this.defines?.ROOM_GRAIN !== undefined) {
    shader.uniforms.tGrain = u.grain.tGrain;
    shader.uniforms.uGrain = u.amount;
  }
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <envmap_physical_pars_fragment>', `${PARS}\n#include <envmap_physical_pars_fragment>`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGH}`)
    .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', LEAN))
    .replace('#include <lights_fragment_end>', `${REFLECT}\n#include <lights_fragment_end>`);
}

export function createRoom({ min, max, probe, env = 1, mirror = mirrorUniforms(), grain = grainUniform() }) {
  const lo = new THREE.Vector3(...min);
  const hi = new THREE.Vector3(...max);
  const at = new THREE.Vector3(...probe);
  const box = boxUniforms();
  // (the box’s frame is the world’s, moved to its middle; the cube’s point from there. The box read is the
  // room’s and PAD more each way: boxReflect.js eases a point within BOX_FADE of the box’s walls back to the
  // plain direction, and a room’s own floor and walls stand exactly there)
  const mid = lo.clone().add(hi).multiplyScalar(0.5);
  box.probeToBox.value.makeTranslation(-mid.x, -mid.y, -mid.z);
  box.probeHalf.value.copy(hi).sub(lo).multiplyScalar(0.5).addScalar(PAD);
  box.probeAt.value.copy(at).sub(mid);
  box.probeBoxed.value = 1;
  const copies = new Map();
  let cube = null;
  const dress = (m) => {
    m.envMap = cube;
    m.envMapIntensity = (m.userData.env ?? 1) * env;
  };
  const room = {
    min: lo,
    max: hi,
    probe: at,
    uniforms: box,
    contains: (p, pad = 0) => p.x > lo.x - pad && p.x < hi.x + pad && p.z > lo.z - pad && p.z < hi.z + pad && p.y > lo.y - pad && p.y < hi.y + pad,
    wear(shared) {
      if (!shared?.isMeshStandardMaterial) return shared;
      if (shared.userData.room) return shared;
      let m = copies.get(shared);
      if (m) return m;
      m = shared.clone();
      // (clone() copies userData by value: the uniforms are put back by reference, so one set serves the place)
      const takes = shared.userData;
      const amount = takes.grain && m.normalMap ? { value: new THREE.Vector3(...takes.grain) } : null;
      m.userData = { ...takes, room: { mirror, grain, amount } };
      m.defines = { ...m.defines };
      if (takes.floor) m.defines.ROOM_MIRROR = '';
      if (amount) m.defines.ROOM_GRAIN = '';
      m.onBeforeCompile = patch;
      boxed(m, box);
      dress(m);
      copies.set(shared, m);
      return m;
    },
    adopt(root) {
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map((m) => room.wear(m)) : room.wear(o.material);
      });
    },
    setEnv(texture) {
      cube = texture;
      for (const m of copies.values()) {
        const had = Boolean(m.envMap);
        dress(m);
        if (had !== Boolean(texture)) m.needsUpdate = true;
      }
    },
    materials: () => [...copies.values()],
    dispose() {
      for (const m of copies.values()) m.dispose();
      copies.clear();
    },
  };
  return room;
}

// The sky's light on a toon material. A drawn figure (the Rick and Morty
// cast's MeshToonMaterial) keeps its steps of light from the key, but three
// gives a toon material nothing of the scene's environment, so it stood in
// a world lit by a sky it took no light from, with a rim of light from no
// source for a fill. Here the scene's prefiltered environment is read for
// its diffuse light along the surface's normal, as three reads it for a
// standard material (getIBLIrradiance), and added to the toon's indirect
// term before the ramp's own: the shade takes the sky's colour and the
// ground's bounce, the direct term keeps its steps, and there is no
// highlight. And the ramp's own floor goes: a cast's ramp keeps part of the
// key on the side turned from it (the Meshy cast's 0.52), a fill by another
// name, which with the sky's light in would light that side twice; where
// the sky is on, the ramp is stretched so its dark end is nought and its
// lit end as it was, its steps between kept. The owner's ruling (2026-12-14): a cartoon keeps its drawn
// design and is lit properly.
//
// Three defines no USE_ENVMAP for a toon material, so the sampler is this
// file's own. A prefiltered environment is, from three r187, a cube whose
// mips are its roughnesses (PMREMGenerator's cube render target, its
// texture marked isPMREMTexture), and the diffuse light is its roughest
// mip, read as three's getIBLIrradiance reads it (textureLod at
// ENVMAP_MAX_LOD, here uToonEnvLod: the cube's mips less one, so a PMREM of
// any size is read). An environment that is not one (a picture three would
// prefilter itself) is not read (setToonSky holds the level at 0), and
// neither is one whose diffuse the scene takes from a light probe instead,
// which a toon material has from three already: the scene says so with `on`.
//
// TOON_SKY: the uniforms every such material shares ({ uToonEnv,
//   uToonEnvLevel, uToonEnvLod, uToonEnvTurn })
// isPmrem(texture) → whether it is a prefiltered cube three made, the kind read
// toonSkyShader(fragmentShader) → the fragment shader with the term in (pure)
// skyOnToon(material) → material: taught once; a copy of it is not marked
// skyOnFigure(root) → how many materials: every toon material under root
//   taught, and its rim of light (lib/three/ink.js's rimToon) put out: a
//   rim was a fill from no source, which the sky's light now is in truth
// setToonSky(scene, on = true) → the level now: the scene's environment, its
//   strength and its turn into the uniforms, each frame the scene is drawn
// turnOf(rotation, out) → out: an environment's rotation as three hands it
//   to its own shaders (a Matrix3)

import * as THREE from 'three';

export const TOON_SKY = {
  uToonEnv: { value: null },
  uToonEnvLevel: { value: 0 },
  uToonEnvLod: { value: 0 },
  uToonEnvTurn: { value: new THREE.Matrix3() },
};
export const isPmrem = (texture) => texture?.isPMREMTexture === true && texture.mipmaps?.length > 0;

const AT_COMMON = '#include <common>';
const AT_END = '#include <lights_fragment_end>';
const AT_RAMP = '#include <gradientmap_pars_fragment>';
const PARS = `
uniform samplerCube uToonEnv;
uniform float uToonEnvLevel;
uniform float uToonEnvLod;
uniform mat3 uToonEnvTurn;`;
// (the ramp read through this from here on: three's own lights_toon_pars_fragment calls it by the old name)
const RAMP = `
vec3 toonSkyGradient( vec3 normal, vec3 lightDirection ) {
	vec3 ramp = getGradientIrradiance( normal, lightDirection );
	if ( uToonEnvLevel <= 0.0 ) return ramp;
	#ifdef USE_GRADIENTMAP
		float toonSkyFloor = texture2D( gradientMap, vec2( 0.0, 0.0 ) ).r;
	#else
		float toonSkyFloor = 0.7;
	#endif
	return max( ( ramp - toonSkyFloor ) / max( 1.0 - toonSkyFloor, 0.001 ), 0.0 );
}
#define getGradientIrradiance toonSkyGradient`;
const TERM = `
#if defined( RE_IndirectDiffuse )
	if ( uToonEnvLevel > 0.0 ) {
		vec3 toonSkyNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		irradiance += PI * textureLod( uToonEnv, uToonEnvTurn * toonSkyNormal, uToonEnvLod ).rgb * uToonEnvLevel;
	}
#endif`;

export function toonSkyShader(fragmentShader) {
  if (fragmentShader.includes('uToonEnvLevel')) return fragmentShader;
  if (!fragmentShader.includes(AT_COMMON) || !fragmentShader.includes(AT_END) || !fragmentShader.includes(AT_RAMP)) return fragmentShader;
  return fragmentShader.replace(AT_COMMON, `${AT_COMMON}${PARS}`).replace(AT_RAMP, `${AT_RAMP}${RAMP}`).replace(AT_END, `${TERM}\n${AT_END}`);
}

export function skyOnToon(material) {
  if (!material?.isMeshToonMaterial || material.userData.toonSky) return material;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, TOON_SKY);
    shader.fragmentShader = toonSkyShader(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => `${key.call(material)}|toonSky`;
  // (a mark a copy doesn't take: Material.copy copies userData through JSON, as lib/three/house.js's is kept off)
  Object.defineProperty(material.userData, 'toonSky', { value: true, enumerable: false, configurable: true });
  material.needsUpdate = true;
  return material;
}

export function skyOnFigure(root) {
  let n = 0;
  root?.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m?.isMeshToonMaterial) continue;
      skyOnToon(m);
      if (m.userData.rim) m.userData.rim.rimStrength.value = 0;
      n++;
    }
  });
  return n;
}

const euler = new THREE.Euler();
const m4 = new THREE.Matrix4();
export function turnOf(rotation, out = new THREE.Matrix3()) {
  // (three's WebGLMaterials, for an environment that is not a cube texture: the turn the other way)
  euler.copy(rotation);
  euler.x *= -1;
  euler.y *= -1;
  euler.z *= -1;
  return out.setFromMatrix4(m4.makeRotationFromEuler(euler));
}

export function setToonSky(scene, on = true) {
  const env = scene?.environment ?? null;
  const fits = isPmrem(env);
  TOON_SKY.uToonEnv.value = fits ? env : null;
  TOON_SKY.uToonEnvLevel.value = on && fits ? (scene.environmentIntensity ?? 1) : 0;
  TOON_SKY.uToonEnvLod.value = fits ? env.mipmaps.length - 1 : 0;
  if (fits) turnOf(scene.environmentRotation, TOON_SKY.uToonEnvTurn.value);
  return TOON_SKY.uToonEnvLevel.value;
}

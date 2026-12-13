// A world seen from across the map, shaded by its own star: keyHook(mat,
// key, sun, share, fix) swaps the scene's key light's direction for `sun` (the world's
// own, a Vector3 in world space) inside three's light loop. The key is found
// by its direction (`key`: { value: Vector3 }, shared, set from the key light
// each frame), whatever order the lights are in; the fill and any other light
// are left alone. Apply it last of a material's hooks: it expands three's
// light loop, so a hook after it couldn't find that include. (It defines
// KEY_SUN, so a hook before it can tell its sun from the fill: celShade.)
//
// `share` ({ value: n }, the world's own, written by the scene) is how much of
// the key that world takes: the key light is as strong as where the camera
// is makes it, and a world's light goes by how far it is from its own star
// (universe/lighting.js's worldShare), so the scene sets the ratio. Without
// one it is 1: the key as it is, the picture as it was.
//
// `fix` ({ value: THREE.Color }, shared by the scene's worlds) puts back what
// the key lost where the camera is and the world didn't: in a world's shadow
// (universe/keyShade.js) the key at the ship is dimmed and reddened, and
// every world still in its own star's light is shown as it was, by the
// key's whole light over its shaded light, a channel at a time. Without one
// it is white: the key as it is.

import * as THREE from 'three';

export function keyHook(mat, key, sun, share = null, fix = null) {
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uKeyW = key;
    shader.uniforms.uKeySunW ??= { value: sun };
    shader.uniforms.uKeyShare = share ?? { value: 1 };
    shader.uniforms.uKeyFix = fix ?? { value: new THREE.Color(1, 1, 1) };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n#define KEY_SUN\nuniform vec3 uKeyW;\nuniform vec3 uKeySunW;\nuniform float uKeyShare;\nuniform vec3 uKeyFix;').replace(
      '#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight );
        if ( dot( directLight.direction, normalize( ( viewMatrix * vec4( uKeyW, 0.0 ) ).xyz ) ) > 0.9999 ) {
          directLight.direction = normalize( ( viewMatrix * vec4( uKeySunW, 0.0 ) ).xyz );
          directLight.color *= uKeyShare * uKeyFix;
        }`,
      ),
    );
  };
  mat.customProgramCacheKey = () => `sun${prevKey ? `-${prevKey.call(mat)}` : ''}`;
}

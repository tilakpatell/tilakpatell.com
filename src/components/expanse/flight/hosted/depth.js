// A hosted planet's leaves, drawn to depth alone. Astra draws the ground
// (./astra.js); the flight's leaves are the same hills (made from Astra's
// height: lib/land/flight/hosted.js), so drawn into the depth buffer with no
// colour they hide whatever of the site's stands behind them, as the hill
// the ship would hit. The flight flies a flat chart; Astra's sphere falls
// away under it (./frame.js's dropAt), so each vertex is put down by the
// fall at its distance from the eye: a far ridge hides what Astra shows it
// hiding, not what it would on a flat world.
//
//   hostedDepth(radius) → the leaves' material (metres: the planet's radius)
//   hostedShade(radius) → the leaves' material with the sun's shadow on Astra's ground: lit and
//     shadowed as a white face, it writes the share of light kept (in shadow: the sky's share; in sun:
//     1) and is multiplied into Astra's colour, so the site's things shade Astra's ground by the sun
//     they take from it and no more (Astra's own relief shade stays Astra's: the leaves cast nothing)
//   shadeShader(shader, radius) → three's Lambert shader text with the fall and KEPT, the patch hostedShade uses
//   FALL → the vertex sum, for the checks; KEPT → the share-of-light line

import * as THREE from 'three';

export const FALL = 'w.y -= uRadius * (1.0 - cos(length(w.xz - cameraPosition.xz) / uRadius));';

// (the light kept against the light unshadowed: the first directional light is the sun, ./scene.js adds it
// first; its own light, unshadowed, is worked out again here and set beside what three's loop left it)
export const KEPT = `vec3 flightFull = reflectedLight.indirectDiffuse;
#if NUM_DIR_LIGHTS > 0
  flightFull += directionalLights[ 0 ].color * saturate( dot( normal, directionalLights[ 0 ].direction ) ) * RECIPROCAL_PI;
#endif
  vec3 flightLit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  gl_FragColor = vec4( clamp( flightLit / max( flightFull, vec3( 1e-4 ) ), 0.0, 1.0 ), 1.0 );
  return; // (a share, not a colour: no tone map, no encoding, no fog after it)`;

// (three's shader text given the planet's fall, and with `kept` the light-kept output: pure, on the text)
export function shadeShader(shader, radius, { kept = true, screen = null } = {}) {
  shader.uniforms.uRadius = { value: radius };
  if (screen) return screenShader(shader, screen);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uRadius;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec4 w = modelMatrix * vec4(transformed, 1.0);
    ${FALL}
    transformed.y = (inverse(modelMatrix) * w).y;
  }`);
  if (kept) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', KEPT);
  return shader;
}

// The screen's face: where Astra keeps its depth (#3141's host-depth) the leaves are not drawn, so a
// face over the whole frame reads Astra's ground depth (frame.groundDepth: lib/three/light/hostShade.js's
// groundDepthOf), turns it back into metres (metresOf's sum) and into the world point under each pixel
// (pointOf's), takes the ground's slope from that point's neighbours, and stands both in for the point
// the sun's squares are looked up at (STAND, through flightShade.js's teachShade). It writes the light
// kept, multiplied into Astra's colour, as the leaves do; sky (depth 1) is left alone.
export const STAND = `
vec4 flightP;
vec3 flightN;
#define vSunShadowWorldPosition flightP
#define vSunShadowWorldNormal flightN`;
const SCREEN_PARS = `
uniform sampler2D uGroundDepth;
uniform vec2 uPlanes;
uniform vec2 uSize;
uniform mat4 uProjInv;
uniform mat4 uCamWorld;`;
export const SCREEN_POINT = `
  float flightD = texture( uGroundDepth, gl_FragCoord.xy / uSize ).r;
  if ( flightD >= 1.0 ) discard;
  float flightZ = uPlanes.x / max( 1.0 - flightD * ( uPlanes.y - uPlanes.x ) / uPlanes.y, uPlanes.x / uPlanes.y );
  vec4 flightRay = uProjInv * vec4( gl_FragCoord.xy / uSize * 2.0 - 1.0, 1.0, 1.0 );
  vec3 flightDir = flightRay.xyz / flightRay.w;
  vec3 flightW = ( uCamWorld * vec4( flightDir * ( flightZ / -flightDir.z ), 1.0 ) ).xyz;
  flightN = normalize( cross( dFdx( flightW ), dFdy( flightW ) ) );
  if ( flightN.y < 0.0 ) flightN = -flightN;
  flightP = vec4( flightW, flightZ );`;
function screenShader(shader, screen) {
  Object.assign(shader.uniforms, screen);
  shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n  gl_Position = vec4( position.xy, 0.0, 1.0 );');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>${SCREEN_PARS}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${SCREEN_POINT}`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize( ( viewMatrix * vec4( flightN, 0.0 ) ).xyz );')
    .replace('#include <opaque_fragment>', KEPT);
  return shader;
}

// one leaf for both: depth alone (a plain face, no colour written, no light worked out), or the shade
function leaf(radius, kept, screen = null) {
  const m = kept ? new THREE.MeshLambertMaterial({ name: 'flight-ground-hosted', color: 0xffffff }) : new THREE.MeshBasicMaterial({ name: 'flight-ground-hosted', colorWrite: false });
  if (kept) {
    m.blending = THREE.CustomBlending;
    m.blendEquation = THREE.AddEquation;
    m.blendSrc = THREE.ZeroFactor;
    m.blendDst = THREE.SrcColorFactor;
  }
  m.onBeforeCompile = (shader) => shadeShader(shader, radius, { kept, screen });
  m.customProgramCacheKey = () => (screen ? 'flight-ground-hosted-screen' : kept ? 'flight-ground-hosted-shade' : 'flight-ground-hosted-depth');
  m.userData.radius = radius;
  return m;
}

export const hostedDepth = (radius) => leaf(radius, false);
export const hostedShade = (radius) => leaf(radius, true);

// the screen's face, its uniforms set each frame by update(frame, camera) → whether it draws (Astra kept
// its ground's depth this frame); a mesh to add to the scene, taught the squares with STAND
export function hostedScreen(radius, { groundDepthOf }) {
  const screen = {
    uGroundDepth: { value: null },
    uPlanes: { value: new THREE.Vector2(1, 2) },
    uSize: { value: new THREE.Vector2(1, 1) },
    uProjInv: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
  };
  const material = leaf(radius, true, screen);
  material.name = 'flight-ground-screen';
  material.depthTest = false;
  material.depthWrite = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.name = 'flight-ground-screen';
  mesh.frustumCulled = false;
  // (first of all: it multiplies Astra's colour alone, and the site's things draw over it, never darkened by
  // the shade of the ground behind them; no depth test, so nothing it draws over hides it)
  mesh.renderOrder = -1e6;
  mesh.receiveShadow = true;
  mesh.userData.receiveOnly = true;
  mesh.visible = false;
  return {
    mesh,
    material,
    update(frame, camera) {
      const g = groundDepthOf(frame);
      mesh.visible = Boolean(g);
      if (!g) return false;
      screen.uGroundDepth.value = g.texture;
      screen.uPlanes.value.set(g.planes[0], g.planes[1]);
      screen.uSize.value.set(g.size[0], g.size[1]);
      screen.uProjInv.value.copy(camera.projectionMatrixInverse);
      screen.uCamWorld.value.copy(camera.matrixWorld);
      return true;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

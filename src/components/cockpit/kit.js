// What the cockpits are built from: seeded randomness, textures painted on
// canvases at load (panel plates and their seams, consoles of buttons and
// labels, wear), the shared materials, glass that reads as glass from the
// inside, little screens that redraw themselves, and status lights that
// blink. Nothing here is downloaded: a cockpit's surfaces are drawn by its
// own code, so they stay sharp up close and cost no bandwidth.

import * as THREE from 'three';
import {
  consoleMaps,
  freeKit,
  glowTexture,
  makeBlinkersMesh,
  makeConsoleMat,
  makeGlowSprite,
  makePlated,
  makeScreen,
  paintGlassDirt,
  painted,
  planarUV,
  platingMaps,
  rng,
  roundedBox,
  shade,
  tubeAlong,
} from './kitCore';

export { consoleMaps, freeKit, glowTexture, painted, planarUV, platingMaps, rng, roundedBox, shade, tubeAlong };

// A plated material from platingMaps, repeated `rx` × `ry` times.
export function plated(maps, options) {
  return makePlated(THREE.MeshStandardMaterial, maps, options);
}

// A console's material from consoleMaps; `glow` scales its lit buttons.
export function consoleMat(maps, options) {
  return makeConsoleMat(THREE.MeshStandardMaterial, maps, options);
}

// A small screen that redraws itself: `draw(ctx, w, h, t)` about `fps` times a
// second while its cockpit is shown. Emissive, so it lights up the dark.
export function screen(w, h, draw, options) {
  return makeScreen(THREE.MeshBasicMaterial, w, h, draw, options);
}

// Status lights: small emissive dots that blink each at its own pace, all
// one draw. `spots` are [x, y, z] in the parent's space; `colors` cycle.
export function blinkers(spots, options = {}) {
  const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = { value: 0 };
    mat.userData.shader = s;
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'attribute vec2 aBlink;\nuniform float uTime;\nvarying float vOn;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = step(aBlink.y, fract(uTime * (0.25 + aBlink.x * 1.4) + aBlink.x * 9.1));');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vOn;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.08, 2.4, vOn);');
  };
  mat.customProgramCacheKey = () => 'cockpit-blink';
  const mesh = makeBlinkersMesh(mat, spots, options);
  return {
    mesh,
    tick(t) {
      if (mat.userData.shader) mat.userData.shader.uniforms.uTime.value = t;
    },
  };
}

// Glass seen from inside: nearly clear face on, a faint tint and reflection
// thickening towards grazing angles, smudges and fine scratches that catch
// the light. Cheap (no transmission pass). Draw it last.
export function glassMat({ tint = '#b9d2e6', opacity = 0.035, rim = 0.14, smudge = 0.5, seed = 9 } = {}) {
  const dirt = paintGlassDirt(seed);
  const mat = new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, toneMapped: true });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uDirt = { value: dirt };
    s.uniforms.uLight = { value: new THREE.Color(1, 1, 1) };
    mat.userData.shader = s;
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec3 vGV;\nvarying vec3 vGN;\nvarying vec2 vGU;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGV = -mvPosition.xyz;\nvGN = normalize(normalMatrix * normal);\nvGU = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform sampler2D uDirt;\nuniform vec3 uLight;\nvarying vec3 vGV;\nvarying vec3 vGN;\nvarying vec2 vGU;\nvoid main() {')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float facing = abs(dot(normalize(vGN), normalize(vGV)));
        float fres = pow(1.0 - facing, 3.0);
        float d = texture2D(uDirt, vGU * 2.0).r;
        diffuseColor.rgb = mix(diffuseColor.rgb, uLight, d * 0.6);
        diffuseColor.a = ${opacity.toFixed(3)} + fres * ${rim.toFixed(3)} + d * ${(smudge * 0.12).toFixed(3)};`,
      );
  };
  mat.customProgramCacheKey = () => `cockpit-glass-${opacity}-${rim}-${smudge}`;
  // (the live probe's reflection reads this: ./liveProbe.js)
  mat.userData.glass = true;
  // (its shader's `d`, the smudges and scratches here, which the probe's glazing lights: ./liveProbe.js's SUN; a
  // clean pane, `smudge` 0, has none for the star to catch in)
  mat.userData.glassDirt = smudge > 0;
  // how the light outside catches the smudges (the tunnel's blue, the portal's green)
  mat.userData.setLight = (c) => mat.userData.shader?.uniforms.uLight.value.copy(c);
  return mat;
}

export function glowSprite(color, size, opacity = 1) {
  return makeGlowSprite(THREE.SpriteMaterial, color, size, opacity);
}

// Rick's space cruiser, the classic WebGL/GLSL backend over ./cruiserCore.js.
// The cruiser's floor is y = 0, its nose down −z; units are metres.

import * as THREE from 'three';
import { createMeshyCast } from '../../rickmorty/portal/meshyCast';
import { glowSprite, painted, roundedBox, screen, tubeAlong } from '../kit';
import { portalDisc } from './cruiserFlume';
import { INK, applyInk, buildCruiser, flatRamp, prefetchCruiser } from './cruiserCore';

export function prefetch() {
  return prefetchCruiser();
}

// The ink line: each mesh's back faces drawn flat dark, pushed out along
// the normals in view space (so `width` is in metres whatever the scale),
// skinned meshes included.
function ink(root, width, opts) {
  const mat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        #ifdef USE_SKINNING
          vec3 inkN = normalize(transformedNormal);
        #elif defined( USE_INSTANCING )
          vec3 inkN = normalize(normalMatrix * (mat3(instanceMatrix) * normal));
        #else
          vec3 inkN = normalize(normalMatrix * normal);
        #endif
        mvPosition.xyz += inkN * ${width.toFixed(4)} * max(1.0, -mvPosition.z * 0.35);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    );
  };
  mat.customProgramCacheKey = () => `cockpit-ink-${width}`;
  return applyInk(root, mat, opts);
}

const cel = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: flatRamp(), ...extra });

// A Meshy character's texture as a cel: every texel snapped to the nearest
// of the show's colours for them (the darkest stay ink), so the soft paint
// and smudges a generated texture has come out as clean flat shapes.
function drawnSkin(map, palette) {
  const m = cel(0xffffff, { map });
  const pal = palette.map((c) => new THREE.Color(c));
  m.onBeforeCompile = (s) => {
    s.uniforms.uPal = { value: pal };
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform vec3 uPal[${pal.length}];\nvoid main() {`).replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec3 c = sqrt(max(diffuseColor.rgb, 0.0));
        vec3 best = uPal[0];
        float bd = 1e9;
        for (int i = 0; i < ${pal.length}; i++) {
          vec3 d = c - sqrt(uPal[i]);
          float e = dot(d, d);
          if (e < bd) { bd = e; best = uPal[i]; }
        }
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = lum < 0.025 ? vec3(0.008, 0.005, 0.012) : best;
      }`,
    );
  };
  m.customProgramCacheKey = () => `drawn-skin-${palette.join('')}`;
  return m;
}

// the dome: a bubble of glass, faintly cyan, white where it turns away
function domeMaterial() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xc8f4f4, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec3 vV;\nvarying vec3 vN;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvV = -mvPosition.xyz;\nvN = normalize(normalMatrix * normal);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vV;\nvarying vec3 vN;\nvoid main() {').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
      diffuseColor.a = 0.05 + f * f * 0.5;`,
    );
  };
  mat.customProgramCacheKey = () => 'cruiser-dome';
  return mat;
}

const BACKEND = {
  Standard: THREE.MeshStandardMaterial,
  basic: (o) => new THREE.MeshBasicMaterial(o),
  cel,
  drawnSkin,
  ink,
  domeMaterial,
  kit: { painted, roundedBox, screen, tubeAlong, glowSprite },
  createMeshyCast,
  portalDisc,
};

export async function build(opts) {
  return buildCruiser(opts, BACKEND);
}

// The ink line round the cast, and a rim of light on them.
// Shared normal smoothing and hull mesh attachment live in ./inkCore.js so
// inkNodes.js reaches no GLSL.

import * as THREE from 'three';
import { INK, attachInkHull, smoothNormals } from './inkCore';

export { smoothNormals };

export function inkHull(root, width, { clipY = null, color = INK, near = 0, sink = 0 } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'attribute vec3 inkNormal;\nvarying float vInkY;\nvarying float vInkZ;\nvoid main() {')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = inkNormal;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3( tangent.xyz );\n#endif')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vInkY = position.y;
          #ifdef USE_SKINNING
            vec3 inkN = normalize(transformedNormal);
            #ifdef FLIP_SIDED
              inkN = -inkN;
            #endif
          #else
            vec3 inkN = normalize(normalMatrix * inkNormal);
          #endif
          mvPosition.xyz += inkN * ${width.toFixed(4)};
          vInkZ = -mvPosition.z;
          ${sink > 0 ? `mvPosition.xyz += normalize(mvPosition.xyz) * ${sink.toFixed(4)};` : ''}
          gl_Position = projectionMatrix * mvPosition;
        }`,
      );
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying float vInkY;\nvarying float vInkZ;\nvoid main() {\n${near > 0 ? `if (vInkZ < ${near.toFixed(2)}) discard;` : ''}\n${clipY == null ? '' : `if (vInkY > ${clipY.toFixed(5)}) discard;`}`);
  };
  mat.customProgramCacheKey = () => `ink-${width.toFixed(4)}-${clipY}${near > 0 ? `-near-${near.toFixed(2)}` : ''}${sink > 0 ? `-sink-${sink.toFixed(4)}` : ''}`;
  return attachInkHull(root, mat, width);
}

// proved in proofs/Proofs/Ink.lean
export function inkReach(width, fov, heightPx, minPx = 1) {
  return (width * heightPx) / (2 * Math.tan((fov * Math.PI) / 360) * minPx);
}

export function rimToon(material, { color = 0xffffff, power = 3, strength = 0.35 } = {}) {
  const rim = { rimColor: { value: new THREE.Color(color) }, rimPower: { value: power }, rimStrength: { value: strength } };
  material.userData.rim = rim;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r);
    Object.assign(s.uniforms, rim);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform vec3 rimColor;\nuniform float rimPower;\nuniform float rimStrength;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight += rimColor * diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), rimPower) * rimStrength;
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `${key.call(material)}|rim`;
  return material;
}

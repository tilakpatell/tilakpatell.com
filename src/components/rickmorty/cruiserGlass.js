// The cruiser's dome as glass, in GLSL: a patch on whatever material the
// saucer wears (a toon ramp's on its own page, ./cruiser3d.js; a plain lit
// one where another world draws it, ./cruiserPlain.js), so it reaches no
// paint of its own.
//
// glassDome(body) → the rim's height, in the meshes' units

import { GLASS } from './cruiser3dCore';

// The saucer's dome as glass: everything above the rim (GLASS of the way up
// each mesh, in its own units) see-through face-on and thicker towards its
// edges, so it reads as a bubble with the crew in it. Each mesh gets its own
// copy of its material (in userData.glass, to dispose); returns the rim's
// height in the meshes' units.
export function glassDome(body) {
  const bubble = body.getObjectByName('Bubble');
  let glassY = null;
  body.traverse((o) => {
    if (!o.isMesh || (bubble && o !== bubble)) return;
    o.geometry.computeBoundingBox();
    const { min, max } = o.geometry.boundingBox;
    glassY = bubble ? min.y - 0.005 : min.y + (max.y - min.y) * GLASS;
    const m = o.material.clone();
    m.transparent = true;
    if (bubble) {
      m.opacity = 0.63;
      m.depthWrite = false;
      o.userData.noPaint = true;
    }
    // (on top of what its material already does to its shaders: its rim of light)
    const before = o.material.onBeforeCompile;
    const key = o.material.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      before?.call(m, s, r);
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vGlassY;\nvoid main() {\nvGlassY = position.y;');
      // see-through face on, thicker towards its edges, so it reads as a bubble
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying float vGlassY;\nvoid main() {\nfloat glass = 0.0;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          glass = smoothstep(${glassY.toFixed(5)} - 0.004, ${glassY.toFixed(5)} + 0.004, vGlassY);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.95, 0.96), glass * 0.6);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            float rim = 1.0 - abs(normal.z);
            diffuseColor.a *= mix(1.0, 0.16 + 0.6 * rim * rim, glass);
          }`,
        );
    };
    m.customProgramCacheKey = () => `${key.call(o.material)}|glass-${glassY}`;
    o.material = m;
    o.userData.glass = m;
  });
  return glassY;
}

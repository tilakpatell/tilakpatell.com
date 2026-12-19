import * as T from 'three';
import { quality } from '../../lib/device';
import { keyOffsets, shadowPlan, texelOf } from '../../lib/three/pictureRules';

// The polished deck has its own reflection shader. Give it the same shadow
// coordinates and filter as the hull, without darkening reflected lamps.
function receiver(deck) {
  const m = deck.material;
  deck.receiveShadow = true;
  m.lights = true;
  Object.assign(m.uniforms, T.UniformsUtils.clone(T.UniformsLib.lights));
  m.vertexShader = m.vertexShader
    .replace('#include <common>', '#include <common>\n#include <shadowmap_pars_vertex>')
    .replace('#include <logdepthbuf_vertex>', `
      #include <logdepthbuf_vertex>
      #include <beginnormal_vertex>
      #include <defaultnormal_vertex>
      #include <begin_vertex>
      #include <worldpos_vertex>
      #include <shadowmap_vertex>`);
  m.fragmentShader = `
    #include <common>
    #include <bsdfs>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>
  ` + m.fragmentShader;
}

// Only the camera moves in these two rooms. The view from the aperture
// stays fixed for a visit, including the second pass for the reflection.
// Drawn once (autoUpdate off), the map is held to SHADOW_MAX: the bridge's
// 14 m span at 2,048 texels is a texel under 1.4 cm (the hangar's 34 m one
// 3.3 cm, under its filter's soft edge), and Ultra's 4,096 was 64 to 128 MB
// more a kept room, and its upload, for nothing the eye could tell apart.
export const SHADOW_MAX = 2048;
export function deckLight(scene, key, span, level = quality().level) {
  const wanted = shadowPlan(level, span);
  const size = Math.min(wanted.size, SHADOW_MAX);
  // (its offsets in the texels it is drawn at)
  const plan = { ...wanted, size, texel: texelOf(wanted.span, size) };
  const { shadow } = key;
  const far = key.position.length() + 2 * span;
  key.castShadow = true;
  Object.assign(shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far });
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(plan.size, plan.size);
  Object.assign(shadow, keyOffsets(plan, 1, far, { normal: 0.85, depth: 1.1 }));
  shadow.radius = plan.size >= 2048 ? 3 : 1.5;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;
  scene.traverse((o) => {
    if (o.isReflector) receiver(o);
    if (!o.isMesh || !o.material?.isMeshStandardMaterial) return;
    o.receiveShadow = true;
    o.castShadow = !o.material.transparent;
  });
  return () => shadow.dispose();
}

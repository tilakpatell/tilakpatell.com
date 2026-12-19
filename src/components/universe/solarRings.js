// Cassini's radial colour and opacity, Voyager's brightness on both sides.
// The strip already includes the reflected light. Use its measured ratio
// of transmitted to reflected light on the underside, keeping the same hue.
// The 0.12 floor is the one baked into the colour by scripts/ring-maps.mjs.
import * as THREE from 'three';
import { BODY } from '../../lib/three/bodyLight';
import { installRingShadows } from '../../lib/three/ringShadow';
import { KEY } from './lighting';
import { RING_PASS } from './ringPass';
import { SOLAR_RINGS } from './solarMaps';
import { ringMode } from '../expanse/scene/ringPhoto';
import { createSaturnPhoto } from '../expanse/scene/ringSaturnPhoto';

// (`?rings=photo`: the photoreal ring from the same strips, in this one's place: expanse/scene/ringSaturnPhoto.js.
// The sun's disc at Saturn, radians, for the planet's shadow's soft edge)
const SUN_DISC_AT_SATURN = 0.00049;

// Average a pixel's radial footprint at the appropriate mip level. The
// opacity already averages the fraction blocked where the gaps are finer
// than a pixel. Slant it as ringPass.js's metAt does (Proofs/Rings.lean).
const STRIP = /* glsl */ `
#ifdef USE_MAP
  float u = (length(vRingAt) - uBand.x) / (uBand.y - uBand.x);
  float span = fwidth(u);
  float level = log2(max(1.0, span * float(textureSize(map, 0).x)));
  float mu = dot(vRingN, normalize(cameraPosition - vShadeW));
  bool transmitted = uHasRingLight && mu * dot(vRingN, uPlanetSun) < 0.0;
  vec4 band = vec4(0.0);
  vec2 light = vec2(0.0);
  for (int i = -2; i <= 2; i++) {
    vec2 at = vec2(clamp(u + float(i) * span * 0.2, 0.0, 1.0), 0.5);
    band += textureLod( map, at, level ) * 0.2;
    if (transmitted) light += textureLod( uRingLight, at, level ).rg * 0.2;
  }
  if (transmitted) {
    band.rgb *= (0.12 + 0.88 * light.g) / (0.12 + 0.88 * light.r);
  }
  // Subtle Mie forward-scatter silver-blue boost when backlit (matches agy-space-ilm-v002 manifest)
  vec3 vRingToEye = normalize(cameraPosition - vShadeW);
  float fwdW = smoothstep(-0.10, 0.72, dot(-vRingToEye, uPlanetSun)) * 0.42;
  band.rgb = mix(band.rgb, band.rgb * vec3(0.92, 0.97, 1.06) * 1.18, fwdW);
  band.a = 1.0 - pow(max(0.0, 1.0 - band.a), 1.0 / max(abs(mu), ${RING_PASS.mu}));
  diffuseColor *= band;
#endif`;

export function createSolarRings({ planet, sun, share }) {
  const profile = SOLAR_RINGS.saturn;
  const scale = planet.geometry.parameters.radius / profile.planet;
  const inner = profile.inner * scale;
  const outer = profile.outer * scale;
  const geometry = new THREE.RingGeometry(inner, outer, 512);
  // Radial UVs also work on renderers without the fragment hook.
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, i < uv.count / 2 ? 0 : 1, 0.5);
  const material = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  material.forceSinglePass = true;
  material.color.setScalar(KEY * BODY.sun * share / Math.PI);
  const uniforms = {
    uBand: { value: new THREE.Vector2(inner, outer) },
    uRingLight: { value: null },
    uHasRingLight: { value: false },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const vars = 'varying vec2 vRingAt; varying vec3 vRingN;';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vars}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRingAt = position.xy; vRingN = normalize(modelMatrix[2].xyz);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${vars}\nuniform vec2 uBand; uniform sampler2D uRingLight; uniform bool uHasRingLight;`)
      .replace('#include <map_fragment>', STRIP);
  };
  material.customProgramCacheKey = () => 'saturn-rings';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  planet.parent.add(mesh);
  planet.material.defines.FILTER_RING_SHADOW = 1;
  const update = installRingShadows({ planet, lit: [planet], ring: { mesh, inner, outer }, sun });
  // relative.js moves the whole scene just for the draw. Both centres
  // must be in that same frame when the shaders test their rays.
  const before = planet.onBeforeRender;
  planet.onBeforeRender = function (...args) {
    before.apply(this, args);
    update();
  };
  mesh.onBeforeRender = update;
  const photoOn = ringMode() === 'photo';
  let photo = null;
  // (lit as the planet is: a white Lambert disc square to the sun is KEY·BODY.sun·share/π, as this ring's colour is)
  const photoLight = new THREE.Color().setScalar((KEY * BODY.sun * share) / Math.PI);
  return {
    update() {
      update();
      photo?.update({ sun, colour: photoLight, disc: SUN_DISC_AT_SATURN });
    },
    setMaps(colour, light) {
      if (Boolean(material.map) !== Boolean(colour)) material.needsUpdate = true;
      material.map = colour;
      uniforms.uRingLight.value = light ?? colour;
      uniforms.uHasRingLight.value = Boolean(light);
      mesh.visible = Boolean(colour);
      if (photoOn && colour && light) {
        photo?.mesh.removeFromParent();
        photo?.dispose();
        photo = createSaturnPhoto({ inner, outer, radius: planet.geometry.parameters.radius, colour, light });
        if (photo) {
          photo.update({ sun, colour: photoLight, disc: SUN_DISC_AT_SATURN });
          mesh.add(photo.mesh);
          material.visible = false;
        }
      }
    },
    dispose() {
      photo?.mesh.removeFromParent();
      photo?.dispose();
      planet.onBeforeRender = before;
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

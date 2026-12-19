// The sky over the Smiths' street, as the show paints it: a clean pale cyan
// afternoon going deeper blue overhead, a soft sun, and flat white cartoon
// clouds with crisp edges and a cool lavender shade underneath. One dome,
// drawn behind everything (no ink), that follows the camera. setLook() gives
// another area its own colours (the annex's purple, two moons).

import * as THREE from 'three';
import { device } from '../../../lib/device';
import { loadTexture, variant } from '../../../lib/three/textures';

export const STREET_LIGHT = { sun: [0xffe8cc, 2.35], hemi: [0xd2eaff, 0x6a904d, 1.18], fog: [0xc4e3ee, 105, 560] };
export const STREET_SKY = { top: 0x286db9, mid: 0x70b9e9, low: 0xc4e3ee, sun: 0xffefce, clouds: 1, moons: 0 };
// the alien street's magenta dusk, and the light and the fog to go with it
// (here rather than in ./annex.js, which loads only when it's first entered)
export const ANNEX_SKY = { top: 0x220d4d, mid: 0x7e3ba4, low: 0xf196bd, sun: 0xffdcac, clouds: 0, moons: 0 };
export const ANNEX_LIGHT = { sun: [0xffc9e0, 1.75], hemi: [0xbba4fa, 0x422956, 1.22], fog: [0xf196bd, 62, 260] };

// where the afternoon sun is: the sky draws it there and ./scene.js lights from there
export const SUN_DIR = new THREE.Vector3(-0.55, 0.72, 0.5).normalize();

// Elevation of each world's most distant peaks on the dome. The paintings
// contain just terrain, so the animated sky and the scene's moons stay visible.
const HORIZONS = {
  birdworld: 0.20, cronenberg: 0.22, gearworld: 0.22, nuptia: 0.19,
  pluto: 0.20, purge: 0.17, resort: 0.18, snakeplanet: 0.19, squanch: 0.22,
};

export function makeSky(radius = 520, look = STREET_SKY, place) {
  const sunDir = SUN_DIR;
  const peak = HORIZONS[place];
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    defines: peak ? { FAR_LAND: 1 } : {},
    uniforms: {
      top: { value: new THREE.Color(look.top) },
      mid: { value: new THREE.Color(look.mid) },
      low: { value: new THREE.Color(look.low) },
      sunCol: { value: new THREE.Color(look.sun) },
      sunDir: { value: sunDir },
      clouds: { value: look.clouds },
      moons: { value: look.moons },
      deck: { value: 0 },
      t: { value: 0 },
      ...(peak && { land: { value: null }, peak: { value: peak }, hasLand: { value: false } }),
    },
    vertexShader: `
      varying vec3 vDir;
      #ifdef FAR_LAND
      varying float azimuth;
      #endif
      void main() {
        vDir = normalize(position);
        #ifdef FAR_LAND
        azimuth = uv.x;
        #endif
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 top, mid, low, sunCol, sunDir;
      uniform float clouds, moons, deck, t;
      varying vec3 vDir;
      #ifdef FAR_LAND
      varying float azimuth;
      uniform float peak;
      uniform bool hasLand;
      uniform sampler2D land;
      #endif
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      // puffy cumulus: big round lumps (low octaves) with small bumps on their edges
      float cloud(vec2 p) {
        float big = noise(p * 0.55) * 0.62 + noise(p * 1.1 + 7.3) * 0.38;
        return big + (fbm(p * 2.6) - 0.5) * 0.22;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        float s = dot(d, sunDir);
        float forward = max(s, 0.0);
        // The longest path through the air is close to the horizon.
        float horizon = exp(-max(h, 0.0) * 11.0);
        vec3 air = mix(low, low * vec3(0.64, 0.70, 0.80), deck * 0.7);
        vec3 c = mix(mid, top, smoothstep(0.10, 0.93, h));
        c = mix(c, air, horizon);
        float clear = 1.0 - deck * 0.85;
        c += sunCol * clear * (0.20 * horizon * pow(forward, 5.0) + 0.64 * pow(forward, 135.0));
        c = mix(c, sunCol * 1.7, clear * smoothstep(0.9993, 0.9996, s));
        // (deck: the cloud the weather adds, 0 a fair day to 1 a storm's whole sky: the
        // same flat clouds grown till they meet, greyer underneath; ../air.js)
        if ((clouds > 0.0 || deck > 0.0) && h > 0.0) {
          // a layer of cloud overhead, seen in perspective down to the horizon
          vec2 p = d.xz / (h + 0.06) * 1.25 + vec2(t * 0.012, t * 0.004);
          float n = cloud(p);
          float edge = 0.6 - clouds * 0.04 - deck * 0.4 + (clouds > 0.0 ? 0.0 : 0.12);
          float body = smoothstep(edge, edge + 0.012, n);
          // shaded underneath: the same cloud a little nearer the horizon
          float lit = smoothstep(edge + 0.015, edge + 0.044, cloud(p - normalize(sunDir.xz) * 0.16));
          // (a deck is lit from above only: its underside goes to a storm's grey, and the haze under it with it)
          float grey = mix(1.0, 0.62, deck);
          vec3 shade = mix(mix(vec3(0.53, 0.60, 0.75), mid, 0.26), mix(vec3(1.0), sunCol, 0.24), lit) * grey;
          float fade = smoothstep(0.015, 0.09, h);
          c = mix(c, mix(air, shade, 1.0 - horizon * 0.85), body * fade);
        }
        if (moons > 0.0) {
          vec3 m1 = normalize(vec3(0.55, 0.32, -0.75));
          vec3 m2 = normalize(vec3(-0.32, 0.46, -0.83));
          c = mix(c, vec3(0.93, 0.88, 0.75), smoothstep(0.9975, 0.998, dot(d, m1)));
          c = mix(c, vec3(0.72, 0.95, 0.85), smoothstep(0.9988, 0.999, dot(d, m2)));
        }
        #ifdef FAR_LAND
        if (hasLand && h > -0.045 && h < peak) {
          vec4 ridge = texture2D(land, vec2(azimuth * 2.0, (h + 0.045) / (peak + 0.045)));
          // The low sky is also the world's fog colour. Lose the distant
          // valley floor into it and let ridgelines catch the directional light.
          float clarity = smoothstep(-0.025, peak * 0.8, h);
          float light = 0.86 + 0.14 * s;
          vec3 rock = mix(air, ridge.rgb * light, (0.22 + 0.64 * clarity) * (1.0 - deck * 0.35));
          c = mix(c, rock, ridge.a * smoothstep(-0.045, -0.01, h));
        }
        #endif
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  const u = material.uniforms;
  if (peak) {
    const detail = device().detail;
    const url = variant(`/art/curve/horizon-${place}.webp`, '-sm', detail === 'low' || detail === 'mid');
    let disposed = false;
    material.addEventListener('dispose', () => {
      disposed = true;
      u.land.value?.dispose();
    });
    loadTexture(url, { color: true, aniso: 1 }).then((shared) => {
      if (disposed) return;
      const texture = shared.clone();
      texture.wrapS = THREE.RepeatWrapping;
      // disposeTree frees uniform textures; area eviction frees the material.
      texture.addEventListener('dispose', () => { u.land.value = null; u.hasLand.value = false; });
      u.land.value = texture;
      u.hasLand.value = true;
    }).catch(() => {}); // the world can open on the gradient while offline
  }
  return {
    dome,
    sunDir,
    setLook(l) {
      u.top.value.set(l.top);
      u.mid.value.set(l.mid);
      u.low.value.set(l.low);
      u.sunCol.value.set(l.sun);
      u.clouds.value = l.clouds ?? 0;
      u.moons.value = l.moons ?? 0;
    },
    // the cloud the weather adds over the look's own (0…1)
    setDeck(k) {
      u.deck.value = k;
    },
    update(t, camera) {
      u.t.value = t;
      dome.position.copy(camera.position);
    },
  };
}

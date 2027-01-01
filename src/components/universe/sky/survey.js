// Astra's Deep Star Maps 2020 plates (Ernie Wright, NASA/Goddard SVS,
// ESA/Gaia/DPAC). Its pixels encode survey weights, decoded in the shader.
// The local sky already has live foreground stars and its own extinction.
import * as THREE from 'three';
import { atPriority, loadBytes } from '../../../lib/assetLoad';
import { hereUrl } from '../../../lib/assetBase';
import { budget, device } from '../../../lib/device';
import { imageBitmapOk } from '../../../lib/three/textures';
import { HOME_GALAXY } from './place';

const SURVEY_PRIORITY = 2;

// Decode WebP bytes into a THREE.Texture off the main thread when the browser supports it,
// keeping the exact orientation expected by the shader (flipY when drawn directly; unflipped
// when drawn onto a 2D downscale canvas whose CanvasTexture flips once on upload).
async function decodePlate(buf, fit, loader) {
  const blob = new Blob([buf], { type: 'image/webp' });
  if (imageBitmapOk()) {
    const opts = fit ? { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } : { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    const bmp = await createImageBitmap(blob, opts);
    const t = new THREE.Texture(bmp);
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  }
  const src = URL.createObjectURL(blob);
  try {
    return await loader.loadAsync(src);
  } finally {
    URL.revokeObjectURL(src);
  }
}

// the baked sky's own unresolved stars (./shaders.js): their Gaussian e-folding radius in pixels
export const STAR_WIDTH = 0.98;

const roomy = (dev) => !dev.phone && !dev.saveData && (dev.memory == null || dev.memory >= 4);

// A landing's night sky: High and Ultra alone, beside its terrain.
export function canSurvey(renderer, small, level, signals) {
  if (small || (level !== 'high' && level !== 'ultra') || !(renderer?.capabilities?.maxTextureSize >= 4096)) return false;
  return roomy(signals ?? device());
}

// The map's sky, which holds little else. Every level draws the measured
// sky, the same one, made to fit: the 8192 map and the 16K midplane strip
// on High and Ultra wherever the card holds an 8192 texture (about 420 MB
// with mips, so a browser that reports under 8 GB keeps the 4096 map); the
// 4096 map on Mid; the same file drawn down to 2048 (11 MB with mips) on
// Low, on a small screen, under 4 GB or on a card under 4096. Data saver
// alone goes without, since the visitor asked for less.
// → null | { wide: the file's width, strip: whether the midplane strip is loaded, fit?: the width it is drawn down to }
export function surveyPlan(renderer, small, level, signals) {
  const most = renderer?.capabilities?.maxTextureSize;
  if (!['low', 'mid', 'high', 'ultra'].includes(level) || !(most >= 2048)) return null;
  const dev = signals ?? device();
  if (dev.phone || dev.saveData) return null;
  if (small || level === 'low' || most < 4096 || (dev.memory != null && dev.memory < 4)) return { wide: 4096, strip: false, fit: 2048 };
  const full = level !== 'mid' && most >= 8192;
  return { wide: full && (dev.memory == null || dev.memory >= 8) ? 8192 : 4096, strip: full };
}

export function surveyGain({ galaxy, drift, band = 1 }) {
  if (galaxy !== HOME_GALAXY.id || !drift || !band) return 0;
  // The scan describes our neighbourhood. Lose it before reaching the heart,
  // where its bearing is undefined. The model continues through the centre.
  return 1 - THREE.MathUtils.smoothstep(Math.hypot(...drift), 0.045, 0.48);
}

// plan: surveyPlan's, or a landing's tier (the strip where the card holds it; the 8192 survey on Ultra with 8 GB)
export function createSurvey(renderer, plan) {
  const uniforms = { uSurvey: { value: null }, uSurveyGain: { value: 0 }, uAllSky: { value: null }, uAllSkyGain: { value: 0 } };
  const most = renderer.capabilities.maxTextureSize >= 8192;
  // (a landing hands its tier: Ultra takes the 8192 map on a card that holds it, a browser that does not report its
  // memory counting as roomy)
  const { memory } = typeof plan === 'object' ? {} : device();
  const { strip: atlas, wide } = typeof plan === 'object' ? plan : { strip: most, wide: most && plan === 'ultra' && (memory == null || memory >= 8) ? 8192 : 4096 };
  // The 8192 map falls back to the 4096 one if its download fails or a proxy hands back another size.
  const standard = { name: '/astra/sky/milky-way-4k.webp', w: 4096, h: 2048 };
  const allSky = wide === 8192 ? { name: '/astra/sky/milky-way-8k.webp', w: 8192, h: 4096, fallback: standard } : standard;
  const plates = [
    atlas && { name: '/astra/galactic16.webp', w: 8192, h: 5504, slot: uniforms.uSurvey, gain: uniforms.uSurveyGain, wrap: THREE.ClampToEdgeWrapping },
    { ...allSky, slot: uniforms.uAllSky, gain: uniforms.uAllSkyGain, wrap: THREE.RepeatWrapping, fit: plan?.fit },
  ].filter(Boolean);
  let asked = null; // (a promise: every plate in and sent to the chip, or given up on)
  let gone = false;
  // (the plates fetched. A jump never waits for them; the map's loading page does, through ahead(),
  // so its first frames have the sky whole: scene.js's startAhead)
  const ask = () => {
    if (asked) return asked;
    const loader = new THREE.TextureLoader();
    const useMockedLoader = Boolean(THREE.TextureLoader.prototype.load?.mock);
    const apply = (plate, source, t, retry, settle) => {
      if (gone || !t?.image || t.image.width !== source.w || t.image.height !== source.h) {
        t?.dispose?.();
        retry();
        return;
      }
      if (plate.fit && t.image.width > plate.fit && typeof document !== 'undefined') {
        // The same sky on a smaller map: drawn down once, the full image let go.
        const small = document.createElement('canvas');
        small.width = plate.fit;
        small.height = plate.fit / 2;
        small.getContext('2d').drawImage(t.image, 0, 0, small.width, small.height);
        t.image?.close?.();
        t.dispose();
        t = new THREE.CanvasTexture(small);
      }
      t.wrapS = plate.wrap;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = Math.min(budget().aniso, renderer.capabilities.getMaxAnisotropy?.() || 1);
      // (sent now, not on the frame that first samples it: an 8192 map and its mips)
      try {
        renderer.initTexture?.(t);
      } catch {
        /* sent on its first use instead */
      }
      plate.slot.value = t;
      plate.start = performance.now();
      settle();
    };
    const fetchPlate = (plate) =>
      new Promise((settle) => {
        function request(source = plate) {
          const retry = () => {
            if (!gone && source.fallback) request(source.fallback);
            else settle();
          };
          if (useMockedLoader) {
            loader.load(hereUrl(source.name) ?? source.name, (t) => apply(plate, source, t, retry, settle), undefined, retry);
            return;
          }
          atPriority(SURVEY_PRIORITY, () => loadBytes(source.name))
            .then((buf) => (gone ? null : decodePlate(buf, Boolean(plate.fit && source.w > plate.fit && typeof document !== 'undefined'), loader)))
            .then((t) => (t ? apply(plate, source, t, retry, settle) : settle()))
            .catch(retry);
        }
        request();
      });
    asked = Promise.all(plates.map(fetchPlate));
    return asked;
  };
  return {
    uniforms,
    ahead: ask,
    update(vantage) {
      const gain = surveyGain(vantage);
      if (gain > 0) ask();
      for (const plate of plates) plate.gain.value = plate.slot.value ? gain * THREE.MathUtils.smoothstep(performance.now() - plate.start, 0, 1100) : 0;
    },
    dispose() {
      gone = true;
      for (const plate of plates) {
        plate.slot.value?.image?.close?.();
        plate.slot.value?.dispose();
        plate.slot.value = null;
      }
    },
  };
}

export const SURVEY_GLSL = /* glsl */ `
#ifdef SKY_SURVEY
uniform sampler2D uSurvey;
uniform float uSurveyGain;
uniform sampler2D uAllSky;
uniform float uAllSkyGain;

vec3 surveyRadiance(vec3 plate) {
#ifdef AS_CHART
  // The landing shader mixes its sky in display space, then converts the
  // completed environment map to linear light for surface reflections.
  return plate;
#else
  return 1.25 * sRGBTransferEOTF(vec4(plate, 1.0)).rgb;
#endif
}

vec3 surveyLight(vec3 d, vec3 pole, float footprint, vec3 model, vec3 tint) {
  if (uSurveyGain + uAllSkyGain <= 0.0) return model;
  vec2 centre = pole.xz;
  float planar = length(centre);
  if (planar < 0.01) return model;
  centre /= planar;
  vec2 dir = vec2(dot(d.xz, centre), dot(d.xz, vec2(-centre.y, centre.x)));
  vec2 uv = vec2(0.5 - atan(dir.y, dir.x + 1e-12) / 6.28318531, 0.5 + asin(clamp(d.y,-1.0,1.0)) / 3.14159265);
  float span = max(0.001, length(dir));
  if (uAllSkyGain > 0.0) {
    float pitch = float(textureSize(uAllSky, 0).x) / 6.28318531;
    float mip = max(0.0, log2(max(0.001, footprint * pitch / span)));
    vec3 base = textureLod(uAllSky, uv, mip).rgb;
    vec3 broad = textureLod(uAllSky, uv, mip + 1.6).rgb;
    // The delivered plate is tone-mapped for display. This sphere feeds a
    // linear scene: retaining its display pedestal here lifts every faint
    // unresolved Gaia pixel to the brightness of a visible foreground star.
    float resolved = smoothstep(0.04, 0.26, dot(broad, vec3(0.299, 0.587, 0.114)));
    vec3 plate = max(vec3(0.0), mix(broad, base, 0.22 + 0.48 * resolved) - 0.005);
    vec3 field = surveyRadiance(plate);
    // At home the measured sky leads; the model keeps a quarter beneath it.
    model = mix(model, 0.25 * model + 1.10 * field, uAllSkyGain * smoothstep(0.01, 0.3, planar));
  }
  if (uSurveyGain <= 0.0 || abs(d.y) > 0.26) return model;
  float weight = uSurveyGain * smoothstep(0.01, 0.3, planar);
  weight *= 1.0 - smoothstep(0.058, 0.082, abs(uv.y - 0.5));
  weight *= smoothstep(0.0012, 0.014, min(uv.x, 1.0 - uv.x));
  // Derivatives of the direction were taken before wrapping longitude or
  // changing tiles. Retain trilinear filtering at the split and on a turn.
  float lod = max(0.0, log2(max(0.001, footprint * 2607.595 / span)));
  weight *= 1.0 - smoothstep(2.4, 3.5, lod);
  if (weight <= 0.0) return model;
  vec2 p = uv * vec2(16384.0, 8192.0) + vec2(-8.0, 32.0);
  vec2 pitch = vec2(1.0 / 8192.0, 1.0 / 5504.0);
  // Both halves contain the central sixteen columns. Blend inside that
  // gutter, leaving four source texels each side for the filter.
  float seam = smoothstep(8180.0, 8188.0, p.x);
  vec3 light = vec3(0.0);
  float sampleLod = max(0.75, lod);
  if (seam < 1.0) light = textureLod(uSurvey, p * pitch, sampleLod).rgb;
  if (seam > 0.0) light = mix(light, textureLod(uSurvey, (p - vec2(8176.0, 2752.0)) * pitch, sampleLod).rgb, seam);
  float y = dot(light, vec3(0.299, 0.587, 0.114));
  float resolved = 2.32 * max(0.0, y - 0.016) / (1.0 + 0.84 * y);
  vec3 chroma = (light + 0.023) / (y + 0.023);
  vec3 stars = surveyRadiance(resolved * mix(chroma, tint, 0.26));
  return mix(model, 0.37 * model + 0.73 * stars, weight);
}
#endif
`;

import { DataTexture, MathUtils, Vector2 } from 'three';
import { catalogFrame, surveyGain } from '../../universe/shared/sky';
import { starGrid } from './skyCatalogue';

const makeWorker = () => new Worker(new URL('./skyCatalogue.worker.js', import.meta.url), { type: 'module' });

// A landing has one stellar viewpoint. Project the catalogue off-thread
// once, then turn the dome past it as the tangent frame moves. Sampling
// before the moon, ring and cloud passes keeps all three in front of it.
export function starPlate(site, tier, make = makeWorker) {
  const { bearing, eye } = catalogFrame(site);
  const width = starGrid(tier) + 2;
  const uniforms = {
    asCatalogue: { value: null },
    asBearing: { value: new Vector2(Math.cos(bearing), Math.sin(bearing)) },
    asCatalogueGain: { value: 0 },
  };
  const strength = surveyGain(site);
  let worker = null, asked = false, start = 0;
  function stop() {
    worker?.terminate();
    worker = null;
  }
  function load() {
    asked = true;
    try {
      const job = make();
      worker = job;
      job.onmessage = ({ data }) => {
        if (worker !== job) return;
        stop();
        if (data?.length !== 24 * width * width) return;
        const texture = new DataTexture(data, width, width * 6);
        texture.needsUpdate = true;
        uniforms.asCatalogue.value = texture;
        start = performance.now();
      };
      job.onerror = job.onmessageerror = stop;
      job.postMessage({ tier, eye });
    } catch {
      stop();
    }
  }
  return {
    uniforms,
    tick() {
      if (!asked) load();
      if (uniforms.asCatalogue.value) uniforms.asCatalogueGain.value = strength * MathUtils.smoothstep(performance.now() - start, 0, 1000);
    },
    dispose() {
      asked = true;
      stop();
      uniforms.asCatalogue.value?.dispose();
      uniforms.asCatalogue.value = null;
      uniforms.asCatalogueGain.value = 0;
    },
  };
}

export const CATALOGUE_GLSL = /* glsl */ `
#ifdef AS_CATALOGUE
uniform sampler2D asCatalogue;
uniform vec2 asBearing;
uniform float asCatalogueGain;
vec3 asStars(vec3 gal, float px) {
  if (asCatalogueGain <= 0.) return vec3(0.);
  vec3 dir = vec3(dot(gal.xz, asBearing), gal.y, dot(gal.xz, vec2(-asBearing.y, asBearing.x)));
  // Project the two remaining components onto the dominant face.
  vec3 a = abs(dir);
  int face = a.x >= max(a.y, a.z) ? 0 : a.y >= a.z ? 2 : 4;
  vec3 p = face == 0 ? dir.yzx : face == 2 ? dir.zxy : dir;
  if (p.z < 0.) face += 1;
  int width = textureSize(asCatalogue, 0).x;
  float scale = .5 * float(width - 2);
  vec2 q = p.xy / abs(p.z);
  vec2 st = q * scale + .5 * float(width);
  ivec2 corner = ivec2(floor(st - .5));
  vec3 light = vec3(0.);
  for (int i = 0; i < 4; i++) {
    ivec2 cell = corner + ivec2(i % 2, i / 2);
    vec4 star = texelFetch(asCatalogue, cell + ivec2(0, face * width), 0);
    if (star.a <= 0.) continue;
    vec2 delta = (vec2(cell) + star.xy) - st;
    vec3 ray = normalize(vec3(q + delta / scale, sign(p.z)));
    vec3 offset = (p - ray) / max(px, 1.e-6);
    // Astra's narrow core and soft halo, conserving light for faint stars.
    float mag = 11. - 15. * star.a;
    float flux = exp2(clamp((5.7 - mag) * .81, -12., 6.6));
    float span = 2.4 * (1.3 + min(7., pow(flux, .46)));
    vec2 natural = span * span / vec2(100., 22.);
    vec2 blur = max(vec2(.9604), natural);
    vec2 lobes = natural / blur * exp(-dot(offset, offset) / blur);
    float warm = 2. * star.b - 1.;
    vec3 tint = vec3(1. + min(warm, 0.), 1. - .46 * abs(warm), 1. - max(warm, 0.));
    float edge = 1. - smoothstep(.37, .50, max(abs(delta.x), abs(delta.y)));
    light += tint * edge * min(2.1, flux) * (lobes.x + .13 * lobes.y);
  }
  return light * asCatalogueGain;
}
#endif
`;

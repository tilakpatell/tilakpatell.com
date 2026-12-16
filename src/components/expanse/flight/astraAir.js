// Astra air.js. Ratio of one molecular scale height to radius, measured
// optical depth per channel, and a shallower aerosol distribution. Columns
// are integrated at finite elevation through the curved, exponential shell.
// The visible weather deck fits inside /fly's 4 km climb-out corridor.
import { Vector4 } from 'three';
import { noiseTexture } from '../../../lib/three/noiseTex';
import { device } from '../../../lib/device';
import { takeAstraMap } from '../../galaxy/shared/astraMaps';

export const modAir = (m) => m - Math.round(m / 32768) * 32768;

export function airUniforms(p) {
  const h = p?.air ? Math.max(.00001, p.air * .1) : 0;
  // (src/astra/aerosol.js's measured column: 0.12 on an Earth-like world)
  const haze = p ? (.03 + .6*p.haze) * Math.sqrt(Math.max(0,p.ray[1])/.122) : 0;
  return {
    asRay: { value: new Vector4(...(p?.ray ?? [0,0,0]), h) },
    asAir: { value: new Vector4(haze, p?.scaleHeight || 1, p?.cloud ?? 0, p?.seed ?? 0) },
    asEye: { value: new Vector4() },
    asAtlas: { value: noiseTexture() },
  };
}

// The visible deck, its reflection and the ground shadow all read one
// weather field. Keep the analytic field until the 4096 x 2048 map is in.
export function weatherFronts(look, { tier, renderer, coarse, signals, load } = {}) {
  const p = look.astra;
  if (!p?.air || coarse || (tier !== 'high' && tier !== 'ultra')) return null;
  if (p.k !== 3 && p.k !== 4 && .82 * look.clouds.cover + .18 * p.cloud < .015) return null;
  if (!(renderer?.capabilities?.maxTextureSize >= 4096)) return null;
  const dev = signals ?? device();
  if (dev.phone || dev.saveData || (dev.memory != null && dev.memory < 4)) return null;
  const ref = takeAstraMap('weather', load);
  const map = { value: null }, gain = { value: 0 };
  let gone = false, start;
  const ready = ref.ready.then(t => {
    if (!gone && t?.image?.width === 4096 && t.image.height === 2048) map.value = t;
  });
  return {
    ready,
    uniforms: { asFronts: map, asFrontGain: gain },
    tick(clock) {
      if (!map.value || gain.value === 1) return;
      start ??= clock;
      gain.value = Math.min(1, Math.max(0, (clock - start) * .8));
    },
    dispose() {
      gone = true;
      gain.value = 0;
      map.value = null;
      ref.dispose();
    },
  };
}

// Word-for-word the same advected weather field casts the shadow on land.
// Noise tiles have integer periods in the 32768 m floating-origin cycle.
export const cloudSurvey = /* glsl */ `
#ifdef AS_FRONTS
uniform sampler2D asFronts;
uniform float asFrontGain;
#endif
vec4 asBank(sampler2D field, vec2 uv, float lod) {
  #ifdef AS_FRONTS
    if (asFrontGain > 0.) {
      // RG are the same cyclone fronts and tower heights seen from orbit.
      // Longitude wraps. Fold latitude smoothly at the poles. One circuit
      // spans 32.768 km so the moving origin never changes a storm.
      vec2 coord = vec2(.25*uv.x, .5-.49*cos(1.570796327*uv.y));
      vec2 wind = textureLod(asFronts,coord,lod).rg;
      vec4 bank = vec4(wind.x+.065,wind.y,.5+.55*(wind.x-wind.y),wind.x);
      if (asFrontGain >= 1.) return bank;
      return mix(textureLod(field,uv,lod),bank,asFrontGain);
    }
  #endif
  return textureLod(field,uv,lod);
}
vec2 asCloudUV(vec2 metres, float clockS, float speed, float salt) {
  return metres / 8192. + vec2(.49,.21)*clockS*speed + vec2(.1367,.695)*salt;
}
float asCoverage(vec4 a, float cover) {
  float edge = .754-.48*cover;
  float mass = a.r*.54 + a.g*.31 + a.b*.15;
  return smoothstep(edge-.102,edge+.087,mass);
}
`;

export const airFunctions = /* glsl */ `
uniform vec4 asRay, asAir, asEye;
uniform sampler2D asAtlas;
${cloudSurvey}
vec2 asColumn(float h, float mu) {
  float H = max(asRay.a,1.e-6);
  float r = 1.+H*h;
  vec2 q = vec2(1.,6.25);
  vec2 curvature = .63662*H/(r*q);
  vec2 tau = exp(-h*q)/(.53*abs(mu)+sqrt(.2209*mu*mu+curvature));
  if (mu<0.) {
    float lower = max(0.,h-r*mu*mu/(H*(1.+sqrt(max(0.,1.-mu*mu)))));
    tau = 2.*exp(-lower*q)*inversesqrt(curvature)-tau;
  }
  return max(vec2(0.),tau);
}
vec3 asExtinction(vec2 tau) {
  return exp(-asRay.rgb*tau.x-asAir.x*tau.y);
}
vec3 asDiffuseAir(vec3 dir, float mu, vec3 c) {
  if (asRay.a<=0. || dir.y<=0.) return c;
  float h = clamp(asEye.z/(1000.*asAir.y),0.,12.);
  vec2 depth = asColumn(h,dir.y);
  vec3 ray = asRay.rgb*depth.x;
  float dust = asAir.x*depth.y;
  vec3 trans = asExtinction(depth);
  float curvature = sqrt(max(0.,2.*h*asRay.a));
  float sun = smoothstep(-.066,.012,uSunDir.y+curvature)*float(uSun.x>0.);
  vec3 incident = asExtinction(asColumn(h+.36,uSunDir.y)) * sun * uSunCol;
  float aerosolPhase = .395/pow(max(.042,1.6084-1.56*mu),1.5);
  vec3 phase = (ray*(.75+.75*mu*mu)+dust*aerosolPhase) / max(ray+dust,vec3(.0001));
  vec3 scattered = (1.-trans) * phase * (incident+.055*uSun.z);
  // Maintain the atmosphere's authored spectral tint at the horizon.
  vec3 tint = 1.-exp(-1.84*scattered);
  return mix(c, c*mix(vec3(.43),vec3(.92),1.-trans) + sqrt(max(vec3(0.),tint))*.64,
             .58*smoothstep(.0,.23,dir.y)*uSun.z);
}
float asCloudBody(float mass, float z) {
  return mass*smoothstep(.01,.21,z)*(1.-smoothstep(.37+.39*mass,1.,z));
}
// Trace the remaining distance to the top of this deck along the sun.
// Use the same vertical profile as the eye ray. A nearby tower can shade
// a low cloud, while its own crest still receives direct light.
float asSunColumn(vec2 uv,float z,float spanM,float cover,float lod) {
  float rise = max(0.,1.-z);
  float path = rise / max(.18,uSunDir.y);
  vec2 offset = uSunDir.xz * (path*spanM/8192.);
  #ifdef SKY_VEIL
    float a = asCoverage(asBank(asAtlas,uv+.25*offset,lod),cover);
    float b = asCoverage(asBank(asAtlas,uv+.75*offset,lod+.45),cover);
    float mass = .5*(asCloudBody(a,z+.25*rise)+asCloudBody(b,z+.75*rise));
  #else
    float a = asCoverage(asBank(asAtlas,uv+.5*offset,lod),cover);
    float mass = asCloudBody(a,z+.5*rise);
  #endif
  return 4.6*path*mass;
}
vec3 asCloudDeck(vec3 dir,float mu,vec3 low,vec3 bg) {
  float cover = mix(uCloud.x,asAir.z,.18);
  if (asRay.a<=0. || cover<.015) return bg;
  float start = 1280.;
  float spanM = 360.+780.*cover;
  float inv = 1./(abs(dir.y)>.0001 ? dir.y : (dir.y<0.?-.0001:.0001));
  vec2 edge = (vec2(start,start+spanM)-asEye.z)*inv;
  float nearT = max(0.,min(edge.x,edge.y));
  float farT = min(25000.,max(edge.x,edge.y));
  if (nearT>=farT) return bg;
  #if defined(SKY_VEIL) && !defined(SKY_ENV)
    const int asSamples = 7;
  #else
    const int asSamples = 4;
  #endif
  float strideM = (farT-nearT)/float(asSamples);
  float trans = 1.;
  vec3 radiance = vec3(0.);
  float HG = .49/pow(max(.09,1.49-1.4*mu),1.5);
  float up = uSun.x>0. ? smoothstep(-.06,.10,uSunDir.y) : 0.;
  float height = (start+.5*spanM)/(1000.*asAir.y);
  vec3 incident = uSunCol*up*asExtinction(asColumn(height,uSunDir.y));
  for (int i=0;i<asSamples;i++) {
    float t = nearT+(float(i)+.5)*strideM;
    vec3 point = vec3(asEye.x,asEye.z,asEye.y)+dir*t;
    float z = (point.y-start)/spanM;
    vec2 uv = asCloudUV(point.xz,uNight.w,uCloud.y,asAir.w);
    float lod = clamp(log2(max(1.,strideM/340.)),0.,4.);
    vec4 a = asBank(asAtlas,uv,lod);
    float mass = asCoverage(a,cover);
    if (mass<.01) continue;
    vec2 eddy = uv*4. + vec2(z*.081,-z*.033)+.074*(a.gb-.5);
    vec4 detail = textureLod(asAtlas,eddy,lod);
    float density = max(0.,asCloudBody(mass,z)+.54*(detail.g-.5)+.19*(detail.a-.5)-.087);
    if (density<.007) continue;
    float extinction = 1.-exp(-density*min(1.4,strideM/spanM)*4.6);
    // Astra air.js keeps a diffuse tail through optically thick towers.
    float shadow = up>0. ? asSunColumn(uv,z,spanM,cover,lod)+.061*density : 0.;
    float sunlit = .112+.287*exp(-.265*shadow)+.88*exp(-1.25*shadow);
    vec3 source = mix(uCloudShade*.81,uCloudLit,clamp(.17+.28*z+.53*sunlit*up,0.,1.));
    source += incident*sunlit*(.05+.076*min(HG,8.));
    float haze = smoothstep(1700.,21400.,t);
    source = mix(source,low,haze);
    radiance += source * trans * extinction;
    trans *= 1.-extinction;
    if (trans<.028) break;
  }
  return mix(bg,bg*trans+radiance, smoothstep(0.,.094,abs(dir.y)));
}
`;

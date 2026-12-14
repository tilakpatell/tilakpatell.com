// Astra air.js. Ratio of one molecular scale height to radius, measured
// optical depth per channel, and a shallower aerosol distribution. Columns
// are integrated at finite elevation through the curved, exponential shell.
// The visible weather deck fits inside /fly's 4 km climb-out corridor.
import { Vector4 } from 'three';
import { noiseTexture } from '../../../lib/three/noiseTex';

export const modAir = (m) => m - Math.round(m / 32768) * 32768;

export function airUniforms(p) {
  const h = p?.air ? Math.max(.00001, p.air * .1) : 0;
  const haze = p ? (.010 + .04*p.haze) * Math.sqrt(Math.max(0,p.ray[1])/.122) : 0;
  return {
    asRay: { value: new Vector4(...(p?.ray ?? [0,0,0]), h) },
    asAir: { value: new Vector4(haze, p?.scaleHeight || 1, p?.cloud ?? 0, p?.seed ?? 0) },
    asEye: { value: new Vector4() },
    asAtlas: { value: noiseTexture() },
  };
}

// Word-for-word the same advected weather field casts the shadow on land.
// Noise tiles have integer periods in the 32768 m floating-origin cycle.
export const cloudSurvey = /* glsl */ `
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
  for (int i=0;i<asSamples;i++) {
    float t = nearT+(float(i)+.5)*strideM;
    vec3 point = vec3(asEye.x,asEye.z,asEye.y)+dir*t;
    float z = (point.y-start)/spanM;
    vec2 uv = asCloudUV(point.xz,uNight.w,uCloud.y,asAir.w);
    float lod = clamp(log2(max(1.,strideM/340.)),0.,4.);
    vec4 a = textureLod(asAtlas,uv,lod);
    float mass = asCoverage(a,cover);
    if (mass<.01) continue;
    vec2 eddy = uv*4. + vec2(z*.081,-z*.033)+.074*(a.gb-.5);
    vec4 detail = textureLod(asAtlas,eddy,lod);
    float shape = smoothstep(.01,.21,z)*(1.-smoothstep(.37+.39*mass,1.,z));
    float density = max(0.,mass*shape+.54*(detail.g-.5)+.19*(detail.a-.5)-.087);
    if (density<.007) continue;
    float extinction = 1.-exp(-density*min(1.4,strideM/spanM)*4.6);
    // Two upward optical-depth samples distinguish an illuminated lip,
    // the cooler body, and the dark base of a towering cloud.
    vec2 stepSun = uSunDir.xz * (.053/max(.30,uSunDir.y));
    float shadow = asCoverage(textureLod(asAtlas,uv+stepSun,lod),cover);
    #ifdef SKY_VEIL
      shadow = .62*shadow+.38*asCoverage(textureLod(asAtlas,uv+2.4*stepSun,lod+.45),cover);
    #endif
    float sunlit = exp(-2.5*(1.-z)*shadow-.51*density);
    vec3 source = mix(uCloudShade*.81,uCloudLit,clamp(.17+.28*z+.68*sunlit,0.,1.));
    source += uSunCol*up*sunlit*(.05+.076*min(HG,8.));
    float haze = smoothstep(1700.,21400.,t);
    source = mix(source,low,haze);
    radiance += source * trans * extinction;
    trans *= 1.-extinction;
    if (trans<.028) break;
  }
  return mix(bg,bg*trans+radiance, smoothstep(0.,.094,abs(dir.y)));
}
`;

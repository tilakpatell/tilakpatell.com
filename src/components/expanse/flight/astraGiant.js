// The flight's soft pressure surface is still streamed to the worker, map,
// height display and effects. Visible depth comes from the volume above it.
// One weather cell spans 8.192 km. The wrap is an integer part of the origin
// cycle, and the vorticity dies away at each cell boundary.
import { Color, Vector3 } from 'three';
import { noiseTexture } from '../../../lib/three/noiseTex';

export const cloudWorld = (s) => Boolean(s?.soft && s.astra && (s.sky || s.gasSky));
export const gasSteps = (tier) => ({ low: 8, mid: 13, high: 21, ultra: 29 }[tier] || 13);

export function weatherDeck(p) {
  const colour = new Color(p.tint);
  const light = Math.max(.01,colour.r,colour.g,colour.b);
  return {
    asBelt: { value: new Vector3(colour.r/light,colour.g/light,colour.b/light) },
    asWind: { value: new Vector3(p.jet || 1,p.gravity || 10,p.temp || 200) },
  };
}

export const stormGLSL = /* glsl */ `
#ifdef AS_GIANT
uniform vec3 asBelt;
uniform vec3 asWind;

vec2 asSpin(vec2 p,float a) {
  float c=cos(a), s=sin(a);
  return mat2(c,s,-s,c)*p;
}

// A rotating eye and eyering, rising cellular towers, and the fast shear
// of the surrounding belts. Lateral and vertical advection are separate.
vec4 asStorm(vec3 p, float clockS, float lod) {
  float phase = asAir.w*.2719;
  vec2 jet = p.xz;
  float zonal = sin(jet.y*.00153398+phase);
  jet.x += 106.*zonal;
  vec2 centre = vec2(360.*sin(phase),-1760.+233.*cos(phase));
  vec2 rel = mod(jet-centre+4096.,8192.)-4096.;
  vec2 spiral = rel*vec2(.84,1.21);
  float r = length(spiral);
  float pull = 1.-smoothstep(140.,2760.,r);
  float eye = 1.-smoothstep(232.,520.,r);
  float ring = smoothstep(193.,385.,r)*(1.-smoothstep(475.,1050.,r));
  float rotation = (1.23*pull+.47*pull*pull+.29*sin(clockS*.093))*pull;
  vec2 flow = jet + (asSpin(rel,rotation)-rel);
  vec2 seed = vec2(.0137,.0573)*asAir.w;
  vec2 q = flow/4096.+seed;
  q.x -= clockS*(.0037+.002*zonal);
  vec4 shape = textureLod(asAtlas,q,lod+1.45)-.5;
  vec2 local = q*2.+shape.rg*.131;
  local += vec2(.00027,-.00034)*p.y;
  local.y -= clockS*.0025;
  vec4 cells = textureLod(asAtlas,local,lod+1.)-.5;
  float uplift = smoothstep(.02,.42,shape.r+.32*shape.g+.19*cells.g);
  float tower = uplift * smoothstep(-.27,.36,cells.r + .22*shape.b+.31*shape.g);
  float band = sin(4.*zonal+shape.r*2.15+shape.g*.79);
  float curl = .57*shape.r + .43*shape.g;
  // Three heights describe deep cloud banks, detached anvils and the eye.
  float ceiling = -154.+482.*curl+52.*band+124.*uplift + 327.*tower;
  ceiling += 414.*ring+92.*pull-441.*eye;
  float vertical = ceiling-p.y;
  if (vertical < -220.) return vec4(0.);
  vec2 billow = (flow+vec2(.66,-.73)*p.y)/512.+shape.ba*.084;
  billow += seed + clockS*vec2(-.016,.011);
  vec4 fine = textureLod(asAtlas,billow,min(6.5,lod+1.7))-.5;
  // The billow edges scatter more blue light than the deep, warmer deck.
  float fray = 208.*cells.r+76.*cells.g+71.*fine.r+39.*fine.g+16.*fine.b;
  float d = vertical+fray;
  float mist = smoothstep(-181.,151.,d);
  float anvil = smoothstep(.49,.93,tower)*(1.-smoothstep(0.,134.,abs(d+104.)));
  float density = max(mist,anvil*.61);
  float edge = clamp(.5+.49*cells.a+fine.r+.47*fine.a,0.,1.);
  return vec4(density, clamp(d/459.,0.,1.), edge,ring+.43*tower);
}

vec3 asStormLight(vec3 dir, vec3 clearSky, vec3 low, float viewSun) {
  float timeS = uNight.w*clamp(asWind.x,.33,1.69);
  vec3 origin = vec3(asEye.x,asEye.z,asEye.y);
  // Enter and exit the moving weather layer. Keep the horizon finite
  // even at grazing incidence. The view can cross the deck in either way.
  float slope = abs(dir.y)>.0001 ? dir.y : (dir.y<0.?-.0001:.0001);
  vec2 cut = (vec2(-1350.,1740.)-origin.y)/slope;
  float first = max(0.,min(cut.x,cut.y));
  float last = min(7800.,max(cut.x,cut.y));
  if (first>=last) return dir.y<0. ? low : clearSky;
  float daylight = uSun.z*uSun.y;
  vec3 skyHue = max(uCloudLit,vec3(.08));
  vec3 lit = mix(vec3(.91,.87,.80),skyHue,.28);
  lit *= mix(vec3(1.),asBelt,.26);
  lit *= .38+.71*daylight;
  vec3 cool = mix(vec3(.175,.206,.265),asBelt*.32,.33);
  vec3 shade = mix(cool,uCloudShade,.23)*(.48+.56*daylight);
  vec3 sunway = uSunDir;
  if (uSunDir.y<.01) sunway = normalize(vec3(uSunDir.x,.37,uSunDir.z));
  float front = pow(max(viewSun,0.),9.);
  float weight = 1.;
  vec3 cloudLight = vec3(0.);
  // A broad discharge deep in the eye wall, with a soft attack and decay.
  float beat = sin(timeS*.43+asAir.w);
  float flash = smoothstep(.93,1.,beat) * max(0.,sin(.82*timeS+.047*asAir.w));
  #ifdef SKY_ENV
    const int steps = 7;
  #else
    const int steps = AS_STEPS;
  #endif
  // March radial shells. Fitting the last step to the slab exit changes
  // every sample with elevation and stretches billows into spokes.
  float path = 7800.-first;
  float start = first;
  float previous = 0.;
  for (int i=0; i<steps; i++) {
    float u = float(i+1)/float(steps);
    float end = first+path*u*(.114+.886*u);
    float ds = end-start;
    float t = .5*(start+end);
    start = end;
    if (t>last) break;
    vec3 p = origin+dir*t;
    float lod = clamp(log2(max(1.,.004*ds)),0.,4.);
    vec4 s = asStorm(p,timeS,lod);
    if (s.x<.006) { previous=0.; continue; }
    float alpha = 1.-exp(-s.x*ds*(.0043+.004*s.y));
    // Read the facing side of the same advecting volume. The far strata
    // use the accumulated optical depth instead of another ray march.
    float shadow = s.y;
    if (s.y<.96 && t<6100.) {
      vec4 ahead = asStorm(p+sunway*(94.+.24*ds),timeS,lod+.36);
      shadow = .68*ahead.x+.32*s.y;
    }
    float edge = clamp(s.x-previous,0.,1.);
    previous = s.x;
    float diff = exp(-2.08*shadow) * (.54+.36*s.z+.17*edge);
    vec3 body = mix(shade*(.66+.41*s.z),lit,diff);
    body += lit*(.087*edge+.54*front*daylight*(1.-shadow));
    body += vec3(.28,.36,.56)*flash*s.w*s.w*(1.-s.y*.58);
    float distanceFog = 1.-exp(-t*.000147);
    body = mix(body,mix(low,skyHue,.23),distanceFog*.93);
    cloudLight += weight*alpha*body;
    weight *= 1.-alpha;
    if (weight<.018) break;
  }
  float base = 1.-smoothstep(-.14,.032,dir.y);
  vec3 deep = mix(shade,low,.43);
  return cloudLight+weight*mix(clearSky,deep,base);
}
#endif
`;

// Retain the drifting lights and their approach rewards. Far lights
// attenuate through the haze, with a soft halo instead of a hard rim.
export function beacon(material, core) {
  material.transparent = true;
  material.depthWrite = false;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader,renderer) => {
    before.call(material,shader,renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 asBeacon;')
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec3 radial = normal;
        #ifdef USE_INSTANCING
          radial = mat3(instanceMatrix) * radial;
        #endif
        asBeacon = vec2(abs(dot(normalize(normalMatrix * radial),normalize(mvPosition.xyz))),length(mvPosition.xyz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec2 asBeacon;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.a *= smoothstep(.07,${core ? '.89' : '.99'},asBeacon.x)
                        * (1.-smoothstep(115.,1240.,asBeacon.y));`);
  };
  material.customProgramCacheKey = () => core ? 'astra-beacon' : 'astra-halo';
}

// Keep the existing named, traversable cloud heaps. Feather their silhouette,
// soften distant ones into the volume and let vapour rise through the mesh.
export function plume(material,clock) {
  material.transparent = true;
  material.depthWrite = false;
  material.opacity = .69;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader,renderer) => {
    before.call(material,shader,renderer);
    shader.uniforms.asVapour = { value: noiseTexture() };
    shader.uniforms.asGust = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 asLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nasLocal = position; transformed *= vec3(1.93,2.35,1.73);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 asLocal; uniform sampler2D asVapour; uniform float asGust;')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {
        vec2 q = vec2(asLocal.x+.57*asLocal.z,asLocal.y)-vec2(.012,.046)*asGust;
        vec4 clump = texture2D(asVapour,q*.71);
        float facing = abs(dot(normal,normalize(vViewPosition)));
        float mask = smoothstep(.21,.72,facing)*smoothstep(.24,.76,clump.r+.36*(clump.g-.5));
        diffuseColor.a *= mask*(1.-smoothstep(240.,1300.,length(vViewPosition)));
        diffuseColor.rgb *= .57+.85*clump.g;
      }`);
  };
  material.customProgramCacheKey = () => 'astra-cloud-plume';
}

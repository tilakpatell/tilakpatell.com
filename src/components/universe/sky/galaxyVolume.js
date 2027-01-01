// Astra’s src/galaxy.js aperture. Each instance takes the angular size,
// disc frame, morphology and population colours of a jumpable map galaxy.
// The turbulence map is a lossless bake of Astra’s 512² turbulenceMap.
import { SEEN_GLSL } from './seen';
import * as THREE from 'three';
import { atPriority, loadBytes } from '../../../lib/assetLoad';
import { hereUrl } from '../../../lib/assetBase';
import { imageBitmapOk } from '../../../lib/three/textures';
import { DEEP_GLSL } from './deep';
import { ASTRA_SKY_LIGHT } from './astraLight';

export const GALAXY_VOLUME_VERT = /* glsl */ `
attribute vec3 aCentre, aU, aV, aOld, aYoung;
attribute vec4 aShape, aShow;
uniform float uTime, uLive, uWidth, uBand;
uniform vec3 uAxis;
varying vec3 vPoint, vEye, vOld, vYoung;
varying vec4 vShape;
varying float vLight;
${DEEP_GLSL}
void main() {
  if (aShow.x <= 0.) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  vec3 centre = (modelViewMatrix * vec4(aCentre, 1.)).xyz;
  vec3 u = mat3(modelViewMatrix) * aU;
  vec3 v = mat3(modelViewMatrix) * aV;
  float radius = length(u);
  mat3 basis = mat3(u / radius, v / radius, normalize(cross(u,v)));
  vPoint = position;
  vEye = -transpose(basis) * centre / radius;
  vOld = aOld;
  vYoung = aYoung;
  vShape = aShape;
  float beat = aShow.w * (0.75 + 0.25 * sin(uTime * 6.0) * uLive);
  vLight = aShow.x * (1. + .7 * beat) * avoidance(dot(normalize(aCentre), uAxis), uWidth, uBand);
  vec4 clip = projectionMatrix * vec4(centre + basis * position * radius, 1.);
  gl_Position = vec4(clip.xy, clip.w * .99999, clip.w);
}`;

export const GALAXY_MEDIUM = /* glsl */ `
  #define phase (vShape.w * 6.283185)
  #define pitch (vShape.z * (vShape.w < .5 ? -.72 : .72))
  #define arms vShape.y
  #define bar (abs(vShape.x - 1.) < .5 ? 1. : 0.)
  #define oval (abs(vShape.x - 2.) < .5 ? 1. / (.97 - .51 * vShape.w) : 0.)
  #define ring (vShape.x > 2.5)
  #define noiseOffset fract(vShape.ww * vec2(113.19, 37.71))
  uniform sampler2D turbulence;
  mat2 rotate2(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }
  vec4 cloud(vec2 p, float r, float lod) {
    float angle=phase+pitch*log(1.+9.*r);
    vec2 q=rotate2(-angle)*p;
    vec2 uv=q*.79+noiseOffset;
    vec3 n=textureLod(turbulence,uv,lod).rgb-.5;
    vec2 warp=textureLod(turbulence,p*.96+noiseOffset.yx,lod).rg-.5;
    vec3 f=textureLod(turbulence,uv*3.7+warp*.029,lod+1.25).bgr-.5;
    float u=arms*atan(q.y,q.x)+n.x*1.3+warp.y*.6+.32*sin(6.*r+phase)
             +.21*sin(13.*r-phase);
    float a=cos(u);
    float secondary=cos(2.*u+1.7+3.5*warp.x);
    float arm=pow(max(0.,.5+.5*a),3.8);
    float wisps=pow(max(0.,.5+.5*secondary),4.)*.32;
    float fine=1.7*n.x+1.42*n.z+1.53*f.y+.78*f.x;
    float clumps=exp(clamp(fine,-2.,1.9));
    float band=(.125+arm+wisps)*clumps;
    float lane=pow(.5001+.5*cos(u+.72),6.);
    float dust=(.08+lane+.25*arm+.3*wisps)*exp(clamp(2.8*warp.x+1.93*n.y+1.11*f.z,-2.,2.));
    // The map also has ring galaxies. Their star-forming ridge and its dust
    // share an annulus, while the same volume still supplies its thickness.
    if(ring) {
      float radial=(r-.58-.033*warp.x)/.096;
      float ridge=exp(-radial*radial);
      band=(.022+ridge)*clumps;
      arm=ridge;
      wisps*=ridge;
      float inner=(r-.50)/.065;
      dust=(.025+exp(-inner*inner))*clumps;
    }
    float hydrogen=smoothstep(.37,.84,f.z+n.z*.83+warp.x*.64)*(.13+arm+wisps);
    return vec4(band,dust,hydrogen,warp.x);
  }

`;

export const GALAXY_VOLUME_FRAG = /* glsl */ `
  varying vec3 vPoint, vEye, vOld, vYoung;
  varying vec4 vShape;
  varying float vLight;
  uniform float uGain;
  ${SEEN_GLSL}
  ${GALAXY_MEDIUM}
  ${ASTRA_SKY_LIGHT}
  // Per-ray jitter suppresses banding in optically thick parts of the disk.
  float hash(vec2 p){
    uint h=uint(p.x)*1597334677u ^ uint(p.y)*3812015801u;
    h=(h^(h>>16u))*2246822519u;
    h=(h^(h>>13u))*3266489917u;
    return float(h^(h>>16u))/4294967296.;
  }
  vec3 radiance(){
    vec3 d=normalize(vPoint-vEye);
    vec3 axis=vec3(1.,1.,oval>0.?oval:1.86);
    vec3 eye=vEye*axis;
    vec3 dir=d*axis;
    float t=max(0.,-dot(eye,dir)/dot(dir,dir));
    vec3 focus=eye+t*dir;
    float h=length(focus);
    if(h>1.09) return vec3(0.);
    if(oval>0.){
      float fall=exp(-5.48*pow(h,.59))*(1.-smoothstep(.68,1.08,h));
      vec3 amber=mix(vec3(.81,.65,.55),vec3(1.,.83,.6),exp(-h*3.));
      vec3 spheroid=(fall*5.2+.74*exp(-16.*h)+1.45*exp(-90.*h))*amber;
      return 1.-exp(-spheroid*vOld/vec3(1.,.64,.37));
    }
    float rad=max(0.,-dot(vEye.xy,d.xy)/max(.00001,dot(d.xy,d.xy)));
    float impact=length(vEye.xy+rad*d.xy);
    vec3 rays=(step(vec3(0.),d)*2.-1.)/max(abs(d),vec3(.000001));
    vec3 t0=(vec3(-1.05,-1.05,-.119)-vEye)*rays;
    vec3 t1=(vec3( 1.05, 1.05, .119)-vEye)*rays;
    vec3 tmin=min(t0,t1),tmax=max(t0,t1);
    float start=max(max(tmin.x,tmin.y),max(0.,tmin.z));
    float end=min(min(tmax.x,tmax.y),tmax.z);
    vec3 glow=vec3(0.),transmit=vec3(1.);
    vec3 core=vec3(1.,.719,.47)*(1.78*exp(-11.*h)+1.21*exp(-30.*h));
    core+=vec3(1.,.86,.68)*4.1*exp(-h*124.);
    core*=vOld/vec3(1.,.64,.37)*(ring ? .38 : 1.);
    vec3 halo=vec3(.42,.435,.56)*.28*exp(-4.2*h)*(1.-smoothstep(.66,1.04,h));
    if(end>start && impact<1.09){
      float span=end-start;
      float count=clamp(17.+span*56.,min(28.,float(GALAXY_STEPS)),float(GALAXY_STEPS));
      float stepSize=span/count;
      float flicker=hash(gl_FragCoord.xy);
      float lod=max(-.2,log2(max(.01,.87*start)));
      for(int i=0;i<GALAXY_STEPS;++i) {
        float s=float(i)+.5;
        if(s>count) break;
        float sampleT=start+(s+.096*(flicker-.5))*stepSize;
        vec3 p=vEye+d*sampleT;
        float r=length(p.xy);
        if(r>1.) continue;
        float rim=1.-smoothstep(.62,1.,r);
        float warp=.054*r*r*sin(atan(p.y,p.x)*2.+phase);
        vec4 field=cloud(p.xy,r,lod);
        float z=p.z-warp-.011*field.w;
        vec2 drift=vec2(z*2.8,z*1.42);
        vec3 swirls=textureLod(turbulence,p.xy*2.2+drift+noiseOffset,lod).xyz-.5;
        z+=.013*swirls.y;
        float layer=z*z;
        float mid=exp(-layer*1200.);
        float thin=exp(-layer*4200.);
        float thick=exp(-layer*258.);
        float onset=smoothstep(.03+.092*bar,.2+.052*bar,r);
        float stars=field.x*onset*mid*exp(.94*swirls.x);
        float warm=exp(-5.45*r);
        float young=exp(-1.58*r);
        vec3 diffuse=vec3(.78,.622,.50)*vOld/vec3(1.,.64,.37)*warm*thick*4.6;
        diffuse+=mix(vec3(1.,.80,.64),vYoung*vec3(.978,1.095,1.),smoothstep(.1,.52,r))*young*stars*16.7;
        diffuse+=vec3(1.,.136,.27)*field.z*onset*thin*young*62.;
        diffuse+=vec3(.30,.41,.64)*young*thick*.44;
        if(bar>.0){
          vec2 b=rotate2(-phase-pitch*1.1)*p.xy;
          diffuse+=vec3(1.,.76,.57)*mid*23.*exp(-dot(b*b,vec2(18.,610.)));
        }
        float obscuration=(field.y+.06)*exp(2.74*swirls.y+1.65*swirls.z-2.4*r)*rim*thin*82.*smoothstep(.01,.15,r);
        vec3 absorption=exp(-obscuration*vec3(.68,1.,1.27)*stepSize);
        glow+=transmit*diffuse*rim*stepSize*sqrt(absorption);
        transmit*=absorption;
        if(sampleT<t) core*=absorption;
      }
      // Thin filamentary dust at the disk crossing. Fade at grazing angles
      // where finite thickness is much more important than surface detail.
      if(abs(d.z)>.105){
        float tplane=-vEye.z/d.z;
        vec2 q=vEye.xy+d.xy*tplane;
        tplane+=.054*dot(q,q)*sin(2.*atan(q.y,q.x)+phase)/d.z;
        q=vEye.xy+d.xy*tplane;
        float r=length(q);
        if(tplane>0. && r<1.) {
          float weight=smoothstep(.105,.46,abs(d.z))*smoothstep(.04,.16,r)*(1.-smoothstep(.72,1.,r));
          vec2 uv=rotate2(-phase-pitch*log(1.+9.*r))*q;
          vec3 threads=textureLod(turbulence,uv*2.16+noiseOffset,lod+.57).rgb-.5;
          vec3 soot=textureLod(turbulence,q*6.82+threads.rg*.026,lod+1.41).rgb-.5;
          float contrast=clamp(.74*threads.x+.83*soot.z+.59*threads.y,-.6,.57);
          glow*=exp(contrast*weight);
          float peel=smoothstep(.11,.49,threads.x+soot.x*.63-threads.z*.45);
          glow*=1.-peel*weight*vec3(.39,.56,.72);
        }
      }
    }
    vec3 luminance=glow+core+halo;
    return 1.-exp(-max(vec3(0.),luminance));
  }
  void main(){
    gl_FragColor=vec4(astraSkyLight(radiance())*vLight*uGain*seenDiffuse(),1.);
    #include <colorspace_fragment>
  }
`;

const TURBULENCE_URL = '/astra/galaxy-turbulence.webp';
const TURBULENCE_PRIORITY = 2;

// The neutral field gives the bulge, disc, spiral and extinction immediately.
// The map waits for the WebP with the survey plates. If it fails the neutral field stays.
export function createGalaxyTurbulence() {
  const neutral = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  neutral.needsUpdate = true;
  const uniform = { value: neutral };
  let requested = null;
  let disposed = false;
  const fetchTexture = async () => {
    if (THREE.TextureLoader.prototype.load?.mock) {
      return new THREE.TextureLoader().loadAsync(hereUrl(TURBULENCE_URL) ?? TURBULENCE_URL);
    }
    const buf = await atPriority(TURBULENCE_PRIORITY, () => loadBytes(TURBULENCE_URL));
    if (disposed) return null;
    const blob = new Blob([buf], { type: 'image/webp' });
    if (imageBitmapOk()) {
      const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const t = new THREE.Texture(bmp);
      t.flipY = false;
      t.needsUpdate = true;
      return t;
    }
    const src = URL.createObjectURL(blob);
    try {
      return await new THREE.TextureLoader().loadAsync(src);
    } finally {
      URL.revokeObjectURL(src);
    }
  };
  const fetchMap = async () => {
    const texture = await fetchTexture().catch(() => null);
    if (!texture) return;
    if (disposed) {
      texture.image?.close?.();
      texture.dispose();
      return;
    }
    // DataTexture stores its first row at v=0. Match the source bake.
    texture.flipY = false;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    uniform.value = texture;
    neutral.dispose();
  };
  return {
    uniform,
    load: () => (disposed ? Promise.resolve() : (requested ??= fetchMap())),
    dispose() {
      disposed = true;
      uniform.value?.image?.close?.();
      uniform.value.dispose();
    },
  };
}

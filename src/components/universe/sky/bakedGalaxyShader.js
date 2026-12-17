// The baked galaxy family's fragment shader (./bakedGalaxies.js, behind `?galaxies=baked`). It takes
// ./galaxyVolume.js's vertex shader as it is (the box round each galaxy, the ray in the galaxy's own frame,
// its disc's radius 1) and marches the member's baked disc instead of main's procedural one:
//
// - the disc: six face-on layers from the simulation (old stars, young clusters, ionised gas, dust, older
//   clusters, the thick disc and a bar's body), each spread through its own sech² height, so a ray face on reads
//   the layer back and a ray edge on crosses the thin dust inside the thicker stars, a lane;
// - dust absorbs as it emits, step by step, reddening what passes (R_V 3.1);
// - the spheroid (a bulge, or a whole elliptical): a Sérsic profile in ellipsoidal shells, integrated along the
//   ray in closed form, dimmed by the dust in front of where the ray passes nearest the heart;
// - the globular clusters: a projected spherical system (the same from any side), as the spheroid is dimmed.
//
// Every number it reads is the bake's (meta.json, through ./bakedGalaxies.js's bakedUniformValues). The colours
// are those of the populations' own light; a sky galaxy's own colours (main's palette) are not used.
import { SEEN_GLSL } from './seen';
import { ASTRA_SKY_LIGHT } from './astraLight';

// linear colours of the populations' integrated light: old K giants; the thick disc; young B and A stars; A to F
// stars; the Balmer lines with [N II] and [O III] in a broadband picture; the spheroid; globular clusters.
// The same numbers as scripts/houdini/space/galaxies/galaxy_preview.py's COLOURS.
export const BAKED_COLOURS = Object.freeze({
  old: [1.0, 0.78, 0.55],
  thick: [1.0, 0.74, 0.5],
  young: [0.6, 0.74, 1.0],
  mid: [0.96, 0.93, 0.87],
  hii: [1.0, 0.32, 0.52],
  spheroid: [1.0, 0.76, 0.52],
  globular: [1.0, 0.86, 0.68],
  redden: [0.78, 1.0, 1.3],
});
const vec3 = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`;

export const BAKED_GALAXY_FRAG = /* glsl */ `
  varying vec3 vPoint, vEye, vOld, vYoung;
  varying vec4 vShape;
  varying float vLight;
  uniform float uGain;
  uniform sampler2D bakedA, bakedB;
  uniform float uBakedReady, uBakedGamma, uBakedExtent, uBakedTile, uBakedGlobularTile, uBakedExposure;
  uniform vec3 uBakedGlobularScale;
  uniform vec4 uBakedKinds[4], uBakedScaleA[4], uBakedScaleB[4], uBakedHeights[4], uBakedBulge[4], uBakedAxes[4], uBakedGlobular[4];
  ${SEEN_GLSL}
  ${ASTRA_SKY_LIGHT}
  #define OLD ${vec3(BAKED_COLOURS.old)}
  #define THICK ${vec3(BAKED_COLOURS.thick)}
  #define YOUNG ${vec3(BAKED_COLOURS.young)}
  #define MID ${vec3(BAKED_COLOURS.mid)}
  #define HII ${vec3(BAKED_COLOURS.hii)}
  #define SPHEROID ${vec3(BAKED_COLOURS.spheroid)}
  #define GLOBULAR ${vec3(BAKED_COLOURS.globular)}
  #define REDDEN ${vec3(BAKED_COLOURS.redden)}
  #define SLAB .14
  float hash(vec2 p){
    uint h=uint(p.x)*1597334677u ^ uint(p.y)*3812015801u;
    h=(h^(h>>16u))*2246822519u;
    h=(h^(h>>13u))*3266489917u;
    return float(h^(h>>16u))/4294967296.;
  }
  float sech2(float z, float h){
    float c=cosh(clamp(z/h,-20.,20.));
    return .5/(h*c*c);
  }
  mat2 turn(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
  // a point of the disc (its radii) → the atlas: the member's tile, turned and mirrored by the sky galaxy's seed
  vec2 tileUV(vec2 p, float tile, float angle, float mirror){
    vec2 q=turn(angle)*p;
    q.x*=mirror;
    float edge=.5/uBakedTile;
    vec2 uv=clamp(q/(2.*uBakedExtent)+.5,edge,1.-edge);
    return (vec2(mod(tile,2.),floor(tile/2.))+uv)*.5;
  }
  vec3 decodeA(vec2 uv, float lod, vec4 scale){ return pow(textureLod(bakedA,uv,lod).rgb,vec3(uBakedGamma))*scale.xyz; }
  vec3 decodeB(vec2 uv, float lod, vec4 scale){ return pow(textureLod(bakedB,uv,lod).rgb,vec3(uBakedGamma))*scale.xyz; }
  vec3 radiance(){
    vec3 d=normalize(vPoint-vEye);
    int kind=int(clamp(vShape.x+.5,0.,3.));
    vec4 pick=uBakedKinds[kind];
    if(pick.y<.5) return vec3(0.);
    int slot=int(pick.x+min(floor(fract(vShape.w*5.17)*pick.y),pick.y-1.));
    vec4 axes=uBakedAxes[slot], bulge=uBakedBulge[slot], h=uBakedHeights[slot];
    float angle=vShape.w*6.283185;
    float mirror=fract(vShape.w*13.7)<.5?1.:-1.;
    // the spheroid: in shells stretched by its axes, the column along the ray is the projected profile at the
    // stretched impact, over the stretched direction's length
    vec3 stretch=1./axes.xyz;
    vec3 es=vEye*stretch, ds=d*stretch;
    float dl=length(ds);
    float tc=-dot(es,ds)/(dl*dl);
    float near=length(es+ds*tc);
    float spheroid=bulge.z*exp(-bulge.w*(pow(max(near,1e-4)/bulge.x,1./bulge.y)-1.))/dl;
    float lod=clamp(log2(max(length(dFdx(vPoint)),length(dFdy(vPoint)))*uBakedTile/(2.*uBakedExtent)),0.,12.);
    vec3 glow=vec3(0.),trans=vec3(1.),front=vec3(1.);
    float tile=axes.w;
    if(tile>-.5 && uBakedReady>.5){
      vec3 rays=(step(vec3(0.),d)*2.-1.)/max(abs(d),vec3(1e-6));
      vec3 t0=(vec3(-uBakedExtent,-uBakedExtent,-SLAB)-vEye)*rays;
      vec3 t1=(vec3(uBakedExtent,uBakedExtent,SLAB)-vEye)*rays;
      vec3 lo=min(t0,t1),hi=max(t0,t1);
      float start=max(max(lo.x,lo.y),max(lo.z,0.));
      float end=min(min(hi.x,hi.y),hi.z);
      if(end>start){
        vec4 sa=uBakedScaleA[slot],sb=uBakedScaleB[slot];
        float span=end-start;
        int count=int(clamp(span/.0035,12.,float(BAKED_STEPS)));
        float dt=span/float(count);
        float jitter=hash(gl_FragCoord.xy);
        bool passed=tc<start;
        for(int i=0;i<BAKED_STEPS;++i){
          if(i>=count) break;
          float t=start+(float(i)+jitter)*dt;
          vec3 p=vEye+d*t;
          if(!passed && t>=tc){ front=trans; passed=true; }
          if(dot(p.xy,p.xy)>uBakedExtent*uBakedExtent) continue;
          vec2 uv=tileUV(p.xy,tile,angle,mirror);
          vec3 a=decodeA(uv,lod,sa);
          vec3 b=decodeB(uv,lod,sb);
          float young=sech2(p.z,h.z);
          vec3 emit=OLD*a.x*sech2(p.z,h.x)+THICK*b.z*sech2(p.z,h.y)+(YOUNG*a.y+MID*b.y+HII*a.z)*young;
          vec3 tau=REDDEN*b.x*sech2(p.z,h.w)*dt;
          vec3 through=exp(-tau);
          // the light made inside a step, dimmed by the step's own dust on its way out
          vec3 own=mix(vec3(1.),(1.-through)/max(tau,vec3(1e-6)),step(vec3(1e-5),tau));
          glow+=trans*emit*dt*own;
          trans*=through;
        }
        if(!passed) front=trans;
      }
    }
    // the globular clusters: a spherical system, read in the plane across the ray through the heart
    vec4 gc=uBakedGlobular[slot];
    vec3 w=vEye-d*dot(vEye,d);
    vec3 side=abs(d.z)<.99?normalize(cross(d,vec3(0.,0.,1.))):vec3(1.,0.,0.);
    vec2 q=vec2(dot(w,side),dot(w,cross(d,side)));
    float globular=0.;
    if(dot(q,q)<uBakedExtent*uBakedExtent && uBakedReady>.5){
      vec3 g=pow(textureLod(bakedA,tileUV(q,uBakedGlobularTile,angle,mirror),lod).rgb,vec3(uBakedGamma))*uBakedGlobularScale;
      globular=(gc.x<.5?g.r:gc.x<1.5?g.g:g.b)*gc.y;
    }
    vec3 light=glow+(SPHEROID*spheroid+GLOBULAR*globular)*front;
    return 1.-exp(-max(vec3(0.),light*uBakedExposure));
  }
  void main(){
    gl_FragColor=vec4(astraSkyLight(radiance())*vLight*uGain*seenDiffuse(),1.);
    #include <colorspace_fragment>
  }
`;

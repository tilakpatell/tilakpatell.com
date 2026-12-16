import {leafShadow} from './penumbra.js'
import {regionalSkyGLSL} from './milieu.js'
import {dustGLSL} from './dustlight.js'
import {skyGLSL} from './night.js'
import {starscapeGLSL} from './starscape.js'
import {companionGLSL} from './companions.js'
import {quasarGLSL} from './quasar.js'
import {airGLSL} from './air.js'
import {giantGLSL} from './giant.js'
import {terrainGLSL} from './terrain.js'
import {elevated} from './elevate.js'
import {cityAstraGLSL} from './city/astra.js'
export const vert=`in vec3 position;
out vec2 st;
void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`
export const pre=`precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 st;
out vec4 frag;
uniform mat3 uView;
uniform vec2 uScale;
uniform float uShift;
vec3 ray(){return normalize(uView*vec3((st*2.-1.-vec2(uShift,0.))*uScale,1.));}
const float PI=3.14159265359;
vec2 globeUV(vec3 p) { return vec2(atan(p.z,p.x)/6.283185307+.5,asin(clamp(p.y,-1.,1.))/PI+.5); }
`
export const skyFrag=pre+skyGLSL+`
uniform sampler2D uStars;
uniform mat3 uSpace;
uniform float uFade,uPower;
`+starscapeGLSL+regionalSkyGLSL+dustGLSL+`
void main(){
 vec3 d=ray();
 float px=max(length(dFdx(d)),length(dFdy(d)));
 vec3 bg=vec3(.005,.007,.011);
 float gain=uFade*max(0.,uPower)*.64516;
 if(gain>.00001){
  if(uDiscEye.w<.99999){
   vec3 g=vec3(dot(d,vec3(-.05487556,-.48383502,.87343709)),dot(d,vec3(-.86766615,.45598378,.19807637)),dot(d,vec3(.49410943,.74698224,.44482963)));
   vec2 uv=1.-globeUV(g);
   bg=exposedSky(d,uv,uPower,uFade);
  }
  if(uDiscEye.w>.00001){
   vec3 localSky=regionalSky(uSpace*d,px)*gain;
   bg=mix(bg,vec3(.005,.007,.011)+localSky/(1.+localSky*.66),uDiscEye.w);
  }
  bg+=dustLight(d)*min(1.3,gain);
 }
 frag=vec4(bg,1.);
}`
export const mainFrag=pre+`
uniform sampler2D uSky,uMap,uNight${elevated('air')?``:`,uRingTex`};
uniform int uBasinCount;
uniform ivec4 uLoops;
uniform int uRidgeTaps,uContactTaps,uNormalTaps,uShadowTaps;
uniform vec3 uEye,uLight,uColor,uTint,uSource;
uniform highp sampler2D uGroveShadow;
uniform mat4 uGroveProjection;
uniform float uGrove;
// Ground snow, tropical leaf cover, local precipitation and humid haze.
uniform vec4 uRegion;
uniform vec2 uWeather;
uniform float uFlash,uDesert,uStress;
uniform sampler2D uForestFloor,uForestNormal;
${elevated('variants')?`uniform float uForest,uHole,uMapped,uSeed,uRadius,uExposure,uRings,uEarth,uClimate,uSunSize,uDraw,uPx,uContrast;
#ifdef ASTRA_KIND
#define uKind (ASTRA_KIND)
#else
uniform float uKind;
#endif
#ifdef ASTRA_QUALITY
#define uQuality (ASTRA_QUALITY)
#else
uniform float uQuality;
#endif
`:`uniform float uForest,uHole,uMapped,uKind,uSeed,uRadius,uQuality,uExposure,uRings,uEarth,uClimate,uSunSize,uDraw,uPx,uContrast;
`}`+airGLSL+terrainGLSL+giantGLSL+quasarGLSL+`${elevated('city')?cityAstraGLSL():``}
vec3 film(vec3 a) {
 a=max(vec3(0.),a*uExposure);
 a=a*(2.51*a+.03)/(a*(2.43*a+.59)+.14);
 return pow(clamp(a,0.,1.),vec3(.46));
}
vec4 rings(float r){
 float u=(r-1.11)/1.235;
 ${elevated('air')?`
 // Elevation 'air': the air's tables take the ring's sampler unit; the ring
 // strip rides below them in the same atlas, one row for each level.
 float lod=clamp(log2(max(.000001,abs(dFdx(r))+abs(dFdy(r)))*6550.),0.,10.),level=floor(lod);
 float rows=float(textureSize(uAirTable,0).y),x=clamp(u,.001,.999);
 vec4 color=mix(textureLod(uAirTable,vec2(x,(96.5+level)/rows),0.),textureLod(uAirTable,vec2(x,(96.5+min(10.,level+1.))/rows),0.),lod-level);`:`vec4 color=textureLod(uRingTex,vec2(clamp(u,.001,.999),.5),clamp(log2(max(.000001,abs(dFdx(r))+abs(dFdy(r)))*6550.),0.,10.));`}
 color.a*=smoothstep(0.,.002,u)*(1.-smoothstep(.998,1.,u));
 return color;
}
`+companionGLSL+`
float ringShade(vec3 p,vec3 l){
 float t=-p.y/l.y;
 if(t<=0.)return 1.;
 float r=length(p+t*l);
 return 1.-.91*rings(r).a;
}
float granules(vec3 n){
 float a=0.,w=.53;
 for(int i=0;i<5;i++){a+=w*trN(n);w*=.54;n=n.yzx*2.07;}
 return a;
}
vec3 fusion(vec3 n, vec3 rd){
 vec3 q=n+vec3(.00033*uTime,0.,0.);
 float fine=granules(q*254.);
 float curl=granules(n*12.+fine*.32);
 float cells=granules(n*43.+curl*2.6);
 float faculae=smoothstep(.23,.63,curl+.3*fine);
 float spots=smoothstep(.52,.71,curl-.29*abs(cells));
 float limb=pow(max(.001,-dot(n,rd)),.38);
 float brightness=(.78+.42*cells+.48*fine+.76*faculae)*(.18+.82*limb)*(1.-.94*spots);
 vec3 warm=mix(vec3(1.5,.32,.045),vec3(2.,1.12,.36),clamp(.55+cells+fine*.55,0.,1.));
 return brightness*(uMapped>.5?warm*(.59+textureLod(uMap,globeUV(n),1.).rrr*.7):mix(uTint*uTint,uTint,.33)*1.5);
}
void main(){
 gl_FragDepth=1.;${elevated('clouds')?`
 // Elevation 'clouds': the air is marched in its own pass. This program
 // leaves the scene before the air and, in alpha, log2 of the distance to
 // the ground (40: no air to march).
 float airDepth=40.;`:``}
 vec3 rd=ray(),ro=uEye;
 vec3 bg=texture(uSky,st).rgb${elevated('air')?`*uAirBase.y`:``};
 vec3 col=pow(max(bg,vec3(0.)),vec3(2.2))*.48+bg*.009;
 if(uAir>0.&&uDraw>.5)col*=1.-.998*(1.-smoothstep(1.,1.+uAir,length(ro)))*smoothstep(-.18,.03,dot(normalize(ro),uLight));
 float b=-dot(rd,ro);
 vec3 tangent=ro+b*rd;
 float h2=dot(tangent,tangent),d=sqrt(h2);
 float edge=max(1.e-7,uPx*length(ro));
 float sunDist=length(rd-uSource);
 if(uSunSize>0.){
  float z=sunDist/max(.001,uSunSize);
  col+=(1.-smoothstep(max(.14,1.4*uSunSize),max(.51,3.1*uSunSize),sunDist))*uTint*(8.*(1.-smoothstep(.84,1.09,z))+.46*exp(-z*.84)+.073*exp(-z*.077)+.008*exp(-z*.013));
 }
 if(uCount>0)col=otherWorlds(ro,rd,col);
 if(uDraw>.5 && uKind==8.)col=quasar(ro,rd,col);
 else if(uDraw>.5){
  float tHit=h2<1. && b>0.?b-sqrt(max(0.,1.-h2)):1.e8;
  if((d<1.04&&b>0.)||length(ro)<1.04)tHit=intersectTerrain(ro,rd,tHit);${elevated('city')?`
#ifndef ASTRA_ORBIT
  tHit=cityMarch(ro,rd,tHit);
#endif`:``}
  vec3 space=col;
  if(tHit<1.e7){
   vec3 p=ro+tHit*rd,n=normalize(p);
   if(uKind==7.)col=fusion(n,rd);
   else{
    if(uKind==3.||uKind==4.)col=giantDeck(n,rd,tHit)*uTint;
    ${elevated('city')?`else if(caMet)col=caCol*uTint;
    else col=cityGround(shadeSurface(p,rd,uLight,tHit)*uTint,rd,tHit,uTint);`:`else col=shadeSurface(p,rd,uLight,tHit)*uTint;`}
    {
      vec3 delta=rd*(tHit*uRadius*1000.);
      float z=max(.045,dot(delta,uView[2]));
      gl_FragDepth=clamp(uKind==2.&&uClimate>1100.?(uClearance*uRadius>.45?125000./(125000.-2.)*(1.-2./z):125000./(125000.-.065)*(1.-.065/z)):5500./(5500.-.045)*(1.-.045/z),0.,1.);
      if(uGrove>.5){
      vec3 sc=(uGroveProjection*vec4(delta,1.)).xyz*.5+.5;
      float border=max(abs(sc.x-.5),abs(sc.y-.5));
      if(border<.5){
       ${leafShadow('uGroveShadow','.00019')}
       float shade=mix(.255,.40,clamp(uBackwater.x,0.,1.));
       col*=mix(mix(shade,1.,occ),1.,smoothstep(.41,.49,border));
      }
    }
    }
    if(uRings>.5)col*=ringShade(p,uLight);
    if(uCount>0)col*=occultation(p,uLight);
    col+=trEmission;
    if(uEarth>.5){
     float lod=clamp(log2(max(1.,uPx*tHit*1304.)),0.,8.);
     vec3 lights=textureLod(uNight,globeUV(n),lod).rgb;
     col+=vec3(1.,.74,.42)*pow(lights,vec3(2.6))*.68*(1.-smoothstep(-.28,.005,dot(n,uLight)));
    }
   }
   // Solid mountains can rise above the reference ellipsoid. Only antialias
   // the geometric horizon against the local hit radius.
   if(length(ro)>1.08)col=mix(space,col,smoothstep(-.35,.6,(length(p)-d)/edge));
  }
  if(uKind==7.&&b>0.){
   float alt=max(0.,d-1.);
   vec3 n=normalize(tangent);
   float field=granules(n*11.+.018*uTime);
   vec3 flare=(uMapped>.5?vec3(1.,.34,.054):uTint*uTint);
   col+=flare*(1.+.63*field)*(.21*exp(-alt*4.)+.057*exp(-alt*.77)+.46*exp(-alt*(34.-22.*field))+.56*exp(-alt*120.));
  }
  if(uRings>.5&&abs(rd.y)>0.0000001){
   float t=-ro.y/rd.y;
   if(t>0.&&t<tHit){
    vec3 p=ro+t*rd;
    vec4 band=rings(length(p));
    float diffuse=clamp(.53+abs(uLight.y)*1.3,.2,1.1);
    float shadow=dot(p,uLight)<0.?smoothstep(.993,1.008,length(cross(p,uLight))):1.;
    float illum=diffuse*mix(.045,1.,shadow)*(rd.y*uLight.y>0.?.72:1.);
    col=mix(col,(band.rgb*band.rgb*1.45+.055)*illum*uTint,band.a);
   }
  }
  ${elevated('clouds')?`if(uAir>0.){col+=polarLight(ro,rd,tHit,uLight);airDepth=log2(clamp(tHit,1.e-9,1.e9));}`:`if(uAir>0.)col=applyAir(col+polarLight(ro,rd,tHit,uLight),ro,rd,uLight,tHit);`}
  if(uKind!=7.&&uAir>0.&&b>0.&&tHit>1.e7${elevated('clouds')?`&&false`:``}){
   float k=exp(-max(0.,d-1.)/(uAir*1.09));
   col+=k*.031*normalize(uRay)*${elevated('air')?`dot(airTableSun(max(1.,d),dot(normalize(tangent),uLight)),vec3(.3333))`:`smoothstep(-.18,.82,dot(normalize(tangent),uLight))`};
  }
 }
 if(uFlash>0.${elevated('clouds')?`&&false`:``}){
    float flashReach=smoothstep(-.24,.56,dot(rd,normalize(ro)));
    col+=uFlash*(vec3(.095,.14,.245)*flashReach+col*vec3(.48,.63,.95));
 }
 float vignette=smoothstep(.28,1.4,length(st*2.-1.));
 vec3 rgb=film(col)*mix(1.,.83,vignette);
 frag=${elevated('clouds')?`vec4(col,airDepth)`:`vec4(rgb,1.)`};
}`

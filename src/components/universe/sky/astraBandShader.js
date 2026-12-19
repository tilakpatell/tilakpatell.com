// Astra night.js, starscape.js, milieu.js and dustlight.js adapted to the
// site's Galactic frame, linear lighting and world-space nebula cubes.
// The point sources and selectable systems are rendered separately.
import { ASTRA_SKY_LIGHT } from './astraLight';
import { SEEN_GLSL } from './seen';
import { TRIANGULAR_DITHER_GLSL } from '../../../astra/post/ditherNode';

export const ASTRA_BAND = /* glsl */ `
#include <common>
varying vec3 vDir;
uniform mat3 uSpace;
uniform vec3 uCore;
uniform float uLit,uBand,uDeep,uGas,uGasMix;
${SEEN_GLSL}
uniform samplerCube uGasA,uGasB;
${ASTRA_SKY_LIGHT}
${TRIANGULAR_DITHER_GLSL}
#ifdef SKY_SURVEY
uniform sampler2D uStars;
uniform float uSurveyGain,uAllSkyGain;

uniform sampler2D uGalacticDetail;
const float SURVEY_SOFT=1.6;
float surveyLuma(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 stellarSurvey(vec2 uv,float px){
  float width=float(textureSize(uStars,0).x);
  float basePitch=width*(.5/PI);
  float mip=log2(max(.001,basePitch*px));
  // Astra's LODs are counted in the mips of its 8192 plate. A smaller plate
  // reads the same angular scales, so many mips less.
  float plate=log2(8192./width);
  // (read SURVEY_SOFT mips coarser than Astra's own, -.12, and without the 16K strip's detail: the
  // survey is a photograph, and under the map's narrow lens its unresolved stars came out as a grain
  // over the whole band, thousands of specks a frame; the owner, 2026-12-15: "get rid of the grain".
  // The lanes and the band's shape are in \`field\` and \`medium\`, and the stars are the catalogue's)
  vec3 base=textureLod(uStars,uv,max(0.,mip+SURVEY_SOFT)).rgb;
  vec3 field=textureLod(uStars,uv,max(max(0.,2.7-plate),mip+1.47)).rgb;
  float wide=surveyLuma(field);
  float y=surveyLuma(base);
  float small=y;
  // Split the 16K scan at Galactic longitude zero, with eight extra
  // texels on either side of that split for cross-boundary filtering.
  // At the anticentre and latitude limits return to full-sky coverage.
  float strip=1.-smoothstep(.069,.083,abs(uv.y-.5));
  float overlap=smoothstep(.0012,.012,min(uv.x,1.-uv.x));
  float lod=max(0.,log2(max(.001,px*2607.595)));
  float amount=strip*overlap*(1.-smoothstep(2.4,3.5,lod));
  if(SURVEY_SOFT<=0. && amount>.0001 && uSurveyGain>0.){
    vec2 p=uv*vec2(16384.,8192.)+vec2(-8.,32.);
    vec2 tile=vec2(8192.,5504.);
    float seam=smoothstep(8180.,8188.,p.x);
    vec3 detail=vec3(0.);
    float sampleLod=max(.75,lod);
    if(seam<1.)detail=textureLod(uGalacticDetail,p/tile,sampleLod).rgb;
    if(seam>0.)detail=mix(detail,textureLod(uGalacticDetail,(p-vec2(8176.,2752.))/tile,sampleLod).rgb,seam);
    float fine=surveyLuma(detail);
    // A fourfold reduction in solid angle per texel changes integrated
    // brightness. Match the tone curve to local 8K survey measurements.
    float resolved=2.32*fine/(1.+.84*fine);
    small=mix(y,resolved,.76*amount*min(1.,uSurveyGain/max(.001,uAllSkyGain)));
  }
  // Recover small dust lanes in luminance only. Local RGB ratios come
  // from the original survey without amplifying WebP chroma fringes.
  float medium=surveyLuma(textureLod(uStars,uv,max(max(0.,1.-plate),mip+.45)).rgb);
  float detailTone=max(.0,small+.23*(medium-wide)+.14*(y-medium));
  vec3 color=base*.56+field*.44;
  vec3 chroma=(color+.023)/(surveyLuma(color)+.023);
  chroma=mix(vec3(1.),chroma,1.14);
  chroma*=mix(vec3(.89,.98,1.13),vec3(1.03,1.,1.01),smoothstep(.066,.27,wide));
  return max(vec3(.0),chroma*detailTone);
}
#endif

uniform highp sampler2D uTerrainNoise;
float skyCloud(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 uv=(i.xy+vec2(37.,17.)*mod(i.z,512.)+f.xy+.5)/512.;
  vec2 n=textureLod(uTerrainNoise,uv,0.).rg;
  return mix(n.r,n.g,f.z)-.5;
}
float skyClouds(vec3 p) {
  float field=skyCloud(p);
  p=p.zxy*2.09+19.;
  field+=.57*skyCloud(p);
  p=p.yzx*2.11+27.;
  field+=.33*skyCloud(p);
  return field+.21*skyCloud(p.zxy*2.03+5.);
}
// Integer hash used only on sky-space cell indices. The stars never depend
// on the current display pixel or time, even when the view is rolled.
vec4 starHash(ivec2 index) {
  uvec2 p=uvec2(index);
  uint n=(p.x*1719413u)^(p.y*73856093u);
  uvec4 z=n^uvec4(104729u,236147u,816841u,1248989u);
  z=(z^(z>>16u))*0x7feb352du;
  z=(z^(z>>15u))*0x846ca68bu;
  return vec4(z^(z>>16u))*(1./4294967295.);
}
vec3 fieldStars(vec2 uv,float px,float radius,float density,float strength){
  vec2 p=uv*radius;
  vec4 h=starHash(ivec2(floor(p)));
  if(h.z>density)return vec3(0.);
  float bright=h.w*h.w;
  bright*=bright;
  // (kept only if it would still show seenMag() magnitudes fainter, as the sky's other points are,
  // sky/seen.js: three layers of them, thousands to a frame, were a grain over the band; at SEEN.dim
  // the brightest of the first layer are left)
  // (the band's grain keeps its own cut, seen.js's GRAIN, as the sky's points take its dim)
  if(bright*strength*exp2(-.81*seenGrainMag())<.0115)return vec3(0.);
  vec2 q=fract(p)-.5+(h.xy-.5)*.76;
  float pitch=max(.012,px*radius);
  float width=max(.57*pitch,.028+.017*bright);
  float dist=dot(q,q)/(width*width);
  vec2 edge=abs(fract(p)-.5);
  float wing=1.-smoothstep(.43,.50,max(edge.x,edge.y));
  // Approximate a pixel-integrated stellar core with a faint optical halo.
  float psf=exp(-.62*dist)+.058*exp(-.109*dist);
  float tint=fract(h.x*13.42+h.y*3.7);
  vec3 rgb=mix(vec3(1.,.66,.44),vec3(1.,.95,.93),smoothstep(.04,.47,tint));
  rgb=mix(rgb,vec3(.62,.78,1.),smoothstep(.55,1.,tint));
  return rgb*(strength*wing*psf*(.23+.77*bright));
}
vec3 deepSky(vec3 g, vec3 milkyMap, float px) {
  float center=exp(-7.15*(1.-g.x)-19.*g.y*g.y);
  float inner=.51+.49*smoothstep(-.71,.98,g.x);
  float survey=dot(milkyMap,vec3(.35,.49,.16));
  // Tilt the spiral-arm layers by a few degrees around the Galactic plane.
  // A common warped field ties the extincted regions to the emission around
  // their boundaries. The broad bulge stays centered on Sagittarius.
  float column=0.,arm=0.,opaque=0.;
  // The packed map compresses linear EXR radiance into the display range.
  // Retain the position of the real dust lanes and the Magellanic Clouds.
  vec3 diffuse=1.16*pow(max(vec3(0.),milkyMap-.021),vec3(1.21))*vec3(.94,.97,1.11);
  if(abs(g.y)<.69){
    vec3 sky=g*vec3(5.,11.,5.);
    float rolling=skyClouds(sky+3.);
    float lane=g.y+.038*g.z+.052*rolling;
    float lat=abs(lane);
    float width=.078+.065*inner;
    float disk=exp(-lat/width)*inner;
    vec3 folds=sky*2.87+vec3(rolling,1.34*rolling,.65*rolling);
    float billows=skyClouds(folds);
    float wisps=skyClouds(folds.yzx*6.1+vec3(billows,rolling,billows));
    float hair=skyClouds(folds.zxy*27.1+vec3(.9*wisps,1.2*billows,.7*rolling));
    float material=billows+.52*wisps+.32*hair;
    float ridge=exp(-abs(lane+.035*billows)*34.);
    float skirt=exp(-abs(lane-.075+.092*rolling+.022*wisps)*28.);
    float rift=(2.65*ridge+.86*skirt)*smoothstep(-.86,.49,material+.16);
    opaque=(rift+1.52*exp(-lat*9.)*smoothstep(.13,.83,material))*(.58+.42*inner);
    vec3 dust=exp(-vec3(.86,1.1,1.43)*opaque);
    float surveyLight=smoothstep(.032,.29,survey);
    float skyGlow=.65+.72*surveyLight;
    arm=disk*(1.-smoothstep(.38,.69,abs(g.y)));
    column=arm*exp(.64*rolling+.74*material)*skyGlow;
    vec3 oldPopulation=vec3(.285,.232,.179)*center*(.64+surveyLight+.27*material);
    vec3 youngPopulation=vec3(.128,.153,.194)*column;
    vec3 knots=vec3(.122,.067,.084)*arm*smoothstep(.27,.64,-wisps+.38*hair)*smoothstep(-.3,.49,billows);
    diffuse+=(.23*oldPopulation+.51*youngPopulation+.5*knots)*dust*(.19+surveyLight);
  }
  // Equal-area hemispheres keep faint star counts uniform at the poles.
  // Place the join far from the central bulge and separate the hashes.
  vec2 uv=g.yz*inversesqrt(1.+abs(g.x));
  uv.x+=g.x<0.?3.:0.;
  float size=px*.72;
  float density=clamp((.127+.35*column+.16*center+1.87*survey)*exp(-.32*opaque),.01,.93);
  vec3 stars=fieldStars(uv,size,194.,density,.32);
  stars+=fieldStars(uv.yx+3.2,size,389.,density*.66,.186);
  stars+=fieldStars(uv+6.1,size,739.,density*.48,.116);
  return diffuse+stars;
}

uniform vec3 uDiscEye;
uniform vec4 uSpiral,uCloudKey;
float warpedHeight(vec3 p,float r,float a){
 return p.z-.054*r*r*sin(2.*a+uSpiral.x);
}
vec3 regionalSky(vec3 d,float pitch){
 vec3 eye=uDiscEye.xyz;
 float R=length(eye),s=-dot(d,eye);
 // The sky is still visible outside the disc. March only the segment
 // inside its sphere, including when both intersections are ahead.
 float halfChord=sqrt(max(0.,1.103+s*s-dot(eye,eye)));
 float startT=max(0.,s-halfChord);
 float span=max(0.,s+halfChord-startT);
 if(span<=0.)return vec3(0.);
 bool oval=uSpiral.w>0.;
 vec3 key=vec3(uCloudKey.xy,fract(uCloudKey.z*.16457)*93.);
 // The opacity of nearby dust changes with the observer's 3D position.
 vec3 plumes=(eye+d*.061)*34.+key;
 float cirrus=skyClouds(plumes);
 float tendril=skyClouds(plumes.zxy*3.93+2.9*cirrus);
 float fine=skyClouds(plumes.yzx*16.2+vec3(cirrus,tendril,0.));
 float stria=skyClouds(plumes*66.7+vec3(1.27*tendril,2.*fine,cirrus));
 float veil=.66*cirrus+.54*tendril+.31*fine+.17*stria;
 float fold=clamp(.038*veil,-.034,.034);
 float through=1.,column=0.,young=0.,depth=0.;
 // More knots in the first part of the sightline resolve the nearest arm.
 for(int i=0;i<DISC_STEPS;i++){
   float f=(float(i)+.5)/float(DISC_STEPS);
   float t=startT+span*f*(.27+.73*f);
   float ds=span*(.27+1.46*f)/float(DISC_STEPS);
   vec3 p=eye+t*d;
   float r=max(.0001,length(p.xy));
   float theta=atan(p.y,p.x+.000001);
   float z=warpedHeight(p,r,theta)+fold*min(.28,t);
   float height=.027+.018*r;
   float h=abs(z);
   float n=skyCloud(p*vec3(11.,11.,28.)+key);
   float wave=uSpiral.z*(theta-uSpiral.x-uSpiral.y*log(1.+9.*r))+.32*sin(6.*r+uSpiral.x)+.21*sin(13.*r-uSpiral.x);
   float crest=1.-cos(wave+n*.85+veil*.25);
   float arms=exp(-crest*2.35);
   if (uCloudKey.w > .5) {
     float ring=(r-.58-.033*n)/.096;
     arms=exp(-ring*ring);
   }
   float glint=exp(-r*1.91-h/height);
   float stars=glint*(.76+1.8*arms+.45*n);
   float grain=exp(-r*1.27-abs(z+height*(.23*n+.14*veil))/(height*.68));
   float extinction=grain*(.59+2.12*arms)*max(.03,1.+.89*n+.93*veil);
   if(oval){
    stars=1.37*exp(-3.3*length(p*vec3(1.,1.,uSpiral.w)));
    extinction*=.045;
   }
   if (uCloudKey.w < -.5) {
     float bar=theta-uSpiral.x-uSpiral.y*1.1;
     stars+=exp(-5.*r-15.*r*abs(sin(bar))-h/height);
   }
   column+=through*ds*stars;
   young+=through*ds*grain*arms*(1.+n);
   depth+=extinction*ds;
   through*=exp(-4.2*ds*extinction);
 }
 // Analytic projection retains the central bulge between march samples.
 float miss=length(eye-d*dot(d,eye));
 float visible=smoothstep(-.17,.16,s)+.48*exp(-32.*R);
 float core=visible*(.62*exp(-11.7*miss)+.53*exp(-47.*miss));
 float raw=max(0.,column+.32*young);
 float lane=exp(-.93*max(.0,veil+.45)*depth*3.5);
 float stars=raw*mix(.42,1.34,lane)*clamp(.95-.26*veil+.55*fine+.29*stria,.21,1.64);
 vec3 dust=exp(-vec3(1.55,2.37,3.36)*depth*(.75+max(0.,veil)));
 // High-pass the unresolved stellar population. Sample the measured
 // luminosity fluctuations in a new local chart, not the Solar panorama.
 vec3 dir=normalize(d.yzx+.17*eye.zxy);
 float contrast=1.;
#ifdef SKY_SURVEY
 if (uAllSkyGain > 0.) {
   vec2 tex=vec2(atan(dir.z,dir.x+1e-8)/6.283185307+.5,asin(clamp(dir.y,-1.,1.))/PI+.5)+vec2(fract(uCloudKey.x),0.);
   float lod=clamp(log2(max(.001,pitch*1304.)),0.,4.);
   float fineLum=surveyLuma(textureLod(uStars,tex,lod).rgb);
   float meanLum=surveyLuma(textureLod(uStars,tex,lod+3.3).rgb);
   contrast=mix(1.,clamp((fineLum+.015)/(meanLum+.015),.32,2.74),uAllSkyGain);
 }
#endif
 float windowSky=clamp(.91-.93*veil+.51*fine+.39*stria,.19,1.69);
 vec3 bulge=vec3(.69,.572,.487)*core*dust*mix(.25,1.,windowSky);
 vec3 oldLight=vec3(.467,.545,.704)*stars;
 vec3 blue=vec3(.218,.42,.922)*young*clamp(.94+.86*tendril+.37*stria,.12,1.8);
 float nebula=smoothstep(.22,.68,tendril-.54*fine+.27*stria)*smoothstep(-.29,.28,cirrus);
 vec3 emission=vec3(.53,.127,.216)*nebula*young;
 vec3 diffuse=bulge+oldLight+blue+1.56*emission;
 if(oval)diffuse=vec3(1.,.804,.641)*(.68*column+.59*core)*(.965+.14*veil);
 // A faint unresolved component. Bright neighbours are rendered as
 // independent 3D points, without resampling the Earth survey.
 vec2 uv=d.yz*inversesqrt(1.+abs(d.x));
 uv.x+=d.x<0.?3.:0.;
 uv+=fract(uCloudKey.xy);
 float crowd=clamp(.038+1.77*stars+.54*core,.018,.9);
 vec3 faint=fieldStars(uv,pitch*.74,367.,crowd,.398);
 faint+=fieldStars(uv.yx+6.37,pitch*.74,748.,crowd*.66,.147);
 float groups=.24+.76*smoothstep(.018,.36,raw+.29*core);
 diffuse*=mix(1.,contrast,.24)*(.81+.26*windowSky);
 diffuse+=vec3(.056,.064,.083)*groups*max(0.,contrast-1.25);
 return diffuse*1.12+faint;
}

uniform highp vec4 uDustSun,uDustPlane,uDustTint;
vec3 dustLight(vec3 rd){
 float radius=uDustSun.w;
 if(radius<=0.)return vec3(0.);
 // Soften the impact parameter across the sublimation radius. A finite
 // sample count would otherwise miss both walls of the cavity head-on.
 float r=sqrt(radius*radius+.0025),scaleDust=radius/r;
 float mu=clamp(dot(rd,uDustSun.xyz),-1.,1.)*scaleDust;
 float dz=dot(rd,uDustPlane.xyz);
 float z0=mu*dz-scaleDust*dot(uDustSun.xyz,uDustPlane.xyz);
 // For density proportional to R^-1.3 and incident flux R^-2, change
 // variables from distance t along the ray to x=(t-r*mu)/R. This leaves
 // x ranging from -mu to 1 and resolves the near-star column without a
 // long march. The y form also removes the singularity at opposition.
 float elong=max(.000013,1.-mu);
 float inv=1./elong;
 float dust=0.;
 for(int sampleDust=0;sampleDust<5;sampleDust++){
  float y=(float(sampleDust)+.5)*.2;
  float x=1.-y*(1.+mu);
  float s=sqrt(y*(1.+x)*inv);
  float R=r/max(s,.00001);
  float z=abs(x*dz+s*z0)*uDustPlane.w;
  float density=exp(-z*(.85+.084*z));
  // Faint, symmetric dust bands above and below the central plane.
  float band=z-(1.05+.21*sin(uDustTint.w));
  density+=.062*exp(-24.*band*band);
  // Smooth inner sublimation cavity and a declining outer dust supply.
  float shell=smoothstep(.022,.076,R)*(1.-smoothstep(2.35,5.8,R));
  float forward=1.26+.94*x;
  float phase=.65+.47*inversesqrt(forward*forward*forward);
  dust+=density*shell*phase*pow(s,.3);
 }
 float column=dust*.2*inv*pow(max(.032,r),-2.3);
 float opposition=1.+.88*exp(-52.*(1.+mu))+.52*exp(-1130.*(1.+mu));
 // An exposure shoulder similar to exposedSky(). No per-frame noise.
 float veil=.0165*sqrt(max(.0,column*opposition));
 float halo=veil/(1.+veil*5.1);
 return uDustTint.rgb*halo*(1.-smoothstep(55.,96.,r))*(.31+.69*smoothstep(.01,.39,r));
}

void main() {
  if(uLit<=0.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec3 d=normalize(vDir);
  float px=max(length(dFdx(d)),length(dFdy(d)));
  vec3 field=vec3(0.);
  float home=0.;
#ifdef SKY_SURVEY
  vec2 centre=uCore.xz/max(length(uCore.xz),.00001);
  home=uAllSkyGain*smoothstep(.01,.3,length(uCore.xz));
  if (home>.001) {
    vec3 g=vec3(dot(d.xz,centre),d.y,dot(d.xz,vec2(-centre.y,centre.x)));
    vec2 uv=vec2(.5-atan(g.z,g.x+1e-12)/6.283185307,.5+asin(clamp(g.y,-1.,1.))/PI);
    vec3 survey=stellarSurvey(uv,px/max(.001,length(g.xz)));
    field=deepSky(g,survey,px)*1.36;
    float hot=max(field.r,max(field.g,field.b));
    field/=1.+.81*max(0.,hot-.36);
  }
#endif
  if (home<.999 && uBand>0.) {
    vec3 localSky=regionalSky(uSpace*d,px);
    field=mix(localSky/(1.+.66*localSky),field,home);
  }
  vec3 image=seenChroma(field*uBand+dustLight(d))*uSeenBand;
  // Astra's black, .005 .007 .011, lies under its sky before the decode.
  vec3 col=astraSkyLight(vec3(.005,.007,.011)+image);
  if(uGas>0.) {
    vec4 gas=textureCube(uGasB,d);
    if (uGasMix<1.) gas=mix(textureCube(uGasA,d),gas,uGasMix);
    col=col*(1.-.5*gas.a)+seenChroma(gas.rgb)*uSeenBand;
  }
  vec3 outCol = max(vec3(0.), col*uLit*exp2(-uDeep)*seenLit() + triangularBlueDither(gl_FragCoord.xy, 255.0));
  gl_FragColor=vec4(outCol,1.);
  #include <colorspace_fragment>
}
`;

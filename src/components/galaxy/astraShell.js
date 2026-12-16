// Body-fixed, world-seeded circulation. Weather RG was baked by
// scripts/astra-weather.mjs. In blue are two wrapping volumes of 64 slices.
// Use explicit LOD throughout. These samples cross an equirectangular seam.
export const atmosphere = /* glsl */ `
uniform vec4 uAstraWorld; // seed, family, radius (km), temperature (K)
uniform vec4 uAstraAir; // atmosphere height (radii), haze, cloud cover, jet
uniform vec3 uAstraRay;
uniform vec4 uAstraDetail; // projected radius weight, weather, rock, tier
uniform sampler2D uWeatherVolume;
uniform sampler2D uRockField;
float astraCloudLight=1.;

vec2 airSlice(vec2 uv, float z) {
  vec2 tile=vec2(mod(z,15.),floor(z/15.));
  vec2 at=uv+tile*66.+.5;
  vec2 texels=vec2(textureSize(uWeatherVolume,0));
  return vec2(textureLod(uWeatherVolume,at/texels,0.).b,
    textureLod(uWeatherVolume,(at+vec2(1024.,0.))/texels,0.).b);
}
vec2 airNoise(vec3 p) {
  p=fract(p)*64.;
  float z=floor(p.z);
  return mix(airSlice(p.xy,z),airSlice(p.xy,mod(z+1.,64.)),fract(p.z))-.5;
}

vec2 airWeather(vec3 n,float clock) {
  float seed=uAstraWorld.x;
  float phase=fract(seed*.03113)*6.2831853,lat=n.y;
  float flow=sin(phase+lat*6.1+clock*.35);
  vec2 uv=vec2(atan(n.z,n.x+.0000001)*.159154943,
               asin(clamp(n.y,-1.,1.))*.318309886)+.5;
  uv.x+=fract(seed*.157)+.051*flow+.029*sin(phase+4.*n.x+3.*n.z-lat);
  uv.y+=.037*(1.-lat*lat)*sin(phase+3.2*n.z-2.3*n.x+lat*5.);
  if(fract(seed*.137)>.5)uv.y=1.-uv.y;
  uv.y=clamp(uv.y,.001,.999);
  float lod=log2(max(1.,gFoot*.155*float(textureSize(uWeatherVolume,0).x)));
  vec2 w=textureLod(uWeatherVolume,uv,lod).rg;
  w=mix(w,vec2(.42,.35),smoothstep(.975,1.,abs(lat)));
  w.x+=(uAstraAir.z-.54)*.74;
  return w;
}

float bankAt(vec3 q,vec2 w,float h,float lod) {
  vec3 eddy=sin(q.yzx*31.+q.zxy*11.+2.*sin(q.zxy*21.));
  vec2 broad=airNoise(q*25.+.32*eddy);
  float cells=dot(broad,vec2(.326,.188))*(1.-.83*smoothstep(.00082,.005,gFoot));
  if(gFoot<.0022 && lod>.1) {
    vec2 medium=airNoise(q*148.+vec3(.00010*uTime,0.,0.)+.17*broad.x);
    cells+=dot(medium,vec2(.212,.171))*(1.-smoothstep(.00031,.0022,gFoot));
    if(gFoot<.00043){
      vec2 fine=airNoise(q*866.+.058*medium.x);
      cells+=dot(fine,vec2(.114,.104))*(1.-smoothstep(.00005,.00043,gFoot));
    }
  }
  float storm=smoothstep(.32,.90,w.y+.53*cells);
  float base=.113+.036*broad.x;
  float top=.41+.81*storm+.19*cells;
  float rounding=smoothstep(base+.036,max(base+.086,top),h);
  float body=smoothstep(.32,.723,w.x+cells-.278*rounding);
  return body*smoothstep(base,base+.068,h)*(1.-smoothstep(.65,1.,rounding));
}

void astraClouds(vec3 P,vec3 eyeDir,inout Surf s,inout float thick) {
  float k=uAstraDetail.y;
  if(k<=0.)return;
  float clock=uTime*max(.00024,abs(uCloud.z))*.21*uAstraAir.w;
  vec3 n=spinY(P,clock);
  vec3 off=fract(vec3(.021,.031,.013)*uAstraWorld.x);
  if(uAstraAir.x<=0.||uAstraAir.z<.005)return;
  float NdotL=dot(P,gSunObj);
  float cover=clamp(uAstraAir.z*4.5,0.,1.);
  float height=clamp(uAstraAir.x*.13,.00033,.0046);
  vec3 light=spinY(gSunObj,clock);
  vec3 sunPath=light*height/max(.145,NdotL);
  vec3 sight=spinY(eyeDir,clock)*height/max(.108,dot(P,eyeDir));
  vec2 w=airWeather(n,clock);
  vec3 q=n+off;
  float grade=uAstraDetail.x;
  // Beer-Lambert column along the actual eye ray and along the ray which
  // reaches the ground from the star. Extra samples follow apparent size.
  int samples=grade>.38&&uAstraDetail.w>.5?6:3;
  float D=0.,shadow=0.,scattered=0.;
  vec2 ws=airWeather(normalize(n+sunPath*.55),clock);
  for(int i=0;i<6;i++){
    if(i>=samples)break;
    float h=.102+(float(i)+.5)/float(samples);
    vec3 at=q+sight*h;
    float density=bankAt(at,w,h,grade);
    float blocker=bankAt(q+sunPath*h,ws,h,0.);
    float above=bankAt(at+sunPath*.22,w,h+.22,0.);
    float layer=density*(4.35/float(samples));
    scattered+=exp(-D)*(1.-exp(-layer))*(.56+.66*exp(-2.3*above));
    D+=layer;
    shadow+=blocker*(2.55/float(samples));
  }
  float opacity=1.-exp(-D/max(.44,dot(P,eyeDir)));
  float under=smoothstep(.002,.052,length(cameraPosition-uCenter)/uR-1.);
  s.cloud=mix(s.cloud,cover*opacity*under,k);
  s.shade=mix(s.shade,.86*cover*(1.-exp(-shadow)),k);
  thick=mix(thick,smoothstep(.2,2.86,D),k);
  astraCloudLight=mix(1.,.21+.93*scattered/max(.008,1.-exp(-D)),k);
}
`;

// The same hydraulically eroded relief and warped triplanar projection as
// the surface model. Keep ocean and magma regions on their own material.
export const minerals = /* glsl */ `
void astraRelief(vec3 n,inout vec3 gradient,inout Surf s) {
  float wet=clamp(s.wet,0.,1.);
  float k=uAstraDetail.z*uAstraDetail.x;
  if(k<=0.)return;
  vec3 q=n;
  q.xz=mat2(.8,.6,-.6,.8)*q.xz;
  q.yz=mat2(.96,.28,-.28,.96)*q.yz;
  vec3 w=q*q;w=w*w*w;w/=w.x+w.y+w.z;
  float freq=clamp(uAstraWorld.z/620.,3.2,15.);
  vec3 p=q*freq+fract(uAstraWorld.x*vec3(.113,.547,.731));
  vec3 bend=sin(1.73*p.zxy+.48*sin(p.yzx*2.11));
  p+=.13*bend+.041*sin(3.41*p.yzx+.7*bend.zxy);
  float lod=log2(max(1.,gFoot*freq*float(textureSize(uRockField,0).x)));
  vec3 c=textureLod(uRockField,p.yz,lod).rgb*w.x
        +textureLod(uRockField,p.zx,lod).rgb*w.y
        +textureLod(uRockField,p.xy,lod).rgb*w.z;
  vec3 dx=dFdx(n),dy=dFdy(n);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float denom=dot(dx,a);
  vec3 slope=(a*dFdx(c.r)+b*dFdy(c.r))*sign(denom)/max(abs(denom),1.e-13);
  float steep=smoothstep(.022,.27,length(gradient));
  float rock=k*(1.-wet)*(.35+.65*steep);
  gradient+=rock*slope*inversesqrt(61000.+3.1*dot(slope,slope));
  float bare=smoothstep(.26,.87,c.g);
  float runoff=smoothstep(.51,.91,c.b);
  s.alb=mix(s.alb,vec3(.167,.146,.124),.42*bare*rock);
  s.alb*=max(.52,1.+rock*((c.r-.5)*1.24-.35*runoff));
  // The orbital map supplies the molten footprint. Convecting plates
  // insulate the lake except along their torn seams and fresh upwellings.
  // Filter the seams by their screen extent, retaining their radiant energy.
  if(uAstraWorld.y==2. && s.emit.r>.0001){
    float phase=uTime*.012;
    vec3 flow=vec3(phase,-phase*.46,phase*.26);
    vec3 z=19.*q+.5*bend+flow;
    vec3 warp=vec3(noise(z+21.),noise(z-7.),noise(z+5.));
    float raft=noise(z+.42*warp);
    float eddy=noise(z*3.9+1.8*warp-flow)*fade(74.);
    float skin=noise(z*11.7+2.3*warp+flow)*fade(222.);
    float gap=raft+.25*eddy+.082*skin;
    float span=min(.32,15.*gFoot);
    float seam=(1.-smoothstep(.008,.047+span,abs(gap)))*.052/(.052+span);
    float upwelling=smoothstep(.13,.79,raft+.42*eddy+.26*skin);
    float molten=smoothstep(.0,.78,s.emit.r);
    float heat=clamp(.17+.18*(c.r+eddy)+.64*upwelling+.88*seam,0.,1.);
    heat=mix(.07+.21*heat,heat,molten);
    float glow=heat*heat;
    vec3 radiation=glow*vec3(.98+3.18*glow,.009+.47*glow*glow,.00042+.049*glow*glow*glow);
    s.emit=mix(s.emit,radiation*molten,k);
    s.alb=mix(s.alb,vec3(.026,.018,.016)*(.57+c.r),molten*k);
    s.wet*=1.-.86*k;
  }
  // Subpixel swells broaden the stellar reflection. Resolved wave crests
  // follow the local tangent plane, so turning the ship cannot rotate them.
  if(wet>.001&&uAstraWorld.y==1.){
    vec3 drift=normalize(cross(n,vec3(.22,1.,-.37))+vec3(.00001));
    float ripple=noise(q*293.+uTime*.056)*fade(293.);
    float chop=noise(q*804.-uTime*.093)*fade(804.);
    gradient+=wet*k*(drift*(.072*ripple+.04*chop)+cross(n,drift)*(.038*ripple-.052*chop));
    float edge=smoothstep(.08,.46,wet)*(1.-smoothstep(.6,.98,wet));
    s.alb+=k*edge*vec3(.034,.092,.085);
  }
}
`;

export const light = /* glsl */ `
uniform vec2 uAstraDisc; // sine of the apparent half-angle of each star
vec3 astraSun(float mu){
  if(uAstraAir.x<=0.)return vec3(1.);
  float H=max(uAstraAir.x*.1,.000005);
  float col=1./(.53*abs(mu)+sqrt(.2209*mu*mu+.63662*H));
  // (src/astra/aerosol.js's measured column: 0.12 on an Earth-like world)
  float mie=(.03+.6*uAstraAir.y)*sqrt(max(0.,uAstraRay.g)/.122);
  return exp(-min(vec3(7.),(uAstraRay+mie)*max(0.,col-.61)));
}
// Adapted from Astra photometry.js and terrain.js. Diffuse and GGX are in
// units of a white Lambert surface seen at normal incidence. A finite
// source and unresolved normal variation both broaden the reflected disc.
float astraFifth(float x) {
  float x2=x*x;
  return x2*x2*x;
}

float astraDiffuse(float nv, float nl, float lv, float rough, float f0) {
  float fl=astraFifth(1.-nl), fv=astraFifth(1.-nv);
  float retro=rough*max(0.,1.+lv);
  return nl*(1.-f0)*((1.-.5*fl)*(1.-.5*fv)+retro*(fl+fv+fl*fv*(retro-1.)))/(1.+.12*rough*rough);
}

float astraGlint(vec3 V, vec3 L, vec3 N, float nv, float nl, float a2, float f0) {
  if(nl<=0. || nv<=0.) return 0.;
  vec3 H=V+L;
  H*=inversesqrt(max(1.e-10,dot(H,H)));
  float nh=clamp(dot(N,H),0.,1.);
  float d=1.-nh*nh*(1.-a2);
  float F=f0+(1.-f0)*astraFifth(1.-clamp(dot(V,H),0.,1.));
  float G=nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl);
  return min(24.,a2*F*.5*nl/max(1.e-12,d*d*G));
}

vec3 astraSurfaceLight(Surf s, vec3 N, vec3 V, vec3 L, float nv, float mu,
                       float disc, float variance, float gloss, float finish,
                       vec3 direct, vec3 star) {
  float nl=clamp(dot(N,L),0.,1.);
  float day=smoothstep(-.085,.09,mu);
  float kind=uAstraWorld.y;
  if(kind==3. || kind==4.) {
    // High cloud decks scatter into the limb without a hard ground glint.
    return s.alb*(direct*(.74*nl+.26*sqrt(nl))+star*vec3(.018,.021,.028)*day);
  }
  float lv=clamp(dot(L,V),-1.,1.);
  float wet=clamp(s.wet,0.,1.);
  float rock=smoothstep(.04,.45,length(s.grad));
  float soil=kind==0. ? .94 : kind==2. ? .83 : .78;
  float rough=kind==6. ? .48 : mix(soil,.59,rock);
  rough=mix(rough,finish,clamp(gloss,0.,1.));
  rough=mix(rough,.142+.068*uAstraAir.w,wet);
  float f0=mix(kind==6. ? .019 : mix(.027,.046,rock),.021,wet);
  float alpha=rough*rough;
  float a2=clamp(alpha*alpha+.25*disc*disc+.47*variance+.075*gFoot,.00064,1.);
  float spec=astraGlint(V,L,N,nv,nl,a2,f0);
  float diffuse=astraDiffuse(nv,nl,lv,rough,f0);
  if(kind==0.) {
    // Opposition brightening of loose regolith near a full phase.
    float opposition=.18/(1.+32.*(1.-lv));
    diffuse=mix(diffuse,nl*(1.32+opposition)/max(.32,nv+nl),.38);
    spec*=.28;
  }
  float shadow=1.-s.shade;
  vec3 sky=.023+.39*(1.-exp(-2.76*uAstraRay));
  sky=uAstraAir.x>0. ? sky*(.77+.23*shadow) : vec3(.006);
  vec3 indirect=sky*star*(.18+.82*sqrt(max(0.,mu)))*day;
  indirect+=s.alb*.057*max(0.,mu)*direct*shadow;
  return (s.alb*diffuse+spec)*direct*shadow+s.alb*indirect;
}
`;

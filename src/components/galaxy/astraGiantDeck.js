// Astra's latitude-dependent jets, dark vortices, bright ovals and methane
// plumes in body coordinates. The original cloud palette and turbulence
// feed the same phase and lighting as the other Expanse bodies.
export const giantDeck = /* glsl */ `
uniform vec4 uGiantCells[4];    // body-fixed unit vector, radius in radians
uniform vec4 uGiantDynamics[4]; // aspect, phase, contrast, cloud regime
uniform sampler2D uGiantNoise;
uniform vec3 uGiantTint;
uniform float uGiantTime;
float gNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 uv=(i.xy+vec2(37.,17.)*mod(i.z,512.)+f.xy+.5)/512.;
  vec2 rg=textureLod(uGiantNoise,uv,0.).rg;
  return mix(rg.x,rg.y,f.z)*2.-1.;
}
mat2 gTurn(float a) {
 float c=cos(a),s=sin(a);
 return mat2(c,s,-s,c);
}
float gBell(float x) {return exp(-x*x);}
float gDetail(float pixel,float frequency) {
 return 1.-smoothstep(.24,.84,pixel*frequency);
}
// Multi-scale shearing in local flow coordinates. Elevation and pigment
// ride the same ribbons, so shadow relief rotates with the cloud tops.
float gRibbon(vec3 p,float footprint) {
 vec3 warp=vec3(gNoise(p.yzx*.61),gNoise(p.zxy*.78+11.),gNoise(p*.47-4.));
 p+=.81*warp;
 float curl=.61*gNoise(p)+.34*gNoise(p.yzx*2.23+.18*warp);
 vec3 fine=p.zxy*5.67+curl*.79;
 curl+=.22*gDetail(footprint,5.67)*gNoise(fine);
 if(footprint<.051){
  curl+=.126*gDetail(footprint,14.7)*gNoise(fine.yzx*2.59);
  curl+=.077*gDetail(footprint,34.2)*gNoise(fine.zxy*6.03);
 }
 return curl;
}
// Resolve the nearest visible oval in its own east/north chart. Tangent
// coordinates remain continuous across the date line and at the pole.
void astraGiantDeck(vec3 n,vec3 eye, inout Surf surface, inout vec3 gradient) {
 float nv=max(.055,dot(n,eye));
 float pixel=max(1.e-7,gFoot*inversesqrt(nv));
 float seed=fract(uAstraWorld.x*.071)*39.;
 bool ice=uAstraWorld.y==4.;
 float haze=uAstraAir.y;
 float lat=asin(clamp(n.y,-1.,1.));
 vec4 cell=vec4(0.,0.,1.,1.),dynamics=vec4(1.,0.,0.,0.);
 float nearest=7.3;
 for(int i=0;i<4;i++){
   vec4 a=uGiantCells[i];
   if(a.w<=0.)continue;
   vec3 v=n-a.xyz;
   float r2=dot(v,v)/(a.w*a.w);
   if(r2<nearest){nearest=r2;cell=a;dynamics=uGiantDynamics[i];}
 }
 float regime=dynamics.w;
 vec3 east=abs(cell.y)>.99999?vec3(0.,0.,1.):normalize(vec3(-cell.z,0.,cell.x));
 vec3 north=cross(east,cell.xyz);
 vec2 q=vec2(dot(n,east),dot(n,north)/dynamics.x)/cell.w;
 float r=length(q);
 float oval=(1.-smoothstep(1.12,2.24,r))*dynamics.z*gDetail(pixel,1.3/cell.w);
 float jetRate=clamp(uAstraAir.w,.5,1.85);
 float bands=lat*(ice?34.:56.)*jetRate+.27*seed;
 float shear=sin(bands)+.29*sin(bands*2.54+.13*seed)+.21*cos(4.1*bands);
 float phase=.000073*uGiantTime*jetRate;
 float zonal=.012*shear*sin(phase)+.0028*sin(phase*2.67+bands);
 vec3 flow=n;
 flow.xz=gTurn((.023*shear+zonal)*(1.-oval))*n.xz;
 vec3 sheets=vec3(flow.x,3.51*flow.y,flow.z);
 sheets.y+=.011*gNoise(flow*18.+seed)+.003*gNoise(flow*56.);
 vec3 bulk=vec3(12.*sheets.x+seed,17.*sheets.y,12.*sheets.z);
 float velo=gRibbon(bulk,44.*pixel);
 float jets=.51*sin(bands+.81*velo)+.24*cos(2.51*bands-1.7*velo)+.17*sin(4.8*bands+.73*velo);
 float belt=.5+.44*jets+.26*velo+.15*sin(14.5*lat+.6*velo+.46*seed);
 float hot=smoothstep(280.,860.,uAstraWorld.w)*(1.-smoothstep(1120.,1470.,uAstraWorld.w));
 vec3 deep=uGiantTint*(ice?vec3(.35,.51,.65):vec3(.41,.28,.22));
 vec3 veil=mix(uGiantTint,vec3(.67,.71,.75),ice?.29:.47);
 vec3 base=mix(deep,veil,smoothstep(-.11,1.17,belt));
 base=mix(base,uGiantTint*(.61+.26*cos(5.*lat+.73*velo+seed)+.094*jets),.75*hot);
 base=mix(base,uGiantTint*(.87+.081*velo),haze*.41);
 float energy=ice?.62:1.;
 float detail=gDetail(pixel,190.);
 float cloud=velo;
 if(detail>0.) {
   vec3 thread=vec3(flow.x,flow.y*2.68,flow.z)*183.+1.34*velo;
   thread.xz+=vec2(.41,-.27)*sin(phase*2.7+3.*velo);
   cloud+=detail*.53*gRibbon(thread,330.*pixel);
 }
 base*=1.+energy*(.13*jets+.34*cloud);
 float relief=energy*cloud;
 if(oval>.001){
   float qPixel=pixel/cell.w;
   float spin=dynamics.y;
   float turn=5.94*exp(-r*r*1.04);
   // Wrap pigment and an elevated cloud sheet at different rates. The
   // bounded phase is periodic, avoiding ever-growing texture shear.
   vec2 adv=gTurn(turn-spin)*q;
   vec2 outer=gTurn(.69*turn-spin+.17*sin(spin+r))*q;
   float eddy=gRibbon(vec3(adv*3.91,21.+seed),qPixel*4.);
   float lace=gRibbon(vec3(outer*8.7,27.+eddy),qPixel*9.);
   float radial=r+.104*eddy+.046*lace;
   float rib=sin(29.*radial+2.29*lace+1.2*eddy);
   float depth=.48*eddy+.28*lace+.17*rib*gDetail(qPixel,8.);
   float crest=gBell((radial-1.08)*5.5);
   float interior=1.-smoothstep(.75,1.08,radial);
   vec3 top=mix(base,vec3(.92,.87,.76),.64);
   vec3 column=base;
   if(regime==4.||regime==5.){
    // Upwelling over a dark vortex produces detached methane ice plumes.
    float edge=q.y+.077*lace+.13*eddy+.37*q.x*q.x+.033*cloud;
    float companion=gBell((edge-.87)*6.3)*gBell((q.x-.26)*1.16)
                  +.68*gBell((edge+.82)*9.)*gBell((q.x+.4)*1.74);
    float plume=smoothstep(.031,.84,companion*(1.+1.36*depth+.53*cloud));
    vec3 dark=base*vec3(.28,.41,.59);
    float cavity=regime==4.?interior:.13*interior;
    column=mix(base,dark,cavity);
    column=mix(column,vec3(.84,.921,.96),plume);
    depth+=.94*plume-.54*cavity;
   }else{
    vec3 pigment=regime==1.?vec3(.626,.153,.068):
     regime==2.?top:mix(uGiantTint*vec3(1.18,.45,.21),vec3(.61,.18,.082),.46);
    float wall=gBell((radial-.91)*8.41);
    float ring=gBell((radial-1.27)*5.3);
    vec3 whirl=mix(pigment,top,clamp(.12+.26*depth+.27*wall,.0,.76));
    whirl*=1.+.39*depth-.19*gBell(radial*3.);
    column=mix(base,whirl,interior);
    column=mix(column,top,crest*clamp(.59+.51*lace,0.,1.));
    column*=1.-ring*.31;
    depth+=.54*crest-.28*ring+.53*interior;
   }
   column*=max(.29,1.+.31*depth+.16*cloud);
   base=mix(base,column,oval);
   relief=mix(relief,depth+.26*cloud,oval);
 }
 // Resolve progressively finer high clouds above the lower coloured belts.
 // Screen footprint gates each octave to avoid a noisy horizon.
 if(pixel<.00032){
  vec3 v=flow*1421.+.91*cloud+.56*relief;
  float updraft=.29*gDetail(pixel,1421.)*gRibbon(v,1421.*pixel);
  if(pixel<.000039){
   v=v.yzx*12.7+.89*updraft;
   updraft+=.18*gDetail(pixel,18047.)*gRibbon(v,18047.*pixel);
  }
  float high=smoothstep(.07,.39,updraft+.083*relief);
  base=mix(base*(1.+.48*updraft),vec3(.82,.84,.83),.28*high*energy);
  relief+=.12*updraft;
 }
 // Estimate the gradient of the cloud deck across the image plane.
 // The shared multistar pass shades the resulting slope and terminator.
 vec3 dx=dFdx(n),dy=dFdy(n);
 vec3 crossX=cross(dy,n),crossY=cross(n,dx);
 float determinant=dot(dx,crossX);
 vec3 slope=(crossX*dFdx(relief)+crossY*dFdy(relief))*sign(determinant)/max(1.e-13,abs(determinant));
 float limit=mix(.041,.23,smoothstep(.000026,.0005,pixel));
 float k=uAstraDetail.y;
 gradient=mix(gradient,slope*min(.00081,limit/max(1.e-5,length(slope))),k);
 surface.alb=mix(surface.alb,max(vec3(.001),base),k);
 surface.cloud*=1.-k;
 surface.shade*=1.-k;
 float heat=smoothstep(1150.,2430.,uAstraWorld.w);
 surface.emit+=k*vec3(.74,.108,.017)*heat*heat*max(.0,.82-.26*relief);
}
`;

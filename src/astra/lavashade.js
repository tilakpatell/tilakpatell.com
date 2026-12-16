// Shader text of the `lava` elevation (see lavaflow.js for the physics).
// lava.js and terrain.js take these in place of their baseline text when the
// switch is on; with it off they are never read.
import {LAVA_FAMILIES,CRUST} from './lavafamilies.js'

// Thermal emission of a hot body at T kelvin, in the planet program's units
// (a unit-reflectance Lambert surface under the reference sun is 1): Planck's
// law through the CIE 1931 observer into linear sRGB, luminance relative to
// sunlit white (1400 K: 0.060; 1200 K: 0.0034; 1000 K: 6.7e-5; 900 K: 5e-6),
// fitted from 900 to 2000 K within 12% in luminance. Below sRGB's red
// primary, blue is clipped to zero.
//
// lavaAdapt is the eye's (or camera's) adaptation: a night photograph of
// lava is exposed about 5.4 stops above a daylight one, so that 1400 K melt
// sits at the film curve's shoulder (yellow-white core, orange skin, dull
// red cracks at 1100 K, nothing by 900 K). Under the star the eye is
// adapted to the starlight, compressed by surfaceLight's gain like every
// sunlit surface in Astra: on a world hot enough for lava that is hundreds
// of Earth suns, and melt in full day hardly shows, as it would not.
// The ground's own temperature: radiative balance with a quarter of the
// heat carried round to the night side.
export const lavaLightGLSL=/* glsl */`
vec3 lavaPlanck(float T){
 if(T<650.)return vec3(0.);
 float x=1000./T;
 float Y=.0602*exp(23900.*(1./1400.-1./T));
 return Y*max(vec3(0.),vec3(.63+3.68*x,1.21-1.08*x,0.));
}
float lavaAdapt(vec3 n){
 float irr=pow(max(uClimate,255.)/255.,4.);
 float day=exp2(.77*tanh(log2(irr)*.11))/irr;
 float near=1.-smoothstep(8.,80.,uClearance*uRadius);
 float mu=mix(dot(n,uLight),dot(normalize(uEye),uLight),near);
 return mix(41.5,day,smoothstep(-.1,.06,mu));
}
float lavaGround(vec3 n){
 return uClimate*pow(max(.0156,4.*max(0.,dot(n,uLight))*.75+.25),.25);
}
// The crust's top (lavaflow.js crustSurfaceT, the same solve): conduction
// up through a crust 0.0779 sqrt(hours) m thick against what its top
// radiates, by bisection between the surroundings and the melt.
float lavaCrustT(float Tc,float seconds,float Te){
 float H=${CRUST.MIN}+${CRUST.GROW}*sqrt(max(0.,seconds)/3600.);
 float lo=Te,hi=Tc;
 for(int i=0;i<14;i++){
  float Ts=.5*(lo+hi),t2=Ts*Ts*1e-3,e2=Te*Te*1e-3;
  if(${CRUST.K}.*(Tc-Ts)/H>5.387e-2*(t2*t2-e2*e2))lo=Ts;else hi=Ts;
 }
 return .5*(lo+hi);
}
// How long the surface has been crusting (lavaflow.js crustAge): from the
// crust cover, the speed, and the place across the channel (0 at the
// centre line, 1 at the edge).
float lavaCrustAge(float cover,float speed,float across){
 float s=-4000.*log(max(1e-3,min(1.,(1.-min(cover,.999))/.65)));
 float m=clamp((across-.5)/.5,0.,1.);
 return (s+30.)/max(.05,speed)*(1.+8.*m*m);
}
// Plates of crust on a moving channel: cells of size 1 in p, the distance
// to the nearest boundary between them (half F2 - F1, near enough for a
// crack's width). Cells are hashed modulo 289 so the hash stays exact.
float lavaPlates(vec2 p){
 vec2 c=floor(p),f=p-c;
 float f1=9.,f2=9.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 g=vec2(float(i),float(j)),k=mod(c+g,289.);
  vec2 h=fract(sin(vec2(dot(k,vec2(127.1,311.7)),dot(k,vec2(269.5,183.3))))*43758.5453);
  float d=length(g+.15+.7*h-f);
  if(d<f1){f2=f1;f1=d;}else if(d<f2)f2=d;
 }
 return .5*(f2-f1);
}
// The same plates, with what relief needs: x the distance to the nearest
// boundary (as lavaPlates), yz its gradient in p, w a number of the plate's
// own in [0,1) for its tilt and tone. Gradient of half (F2 - F1): each
// distance's gradient is the unit vector from its cell's point.
vec4 lavaPlateField(vec2 p){
 vec2 c=floor(p),f=p-c;
 float f1=9.,f2=9.,id=0.;
 vec2 p1=vec2(0.),p2=vec2(0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 g=vec2(float(i),float(j)),k=mod(c+g,289.);
  vec2 h=fract(sin(vec2(dot(k,vec2(127.1,311.7)),dot(k,vec2(269.5,183.3))))*43758.5453);
  vec2 pt=g+.15+.7*h;
  float d=length(pt-f);
  if(d<f1){f2=f1;p2=p1;f1=d;p1=pt;id=h.x;}else if(d<f2){f2=d;p2=pt;}
 }
 vec2 grad=.5*((f-p2)/max(f2,1e-4)-(f-p1)/max(f1,1e-4));
 return vec4(.5*(f2-f1),grad,id);
}
float vcEruptionT(float m){
 int f=vcType(m);
 return f==0?${LAVA_FAMILIES[0].T0}.:f==1?${LAVA_FAMILIES[1].T0}.:f==2?${LAVA_FAMILIES[2].T0}.:f==3?${LAVA_FAMILIES[3].T0}.:${LAVA_FAMILIES[4].T0}.;
}
`
// The planet program's lava, with the switch on.
export const lavaGLSLElevated=/* glsl */`
vec3 lavaLight=vec3(0.);
float lavaGloss=0.;
vec3 lavaSpectrum(float heat){
 float j=clamp(heat,0.,1.);
 float k=j*j;
 return k*vec3(.98+3.18*k,.009+.39*k*k,.00042+.032*k*k*k);
}
// A pressure front travels from the feed toward both tips of the existing
// fissure. Four seconds on the compressed event clock, fading off the rift.
// https://pubs.usgs.gov/publication/70034757
float lavaRiftDelay(float x,float shore){
 return 4.*min(1.,abs(x)/.44)*(1.-smoothstep(0.,.04,shore));
}
#ifndef ASTRA_ORBIT
float lavaTongue(float rush,float hollow){
 return rush*smoothstep(.02,.71,hollow+.6*rush);
}
// Only the ledge swept by a receding tongue retains incandescent glass.
// Time since crest approximates exposure age. Crust thickens as sqrt(t),
// attenuating the glow until the next rise. No history buffer on seeks.
// https://pubs.usgs.gov/publication/70170402
float lavaCooling(float edge,float peakEdge,float seconds,float px){
 float aa=max(.018,px);
 float exposed=smoothstep(0.,aa,edge)*(1.-smoothstep(-aa,0.,peakEdge));
 return exposed*(1.-smoothstep(1.55,3.6,seconds))/(1.+1.6*sqrt(max(0.,seconds)));
}
#endif
void lavaMaterial(vec3 n,vec3 rd,float dist,float pixel,inout vec3 albedo,
 inout vec3 macro,inout vec3 micro,inout float rock,inout float rough){
 if(uKind!=2.||uClimate<=1100.)return;
 float pulse;
 vec4 v=vcVent(n,pulse);
 float px=max(.0005,1000.*pixel*uRadius);
 float metres=dist*uRadius*1000.;
 // Flows traced on the CPU height field near the viewer (lavaflow.js).
 // The frame is held in uBasins[0..2], which only rivers on ocean worlds
 // use; the raster in uCirculation and uSwell, the sea's units, idle here.
 vec4 lfA=vec4(1.e4,0.,0.,0.),lfB=vec4(1.e4,0.,0.,0.);
 vec2 lfP=vec2(0.),lfUV=vec2(-1.);
 float lfLen=length(uEye+rd*dist);
 if(uBasins[2].w>.5){
   // The eye's place in the frame (uBasins[0].xy, from the CPU in double
   // precision) plus the ray's offset, over the point's distance from the
   // centre: the trace's own projection, to millimetres at any distance.
   lfP=(uBasins[0].xy+vec2(dot(rd,uBasins[1].xyz),dot(rd,uBasins[2].xyz))*metres)/lfLen;
   lfUV=lfP/uBasins[0].w+.5;
   if(lfUV.x>0.&&lfUV.y>0.&&lfUV.x<1.&&lfUV.y<1.){
     lfA=textureLod(uCirculation,lfUV,0.);
     lfB=textureLod(uSwell,lfUV,0.);
   }
 }
 float lfTexel=uBasins[0].w/512.;
 // The fine raster round a walker (lavaflow.js LAVA_FINE), where it
 // reaches: the channel's place, width, edge and crust at a few metres,
 // fading to the coarse raster over its outer tenth.
 if(uBasins[5].w>.5){
   vec2 fP=(uBasins[3].xy+vec2(dot(rd,uBasins[4].xyz),dot(rd,uBasins[5].xyz))*metres)/lfLen;
   vec2 fUV=fP/uBasins[3].w+.5;
   float inner=1.-smoothstep(.4,.48,max(abs(fUV.x-.5),abs(fUV.y-.5)));
   if(inner>0.){
     vec4 f=textureLod(uChop,fUV,0.);
     lfA.xy=mix(lfA.xy,f.xy,inner);
     lfB.zw=mix(lfB.zw,f.wz,inner);
     lfTexel=mix(lfTexel,uBasins[3].w/512.,inner);
   }
 }
 float lfEdge=max(abs(lfA.x)-lfA.y,lfB.w-.75*lfTexel);
 bool lfPool=lfB.z>1.5;
 // A roofed tube writes 1.25: rock over the melt, dark but for skylights.
 float lfRoof=lfPool?0.:smoothstep(1.04,1.2,lfB.z);
 float lfCrust=min(1.,lfB.z-(lfPool?2.:0.));
 float lfReach=300.;
 bool lfNear=lfEdge<lfReach||lfB.x<lfReach;
 if(v.z<=0.&&trFire<.018&&!lfNear)return;
 bool localVent=v.z>0.;
 float m=v.w,r=length(v.xy);
 float coverage=localVent?1.-smoothstep(vcRun(m),vcApron(m),r):0.;
 float scale=trRelief()*uRadius*v.z*1000.;
 vec2 p=v.xy;
 vec2 q=n.xz*uRadius*1000.;
 float pool=0.,delta=0.,edge=1.e4,haze=0.,stream=0.,flare=0.,surge=0.;
 float heat=trFire,run=1.,shore=0.,width=1.;
 float shelf=0.,opening=0.,lip=0.,coldChip=0.;
 vec2 clinkerN=vec2(0.);
 int type=vcType(m);
 bool lfIn=false;
 float lfT=0.,lfSpeed=0.,lfGlow=0.,lfLevee=0.,lfStream=0.;
 vec2 lfDir=vec2(0.,1.);
 // A traced flow draws on the vent's apron too: it starts at the breach,
 // inside the apron, where the vent's own channel has already ended.
 if(lfNear){
   float aa=clamp(px*1.1,.35,max(2.,lfA.y));
   lfT=lfA.z;lfSpeed=lfA.w;
   // Direction of flow: along the centre line, from the gradient of its
   // signed distance (positive to the right of the flow).
   vec2 g=vec2(textureLod(uCirculation,lfUV+vec2(1./512.,0.),0.).x,textureLod(uCirculation,lfUV+vec2(0.,1./512.),0.).x)-lfA.x;
   lfDir=length(g)>1.e-4?normalize(vec2(-g.y,g.x)):vec2(0.,1.);
   float w=lfPool?40.:2.*max(lfA.y,.5);
   float lfInside=1.-smoothstep(-aa,aa,lfEdge);
   lfStream=lfInside*(1.-lfRoof);
   float stream0=lfStream;
   // Older flows: black glass when young, then oxidised brown and red,
   // then weathered grey. Weathering runs faster under thicker air.
   float old=1.-smoothstep(-aa,aa,lfB.x);
   if(old>0.&&lfB.y>0.){
     float years=lfB.y*(.25+min(2.,uAir));
     float tone=trN(vec3(lfP*.021,3.7))+.5*trN(vec3(lfP*.083,8.1));
     // Fresh basalt is dark grey glass (about 0.1 in linear reflectance)
     // with a sheen that throws the sky back silver; it browns and dulls.
     vec3 young=vec3(.095,.093,.096)*(1.+.35*tone);
     vec3 rust=mix(vec3(.105,.058,.036),vec3(.16,.07,.04),.5+.5*tone);
     vec3 grey=vec3(.15,.142,.13)*(1.+.25*tone);
     vec3 aged=mix(young,rust,smoothstep(20.,260.,years));
     aged=mix(aged,grey,smoothstep(600.,4000.,years));
     albedo=mix(albedo,aged,old*(1.-stream0));
     rough=mix(rough,mix(.24,.86,smoothstep(5.,200.,years)),old*(1.-stream0));
   }
   // The levee: chilled glassy rock at the channel's margin, a third of
   // its width either side, lit by the melt beside it.
   lfLevee=(1.-smoothstep(0.,.35*w+aa,lfEdge))*smoothstep(-aa,aa,lfEdge);
   // A tube's roof: fresh, glassy pahoehoe crust over the channel, with the
   // levees either side, as black as the youngest flows and as smooth.
   float roof=lfInside*lfRoof;
   albedo=mix(albedo,vec3(.019,.018,.02)*(1.+.3*trN(vec3(lfP*.05,5.3))),roof);
   rough=mix(rough,.4,roof);
   // Levees: crust torn off the stream and piled at its edges, rubble of
   // dark glassy slabs, rougher than the flow beside it.
   albedo=mix(albedo,vec3(.075,.073,.075)*(1.+.5*trN(vec3(lfP*.7,2.1))),.9*lfLevee);
   rough=mix(rough,.7,lfLevee);
   // Lava is a light: the rock beside a channel sees a strip of open melt
   // (cracks between the crust) with a view factor of about w/2(w+x).
   // Ground on the same plane as the melt sees it only over the levee's lip
   // and the crust's relief: the light falls off within a few metres.
   lfGlow=lfEdge>0.?.5*w/(w+lfEdge)*(1.-lfCrust)*exp(-lfEdge/(2.+.05*w)):0.;
 }
 if(localVent){
   if(uVentChart.z>0.&&metres<830.){
     vec2 nearP=uVentChart.xy+vec2(dot(rd,uVentX),dot(rd,uVentY))*(metres/(uVentChart.z*1000.+.001));
     p=mix(nearP,p,smoothstep(310.,830.,metres));
   }
   q=p*scale;
   run=vcRun(m);width=vcWidth(m)*scale;
   shore=vcShore(p,m)*scale;
   delta=vcDrain(p,m)*scale;
   float age=uEruption.x;
   if(type==2)age-=lavaRiftDelay(p.x,shore/scale);
   flare=pulse*smoothstep(.13,1.76,age)*(1.-smoothstep(7.,27.,age));
   float downstream=type==2?min(0.,p.y):p.y;
   surge=pulse*smoothstep(.0,2.,age+12.*downstream/run)*(1.-smoothstep(25.,49.,age+6.*downstream/run));
   float wear=trN(vec3(q*.0123,4.71))+.48*trN(vec3(q*.042,5.31))+.22*trN(vec3(q*.17,8.14));
   // Stay within the bed cut by volcanoHeight. Vary the contact by metres
   // rather than shifting a wide channel tens of metres through its levees.
   float pulseWidth=min(2.6,.082*width);
   float bank=abs(delta)-width+pulseWidth*(.24-.52*wear-.93*surge);
   float reach=max(q.y,(-p.y-run)*scale);
   float channel=max(bank,reach);
   shore+=pulseWidth*.54*wear;
   if(type==2)shore-=pulseWidth*.58*surge;
   edge=min(shore,channel);
   float wetting=0.,afterglow=0.;
#ifndef ASTRA_ORBIT
   if(abs(edge)<24.&&px<2.8){
     // Ground-fixed clinker. The raised faces and the buried facets use
     // the same 4K height source, at a finer pitch than the moving floes.
     vec2 clast=lavaNoise(q*.48)+.48*lavaNoise(q*1.21);
     vec2 chips=q*.234+.041*clast;
     float mip=clamp(log2(max(1.,px*961.)),0.,12.);
     vec3 stone=textureLod(uGroveShadow,chips,mip).rgb;
     vec3 facets=textureLod(uSeaDetail,chips,mip).rgb;
     float relief=.63*(stone.r-.46)+.32*clast.x+.2*clast.y;
     float detail=(1.-smoothstep(.46,2.78,px))*(1.-smoothstep(10.,23.9,abs(edge)));
     // Viscous fingers enter hollows first. Gas pulses lift small tongues
     // over the lip. The mottled ledge behind them remains stationary.
     float phase=dot(q,vec2(.294,-.226))+uTime*1.61+.37*clast.x;
     float bias=.57*wear+.63*surge+.43*flare;
     float hollow=.58*clast.y-.54*relief+.18*wear;
     float rush=smoothstep(.27,.98,sin(phase)+bias);
     float tongue=lavaTongue(rush,hollow);
     float amplitude=detail*min(.074*width,1.);
     float crawl=amplitude*(1.54*relief+.16*clast.y-.59*tongue);
     shore+=crawl;channel+=crawl;
     edge=min(shore,channel);
     if(edge>0.&&edge<.59*amplitude){
       float peak=lavaTongue(smoothstep(.27,.98,1.+bias),hollow);
       float seconds=mod(phase-1.5707963,6.2831853)/1.61;
       afterglow=detail*lavaCooling(edge,edge-.59*amplitude*(peak-tongue),seconds,px);
     }
     float extent=min(8.,width*.19+1.);
     float rind=1.-smoothstep(1.,extent+1.,abs(edge+.32*extent));
     shelf=clamp(detail*rind*(.75+.49*relief-.47*tongue),0.,1.);
     coldChip=clamp(.23+.67*stone.r+.29*clast.x+.26*facets.b,0.,1.);
     clinkerN=(facets.xy-.5)*1.28+.17*clast;
     float lifted=smoothstep(-.18,.17,relief+.1*clast.x);
     lip=detail*(.24+.76*lifted)*(1.-smoothstep(1.2,9.3,abs(edge-.86)));
     float venting=tongue*detail;
     opening=venting*(1.-smoothstep(.026,.42+min(.17,px),abs(edge+.28+.32*clast.x)));
     wetting=max(opening,.45*venting*exp(-abs(edge)*1.48));
   }
#endif
   float aa=clamp(px*1.24,.087,max(.32,width*1.8));
   stream=1.-smoothstep(-aa,aa,channel);
   pool=1.-smoothstep(-aa,aa,shore);
   float cooled=smoothstep(-.32*width,0.,edge);
   heat=mix(trFire,max(pool,stream),coverage);
   vec2 rad=p/max(.035,r);
   float rib=trN(vec3(rad*18.,r*2.6))+.43*trN(vec3(rad*39.,r*6.94));
   float wash=trN(vec3(p*8.4,m*12.))+.55*trN(vec3(p*36.,7.))+.27*wear;
   float iron=smoothstep(-.44,.68,wash+.75*rib);
   vec3 scoria=mix(vec3(.021,.019,.021),type==1?vec3(.205,.078,.042):vec3(.139,.084,.062),iron);
   // Oxidised clinker weathering out at the bank and slumping
   // lava shelves. A height term keeps strata continuous on cliffs.
   float bed=trN(vec3(q*.091,m*73.));
   float code=trN(vec3(q*.32,4.8))+.44*trN(vec3(q*.78,9.));
   float clinker=(.55*bed+.44*code)*(1.-smoothstep(1.1,4.,px));
   scoria*=max(.27,1.+clinker*.7);
   float sulfur=smoothstep(.21,.8,wear+.24*wash)*exp(-abs(edge)/max(6.,width*1.64));
   scoria=mix(scoria,vec3(.31,.202,.088),.76*sulfur);
   scoria*=.86+.31*wear;
   albedo=mix(albedo,scoria*clamp(.39+albedo*6.,.27,1.76),coverage*.81);
   // Chilled volcanic glass under a broken lighter, oxidised rind.
   vec3 bankCrust=mix(vec3(.006,.006,.008),vec3(.084,.063,.059),coldChip*coldChip);
   albedo=mix(albedo,bankCrust,lip*.84);
   micro=mix(micro,clinkerN.x*uVentX+clinkerN.y*uVentY,lip*.87);
   rough=mix(rough,.84,lip);
   rock=max(rock,.72*coverage);
   trEmission*=1.-coverage;
   // Solid angle of the near bank, plus the taller incandescent fountain.
   // A grazing strip illuminates opposing faces far better than flat ground.
   float fall=max(3.2,min(width*.52,86.));
   float cache=max(0.,edge);
   float power=fall/(fall+cache);
   // The vent's own channel ends at its breach, where the traced flow takes
   // over and lights its own few metres: its glow stays on the cone.
   float airglow=smoothstep(.0,.03,uAir)*exp(-cache/(2.3*fall))*coverage;
   vec2 g=vec2(sign(delta),0.);
   float dh=max(.0001,.9/scale);
   if(shore<channel)g=vec2(vcShore(p+vec2(dh,0.),m),vcShore(p+vec2(0.,dh),m))-vcShore(p,m);
   else g.y=sign(delta)*(vcDrain(p+vec2(0.,dh),m)-vcDrain(p,m))/dh;
   vec3 axis=normalize(uVentX*g.x+uVentY*g.y+1.e-7*n);
   vec3 L=normalize(n*.245-axis);
   vec3 normal=normalize(n-macro-micro*rough);
   float vis=.18+.85*max(0.,dot(normal,L));
   float gloss=trSpec(normal,-rd,L,.44,.048);
   float contactGlow=exp(-cache/max(1.4,min(8.,width*.11)));
   float energy=(.77+.31*wear+.81*surge+.61*wetting+.19*contactGlow)*power*power*coverage;
   lavaLight=vec3(3.67,.462,.039)*energy*(albedo*vis+.46*min(.33,gloss));
   lavaLight+=vec3(1.,.142,.012)*contactGlow*lip*vis*(.042+.089*coldChip+.26*wetting);
   lavaLight+=lavaSpectrum(.86*opening)*.83;
   lavaLight+=lavaSpectrum(.62)*afterglow*(1.-.55*coldChip);
   lavaLight+=vec3(.051,.0057,.0005)*airglow*(.87+.22*wear);
   lavaLight+=vec3(3.16,.463,.058)*flare*exp(-2.97*r)*albedo*(.46+.54*max(dot(n,normal),0.));
   haze=energy*(.62+.38*cooled);
   lavaLight*=lavaAdapt(n)/41.5;
 }
 // A traced flow takes over wherever it is hotter ground than the vent's
 // own channel: from the breach onward.
 lfIn=lfStream>.001&&lfStream>=stream;
 if(lfIn){
   // A pool's half width is its distance to shore; it shades as a lake.
   width=lfPool?max(300.,2.*lfA.y):2.*max(lfA.y,.5);delta=lfA.x;shore=1.e4;edge=lfEdge;
   stream=lfStream;q=lfP;
   heat=max(heat,lfStream);
 }
 if(lfGlow>0.)lavaLight+=albedo*lavaPlanck(lfT)*lavaAdapt(n)*lfGlow*(1.-heat);
 if(heat<=.001){trEmission+=lavaLight;return;}
 // Hot seams should stay visible at distance without igniting the entire crust.
 float farHeat=mix(.31,.52,stream)+.145*surge+.154*flare;
 float molten=farHeat;
 float crust=.43;
 vec2 gradient=vec2(0.);
#ifndef ASTRA_ORBIT
 if(px<78.){
    if(!localVent&&!lfIn){
      vec3 a=abs(n);
      q=(a.x>a.y&&a.x>a.z?n.zy:a.y>a.z?n.xz:n.xy)*uRadius*1000.;
      if(trActive>.01)q=trPatchOrigin+trOffset(rd)*dist*trCell;
    }
    float outlet=smoothstep(0.,.34*width,shore)*stream;
    float center=1.-smoothstep(.04,.89,abs(delta)/width);
    // A traced flow's skin moves down its channel at the flow's own surface
    // speed, in real time.
    // (Carried, not turned: q is kilometres from the frame's origin, so
    // turning it by a direction that bends slightly from pixel to pixel
    // would swing the skin by metres and draw it as glitter.)
    vec2 pos=lfIn?q-lfDir*lfSpeed*uTime:localVent?lavaFlow(q,m,max(1.,scale)):q+vec2(.033,.118)*uTime;
    vec2 warped=lavaSkin(pos);
    vec2 drift=lavaNoise(pos*.0243)+.32*lavaNoise(pos*.073);
    vec2 fine=lavaNoise(pos*.41+.84*drift);
    float margin=exp(-abs(edge)/max(1.,width*.047));
    // 4096² packed PBR maps. Height, cool and hot incandescence, then
    // tangent normals and roughness. Folds have different scales and
    // directions where fast melt breaks through an older, rigid raft.
    float lod=clamp(log2(max(1.,px*336.)),0.,12.);
    vec3 skin=textureLod(uGroveShadow,warped,lod).rgb;
    vec3 grain=textureLod(uSeaDetail,warped,lod).rgb;
    vec2 transverse=mat2(.415,-.91,.91,.415)*(pos+3.9*drift+fine*.33);
    vec2 deep=transverse*vec2(.022,.045)+vec2(.57,.201);
    vec3 folds=textureLod(uGroveShadow,deep,max(0.,lod-1.73)).rgb;
    vec3 corrugation=textureLod(uSeaDetail,deep,max(0.,lod-1.73)).rgb;
    vec2 circulation=pos*.0057+.092*drift;
    vec3 basin=textureLod(uGroveShadow,circulation,max(0.,lod-4.15)).rgb;
    vec2 fracture=(pos+13.8*drift+fine*.63)*vec2(.016,.009);
    float gap=lavaNoise(fracture).x+.36*drift.x+.12*fine.y+.417*(folds.r-.5);
    float joint=1.-smoothstep(.006,.054+min(.08,.022*px),abs(gap));
    joint*=smoothstep(.09,.48,.45*drift.y+basin.r);
    float turnover=clamp(.48*basin.b+.42*folds.b+.39*skin.b+.227*drift.y+.13*fine.y,0.,1.);
    // Long rafts share a speed, so their fronts fold around faster
    // central ribbons and collect on the slower bank. A wide lens of
    // cooling rock may shelter many smaller tongues of fresh melt.
    vec2 ribbon=vec2(delta,pos.y);
    vec2 slow=lavaNoise(mat2(.89,.457,-.457,.89)*pos*.014+drift*.23);
    vec2 current=lavaNoise(ribbon*vec2(.036,.007)+.43*drift);
    float tide=outlet*(.19*current.x+.061*fine.y)+(1.-outlet)*(.31*slow.y);
    float bankCool=outlet*(1.-center)*.147;
    float activeHeat=tide+outlet*(.23+.177*center)-bankCool+.18*surge+.097*flare+.15*margin;
    float breakout=smoothstep(.42,.94,turnover+activeHeat-.16*skin.r);
    float t=clamp(.76*skin.g+.41*folds.g+.26*basin.g,0.,1.);
    float combined=mix(t,folds.b*.42+skin.b*.58,breakout);
    float seam=joint*(.26+.49*folds.b+.37*skin.b);
    molten=clamp(.018+.92*combined+.35*breakout+.18*activeHeat+seam,0.,1.);
    molten*=1.-.67*smoothstep(.39,.77,skin.r+.56*folds.r-.36*skin.g-.31*folds.g-.19*breakout);
    float plates=slow.x*.48+.82*drift.y+.32*(folds.r-.53)+.31*basin.x-.43*activeHeat;
    float cooled=smoothstep(.114,.54,plates+.24*skin.r+.16*bankCool);
    float split=exp(-19.*abs(plates+.28*skin.r-.103));
    float film=mix(.11,.56,skin.g)*smoothstep(.18,.56,folds.g);
    molten=mix(molten,min(molten,film+.27*skin.g),cooled*.90);
    molten=max(molten,split*(.32+.53*skin.b)+.27*joint*basin.b);
    molten=max(molten,margin*(.21+.47*folds.b+.22*skin.g));
    // Wide distant facets preserve the mean heat between bright seams.
    float mean=clamp(farHeat+.31*(basin.b-.35)+.12*drift.y,.033,.93);
    molten=mix(molten,mean,smoothstep(1.4,14.,px));
    crust=clamp(.07+.67*skin.r+.48*(folds.r-.5)+.53*(grain.b-.42),0.,1.);
    vec2 foldsN=mat2(.415,.91,-.91,.415)*(corrugation.xy-.5);
    gradient=-1.29*(grain.xy-.5)-1.67*foldsN;
    gradient*=1.-smoothstep(.28,4.4,px);
    gradient+=.15*drift*(1.-smoothstep(1.4,9.,px));
    if((localVent||lfIn)&&px<1.8){
      // Arcuate pressure ridges advect across the stream. Fine rope folds
      // fade in the distance before their crests narrow to a screen pixel.
      float strain=stream*(1.-smoothstep(.12,1.78,px))*smoothstep(.0,.29*width,shore);
      float bend=delta/width;
      float ridge=(pos.y-.31*width*bend*bend)*.78+drift.x+.58*folds.r;
      float foldMask=strain*smoothstep(.25,.86,basin.r+.38*slow.y);
      float crest=smoothstep(.17,1.,cos(ridge));
      molten*=1.-.32*foldMask*crest;
      gradient+=foldMask*.16*sin(ridge)*vec2(-.62*bend,1.);
      float hinge=1.-smoothstep(.11,.39+min(.46,px),abs(sin(ridge*.5)));
      molten=max(molten,hinge*foldMask*(.57+.23*basin.b));
    }
    // A thin incandescent seam opens as whole plates founder. Dark
    // fragments stay anchored to the rock even as fresh magma passes by.
    molten=mix(molten,min(molten,.024+.25*skin.g+.19*joint),shelf);
    molten=max(molten,.96*opening);
    gradient=mix(gradient,clinkerN,shelf);
    crust=mix(crust,coldChip,shelf);
    molten=mix(molten,farHeat,smoothstep(14.,67.,px));
 }
#endif
 // Fast, steep reaches tear their crust into clinker ('a'a): rough and
 // dull; slow ones keep a smooth, glassy ropy skin (pahoehoe).
 float clinker=lfIn?smoothstep(2.5,7.,lfSpeed):0.;
 crust=mix(crust,.85,.6*clinker);
 molten*=1.-.45*clinker;
 // A traced flow's crust is the cooling model's: the cover traceFlow gives
 // the channel, closing toward the stagnant margins, sets how much of the
 // surface is open crack (the texture's hot seams, thresholded so their
 // share is the open share; at a distance, that share as a mean), and the
 // plates between the cracks are as hot as a crust of their age is on top.
 float lfSkinT=0.;
 vec3 lfOpen=vec3(0.),lfPlate=vec3(0.);
 vec2 lfRelief=vec2(0.);
 float lfTone=1.,lfAge=0.;
 if(lfIn){
   float across=lfPool?0.:clamp(abs(delta)/max(.5,.5*width),0.,1.);
   float cover=mix(min(lfCrust,.995),1.,smoothstep(.55,1.,across));
   // Cracks between plates a few metres across, carried with the skin: a
   // boundary network has about 2/L of length a square metre, so cracks
   // W = f L / 2 wide open a share f. Filtered over the pixel, so a crack
   // thinner than a pixel keeps its share of light; past a quarter of a
   // plate a pixel sees the share itself.
   float L=clamp(.1*width,.8,4.);
   // How the channel moves: a plug down its middle, where the crust rides
   // as rigid rafts at the surface speed, and shear zones at its margins,
   // where the speed falls to nothing at the levee (a Bingham fluid's
   // profile; Kilauea's channels: Lipman and Banks 1987). The rafts are
   // carried by the plug's speed; the shear zones add the difference in a
   // two-phase cycle, crossfaded so the strain never runs away, a few
   // plates' slip a cycle. In the plug the two phases are the same picture.
   float m2=clamp((across-.5)/.5,0.,1.);
   float slip=lfSpeed*m2*m2;
   vec2 carried=q-lfDir*lfSpeed*uTime;
   float cycle=clamp(4.*L/max(lfSpeed,.05),4.,60.);
   float ph=fract(uTime/cycle);
   vec4 P=lavaPlateField((carried+lfDir*slip*ph*cycle)/L);
   if(m2>0.){
     float ph2=fract(uTime/cycle+.5);
     vec4 P2=lavaPlateField((carried+lfDir*slip*ph2*cycle)/L);
     P=mix(P,P2,abs(2.*ph-1.));
   }
   // Seams open widest where the crust is stretched: along the centre
   // line, where the stream is fastest across a shear.
   float W=(1.-cover)*L*.5*(1.6-1.2*across);
   // A pixel's footprint on the ground: 1/cos of its width along the view,
   // its width across. Taken as their geometric mean, the cracks that lie
   // across the view stay resolved at a grazing look instead of melting
   // into their mean share a few metres off.
   float pxG=px/sqrt(max(.06,abs(dot(rd,n))));
   float seam=P.x*L;
   float crack=clamp((.5*W-seam)/max(pxG,.02)+.5,0.,1.);
   float far=smoothstep(.15*L,.6*L,pxG);
   molten=mix(crack,1.-cover,far);
   crust=max(crust,cover*.8);
   float Te=lavaGround(n);
   float aCentre=lavaCrustAge(cover,lfSpeed,across);
   lfSkinT=lavaCrustT(lfT,aCentre,Te);
   // The melt in a crack near the margin has crept there through cooler
   // walls: a little cooler than at the centre line.
   lfT-=60.*across*across;
   // Across a crack: down its middle the eye sees deep into the seam, melt
   // at the core's temperature; at its walls the torn edge of the crust, a
   // skin seconds old (a second on the centre line, a minute at the
   // margins, where seams opened long ago and have narrowed). Resolved, a
   // pixel takes the temperature where it falls; narrower than a pixel, the
   // mean of the radiance across the crack (Simpson's rule over T falling
   // as the square of the distance from the middle), never the mean
   // temperature's radiance, which is far dimmer and redder.
   float aRim=1.+60.*across*across;
   float Twall=max(Te,lavaCrustT(lfT,aRim,Te));
   float u=clamp(seam/max(.5*W,.001),0.,1.);
   vec3 sharp=lavaPlanck(mix(lfT,Twall,u*u));
   vec3 mean=(lavaPlanck(lfT)+4.*lavaPlanck(mix(lfT,Twall,.25))+lavaPlanck(Twall))/6.;
   lfOpen=mix(sharp,mean,smoothstep(.25*W,W,pxG));
   // A plate's own surface. New crust forms at the seams and spreads away
   // from them as they open, so a plate is youngest at its rim and oldest
   // in its middle: its rim glows and its middle is dark (the glowing
   // edges of every raft in a night photograph of a channel). The age runs
   // from the seam's wall to the plate's middle as the square of the way
   // in; past a pixel's reach, the plate's mean radiance, weighted by the
   // area at each distance from its rim.
   float x=clamp((seam-.5*W)/max(.45*L-.5*W,.05),0.,1.);
   vec3 rimSharp=lavaPlanck(max(Te,lavaCrustT(lfT,mix(aRim,aCentre,x*x),Te)));
   vec3 rimMean=(lavaPlanck(Twall)+2.*lavaPlanck(max(Te,lavaCrustT(lfT,mix(aRim,aCentre,.25),Te))))/3.;
   lfPlate=mix(rimSharp,rimMean,far);
   // Relief: plates are slabs standing a few centimetres to a decimetre
   // proud of the seams between them (thicker as they age), each tilted a
   // little its own way, with the ropy skin's wrinkles (the texture's
   // gradient, carried with the plug) on top. A height gradient in the
   // raster's frame, faded as the plates fall under a pixel.
   float slab=.03+.07*sqrt(clamp(aCentre/3600.,0.,1.));
   float rise=clamp((seam-.5*W)/max(.2*L,.05),0.,1.);
   vec2 relief=slab*6.*rise*(1.-rise)/max(.2*L,.05)*P.yz;
   float tilt=6.2832*fract(P.w*7.31);
   relief+=(.02+.06*fract(P.w*13.7))*vec2(cos(tilt),sin(tilt))*smoothstep(0.,.3,rise);
   lfRelief=relief*(1.-far);
   lfTone=.75+.5*fract(P.w*3.17);
   lfAge=aCentre;
 }
 lavaGloss=heat*min(.92,.32+.48*molten+.36*crust)*(1.-.56*shelf)*(1.-.7*clinker);
 // A traced flow's skin lies in the raster's frame (uBasins[1..2], east
 // and north at its centre): its relief is turned into the world there.
 // (The vent's chart axes are scaled and are zero away from a vent: read
 // for a traced flow they flattened its whole surface.)
 vec3 gx=lfIn?uBasins[1].xyz:uVentX,gy=lfIn?uBasins[2].xyz:uVentY;
 vec2 hgrad=lfIn?gradient+lfRelief:gradient;
 micro=mix(micro,hgrad.x*gx+hgrad.y*gy,heat*.91);
 // Young crust is glass, smooth and bright to a grazing look; it dulls as
 // it ages and frosts with vesicles.
 rough=mix(rough,lfIn?mix(.42,.72,smoothstep(60.,3600.,lfAge)):.72,heat);
 vec3 glass=mix(vec3(.004,.004,.005),vec3(.081,.071,.069),crust)*lfTone;
 albedo=mix(albedo,glass*(1.-.73*molten),heat);
 // Emission is added after the stellar extinction and shadow terms.
 // Emission by temperature: the open melt at the core's temperature, the
 // crust between at its own, which cannot fall below the ground's.
 float adapt=lavaAdapt(n);
 float core=lfIn?lfT:localVent?vcEruptionT(m):1395.;
 // The vent's own channel keeps its skin; a lowland lava sea's crust is a
 // lake's, plates of about half an hour (lavaCrustT: about 700 K, dark
 // between its cracks) rather than a dull red glow all over.
 float skin=lfIn?max(lavaGround(n),lfSkinT)
   :localVent?max(lavaGround(n),780.+120.*(1.-crust))
   :max(lavaGround(n),lavaCrustT(core,1800.*(1.+crust),lavaGround(n)));
 vec3 melt=heat*adapt*(molten*(lfIn?lfOpen:lavaPlanck(core))+(1.-molten)*(lfIn?lfPlate:lavaPlanck(skin)));
 trEmission=mix(trEmission,melt+vec3(.008,.0005,.0001)*haze*adapt/41.5,coverage)
            +lavaLight*(1.-heat*.89);
 if(coverage<1.)trEmission=mix(melt,trEmission,coverage);
}
`

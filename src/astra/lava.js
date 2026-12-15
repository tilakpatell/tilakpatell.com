import {nearestVolcano,vcShore,vcDrain} from './volcano.js'
import {Vector3,Vector4} from 'three'
import {elevated} from './elevate.js'
import {lavaLightGLSL,lavaGLSLElevated} from './lavashade.js'

// Double precision at the viewer, short single-precision deltas in the fragment
// shader. This keeps a fracture inches wide still when moving over a planet.
const {sin,cos,abs,hypot,atan2,round,max,min,exp}=Math
export function ventSurface(o,n) {
 const site=nearestVolcano(o,n)
 if(!site)return
 const m=site.style,km=min(10,o.r*.024)*site.scale
 if(site.distanceKm>km*3.6)return
 const a=atan2(n.z,n.x),b=atan2(n.y,hypot(n.x,n.z))
 const step=12*min(.024,10/o.r),tau=2*Math.PI
 const lon=max(1,round(tau*cos(step*site.row)/step))*12/(site.scale*tau)
 const c=cos(site.angle),s=sin(site.angle)
 const dx=atan2(sin(a-site.a),cos(a-site.a))*lon,dy=(b-site.b)*o.r/km
 const px=dx*c-dy*s,py=dx*s+dy*c
 const east=new Vector3(-sin(a),0,cos(a)).multiplyScalar(lon*km/(o.r*cos(b)))
 const north=new Vector3(-cos(a)*sin(b),cos(b),-sin(a)*sin(b))
 const X=east.clone().multiplyScalar(c).addScaledVector(north,-s)
 const Y=north.clone().multiplyScalar(c).addScaledVector(east,s)
 const meter=1000*km
 function edge(x,y,z) {
   const u=px+(x*X.x+y*X.y+z*X.z)/meter,w=py+(x*Y.x+y*Y.y+z*Y.z)/meter
   return meter*min(vcShore(u,w,m),max(abs(vcDrain(u,w,m))-site.width,w,-w-site.run))
 }
 const decay=min(10,max(2,site.width*meter*.046))
 const field=(x,y,z)=>exp(-max(0,edge(x,y,z)-2)/decay)
 return {X,Y,chart:new Vector4(px,py,km,m),edge,field,site}
}
export function prepareVent(v) {
 const o=v.obj
 v.lavaField=v.ambientVent=v.hotEdge=v.ventKm=v.lavaContact=null
 const q=o.k===2&&(o.eq||o.temp)>1100&&v.clearance*o.r<125?ventSurface(o,v.eye):null
 if(q){
   v.ventKm=q.chart.z
   v.lavaField=q.field
   v.hotEdge=q.edge
   if(v.clearance*o.r<.26&&Math.abs(q.edge(0,0,0))<178)v.lavaContact=q
   if(!v.event&&v.clearance*o.r<38)v.ambientVent=q.site
 }
 return {uVentChart:q?.chart||new Vector4(0,0,0,0),uVentX:q?.X||new Vector3(),uVentY:q?.Y||new Vector3()}
}

// Chilled levees and localized overturn at the edges of a lake.
// https://www.nps.gov/articles/000/lava-flow-surface-features.htm
// https://www.usgs.gov/media/images/march-2-2022-kilauea-active-lava-lake-distal-margin
// Temperature is the exposed fraction of the underlying melt. Three-band
// incandescent response, with a soft shoulder for the camera's red channel.
export const lavaCoordinatesGLSL=/* glsl */`
vec2 lavaNoise(vec2 p){
 return textureLod(uTerrainNoise,(p+.5)/512.,0.).rg*2.-1.;
}
// Lagrangian coordinates. Shear changes the time of passage without
// stretching a texture as the absolute simulation clock advances.
vec2 lavaFlow(vec2 q,float m,float metre){
 float y=q.y/metre;
 float outflow=smoothstep(vcLake(m)*.7,vcLake(m)*1.6,-y);
 float speed=mix(.105,vcGrade(m)*3.6+.37,outflow);
 return q+vec2(-.041,speed)*uTime;
}
vec2 lavaSkin(vec2 a){
 vec2 bend=lavaNoise(a*.066)+.35*lavaNoise(a*.27);
 return (a+1.48*bend+.125*lavaNoise(a*.78))/9.86;
}
${elevated('lava')?lavaLightGLSL:``}`
export const lavaGLSL=elevated('lava')?lavaGLSLElevated:/* glsl */`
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
 if(v.z<=0.&&trFire<.018)return;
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
   float airglow=smoothstep(.0,.03,uAir)*exp(-cache/(2.3*fall));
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
 }
 if(heat<=.001){trEmission+=lavaLight;return;}
 // Hot seams should stay visible at distance without igniting the entire crust.
 float farHeat=mix(.31,.52,stream)+.145*surge+.154*flare;
 float molten=farHeat;
 float crust=.43;
 vec2 gradient=vec2(0.);
#ifndef ASTRA_ORBIT
 if(px<78.){
    if(!localVent){
      vec3 a=abs(n);
      q=(a.x>a.y&&a.x>a.z?n.zy:a.y>a.z?n.xz:n.xy)*uRadius*1000.;
      if(trActive>.01)q=trPatchOrigin+trOffset(rd)*dist*trCell;
    }
    float outlet=smoothstep(0.,.34*width,shore)*stream;
    float center=1.-smoothstep(.04,.89,abs(delta)/width);
    vec2 pos=localVent?lavaFlow(q,m,max(1.,scale)):q+vec2(.033,.118)*uTime;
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
    if(localVent&&px<1.8){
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
 lavaGloss=heat*min(.92,.32+.48*molten+.36*crust)*(1.-.56*shelf);
 micro=mix(micro,gradient.x*uVentX+gradient.y*uVentY,heat*.91);
 rough=mix(rough,.72,heat);
 vec3 glass=mix(vec3(.004,.004,.005),vec3(.081,.071,.069),crust);
 albedo=mix(albedo,glass*(1.-.73*molten),heat);
 // Emission is added after the stellar extinction and shadow terms.
 vec3 melt=lavaSpectrum(molten)*heat;
 trEmission=mix(trEmission,melt+vec3(.008,.0005,.0001)*haze,coverage)
            +lavaLight*(1.-heat*.89);
 if(coverage<1.)trEmission=mix(melt,trEmission,coverage);
}
`


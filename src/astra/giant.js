import {Vector3} from 'three'

// The atlas longitudes anchor simulated cloud features, not ephemerides.
// Sizes, morphology and wind envelopes informed by Hubble and Cassini:
// https://science.nasa.gov/missions/hubble/hubbles-new-portrait-of-jupiter/
// https://science.nasa.gov/asset/hubble/winds-in-jupiters-great-red-spot/
// https://science.nasa.gov/mission/cassini/science/saturn/hexagon-in-motion/
// https://science.nasa.gov/science-research/planetary-science/29apr_saturnhurricane/
// https://science.nasa.gov/missions/hubble/hubble-reveals-dynamic-atmospheres-of-uranus-neptune/
const {PI,sin,cos,max,min,atan2,sqrt}=Math
const rad=PI/180
const clamp=x=>min(1,max(0,x))
const norm=a=>atan2(sin(a),cos(a))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
// Name, atlas longitude and latitude, semi-major axis (km), minor/major
// ratio, peak wind (m/s), contrast, and cloud regime.
const atlas={
 jupiter:[
  ['Great Red Spot',-47.8,-20.5,8060,.67,181,1,1],
  ['White oval',-15.6,-20.6,2760,.74,103,.92,2],
  ['Southern oval',-75.6,-41.2,2340,.84,92,.68,2],
  ['Northern oval',78.2,37.8,2310,.88,87,.79,2]
 ],
 saturn:[
  ['North polar hexagon',0,90,15000,1,150,1,3],
  ['Temperate storm',-77,33,4810,.59,132,.57,2],
  ['Southern oval',103,-42,2760,.78,94,.46,2]
 ],
 neptune:[
  ['Dark vortex',11.8,-15.75,3430,.58,214,.92,4],
  ['Methane ice plume',-55,44,1540,.46,184,.71,5]
 ],
 uranus:[
  ['Polar cloud complex',53,39,1990,.55,124,.48,5],
  ['Southern vortex',-88,-29,1470,.66,109,.37,4]
 ]
}
export const giantGLSL=/* glsl */`
uniform vec4 uGiantCells[4];    // body-fixed unit vector, radius in radians
uniform vec4 uGiantDynamics[4]; // aspect, phase, contrast, cloud regime
uniform float uGiantMap;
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
 vec3 warp=vec3(trN(p.yzx*.61),trN(p.zxy*.78+11.),trN(p*.47-4.));
 p+=.81*warp;
 float curl=.61*trN(p)+.34*trN(p.yzx*2.23+.18*warp);
 vec3 fine=p.zxy*5.67+curl*.79;
 curl+=.22*gDetail(footprint,5.67)*trN(fine);
 if(footprint<.051){
  curl+=.126*gDetail(footprint,14.7)*trN(fine.yzx*2.59);
  curl+=.077*gDetail(footprint,34.2)*trN(fine.zxy*6.03);
 }
 return curl;
}
// Resolve the nearest visible oval in its own east/north chart. Tangent
// coordinates remain continuous across the date line and at the pole.
vec3 giantDeck(vec3 n,vec3 rd,float dist) {
 float mu=dot(n,uLight),nv=max(.045,-dot(n,rd));
 float pixel=max(1.e-8,uPx*dist*inversesqrt(nv));
 float seed=fract(uSeed*.071)*39.;
 bool ice=uKind==4.;
 float haze=uCirrus.x;
 bool saturn=uGiantMap==6.,uranus=uGiantMap==7.;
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
 float jetRate=clamp(uCirrus.y,.5,1.85);
 float bands=lat*(ice?34.:56.)*jetRate+.27*seed;
 float shear=sin(bands)+.29*sin(bands*2.54+.13*seed)+.21*cos(4.1*bands);
 float phase=.000073*uSkyTime*jetRate;
 float zonal=.012*shear*sin(phase)+.0028*sin(phase*2.67+bands);
 vec3 flow=n;
 flow.xz=gTurn((.023*shear+zonal)*(1.-oval))*n.xz;
 vec3 sheets=vec3(flow.x,3.51*flow.y,flow.z);
 sheets.y+=.011*trN(flow*18.+seed)+.003*trN(flow*56.);
 vec3 bulk=vec3(12.*sheets.x+seed,17.*sheets.y,12.*sheets.z);
 float velo=gRibbon(bulk,44.*pixel);
 float jets=.51*sin(bands+.81*velo)+.24*cos(2.51*bands-1.7*velo)+.17*sin(4.8*bands+.73*velo);
 float belt=.5+.44*jets+.26*velo+.15*sin(14.5*lat+.6*velo+.46*seed);
 vec3 base;
 if(uMapped>.5){
   // Preserve landmarks and let the neighbouring jets shear past them.
   vec3 atlas=n;
   atlas.xz=gTurn(zonal*(1.-oval))*n.xz;
   atlas.y+=.0017*velo*(1.-oval);
   base=trMap(normalize(atlas),pixel);
 }else{
   float hot=smoothstep(280.,860.,uClimate)*(1.-smoothstep(1120.,1470.,uClimate));
   float absorbed=.34+.11*smoothstep(1200.,2000.,uClimate);
   vec3 deep=ice?uColor*vec3(.53,.74,.83):uColor*vec3(.71,.48,.36);
   vec3 veil=mix(uColor,vec3(.79,.83,.87),ice?.24:.49);
   base=mix(deep,veil,smoothstep(-.11,1.17,belt));
   base=mix(base,uColor*(.69+.27*cos(5.*lat+.73*velo+seed)+.094*jets),.86*hot);
   base=mix(base,uColor*(.94+.089*velo),haze*.55);
   base*=1.-absorbed*hot*smoothstep(.37,.97,mu);
 }
 float energy=uranus?.24:saturn?.62:ice?.56:1.;
 float detail=gDetail(pixel,190.);
 float cloud=velo;
 if(detail>0.) {
   vec3 thread=vec3(flow.x,flow.y*2.68,flow.z)*183.+1.34*velo;
   thread.xz+=vec2(.41,-.27)*sin(phase*2.7+3.*velo);
   cloud+=detail*.53*gRibbon(thread,330.*pixel);
 }
 base*=1.+energy*(.13*jets+.34*cloud);
 // Uranus has an optically thick polar hood with a narrow brighter rim.
 if(uranus){
   float hood=smoothstep(.59,.77,n.y+.03*cloud);
   base=mix(base,vec3(.74,.87,.83),.46*hood);
   base+=vec3(.073,.078,.067)*gBell((n.y+.008*cloud-.671)*51.);
 }
 float relief=energy*cloud;
 if(oval>.001){
   bool polar=regime==3.;
   float qPixel=pixel/cell.w;
   float spin=dynamics.y;
   float a=atan(q.y,q.x+.0000008);
   float shape=polar?r*.29:r;
   float turn=(polar?4.7:5.94)*exp(-shape*shape*1.04);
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
   if(polar){
    // The jet is a travelling wave around a polar cyclone. Use the first
    // two sixfold harmonics to round the corners and retain cloud texture.
    float six=6.*a+.23+.019*sin(.09*phase);
    float boundary=1.+.054*cos(six)+.013*cos(2.*six);
    float dx=r-boundary+.012*eddy+.008*lace;
    float hood=1.-smoothstep(-.042,.044,dx);
    float jet=gBell(dx*31.);
    float curl=sin(83.*r+2.*a-spin+2.61*eddy+2.26*lace);
    vec3 cap=mix(base,vec3(.059,.146,.194),.59);
    cap*=1.+.44*depth+.093*curl+.16*cloud;
    // Compact companion eddies ride the inner flank of the polar jet.
    vec2 ed=adv-vec2(.46,.58);
    float swirl=dot(ed,ed);
    ed=gTurn(-4.1*exp(-58.*swirl)+spin)*ed;
    float ovalTop=exp(-80.*swirl)*(.64+.54*trN(vec3(ed*31.,seed+.17*lace)));
    cap+=vec3(.18,.208,.194)*ovalTop;
    column=mix(base,cap,hood)+vec3(.094,.103,.112)*jet;
    float eye=r+.003*eddy+.003*lace;
    float eyewall=gBell((eye-.087)*59.);
    float centre=1.-smoothstep(.049,.079,eye);
    vec2 polarFlow=gTurn(-spin+4.36*exp(-61.*r*r))*q;
    float jetLace=gRibbon(vec3(61.*polarFlow,seed+3.),qPixel*61.);
    float wave=sin(4.*a-spin+r*91.+eddy*5.5+lace*2.+.89*jetLace);
    column=mix(column,vec3(.016,.029,.034)*(1.+.48*lace),centre);
    column+=vec3(.264,.241,.196)*eyewall*(1.+.41*wave+.72*jetLace);
    column+=top*.091*(.5+.5*wave)*gBell((r-.163)*6.);
    depth=depth*.71+.27*jet-.81*centre+.62*eyewall+.15*wave*(1.-centre)+.28*jetLace*eyewall;
   }else if(regime==4.||regime==5.){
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
     regime==2.?top:mix(uColor*vec3(1.18,.45,.21),vec3(.61,.18,.082),.46);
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
 // Convert apparent cloud-height derivatives into a tangent-space slope.
 vec3 dx=dFdx(n),dy=dFdy(n);
 vec3 slope=dx*dFdx(relief)/max(1.e-15,dot(dx,dx))+dy*dFdy(relief)/max(1.e-15,dot(dy,dy));
 float slopeLimit=mix(.041,.27,smoothstep(.000026,.0005,pixel));
 slope*=min(13./max(uRadius,1.),slopeLimit/max(1.e-5,length(slope)));
 vec3 normal=normalize(n-slope);
 float nl=max(0.,dot(normal,uLight));
 float twilight=smoothstep(-.066,.064,mu);
 float scatter=(.69*nl+.31*sqrt(nl))*(.78+.22*sqrt(nv));
 vec3 daylight=airSun(n,uLight)*(scatter+.049)*twilight;
 if(uMapped<.5&&uClimate>1150.) {
   float heat=smoothstep(1150.,2430.,uClimate);
   trEmission+=vec3(.74,.108,.017)*heat*heat*max(.0,.82-.26*relief);
 }
 return max(vec3(0.),base)*(daylight+vec3(.019,.023,.029)*twilight+.00038);
}
`
function generated(o){
 const seed=(o.seed||0)>>>0
 let h=seed
 const rng=()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return h/4294967296}
 const rows=[],ice=o.k===4,theta=rng()*360
 const thermal=clamp(((o.eq||o.temp||0)-380)/1500)
 const jets=max(.45,min(1.8,o.world?.jet||1))
 for(let i=0;i<4;i++){
  const b=(9+43*rng())*((i+(seed&1))%2===0?1:-1)
  const a=theta+i*137.508+12*rng()
  const radius=o.r*(i===0?.09+.065*rng():.031+.044*rng())
  const speed=((ice?108:72)+rng()*101+thermal*205)*sqrt(jets)
  const mode=ice?(i%2?5:4):i===0?6:2
  const name=mode===4?'Dark vortex':mode===5?'Ice plume':mode===6?'Giant anticyclone':'Bright oval'
  rows.push([name+' '+(i+1),a,b,radius,.49+.43*rng(),speed,
   (i===0?.98:.57+.34*rng())*(1-.53*(o.world?.haze||0)),mode])
 }
 return rows
}
export function giantTracks(o,skyTime=0){
 if(!(o?.r>0)||!(o.k===3||o.k===4))return []
 const fixed=atlas[o.map]
 return (fixed||generated(o)).map(([name,lon,lat,radius,ratio,wind,intensity,mode],index)=>{
   const b=lat*rad
   // Bound drift relative to the atlas. Free jets on generated planets
   // migrate in opposite directions in adjacent pressure belts.
   const drift=fixed?0:(index%2?-1:1)*.041*wind*skyTime/(o.r*1000*cos(b))
   const a=norm(lon*rad+drift)
   const normal=new Vector3(cos(a)*cos(b),sin(b),sin(a)*cos(b))
   const eyeRadius=mode===3?1000:radius*.31
   const rim=mode===3?eyeRadius*1.45:radius*.8
   const direction=(mode===3?1:-Math.sign(b))*Math.sign(o.spin||1)
   const phase=norm(direction*wind*skyTime/(rim*1000))
   return {name,a,b,normal,radius,eyeRadius,wind,ratio,intensity,mode,phase,direction}
 })
}
// A smooth modified Rankine wind profile follows the rendered oval.
// Wind is local circulation only, not a measurement or global forecast.
export function giantWeatherAt(o,tracks,p,skyTime=0){
 if(!tracks.length||!p)return null
 const n=p.clone().normalize()
 let hit=null
 for(const t of tracks){
   const dot=t.normal.dot(n)
   if(dot<cos(1.4*t.radius/o.r))continue
   const east=new Vector3(-sin(t.a),0,cos(t.a))
   const north=new Vector3().crossVectors(east,t.normal)
   const x=east.dot(n)*o.r/t.radius,y=north.dot(n)*o.r/(t.radius*t.ratio)
   const r=Math.hypot(x,y)
   if(r>=1.4)continue
   const polar=t.mode===3
   const edge=polar?t.eyeRadius*1.45/t.radius:.8
   const f=r/edge
   let wind=t.wind*2*f/(1+f*f)
   if(polar){
    const six=6*atan2(y,x)+.23+.019*sin(.09*.000073*skyTime)
    const delta=r-(1+.054*cos(six)+.013*cos(2*six))
    wind=max(wind,89.5*Math.exp(-((delta*30)**2)))
   }
   wind*=1-smooth((r-1.1)/.3)
   if(hit&&wind<hit.wind)continue
   const tangent=east.multiplyScalar(-y).addScaledVector(north,x*t.ratio).multiplyScalar(t.direction)
   const localEast=new Vector3(-n.z,0,n.x).normalize()
   const localNorth=new Vector3().crossVectors(localEast,n)
   const bearing=r<1.e-9?0:atan2(tangent.dot(localEast),tangent.dot(localNorth))
   hit={storm:t,distance:o.r*Math.acos(min(1,dot)),wind,bearing}
 }
 return hit
}
export function giantView(o,t,level='orbit'){
 const orbit=level==='orbit',wall=level==='wall'
 const polar=t.mode===3
 const h=orbit?3.15*t.radius:wall?.79*t.eyeRadius:polar?5.28*t.eyeRadius:2.87*t.eyeRadius
 const height=h/o.r
 // Counteract the horizon tilt used by nav.js on the way to the deck.
 const auto=(1-smooth((Math.log10(height)+2.45)/2.4))*(PI*.5-.055)
          -.48*sqrt(min(1,height))*(1-smooth(height*9))
 const offset=wall?(polar?1.72*t.eyeRadius:.82*t.radius*t.ratio)/o.r:0
 const b=min(PI/2-.001,t.b-offset),a=t.a
 const pitch=wall?Math.asin(1/(1+height))-.21:polar?atan2(cos(b),1+height-sin(b)):0
 return {a,b,h,heading:0,look:pitch-auto}
}
const empty={uGiantCells:new Float32Array(16),uGiantDynamics:new Float32Array(16),uGiantMap:0}
export function giantUniforms(v){
 const o=v.obj,tracks=giantTracks(o,v.skyTime??v.time??0)
 v.giantTracks=tracks
 v.giantWeather=giantWeatherAt(o,tracks,v.eye,v.skyTime??v.time??0)
 if(!tracks.length)return empty
 const cells=new Float32Array(16),dynamics=new Float32Array(16)
 for(let i=0;i<tracks.length;i++){
   const t=tracks[i]
   t.normal.toArray(cells,4*i)
   cells[4*i+3]=t.radius/o.r
   dynamics.set([t.ratio,t.phase,t.intensity,t.mode],4*i)
 }
 return {uGiantCells:cells,uGiantDynamics:dynamics,uGiantMap:atlas[o.map]?(o.i||0):0}
}

// Illustrative surface motion on the existing ice mass. Crevasses, debris
// bands and firn share a body-fixed chart. No change to terrain collision.
// https://www.nps.gov/mora/learn/nature/glacier-features.htm
// https://www.nps.gov/articles/howglaciersmove.htm
// https://science.nasa.gov/earth/earth-observatory/seeing-blue-during-schirmachers-summer-melt-season/
import {elevated} from './elevate.js'
export const glacierGLSL=/*glsl*/`
uniform float uIceDays;
uniform vec4 uIceZone; // ice, surface temperature, annual temperature and cold plains

void glacierMaterial(vec3 n,vec3 rd,float dist,float pixel,float z,float water,float rock,
                     inout float ice,inout vec3 albedo,inout vec3 macro,
                     inout vec3 micro,inout float rough,inout float puddle) {
#ifndef ASTRA_ORBIT
  float px=pixel*uRadius; // km per pixel at the hit
  if((uKind!=1.&&uKind!=6.)||water>.91||px>.24)return;
  float land=1.-smoothstep(.016,.085,water);
  float cold=1.-smoothstep(-14.,1.,uIceZone.y);
  float nearSite=1.-smoothstep(14.,42.,uRadius*dist);
  float winter=uKind==6.?1.:max(.34*ice*smoothstep(.19,.72,z),
        nearSite*max(uIceZone.x,.93*cold*smoothstep(.47,.9,uRegion.x)));
  // Earth ice coverage comes from the glacier inventory. Seasonal snow
  // remains a separate surface, including in permafrost landscapes.
  vec3 survey=uEarth>.5?earthGrid(n):vec3(0.);
  if(uEarth>.5)winter=survey.y;
  float cap=winter*land*(1.-smoothstep(.058,.24,px))*(1.-.86*rock);
  if(cap<.006)return;

  // World-space valley coordinates include negative potential height:
  // increasing advection phase carries the markings towards lower ground.
  float az=6.2831853*fract(.125*uSeed);
  vec3 axis=vec3(cos(az),.23,-sin(az));
  vec3 side=vec3(-axis.z,0.,axis.x);
  vec3 p=n*uRadius;
  float elev=z*trRelief()*uRadius;
  float lane=dot(p,side);
  float fall=dot(p,axis)*.78-elev*.31;
  if(uEarth>.5&&survey.z>.02){
   // Approximate the bend of the mapped Khumbu centreline in a local
   // east/north frame. Rotating planet-scale coordinates here causes a
   // false interference pattern on the icefall.
   vec2 en=(everestPixel(n)-vec2(2048.))*vec2(.02728,-.03089);
   float x=en.x+7.14;
   float angle=mix(.46,2.10,smoothstep(-1.7,2.8,x));
   float bed=.42+1.77*min(0.,x)+.18*x-3.21*smoothstep(-.4,3.1,x);
   vec3 east=normalize(vec3(-n.z,0.,n.x));
   vec3 north=cross(east,n);
   axis=-(east*sin(angle)+north*cos(angle));
   side=east*cos(angle)-north*sin(angle);
   lane=(en.y-bed)*mix(.45,.86,smoothstep(-1.4,1.4,x));
   fall=-x-.36*en.y-.24*elev;
  }
  vec2 chart=vec2(lane,fall);
  float valley=trN(p*.94+uSeed)+.34*trN(p*3.73);
  float folds=trField(chart*vec2(3.2,1.3)+valley*.55);
  // A warped ribbon of compacting ice. Thickness falls off towards
  // its margins, where slow, debris-rich tributaries join the main flow.
  float drift=lane+.147*valley+.049*folds;
  float trough=trField(vec2(drift*1.65,fall*.73)+uSeed*.123);
  float ribbon=smoothstep(-.8,.35,trough+.29*valley+.26);
  float middle=uEarth>.5?1.:.36+.64*ribbon;
  float contact=cap*middle;
  float debris=(1.-smoothstep(.014,.079,abs(trough+.26+.15*folds)))*
               (1.-smoothstep(.015,.076,px));
${elevated('landforms')&&elevated('relief')?`  // Elevation 'landforms': an ice shell has no moraines; its lines are its ridges and cracks (landforms.js).
  if(uKind==6.)debris=0.;
`:``}
  // Fast flowing terrestrial ice streams carry debris at several metres
  // per day. Cold ice shells retain their fractures without an Earth-like
  // melt season or rapidly drifting skin. Never derive motion from camera
  // heading, fov, changing temperature, or frame rate.
  float rate=uEarth>.5?.00014:uKind==6.?0.:.0038+.0034*fract(uSeed*.1741);
  float advance=uIceDays*rate;
  float arc=fall-advance+.059*folds-.071*ribbon*ribbon;
  float stria=trField(vec2(6.*drift,1.6*arc));
  float ogive=sin(arc*4.28+1.17*stria+.32*folds);
  float snow=smoothstep(-.64,.78,.49*valley+stria+.28*ogive+.36);
  float stripe=trField(vec2(drift*33.+folds,arc*4.3))*
               (1.-smoothstep(.004,.026,px));
  vec3 firn=mix(vec3(.123,.342,.449),vec3(.801,.881,.947),snow);
  if(uEarth>.5)firn=mix(vec3(.38,.54,.633),vec3(.803,.87,.94),.24+.76*snow);
  firn*=.95+.09*stripe+.064*ogive+.083*folds;
  if(uEarth>.5&&survey.z>.02){
   // Debris-covered terminus grades into a clean upper icefall.
   float till=1.-smoothstep(5.23,5.63,elev+.132*folds+.041*stripe);
   debris=max(debris,till*smoothstep(-.72,-.25,stria+.14*stripe));
  }
  if(uEarth>.5)debris*=.92+.08*stripe;
  firn=mix(firn,vec3(.129,.125,.119)*(.77+.38*stripe),debris*(uEarth>.5?.96:.85));
  vec3 bend=axis-n*dot(axis,n);
  vec3 crossFlow=side-n*dot(side,n);
  macro+=contact*(crossFlow*(.052*stripe+.051*folds)+bend*(.092*stria));

  // Moving cross-flow fractures. Warp the lips at two scales, expose
  // deep blue ice on one wall and accumulate loose snow on the other.
  // A real footprint limits the width and contrast of unresolved cuts.
  float detail=1.-smoothstep(.003,.019,px);
  float slit=0.,melt=0.;
  if(detail>.001){
    // Use high and low components of the ray endpoint directly here.
    // Feeding DEM heights through the fracture frequencies would enlarge
    // sub-texel quantization into steps across the near walls. An integer
    // lattice and binary origin ensure a camera rebase has no visual seam.
    float cell=exp2(floor(log2(max(1.,uRadius))));
    vec3 q=mod(trCamera*cell,512.)+(uTerrainLo+rd*dist)*cell;
    q-=axis*(advance*cell/uRadius);
    float twist=trN(q*vec3(7.,6.,4.)+uSeed*.539);
    q+=vec3(.047,.051,.029)*twist;
    if(abs(axis.x)>abs(axis.z))q=q.zyx;
    float wall=trN(q*vec3(26.,17.,15.)+uSeed*.031);
    float split=trN(q*vec3(12.,20.,43.)+.22*wall);
    float shear=trN(q*vec3(92.,67.,57.)+.21*wall)*(1.-smoothstep(.002,.012,px));
    float grain=trN(q*vec3(229.,197.,375.)+.53*shear)*(1.-smoothstep(.0007,.003,px));
    float cut=split+.088*shear+.039*grain;
    float stress=smoothstep(-.37,.63,.34*twist+wall+.32*stripe+.19);
${elevated('landforms')&&elevated('relief')?`    if(uKind==6.)stress=0.;
`:``}    // Extension creates transverse fractures roughly perpendicular to
    // flow. Crevasses terminate at snow bridges and widen over steep breaks.
    float broken=0.;
    if(uEarth>.5){
      float strain=smoothstep(.062,.46,length(macro));
      float crossBand=trField(vec2(lane*4.1,arc*3.8)+uSeed);
      float buckle=trField(vec2(lane*15.,(fall-advance)*11.));
      float phase=(fall-advance)*29.+1.31*crossBand+.71*folds+.18*twist+.03*grain+.53*buckle+.143*wall;
      float row=floor(phase+.5);
      float seg=trField(vec2(lane*27.1+.65*twist,row+91.))+.34*shear;
      cut=2.*(phase-row)+.042*shear+.26*seg;
      float activeIce=clamp(.14+.74*strain+.35*stria+.18*twist,0.,1.)*(1.-.98*debris);
      stress=(.34+.66*stress)*activeIce*smoothstep(-.20,.54,seg)*(1.-smoothstep(.0013,.005,px));
      broken=detail*activeIce*(1.-smoothstep(.001,.009,px));
      float fracture=trField(vec2(lane*82.+.77*wall,(fall-advance)*133.+.59*shear+.69*buckle));
      float shards=abs(fracture+.23*shear);
      float taper=1.-smoothstep(.025,.15,shards);
      firn*=1.+broken*(.18*fracture+.095*grain-.28*taper);
      macro+=contact*broken*(crossFlow*(.38*fracture+.14*shear)+bend*(.34*grain-.18*taper));
    }
    float width=.042+.082*stress;
    float lip=1.-smoothstep(.0,width*2.8+13.*px,abs(cut));
    slit=detail*stress*(1.-smoothstep(width*.23,width+12.*px,abs(cut)));
    vec3 blue=mix(vec3(.028,.173,.253),vec3(.188,.542,.664),.5+.5*wall);
    firn=mix(firn,blue,(uEarth>.5?.41:.65)*stress*lip*detail);
    firn=mix(firn,blue*.19,slit);
    float ridge=detail*stress*lip*(1.-slit)*smoothstep(-width,width,cut);
    firn+=ridge*vec3(.18,.24,.26);
    firn*=1.+detail*(.056*shear+.036*grain);
    macro+=detail*contact*(bend*(.135*wall+.081*grain)+crossFlow*(.087*shear+.048*grain));
    macro+=contact*bend*(detail*stress*lip*cut/(.08+abs(cut))*.61);

    // Shallow supraglacial pools only form on warm, gently sloping ice.
    if(uKind==1.&&uIceZone.y> -6.&&uAir>0.){
      float warm=smoothstep(-6.,1.,uIceZone.y);
      float pond=smoothstep(.39,.65,stria-.31*folds+.17*wall);
      melt=warm*pond*(1.-smoothstep(.06,.37,length(macro)))*detail;
      float ripple=sin(arc*446.+wall*.74-uTime*2.6)*(1.-smoothstep(.002,.006,px));
      firn=mix(firn,vec3(.019,.287,.415)*(1.+ripple*.13),melt);
      puddle=max(puddle,contact*melt);
    }
  }
  ice=max(ice,contact*(1.-.54*debris));
  albedo=mix(albedo,firn,contact*.9);
  micro*=1.-.57*contact;
  rough=mix(rough,.18+.18*snow+.23*debris-.09*melt,contact);
#endif
}
`

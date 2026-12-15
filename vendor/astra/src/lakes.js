// Geometry and water levels come from trWatershed. The outlet's elevation
// drop divided by channel length gives the bed grade at each point. Cross-
// stream velocity, suspended sediment and breaking foam are approximations.
// https://www.usgs.gov/educational-resources/find-feature-meander
// https://www.nps.gov/articles/glacialtillandglacialflour.htm
// https://www.weather.gov/media/aly/Hydrology/ice_types.pdf

// An optical flow speed in m/s. The imposed lake current is weaker than the
// channel current, with hydraulic radius of order one metre and a rough bed.
export function reachFlow(along,drop,bankMetres,outside=0) {
 const sat=t=>Math.max(0,Math.min(1,t))
 const fade=x=>{let t=sat(x);return t*t*(3-2*t)}
 const t=sat((along-1.21)/11.97)
 const grade=Math.max(drop,0)*6*t*(1-t)/11.97
 const channel=fade((along-.69)/.61)*(1-fade((along-13.49)/.54))
 const free=fade(-bankMetres/38)
 const river=.42+Math.min(6.4,30*Math.sqrt(grade))
 const speed=(.17+(river-.17)*channel)*(.38+.62*free)*(1+.17*outside)
 return {grade,speed,channel}
}

export const lakesGLSL=/*glsl*/`
// Two overlapping time windows bound distortion at shear lines. Stable
// boulder clusters stay put while ribbons of bubbles flow over them.
float lakeDrift(vec2 coord,vec2 velocity,float t) {
  float a=fract(t/8.),b=fract(a+.5);
  float weight=1.-abs(2.*a-1.);
  float first=trField(coord-(8.*a-4.)*velocity);
  float second=trField(coord-(8.*b-4.)*velocity+vec2(97.,41.));
  return mix(second,first,weight);
}

// Use the packed bubble spectrum from the wave renderer at two scales.
// Blend phase windows so a shear gradient never stretches a sheet into
// an infinite stripe. The atlas has 128 texels per metre before scaling.
vec3 lakeFoam(vec2 p,vec2 velocity,float t,float pixels) {
  float a=fract(t*.54),b=fract(a+.5);
  float weight=smoothstep(0.,1.,1.-abs(2.*a-1.));
  vec2 m=p-velocity*((a-.5)/.54);
  vec2 n=p-velocity*((b-.5)/.54);
  float lod=clamp(log2(max(1.,pixels*112.)),0.,12.);
  vec3 ribbon=textureLod(uSeaDetail,m/32.,lod).rgb;
  vec3 second=textureLod(uSeaDetail,n.yx/32.+vec2(.62,.34),lod).grb;
  return mix(second,ribbon,weight);
}

vec3 lakeWater(vec3 surface,vec4 reach,float bank,float ice,float pixel,float nv,float mu,
               vec3 direct,vec3 ambient,vec3 travel) {
#ifdef ASTRA_ORBIT
  return surface;
#else
  float px=pixel*uRadius*1000.;
  if(px>230.||reach.w<=0.)return surface;
  float metres=trRelief()*uRadius*1000.;
  float u=reach.x,v=reach.y,phi=reach.z;
  float t=clamp((u-1.21)/11.97,0.,1.);
  float grade=reach.w*6.*t*(1.-t)/11.97;
  float channel=smoothstep(.69,1.30,u)*(1.-smoothstep(13.49,14.03,u));
  float distanceIn=max(0.,-bank*metres);
  float openWater=smoothstep(0.,38.,distanceIn);
  vec3 waves=sin(vec3(1.31,3.16,6.94)*u+vec3(phi,.64*phi,0.));
  float centre=dot(waves,vec3(.27,.133,.047))+.019*sin(12.*u+phi);
  float curvature=dot(waves,vec3(.23,.44,.33));
  // Water accelerates around the outside of bends. Suspended material
  // collects along the inner margin, where the flow is slower.
  float outer=clamp((v-centre)*28.,-1.,1.)*curvature*channel;
  float speed=mix(.17,.42+min(6.4,30.*sqrt(grade)),channel)*
              (.38+.62*openWater)*(1.+.17*outer);
  vec2 p=vec2(u,v-centre*channel)*metres;
  vec2 q=vec2(u,v)*metres;
  vec2 lane=mix(vec2(.91,.405),vec2(1.,0.),channel);
  float rock=trField(q*.0091+phi);
  float eddy=trField(p*.0028+rock*.26);
  float silt=trField(p*vec2(.001,.005)-uTime*.0016*lane+.42*eddy);
  vec2 shift=p+vec2(1.85*eddy,.72*rock+.94*eddy);
  vec2 current=lane*speed;
  float streak=lakeDrift(shift*vec2(.029,.126),current*vec2(.029,.126),uTime);
  float mid=1.-smoothstep(1.4,7.,px);
  float streaks=.48*mid*streak;
  float bar=(1.-smoothstep(6.,165.,distanceIn))*(.74-.39*outer);
  float fan=exp(-abs(u-13.73)*1.95)*(1.-smoothstep(.01,.28,abs(v-centre+.048*eddy)));
  float runoff=clamp(.36*bar+.53*fan+.25*uRegion.z+.21*silt+.15*eddy+.12*streaks,0.,1.);
  float pigment=fract(phi*.717+uSeed*.0068);
  vec3 mineral=mix(vec3(.011,.187,.194),vec3(.006,.093,.149),pigment);
  vec3 sediment=mix(vec3(.175,.117,.045),vec3(.138,.292,.27),clamp(.85*uRegion.x+.22*pigment,0.,1.));
  vec3 source=ambient+direct*max(0.,mu);
  float body=smoothstep(.055,.73,nv);
  vec3 plume=mix(mineral,sediment,runoff)*source*(.89+.12*rock+.27*streaks);
  vec3 water=mix(surface,plume,.48*body);

  // Transverse hydraulic jumps form over rough reaches and standing
  // shelves. Keep basin-scale coordinates only for the bed envelope.
  // World direction has a 0.4 m ULP on Pelara; all smaller details use
  // the same double precision rebase and ray offset as the wave normals.
  float rough=smoothstep(.003,.023,grade);
  float cold=smoothstep(.45,.89,max(ice,uRegion.x));
  float width=cold*(38.-24.*rough)*(1.+.46*rock);
  if(mid>0.&&(channel*rough>.025||cold>.005)){
    trUp=normalize(trCamera);
    vec2 ground=trOffset(travel)*uRadius*1000.+uAnchor.zw;
    // Derivative of the three nested meanders aligns advection with
    // the local tangent instead of the straight source-to-outlet line.
    int i=clamp(int(floor(.5+(phi-fract(uSeed*.0625)*6.)/3.508)),0,5);
    vec3 axis=uDownstream[i].xyz;
    vec3 across=cross(uBasins[i].xyz,axis);
    vec3 cosines=cos(vec3(1.31,3.16,6.94)*u+vec3(phi,.64*phi,0.));
    float rate=dot(cosines,vec3(.3537,.42028,.32618))+.228*cos(12.*u+phi);
    vec2 tangent=trOffset(normalize(axis+across*rate));
    vec2 velocity=tangent*(.82*speed);
    float swirl=trField(ground*.096+vec2(eddy,.71*rock));
    vec2 bend=vec2(-tangent.y,tangent.x);
    vec2 deform=vec2(.72*swirl,.52*eddy+.35*swirl);
    float pocket=trField(ground*.224+deform);
    velocity+=bend*(.29*swirl+.17*pocket);
    float roll=lakeDrift(ground*.416+.61*deform,.416*velocity,uTime);
    float wave=trField(ground*.64+vec2(.64*roll,.33*pocket)+.17*sin(uTime*2.17));
    vec2 twist=bend*(.185*roll+.061*wave)+tangent*(.153*pocket);
    float nearView=1.-smoothstep(.11,.84,px);
    vec3 detail=lakeFoam(ground+twist,velocity,uTime,px)-vec3(.5,.5,.42);
    float striation=detail.z+.44*detail.x-.13*detail.y;
    // Irregular sheets, with turbulent inclusions cut from the white
    // cores. Narrow ribbons and a field of detached spray run ahead.
    float fall=.57*pocket+.33*swirl+.18*rock+.12*streak;
    float lips=abs(wave+.39*roll+.27*fall-.22);
    float breaking=1.-smoothstep(.014,.128+.54*min(.4,px),lips);
    float pool=smoothstep(.02,.63,fall+.21*wave+.14*roll);
    float lace=1.-smoothstep(.018,.19,abs(.45*roll+.33*pocket+.47*striation-.17));
    float hole=smoothstep(-.09,.27,striation+.11*roll);
    float wash=smoothstep(.24,.64,.52*roll+.26*wave+.63*striation+.28*fall);
    float spray=smoothstep(.31,.51,striation+.1*pocket)*nearView;
    float edgeBreak=breaking*(.32+.68*hole)*smoothstep(-.27,.38,fall);
    float sheet=pool*(.13+.68*hole+.29*lace)+.54*edgeBreak;
    float dissolved=.025+.1*pool;
    float coverage=mix(dissolved,sheet+.58*wash+.52*spray,nearView);
    float foam=clamp(coverage*rough*channel*(.54+.46*openWater)*(.93+.17*outer),0.,1.);
    vec3 aerated=source*vec3(.79,.936,.97)*(.89+.26*striation+.13*wave);
    water*=1.-.17*rough*channel*pool*nearView;
    water=mix(water,aerated,foam*mid);
    // Fractured shore ice only grows in the coldest shallows. It
    // restricts advection, allowing the faster channel to stay open.
    if(cold>.005&&distanceIn<95.){
      float fracture=trField(ground*.16+vec2(rock,eddy))+.14*wave;
      float margin=width*(1.+.24*fracture+.081*striation);
      float rim=1.-smoothstep(margin,margin+1.14+px,distanceIn);
      float frazil=(1.-smoothstep(4.,76.,distanceIn))*smoothstep(.34,.61,
        .37*roll+.24*swirl+.13*silt+.43*striation);
      vec3 crust=mix(vec3(.23,.47,.55),vec3(.84,.91,.97),smoothstep(-.65,.9,rock+.53*fracture+.43*detail.y));
      water=mix(water,crust*source,min(1.,rim+.79*frazil)*cold*mid);
    }
  }
  return mix(surface,water,1.-smoothstep(39.,230.,px));
#endif
}
`

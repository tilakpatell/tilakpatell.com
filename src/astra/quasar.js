// Finite-distance Schwarzschild transfer. The radiation model is illustrative
// and time compressed. One local unit equals rs / .0769800359 in kilometres.
// https://arxiv.org/abs/1906.00873
// https://science.nasa.gov/svs/black-hole-accretion-disk-visualization/
// https://science.nasa.gov/universe/black-holes/anatomy/
export const schwarzschildScale=.0769800359
export const criticalImpact=1.5*Math.sqrt(3)*schwarzschildScale
export const iscoRadius=3*schwarzschildScale
export const quasarGLSL = /* glsl */ `
const float qsRS=${schwarzschildScale};
const float qsCritical=${criticalImpact};
const float qsISCO=${iscoRadius};
const float qsPI=3.14159265;
uniform float uPower;
uniform mat3 uSpace;
bool qsDark(){return uHole==3.;}
bool qsJet(){return uHole==2.||uHole==5.;}
float qsGaussian(float x){return exp(-x*x);}
vec2 qsRotate(vec2 p,float a){
  float c=cos(a),s=sin(a);
  return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}
vec3 qsBackground(vec3 direction,vec3 base,float footprint) {
  // On-screen rays use the current moving star field. Beyond the viewport
  // continue with the all-sky survey in the host disk frame. The reflection
  // in Z converts the central body's camera convention back to inertial XYZ.
  vec3 v=transpose(uView)*direction;
  vec2 coord=.5+.5*(v.xy/(max(v.z,.0001)*uScale)+vec2(uShift,0.));
  float border=max(abs(coord.x-.5),abs(coord.y-.5));
  float outside=max(1.-step(.001,v.z),smoothstep(.447,.5,border));
  vec3 sky=vec3(0.);
  if(outside<1.){
   sky=textureLod(uSky,coord,0.).rgb;
   // Filter unresolved caustics without spreading a sharp foreground star.
   float blur=smoothstep(1.6,5.8,footprint/uPx);
   if(!qsDark()&&uHole>.5)blur=max(blur,.95);
   if(blur>0.){
    vec2 s=.71/vec2(textureSize(uSky,0));
    vec3 spread=textureLod(uSky,coord+s,0.).rgb+textureLod(uSky,coord-s,0.).rgb
     +textureLod(uSky,coord+vec2(-s.x,s.y),0.).rgb+textureLod(uSky,coord+vec2(s.x,-s.y),0.).rgb;
    sky=mix(sky,.25*spread,.82*blur);
   }
  }
  if(outside>0.){
   vec3 q=uSpace*(direction*vec3(1.,1.,-1.));
   vec2 uv=1.-globeUV(q.xzy);
   float lod=clamp(log2(max(.1,footprint*1304.)),0.,6.);
   vec3 mapSky=textureLod(uMap,uv,lod).rgb;
   sky=mix(sky,vec3(.005,.007,.011)+uPower*mapSky*.31,outside);
  }
  return pow(max(sky,vec3(0.)),vec3(2.2))*.48+sky*.009;
}
// Distant stars in the nuclear region use a full-sphere field. The escaping
// ray may turn through more than pi, so a screen-space lookup alone misses
// the higher-order images. Densities and colors here are artistic estimates.
vec3 qsCuspStars(vec2 uv,float frequency,float px,float density){
  vec2 node=uv*frequency;
  uvec2 c=uvec2(ivec2(floor(node)));
  uint seed=c.x*13933069u+c.y*6536527u;
  uvec4 key=seed^uvec4(3167u,188923u,613651u,113411u);
  key=(key^(key>>16u))*0x7feb352du;
  key=(key^(key>>15u))*0x846ca68bu;
  vec4 h=vec4(key^(key>>16u))*(1./4294967295.);
  if(h.z>density)return vec3(0.);
  vec2 q=fract(node)-.5;
  vec2 off=q+(h.xy-.5)*.81;
  // Integrate the pixel footprint of a small source. Suppress subpixel
  // caustic flicker where the ray direction diverges at the shadow edge.
  float size=max(.015,frequency*.00035);
  float sigma2=size*size+.29*px*px*frequency*frequency;
  float psf=dot(off,off)/sigma2;
  float star=exp(-.68*psf)+.041*exp(-.061*psf);
  star*=size*size/sigma2;
  star*=1.-smoothstep(.4,.5,max(abs(q.x),abs(q.y)));
  float lum=h.w*h.w;lum=lum*lum*lum;
  vec3 hue=mix(vec3(1.,.49,.21),vec3(.54,.78,1.),smoothstep(.19,.73,fract(h.x*33.28+h.y*7.9)));
  return star*(.029+.69*lum*lum)*hue;
}
vec3 qsNucleus(vec3 q,float footprint) {
  if(uHole>2.5){
   q=uSpace*(q*vec3(1.,1.,-1.));
   q=q.xzy;
   q.xz=qsRotate(q.xz,mod(uSeed,628.)*.01);
  }
  vec3 axis=normalize(vec3(.113,1.,-.424));
  float lat=dot(q,axis);
  float st=trN(q*4.);
  float mid=trN(q*14.+vec3(st*.89));
  float high=trN(q*38.+mid*.9);
  float fil=trN(q*123.+high*1.2);
  float knots=trN(q*384.+high*1.6);
  float bulge=exp(-abs(lat+.075*st)*5.);
  float volume=.64*mid+.49*high+.27*fil+.21*knots;
  float veil=exp(-abs(lat-.053*mid+.134*st-.016*fil)*16.);
  vec3 dust=exp(-vec3(1.5,2.4,3.)*veil*max(0.,1.+volume));
  float cluster=exp(-5.42*(1.+dot(q,normalize(vec3(.8,.12,.38)))));
  vec3 redGiant=vec3(.016,.010,.008)*(bulge+.97*cluster)*exp(1.21*volume);
  vec3 stars=vec3(.0019,.0024,.0052)*(.63+.37*mid);
  vec2 uv=q.yz*inversesqrt(1.+abs(q.x));
  uv.x+=q.x<0.?4.:0.;
  float density=.18+.31*bulge+.18*cluster;
  float scale=min(.013,footprint)*.74;
  if(scale<.008){
   stars+=qsCuspStars(uv,79.,scale,.49*density);
   stars+=qsCuspStars(uv.yx+7.2,192.,scale,density)*.38;
   if(uQuality>.38)stars+=qsCuspStars(uv+13.1,394.,scale,.83*density)*.14;
  }
  vec3 galactic=(redGiant+stars)*dust;
  vec3 elliptical=vec3(.006,.0042,.0031)*(.35+.4*cluster)+stars*.56;
  if(qsDark())return (mix(vec3(1.,.71,.43),vec3(.46,.7,1.),smoothstep(-.36,.31,lat+mid*.25))*redGiant+stars*1.74)*dust*uPower;
  return (qsJet()?elliptical:galactic)*(.65*uPower);
}
vec3 qsLensedSky(vec3 escaped,vec3 base,float impact,float dist,float tang) {
  // Approximate the ray bundle with two angular scales. Radial divergence
  // grows as impact approaches the unstable photon orbit. The full emitted
  // texture remains in object space, even for directions behind the camera.
  float shear=qsRS*dist/(max(qsCritical,impact)*max(.0004,impact-qsCritical));
  float footprint=uPx*min(21.,1.+.64*shear);
  vec3 sky=qsBackground(escaped,base,footprint);
  if(dist>=43.)return sky;
  float cover=(1.-smoothstep(10.,43.,dist))*(uHole<.5?.28:1.);
  // The local accretion disk sets the exposure at an active nucleus.
  // Compress the diffuse bulge in the far field while preserving the
  // resolved nuclear stellar cusp. Dark lenses have no such light source.
  if(!qsDark()&&uHole>.5)sky*=mix(1.,.013,cover);
  return sky+cover*qsNucleus(escaped,footprint);
}
vec4 qsMatter(vec3 dir,float r,vec3 axis,float shift,float seed,float incidence,float order,float px){
  if(r<.87*qsISCO||r>1.51) return vec4(0.);
  vec3 X=normalize(cross(axis,vec3(0.,0.,1.)));
  vec3 Y=cross(axis,X);
  vec2 ring=vec2(dot(dir,X),dot(dir,Y));
  float lr=log(r);
  // In a static Schwarzschild chart, orbital frequency scales as r^-1.5.
  // The local time unit is compressed for viewing. A half-turn near the
  // photon orbit delays successive disk images by pi * b_critical / c.
  float refRate=uHole==1.?.236:uHole==2.?.072:uHole==4.?.39:uHole==5.?.215:.28;
  float clockTime=refRate*uTime-.676*order;
  float shear=pow(.323/max(qsISCO,r),1.5);
  float flow=seed-clockTime*.61;
  float winding=lr*3.8+.13*sin(3.2*lr+flow*.56);
  // Blend two staggered parcels before the shear can wind a single
  // texture into arbitrarily thin lines on long visits.
  float phase=fract(clockTime*.147);
  float ageA=6.803*(phase-.5),ageB=6.803*(fract(phase+.5)-.5);
  float blend=.5-.5*cos(phase*6.2831853);
  vec2 orbit=qsRotate(ring,flow+winding-ageA*(shear-.61));
  vec2 other=qsRotate(ring,flow+winding-ageB*(shear-.61)+1.64);
  float footprint=px*(1.+order*5.)/(r*max(.08,incidence));
  float aa=1.-smoothstep(.002,.035,footprint);
  vec3 p=vec3(orbit*4.9,lr*17.6+seed);
  vec3 p2=vec3(other*4.9,lr*17.6+seed+7.4);
  float cell=mix(trN(p2*.49),trN(p*.49),blend);
  vec3 curl=vec3(.10*flow,.3,cell*.66);
  float ribbon=mix(trN(p2+curl),trN(p+curl),blend);
  p.z+=cell*.88+ribbon*.32;
  p2.z+=cell*.88+ribbon*.32;
  float strand=mix(trN(p2*2.13),trN(p*2.13),blend);
  float grain=mix(trN(p2*4.39+strand*.23),trN(p*4.39+strand*.23),blend);
  float turbulence=cell*.84+ribbon*.93+strand*(.14+.59*aa)+grain*aa*.48;
  if(uQuality>.36) turbulence+=mix(trN(p2*8.4+grain*.28),trN(p*8.4+grain*.28),blend)*aa*.30;
  float filaments=sin(lr*114.+ribbon*1.9+strand*.84+cell*4.7);
  float wisp=exp(clamp(turbulence-.20,-2.8,1.37))*(1.+aa*aa*.31*filaments);
  // The inner plunge is tenuous, the bright disk starts at the ISCO.
  float inn=.046*smoothstep(.87*qsISCO,qsISCO,r)+.954*smoothstep(qsISCO,1.27*qsISCO,r);
  float cold=1.-smoothstep(.73,1.41,r+.17*cell);
  float radial=pow(.342/r,2.41)*inn*cold;
  // Compact, orbiting hot sectors. Their azimuth follows the angular
  // momentum used in the redshift calculation, including higher images.
  float hotA=dot(qsRotate(ring,1.71*seed-clockTime*1.19+.17*ribbon),vec2(1.,0.));
  float hotB=dot(qsRotate(ring,seed-clockTime*.59+.16*cell),vec2(0.,1.));
  float hot=exp(-12.*(1.-hotA))*qsGaussian((r-.288-.008*cell)/.036)
           +.63*exp(-23.*(1.-hotB))*qsGaussian((r-.461-.019*ribbon)/.048);
  wisp*=1.+hot*(1.+.41*cos(clockTime*2.1+seed));
  float velocity=sqrt(.5*qsRS/(r-qsRS));
  float doppler=clamp(sqrt((1.-qsRS/r)*(1.-velocity*velocity))/(1.-shift*velocity),.32,1.66);
  float heat=clamp(pow(.344/r,.98)*(.75+.49*(doppler-.77)+.094*turbulence+.115*hot),.02,1.12);
  vec3 color=mix(vec3(1.,.044,.011),vec3(1.,.36,.116),smoothstep(.14,.54,heat));
  color=mix(color,vec3(1.,.821,.526),smoothstep(.5,.92,heat));
  color=mix(color,vec3(.60,.815,1.),smoothstep(.83,1.11,heat));
  float energy=radial*pow(doppler,3.2)*(.059+1.07*wisp);
  energy*=1.05+.29/(.29+incidence);
  vec3 emission=color*energy;
  float opacity=inn*cold*clamp(.956+.086*wisp,.25,.996);
  if(uHole==1.||qsJet()){
    if(uHole==1.){
      // Radiatively inefficient torus, redder at the dimming outer edge.
      float edgeIn=smoothstep(.94*qsISCO,1.17*qsISCO,r);
      float edgeOut=1.-smoothstep(.38,.97,r+.08*cell);
      float body=pow(.29/r,2.84)*edgeIn*edgeOut;
      float heatBand=clamp((.31/r)*(.69+.16*turbulence+.68*(doppler-.8)),.02,1.);
      vec3 ember=mix(vec3(1.,.032,.007),vec3(1.,.116,.024),smoothstep(.08,.57,heatBand));
      ember=mix(ember,vec3(1.,.51,.134),smoothstep(.53,1.,heatBand));
      float bound=pow(doppler,4.11)*body;
      emission=ember*bound*(.44+.42*wisp)*.68;
      opacity=edgeIn*edgeOut*clamp(.68+.26*wisp,.28,.94);
    }else{
      // Thin hot flow and relativistically brightened approaching limb.
      float blue=smoothstep(.8,1.16,doppler)*smoothstep(.42,.91,heat);
      vec3 red=mix(vec3(1.,.072,.015),vec3(1.,.56,.21),smoothstep(.18,.84,heat));
      vec3 glow=mix(red,vec3(.27,.62,1.),blue);
      emission=.84*glow*energy*(.53+1.8*blue)*pow(doppler,1.21);
      opacity*=.93;
    }
  }
  // Thin luminous veil above dense channels. The folded, delayed
  // underside is attenuated by every intervening disk intersection.
  float arc=qsGaussian((r-.345+.02*ribbon)/.179)*inn;
  emission+=mix(vec3(1.,.24,.081),vec3(.37,.70,1.),smoothstep(.62,1.03,heat))*
    .034*arc*(.8+hot)*pow(doppler,2.)*(.76+.4*cell);
  return vec4(emission,opacity);
}
// In the photon's orbital plane x = impact / radius. Integrate x'' + x
// = (3M / impact) x^2 by a fourth order Runge-Kutta step in polar angle.
vec2 qsStep(vec2 state,float k,float h){
  float x=state.x,v=state.y;
  float a1=x*(k*x-1.);
  float x2=x+.5*h*v,v2=v+.5*h*a1;
  float a2=x2*(k*x2-1.);
  float x3=x+.5*h*v2,v3=v+.5*h*a2;
  float a3=x3*(k*x3-1.);
  float x4=x+h*v3,v4=v+h*a3;
  float a4=x4*(k*x4-1.);
  return state+(h/6.)*vec2(v+2.*(v2+v3)+v4,a1+2.*(a2+a3)+a4);
}
vec3 quasar(vec3 ro,vec3 rd,vec3 background) {
  float seed=mod(abs(uSeed),197.)*.349;
  vec3 axis=normalize(vec3(.13+.055*sin(seed),1.,-.039+.041*cos(seed)));
  if(uHole==1.)axis=normalize(vec3(.415,1.,.241));
  if(uHole==2.)axis=normalize(vec3(.073,1.,-.254));
  if(uHole>2.5)axis=normalize(vec3(.127*sin(seed),1.,.18*cos(seed)));
  float dist=length(ro);
  if(dist<=qsRS) return vec3(0.);
  vec3 e0=ro/dist;
  float mu=dot(rd,e0);
  vec3 side=rd-mu*e0;
  float tang=length(side);
  vec3 e1=side/max(1.e-7,tang);
  float impact=max(.00001,tang*dist*inversesqrt(max(.0001,1.-qsRS/dist)));
  // Outward rays still bend a little. Use the finite-observer weak-field
  // form on those rays, and keep the Einstein annulus as we fly away.
  if(impact>2.12||(mu>=0.&&dist>1.51)){
    float tilt=qsRS*(1.-mu)/impact*(1.+1.55*qsRS/max(2.12,impact));
    vec3 deflected=normalize(rd+tilt*(mu*e1-tang*e0));
    float farField=1.-smoothstep(.05,.7,tilt/uPx);
    if(farField>=1.&&dist>43.)return background;
    return qsLensedSky(normalize(mix(deflected,rd,farField)),background,mu<0.?impact:dist,dist,tang);
  }
  float y0=dot(e0,axis),y1=dot(e1,axis);
  float inc=length(vec2(y0,y1));
  float angularMomentum=-dot(axis,cross(e0,e1));
  float crossAngle=mod(atan(-y0,y1+1.e-8)+qsPI,qsPI);
  vec3 light=vec3(0.);
  float transmission=1.,foreground=1.;
  float px=max(.00018,uPx*dist);
  float escapeAngle=0.;
  bool captured=mu<0.&&impact<qsCritical;
  vec2 state=vec2(impact/dist,-mu);
  float k=1.5*qsRS/impact;
  float h=mix(.213,.133,uQuality),angle=0.;
  float order=0.;
  bool exited=false;
  for(int i=0;i<uLoops.z;i++){
    vec2 next=qsStep(state,k,h);
    if(!qsDark()&&crossAngle<=angle+h){
      float offset=max(0.,crossAngle-angle);
      float x=qsStep(state,k,offset).x;
      if(x>0.){
        float r=impact/x;
        vec3 radial=e0*cos(crossAngle)+e1*sin(crossAngle);
        float f=x*sqrt(max(0.,1.-qsRS/r));
        float compression=1.+2.2*smoothstep(1.67,2.85,crossAngle);
        vec4 disk=qsMatter(radial,r,axis,f*angularMomentum,seed,min(1.,f*inc),order,px*compression);
        light+=disk.rgb*transmission;
        transmission*=1.-disk.a;
        if(order==0.) foreground=mix(transmission,1.,smoothstep(1.25,1.71,crossAngle));
      }
      order+=1.;
      crossAngle+=qsPI;
    }
    if(next.x<=0.){
      escapeAngle=angle+h*state.x/(state.x-next.x);
      exited=true;
      break;
    }
    if(next.x>impact/qsRS || transmission<.013) break;
    state=next;
    angle+=h;
  }
  if(exited && !captured) {
    vec3 escaped=e0*cos(escapeAngle)+e1*sin(escapeAngle);
    light+=qsLensedSky(escaped,background,impact,dist,tang)*transmission;
  }
  if(mu>=0.||qsDark()) return light;
  float edge=impact-qsCritical;
  float d=abs(edge);
  float visible=smoothstep(-.012,.002,edge);
  float beam=clamp(1.+.86*angularMomentum,.18,2.);
  float line=max(.00165,px*.91);
  float narrow=qsGaussian(edge/line)*.0037/line;
  float bloom=exp(-d*80.)*.236+exp(-d*18.)*.04;
  vec3 hue=mix(vec3(1.,.3,.059),vec3(.81,.91,1.),smoothstep(-.3,1.,angularMomentum));
  if(uHole==1.||qsJet()){
   if(uHole==1.){
    hue=mix(vec3(1.,.081,.013),vec3(1.,.366,.073),smoothstep(-.14,1.,angularMomentum));
    bloom*=.72;
    narrow*=.69;
   }else hue=mix(vec3(1.,.24,.026),vec3(.45,.71,1.),smoothstep(-.17,1.,angularMomentum));
  }
  light+=hue*beam*(narrow*.99+bloom)*foreground;
  float plane=impact*abs(y1);
  vec3 haze=mix(vec3(1.,.21,.048),vec3(.89,.55,.29),smoothstep(-.7,.85,angularMomentum));
  float arc=abs(y1);
  float halo=exp(-abs(impact-.321)*15.)*(.125+.12*arc)*(.12+.88*foreground);
  if(uHole==1.){
    float width=.052+.021*abs(y1);
    float cloud=qsGaussian((impact-.232)/width)*visible;
    float furrow=trN(e1*5.+vec3(seed,.12*uTime,1.))*.47+trN(e1*17.+impact*41.)*.29;
    vec3 plasma=mix(vec3(1.,.072,.015),vec3(1.,.21,.043),smoothstep(-.8,.69,angularMomentum));
    light+=plasma*beam*cloud*(.26+.51*beam)*(.52+.28*furrow);
    light+=plasma*beam*exp(-abs(impact-.29)*12.)*.098*visible;
  }else {
    if(qsJet())haze=mix(vec3(1.,.17,.046),vec3(.29,.52,1.),smoothstep(.1,.8,angularMomentum));
    light+=haze*visible*beam*(halo+.138*exp(-plane*7.8-impact*3.1)+.025*exp(-impact*2.74));
  }
  vec3 tangent=ro-dot(ro,rd)*rd;
  float z=dot(axis,tangent);
  float lineAxis=length(cross(rd,axis));
  float transverse=dot(tangent,cross(rd,axis))/max(.001,lineAxis);
  float rho=abs(transverse);
  float alt=abs(z)/max(.1,lineAxis*lineAxis);
  float cone=.026+.049*alt;
  float jets=visible*smoothstep(.38,.76,alt)*exp(-alt*.91)*smoothstep(.07,.71,lineAxis)*(1.-smoothstep(1.47,2.1,impact));
  if(jets>.00001 && rho<cone*5.){
    float knot=trN(vec3(alt*8.-uTime*1.62,rho*49.,seed));
    float streak=trN(vec3(alt*14.-uTime*2.,rho*93.,seed+16.));
    jets*=(1.+.71*knot+.24*streak);
    jets*=.10*qsGaussian(rho/cone)+.012*qsGaussian(rho/(cone*2.4));
    if(qsJet()){
      // Retarded arrival time stretches the knots on the approaching side.
      // A faster axial spine is wrapped in a cooler limb-brightened sheath.
      float approach=-dot(axis,rd)*sign(z);
      float arrival=max(.16,1.-.84*approach);
      float travel=alt*arrival;
      float cycle=travel*12.-uTime*(uHole==2.?1.32:2.38)+seed;
      float wave=.87+.21*streak+.13*sin(cycle);
      float stream=qsGaussian((rho-cone*.53*wave)/(.16*cone+px*.59));
      float spine=qsGaussian((transverse-.21*cone*sin(.73*cycle))/(.23*cone+px*.59));
      float knots=.55+.46*qsGaussian(5.*(alt-.77))+.28*qsGaussian(8.*(alt-1.34))
         +.67*pow(.5+.5*cos(cycle),7.);
      float beaming=clamp(pow(arrival,-2.35),.12,6.);
      vec3 plasma=vec3(.22,.46,1.)*(2.4+4.8*stream)+vec3(.59,.86,1.)*(1.+2.1*spine);
      light+=plasma*jets*beaming*knots*mix(.21,1.,foreground);
    }else if(uHole>.5)light+=vec3(.72,.41,.211)*jets*.12;
    else light+=vec3(.25,.53,1.)*jets;
  }
  return light;
}
`

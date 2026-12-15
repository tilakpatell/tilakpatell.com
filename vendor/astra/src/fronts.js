// Body-fixed storm tracks feed the same density field used for direct
// viewing, the cloud shadow on the terrain, and the in-cloud light march.
// Structure: https://www.noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-structure
export const frontsGLSL=/* glsl */`
uniform vec4 uStormTracks[3]; // unit centre xyz and outer angular radius
uniform vec4 uStormShape[3]; // radius of peak wind, m/s, sign, phase
uniform vec4 uWeatherPhase;
uniform vec3 uSurfaceWind;
uniform vec3 uStormPower;
uniform float uWeatherClock;

vec2 applyFronts(vec3 n, vec2 weather, float lod) {
  // The polar front and tropical convergence mirror weatherAt(), even
  // outside the lifetime or influence of a named circulation.
  if(uWeatherPhase.z>=0. && abs(n.y)<.965){
    float a=atan(n.z,n.x+1.e-7),b=asin(n.y);
    float drift=uWeatherPhase.x;
    float phi=5.*a-.94*drift+uWeatherPhase.y+sign(b)*1.61;
    float dist=(abs(b)-uWeatherPhase.w-.155*sin(phi)-.037*sin(3.*phi+.32*drift))/.084;
    float front=exp(-dist*dist)*(.66+.34*sin(phi-.79));
    float d=(b-.092*sin(2.*a+.16*drift))/.106;
    float plume=exp(-d*d)*uWeatherPhase.z*(.63+.37*sin(4.*a+.58*drift));
    weather=mix(weather,max(weather,vec2(.83,.75)),.65*front);
    weather=mix(weather,max(weather,vec2(.68,.85)),.47*plume);
  }
  // Cheap broad phase for every sample. Only evaluate the closest
  // cyclone's texture and spiral, even where two outer bands touch.
  if(max(max(uStormTracks[0].w,uStormTracks[1].w),uStormTracks[2].w)<=0.)return weather;
  vec3 d0=n-uStormTracks[0].xyz,d1=n-uStormTracks[1].xyz,d2=n-uStormTracks[2].xyz;
  vec3 radius=vec3(uStormTracks[0].w,uStormTracks[1].w,uStormTracks[2].w);
  vec3 distances=vec3(dot(d0,d0),dot(d1,d1),dot(d2,d2));
  if(all(greaterThanEqual(distances,radius*radius*1.2544)))return weather;
  vec3 r2=distances/max(radius*radius,vec3(1.e-12));
  int index=r2.y<r2.x?1:0;
  if(r2.z<r2[index])index=2;
  vec4 track=uStormTracks[index];
  float power=uStormPower[index];
  if(power<=0.||track.w<=0.)return weather;

  // Use the chord and a local tangent basis so that the international
  // date line does not split a storm. Reverse the spin across the equator.
  vec3 c=track.xyz;
  vec4 shape=uStormShape[index];
  vec3 ex=normalize(vec3(-c.z,0.,c.x));
  vec3 ny=cross(ex,c);
  vec2 xy=vec2(dot(n,ex),dot(n,ny)*shape.z)/track.w;
  float r=sqrt(r2[index]);
  // A logarithmic spiral in the frame of the rotating pattern. A
  // Cartesian implementation avoids angular seams and atan at the eye.
  float a=3.35*log(.078+r)-shape.w;
  vec2 cs=vec2(cos(a),sin(a));
  vec2 p=mat2(cs,vec2(-cs.y,cs.x))*xy;
  vec2 v=p/max(r,.00001);
  float seed=fract(.00173*uSeed+float(index)*.347);
  float pixel=max(0.,exp2(lod)-1.)/(116.*track.w);
  vec2 waves=airNoise(vec3(p*vec2(.64,1.37),seed+.0018*uWeatherClock));
  vec2 shred=airNoise(vec3(p*vec2(2.4,5.2)+.046*waves,seed-.0039*uWeatherClock));
  shred*=1.-smoothstep(.009,.046,pixel);
  float turbulence=.66*waves.x+.39*waves.y+.36*shred.x+.22*shred.y;

  // An unequal pair of feeder bands with broken secondary filaments and
  // subsiding, drier slots in between. Wet lobes spread as they rise.
  float crossBand=v.y+.37*turbulence+.17*waves.y;
  float primary=smoothstep(.12,.91,v.x)*(1.-smoothstep(.09,.78,abs(crossBand)));
  float secondary=smoothstep(.18,.74,-v.x)*(1.-smoothstep(.08,.72,abs(crossBand-.26)));
  float feather=1.-smoothstep(.02,.24,abs(crossBand+.72+.19*shred.x));
  float torn=r+.21*turbulence+.12*v.y+.067*shred.y;
  float tail=sin(8.*crossBand-4.*r+1.12*waves.x+seed*4.);
  float band=max(.97*primary,.72*secondary)+.52*feather+.21*tail;
  float canopy=1.-smoothstep(.159,.49,mix(r,torn,smoothstep(.052,.47,r)));
  float arm=band*(1.-smoothstep(.59,1.12,torn));
  float vigor=clamp(.49*canopy+.53*arm+.19*waves.x,0.,1.);
  float eyeR=r*(1.+.21*waves.x+.061*v.y+.16*shred.x+.088*sin(4.*v.y+2.*v.x)+.045*tail);
  float wall=1.-smoothstep(.12*shape.x,.79*shape.x,abs(eyeR-shape.x));
  float eye=1.-smoothstep(.36*shape.x-.18*pixel,.80*shape.x+.24*pixel,eyeR);
  float violence=smoothstep(22.,72.,shape.y);
  float ragged=(.4*turbulence+.17*shred.y)*mix(.48,1.,smoothstep(.08,.4,r));
  float cover=.254+.59*vigor+ragged+.162*canopy+.205*wall;
  float convection=.15+.62*vigor+.34*turbulence+.095*canopy+(.19+.29*violence)*wall;
  vec2 developed=mix(vec2(cover,convection),vec2(.087,.053),eye);
  // Preserve ordinary weather outside the storm. Weak systems have a
  // broad, broken core before a clear central eye forms.
  float edge=1.-smoothstep(.58,1.12,r+.056*turbulence*(1.-smoothstep(.8,1.08,r)));
  float maturity=smoothstep(.07,.84,power);
  float gaps=1.-smoothstep(.0,.39,vigor);
  return mix(weather,developed,edge*maturity*(1.-.34*gaps));
}
`

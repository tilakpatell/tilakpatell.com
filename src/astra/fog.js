// Fog and mist on the ground, as a layer in the air's march (behind the
// switch 'clouds').
//
// The air's own aerosol is 1.28 km deep: nothing in it lies on the ground.
// Fog does: droplets (or ice crystals in deep cold) in the lowest tens of
// metres of damp, still air that has cooled through the night, thinning
// upward, lying in banks, gone by mid-morning unless the air is saturated.
// It is a medium like the cloud: it hides by a measured extinction and is lit
// by what reaches it, the sun through whatever cloud stands that way (so the
// gaps between clouds are shafts in it), the light a deep layer passes on
// (cloudlight.js) and the sky.
//
// The layer thins with height as e^(-z), z the height over its base in
// depths, and is whole below its base. The march takes a step's share of it
// in closed form (fogMean: the mean of that profile between the step's two
// ends), so a layer thinner than a step is never missed or doubled, from the
// ground or from above; only its banks are sampled.
//
// The numbers. Visibility is 3.912 over the extinction (Koschmieder, 2%
// contrast). By the meteorological definitions fog is visibility under 1 km
// (over 3.9 per km) and mist 1 to 5 km; a dense radiation fog is 100 to 200 m
// (20 to 40 per km) and 10 to 200 m deep, and forms with wind under about
// 3 m/s; over 7 m/s it is mixed away.
//
// Its light. The sun's light scattered once is marched with the droplets'
// phase; the light scattered more than once is a two-stream solution for the
// layer (fogDiffuse below), so a deep fog over snow is as bright as a white
// ground under the same sun and sky and one over dark ground is greyer, by
// the fog's depth over the point, its whole depth and the ground's albedo,
// not by a guess.
//
// The banks. cover is the share of the ground under a bank: the edge is that
// quantile of the noise the banks are drawn from (FOG.lumps, measured from
// the air's noise texture and held to it by the test), so cover 1 is fog
// everywhere and 0 none.
//
// One uniform carries the place's fog, uFog:
//   x  extinction at the base, per scale height of the air (0: none)
//   y  the base, in scale heights over the datum (the ground about the eye)
//   z  one over the layer's depth, in scale heights
//   w  the banks' edge in the noise: fogEdge(cover)
// A host with a forecast gives the frame { fog: { perKm, depth (m), cover,
// base (km over the datum, where it knows the valley's floor) } };
// without one Astra's own climate fills it (fogOf below).
const {min,max,pow,exp}=Math
const sat=x=>min(1,max(0,x))
const ease=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
export const FOG=Object.freeze({
  thin:.5,dense:20,        // extinction per km as the amount goes 0 to 1: visibility 7.8 km down to 196 m
  shallow:40,deep:200,     // the layer's depth, m
  calm:2.5,mixed:7,        // wind, m/s: fog forms under the first and is gone by the second
  damp:[.55,.85],          // the climate's humidity fog begins and is full at
  frost:[-8,-25],          // degrees C: ice fog begins and is full at, in air half as damp
  day:[.12,.5],            // the sun's height (sine) fog begins to burn off at and is gone by
  stays:.15,               // the share that outlasts the morning in saturated air
  least:.05,               // an amount under this is no fog
  reach:[40,90],           // km: the place's own fog holds to the first and is gone by the second
  // The droplets' asymmetry: 0.85 for fog and cloud droplets of 5 to 20 um in
  // visible light (Mie theory; Hess, Koepke and Schult 1998, OPAC, its fog and
  // stratus types). The two-stream takes its forward peak, g squared of the
  // light, as unscattered (Joseph, Wiscombe and Weinman 1976, delta-Eddington).
  g:.85,
  peak:.96,                // the peak's own width as a phase, for the glow round a sun seen through fog
  lowSun:.03,              // the sun's least cosine the two-stream takes (its column is long enough below)
  ground:[.17,.8],         // the ground's albedo: grass and soil, fresh snow
  // The banks' noise (air.js airNoise's red), its quantiles at 0, 0.1 .. 1:
  // the edge at cover c is the (1 - c) quantile.
  lumps:[-.5,-.3205,-.2352,-.1719,-.1166,-.0643,-.011,.0458,.1129,.2057,.5],
  soft:.1,                 // the bank's edge: half its width, in the noise's units
  wisp:.115,               // the wisps' most, in the same units (air.js airNoise is -0.5..0.5)
})
// How much fog the place has, 0..1: damp, still air, by the hour.
export function fogAmount({humidity=0,wind=0,temp=15,sun=1}={}){
  const damp=max(ease(FOG.damp[0],FOG.damp[1],humidity),.6*ease(FOG.frost[0],FOG.frost[1],temp)*ease(.25,.5,humidity))
  const still=1-ease(FOG.calm,FOG.mixed,wind)
  const cool=1-ease(FOG.day[0],FOG.day[1],sun)
  return sat(damp*still*(FOG.stays+(1-FOG.stays)*cool))
}
export const fogPerKm=amount=>amount<FOG.least?0:FOG.thin*pow(FOG.dense/FOG.thin,sat(amount))
export const fogDepth=amount=>FOG.shallow+(FOG.deep-FOG.shallow)*sat(amount)
export const fogVisibility=amount=>{const k=fogPerKm(amount);return k>0?3.912/k:Infinity}
// The mean of the profile between heights a and b over the base, in depths:
// 1 below the base, e^(-z) above. F(z) = z below 0 and 1 - e^(-z) above is
// its integral; the mean is (F(b) - F(a)) / (b - a), and the profile itself
// where the two ends are level.
const whole=z=>z<0?z:1-exp(-z)
export const fogProfile=z=>z<0?1:exp(-z)
export function fogMean(a,b){return Math.abs(b-a)<1e-4?fogProfile(.5*(a+b)):(whole(b)-whole(a))/(b-a)}
// The banks' edge in the noise for a share of the ground under them. Past
// the table's ends it moves out by the edge's width and the wisps', so cover
// 1 leaves no gap and cover 0 no bank.
export function fogEdge(cover){
  const c=sat(cover),x=(1-c)*10,i=min(9,Math.floor(x)),L=FOG.lumps
  const q=L[i]+(L[i+1]-L[i])*(x-i)
  return q+(FOG.soft+FOG.wisp+.005)*((1-ease(0,.1,c))-ease(.9,1,c))
}
// The light the fog has scattered more than once, at a point under `depth` of
// it (optical depth, the fog's own column overhead) in a layer `total` deep
// over ground of `albedo`, the sun's cosine `mu`. A layer of droplets
// absorbs nothing, so in the two-stream (Eddington's coefficients,
// gamma1 = gamma2 = 3/4 (1 - g'), Meador and Weaver 1980; delta-scaled) the
// net flux is held: the diffuse flux net down, N, and the sum up and down, S,
// are closed forms in the optical depth t:
//   N(t) = N0 + Q mu (1 - e^(-t/mu))
//   S(t) = S0 - 2 gamma (N0 t + Q mu (t - mu (1 - e^(-t/mu)))) + (g4 - g3) Q mu (1 - e^(-t/mu))
// with the sky's flux D down at the top and the ground giving back albedo x
// all that reaches it, which fixes the flux up at the top U. Returns S at the
// point for a sun of normal flux 1 and for a sky of flux 1, [sun, sky]: the
// mean radiance there is (sun x S_sun + sky x S_sky) / 2 in the march's units
// (air.js: a white Lambertian at noon is 1; airSkyLight is the sky's flux / pi).
export function fogDiffuse(total,depth,mu,albedo,g=FOG.g){
  const f=g*g,gs=g/(1+g),s=1-f
  const T=s*max(0,total),t=min(s*max(0,depth),T),m=max(mu,FOG.lowSun),A=sat(albedo)
  const gam=.75*(1-gs),g3=(2-3*gs*m)/4,g4=1-g3
  const ET=exp(-T/m),E=exp(-t/m)
  const K=m*(1-ET),M=-2*gam*m*(T-m*(1-ET))+(g4-g3)*K,den=2+2*gam*T*(1-A)
  const Uq=(A*(M+K+2*m*ET)-M+K)/den,Ud=(A*(2-2*gam*T)+2*gam*T)/den
  const Sq=Uq-2*gam*(-Uq*t+m*(t-m*(1-E)))+(g4-g3)*m*(1-E)
  const Sd=1+Ud-2*gam*(1-Ud)*t
  return [Sq,Sd]
}
// Astra's own fog where no host gives one: a world with air and water, the
// climate's humidity, wind and temperature, the sun's height at the place.
export function fogOf(o,climate,sun=1,weight=1){
  if(!o||!(o.air>0)||o.k!==1||!climate)return {perKm:0,depth:FOG.shallow,cover:0}
  const amount=fogAmount({humidity:climate.humidity||0,wind:climate.wind||0,temp:climate.temp??15,sun})*sat(weight)
  return {perKm:fogPerKm(amount),depth:fogDepth(amount),cover:.35+.65*amount}
}
// The frame's uniform. scaleKm: the air's scale height in km; base: the
// ground about the eye, km over the datum.
export function fogUniform(v,o,climate,weight,scaleKm,baseKm,into){
  const sun=v&&v.day!=null?(v.day-.5)/1.4:1
  const own=fogOf(o,climate,sun,weight),f=v&&v.fog
  const perKm=f&&f.perKm>=0?f.perKm:own.perKm,depth=f&&f.depth>0?f.depth:own.depth,cover=f&&f.cover>=0?sat(f.cover):own.cover
  const on=v&&v.clouds===false||!(scaleKm>0)?0:perKm
  const base=f&&Number.isFinite(f.base)?f.base:baseKm
  return into.set(on*scaleKm,base/max(scaleKm,1e-9),scaleKm*1000/max(1,depth),fogEdge(cover))
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
export const fogGLSL=/* glsl */`
// Fog on the ground (fog.js): extinction at the base, the base, one over the depth, the banks' edge.
uniform vec4 uFog;
float fogWhole(float z){return z<0.?z:1.-exp(-z);}
// The mean of the layer's profile between two heights over the base, in depths.
float fogMean(float a,float b){
  return abs(b-a)<1.e-4?(a+b<0.?1.:exp(-.5*(a+b))):(fogWhole(b)-fogWhole(a))/(b-a);
}
// The banks at a point, 0..1: lumps of ten kilometres and more with wisps a
// kilometre or two across on them, drifting with the weather, the place's own
// fog round the camera. stepKm: the march's step there; wisps finer than the
// step would be noise, so they fade as it lengthens.
float fogBank(vec3 p,float stepKm){
  vec3 n=normalize(p);
  float here=1.-smoothstep(${f(FOG.reach[0])},${f(FOG.reach[1])},distance(n,normalize(uEye))*uRadius);
  if(here<=0.) return 0.;
  float a=uCirrus.y*uSkyTime*.0000003;
  vec3 q=vec3(n.x*cos(a)-n.z*sin(a),n.y,n.z*cos(a)+n.x*sin(a));
  if(uMapped<.5) q+=fract(vec3(.017,.029,.011)*uSeed);
  vec2 big=airNoise(q*(uRadius/50.));
  float lump=big.x;
  float fine=1.-smoothstep(.3,1.2,stepKm);
  if(fine>0.) lump+=${f(2*FOG.wisp)}*fine*airNoise(q*(uRadius/12.)+.3*big.x).x;
  return here*smoothstep(uFog.w-${f(FOG.soft)},uFog.w+${f(FOG.soft)},lump);
}
// fogDiffuse (fog.js): S at the point for a sun and a sky of flux 1.
vec2 fogDiffuse(float total,float depth,float mu,float albedo){
  const float s=${f(1-FOG.g*FOG.g)},gs=${f(FOG.g/(1+FOG.g))};
  float T=s*max(0.,total),t=min(s*max(0.,depth),T),m=max(mu,${f(FOG.lowSun)});
  float gam=.75*(1.-gs),g3=(2.-3.*gs*m)*.25,g4=1.-g3;
  float ET=exp(-T/m),E=exp(-t/m);
  float K=m*(1.-ET),M=-2.*gam*m*(T-m*(1.-ET))+(g4-g3)*K,den=2.+2.*gam*T*(1.-albedo);
  float Uq=(albedo*(M+K+2.*m*ET)-M+K)/den,Ud=(albedo*(2.-2.*gam*T)+2.*gam*T)/den;
  return vec2(Uq-2.*gam*(-Uq*t+m*(t-m*(1.-E)))+(g4-g3)*m*(1.-E),1.+Ud-2.*gam*(1.-Ud)*t);
}
`

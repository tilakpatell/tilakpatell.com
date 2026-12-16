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
// One uniform carries the place's fog, uFog:
//   x  extinction at the base, per scale height of the air (0: none)
//   y  the base, in scale heights over the datum (the ground about the eye)
//   z  one over the layer's depth, in scale heights
//   w  how much of the ground the banks cover, 0..1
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
  return into.set(on*scaleKm,base/max(scaleKm,1e-9),scaleKm*1000/max(1,depth),cover)
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
export const fogGLSL=/* glsl */`
// Fog on the ground (fog.js): extinction at the base, the base, one over the depth, the banks' cover.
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
  float lump=2.2*big.x;
  float fine=1.-smoothstep(.3,1.2,stepKm);
  if(fine>0.) lump+=.5*fine*airNoise(q*(uRadius/12.)+.3*big.x).x;
  float edge=mix(.5,-.9,uFog.w);
  return here*smoothstep(edge,edge+.5,lump);
}
`

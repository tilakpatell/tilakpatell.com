// What falls, as a volume in the air's march (behind the switch 'clouds').
//
// Rain and snow are not drawn on the lens: they are a medium under the cloud
// that the march goes through like the cloud itself. They hide what is behind
// them by a measured extinction, and they are lit by what reaches them: the
// sun where the cloud overhead lets it through, the grey light a deep cloud
// passes on (cloudlight.js), the sky, and nothing where none of those arrive.
// So a shower is a grey curtain under its cloud, bright where the sun gets
// under it, and a snow squall closes the view to a few hundred metres.
//
// The numbers are the forecast's (src/lib/space/weatherPhysics.js; the test
// holds the two together): rain 0.25 R^0.63 per km (Atlas 1953's form: 7.6
// mm/h leaves about 4.4 km), snow 4.7 S^0.8 per km of melted water (2.5 mm/h
// leaves a quarter mile). Rain falls at about 7 m/s and snow at 1.2, so the
// wind leans snow six times as far.
//
// One uniform carries the place's weather, uPrecip:
//   x  the rate at the camera's place, mm an hour of water
//   y  the share of it that is snow, 0..1
//   z  the rate under a full storm cell far from the place (0: nothing falls on this world)
//   w  the snow share far from the place
// A host with a forecast gives the frame { precip: { rate, snow, far, farSnow } }
// (mm an hour and shares; precipFrame makes it from forecastAt's result);
// without one Astra's own climate fills it by the forecast's own rule
// (precipOf below). The wind is uSurfaceWind, as the sea and the fronts read it.
const {min,max,pow}=Math
const sat=x=>min(1,max(0,x))
export const PRECIP=Object.freeze({
  rainA:.25,rainB:.63,snowA:4.7,snowB:.8, // extinction per km from mm an hour
  rainFall:7,snowFall:1.2,                 // fall speeds, m/s
  rains:.8,drizzle:.3,steady:7,            // the forecast's rule: Astra's potential rains above .8, from .3 mm an hour to 7.3
  far:14,                                  // mm an hour under a full storm cell on a wet world
  reach:[18,45],                           // km: the place's own rate holds to the first, the chart's storms rule past the second
})
export const rainPerKm=mm=>mm>0?PRECIP.rainA*pow(mm,PRECIP.rainB):0
export const snowPerKm=mm=>mm>0?PRECIP.snowA*pow(mm,PRECIP.snowB):0
// How far one sees through what falls, km (Koschmieder, 2% contrast).
export const precipVisibility=(mm,snow=0)=>{const k=rainPerKm(mm*(1-snow))+snowPerKm(mm*snow);return k>0?3.912/k:Infinity}
// The share that is snow by the air's temperature at the ground: all snow at
// freezing and below, none from 2.5 degrees up, sleet between.
export const snowShare=celsius=>{const t=sat((2.5-celsius)/2.5);return t*t*(3-2*t)}
// Astra's own weather where no host gives a forecast: the forecast's own
// rule for its climate (src/lib/space/forecast.js: the precipitation is a
// potential, and the top fifth of it rains, from drizzle to a front's steady
// 7 mm an hour), its temperature as the phase, and whether anything falls on
// this world at all (a wet world's storms).
export function precipOf(o,climate,weight=1){
  const wet=!!o&&o.k===1&&!!o.air
  const p=climate?sat(climate.precipitation||0):0
  const t=sat((p-PRECIP.rains)/(1-PRECIP.rains)),ramp=t*t*(3-2*t)
  const snow=climate?snowShare(climate.temp??15):0
  const cold=wet&&(o.temp??288)<262?1:snow
  return {rate:p>PRECIP.rains?(PRECIP.drizzle+PRECIP.steady*ramp*ramp)*weight:0,snow,far:wet?PRECIP.far:0,farSnow:cold}
}
// A forecast's weather (forecastAt's result) as the frame's precip: its rate,
// and the share of it that falls frozen (snow, and half of sleet). What the
// forecast does not say (the far cells) is left to Astra.
export function precipFrame(forecast){
  const p=forecast&&forecast.precip
  if(!p||!(p.rate>0))return {rate:0,snow:0}
  const frozen=(p.snow||0)+.5*(p.sleet||0),all=(p.rain||0)+(p.freezing||0)+(p.snow||0)+(p.sleet||0)+(p.hail||0)
  return {rate:p.rate,snow:all>0?sat(frozen/all):0}
}
// The frame's uniform from a host's forecast or from Astra's own climate.
export function precipUniform(v,o,climate,weight,into){
  const own=precipOf(o,climate,weight),f=v&&v.precip
  const rate=f&&f.rate>=0?f.rate:own.rate,snow=f&&f.snow>=0?sat(f.snow):own.snow
  const far=f&&f.far>=0?f.far:own.far,farSnow=f&&f.farSnow>=0?sat(f.farSnow):own.farSnow
  return into.set(v&&v.clouds===false?0:rate,snow,v&&v.clouds===false?0:far,farSnow)
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
export const precipGLSL=/* glsl */`
// What falls (precip.js): the place's rate and snow share, the far cells' rate and snow share.
uniform vec4 uPrecip;
// Extinction per km from mm an hour of water: x rain, y snow.
vec2 precipPerKm(float rate,float snow){
  float r=rate*(1.-snow),s=rate*snow;
  return vec2(r>0.?${f(PRECIP.rainA)}*pow(r,${f(PRECIP.rainB)}):0.,s>0.?${f(PRECIP.snowA)}*pow(s,${f(PRECIP.snowB)}):0.);
}
// The fall at a point under the cloud: xy the extinction per scale height of
// rain and of snow, z the cloud's base there. The place's own rate holds
// round the camera, under its cloud (a fifth of it in the gaps: drizzle
// drifts); past it the chart's storm cells rain. A shower hangs in
// curtains a few hundred metres across, leaned by the wind.
vec3 precipAt(vec3 p,float h,float footprint){
  if(uPrecip.x+uPrecip.z<=0.||h>.2) return vec3(0.);
  vec3 n=normalize(p);
  vec2 w=airWeather(n,max(0.,log2(1.+footprint*116.)));
  float km=distance(n,normalize(uEye))*uRadius;
  float here=1.-smoothstep(${f(PRECIP.reach[0])},${f(PRECIP.reach[1])},km);
  float cell=smoothstep(.55,.9,w.x)*smoothstep(.3,.75,w.y);
  float rate=mix(uPrecip.z*cell,uPrecip.x*(.2+.8*smoothstep(.25,.55,w.x)),here);
  if(rate<=.02) return vec3(0.);
  float snow=mix(uPrecip.w,uPrecip.y,here);
  float base=.116-.045*uRegion.z-.017*uRegion.w;
  float under=1.-smoothstep(base-.012,base+.04,h);
  if(under<=0.) return vec3(0.);
  // Curtains: the same streak all the way down its own slanted line.
  float lean=length(uSurfaceWind)/mix(${f(PRECIP.rainFall)},${f(PRECIP.snowFall)},snow);
  vec3 wind=uSurfaceWind-n*dot(uSurfaceWind,n);
  float speed=length(wind);
  vec3 q=n+(speed>1.e-4?wind/speed:vec3(0.))*(min(lean,3.)*max(0.,base-h)*airH());
  float a=uCirrus.y*uSkyTime*.000001884956;
  q=vec3(q.x*cos(a)-q.z*sin(a),q.y,q.z*cos(a)+q.x*sin(a));
  float fine=1.-smoothstep(.00004,.0004,footprint);
  float streak=1.+fine*(1.9*airNoise(q*420.).x+1.1*airNoise(q*1730.).y);
  return vec3(precipPerKm(rate*max(0.,streak),snow)*(under*uRadius*airH()),base);
}
`

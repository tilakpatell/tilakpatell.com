// The ground over time: how wet it is, what stands in its hollows and what snow lies on it, from the weather
// of the hours before. Pure, and the same for every visitor: the host folds the forecast's hours (deterministic
// from the world's address and the clock) through groundStep, and the frame reads groundLook.
//
// Four stores of water, in millimetres over the ground:
//  water  the film that makes a surface look wet; full at FILM
//  pool   what stands in the hollows past the film; full at POOL, past which it runs off
//  swe    the snow lying, as the water it would melt to
// and what left them: soaked (into the soil, or run off) and evaporated, so that every millimetre that fell
// is accounted for (the test holds the sum).
//
// The rules, each a textbook one:
//  - Evaporation from wet ground is Penman's (1948) combination: the share Δ/(Δ+γ) of the net radiation, at
//    the latent heat of vapour, plus the share γ/(Δ+γ) of the air's drying power, f(u) (es − ea), with
//    Penman's wind function f(u) = 0.26 (1 + 0.54 u) mm a day a hPa. Δ is the slope of the saturation
//    vapour pressure (Tetens' es = 0.6108 exp(17.27 T / (T + 237.3)) kPa), γ = 0.066 kPa/°C.
//  - Sunlight on the ground is clear-sky 910 sin h − 30 W/m² dimmed by cloud by Kasten and Czeplak (1980),
//    1 − 0.75 C^3.4; a wet ground keeps 0.7 of it as net radiation.
//  - Snow melts by the degree-hour (4 mm a °C a day, mid-range of the 3 to 8 measured for seasonal snow)
//    and by the sunlight it absorbs once near freezing, at the latent heat of fusion, half of it lost again
//    to the night sky and the pack's cold; fresh snow reflects 0.85 and old snow 0.55 (the US Army Corps of
//    Engineers' snow hydrology, 1956), its freshness falling with an e-folding time of two days and coming
//    back with a centimetre of new snow.
//  - The film soaks in slowly (a wet soil holds its surface wet), a pool faster.
const {exp,min,max}=Math

export const GROUND=Object.freeze({
  film:1,          // mm of water at which a surface looks fully wet
  pool:5,          // mm that the hollows hold (depression storage, 0.5 to 7.5 on fields and roads)
  filmSoak:.05,    // mm an hour the film loses into a wet soil
  poolSoak:.8,     // mm an hour a pool loses into the soil
  hide:10,         // mm of snow water (about 10 cm of snow) over which the ground is hidden as 1 − 1/e
  ddf:4/24,        // mm an hour of melt for each °C over freezing
  sunMelt:.5,      // the share of the sunlight snow absorbs that goes to melting it
  freshDays:2,     // e-folding time of new snow's freshness, days
  refresh:1,       // mm of new snow water (a centimetre of snow) that brings freshness back by 1 − 1/e
  substep:.25,     // hours: a step of any length is taken in steps of this
  vapour:2.45e6,   // J/kg, latent heat of vaporisation
  fusion:3.34e5,   // J/kg, latent heat of fusion
  gamma:.066,      // kPa/°C, the psychrometric constant
})

const saturation=t=>.6108*exp(17.27*t/(t+237.3))
const slopeOf=t=>4098*saturation(t)/((t+237.3)**2)
// Sunlight reaching the ground, W/m²: clear sky by the sun's height, dimmed by the cloud.
const sunlight=h=>h.sun>0?max(0,910*h.sun-30)*(1-.75*(h.cloud||0)**3.4):0

export const groundStart=()=>({water:0,pool:0,swe:0,age:1e4,soaked:0,evaporated:0,hours:0})

// The evaporation from wet ground in an hour of this weather, mm an hour.
export function groundEvaporation(h){
  const t=h.temp,es=saturation(t),d=slopeOf(t),G=GROUND.gamma
  const radiative=d/(d+G)*.7*sunlight(h)*3600/GROUND.vapour
  const drying=G/(d+G)*.108*(1+.54*max(0,h.wind||0))*es*(1-min(1,max(0,h.humid??.6)))
  return max(0,radiative+drying)
}

// The snow melted in an hour of this weather from a pack in state s, mm an hour of water (before the pack runs out).
export function groundMelt(s,h){
  if(!(s.swe>0))return 0
  const degree=GROUND.ddf*max(0,h.temp)
  const albedo=.55+.3*exp(-s.age/(24*GROUND.freshDays))
  const sun=h.temp>-1?GROUND.sunMelt*sunlight(h)*(1-albedo)*3600/GROUND.fusion:0
  return degree+sun
}

function substep(s,h,dt){
  let {water,pool,swe,age,soaked,evaporated}=s
  // what was there soaks into the soil, and evaporates where no snow covers the ground
  const a=min(water,GROUND.filmSoak*dt),b=min(pool,GROUND.poolSoak*dt)
  water-=a;pool-=b;soaked+=a+b
  const open=exp(-swe/GROUND.hide),e=groundEvaporation(h)*dt*open
  const c=min(water,e),p=min(pool,e)
  water-=c;pool-=p;evaporated+=c+p
  // what falls frozen lies, and refreshes the pack's surface
  const fall=max(0,h.snow||0)*dt
  swe+=fall
  age=(age+dt)*exp(-fall/GROUND.refresh)
  // the pack melts; its water and the rain reach the ground through it, the film first, then the hollows
  const melt=min(swe,groundMelt({swe,age},h)*dt)
  swe-=melt
  water+=max(0,h.rain||0)*dt+melt
  if(water>GROUND.film){pool+=water-GROUND.film;water=GROUND.film}
  if(pool>GROUND.pool){soaked+=pool-GROUND.pool;pool=GROUND.pool}
  return {water,pool,swe,age,soaked,evaporated,hours:s.hours+dt}
}

// The ground after dt hours of the weather h, from the state s (never changed: a new state is returned).
export function groundStep(s,h,dt=1){
  let t=s
  for(let left=dt;left>1e-9;left-=GROUND.substep)t=substep(t,h,min(GROUND.substep,left))
  return t
}

// The ground after a list of hours, oldest first, from dry bare ground.
export function groundOf(hours,start=groundStart()){
  let s=start
  for(const h of hours)s=groundStep(s,h,1)
  return s
}

// What the drawing reads, every value a share from 0 to 1:
//  wet     the film: how far the ground's open surface looks wet (where it shows through any snow)
//  puddle  how full the hollows are (where they show)
//  snow    how much of the ground the snow hides
//  fresh   how new the snow's surface is (1 just fallen, toward 0 after days)
export function groundLook(s){
  const share=x=>min(1,max(0,x))
  return {wet:share(s.water/GROUND.film),puddle:share(s.pool/GROUND.pool),snow:share(1-exp(-s.swe/GROUND.hide)),fresh:share(exp(-s.age/(24*GROUND.freshDays)))}
}

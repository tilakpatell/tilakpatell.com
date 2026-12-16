// How wet the ground is, with a memory, for the 'weather' switch: rain wets it
// over minutes and it dries over tens of minutes, faster in sun and wind,
// hardly at all when it is freezing. Astra's ground reads it as `uSoak` (its
// darker, smoother, shining wet: cover.js and shader.js, unchanged); before,
// the ground was as wet as this instant's rain and dried in 45 s.
//
// The rates, roughly from wet-surface drying (a paved or bare surface sheds a
// heavy shower's film in 15 to 60 minutes of open weather, sooner in sun and
// wind; a millimetre of rain wets a dry surface through in a few minutes):
//   wetting: dW/dt = rain × (1 − W) / WET.wet           (rain 0…1, the climate's share of its heaviest)
//   drying:  dW/dt = −W × (1 + WET.sun·sun + wind/WET.wind) / WET.dry, × WET.frozen below freezing
//
//   WET: the constants (s, m/s)
//   stepWetness(w, dt, rain, { sun 0…1, wind m/s, temp °C }) → the new wetness 0…1

export const WET=Object.freeze({wet:150,dry:2400,sun:1.5,wind:6,frozen:.08})

export function stepWetness(w,dt,rain,{sun=0,wind=0,temp=10}={}){
 if(!(dt>0))return w
 const r=Math.max(0,Math.min(1,rain))
 const wetting=r/WET.wet
 const drying=(1+WET.sun*Math.max(0,Math.min(1,sun))+Math.max(0,wind)/WET.wind)/WET.dry*(temp>0?1:WET.frozen)
 // (dW/dt = wetting·(1 − W) − drying·W, solved exactly over the step: a long frame never overshoots)
 const k=wetting+drying
 const target=wetting/k
 return target+(w-target)*Math.exp(-k*dt)
}

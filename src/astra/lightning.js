// Lightning as it comes in a real storm, for the 'weather' switch: flashes at
// random moments at the storm's rate (a Poisson process, the same for everyone
// at the same second: each second of the clock is hashed with the world's
// seed), each a flash of two to five return strokes 40 to 120 ms apart that
// flicker and fade (Rakov and Uman, "Lightning: Physics and Effects": a
// median of three or four strokes, 60 ms between them), instead of one
// pulse every 19.3 s. What it lights is unchanged: render.js hands `flash`
// to the ground, the cloud, the trees and the rocks as before, and `thunder`
// keeps its meaning for the sound (seconds since the flash, plus 1.37, so the
// thunder is heard about three seconds after: a kilometre away).
//
//   lightningRate(precip, temp) → flashes a minute: none under 0.55 of the climate's
//     precipitation or below freezing (thundersnow is rare), six in the heaviest warm rain
//   lightningAt(t, seed, rate) → { flash 0…1, thunder (s, or -1 when none within LOOK) }
//   LIGHTNING: { look, offset, strokes }

export const LIGHTNING=Object.freeze({look:19,offset:1.37,strokes:[2,5]})

const sat=x=>Math.max(0,Math.min(1,x))
// a hash of an integer second and the seed, 0..1 (the same on every machine)
function hash(n,seed,k){
 let h=Math.imul((n|0)^Math.imul(seed|0,0x9e3779b1),0x85ebca6b)^Math.imul(k+1,0xc2b2ae35)
 h^=h>>>13;h=Math.imul(h,0x27d4eb2f);h^=h>>>16
 return (h>>>0)/4294967296
}

export function lightningRate(precip,temp){
 if(!(temp>0))return 0
 const k=sat((precip-.55)/.35)
 return 6*k*k
}

// the flash's light t seconds after its first stroke: each stroke a sharp rise and a fast fall
function flashShape(dt,n,seed){
 let light=0,at=0
 for(let s=0;s<n;s++){
  if(s)at+=.04+.08*hash(n*31+s,seed,7)
  const d=dt-at
  if(d>=0)light=Math.max(light,(s?.55+.45*hash(s,seed,11):1)*Math.exp(-d/.045))
 }
 return light
}

export function lightningAt(t,seed,rate){
 if(!(rate>0))return {flash:0,thunder:-1}
 const p=Math.min(.9,rate/60),now=Math.floor(t)
 for(let s=now;s>now-LIGHTNING.look;s--){
  if(hash(s,seed,1)>=p)continue
  const start=s+hash(s,seed,2)
  if(start>t)continue
  const n=LIGHTNING.strokes[0]+Math.floor(hash(s,seed,3)*(LIGHTNING.strokes[1]-LIGHTNING.strokes[0]+1))
  const dt=t-start
  const brightness=.45+.55*hash(s,seed,4)
  return {flash:sat(brightness*flashShape(dt,n,s^seed)),thunder:dt+LIGHTNING.offset}
 }
 return {flash:0,thunder:-1}
}

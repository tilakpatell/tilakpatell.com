// The catalogue and the flight map share one ephemeris, independent of the
// renderer. Vectors are equatorial J2000 in Astra's Y-up frame (X, Z, -Y).
import { GeoMoon } from './astronomy.js'
import { elements } from './elements.js'

export const AU = 149597870.7, rad = Math.PI / 180
export const DAY = 86400000, J2000 = Date.UTC(2000, 0, 1, 12)
export const moonShare = 0.0121505856 // Moon's share of Earth-Moon mass
const { cos, sin, sqrt } = Math

export const base=[
 // name, mean radius km, gravity, orbit days, rotation days, obliquity, kind, asset, atmospheric height, optical depths, cloudiness
 ['Sun',695700,274,0,25.38,7.25,7,'sun',0,null,0],
 ['Mercury',2439.4,3.7,87.969,58.646,.034,0,'mercury'],
 ['Venus',6051.8,8.87,224.701,-243.025,2.64,5,'venus_atmosphere',.025,[.26,.175,.09],.29],
 ['Earth',6371,9.81,365.256,.99726968,23.44,1,'earth',.015,[.052,.122,.296],.56],
 ['Mars',3389.5,3.71,686.98,1.025957,25.19,2,'mars',.024,[.063,.031,.016],0],
 ['Jupiter',69911,24.79,4332.59,.41354,3.13,3,'jupiter',.006,[.032,.053,.074],0],
 ['Saturn',58232,10.44,10759.22,.44401,26.73,3,'saturn',.009,[.03,.041,.058],0],
 ['Uranus',25362,8.69,30688.5,-.71833,82.23,4,'uranus',.014,[.036,.105,.129],0],
 ['Neptune',24622,11.15,60182,.67125,28.32,4,'neptune',.012,[.044,.101,.234],0],
 ['Moon',1737.4,1.62,27.32166,27.32166,6.68,0,'moon'],
]

export const tilt0=23.43928*rad
function ecliptic(x,y,z){return [x,y*sin(tilt0)+z*cos(tilt0),z*sin(tilt0)-y*cos(tilt0)]}
function ellipse(a,e,I,L,peri,node,phase){
 let m=phase??(L-peri)*rad%(Math.PI*2),E=m
 for(let i=0;i<6;i++)E-=(E-e*sin(E)-m)/(1-e*cos(E))
 let x=a*(cos(E)-e),y=a*sqrt(1-e*e)*sin(E),w=(peri-node)*rad,o=node*rad
 let u=x*cos(w)-y*sin(w),v=x*sin(w)+y*cos(w)
 return ecliptic(cos(o)*u-sin(o)*v*cos(I*rad),sin(o)*u+cos(o)*v*cos(I*rad),v*sin(I*rad))
}

// Kilometres from the Sun, except the Moon (from Earth). JPL's Earth
// elements describe the Earth-Moon barycentre. Subtract moonShare of the
// lunar vector for Earth's centre. Optional phase in radians replaces mean
// anomaly for planets or advances the Moon from its actual phase.
export function orbitKm(i, days, phase) {
  if (i === 0) return [0, 0, 0]
  if (i === 9) {
    const mv = GeoMoon(days + (phase == null ? 0 : phase * base[9][3] / (Math.PI * 2)))
    return [mv.x * AU, mv.z * AU, -mv.y * AU]
  }
  const el = elements[i - 1]
  const x = el.slice(0, 6).map((a, j) => a + el[j + 6] * days / 36525)
  x[0] *= AU
  return ellipse(...x, phase)
}

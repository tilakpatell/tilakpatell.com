// City ground: how the land is prepared where a city stands. Behind the
// switch 'citygrade' (defined off; the Astra coordinator turns ground
// switches on). The city's buildings are the Cities lane's
// (src/astra/city/); the ground they stand on is this.
//
// What it reads: the natural ground (metres above the datum, a function of
// a direction, with the rivers already cut) and the city's district at a
// direction, `district(direction) → { id, built, kind, centre,
// plateSlopeMax, on, depth }` (src/astra/city/ground.js's districtOf), and
// whether the direction is on a river's floor (`bank` under 1, as the
// drainage and streams cuts give it).
//
// What it does, by cause:
// - A built district is graded to a plate: a plane through the ground at
//   its centre, tilted the way the land falls there. Where the land is no
//   steeper than the district's plateSlopeMax, the plate leans with it.
//   Where it is steeper, the plate becomes terraces a block deep (TERRACE
//   metres along the fall line): each terrace leans at plateSlopeMax, and
//   what the land rises beyond that is taken by a retaining wall at the
//   terrace's upper edge. Towers and sheds get flat plates, old towns and
//   suburbs follow their hills (src/astra/city/ground.js's PLATE_SLOPE).
// - A hub's basin is a level plaza at the plate's height at its centre.
// - A trench is the city's own cut (its walk draws the floor and walls):
//   the ground there is left as it is, never filled.
// - A river keeps its channel: on a river's floor the ground is left as it
//   is, and the grade eases back to it over the floor's width.
// - Ground that is not built (a park, water, open ground, none) is natural.
//
// What it gives back: the graded height, the plate (its height at the
// centre and its tilt), the nearest retaining wall (metres to it and its
// height, 0 where there is none) and whether the point is graded at all.
// The city seats buildings on the plate and draws walls from `wall`.
const {sqrt,hypot,floor,min,max,abs}=Math

// The depth of a terrace along the fall line, metres: about a city block.
export const TERRACE=60
// How far each side of a district's centre the land's fall is read, metres.
const SPAN=150

function smooth(a,b,x){const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const norm=v=>{const l=hypot(v[0],v[1],v[2]);return [v[0]/l,v[1]/l,v[2]/l]}

// A tangent frame at a unit direction: two unit vectors across it.
export function frameAt(c){
 const a=abs(c[1])<.9?[0,1,0]:[1,0,0]
 let e=[a[1]*c[2]-a[2]*c[1],a[2]*c[0]-a[0]*c[2],a[0]*c[1]-a[1]*c[0]]
 e=norm(e)
 const f=[c[1]*e[2]-c[2]*e[1],c[2]*e[0]-c[0]*e[2],c[0]*e[1]-c[1]*e[0]]
 return [e,f]
}

// The plate of a district: the ground at its centre and the way the land
// falls there (the unit fall direction in the centre's tangent frame, and
// the slope along it). radius in metres.
export function plateOf(centre,ground,radius){
 const [e,f]=frameAt(centre),k=SPAN/radius
 const at=(a,b)=>ground(norm([centre[0]+e[0]*a+f[0]*b,centre[1]+e[1]*a+f[1]*b,centre[2]+e[2]*a+f[2]*b]))
 const h=ground(centre)
 const gx=(at(k,0)-at(-k,0))/(2*SPAN),gy=(at(0,k)-at(0,-k))/(2*SPAN),slope=hypot(gx,gy)
 // the fall line: down the land, or along e on level ground
 const fall=slope>1e-9?[-gx/slope,-gy/slope]:[1,0]
 return {height:h,slope,fall,frame:[e,f]}
}

// The graded height at a point of a district's plate, metres, and the
// nearest retaining wall. x is metres down the fall line from the centre;
// the steps stand at x = start + k pitch (start: where one falls). Within a
// terrace the plate falls at min(slope, max); at each terrace's upper edge a
// wall takes the rest, (slope - max) pitch high.
export function terraced(plate,x,max_,pitch=TERRACE,start=0){
 const lean=min(plate.slope,max_),drop=plate.slope-lean
 if(drop<=0)return {height:plate.height-lean*x,wall:{distance:Infinity,height:0}}
 const b=floor((x-start)/pitch),edge=start+b*pitch,within=x-edge
 return {
  height:plate.height-plate.slope*edge-lean*within,
  wall:{distance:min(within,pitch-within),height:drop*pitch},
 }
}

// The ground of a city. ground(direction) → metres; district(direction) →
// districtOf's answer; bank(direction) → the river bank there (optional;
// under 1 on a river's floor); radius in metres. Plates are remembered by
// district id.
export function createCityGround(ground,district,radius,{bank=null}={}){
 const plates=new Map()
 const plate=d=>{
  let p=plates.get(d.id)
  if(!p){p=plateOf(d.centre,ground,radius);plates.set(d.id,p);if(plates.size>4096)plates.delete(plates.keys().next().value)}
  return p
 }
 // With the city's street grid (district.grid: origin, a unit direction on a
 // street crossing; p and q, unit vectors along its two axes; pitch [along
 // p, along q] in metres; kerb, metres from a street line to its uphill
 // kerb): the steps run along the axis nearest the fall line and stand on
 // its street lines, at the uphill kerb, so a wall is never inside a block.
 // Across that axis the plate leans with the land, up to plateSlopeMax.
 function onGrid(p,d,off){
  const {origin,pitch,kerb=0}=d.grid,[e,f]=p.frame
  const fall=[e[0]*p.fall[0]+f[0]*p.fall[1],e[1]*p.fall[0]+f[1]*p.fall[1],e[2]*p.fall[0]+f[2]*p.fall[1]]
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const alongP=abs(dot(d.grid.p,fall))>=abs(dot(d.grid.q,fall))
  const raw=alongP?d.grid.p:d.grid.q,other=alongP?d.grid.q:d.grid.p,step=alongP?pitch[0]:pitch[1]
  const sign=dot(raw,fall)<0?-1:1,axis=[raw[0]*sign,raw[1]*sign,raw[2]*sign]
  const c=d.centre
  // metres along the axis (downhill) from the centre, and the centre's from the origin
  const x=radius*dot(off,axis),y=radius*dot(off,other)
  const centreFromOrigin=radius*(dot(c,axis)-dot(origin,axis))
  // the steps stand on street lines (origin + k pitch), at the uphill kerb
  const start=(sign>0?kerb:-kerb)-centreFromOrigin
  const along={height:p.height,slope:p.slope*abs(dot(axis,fall))}
  const across=p.slope*dot(other,fall),lean=max(-d.plateSlopeMax,min(d.plateSlopeMax,across))
  const t=terraced(along,x,d.plateSlopeMax,step,start)
  return {height:t.height-lean*y,wall:t.wall}
 }
 const out={height:0,plate:null,wall:{distance:Infinity,height:0},graded:false}
 return function at(direction){
  const g=ground(direction),d=district(direction)
  out.height=g;out.plate=null;out.wall={distance:Infinity,height:0};out.graded=false
  if(!d||!d.built||d.on==='trench')return out
  const p=plate(d),[e,f]=p.frame,c=d.centre
  // metres from the centre on its tangent plane
  const z=direction[0]*c[0]+direction[1]*c[1]+direction[2]*c[2]
  const off=[direction[0]/z-c[0],direction[1]/z-c[1],direction[2]/z-c[2]]
  let t
  if(d.on==='hub')t={height:p.height,wall:{distance:Infinity,height:0}}
  else if(d.grid)t=onGrid(p,d,off)
  else{
   const u=radius*(off[0]*e[0]+off[1]*e[1]+off[2]*e[2]),v=radius*(off[0]*f[0]+off[1]*f[1]+off[2]*f[2])
   t=terraced(p,u*p.fall[0]+v*p.fall[1],d.plateSlopeMax)
  }
  // a river's floor keeps its ground; the grade eases back to it over the floor
  const keep=bank?1-smooth(.6,1.68,bank(direction)):0
  out.height=t.height+(g-t.height)*keep
  out.plate={height:p.height,slope:min(p.slope,d.plateSlopeMax),fall:p.fall}
  out.wall=keep>0?{distance:t.wall.distance,height:t.wall.height*(1-keep)}:t.wall
  out.graded=true
  return out
 }
}

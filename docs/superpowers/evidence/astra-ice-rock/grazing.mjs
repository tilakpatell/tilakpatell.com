// The base ground's slope a glacier reads in the march (terrain.js's trBaseFall), against the slope at the
// ray's own hit, at a grazing view: an eye 30 m over Kora looking 2 km out, rays fanned round the compass.
// A low eye's ray is inside the relief's bound from its first step, so a slope taken once there is the eye's.
// node docs/superpowers/evidence/astra-ice-rock/grazing.mjs
globalThis.__ASTRA_ELEVATE__=''
const {milky}=await import('../../../../src/astra/catalog.js')
const {system}=await import('../../../../src/astra/expedition.js')
const {terrainHeight}=await import('../../../../src/astra/terrain.js')
const {BASE_FALL_REACH,BASE_FALL_REFRESH}=await import('../../../../src/astra/coldforms.js')
const o=system(milky,0).planets[6],m=o.r*1000,c=o.eq||o.temp||0
const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)}
// the base ground's slope at a unit direction, as terrainHeight's baseSlope takes it
function slope(p){
 const e=norm([p[1]*.48-p[2]*.82,p[2]*.31-p[0]*.48,p[0]*.82-p[1]*.31]),n=[p[1]*e[2]-p[2]*e[1],p[2]*e[0]-p[0]*e[2],p[0]*e[1]-p[1]*e[0]],k=BASE_FALL_REACH/m
 const at=v=>terrainHeight({x:p[0]+v[0]*k,y:p[1]+v[1]*k,z:p[2]+v[2]*k},o.k,o.seed,o.r,false,c)*m
 const ge=(at(e)-at(e.map(x=>-x)))/(2*BASE_FALL_REACH),gn=(at(n)-at(n.map(x=>-x)))/(2*BASE_FALL_REACH)
 return [e[0]*ge+n[0]*gn,e[1]*ge+n[1]*gn,e[2]*ge+n[2]*gn]
}
const angle=(a,b)=>{const la=Math.hypot(...a),lb=Math.hypot(...b);return la<1e-9||lb<1e-9?0:Math.acos(Math.max(-1,Math.min(1,(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/(la*lb))))*180/Math.PI}
// eyes over steep ground (where glaciers flow): the steepest of 3,000 random points
let s=7;const r=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
const eyes=[]
for(let i=0;i<3000;i++){const y=2*r()-1,a=6.283*r(),q=Math.sqrt(1-y*y),p=[q*Math.cos(a),y,q*Math.sin(a)];eyes.push([Math.hypot(...slope(p)),p])}
eyes.sort((a,b)=>b[0]-a[0])
const once={angle:[],slope:[]},every={angle:[],slope:[]}
for(const [,p] of eyes.slice(0,12)){
 const e=norm([p[2],0,-p[0]]),n=[p[1]*e[2]-p[2]*e[1],p[2]*e[0]-p[0]*e[2],p[0]*e[1]-p[1]*e[0]]
 for(let j=0;j<16;j++){
  const b=j/16*2*Math.PI,d=[e[0]*Math.cos(b)+n[0]*Math.sin(b),e[1]*Math.cos(b)+n[1]*Math.sin(b),e[2]*Math.cos(b)+n[2]*Math.sin(b)]
  const along=x=>norm([p[0]+d[0]*x/m,p[1]+d[1]*x/m,p[2]+d[2]*x/m])
  const hit=slope(along(2000)),first=slope(along(0)),last=slope(along(Math.floor(2000/BASE_FALL_REFRESH)*BASE_FALL_REFRESH))
  once.angle.push(angle(first,hit));every.angle.push(angle(last,hit))
  once.slope.push(Math.abs(Math.hypot(...first)-Math.hypot(...hit))*180/Math.PI);every.slope.push(Math.abs(Math.hypot(...last)-Math.hypot(...hit))*180/Math.PI)
 }
}
const q=(v,f)=>{const w=[...v].sort((a,b)=>a-b);return w[Math.floor(f*(w.length-1))].toFixed(1)}
for(const [name,v] of [['once a pixel (its first step in the bound: the eye)',once],[`every ${BASE_FALL_REFRESH} m along the ray`,every]])
 console.log(`${name}: direction off by p50 ${q(v.angle,.5)} / p90 ${q(v.angle,.9)} degrees; steepness off by p50 ${q(v.slope,.5)} / p90 ${q(v.slope,.9)} degrees`)

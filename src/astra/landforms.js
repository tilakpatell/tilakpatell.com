// Landforms: ground with a cause, laid over the relief's octaves (relief.js)
// behind the 'landforms' elevation. Two makers so far, each the same sum on
// the CPU (formsAt) and in the shader (trForms), read from the relief's own
// per-octave lattice positions so a form stays put at every distance:
//
// - Impact craters, on airless rock, on ice and thinly on dry worlds. The
//   base ground's broad crater atlas has a texel of about a kilometre; these
//   go on from 3.7 km across down to 1.2 m (and stand in for the fine atlas). Each octave of the relief's lattices holds a
//   crater at a share of its corners (a hash of the corner, the octave and
//   the world), 0.2 to 0.6 of a cell across, so every halving of size has four
//   times the craters: the cumulative count falls as D^-2, the Moon's law
//   above a kilometre. A crater's shape is measured (Pike 1977): a bowl a
//   fifth of its width deep, a rim 0.036 of its width high, and ejecta that
//   thins as the cube of the distance (McGetchin 1973). Each has an age that
//   fills its bowl and wears its rim, since most craters on an old surface are
//   worn ones.
// - Ice tectonics, on ice worlds: trains of ridges and troughs along great
//   stress arcs. Double ridges with an axial trough (Europa's are 100 to
//   300 m high and 1 to 2 km across; these are 70 m and 1 km), single ridges
//   between them, and narrow open cracks. A train is a plane wave with a phase
//   at each lattice corner, blended as noise is (the dunes' way, relief.js):
//   where the corners agree a ridge runs straight, where they disagree it
//   bends, forks and ends.
//
// Nothing here reads a texture: corners are hashed with 32-bit integer
// arithmetic, exact in JavaScript and in GLSL ES 3.
import {elevated} from './elevate.js'
import {coldAt,coldBound,coldGLSL} from './coldforms.js'
import {mareAt,mareLevel,wrinkleAt,mareGLSL,MARE_DEPTH,MARE_FLOOD,MARE_YOUNG,WRINKLE_BOUND} from './maria.js'
import {drylandsOf,drylandUniform,drylandGLSL,drylandBound} from './drylands.js'
const {floor,abs,min,max,sqrt,PI,cos,sin,atan2,hypot}=Math
const TAU=2*PI
// The forms ride the relief's lattices: without 'relief' there is nothing to lay them on.
export const landformsOn=()=>elevated('landforms')&&elevated('relief')
// The relief's lattices (relief.js): the top cell in metres and the turn between octaves.
const TOP=6144
function rotation(){
 const [x,y,z]=[.48,.6,.64],c=cos(.83),s=sin(.83),t=1-c
 return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c].map(v=>Math.fround(v))
}
const R=rotation()
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// A corner's 32 random bits: the lattice wraps at 512 cells, as the relief's does.
export function hashCorner(x,y,z,seed){
 let h=Math.imul(x&511,73856093)^Math.imul(y&511,19349663)^Math.imul(z&511,83492791)^seed
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return h>>>0
}
// The same for a lattice that does not wrap (the base ground's, on the unit sphere).
export function hashWide(x,y,z,seed){
 let h=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^seed
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return h>>>0
}
const again=h=>{h=(h+0x9e3779b9)|0;h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;return h>>>0}
const octaveSeed=(seed,k)=>(seed+Math.imul(k,1664525))|0
// The bearing's cosines to a crater's two own directions (from its hash): d is the point from the site,
// less its part along up, over its length rho.
const bearing=[0,0]
function bearingOf(dx,dy,dz,lift,ux,uy,uz,rho,c){
 if(rho<1e-9){bearing[0]=bearing[1]=0;return bearing}
 const tx=(dx-lift*ux)/rho,ty=(dy-lift*uy)/rho,tz=(dz-lift*uz)/rho
 const ax=(c&1023)/1023-.5,ay=((c>>>10)&1023)/1023-.5,az=(c>>>20)/4095-.5
 bearing[0]=2*(tx*ax+ty*ay+tz*az)*INV_ROOT3;bearing[1]=2*(tx*ay+ty*az+tz*ax)*INV_ROOT3
 return bearing
}
const INV_ROOT3=1/sqrt(3)

// Craters. Octaves CRATER_FIRST..CRATER_LAST of the relief's lattices: cells of 6,144 m down to 6 m.
export const CRATER_FIRST=0,CRATER_LAST=10
// A crater's site is its corner moved by up to this share of a cell each way.
export const CRATER_JITTER=.2
// Rim radius in cells: CRATER_SMALL to CRATER_SMALL+CRATER_SPAN, small ones likelier (the square of a uniform draw).
export const CRATER_SMALL=.1,CRATER_SPAN=.2
// A crater whose site is further than this from the ground (cells) is not there; between the two it fades.
export const CRATER_REACH=[.25,.45]
// Pike 1977, simple lunar craters: depth rim to floor and rim height, over the diameter.
export const CRATER_DEPTH=.196,CRATER_RIM=.036
// Ejecta ends between these radii (in rim radii): the continuous blanket.
export const CRATER_EJECTA=[1.5,2]
// The crest is rounded over this share of the radius each side of the rim.
export const CRATER_CREST=.05
// Height over the diameter at x rim radii from the centre, for an age 0 (fresh) to 1 (worn down).
//  depth, rim  rim-to-floor depth and rim height over the diameter (a simple crater's: CRATER_DEPTH, CRATER_RIM)
//  flat        the flat floor's radius in rim radii (0: a bowl)
//  peak        a central peak's height over the diameter (0: none)
export function craterProfile(x,age,depth=CRATER_DEPTH,rim=CRATER_RIM,flat=0,peak=0){
 const wear=sqrt(age),lip=rim*(1-.8*wear),floorDepth=(depth-rim)*(1-.75*wear),e=CRATER_CREST
 if(abs(x-1)<e){
  // The crest is rounded: a cubic from the wall to the ejecta, meeting each in height and slope.
  const s0=(1-e-flat)/(1-flat),x1=1+e,t=(x-1+e)/(2*e)
  const a=-floorDepth+(floorDepth+lip)*s0*s0,da=2*(floorDepth+lip)*s0/(1-flat),b=lip/(x1*x1*x1),db=-3*b/x1
  return (2*t*t*t-3*t*t+1)*a+(t*t*t-2*t*t+t)*2*e*da+(3*t*t-2*t*t*t)*b+(t*t*t-t*t)*2*e*db
 }
 if(x<1){
  const s=max(0,(x-flat)/(1-flat))
  return -floorDepth+(floorDepth+lip)*s*s+peak*(1-.6*wear)*Math.exp(-x*x*70)
 }
 return lip/(x*x*x)*(1-smooth(CRATER_EJECTA[0],CRATER_EJECTA[1],x))
}
// How freshly dug the ground is at x rim radii from a crater of an age: 1 on a new crater's walls and
// rim, thinning over its ejecta, nothing by a third of a crater's life (space weathering darkens it).
export function craterFresh(x,age){
 const young=max(0,1-3*age)
 return young*young*(x<1?.5+.5*x:1-smooth(1,CRATER_EJECTA[1],x))
}
// A rim is not a true circle: its radius is drawn in by up to CRATER_WOBBLE of itself, by the bearing from
// the centre (an egg and a two-lobed part, each crater's own). c1 and c2: the bearing's cosines to two of
// the crater's own directions. Never under 1, so a crater never reaches past its lattice's neighbours.
export const CRATER_WOBBLE=.24
export const craterWobble=(c1,c2)=>1+CRATER_WOBBLE*(.5+.25*c1+.25*(2*c2*c2-1))
// Large craters, in the base ground: BASIN_OCTAVES lattices on the unit sphere, cells of 12.3 km doubling
// (rims 2.5 to 118 km across where the world is big enough to hold them). Over a width that falls with
// gravity a crater is complex (Pike 1977): depth grows only as D^0.301 and the rim as D^0.399, the floor
// is flat and, over 1.5 times that width, a central peak stands on it.
export const BASIN_OCTAVES=5,BASIN_CELL=12288
// The simple-to-complex width in metres: 16 km on the Moon, falling as gravity rises (taken as the radius).
export const complexWidth=radiusKm=>1000*min(30,max(3,16*1737/radiusKm))
// A crater's shape numbers for its width D (metres): [depth/D, rim/D, flat, peak/D].
export function craterShape(D,turn,out=[0,0,0,0]){
 if(D<=turn){out[0]=CRATER_DEPTH;out[1]=CRATER_RIM;out[2]=0;out[3]=0;return out}
 const q=D/turn,over=smooth(1,2,q)
 out[0]=CRATER_DEPTH*q**(.301-1);out[1]=CRATER_RIM*q**(.399-1);out[2]=.55*over;out[3]=.25*out[0]*smooth(1.5,3,q)
 return out
}
const shape=[0,0,0,0]
// A crater's rim is not a circle: impacts are oblique and the target is faulted. The Moon's fresh simple
// craters keep a circularity near 0.9; the rim's radius here wanders by CRATER_WANDER of itself in its
// second and third harmonics, by angle in a tangent frame fixed to the lattice, from a third hash.
export const CRATER_WANDER=[.04,.1]
const REF=[.31,.82,.48]
// The rim's radius over the mean at the direction (vx,vy,vz) from the centre across the ground (up the normal).
export function craterOutline(vx,vy,vz,ux,uy,uz,c){
 let ex=uy*REF[2]-uz*REF[1],ey=uz*REF[0]-ux*REF[2],ez=ux*REF[1]-uy*REF[0]
 const el=hypot(ex,ey,ez),vl=hypot(vx,vy,vz)
 if(el<1e-6||vl<1e-9)return 1
 ex/=el;ey/=el;ez/=el
 const fx=uy*ez-uz*ey,fy=uz*ex-ux*ez,fz=ux*ey-uy*ex
 const co=(vx*ex+vy*ey+vz*ez)/vl,si=(vx*fx+vy*fy+vz*fz)/vl
 const c2=co*co-si*si,s2=2*co*si,c3=co*(4*co*co-3),s3=si*(3-4*si*si)
 const p2=TAU*((c>>>8)&255)/255,p3=TAU*((c>>>16)&255)/255
 const e=CRATER_WANDER[0]+(CRATER_WANDER[1]-CRATER_WANDER[0])*(c&255)/255
 return 1+e*(.6*(c2*cos(p2)+s2*sin(p2))+.4*(c3*cos(p3)+s3*sin(p3)))
}
// A crater wipes the last octave's craters by its radius over theirs: not at all under the first, wholly over the second.
export const CRATER_OVER=[.35,.7]
// The square of the widest a wandering crater's ejecta reaches, in mean rim radii: past it nothing is laid.
const OUTER=(CRATER_EJECTA[1]*(1+CRATER_WANDER[1]))**2
// How much of the older ground a crater wipes at x rim radii, for its age: all of it inside the rim when
// fresh, less as it wears and is filled from round about, nothing past the rim's outer slope.
export const craterErase=(x,age)=>(1-.7*sqrt(age))*(1-smooth(.85,1.25,x))
// The large craters' height in metres at a unit direction, for a world's forms and radius.
export function basinsAt(x,y,z,forms,radiusKm){
 if(!forms||!(forms.craters>0))return 0
 const m=radiusKm*1000,turn=complexWidth(radiusKm)
 let h=0,cell=BASIN_CELL
 for(let k=0;k<BASIN_OCTAVES;k++,cell*=2){
  // A lattice coarser than a third of the radius would lay craters as wide as the world.
  if(cell>.3*m)break
  const F=m/cell,px=x*F,py=y*F,pz=z*F
  const ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
  const seed=octaveSeed(forms.seed,101+k)
  for(let j=0;j<8;j++){
   const cx=j&1,cy=(j>>1)&1,cz=j>>2,a=hashWide(ix+cx,iy+cy,iz+cz,seed),b=again(a)
   const present=(b&65535)/65535
   if(present>=forms.craters)continue
   const dx=fx-cx-2*CRATER_JITTER*((a&1023)/1023-.5),dy=fy-cy-2*CRATER_JITTER*(((a>>>10)&1023)/1023-.5),dz=fz-cz-2*CRATER_JITTER*((a>>>20)/4095-.5)
   const lift=dx*x+dy*y+dz*z,across2=dx*dx+dy*dy+dz*dz-lift*lift
   const draw=(b>>>16)/65535,radius=CRATER_SMALL+CRATER_SPAN*draw*draw
   if(across2>=CRATER_EJECTA[1]*CRATER_EJECTA[1]*radius*radius)continue
   const near=1-smooth(CRATER_REACH[0],CRATER_REACH[1],abs(lift))
   if(near<=0)continue
   const D=2*radius*cell
   craterShape(D,turn,shape)
   const rho=sqrt(max(0,across2)),w=bearingOf(dx,dy,dz,lift,x,y,z,rho,again(b))
   h+=near*D*craterProfile(rho/radius*craterWobble(w[0],w[1]),present/forms.craters,shape[0],shape[1],shape[2],shape[3])
  }
 }
 // Maria: the lava plain floods the large craters to ghosts and lies below the highlands.
 const mare=mareAt(x,y,z,forms)
 return h*(1-MARE_FLOOD*mare)-MARE_DEPTH*mare
}
// Ice trains: [octave, crests a cell, height in metres, half-width as a share of the spacing, profile,
// the share of the ground the train covers]. Profiles: 0 a double ridge with its trough, 1 a single ridge,
// 2 an open crack (height is its depth).
export const ICE_TRAINS=[[0,2,70,.16,0,.32],[2,2,14,.22,1,.5],[5,2,4,.08,2,.4]]
// A corner's wave is out of step with its neighbours' by at most this share of a spacing each way: ridges
// run long and bend, and do not break at every cell.
export const ICE_WANDER=.13
// A train stands where a slow field (a random number a corner, blended) is over 1 less its share; it rises over this.
export const ICE_EDGE=.1
// Across one spacing, t in 0..1 with the form at the middle.
export function iceProfile(t,halfWidth,profile){
 const u=(t-.5)/halfWidth
 if(abs(u)>=1)return 0
 if(profile===0){const s=sin(PI*u);return s*s}
 const c=cos(.5*PI*u)
 return profile===1?c*c:-c*c
}
// Chaos, on ice: where the shell broke up and froze again (Europa's Conamara). A raft is the ground nearest
// one of a lattice's sites (a site a cell, anywhere in it), lifted and tilted by its site's hash and sunk
// to nothing where a second site is as near, so rafts have every outline and a low matrix lies between.
//  [octave, a raft's greatest lift in metres, its greatest tilt (rise over run)]
export const CHAOS_RAFTS=[[4,24,.12],[6,5,.15]]
// A raft's edge: its height rises as the second-nearest site falls behind the nearest by these (cells).
export const CHAOS_EDGE=[.03,.16]
// Chaos covers this share of the ice, by a slow field on CHAOS_FIELD's octave; the matrix lies this far under.
export const CHAOS_SHARE=.22,CHAOS_FIELD=1,CHAOS_SUNK=3
// The most a raft stands over the plain, metres (its lift and its tilt across the furthest it reaches).
export const chaosBound=()=>CHAOS_RAFTS.reduce((n,[k,lift,tilt])=>n+.65*lift+1.5*tilt*TOP/2**k,0)
// One lattice's rafts: the height in metres at a lattice position, for the lattice's seed and cell size.
// raft.mask is left as how far onto a raft the point is, 0 (matrix) to 1.
export function raftAt(px,py,pz,seed,lift,tilt,wave){
 const ix=floor(px),iy=floor(py),iz=floor(pz)
 let d1=9,d2=9,g1=0,ox=0,oy=0,oz=0
 for(let j=0;j<27;j++){
  const cx=j%3-1,cy=floor(j/3)%3-1,cz=floor(j/9)-1,g=hashCorner(ix+cx,iy+cy,iz+cz,seed)
  const dx=px-ix-cx-(g&1023)/1023,dy=py-iy-cy-((g>>>10)&1023)/1023,dz=pz-iz-cz-(g>>>20)/4095
  const d=sqrt(dx*dx+dy*dy+dz*dz)
  if(d<d1){d2=d1;d1=d;g1=g;ox=dx;oy=dy;oz=dz}else if(d<d2)d2=d
 }
 const mask=smooth(CHAOS_EDGE[0],CHAOS_EDGE[1],d2-d1),g2=again(g1)
 raft.mask=mask
 return mask*(((g2&1023)/1023-.35)*lift+tilt*wave*((((g2>>>10)&1023)/1023-.5)*ox+((g2>>>20)/4095-.5)*oy+((again(g2)&1023)/1023-.5)*oz))
}
const raft={mask:0}
const hash01=seed=>{const x=sin(seed*12.9898+78.233)*43758.5453;return x-floor(x)}
// What a world's ground carries, from the arguments its height is asked with (as dunes.js reads its sand):
//  craters  the share of lattice corners that hold a crater, 0..1
//  ice      the strength of its ice tectonics, 0..1
//  seed     the integer the corners are hashed with
//  rills    1 where running water cuts the relief's gullies (relief.js), 0 on ground no water ran on
//  wind     0..1, the wind on an ice world's ground (coldforms.js: sastrugi); 0 where there is no air to blow
//  stretch  a unit direction an ice world's ice is stretched along (coldforms.js: crevasses open across it)
//  maria    the share of an airless rock world that is lava plain (maria.js), and ridgePole the pole its wrinkle ridges ring
//  strata, bed, canyon, playa  a dry world's bedded rock, canyons and dry lakes (drylands.js), zeros elsewhere
// null where there is nothing to lay (a world with a water cycle, a molten one, or the switch off).
export function formsOf(kind,seed,radiusKm,climate){
 if(!landformsOn())return null
 const r=hash01(seed+3.7),s=floor(abs(seed)*1024)%16777216
 // Airless rock: from a young lava plain's few to a saturated highland.
 if(kind===0)return {craters:.3+.35*r,ice:0,seed:s,rills:0,...rockMaria(seed)}
 // Ice shells run from young and all but unmarked (Europa) to ancient and cratered (Callisto).
 if(kind===6)return {craters:.03+.22*r*r,ice:.55+.45*hash01(seed+9.1),seed:s,rills:0,wind:iceWind(seed,radiusKm),stretch:icePoles(seed+41.7)[0]}
 // A dry world: thick air and wind leave few small craters; a small one keeps more. Lava worlds none.
 if(kind===2&&!(climate>1100))return {craters:radiusKm<2000?.2+.25*r:.08,ice:0,seed:s,rills:radiusKm<2000?0:1,...drylandsOf(kind,seed,radiusKm,climate)}
 return null
}
// A rock world's maria (maria.js): the share of it that is lava plain (none on a quarter of them, up to
// about a quarter) and the pole its wrinkle ridges ring.
export function rockMaria(seed){
 const r=hash01(seed+29.3)
 return {maria:r<.25?0:.04+.2*(r-.25)/.75,ridgePole:icePoles(seed+53.9)[1]}
}
// The wind on an ice world's ground, 0..1. What the height function is asked with carries no air, so
// the world's size stands in for it: a body as large as Titan or Triton holds an atmosphere, a small
// moon does not (left: the world's own pressure, when it reaches formsOf).
export function iceWind(seed,radiusKm){
 return (.4+.6*hash01(seed+17.3))*Math.min(1,Math.max(0,(radiusKm-1200)/800))
}
// The two stress poles of a world's ice trains, unit vectors, from its seed.
export function icePoles(seed){
 const pole=k=>{const y=2*hash01(seed+k)-1,a=TAU*hash01(seed+k+.5),q=sqrt(1-y*y);return [q*cos(a),y,q*sin(a)]}
 return [pole(11.3),pole(23.9)]
}
// The most the forms stand over the relief, metres: what a ray's march keeps clear of.
export function formBound(forms){
 if(!forms)return 0
 // rims stacked at every octave, and both ridge trains
 let rims=0
 for(let k=CRATER_FIRST;k<=CRATER_LAST;k++)rims+=CRATER_RIM*2*(CRATER_SMALL+CRATER_SPAN)*TOP/2**k
 return (forms.craters>0?rims:0)+(forms.maria>0?WRINKLE_BOUND:0)+coldBound(forms)+drylandBound(forms)+forms.ice*(ICE_TRAINS.reduce((n,[, ,h, ,p])=>n+(p===2?0:h),0)+chaosBound())
}
const corner={h:0}
// The forms' height in metres at a point given as the relief's per-octave lattice positions
// (relief.js's reliefPhase), on ground whose outward normal is up.
//  amp        the relief's amplitude there, metres at its 6 km octave: rough provinces keep more craters
//  footprint  metres a pixel covers there; forms under two pixels fade
//  marks      if given, takes where the point stands on the ice's forms: ridge, crack, chaos (broken ground), matrix (between its rafts) and fresh (a young crater's
//             walls and ejecta, the brightest ground on an old surface), each 0..1 (what the
//             drawing colours by, so paint follows form: the shader's trIce gives the same)
export function formsAt(phase,up,forms,amp=0,footprint=0,tolerance=0,marks=null){
 if(marks)marks.ridge=marks.crack=marks.chaos=marks.matrix=marks.fresh=0
 if(!forms)return 0
 // A crater is there or not by the world's share alone: a share that varied over the ground would cut a
 // crater in two along the line where it crossed. The province (the relief's amplitude) sets how deep
 // craters stand: flat provinces are mantled plains, rough ones keep theirs.
 // A mare's younger plain is mantled the same way: its small craters stand shallower (maria.js).
 const mare=mareAt(up[0],up[1],up[2],forms)
 const density=forms.craters,mantle=(.45+.55*smooth(8,40,amp))*(1-(1-MARE_YOUNG)*mare)
 const poles=forms.ice>0?icePoles(forms.seed):null
 let h=0,ux=up[0],uy=up[1],uz=up[2],wave=TOP,chaos=0
 // The last octave's craters, held back one octave so the next can overprint them; rp: the radius in
 // metres of the craters that ruled there (a mean of their logarithms, weighted by how much each rules), wp: that weight.
 let hp=0,rp=1,wp=0
 // the poles in the octave's frame, turned with up
 const P=poles?poles.map(p=>p.slice()):null
 for(let k=0;k<=CRATER_LAST;k++){
  const px=phase[k*3],py=phase[k*3+1],pz=phase[k*3+2]
  const ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
  const seed=octaveSeed(forms.seed,k)
  if(density>0&&k>=CRATER_FIRST){
   const size=.5*wave,see=1-smooth(.5*size,1.1*size,2*footprint)
   // A crater wipes the craters of its own octave under it, and those of the octave before as far as it
   // is near their size (overprinting), so two of a size do not show through each other; a much smaller
   // one stands on a larger one's floor, wall or rim as it is.
   let hk=0,lk=0,wk=0
   if(see>0&&.1*wave>=tolerance)for(let j=0;j<8;j++){
    const cx=j&1,cy=(j>>1)&1,cz=j>>2,a=hashCorner(ix+cx,iy+cy,iz+cz,seed),b=again(a)
    const present=(b&65535)/65535
    if(present>=density)continue
    const dx=fx-cx-2*CRATER_JITTER*((a&1023)/1023-.5),dy=fy-cy-2*CRATER_JITTER*(((a>>>10)&1023)/1023-.5),dz=fz-cz-2*CRATER_JITTER*((a>>>20)/4095-.5)
    const lift=dx*ux+dy*uy+dz*uz,across2=dx*dx+dy*dy+dz*dz-lift*lift
    const draw=(b>>>16)/65535,radius=CRATER_SMALL+CRATER_SPAN*draw*draw
    if(across2>=OUTER*radius*radius)continue
    const near=1-smooth(CRATER_REACH[0],CRATER_REACH[1],abs(lift))
    if(near<=0)continue
    const age=present/density,x=sqrt(max(0,across2))/(radius*craterOutline(dx-lift*ux,dy-lift*uy,dz-lift*uz,ux,uy,uz,again(b)))
    const erase=near*craterErase(x,age),rm=radius*wave
    hk=hk*(1-erase)+near*2*rm*craterProfile(x,age)
    hp*=1-see*erase*min(1,4*wp)*smooth(CRATER_OVER[0],CRATER_OVER[1],rm/rp)
    const rule=near*(1-smooth(1,1.6,x))
    wk+=rule;lk+=rule*Math.log(rm)
    if(marks)marks.fresh+=see*near*craterFresh(x,age)
   }
   h+=hp;hp=mantle*see*hk;wp=wk;rp=wk>0?Math.exp(lk/wk):1
  }
  if(P)for(let i=0;i<ICE_TRAINS.length;i++){
   const [octave,crests,height,halfWidth,profile,share]=ICE_TRAINS[i]
   if(octave!==k)continue
   // (a form is its two half-widths across: it fades between six pixels across and three)
   const spacing=wave/crests,see=1-smooth(.5*spacing,1.1*spacing,1.5*footprint/halfWidth)
   if(see<=0)continue
   // Ridges run along circles round a stress pole: the wave travels along the meridian toward it.
   const A=P[i%2],along=A[0]*ux+A[1]*uy+A[2]*uz
   let sx=A[0]-along*ux,sy=A[1]-along*uy,sz=A[2]-along*uz
   const el=hypot(sx,sy,sz),polar=1-smooth(.9,.985,abs(along))
   if(el<1e-6||polar<=0)continue
   sx/=el;sy/=el;sz/=el
   const turnS=TAU*crests,base=turnS*(fx*sx+fy*sy+fz*sz),trainSeed=octaveSeed(seed,37+i)
   const u0=fx*fx*(3-2*fx),u1=fy*fy*(3-2*fy),u2=fz*fz*(3-2*fz)
   let C=0,S=0,field=0
   for(let j=0;j<8;j++){
    const cx=j&1,cy=(j>>1)&1,cz=j>>2,g=hashCorner(ix+cx,iy+cy,iz+cz,trainSeed)
    const w=(cx?u0:1-u0)*(cy?u1:1-u1)*(cz?u2:1-u2)
    const a=base-turnS*(cx*sx+cy*sy+cz*sz)+TAU*2*ICE_WANDER*((g&65535)/65535-.5)
    C+=w*cos(a);S+=w*sin(a);field+=w*(g>>>16)/65535
   }
   const t=atan2(S,C)/TAU+.5
   const v=see*polar*forms.ice*smooth(1-share-ICE_EDGE,1-share+ICE_EDGE,field)*iceProfile(t-floor(t),halfWidth,profile)
   h+=height*v
   if(marks){if(v>0)marks.ridge=max(marks.ridge,v);else marks.crack=max(marks.crack,-v)}
  }
  if(P){
   if(k===CHAOS_FIELD){
    // The slow field that says where the shell is chaos: a number a corner, blended.
    const u0=fx*fx*(3-2*fx),u1=fy*fy*(3-2*fy),u2=fz*fz*(3-2*fz),fieldSeed=octaveSeed(seed,71)
    let field=0
    for(let j=0;j<8;j++){
     const cx=j&1,cy=(j>>1)&1,cz=j>>2
     field+=(cx?u0:1-u0)*(cy?u1:1-u1)*(cz?u2:1-u2)*(hashCorner(ix+cx,iy+cy,iz+cz,fieldSeed)>>>16)/65535
    }
    chaos=forms.ice*smooth(1-CHAOS_SHARE-.08,1-CHAOS_SHARE+.08,field)
    h-=CHAOS_SUNK*chaos
    if(marks)marks.chaos=chaos
   }
   if(chaos>0)for(const [octave,lift,tilt] of CHAOS_RAFTS){
    if(octave!==k)continue
    const see=1-smooth(.5*wave,1.1*wave,4*footprint)
    if(see<=0)continue
    h+=see*chaos*raftAt(px,py,pz,octaveSeed(seed,73),lift,tilt,wave)
    if(marks&&octave===CHAOS_RAFTS[0][0])marks.matrix=see*chaos*(1-raft.mask)
   }
  }
  // The next octave's frame.
  const vx=R[0]*ux+R[1]*uy+R[2]*uz,vy=R[3]*ux+R[4]*uy+R[5]*uz,vz=R[6]*ux+R[7]*uy+R[8]*uz
  ux=vx;uy=vy;uz=vz
  if(P)for(const p of P){
   const x=R[0]*p[0]+R[1]*p[1]+R[2]*p[2],y=R[3]*p[0]+R[4]*p[1]+R[5]*p[2],z=R[6]*p[0]+R[7]*p[1]+R[8]*p[2]
   p[0]=x;p[1]=y;p[2]=z
  }
  wave*=.5
 }
 if(marks)marks.fresh=min(1,marks.fresh)
 // Elevation 'landforms' on ice: what wind and flow make (coldforms.js); on a rock world's maria, their wrinkle ridges.
 return h+hp+coldAt(phase,up,forms,amp,footprint)+wrinkleAt(phase,up,forms,mare,footprint)
}
// The shader's uniforms for a world's forms (null: nothing to lay).
export function formUniforms(forms){
 if(!forms)return {uLandform:[0,0,0,1],uIcePoles:[0,1,0,0,1,0],uCold:[0,0,1,0],uMare:[2,0,1,0],uDryland:drylandUniform(null)}
 const [a,b]=icePoles(forms.seed)
 return {uLandform:[forms.craters,forms.ice,forms.seed,forms.rills],uIcePoles:[...a,...b],uCold:[forms.wind||0,...(forms.stretch||[0,1,0])],uMare:[forms.maria>0?mareLevel(forms.maria):2,...(forms.ridgePole||[0,1,0])],uDryland:drylandUniform(forms)}
}
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
const REF_GLSL=REF.map(f).join(',')
// The shader twin. It reads uReliefPhase and trReliefTurn from relief.js's text, which it is placed in.
export const landformGLSL=/* glsl */`
// x: the share of corners with a crater, y: ice tectonics 0..1, z: the world's hash seed, w: gullies 0 or 1.
uniform vec4 uLandform;
uniform vec3 uIcePoles[2];
uint trFormHash(ivec3 c,uint seed){
  uint h=(uint(c.x&511)*73856093u)^(uint(c.y&511)*19349663u)^(uint(c.z&511)*83492791u)^seed;
  h^=h>>16;h*=0x7feb352du;h^=h>>15;h*=0x846ca68bu;h^=h>>16;
  return h;
}
uint trFormAgain(uint h){
  h+=0x9e3779b9u;h^=h>>16;h*=0x7feb352du;h^=h>>15;h*=0x846ca68bu;h^=h>>16;
  return h;
}
float trCraterProfile(float x,float age,vec4 shape){
  float wear=sqrt(age),lip=shape.y*(1.-.8*wear),floorDepth=(shape.x-shape.y)*(1.-.75*wear);
  const float e=${f(CRATER_CREST)};
  if(abs(x-1.)<e){
    float s0=(1.-e-shape.z)/(1.-shape.z),x1=1.+e,t=(x-1.+e)/(2.*e);
    float a=-floorDepth+(floorDepth+lip)*s0*s0,da=2.*(floorDepth+lip)*s0/(1.-shape.z),b=lip/(x1*x1*x1),db=-3.*b/x1;
    return (2.*t*t*t-3.*t*t+1.)*a+(t*t*t-2.*t*t+t)*2.*e*da+(3.*t*t-2.*t*t*t)*b+(t*t*t-t*t)*2.*e*db;
  }
  if(x<1.){
    float s=max(0.,(x-shape.z)/(1.-shape.z));
    return -floorDepth+(floorDepth+lip)*s*s+shape.w*(1.-.6*wear)*exp(-x*x*70.);
  }
  return lip/(x*x*x)*(1.-smoothstep(${f(CRATER_EJECTA[0])},${f(CRATER_EJECTA[1])},x));
}
float trCraterOutline(vec3 v,vec3 up,uint c){
  vec3 e=cross(up,vec3(${REF_GLSL}));
  float el=length(e),vl=length(v);
  if(el<1e-6||vl<1e-9)return 1.;
  e/=el;
  vec3 g=cross(up,e);
  float co=dot(v,e)/vl,si=dot(v,g)/vl;
  float c2=co*co-si*si,s2=2.*co*si,c3=co*(4.*co*co-3.),s3=si*(3.-4.*si*si);
  float p2=${f(TAU)}*float((c>>8)&255u)/255.,p3=${f(TAU)}*float((c>>16)&255u)/255.;
  float w=${f(CRATER_WANDER[0])}+${f(CRATER_WANDER[1]-CRATER_WANDER[0])}*float(c&255u)/255.;
  return 1.+w*(.6*(c2*cos(p2)+s2*sin(p2))+.4*(c3*cos(p3)+s3*sin(p3)));
}
// fresh: how freshly dug by a young crater, summed (trFormsMarked's marks.w).
// An octave's craters in metres (scale: its cell), each overprinting those before it of its octave and,
// as far as it is near their size, hp, the last octave's (rp, wp: the radius that ruled there and how much). rk, wk: the same here.
// A rim's radius drawn in by the bearing from the centre: landforms.js's craterWobble.
float trCraterWobble(vec3 d,float lift,vec3 up,float rho,uint c){
  if(rho<1e-9)return ${f(1+CRATER_WOBBLE*.25)};
  vec3 t=(d-lift*up)/rho,a=vec3(float(c&1023u)/1023.,float((c>>10)&1023u)/1023.,float(c>>20)/4095.)-.5;
  float c1=2.*dot(t,a)*${f(1/Math.sqrt(3))},c2=2.*dot(t,a.yzx)*${f(1/Math.sqrt(3))};
  return 1.+${f(CRATER_WOBBLE)}*(.5+.25*c1+.25*(2.*c2*c2-1.));
}
float trCraters(ivec3 cell,vec3 fr,vec3 up,uint seed,float density,float scale,float see,inout float hp,float rp,float wp,out float rk,out float wk,inout float fresh){
  float h=0.,lk=0.;
  wk=0.;
  for(int j=0;j<8;j++){
    ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
    uint a=trFormHash(cell+o,seed),b=trFormAgain(a);
    float present=float(b&65535u)/65535.;
    if(present>=density)continue;
    vec3 jitter=vec3(float(a&1023u)/1023.,float((a>>10)&1023u)/1023.,float(a>>20)/4095.)-.5;
    vec3 d=fr-vec3(o)-${f(2*CRATER_JITTER)}*jitter;
    float lift=dot(d,up),across2=dot(d,d)-lift*lift;
    float draw=float(b>>16)/65535.,radius=${f(CRATER_SMALL)}+${f(CRATER_SPAN)}*draw*draw;
    if(across2>=${f(OUTER)}*radius*radius)continue;
    float near=1.-smoothstep(${f(CRATER_REACH[0])},${f(CRATER_REACH[1])},abs(lift));
    if(near<=0.)continue;
    float age=present/density,x=sqrt(max(0.,across2))/(radius*trCraterOutline(d-lift*up,up,trFormAgain(b)));
    float erase=near*(1.-.7*sqrt(age))*(1.-smoothstep(.85,1.25,x)),rm=radius*scale;
    h=h*(1.-erase)+near*2.*rm*trCraterProfile(x,age,vec4(${f(CRATER_DEPTH)},${f(CRATER_RIM)},0.,0.));
    hp*=1.-see*erase*min(1.,4.*wp)*smoothstep(${f(CRATER_OVER[0])},${f(CRATER_OVER[1])},rm/rp);
    float rule=near*(1.-smoothstep(1.,1.6,x));
    wk+=rule;lk+=rule*log(rm);
    float young=max(0.,1.-3.*age);
    fresh+=near*young*young*(x<1.?.5+.5*x:1.-smoothstep(1.,${f(CRATER_EJECTA[1])},x));
  }
  rk=wk>0.?exp(lk/wk):1.;
  return h;
}
// One ice train at a lattice position: x the slow field that says where the train stands, y the place across a spacing.
vec2 trIceTrain(ivec3 cell,vec3 fr,vec3 s,float crests,uint seed){
  vec3 u=fr*fr*(3.-2.*fr);
  float k=${f(TAU)}*crests,base=k*dot(fr,s),C=0.,S=0.,field=0.;
  for(int j=0;j<8;j++){
    ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
    vec3 m=mix(1.-u,u,vec3(o));
    uint g=trFormHash(cell+o,seed);
    float w=m.x*m.y*m.z,a=base-k*dot(vec3(o),s)+${f(TAU*2*ICE_WANDER)}*(float(g&65535u)/65535.-.5);
    C+=w*cos(a);S+=w*sin(a);field+=w*float(g>>16)/65535.;
  }
  return vec2(field,fract(atan(S,C)/${f(TAU)}+.5));
}
float trIceProfile(float t,float halfWidth,int profile){
  float u=(t-.5)/halfWidth;
  if(abs(u)>=1.)return 0.;
  if(profile==0){float s=sin(${f(PI)}*u);return s*s;}
  float c=cos(${f(.5*PI)}*u);
  return profile==1?c*c:-c*c;
}
// One lattice's rafts (landforms.js's raftAt): x the height in metres, y how far onto a raft the point is.
vec2 trRaft(ivec3 cell,vec3 fr,uint seed,float lift,float lean){
  float d1=9.,d2=9.;
  uint g1=0u;
  vec3 off=vec3(0.);
  for(int j=0;j<27;j++){
    ivec3 o=ivec3(j%3-1,(j/3)%3-1,j/9-1);
    uint g=trFormHash(cell+o,seed);
    vec3 d=fr-vec3(o)-vec3(float(g&1023u)/1023.,float((g>>10)&1023u)/1023.,float(g>>20)/4095.);
    float l=length(d);
    if(l<d1){d2=d1;d1=l;g1=g;off=d;}else if(l<d2)d2=l;
  }
  float mask=smoothstep(${f(CHAOS_EDGE[0])},${f(CHAOS_EDGE[1])},d2-d1);
  uint g2=trFormAgain(g1);
  vec3 tip=vec3(float((g2>>10)&1023u)/1023.,float(g2>>20)/4095.,float(trFormAgain(g2)&1023u)/1023.)-.5;
  return vec2(mask*((float(g2&1023u)/1023.-.35)*lift+lean*dot(tip,off)),mask);
}
// The ice's height in metres (trains and chaos), and where the point stands on them (x on a ridge, y in a
// crack, z on the matrix between chaos rafts, each 0..1): what the drawing colours by, so paint follows form. The same sum as formsAt's.
float trIce(vec3 rel,vec3 up,float footprint,out vec3 marks){
  marks=vec3(0.);
  if(uLandform.y<=0.)return 0.;
  uint world=uint(uLandform.z);
  vec3 r=rel/${f(TOP)},p0=uIcePoles[0],p1=uIcePoles[1];
  float h=0.,wave=${f(TOP)},chaos=0.;
  for(int k=0;k<=${Math.max(...ICE_TRAINS.map(t=>t[0]),...CHAOS_RAFTS.map(t=>t[0]))};k++){
    vec3 p=uReliefPhase[k]+r,cellf=floor(p),fr=p-cellf;
    ivec3 cell=ivec3(cellf);
    uint seed=world+uint(k)*1664525u;
${ICE_TRAINS.map(([octave,crests,height,halfWidth,profile,share],i)=>`    if(k==${octave}&&uLandform.y>0.){
      float spacing=wave/${f(crests)},see=1.-smoothstep(.5*spacing,1.1*spacing,1.5*footprint/${f(halfWidth)});
      vec3 A=${i%2?'p1':'p0'};
      float along=dot(A,up),polar=1.-smoothstep(.9,.985,abs(along));
      vec3 s=A-along*up;
      float el=length(s);
      if(see>0.&&el>1e-6&&polar>0.){
        vec2 w=trIceTrain(cell,fr,s/el,${f(crests)},seed+${37+i}u*1664525u);
        float v=see*polar*uLandform.y*smoothstep(${f(1-share-ICE_EDGE)},${f(1-share+ICE_EDGE)},w.x)*trIceProfile(w.y,${f(halfWidth)},${profile});
        h+=${f(height)}*v;marks.xy=max(marks.xy,vec2(v,-v));
      }
    }
`).join('')}    if(k==${CHAOS_FIELD}){
      vec3 u=fr*fr*(3.-2.*fr);
      float field=0.;
      for(int j=0;j<8;j++){
        ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
        vec3 m=mix(1.-u,u,vec3(o));
        field+=m.x*m.y*m.z*float(trFormHash(cell+o,seed+71u*1664525u)>>16)/65535.;
      }
      chaos=uLandform.y*smoothstep(${f(1-CHAOS_SHARE-.08)},${f(1-CHAOS_SHARE+.08)},field);
      h-=${f(CHAOS_SUNK)}*chaos;
    }
${CHAOS_RAFTS.map(([octave,lift,tilt],i)=>`    if(k==${octave}&&chaos>0.){
      float see=1.-smoothstep(.5*wave,1.1*wave,4.*footprint);
      if(see>0.){
        vec2 raft=trRaft(cell,fr,seed+73u*1664525u,${f(lift)},${f(tilt)}*wave);
        h+=see*chaos*raft.x;${i===0?`
        marks.z=see*chaos*(1.-raft.y);`:``}
      }
    }
`).join('')}    up=trReliefTurn*up;p0=trReliefTurn*p0;p1=trReliefTurn*p1;
    r=2.*(trReliefTurn*r);wave*=.5;
  }
  return h;
}
${coldGLSL}${mareGLSL}
// rel and up as trReliefDetail takes them; amp: the relief's amplitude there. The same sum as formsAt.
float trFormsMarked(vec3 rel,vec3 up,float amp,float footprint,float tolerance,out vec4 marks);
float trForms(vec3 rel,vec3 up,float amp,float footprint,float tolerance){
  vec4 marks;
  return trFormsMarked(rel,up,amp,footprint,tolerance,marks);
}
// marks: x on an ice ridge, y in a crack, z on the matrix between chaos rafts, w freshly dug by a young
// crater; each 0..1. What the drawing colours by: formsAt's marks.
float trFormsMarked(vec3 rel,vec3 up,float amp,float footprint,float tolerance,out vec4 marks){
  vec3 up0=up;
  float mare=trMare(up),density=uLandform.x,mantle=(.45+.55*smoothstep(8.,40.,amp))*(1.-${f(1-MARE_YOUNG)}*mare);
  uint world=uint(uLandform.z);
  vec3 r=rel/${f(TOP)};
  vec3 ice;
  float h=trIce(rel,up,footprint,ice),wave=${f(TOP)},hp=0.,rp=1.,wp=0.,fresh=0.;
  for(int k=0;k<=${CRATER_LAST};k++){
    vec3 p=uReliefPhase[k]+r,cellf=floor(p),fr=p-cellf;
    ivec3 cell=ivec3(cellf);
    uint seed=world+uint(k)*1664525u;
    if(density>0.&&k>=${CRATER_FIRST}){
      float see=1.-smoothstep(.25*wave,.55*wave,2.*footprint);
      float hk=0.,rk=1.,wk=0.,f0=0.;
      if(see>0.&&.1*wave>=tolerance)hk=trCraters(cell,fr,up,seed,density,wave,see,hp,rp,wp,rk,wk,f0);
      h+=hp;hp=mantle*see*hk;rp=rk;wp=wk;fresh+=see*f0;
    }
    up=trReliefTurn*up;
    r=2.*(trReliefTurn*r);wave*=.5;
  }
  marks=vec4(ice,min(1.,fresh));
  return h+hp+trCold(rel,up0,amp,footprint)+trWrinkle(rel,up0,mare,footprint);
}
// The large craters in the base ground, metres at a unit direction: the same sum as basinsAt.
uint trFormHashWide(ivec3 c,uint seed){
  uint h=(uint(c.x)*73856093u)^(uint(c.y)*19349663u)^(uint(c.z)*83492791u)^seed;
  h^=h>>16;h*=0x7feb352du;h^=h>>15;h*=0x846ca68bu;h^=h>>16;
  return h;
}
float trBasins(vec3 n,float radiusKm){
  if(uLandform.x<=0.)return 0.;
  float m=radiusKm*1000.,turn=1000.*clamp(16.*1737./radiusKm,3.,30.),h=0.,size=${f(BASIN_CELL)};
  uint world=uint(uLandform.z);
  for(int k=0;k<${BASIN_OCTAVES};k++){
    if(size>.3*m)break;
    vec3 p=n*(m/size),cellf=floor(p),fr=p-cellf;
    ivec3 cell=ivec3(cellf);
    uint seed=world+uint(101+k)*1664525u;
    for(int j=0;j<8;j++){
      ivec3 o=ivec3(j&1,(j>>1)&1,j>>2);
      uint a=trFormHashWide(cell+o,seed),b=trFormAgain(a);
      float present=float(b&65535u)/65535.;
      if(present>=uLandform.x)continue;
      vec3 jitter=vec3(float(a&1023u)/1023.,float((a>>10)&1023u)/1023.,float(a>>20)/4095.)-.5;
      vec3 d=fr-vec3(o)-${f(2*CRATER_JITTER)}*jitter;
      float lift=dot(d,n),across2=dot(d,d)-lift*lift;
      float draw=float(b>>16)/65535.,radius=${f(CRATER_SMALL)}+${f(CRATER_SPAN)}*draw*draw;
      if(across2>=${f(CRATER_EJECTA[1]*CRATER_EJECTA[1])}*radius*radius)continue;
      float near=1.-smoothstep(${f(CRATER_REACH[0])},${f(CRATER_REACH[1])},abs(lift));
      if(near<=0.)continue;
      float D=2.*radius*size,q=D/turn;
      vec4 shape=vec4(${f(CRATER_DEPTH)},${f(CRATER_RIM)},0.,0.);
      if(q>1.){
        shape.x=${f(CRATER_DEPTH)}*pow(q,-.699);shape.y=${f(CRATER_RIM)}*pow(q,-.601);
        shape.z=.55*smoothstep(1.,2.,q);shape.w=.25*shape.x*smoothstep(1.5,3.,q);
      }
      float rho=sqrt(max(0.,across2));
      h+=near*D*trCraterProfile(rho/radius*trCraterWobble(d,lift,n,rho,trFormAgain(b)),present/uLandform.x,shape);
    }
    size*=2.;
  }
  float mare=trMare(n);
  return h*(1.-${f(MARE_FLOOD)}*mare)-${f(MARE_DEPTH)}*mare;
}
${drylandGLSL}// The most the forms add to the relief's bound, metres.
float trFormBound(){
  return (uLandform.x>0.?${f(formBound({craters:1,ice:0}))}:0.)+uLandform.y*${f(formBound({craters:0,ice:1}))}+(uCold.x>0.?${f(coldBound({ice:1,wind:1}))}:0.)+(uMare.x<=1.?${f(WRINKLE_BOUND)}:0.)+trDrylandBound();
}
`

// Relief: ground detail from 6 km down to 0.75 m, the same function at every
// distance. Astra's far field stops at a 345 m octave of 9 m and damps even
// that on low ground, so from 100 m up a plain is featureless to the
// horizon. This adds fourteen octaves, each half the last, anchored to the
// world in metres.
//
// What must hold (see docs/elevate, corrections to change 1):
// - The lattice is interpolated by hand from four texel fetches, with its
//   own analytic gradient: a hardware-filtered read is quantised to 1/256 of
//   a cell and gives grooves, not slopes.
// - Float32 cannot place a metre lattice on a planet. Each octave's lattice
//   position at the camera is computed in doubles on the CPU (reliefPhase)
//   and the shader adds the camera-relative offset.
// - Most land is nearly flat, so the amount of detail is set by the kind of
//   ground and the region, not by slope.
// - One function for every quality level and every player: a level may draw
//   fewer octaves (those under a pixel), never different ones.
//
// The octave sum with a weight carried from octave to octave follows the
// weighted-strength fractal of FastNoise2 (MIT; see CREDITS.md).
import {elevated} from './elevate.js'
import {formsAt,landformGLSL} from './landforms.js'
import {drylandAt,yardangAt,STRATA_FINE} from './drylands.js'
import {lavafieldsGLSL} from './lavafields.js'
import {strataAt} from './strata.js'
const {floor,abs,min,max,sqrt,PI}=Math
export const RELIEF_OCTAVES=14
export const RELIEF_TOP=6144
// Amplitude per octave. Down to 100 m it falls slowly (0.82 a halving:
// plains are flat at 6 km and rolling at 100 m, so slope grows as the scale
// shrinks); under 100 m it falls as 0.6, a little slower than the
// wavelength, so the ground is self-similar but never rougher at a metre
// than at ten.
export const RELIEF_GAIN=.82
export const RELIEF_FINE_GAIN=.6
// How strongly an octave's low ground quiets the finer octaves: valley
// floors stay smooth, slopes and crests carry the detail.
export const RELIEF_WEIGHT=.45
// No detail stands higher than this many times its 6 km amplitude.
export const RELIEF_BOUND=4.6
// A rotation applied between octaves so lattice axes never line up:
// 0.83 rad about (0.48, 0.60, 0.64).
function rotation(){
 const [x,y,z]=[.48,.6,.64],c=Math.cos(.83),s=Math.sin(.83),t=1-c
 return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c].map(v=>Math.fround(v))
}
export const RELIEF_ROT=rotation()
const R=RELIEF_ROT
const turn=(p,o)=>{
 const x=p[0],y=p[1],z=p[2]
 o[0]=R[0]*x+R[1]*y+R[2]*z;o[1]=R[3]*x+R[4]*y+R[5]*z;o[2]=R[6]*x+R[7]*y+R[8]*z
}
// Lattice position of each octave at a world point (metres), modulo the
// lattice's 512-cell period. Computed in doubles, and centred on zero
// (-256..256) before it becomes the shader's floats: a float carries twice
// the fraction of a cell at 128 that it does at 384, and the lattice reads
// the same a whole period away.
export function reliefPhase(x,y,z,out=new Float32Array(RELIEF_OCTAVES*3)){
 const p=[x/RELIEF_TOP,y/RELIEF_TOP,z/RELIEF_TOP],q=[0,0,0]
 for(let k=0;k<RELIEF_OCTAVES;k++){
  for(let j=0;j<3;j++)out[k*3+j]=p[j]-512*floor(p[j]/512+.5)
  turn(p,q);p[0]=2*q[0];p[1]=2*q[1];p[2]=2*q[2]
 }
 return out
}
// Value noise with its gradient. lattice(i,j) is the red channel of the
// terrain noise texture, 0..1; the third axis walks the texture by (37,17).
const cell={v:0,x:0,y:0,z:0,c:new Float64Array(8),f:[0,0,0],u:[0,0,0]}
function noise(px,py,pz,lattice){
 const ix=floor(px),iy=floor(py),iz=floor(pz),fx=px-ix,fy=py-iy,fz=pz-iz
 const ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy),uz=fz*fz*(3-2*fz)
 const a=ix+37*iz,b=iy+17*iz
 const c000=lattice(a,b),c100=lattice(a+1,b),c010=lattice(a,b+1),c110=lattice(a+1,b+1)
 const c001=lattice(a+37,b+17),c101=lattice(a+38,b+17),c011=lattice(a+37,b+18),c111=lattice(a+38,b+18)
 const x00=c000+(c100-c000)*ux,x10=c010+(c110-c010)*ux,x01=c001+(c101-c001)*ux,x11=c011+(c111-c011)*ux
 const y0=x00+(x10-x00)*uy,y1=x01+(x11-x01)*uy
 cell.v=2*(y0+(y1-y0)*uz)-1
 const c=cell.c;c[0]=c000;c[1]=c100;c[2]=c010;c[3]=c110;c[4]=c001;c[5]=c101;c[6]=c011;c[7]=c111
 cell.f[0]=fx;cell.f[1]=fy;cell.f[2]=fz;cell.u[0]=ux;cell.u[1]=uy;cell.u[2]=uz
 const dx0=(c100-c000)+(c110-c010-c100+c000)*uy,dx1=(c101-c001)+(c111-c011-c101+c001)*uy
 cell.x=2*(dx0+(dx1-dx0)*uz)*6*fx*(1-fx)
 cell.y=2*((x10-x00)+(x11-x01-x10+x00)*uz)*6*fy*(1-fy)
 cell.z=2*(y1-y0)*6*fz*(1-fz)
 return cell
}
// The ground's character at a point: all the detail needs to know.
//  amp     metres of the 6 km octave (each finer one RELIEF_GAIN of the last)
//  crease  +1 creased valleys between round hills (stream-cut lowland),
//          0 rolling ground, -1 sharp ridges with smooth valleys (mountain)
//  fine    multiplies the octaves under 100 m: bare rock is rough at a
//          metre, soil and sand are smooth
// Plains carry 6 to 50 m at the 6 km octave by province, uplands up to
// 140 m, and mountains 70 m more with the crease turned to ridges.
export function reliefCharacter(kind,z,mountain,region){
 // z: height over the relief unit (0 sea level .. 1), mountain 0..1,
 // region: a slow noise in -1..1 that makes provinces of plain and hill.
 const province=.3+2.3*smooth(-.45,.55,region)
 if(kind===1){
  const shore=smooth(0,.012,z),up=smooth(.03,.16,z)
  return {amp:shore*(province*(42+60*up)+140*mountain),crease:.75-1.6*smooth(.15,.75,mountain),fine:1-.25*mountain}
 }
 if(kind===2)return {amp:province*26+60*mountain,crease:.35-1.1*mountain,fine:.8+.6*mountain}
 if(kind===6)return {amp:province*11+26*mountain,crease:-.55,fine:.55}
 return {amp:province*15+34*mountain,crease:.05-.6*mountain,fine:.85}
}
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// Height (metres) of the detail at a point given as per-octave lattice
// positions (reliefPhase of the point).
// footprint: metres a pixel covers there; octaves under two pixels fade.
// tolerance: octaves whose amplitude is under it are not worth a march step.
//
// Three things make the sum read as worn land and not as lumps:
// - the crease turns each octave into stream-cut valleys or sharp ridges;
// - slopes already built quiet the finer octaves (1/(1+E*D.D), with D the
//   running sum of octave gradients), so steep faces are swept smooth and
//   detail gathers on crests and benches, as on eroded ground;
// - each octave is read a little downslope of the last (a warp by D), which
//   pulls round forms into spurs and gullies that run with the fall.
// A coarser octave never depends on a finer one, so dropping the octaves
// under a pixel does not move the ones that are drawn.
export const RELIEF_WARP=.16
// Gullies: where the ground already slopes, an octave becomes ribs and
// gullies that run with the fall. Each lattice corner carries a plane wave
// across the slope with its own phase (the corner's lattice value); the
// eight are blended like the noise, so runs break and fork where phases
// disagree. Stripes a cell: RELIEF_RILLS. This is the published idea of
// gradient-aligned erosion noise, written here from scratch.
export const RELIEF_RILLS=1.7
// A gully octave is this deep beside a plain octave of the same scale.
export const RELIEF_RILL_DEPTH=.3
// Elevation 'gullies': a gully is cut only where the ground already falls, read as the running slope of
// the coarser octaves in metres a metre (not the noise's own lattice gradient, which is large on a plain
// too, and drew combed strokes across flat ground and hair over every hillside). A finer octave's ground
// is steeper wherever it is, so the slope a gully needs grows with the octave: it begins at
// GULLY_SLOPE[0] * GULLY_SLOPE[1]^k and is whole at GULLY_SLOPE[2] times that (k = 0 is the 6 km octave).
// Measured on a wet world's land and a dry world, the running slope's median at the 768 m octave is 0.016
// on plains (under 3 degrees across 400 m) and 0.056 on steep ground (over 11 degrees); at the 24 m octave
// 0.04 and 0.21. And where a cell's corners disagree on the wave's phase the gully fades out, where it
// used to sink into a trench along the line where they cancel.
export const GULLY_SLOPE=[.02,1.3,3]
export const gullyStart=k=>GULLY_SLOPE[0]*GULLY_SLOPE[1]**k
export const GULLY_AGREE=[.25,.65]
// A gully's walls steer the finer octaves: the gully term's own gradient joins the running fall line, so a
// finer octave's gullies run down a coarser gully's walls into it, and the network branches where it used
// to comb. This share of the walls' slope is added (1 would let the walls alone set the fall): at 0.35 a
// mountain drew long dead-straight channels and its 4 m roughness doubled; at 0.12 channels converge and fork.
export const GULLY_STEER=.12
const TAU=2*PI
// Elevation 'dunes': wind-laid sand on a dry world's low ground.
//
// A dune field is a train of waves across the wind with a gentle windward
// back and a slip face at the angle sand rests at. Each cell of one of the
// relief's lattices carries DUNE crests of a plane wave along the wind, and
// each lattice corner its own phase, blended as the noise is: where the
// corners agree the crests run straight and tall, and where they disagree
// they bend, fork and die out, as a field's defects do. The wave's phase
// (not its cosine) is kept, so the profile can lean: DUNE_LEE of a spacing
// is slip face. Two trains: dunes about 150 m apart, and small ones about
// 24 m apart riding their backs.
//  [octave of the lattice, crests a cell, share of the full height]
export const DUNE_TRAINS=[[3,5,1],[6,4,.45]]
export const DUNE_LEE=.22
// The blended wave's strength (0 where the corners cancel, 1 where they agree) over which a crest rises to its height.
export const DUNE_FADE=[.1,.5]
// The steepest a slip face stands, rise over run: 33 degrees, dry sand's angle of repose.
export const DUNE_REPOSE=Math.tan(33*PI/180)
// A train's crest height for its spacing, so the slip face's steepest point is at repose
// (the lee is half a cosine, whose steepest slope is pi/2 of its mean).
export const duneHeight=spacing=>DUNE_REPOSE*DUNE_LEE*spacing*2/PI
// The profile across one wave, 0..1 at phase t in 0..1: up the back, down the slip face.
export function duneProfile(t){
 const a=1-DUNE_LEE
 return t<a?.5-.5*Math.cos(PI*t/a):.5+.5*Math.cos(PI*(t-a)/DUNE_LEE)
}
// How much of the ground is sand sea, 0..1, from the world's share and the relief's own
// amplitude there (metres at its 6 km octave): the flattest provinces fill with sand first,
// and the more sand a world has the higher ground it reaches; mountains stand clear.
export const duneShare=(sand,amp)=>sand*(1-smooth(8+20*sand,20+40*sand,amp))
// The relief's turn applied k times: an octave's frame.
function turned(k){
 let m=[1,0,0,0,1,0,0,0,1]
 for(let i=0;i<k;i++){
  const n=new Array(9)
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)n[3*r+c]=R[3*r]*m[c]+R[3*r+1]*m[3+c]+R[3*r+2]*m[6+c]
  m=n.map(v=>Math.fround(v))
 }
 return m
}
export const DUNE_FRAMES=DUNE_TRAINS.map(([k])=>turned(k))
// The dunes' height in metres at a point (its per-octave lattice positions), on ground whose
// outward normal is up, for a sand share 0..1.
export function duneAt(phase,lattice,up,share,footprint=0){
 if(!(share>0))return 0
 // Elevation 'dunefields': the fields' dunes in place of the trains (dunefieldAt).
 if(elevated('dunefields'))return dunefieldAt(phase,lattice,up,share,footprint)
 // The wind blows along the parallels; near a pole it has no direction and the field fades.
 const el=Math.hypot(up[2],up[0])
 const polar=1-smooth(.9,.985,abs(up[1]))
 if(el<1e-6||polar<=0)return 0
 const ex=up[2]/el,ez=-up[0]/el
 let h=0
 for(let i=0;i<DUNE_TRAINS.length;i++){
  const [k,crests,part]=DUNE_TRAINS[i],F=DUNE_FRAMES[i],spacing=RELIEF_TOP/2**k/crests
  const see=1-smooth(.5*spacing,1.1*spacing,2*footprint)
  if(see<=0)continue
  const sx=F[0]*ex+F[2]*ez,sy=F[3]*ex+F[5]*ez,sz=F[6]*ex+F[8]*ez
  const n=noise(phase[k*3],phase[k*3+1],phase[k*3+2],lattice),c=n.c
  const along=TAU*crests*(n.f[0]*sx+n.f[1]*sy+n.f[2]*sz)
  let C=0,S=0
  for(let j=0;j<8;j++){
   const cx=j&1,cy=(j>>1)&1,cz=j>>2
   const w=(cx?n.u[0]:1-n.u[0])*(cy?n.u[1]:1-n.u[1])*(cz?n.u[2]:1-n.u[2])
   const a=along-TAU*crests*(cx*sx+cy*sy+cz*sz)+TAU*c[j]
   C+=w*Math.cos(a);S+=w*Math.sin(a)
  }
  const strength=min(1,sqrt(C*C+S*S)),t=Math.atan2(S,C)/TAU
  // full height wherever the corners' waves mostly agree; a crest sinks to nothing only where they cancel
  h+=see*part*duneHeight(spacing)*smooth(DUNE_FADE[0],DUNE_FADE[1],strength)*duneProfile(t-floor(t))
 }
 return h*share*polar
}
// The fall line: the octaves of FALL_LAST and coarser (cells of 384 m and up) give the relief's slope at the
// scale ice flows over, summed in the world's frame (FALL_BACK[k] turns octave k's frame back) for the forms.
export const FALL_LAST=4
export const FALL_BACK=Array.from({length:FALL_LAST+1},(_,k)=>{
 let m=[1,0,0,0,1,0,0,0,1]
 for(let i=0;i<k;i++){
  const n=new Array(9)
  // m times R transposed
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)n[3*r+c]=m[3*r]*R[3*c]+m[3*r+1]*R[3*c+1]+m[3*r+2]*R[3*c+2]
  m=n
 }
 return m
})
// Elevation 'dunefields' (rides on 'dunes'): sand seas as fields, not as two trains across a world. The
// trains above ran unbroken for kilometres, straight and parallel to every horizon (a comb from 300 m on the
// live site, 2026-12-16): a corner's phase was its lattice value, and the lattice is a smooth value noise, so
// neighbouring corners agreed. With 'dunefields' on:
// - a corner's phase is a hash of the corner, unrelated to its neighbours' (duneHash, trDuneHash);
// - the large train rides the 384 m lattice at 2.5 crests a cell (the same 154 m spacing, twice the corners
//   a crest), so crests fork and end about every two spacings;
// - the wind turns by region, up to DUNE_TURN radians either side of the parallels (duneWind);
// - a sand sea lies in fields with edges and interdune flats (DUNE_FIELD).
// A dune's profile, its height for its spacing, the fade and the sand share are the trains'.
export const DUNEFIELD_TRAINS=[[4,2.5,1],[6,4,.45]]
export const DUNE_TURN=.9
export const DUNE_FIELD=[-.35,.35]
export const DUNEFIELD_FRAMES=DUNEFIELD_TRAINS.map(([k])=>turned(k))
// A corner's own phase, 0..1: 32-bit integer arithmetic, exact in JavaScript and in GLSL ES 3; the lattice
// wraps at 512 cells.
export function duneHash(x,y,z,train){
 let h=Math.imul(x&511,73856093)^Math.imul(y&511,19349663)^Math.imul(z&511,83492791)^Math.imul(train+1,668265263)
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16
 return (h>>>0)/4294967296
}
// The wind over a sand sea at a point and how much of a field stands there: [wind x, y, z (a unit vector along
// the ground), field 0..1]. The wind blows along the parallels, turned about up by region; null near a pole.
export function duneWind(phase,lattice,up){
 const el=Math.hypot(up[2],up[0])
 if(el<1e-6)return null
 const turn=DUNE_TURN*noise(phase[3],phase[4],phase[5],lattice).v,field=smooth(DUNE_FIELD[0],DUNE_FIELD[1],noise(phase[6],phase[7],phase[8],lattice).v)
 // the wind along the parallels, turned about up: e cos + (up x e) sin
 const e0=up[2]/el,e2=-up[0]/el,co=Math.cos(turn),si=Math.sin(turn)
 return [e0*co+up[1]*e2*si,(up[2]*e0-up[0]*e2)*si,e2*co-up[1]*e0*si,field]
}
// The fields' dunes in metres, as duneAt takes its arguments.
export function dunefieldAt(phase,lattice,up,share,footprint=0){
 if(!(share>0))return 0
 const polar=1-smooth(.9,.985,abs(up[1])),w=duneWind(phase,lattice,up)
 if(!w||polar<=0||w[3]<=0)return 0
 const [ex,ey,ez,field]=w
 let h=0
 for(let i=0;i<DUNEFIELD_TRAINS.length;i++){
  const [k,crests,part]=DUNEFIELD_TRAINS[i],F=DUNEFIELD_FRAMES[i],spacing=RELIEF_TOP/2**k/crests
  const see=1-smooth(.5*spacing,1.1*spacing,2*footprint)
  if(see<=0)continue
  const sx=F[0]*ex+F[1]*ey+F[2]*ez,sy=F[3]*ex+F[4]*ey+F[5]*ez,sz=F[6]*ex+F[7]*ey+F[8]*ez
  const n=noise(phase[k*3],phase[k*3+1],phase[k*3+2],lattice),ix=floor(phase[k*3]),iy=floor(phase[k*3+1]),iz=floor(phase[k*3+2])
  const along=TAU*crests*(n.f[0]*sx+n.f[1]*sy+n.f[2]*sz)
  let C=0,S=0
  for(let j=0;j<8;j++){
   const cx=j&1,cy=(j>>1)&1,cz=j>>2
   const wt=(cx?n.u[0]:1-n.u[0])*(cy?n.u[1]:1-n.u[1])*(cz?n.u[2]:1-n.u[2])
   const a=along-TAU*crests*(cx*sx+cy*sy+cz*sz)+TAU*duneHash(ix+cx,iy+cy,iz+cz,i)
   C+=wt*Math.cos(a);S+=wt*Math.sin(a)
  }
  const strength=min(1,sqrt(C*C+S*S)),t=Math.atan2(S,C)/TAU
  h+=see*part*duneHeight(spacing)*smooth(DUNE_FADE[0],DUNE_FADE[1],strength)*duneProfile(t-floor(t))
 }
 return h*share*polar*field
}
export function reliefAt(phase,lattice,character,up,footprint=0,tolerance=0,marks=null){
 const {amp,crease,fine}=character
 const flat=1-abs(crease),vmin=-1+max(crease,0),span=2-abs(crease),wear=.12+.34*min(1,max(0,-crease))
 let h=0,weight=1,a=amp,wave=RELIEF_TOP,dx=0,dy=0,dz=0,ux=up[0],uy=up[1],uz=up[2],coarse=null
 // Elevation 'landforms': the relief's slope in the world's frame, metres a metre, for the forms.
 const grade=character.forms?[0,0,0]:null
 // Elevation 'gullies': the running slope in metres a metre, turned with the octaves' frame as D is.
 const gullies=elevated('gullies')
 let mx=0,my=0,mz=0
 for(let k=0;k<RELIEF_OCTAVES;k++){
  // Elevation 'landforms' on a dry world: the sum of the octaves of 100 m and up, which drylands.js lays as beds.
  if(coarse===null&&wave<STRATA_FINE)coarse=h
  const see=1-smooth(.5*wave,1.1*wave,2*footprint)
  if(see<=0||a<tolerance)break
  const n=noise(phase[k*3]+RELIEF_WARP*dx,phase[k*3+1]+RELIEF_WARP*dy,phase[k*3+2]+RELIEF_WARP*dz,lattice)
  // A crease with a rounded bed, so the gradient has no jump across it.
  const fold=sqrt(n.v*n.v+.0064)
  let v=flat*n.v+crease*fold
  const dv=flat+crease*n.v/fold
  // The fall line: the running gradient without its vertical part.
  const dn=dx*ux+dy*uy+dz*uz,tx=dx-dn*ux,ty=dy-dn*uy,tz=dz-dn*uz,fall=sqrt(tx*tx+ty*ty+tz*tz)
  let gate=k>0?smooth(.5,1.6,fall)*(character.forms?character.forms.rills:1):0,wx=0,wy=0,wz=0
  if(gullies&&gate>0){
   const mn=mx*ux+my*uy+mz*uz
   const t0=gullyStart(k)
   gate=smooth(t0,GULLY_SLOPE[2]*t0,sqrt((mx-mn*ux)**2+(my-mn*uy)**2+(mz-mn*uz)**2))*(character.forms?character.forms.rills:1)
  }
  if(gate>0){
   // Across the slope: up x fall.
   const sx=(uy*tz-uz*ty)/fall,sy=(uz*tx-ux*tz)/fall,sz=(ux*ty-uy*tx)/fall
   const along=TAU*RELIEF_RILLS*(n.f[0]*sx+n.f[1]*sy+n.f[2]*sz),c=n.c
   let sum=0,sin=0
   for(let j=0;j<8;j++){
    const cx=j&1,cy=(j>>1)&1,cz=j>>2
    const w=(cx?n.u[0]:1-n.u[0])*(cy?n.u[1]:1-n.u[1])*(cz?n.u[2]:1-n.u[2])
    const ph=along-TAU*RELIEF_RILLS*(cx*sx+cy*sy+cz*sz)+TAU*c[j]
    sum+=w*Math.cos(ph);if(gullies)sin+=w*Math.sin(ph)
   }
   if(gullies){
    // The blended wave's strength (1 where the corners agree) and its phase: gullies where it agrees.
    const strength=sqrt(sum*sum+sin*sin),agree=smooth(GULLY_AGREE[0],GULLY_AGREE[1],strength),cs=sum/max(strength,1e-6)
    v+=gate*agree*(RELIEF_RILL_DEPTH*(1.6*sqrt(cs*cs+.0036)-.75)-.5*v)
    // The walls' slope across the fall (lattice units): d/dphase of the gully profile, times the wave's rate.
    const wall=GULLY_STEER*gate*agree*RELIEF_RILL_DEPTH*1.6*cs*(-sin/max(strength,1e-6))/sqrt(cs*cs+.0036)*TAU*RELIEF_RILLS
    wx=wall*sx;wy=wall*sy;wz=wall*sz
   }
   // Gully lines where the wave crosses zero; round ribs between.
   else v+=gate*(RELIEF_RILL_DEPTH*(1.6*sqrt(sum*sum+.0036)-.75)-.5*v)
  }
  if(grade&&k<=FALL_LAST){
   const g=a*weight*see*dv/(wave*(1+wear*(dx*dx+dy*dy+dz*dz))),B=FALL_BACK[k]
   grade[0]+=g*(B[0]*n.x+B[1]*n.y+B[2]*n.z);grade[1]+=g*(B[3]*n.x+B[4]*n.y+B[5]*n.z);grade[2]+=g*(B[6]*n.x+B[7]*n.y+B[8]*n.z)
  }
  const scale=a*weight*see*(wave<100?fine:1)/(1+wear*(dx*dx+dy*dy+dz*dz))
  h+=scale*v
  weight*=1-RELIEF_WEIGHT+RELIEF_WEIGHT*min(1,max(0,1.5*(v-vmin)/span))
  if(gullies){
   const q=scale*dv/wave,r=scale/wave,gx=mx+q*n.x+r*wx,gy=my+q*n.y+r*wy,gz=mz+q*n.z+r*wz
   mx=R[0]*gx+R[1]*gy+R[2]*gz;my=R[3]*gx+R[4]*gy+R[5]*gz;mz=R[6]*gx+R[7]*gy+R[8]*gz
  }
  // Add this octave's gradient and turn the sum into the next frame.
  const gx=dx+dv*n.x+wx,gy=dy+dv*n.y+wy,gz=dz+dv*n.z+wz
  dx=R[0]*gx+R[1]*gy+R[2]*gz;dy=R[3]*gx+R[4]*gy+R[5]*gz;dz=R[6]*gx+R[7]*gy+R[8]*gz
  const vx=R[0]*ux+R[1]*uy+R[2]*uz,vy=R[3]*ux+R[4]*uy+R[5]*uz,vz=R[6]*ux+R[7]*uy+R[8]*uz
  ux=vx;uy=vy;uz=vz
  a*=wave>100?RELIEF_GAIN:RELIEF_FINE_GAIN;wave*=.5
 }
 // Elevation 'landforms': a dry world's dry lakes (drylands.js), filled on the coarse sum alone.
 if(character.forms?.playa>0){if(coarse===null)coarse=h;h+=drylandAt(coarse,phase,character.forms,amp)-coarse}
 // Elevation 'dunes': sand lies over the relief of a dry world's flat provinces.
 if(character.sand>0)h+=duneAt(phase,lattice,up,duneShare(character.sand,amp),footprint)
 // Elevation 'landforms': craters and ice tectonics (landforms.js) stand on the relief.
 if(character.forms){
  // the slope's part along the ground
  const t=grade[0]*up[0]+grade[1]*up[1]+grade[2]*up[2]
  grade[0]-=t*up[0];grade[1]-=t*up[1];grade[2]-=t*up[2]
  h+=formsAt(phase,up,character.forms,amp,footprint,tolerance,marks,grade,character.baseFall||null)
 }
 else if(marks)formsAt(phase,up,null,0,0,0,marks)
 // ... and its layered rock, cut into mesas and canyons (strata.js), which marks a cliff and its bed.
 if(character.forms?.strata>0)h+=strataAt(phase,up,character.forms.strata,character.forms.seed,marks)
 else if(marks)strataAt(phase,up,0,0,marks)
 // ... and its yardangs, on bare low ground along the wind (drylands.js).
 if(character.forms?.yardang>0)h+=yardangAt(phase,up,character.forms,amp,character.sand>0?duneShare(character.sand,amp):0,footprint)
 return h
}
const f=v=>{const s=String(Math.fround(v));return /[.e]/.test(s)?s:s+'.'}
export const reliefGLSL=/* glsl */`
uniform vec3 uReliefPhase[${RELIEF_OCTAVES}];
// The character and the detail height (metres) at the point under the eye,
// and the angle one pixel covers.
uniform vec3 uReliefCharacter;
uniform float uReliefGround,uReliefPixel;${elevated('dunes')?`
// The world's share of sand sea, 0..1 (terrain.js's worldSand).
uniform float uReliefSand;`:``}
const mat3 trReliefTurn=mat3(${[0,3,6,1,4,7,2,5,8].map(i=>f(R[i])).join(',')});
// Value noise and its gradient from four fetches, interpolated in full
// shader precision. xyz: gradient, w: value in -1..1. lo and hi: the eight
// corner values (lo: z slice 0 at (0,0),(1,0),(0,1),(1,1); hi: slice 1).
vec4 trReliefNoise(vec3 p,out vec4 lo,out vec4 hi){
  vec3 i=floor(p),f=p-i;
  vec3 u=f*f*(3.-2.*f);
  ivec2 t=ivec2(i.xy)+ivec2(37,17)*int(i.z);
  vec2 a=texelFetch(uTerrainNoise,t&511,0).rg;
  vec2 b=texelFetch(uTerrainNoise,(t+ivec2(1,0))&511,0).rg;
  vec2 c=texelFetch(uTerrainNoise,(t+ivec2(0,1))&511,0).rg;
  vec2 d=texelFetch(uTerrainNoise,(t+ivec2(1,1))&511,0).rg;
  lo=vec4(a.x,b.x,c.x,d.x);hi=vec4(a.y,b.y,c.y,d.y);
  vec2 x0=mix(a,b,u.x),x1=mix(c,d,u.x);
  vec2 y=mix(x0,x1,u.y);
  vec2 dx=mix(b-a,d-c,u.y);
  return vec4(2.*mix(dx.x,dx.y,u.z)*6.*f.x*(1.-f.x),
              2.*mix(x1.x-x0.x,x1.y-x0.y,u.z)*6.*f.y*(1.-f.y),
              2.*(y.y-y.x)*6.*f.z*(1.-f.z),
              2.*mix(y.x,y.y,u.z)-1.);
}
${elevated('dunes')?`// Elevation 'dunes': the same trains as duneAt. p: the point's lattice
// position in the train's octave, s: the wind in that octave's frame.
float trDuneTrain(vec3 p,vec3 s,float crests,float height){
  vec4 lo,hi;
  trReliefNoise(p,lo,hi);
  vec3 f=fract(p),u=f*f*(3.-2.*f);
  float k=${f(TAU)}*crests,along=k*dot(f,s);
  vec4 x=vec4(0.,s.x,s.y,s.x+s.y)*k;
  vec4 a0=along-x+${f(TAU)}*lo,a1=along-x-k*s.z+${f(TAU)}*hi;
  vec4 wx=vec4(1.-u.x,u.x,1.-u.x,u.x)*vec4(1.-u.y,1.-u.y,u.y,u.y);
  float C=dot(wx,cos(a0))*(1.-u.z)+dot(wx,cos(a1))*u.z,S=dot(wx,sin(a0))*(1.-u.z)+dot(wx,sin(a1))*u.z;
  float strength=min(1.,length(vec2(C,S))),t=fract(atan(S,C)/${f(TAU)});
  float profile=t<${f(1-DUNE_LEE)}?.5-.5*cos(${f(PI/(1-DUNE_LEE))}*t):.5+.5*cos(${f(PI/DUNE_LEE)}*(t-${f(1-DUNE_LEE)}));
  return height*smoothstep(${f(DUNE_FADE[0])},${f(DUNE_FADE[1])},strength)*profile;
}
// rel and up as trReliefDetail takes them; amp: the relief's amplitude there.
float ${elevated('dunefields')?`trDuneTrains`:`trDunes`}(vec3 rel,vec3 up,float amp,float footprint){
  float share=uReliefSand*(1.-smoothstep(8.+20.*uReliefSand,20.+40.*uReliefSand,amp));
  if(share<=0.)return 0.;
  float el=length(up.zx),polar=1.-smoothstep(.9,.985,abs(up.y));
  if(el<1e-6||polar<=0.)return 0.;
  vec3 wind=vec3(up.z,0.,-up.x)/el;
  float h=0.;
${DUNE_TRAINS.map(([k,crests,part],i)=>{
 const spacing=RELIEF_TOP/2**k/crests,F=DUNE_FRAMES[i]
 return `  {
    float see=1.-smoothstep(${f(.5*spacing)},${f(1.1*spacing)},2.*footprint);
    const mat3 frame=mat3(${[0,3,6,1,4,7,2,5,8].map(j=>f(F[j])).join(',')});
    if(see>0.)h+=see*trDuneTrain(uReliefPhase[${k}]+${f(2**k/RELIEF_TOP)}*(frame*rel),frame*wind,${f(crests)},${f(part*duneHeight(spacing))});
  }
`}).join('')}  return h*share*polar;
}
${elevated('dunefields')?`// Elevation 'dunefields': the same fields as dunefieldAt.
float trDuneHash(ivec3 c,int train){
  uint h=(uint(c.x&511)*73856093u)^(uint(c.y&511)*19349663u)^(uint(c.z&511)*83492791u)^(uint(train+1)*668265263u);
  h^=h>>16;h*=0x7feb352du;h^=h>>15;h*=0x846ca68bu;h^=h>>16;
  return float(h)/4294967296.;
}
float trDunefieldTrain(vec3 p,vec3 s,float crests,float height,int train){
  ivec3 c=ivec3(floor(p));
  vec4 lo=vec4(trDuneHash(c,train),trDuneHash(c+ivec3(1,0,0),train),trDuneHash(c+ivec3(0,1,0),train),trDuneHash(c+ivec3(1,1,0),train));
  vec4 hi=vec4(trDuneHash(c+ivec3(0,0,1),train),trDuneHash(c+ivec3(1,0,1),train),trDuneHash(c+ivec3(0,1,1),train),trDuneHash(c+ivec3(1,1,1),train));
  vec3 f=fract(p),u=f*f*(3.-2.*f);
  float k=${f(TAU)}*crests,along=k*dot(f,s);
  vec4 x=vec4(0.,s.x,s.y,s.x+s.y)*k;
  vec4 a0=along-x+${f(TAU)}*lo,a1=along-x-k*s.z+${f(TAU)}*hi;
  vec4 wx=vec4(1.-u.x,u.x,1.-u.x,u.x)*vec4(1.-u.y,1.-u.y,u.y,u.y);
  float C=dot(wx,cos(a0))*(1.-u.z)+dot(wx,cos(a1))*u.z,S=dot(wx,sin(a0))*(1.-u.z)+dot(wx,sin(a1))*u.z;
  float strength=min(1.,length(vec2(C,S))),t=fract(atan(S,C)/${f(TAU)});
  float profile=t<${f(1-DUNE_LEE)}?.5-.5*cos(${f(PI/(1-DUNE_LEE))}*t):.5+.5*cos(${f(PI/DUNE_LEE)}*(t-${f(1-DUNE_LEE)}));
  return height*smoothstep(${f(DUNE_FADE[0])},${f(DUNE_FADE[1])},strength)*profile;
}
float trDunes(vec3 rel,vec3 up,float amp,float footprint){
  float share=uReliefSand*(1.-smoothstep(8.+20.*uReliefSand,20.+40.*uReliefSand,amp));
  if(share<=0.)return 0.;
  float el=length(up.zx),polar=1.-smoothstep(.9,.985,abs(up.y));
  if(el<1e-6||polar<=0.)return 0.;
  vec4 lo,hi;
  vec3 r1=2.*(trReliefTurn*(rel/${f(RELIEF_TOP)})),r2=2.*(trReliefTurn*r1);
  float turn=${f(DUNE_TURN)}*trReliefNoise(uReliefPhase[1]+r1,lo,hi).w,field=smoothstep(${f(DUNE_FIELD[0])},${f(DUNE_FIELD[1])},trReliefNoise(uReliefPhase[2]+r2,lo,hi).w);
  if(field<=0.)return 0.;
  vec3 e=vec3(up.z,0.,-up.x)/el,wind=e*cos(turn)+cross(up,e)*sin(turn);
  float h=0.;
${DUNEFIELD_TRAINS.map(([k,crests,part],i)=>{
 const spacing=RELIEF_TOP/2**k/crests,F=DUNEFIELD_FRAMES[i]
 return `  {
    float see=1.-smoothstep(${f(.5*spacing)},${f(1.1*spacing)},2.*footprint);
    const mat3 frame=mat3(${[0,3,6,1,4,7,2,5,8].map(j=>f(F[j])).join(',')});
    if(see>0.)h+=see*trDunefieldTrain(uReliefPhase[${k}]+${f(2**k/RELIEF_TOP)}*(frame*rel),frame*wind,${f(crests)},${f(part*duneHeight(spacing))},${i});
  }
`}).join('')}  return h*share*polar*field;
}
`:``}// The most the dunes add to the relief's bound, metres.
float trDuneBound(){return uReliefSand*${f(DUNE_TRAINS.reduce((n,[k,crests,part])=>n+part*duneHeight(RELIEF_TOP/2**k/crests),0))};}
`:``}${elevated('landforms')?landformGLSL:``}// character: x amp (metres at the 6 km octave), y crease, z fine.
// rel: metres from the datum point under the eye to the point's.
// up: the planet's outward normal there.
// Returns the detail's height in metres; the same sum as reliefAt.
float trReliefDetail(vec3 rel,vec3 up,vec3 character,float footprint,float tolerance){
  float amp=character.x,crease=character.y;
  float flatness=1.-abs(crease),vmin=-1.+max(crease,0.),span=2.-abs(crease),wear=.12+.34*clamp(-crease,0.,1.);
  float weight=1.,a=amp,wave=${f(RELIEF_TOP)},h=0.;${elevated('dunes')||elevated('landforms')?`
  vec3 rel0=rel,up0=up;`:``}${elevated('landforms')?`
  vec3 grade=vec3(0.);mat3 back=mat3(1.);`:``}
  const float rill=${f(2*PI*RELIEF_RILLS)};
  vec3 r=rel/wave,D=vec3(0.);${elevated('gullies')?`
  vec3 M=vec3(0.);`:``}
  vec4 lo,hi;${elevated('landforms')?`
  float coarse=0.;bool laid=false;`:``}
  for(int k=0;k<${RELIEF_OCTAVES};k++){${elevated('landforms')?`
    if(!laid&&wave<${f(STRATA_FINE)}){coarse=h;laid=true;}`:``}
    float see=1.-smoothstep(.5*wave,1.1*wave,2.*footprint);
    if(see<=0.||a<tolerance)break;
    vec3 p=uReliefPhase[k]+r+${f(RELIEF_WARP)}*D;
    vec4 n=trReliefNoise(p,lo,hi);
    float fold=sqrt(n.w*n.w+.0064),v=flatness*n.w+crease*fold,dv=flatness+crease*n.w/fold;
    vec3 T=D-dot(D,up)*up;
    ${elevated('gullies')?`vec3 W=vec3(0.);
    `:``}float fall=length(T),gate=k>0?smoothstep(.5,1.6,fall)${elevated('landforms')?`*uLandform.w`:``}:0.;
${elevated('gullies')?`    if(gate>0.){vec3 Mt=M-dot(M,up)*up;float t0=${f(GULLY_SLOPE[0])}*pow(${f(GULLY_SLOPE[1])},float(k));gate=smoothstep(t0,${f(GULLY_SLOPE[2])}*t0,length(Mt))${elevated('landforms')?`*uLandform.w`:``};}
`:``}    if(gate>0.){
      // Gullies across the fall line: a plane wave from each corner.
      vec3 s=cross(up,T)/fall,f=fract(p),u=f*f*(3.-2.*f);
      float along=rill*dot(f,s);
      vec4 x=vec4(0.,s.x,s.y,s.x+s.y)*rill;
      vec4 c0=cos(along-x+${f(2*PI)}*lo),c1=cos(along-x-rill*s.z+${f(2*PI)}*hi);
      vec4 wx=vec4(1.-u.x,u.x,1.-u.x,u.x)*vec4(1.-u.y,1.-u.y,u.y,u.y);
      float sum=dot(wx,c0)*(1.-u.z)+dot(wx,c1)*u.z;
${elevated('gullies')?`      vec4 s0=sin(along-x+${f(2*PI)}*lo),s1=sin(along-x-rill*s.z+${f(2*PI)}*hi);
      float sn=dot(wx,s0)*(1.-u.z)+dot(wx,s1)*u.z,strength=length(vec2(sum,sn)),cs=sum/max(strength,1e-6);
      float agree=smoothstep(${f(GULLY_AGREE[0])},${f(GULLY_AGREE[1])},strength);
      v+=gate*agree*(${f(RELIEF_RILL_DEPTH)}*(1.6*sqrt(cs*cs+.0036)-.75)-.5*v);
      W=s*(${f(GULLY_STEER*RELIEF_RILL_DEPTH*1.6*2*Math.PI*RELIEF_RILLS)}*gate*agree*cs*(-sn/max(strength,1e-6))/sqrt(cs*cs+.0036));
`:`      v+=gate*(${f(RELIEF_RILL_DEPTH)}*(1.6*sqrt(sum*sum+.0036)-.75)-.5*v);
`}    }
${elevated('landforms')?`    if(k<=${FALL_LAST}){grade+=back*(a*weight*see*dv/(wave*(1.+wear*dot(D,D)))*n.xyz);back=back*transpose(trReliefTurn);}
`:``}${elevated('gullies')?`    float scale=a*weight*see*(wave<100.?character.z:1.)/(1.+wear*dot(D,D));
    h+=scale*v;
    M=trReliefTurn*(M+(scale*dv/wave)*n.xyz+(scale/wave)*W);
`:`    h+=a*weight*see*(wave<100.?character.z:1.)*v/(1.+wear*dot(D,D));
`}    weight*=${f(1-RELIEF_WEIGHT)}+${f(RELIEF_WEIGHT)}*clamp(1.5*(v-vmin)/span,0.,1.);
    D=trReliefTurn*(D+dv*n.xyz${elevated('gullies')?`+W`:``});
    up=trReliefTurn*up;
    a*=wave>100.?${f(RELIEF_GAIN)}:${f(RELIEF_FINE_GAIN)};wave*=.5;
    r=2.*(trReliefTurn*r);
  }${elevated('landforms')?`
  if(uDryland.x>0.){
    if(!laid)coarse=h;
    h+=trDryland(coarse,rel0,amp)-coarse;
  }`:``}${elevated('dunes')?`
  h+=trDunes(rel0,up0,amp,footprint);`:``}${elevated('landforms')?`
  h+=trForms(rel0,up0,amp,footprint,tolerance,grade-dot(grade,up0)*up0+trBaseFall);
  vec2 beds;
  h+=trStrata(rel0,up0,beds);
  h+=trYardangs(rel0,up0,amp,${elevated('dunes')?`uReliefSand*(1.-smoothstep(8.+20.*uReliefSand,20.+40.*uReliefSand,amp))`:`0.`},footprint);`:``}
  return h;
}
// The slope of the detail at rel, metres per metre, tangent to up: three
// sums a reach apart. The cover and weather passes read the ground's slope
// here; its CPU twin is reliefSlope in terrain.js.
vec3 trReliefSlope(vec3 rel,vec3 up,vec3 character,float footprint){
  vec3 east=normalize(cross(up,vec3(.31,.82,.48))),north=cross(up,east);
  float reach=max(.12,.75*footprint);
  float centre=trReliefDetail(rel,up,character,footprint,0.);
  return (east*(trReliefDetail(rel+east*reach,up,character,footprint,0.)-centre)+north*(trReliefDetail(rel+north*reach,up,character,footprint,0.)-centre))/reach;
}
${elevated('lavafields')?lavafieldsGLSL:``}// The same rule as reliefCharacter on the CPU (and, on a molten world, lavafields.js's lavaCharacter).
vec3 trReliefCharacter(float kind,float z,float mountain,float region){${elevated('lavafields')?`
  if(kind==2.&&uClimate>1100.)return trLavaCharacter(z,mountain,region);`:``}
  float province=.3+2.3*smoothstep(-.45,.55,region);
  if(kind==1.){
    float shore=smoothstep(0.,.012,z),up=smoothstep(.03,.16,z);
    return vec3(shore*(province*(42.+60.*up)+140.*mountain),.75-1.6*smoothstep(.15,.75,mountain),1.-.25*mountain);
  }
  if(kind==2.)return vec3(province*26.+60.*mountain,.35-1.1*mountain,.8+.6*mountain);
  if(kind==6.)return vec3(province*11.+26.*mountain,-.55,.55);
  return vec3(province*15.+34.*mountain,.05-.6*mountain,.85);
}
`

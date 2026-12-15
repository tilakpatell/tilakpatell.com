// Relief on generated terrain. Keep the CPU contact and fragment profiles
// in lockstep. The atlas DEM is left untouched on mapped planets.
import {elevated} from './elevate.js'
const {abs,max,min,sin}=Math
// strike, align: with plates, the signed distance to the plate boundary in
// relief units (positive on the overriding side) and how far the divide
// follows it (0: the baseline free divide). Signed, the ridges carry on
// across the boundary instead of folding back into a valley along it.
// The main crest stands about 60 km in from the boundary and wanders
// 20 to 40 km either way along the belt; parallel sub-ranges follow it at
// 40 to 60 km spacing, lower with distance, and die out and restart along
// the strike (en echelon) so the belt breaks into segments and foothills.
// A massif under the crests and two orders of winding gorges dissect it.
export function mountainRange(x,y,z,H,h,s,amount,noise,smooth,strike=0,align=0){
  // Rotate before folding so multiple ridges can share the same curved
  // structural axis. Lengths are in terrain-relief units (8.5 km on Pelara).
  const a=.8*x-.6*z,b=.36*x+.8*y+.48*z,c=.48*x-.6*y+.64*z
  const bend=noise(.049*a+s,.049*b-s,.049*c+2.*s)
  const fault=noise(.126*a+2.*s,.126*b+s,.126*c-s)
  const u=a+.92*bend+.24*fault,v=b-.73*bend+.37*fault,w=c+.72*fault+.23*bend
  const axis=noise(.22*u+s,.068*v-s,.159*w+2.*s)
  const cross=noise(.24*v+2.*s,.36*w+s,.206*u-s)
  const corr=noise(.88*u+s,.62*v-s,.76*w+2.*s)
  let seam=axis+.211*fault+.082*corr
  if(align>0){
    const meander=noise(.083*a-s,.083*b+2.*s,.083*c+s)
    const off=strike+2.4*bend+1.3*meander+1.1*fault-7.
    const foot=.5*smooth(1.5,19.,abs(off))+.42*max(0.,noise(.13*b+s,.13*c-s,.13*a)+.25)
    seam+=.8*align*(.62*sin(.571*(1.+.28*meander)*off)+foot-seam)
  }
  const flank=abs(seam)*1.94
  const spine=max(0.,1.-flank)
  // Branch lines intersect the divide obliquely. The same tributary that
  // scallops a saddle cuts a deeper cirque further down its parent wall.
  const spur=abs(cross+.41*seam+.18*corr)
  const saddle=smooth(.03,.43,spur)
  const ice=smooth(.36,.76,h+.27*abs(y*H))
  const valley=smooth(.09,.61,flank)*(1.-smooth(.062+.086*ice,.45,spur))
  const head=spine*spine*(.252+.16*saddle+.048*fault)
  const buttress=max(0.,1.-2.9*abs(spur-.39))*(.043+.106*spine)
  const chip=noise(2.9*w+s,3.8*u-s,2.23*v+2.*s)
  const rib=1.-min(1.,abs(corr+.24*chip+.32*seam))
  const cleft=abs(noise(8.2*u+s,6.7*v-s,9.1*w+2.*s)+.31*chip)
  const face=(.018+.069*spine)*(rib*rib-.43)+(.39-cleft)*.013
  const cut=(.122+.046*ice)*valley
  let delta=head+buttress+face-cut-.025
  if(align>0){
    // A belt is a massif cut by its drainage: broad shoulders under the
    // crests and two orders of gorges that wind across them, deepest on
    // the flanks and shallow on the divides.
    const g1=abs(noise(.31*u-s,.27*v+2.*s,.35*w+s)+.35*fault)
    const g2=abs(noise(.83*v+s,.77*w-s,.91*u+2.*s)+.3*chip)
    const gorge=(.1*(1.-smooth(0.,.17,g1))+.05*(1.-smooth(0.,.13,g2)))*(.35+.65*smooth(.05,.7,flank))
    delta+=align*(.12*max(0.,1.-.75*flank)-gorge)
  }
  const rise=h+amount*delta
  return rise>.93?.93+(rise-.93)/(1.+(rise-.93)*6.):rise
}
export const rangeGLSL=/* glsl */`
float mountainRange(float x,float y,float z,float H,float h,float s,float amount${elevated('plates')?`,float edge,float align`:``}){
  // Rotate before folding so multiple ridges can share the same curved;
  // structural axis. Lengths are in terrain-relief units (8.5 km on Pelara).;
  float a=.8*x-.6*z,b=.36*x+.8*y+.48*z,c=.48*x-.6*y+.64*z;
  float bend=trN(vec3(.049*a+s,.049*b-s,.049*c+2.*s));
  float fault=trN(vec3(.126*a+2.*s,.126*b+s,.126*c-s));
  float u=a+.92*bend+.24*fault,v=b-.73*bend+.37*fault,w=c+.72*fault+.23*bend;
  float axis=trN(vec3(.22*u+s,.068*v-s,.159*w+2.*s));
  float strike=trN(vec3(.24*v+2.*s,.36*w+s,.206*u-s));
  float corr=trN(vec3(.88*u+s,.62*v-s,.76*w+2.*s));
  float seam=axis+.211*fault+.082*corr;
${elevated('plates')?`  float meander=trN(vec3(.083*a-s,.083*b+2.*s,.083*c+s));
  float off=edge+2.4*bend+1.3*meander+1.1*fault-7.;
  float foot=.5*smoothstep(1.5,19.,abs(off))+.42*max(0.,trN(vec3(.13*b+s,.13*c-s,.13*a))+.25);
  seam+=.8*align*(.62*sin(.571*(1.+.28*meander)*off)+foot-seam);
`:``}  float flank=abs(seam)*1.94;
  float spine=max(0.,1.-flank);
  // Branch lines intersect the divide obliquely. The same tributary that;
  // scallops a saddle cuts a deeper cirque further down its parent wall.;
  float spur=abs(strike+.41*seam+.18*corr);
  float saddle=smoothstep(.03,.43,spur);
  float ice=smoothstep(.36,.76,h+.27*abs(y*H));
  float valley=smoothstep(.09,.61,flank)*(1.-smoothstep(.062+.086*ice,.45,spur));
  float head=spine*spine*(.252+.16*saddle+.048*fault);
  float buttress=max(0.,1.-2.9*abs(spur-.39))*(.043+.106*spine);
  float chip=trN(vec3(2.9*w+s,3.8*u-s,2.23*v+2.*s));
  float rib=1.-min(1.,abs(corr+.24*chip+.32*seam));
  float cleft=abs(trN(vec3(8.2*u+s,6.7*v-s,9.1*w+2.*s))+.31*chip);
  float face=(.018+.069*spine)*(rib*rib-.43)+(.39-cleft)*.013;
  float cut=(.122+.046*ice)*valley;
  float delta=head+buttress+face-cut-.025;
${elevated('plates')?`  float g1=abs(trN(vec3(.31*u-s,.27*v+2.*s,.35*w+s))+.35*fault);
  float g2=abs(trN(vec3(.83*v+s,.77*w-s,.91*u+2.*s))+.3*chip);
  float gorge=(.1*(1.-smoothstep(0.,.17,g1))+.05*(1.-smoothstep(0.,.13,g2)))*(.35+.65*smoothstep(.05,.7,flank));
  delta+=align*(.12*max(0.,1.-.75*flank)-gorge);
`:``}  float rise=h+amount*delta;
  return rise>.93?.93+(rise-.93)/(1.+(rise-.93)*6.):rise;
}
`

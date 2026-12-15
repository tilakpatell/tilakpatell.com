// Relief on generated terrain. Keep the CPU contact and fragment profiles
// in lockstep. The atlas DEM is left untouched on mapped planets.
const {abs,max,min}=Math
export function mountainRange(x,y,z,H,h,s,amount,noise,smooth){
  // Rotate before folding so multiple ridges can share the same curved
  // structural axis. Lengths are in terrain-relief units (8.5 km on Pelara).
  const a=.8*x-.6*z,b=.36*x+.8*y+.48*z,c=.48*x-.6*y+.64*z
  const bend=noise(.049*a+s,.049*b-s,.049*c+2.*s)
  const fault=noise(.126*a+2.*s,.126*b+s,.126*c-s)
  const u=a+.92*bend+.24*fault,v=b-.73*bend+.37*fault,w=c+.72*fault+.23*bend
  const axis=noise(.22*u+s,.068*v-s,.159*w+2.*s)
  const cross=noise(.24*v+2.*s,.36*w+s,.206*u-s)
  const corr=noise(.88*u+s,.62*v-s,.76*w+2.*s)
  const seam=axis+.211*fault+.082*corr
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
  const delta=head+buttress+face-cut-.025
  const rise=h+amount*delta
  return rise>.93?.93+(rise-.93)/(1.+(rise-.93)*6.):rise
}
export const rangeGLSL=/* glsl */`
float mountainRange(float x,float y,float z,float H,float h,float s,float amount){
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
  float flank=abs(seam)*1.94;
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
  float rise=h+amount*delta;
  return rise>.93?.93+(rise-.93)/(1.+(rise-.93)*6.):rise;
}
`

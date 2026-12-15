// Use the fractional position of the receiver to weight three consecutive
// comparisons on each axis. The outgoing and incoming taps have zero
// weight at a texel crossing, eliminating grid-shaped jumps on water.
export function leafShadow(sampler,bias){
 return `
  vec2 tPCF=sc.xy*2048.,fPCF=fract(tPCF)-.5;
  vec2 uvPCF=(floor(tPCF)+.5)/2048.;
  vec2 loPCF=.5*(.5-fPCF)*(.5-fPCF),hiPCF=.5*(.5+fPCF)*(.5+fPCF);
  vec2 midPCF=1.-loPCF-hiPCF;
  vec3 wx=vec3(loPCF.x,midPCF.x,hiPCF.x),wy=vec3(loPCF.y,midPCF.y,hiPCF.y);
  float occ=0.;
  for(int ix=0;ix<3;ix++)for(int iy=0;iy<3;iy++){
    vec2 probeUV=uvPCF+vec2(ix-1,iy-1)/2048.;
    occ+=wx[ix]*wy[iy]*step(sc.z-${bias},textureLod(${sampler},probeUV,0.).r);
  }`
}

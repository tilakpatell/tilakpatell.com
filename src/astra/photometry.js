// Relative to the solar constant. Use the current heliocentric distance for
// the Solar System, the illustrated orbital radius for extrasolar systems.
// Temperature and radius sometimes represent catalogue estimates.
const R_SUN = 695700, T_SUN = 5772, AU_KM = 149597870.7
const bands = [610, 550, 460]
const spectralRef = bands.map(nm => Math.expm1(1.438777e7/(nm*T_SUN)))
export function surfaceLight(body) {
  const host = body.star || body.primary?.star
  const radius = (host?.r || R_SUN) / R_SUN
  const K = Math.max(1200, Math.min(50000,host?.temp || T_SUN))
  const distance = host
    ? (body.localPos?.length?.()/AU_KM || body.primary?.axis || body.axis)
    : body.pos?.length?.()/AU_KM
  const irradiance = distance > 0
    ? (radius / distance)**2 * (K/T_SUN)**4
    : body.eq ? (body.eq/255)**4 : 1
  // The eye/camera compensates for most of the inverse-square falloff.
  // Leave part of the difference visible, bounded even on extreme orbits.
  const stops = Math.log2(Math.max(1e-12,irradiance))
  const gain = 2**(.77*Math.tanh(stops*.11))
  // Three-band Planck ratios with partial chromatic adaptation. The solar
  // reference is neutral and the photopic luma remains equal to gain.
  const rgb = bands.map((nm,i) =>
    (spectralRef[i]/Math.expm1(1.438777e7/(nm*K)))**.52)
  const y = .2126*rgb[0] + .7152*rgb[1] + .0722*rgb[2]
  return rgb.map(c => gain*c/y)
}

export const photometryGLSL = /* glsl */ `
float trPow5(float x) {float x2=x*x; return x2*x2*x;}
float trFresnel(float cosine,float f0) {
  return f0+(1.-f0)*trPow5(1.-clamp(cosine,0.,1.));
}
// Height-correlated Smith visibility and GGX. Units use a unit-reflectance
// Lambert surface at normal incidence as reference (pi cancels). A finite
// stellar disk broadens the lobe while preserving its integrated energy.
float trSpec(vec3 n,vec3 v,vec3 l,float alpha,float f0) {
  float nl=dot(n,l),nv=dot(n,v);
  if(nl<=0.||nv<=0.)return 0.;
  vec3 halfSum=v+l;
  vec3 h=halfSum*inversesqrt(max(1.e-10,dot(halfSum,halfSum)));
  float nh=clamp(dot(n,h),0.,1.);
  float a2=max(.00064,alpha*alpha+.25*uSunSize*uSunSize);
  float d=1.-nh*nh+nh*nh*a2;
  float D=a2/(d*d);
  float F=trFresnel(dot(v,h),f0);
  float G=nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl);
  return min(24.,D*F*.5*nl/max(1.e-6,G));
}
// Rough dielectric diffuse term, including a broad retroreflective lobe
// and reduced substrate response near grazing angles.
float trDiffuse(vec3 n,vec3 v,vec3 l,float alpha,float f0) {
  float nv=clamp(dot(n,v),0.,1.),nl=clamp(dot(n,l),0.,1.);
  float fl=trPow5(1.-nl),fv=trPow5(1.-nv);
  float retro=sqrt(alpha)*max(0.,1.+dot(l,v));
  return nl*(1.-f0)*((1.-.5*fl)*(1.-.5*fv)
           +retro*(fl+fv+fl*fv*(retro-1.)))/(1.+.12*alpha);
}
`

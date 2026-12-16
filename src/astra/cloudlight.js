// The sunlight inside a cloud that has scattered many times: two streams.
//
// A droplet scatters nearly everything it meets and absorbs almost none, so a
// thick cloud does not dim the sun, it turns it round: the top of a deep deck
// sends most of the light back (a white top, as bright as snow) and the base
// lets the rest through as a grey, even light. The first scatterings keep the
// sun's direction (air.js's phase lobes); everything after is this.
//
// A point in the cloud stands tauSun of cloud from the sun and has tauBelow
// more beyond it, both along the sun's ray. For scattering without loss the
// two-stream answer is closed (Meador and Weaver 1980, the conservative
// case): with b = (1 - g) / 2 and t = tauSun + tauBelow,
//   back    = b tauBelow / (1 + b t)             light heading back to the sun
//   onward  = (1 + b tauBelow) / (1 + b t)       light heading on, the beam included
// each as a share of the sun on the cloud. onward - back = 1 / (1 + b t) at
// every depth: what goes in at the top comes out of the bottom or back out of
// the top, and nothing is made or lost. At the top back is the cloud's albedo,
// b t / (1 + b t): 0.43 for an optical depth of 10, 0.69 for 30, 0.88 for 100.
//
// tests/cloudlight.mjs holds the JavaScript; the GLSL below is the same lines.
export const CLOUD_BETA=.075 // (1 - g) / 2 with g = .85, a water cloud's asymmetry
export function cloudStreams(tauSun,tauBelow,beta=CLOUD_BETA){
  const whole=1+beta*(tauSun+tauBelow),beam=Math.exp(-tauSun)
  return {
    back:beta*tauBelow/whole,
    // the beam is drawn by the first scatterings: what is left is diffuse
    onward:Math.max(0,(1+beta*tauBelow)/whole-beam),
    beam,
  }
}
export function cloudAlbedo(tau,beta=CLOUD_BETA){return beta*tau/(1+beta*tau)}
export const cloudLightGLSL=`
// The light that has scattered many times (cloudlight.js): x heads back
// toward the sun, y heads on, the beam left out.
const float cloudBeta=${CLOUD_BETA.toFixed(3)};
vec2 cloudStreams(float tauSun,float tauBelow){
  float whole=1.+cloudBeta*(tauSun+tauBelow);
  return vec2(cloudBeta*tauBelow/whole,max(0.,(1.+cloudBeta*tauBelow)/whole-exp(-tauSun)));
}
`

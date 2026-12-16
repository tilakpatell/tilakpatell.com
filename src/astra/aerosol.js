// The air's haze: how much aerosol a world's air holds, and where (behind the
// switch 'air').
//
// Astra's aerosol column was 0.010 + 0.04 x haze: 0.016 on an Earth-like
// world, a South Pole's air (0.012 to 0.025 at 500 nm, Shaw 1982, as cited in
// Holben et al.'s AERONET work) on every world. So a clear day saw 175 km, the far land kept
// its contrast to the horizon and met the sky in a line, where a real clear
// day sees 30 to 60 km and the far land melts into the haze. The measured
// column instead:
//
//   - the global mean mid-visible aerosol optical depth is 0.12 (MACv2,
//     Kinne 2019; 0.13 in MAC-v1, Kinne et al. 2013); over the oceans 0.11 at
//     500 nm (the mean of AERONET's island sites); over Antarctica 0.012 to
//     0.025;
//   - so a world's column is AEROSOL.base + AEROSOL.perHaze x its haze: an
//     Earth-like world (haze 0.15) 0.12, the cleanest (haze 0) 0.03, Mars's
//     dusty air (0.51) 0.34, in the range its rovers measure between storms
//     (0.3 to 0.6);
//   - where it lies: over snow and ice the air is cleaner (the polar sites'
//     0.02 to 0.08 against 0.12: AEROSOL.snow takes three fifths off), and in
//     damp air the particles swell with the water they take up (hygroscopic
//     growth, a factor of 1.5 to 2 at 85 to 90 % humidity: Hänel 1976,
//     Kotchenruther et al. 1999; AEROSOL.humid adds seven tenths at the
//     climate's most humid);
//   - the dust, the rain and the forest's own haze stay as air.js has them.
//
// Its colour: a haze scatters blue more than red, by the Ångström exponent
// (tau proportional to wavelength^-alpha), which is why far hills are blue.
// MAC-v1 splits the mean column almost in half between particles under 1 um
// (0.06) and over (0.07); a column of fine particles alone has an exponent
// near 1.5 to 2 and one of coarse near 0 to 0.5, so their sum near 1:
// AEROSOL.angstrom. Astra's three channels stand near 680, 550 and 440 nm
// (its Earth's molecular column, 0.052, 0.122, 0.296, goes as wavelength^-4.08
// across them, Bucholtz 1995's slope), so the column a channel is
// aerosolSpectrum's share of the green one. Dust and rain keep their own
// colour (air.js's airDustTint) and none of this.
//
// The column scales with the air's density as before (by its molecular
// column against Earth's, sqrt(ray.g / 0.122)). Its scale height stays the
// air's over 6.25 (1.6 km on an Earth): the boundary layer.
//
//   aerosolColumn(haze, rayG) → the world's column (the tables' `mie`)
//   aerosolHere(column, { snow, humid }) → the column where the eye is
//   visibilityKm(column, rayG, scaleKm) → Koschmieder's visibility at the ground, km
//   aerosolSpectrum → [red, green, blue]: a channel's column over the green one's
//   aerosolGLSL → the place's background column (without the gas's sqrt), the shader's twin of both
export const AEROSOL=Object.freeze({base:.03,perHaze:.6,snow:.6,humid:.7,angstrom:1,nm:Object.freeze([680,550,440])})
export const aerosolSpectrum=Object.freeze(AEROSOL.nm.map(l=>(l/550)**-AEROSOL.angstrom))
const {sqrt,max,min}=Math
const sat=x=>min(1,max(0,x))
export function aerosolColumn(haze=.15,rayG=.122){
  return (AEROSOL.base+AEROSOL.perHaze*max(0,haze))*sqrt(max(0,rayG)/.122)
}
export function aerosolHere(column,{snow=0,humid=0}={}){
  return column*(1-AEROSOL.snow*sat(snow))*(1+AEROSOL.humid*sat(humid))
}
// 3.912 over the extinction per km at the ground (2 % contrast), the gas's
// (rayG per scale height) and the aerosol's (its column x 6.25 per scale height)
export function visibilityKm(column,rayG=.122,scaleKm=9.94){
  return 3.912/((rayG+6.25*column)/scaleKm)
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
// uCirrus.x the world's haze, uRegion.x the place's snow, uRegion.w its damp
export const aerosolGLSL=/* glsl */`(${f(AEROSOL.base)}+${f(AEROSOL.perHaze)}*uCirrus.x)*(1.-${f(AEROSOL.snow)}*clamp(uRegion.x,0.,1.))*(1.+${f(AEROSOL.humid)}*clamp(uRegion.w,0.,1.))`
// The haze's colour on what a sample holds: the background's share of the
// column takes the spectrum, the dust and rain beside it stay grey (their own
// colour is airDustTint's).
export const aerosolTintGLSL=/* glsl */`vec3(${aerosolSpectrum.map(f).join(',')})`

// A generated planet's sea or lake, drawn from its wave tiles (./waveTiles.js) on every level: the
// sheet's vertices lifted by the three cascades within the level's reach of the eye, and every
// pixel's slope, foam and glitter read from the same tiles, near and far. What the level changes
// is ./levels.js's alone: the tiles' size, the reach, the grid. The bank, the bed's depth and the
// weather's silt are the liquid's own (../liquidSurface.js's chunks, ../liquidContact.js's chart).
//
//   seaSurface(scene, spec, mesh, size, level, { load, switches }?) → { place(ship, x, z, t, weather), tiles, state(), dispose() }
//     place returns the sea's roughness, 0…1; x, z the sheet's own place; t the flight clock's seconds
//   WRAP: the metres the tiles' anchor wraps at (every reading of every tile a whole number of tiles there)
//   SEA_VERTEX, SEA_LIGHT: the GLSL, for the tests

import * as T from 'three';
import { BED_LIMIT, FAR, liquidContact } from '../liquidContact';
import { LIQUID_COMMON, LIQUID_VARYING, liquidMaps } from '../liquidSurface';
import { waveMap } from '../waveMap';
import { teachShade } from '../flightShade';
import { seaGrid } from './seaGrid';
import { seaOf } from './seaState';
import { CASCADES, VARIANCE_K, swellPhase } from './spectrum';
import { SEA_OWN } from './switches';
import { waveTiles } from './waveTiles';

const U = (value) => ({ value });
const TAU = 2 * Math.PI;
// (960, 240 and 24 m each go into it whole; so do the chop's 3-4-5 turn and the far sea's second
// reading at 1.125 of the tile, turned the same way: 9600 × 1.125 / 240 × 0.6 = 27)
export const WRAP = 9600;
const [SWELL, SEA, CHOP] = CASCADES.map((c) => c.period.toFixed(1));

const TILES = /* glsl */ `
uniform sampler2D uTileSwell, uTileSea, uTileChop;
uniform vec2 uAnchor;
uniform vec3 uMetres, uUnpackH;
uniform float uPackBias;
const mat2 crossWind = mat2(.8, .6, -.6, .8);
`;

export const SEA_VERTEX_PARS = /* glsl */ `
attribute float aCell;
uniform vec4 uReach; // the reach of lifted water, how calm the hull holds it, a tile's texels, 0
uniform vec2 uHull, uPatch;
uniform sampler2D uContact;
` + TILES;

// (a vertex reads each tile blurred to its own cell, and lets go of a cascade whose waves its cell cannot hold)
export const SEA_VERTEX = /* glsl */ `
{
  vec2 m = position.xy;
  float range = length(m - uHull);
  float gain = (1. - smoothstep(.7 * uReach.x, uReach.x, range)) * mix(1., smoothstep(12., 36., range), uReach.y);
  if (gain > 0.) {
    vec2 q = m + uAnchor;
    vec3 period = vec3(${SWELL}, ${SEA}, ${CHOP});
    vec3 keep = 1. - smoothstep(vec3(.2), vec3(.45), aCell / period);
    vec3 lod = log2(max(vec3(1.), aCell * uReach.z / period));
    vec3 h = vec3(
      textureLod(uTileSwell, q / ${SWELL}, lod.x).r,
      textureLod(uTileSea, q / ${SEA}, lod.y).r,
      textureLod(uTileChop, crossWind * q / ${CHOP}, lod.z).r) - uPackBias;
    // (over the chart's shallows a wave stands no higher than 0.78 of the water under it)
    float lift = dot(uMetres * keep * uUnpackH, h);
    vec2 cuv = (m * vec2(1., -1.) - uPatch) / 128. + .5;
    if (all(greaterThan(cuv, vec2(0.))) && all(lessThan(cuv, vec2(1.)))) {
      float bedG = textureLod(uContact, cuv, 0.).g;
      float deep = (1. - bedG) * (${BED_LIMIT.toFixed(1)} * 255. / 254.);
      float known = step(.5 / 255., bedG) * (1. - smoothstep(37., 55., range));
      lift = mix(lift, clamp(lift, -.78 * deep, .78 * deep), known);
    }
    transformed.z += gain * lift;
  }
}
`;

export const SEA_PARS = /* glsl */ `
uniform vec3 uDeepSea, uSkyBand, uSkyTop;
uniform float uChop;
uniform vec4 uWaterWeather; // rain, snow, runoff, dust
uniform vec3 uUnpackG, uSlopeVar;
uniform vec4 uSeaForce; // how readily it breaks, its roughness, a tile's texels, a lake's 1
uniform vec4 uTrain;    // two long trains' phases here, and the first's wavenumber
uniform vec3 uSeaSwitch; // 1 the mean Fresnel, 0 Schlick's; 1 foam as the tiles give it, 0 scaled by the state's breaking; 1 the glint's width from the table, 0 Astra's fit
uniform sampler2D uVarTable, uContactFar;
uniform vec2 uPatchFar;
// the slope variance of every wave too short for a footprint of that many metres (./spectrum.js's varianceTable)
float hiddenSlopes(float metres) {
  float u = log(3.14159265 / max(metres, .004) / ${VARIANCE_K.from.toFixed(6)}) / ${Math.log(VARIANCE_K.to / VARIANCE_K.from).toFixed(6)};
  return texture2D(uVarTable, vec2((clamp(u, 0., 1.) * ${(VARIANCE_K.n - 1).toFixed(1)} + .5) / ${VARIANCE_K.n.toFixed(1)}, .5)).r;
}
` + TILES;

export const SEA_LIGHT = /* glsl */ `
{
  vec2 m = vLiquidMetres;
  vec3 contact = liquidContactAt(m);
  float shore = contact.x;
  // Past the near chart, the far one's bed (2 m a texel): the shallows, their colour and the bed
  // seen through them reach the whole beach in view, not only the water round the ship.
  float farG = texture2D(uContactFar, (m * vec2(1., -1.) - uPatchFar) / ${FAR.width.toFixed(1)} + .5).g;
  float farKnown = step(.5 / 255., farG) * (1. - smoothstep(${(0.35 * FAR.width).toFixed(1)}, ${(0.405 * FAR.width).toFixed(1)}, length(m - uHull)));
  contact.y = mix((1. - farG) * (${BED_LIMIT.toFixed(1)} * 255. / 254.), contact.y, contact.z);
  contact.z = max(contact.z, farKnown);
  float distanceM = length(vViewPosition);
  vec2 q = m + uAnchor;
  // (a pixel's own width on the water, metres: what it cannot resolve of a tile is its mips' to average)
  float px = max(length(dFdx(m)), length(dFdy(m)));
  vec4 sw = texture2D(uTileSwell, q / ${SWELL});
  vec4 se = texture2D(uTileSea, q / ${SEA});
  vec4 ch = texture2D(uTileChop, crossWind * q / ${CHOP});
  vec2 seaSlope = (se.gb - uPackBias) * uUnpackG.y;
  // Far off, the sea's tile is read a second time, larger and turned, and the two mixed, so no
  // row of tiles shows from the air; near the eye it is the one the vertices were lifted by.
  float farWarp = smoothstep(260., 1400., distanceM);
  if (farWarp > 0.) {
    vec4 second = texture2D(uTileSea, crossWind * (q * 1.125) / ${SEA});
    seaSlope = mix(seaSlope, 1.125 * ((second.gb - uPackBias) * crossWind) * uUnpackG.y, .46 * farWarp);
    se.a = mix(se.a, second.a, .46 * farWarp);
  }
  vec2 slope = uMetres.x * (sw.gb - uPackBias) * uUnpackG.x + uMetres.y * seaSlope
    + uMetres.z * ((ch.gb - uPackBias) * crossWind) * uUnpackG.z;
  // Two long trains that never repeat carry the swell's light past the tiles.
  vec2 k = uTrain.zw, other = 1.62 * mat2(.96, .28, -.28, .96) * k;
  vec2 phase = uTrain.xy + vec2(dot(k, m), dot(other, m));
  vec2 seen = 1. - smoothstep(vec2(18., 12.), vec2(92., 62.), vec2(px));
  slope += .21 * uMetres.x * (k * cos(phase.x) * seen.x + .43 * other * cos(phase.y) * seen.y);
  // Decimetre ripples, near the eye only: the fine map's own slopes, more of them in a wind.
  vec2 v = q * .125;
  vec3 a = texture2D(uLiquidDetail, v + uAdvection.xy).rgb;
  vec3 b = texture2D(uLiquidDetail, crossWind * v * 2.73 + uAdvection.zw).rgb;
  float ripples = 1. - smoothstep(.036, .58, px);
  float stress = sqrt(uSeaForce.y);
  slope += ripples * uMapsReady * (.05 + .2 * stress) * ((a.rg - .5) + .54 * ((b.rg - .5) * crossWind));
  slope += .12 * uWaterWeather.x * (1. - uWaterWeather.y) * (b.rg - .5) * ripples;
  // A wave cannot stand higher than 0.78 of the water under it: over a bar the sea lies down.
  slope *= mix(1., .3 + .7 * smoothstep(0., .12 + uChop, .78 * contact.y), contact.z);
  normal = normalize(mat3(viewMatrix) * vec3(-slope.x, 1., slope.y));
  // What a pixel is too wide to see of the waves still spreads the sun's glint: the slope
  // variance its mips have averaged away comes back as roughness.
  // By the table: every wave shorter than the pixel's footprint, along its long side and across it.
  float pxAcross = min(length(dFdx(m)), length(dFdy(m)));
  float variance = .5 * (hiddenSlopes(px) + hiddenSlopes(pxAcross));
  // Water reflects more of the planet's sky toward a grazing angle.
  vec3 eye = normalize(vViewPosition);
  float mu = clamp(dot(normal, eye), 0., 1.);
  // Toward the horizon the faces that tilt away hide behind the crests in front, so the sea there
  // reflects far less than a flat mirror would: the reflectance averaged over the slopes that are
  // seen (Bruneton, Neyret and Holzschuch's fit of the mean Fresnel), by the slopes the pixel's
  // footprint hides, which at a grazing look is most of them.
  float sigma = uSeaSwitch.x * sqrt(variance);
  float liquidFresnel = .0204 + .9796 * pow(1. - mu, 5. * exp(-2.69 * sigma)) / (1. + 22.7 * pow(sigma, 1.5));
  float elevation = (vec4(reflect(-eye, normal), 0.) * viewMatrix).y;
  // (a reflection aimed under the horizon sees the next wave, not the sky)
  vec3 sky = mix(uSkyBand, uSkyTop, smoothstep(0., .78, abs(elevation))) * mix(.3, 1., smoothstep(-.087, .055, elevation));
  // Foam, as Astra lays it (astra-universe src/ocean.js:368-377): on a crest that is high and still
  // folding, and wherever the tiles say the surface was squeezed; thick in the bubbles, laced along
  // one contour of the eddies, drawn out in threads down the wind. front and eddy are Astra's
  // two slow fields (ocean.js:280-281), read here from the shared noise tile.
  float front = 2. * texture2D(uLiquidNoise, q * .0015).a - 1.;
  float eddy = 2. * texture2D(uLiquidNoise, q * .0045 + vec2(front, .21 * front) * .25).a - 1.;
  float windrow = .48 * front + .32 * eddy;
  float pulse = dot(sin(phase) * seen, vec2(.66, .34));
  float seaH = (se.r - uPackBias) * uUnpackH.y, chopH = (ch.r - uPackBias) * uUnpackH.z;
  float detailZ = mix(clamp(.3 + 4. * uMetres.z * length((ch.gb - uPackBias) * uUnpackG.z), 0., 1.), .48 * a.b + .52 * b.b, uMapsReady);
  float bubbles = smoothstep(.27, .64, detailZ + .07 * eddy + .06 * windrow);
  float tip = 2.214 * chopH + .59 * (detailZ - .38);
  float activeCrest = smoothstep(.054, .252, .23 * seaH + .043 * eddy + .054 * pulse + .26 * tip);
  // (a high crest foams by how readily the sea is breaking, as Astra's does; what the tiles say was
  // squeezed has had the wind's say already where the wind set its threshold)
  float breaks = .12 + .88 * uSeaForce.x;
  float cap = max(activeCrest * (.32 + .68 * se.a) * breaks, (.68 * se.a + .26 * ch.a) * mix(breaks, 1., uSeaSwitch.y));
  float lace = 1. - smoothstep(.016, .19, abs(.47 * eddy + .21 * front + .36 * windrow + .63 * tip - .19));
  float threads = smoothstep(.27, .72, windrow + .58 * tip + .25 * pulse) * (1. - smoothstep(1.2, 5.8, px));
  float windFoam = smoothstep(.13, .98, uSeaForce.y);
  // (Astra scales the whole by the state's breaking; the wind-set threshold has done that already)
  // Foam is never a filled sheet: how much of a crest is white sets how much of a fine cell field
  // passes (thick in the middle of a cap, opening into holes toward its edge), and what is left round
  // the holes is a thin lace along the cells' rims. Too far for the cells, it is their mean.
  float grain = .5 * a.b + .5 * texture2D(uLiquidDetail, crossWind * v * 4.37 - uAdvection.xy).b;
  // (and broken at a scale of metres, so a cap is a scatter of torn patches and streaks, never a floe)
  float torn = texture2D(uLiquidDetail, crossWind * v * vec2(.21, .52) + uAdvection.zw).b;
  float coverage = clamp(cap * (.34 + .62 * bubbles + .22 * windrow) * (.3 + 1.05 * smoothstep(.3, .72, torn + .12 * lace)), 0., 1.);
  float porous = smoothstep(.9 - .86 * coverage, 1.04 - .86 * coverage, grain + .08 * lace);
  float rims = (1. - smoothstep(.018, .055, abs(grain - .78 + .5 * coverage))) * smoothstep(.04, .3, cap);
  float cells = 1. - smoothstep(.06, .5, px);
  float whitecap = mix(.82 * coverage, max(porous, .7 * rims), cells) + .16 * cap * lace;
  whitecap += threads * (.09 * windFoam + .34 * cap) * (.41 + .59 * lace) * mix(1., .55 + .45 * porous, cells);
  whitecap = clamp(whitecap * mix(1., .061, uSeaForce.w), 0., 1.);
  // Light through the water (ocean.js:389-392): a crest standing between the eye and the sun glows
  // green from behind, and a trough is the darker for the water over it.
  float fold = seaH + .558 * chopH + .43 * pulse;
  float depthLight = smoothstep(.015, .61, uMetres.y / 1.42);
  float backlight = smoothstep(-.12, .73, fold + .13 * tip) * depthLight * mix(1., .28, uSeaForce.w);
  float trough = smoothstep(.03, .68, -fold) * depthLight * mix(1., .22, uSeaForce.w);
  float gust = .5 + .5 * sin(phase.y + 40. * (se.g - uPackBias) * uUnpackG.y);
  float runUp = sin(uBeat + 6. * gust);
  float breaker = smoothstep(.12, .97, shore * (1. + .48 * (gust - .3) + .2 * runUp));
  // Short reflected ripples travel away from the obstacle as the foam drains.
  vec2 bankSlope = vec2(dFdx(shore), dFdy(shore));
  float ripple = sin(23. * shore + 3. * uBeat) * (1. - .45 * runUp) * shore;
  normal = normalize(normal + vec3(bankSlope, 0.) * ripple * min(7., .055 / max(.0001, length(bankSlope))));
  float froth = max(whitecap, breaker * smoothstep(.15, .68, .4 * gust + .45 * bubbles + .26 * ch.a));
  float depthMix = (1. - shore) * (.2 + .64 * smoothstep(16., 340., distanceM));
  // Deep water shows nothing of its bed. The sheet's own see-through is for the shallows alone, read
  // from the chart below: without this the seabed a hundred metres down, its sand and red rock,
  // tinted every trough that faced the eye.
  float shallowsAlpha = diffuseColor.a;
  diffuseColor.a = 1.;
  float sediment = 0.;
  // (the chart reaches only a little way round the eye and reads no deeper than its limit: where it
  // says the bed is at that limit, the water is as deep as the open sea's, so no disc of it shows)
  contact.z *= 1. - smoothstep(.6 * ${BED_LIMIT.toFixed(1)}, .95 * ${BED_LIMIT.toFixed(1)}, contact.y);
  if (contact.z > 0.) {
    // Runoff entrains sediment close to banks and over shallow bars.
    float shoal = max(shore, 1. - smoothstep(.25, 6., contact.y));
    sediment = uWaterWeather.z * shoal * (.58 + .42 * gust);
    // The light path through the water bends toward the normal (index
    // 1.333). Clear worlds reveal more of the bed than turbid ones.
    float waterPath = contact.y * inversesqrt(1. - .5625 * (1. - mu * mu));
    float extinction = mix(.23, .82, smoothstep(.78, .95, shallowsAlpha));
    float transmittance = exp(-(extinction + 1.65 * sediment) * waterPath);
    depthMix = mix(depthMix, 1. - transmittance, contact.z);
    float bedOpacity = 1. - transmittance * (1. - .28 * shallowsAlpha);
    // (and at the very edge the water thins to a wet film on the sand, never a cut line)
    bedOpacity *= smoothstep(0., .6, contact.y + .35 * shore);
    diffuseColor.a = mix(1., bedOpacity, contact.z);
  }
  float clearPatch = 1. - smoothstep(.5, .85, diffuseColor.g);
  diffuseColor.rgb = mix(diffuseColor.rgb, uDeepSea, depthMix * clearPatch);
  // Shoaling water is the green-blue of light that has crossed a few metres of it over sand, between
  // the clear edge and the deep colour (the bed shows through it above, by the sheet's see-through).
  float shoaling = contact.z * smoothstep(.2, 1.6, contact.y) * (1. - smoothstep(2.5, ${(0.6 * BED_LIMIT).toFixed(1)}, contact.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.06, .3, .3), .42 * shoaling * clearPatch * (1. - sediment));
  // (Astra's body colour is uneven: brighter along the fronts, darker in a trough, ocean.js:409, 433)
  float filaments = windrow * .36 + eddy * .39 + front * .55 + .28 * detailZ + .37 * pulse;
  diffuseColor.rgb *= clamp(.91 + .23 * filaments, .56, 1.42) * (1. - .34 * trough);
  // (silt is the grey-brown of wet mud, a dust storm's a little warmer: never red)
  vec3 silt = mix(vec3(.16,.14,.105), vec3(.22,.165,.105), uWaterWeather.w);
  silt = mix(silt, vec3(.185,.23,.202), .65 * uWaterWeather.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, silt, .5 * sediment * contact.z * clearPatch);
  // (Astra's foam white, ocean.js:436)
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.79, .87, .92), froth);
  #if NUM_DIR_LIGHTS > 0
    // (the crest's green light from behind, strongest looking toward the sun: ocean.js:434)
    float forward = max(0., dot(reflect(-eye, normal), directionalLights[0].direction));
    totalEmissiveRadiance += vec3(.002, .125, .104) * backlight * (1. - froth) * directionalLights[0].color * (.36 + .64 * forward) * RECIPROCAL_PI;
  #endif
  float reflected = liquidFresnel * (1. - .84 * froth);
  #ifndef USE_ENVMAP
    diffuseColor.rgb *= 1. - reflected;
    totalEmissiveRadiance += reflected * sky;
  #endif
  diffuseColor.a = mix(diffuseColor.a, 1., max(reflected, froth));
  // The sun's glint is as wide as the slopes the pixel hides. Astra's own width (ocean.js:356-362): a
  // residual, and a small part of the ripples' variance as they go unresolved.
  float spread = (.099 + .268 * stress + .046 * uWaterWeather.x) * mix(.82, 1.24, gust) * mix(1., .76, uSeaForce.w);
  float masked = (1. - ripples * ripples) * spread * spread * .049 + .0076 * smoothstep(.19, 3.4, px) * (.26 + .74 * uSeaForce.y);
  float fitted = sqrt(pow2(.025 + .012 * stress + .006 * mix(.82, 1.24, gust)) + masked);
  // (three's roughness is the square root of the lobe's width)
  float width = mix(fitted, sqrt(pow2(roughnessFactor * roughnessFactor) + 2. * variance), uSeaSwitch.z);
  roughnessFactor = mix(sqrt(clamp(width, .0025, .5)), .55, froth);
  // A wave's face that would mirror something under the horizon mirrors the sea beyond it, which
  // is the low sky's colour: never the ground half of the sky's cube, whose sand and rock put red
  // in every trough. The normal is turned just enough to lift its reflection to the horizon.
  vec3 mirrored = reflect(-eye, normal);
  vec3 mirroredWorld = (vec4(mirrored, 0.) * viewMatrix).xyz;
  if (mirroredWorld.y < .03) {
    mirroredWorld = normalize(vec3(mirroredWorld.x, .03, mirroredWorld.z));
    normal = normalize(eye + mat3(viewMatrix) * mirroredWorld);
  }
}
`;

export function seaSurface(scene, spec, mesh, size, level, { load, switches = SEA_OWN } = {}) {
  const maps = liquidMaps(false, load, level.detail);
  const field = liquidContact(scene, spec.water.level, { depth: true });
  const farField = liquidContact(scene, spec.water.level, { depth: true, bank: false, ...FAR });
  const tiles = waveTiles(level, switches);
  const mat = mesh.material;
  mesh.geometry.dispose();
  mesh.geometry = seaGrid(level, size);
  let state = seaOf(spec);
  const u = {
    ...maps.uniforms, uLiquidNoise: U(waveMap()), uContact: U(field.texture),
    uContactFar: U(farField.texture), uPatchFar: U(new T.Vector2()),
    uAdvection: U(new T.Vector4()), uPatch: U(new T.Vector2()), uHull: U(new T.Vector2()), uBeat: U(0),
    uTileSwell: U(null), uTileSea: U(null), uTileChop: U(null),
    uAnchor: U(new T.Vector2()), uMetres: U(new T.Vector3()), uPackBias: U(0),
    uUnpackH: U(new T.Vector3(1, 1, 1)), uUnpackG: U(new T.Vector3(1, 1, 1)), uSlopeVar: U(new T.Vector3()),
    uReach: U(new T.Vector4(level.reach, 0, level.tile, 0)),
    uSeaForce: U(new T.Vector4(state.breaking, state.roughness, level.tile, state.fresh ? 1 : 0)),
    uTrain: U(new T.Vector4()),
    uSeaSwitch: U(new T.Vector3(switches.fresnel === 'mean' ? 1 : 0, switches.foam === 'wind' ? 1 : 0, switches.glint === 'table' ? 1 : 0)),
    uVarTable: U(tiles.variance),
    uChop: U(state.roughness),
    uWaterWeather: U(new T.Vector4(0, 0, 0, 0)),
    uDeepSea: U(new T.Color(spec.water.deep ?? spec.water.colour ?? '#165a72')),
    uSkyBand: U(scene.fog?.color ?? new T.Color(spec.palette.skyLow ?? '#98bed8')),
    uSkyTop: U(new T.Color(spec.palette.skyHigh ?? '#39608d')),
  };
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + LIQUID_VARYING + SEA_VERTEX_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLiquidMetres = position.xy;\n' + SEA_VERTEX);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LIQUID_VARYING + LIQUID_COMMON + SEA_PARS)
      .replace('#include <emissivemap_fragment>', SEA_LIGHT + '\n#include <emissivemap_fragment>');
  };
  mat.customProgramCacheKey = () => key + '|spectral-sea';
  mesh.receiveShadow = true;
  teachShade(mat);
  // (the tiles are drawn as the sheet is, by the renderer that draws it: once a frame, however many times the scene is)
  mesh.onBeforeRender = (renderer) => {
    if (!tiles.draw(renderer)) return;
    [u.uTileSwell.value, u.uTileSea.value, u.uTileChop.value] = tiles.textures;
    u.uPackBias.value = tiles.bias;
    u.uUnpackH.value.fromArray(tiles.unpackH);
    u.uUnpackG.value.fromArray(tiles.unpackG);
  };
  const train = [0, 0, 0, 0];
  // (for the checks' scripts: the sea's state and its tiles, read off the sheet)
  mesh.userData.sea = { state: () => state, tiles, uniforms: u, switches };
  return {
    tiles,
    state: () => state,
    place(ship, x, z, t, weather) {
      field.update(ship.x, ship.z);
      u.uPatch.value.set(field.centre.x - x, field.centre.y - z);
      farField.update(ship.x, ship.z);
      u.uPatchFar.value.set(farField.centre.x - x, farField.centre.y - z);
      u.uHull.value.set(ship.x - x, z - ship.z);
      // (the weather moves the waves' energies, never a phase: ./spectrum.js)
      state = seaOf(spec, weather || undefined);
      tiles.update(state, t);
      u.uMetres.value.fromArray(tiles.metres);
      u.uSlopeVar.value.fromArray(tiles.slopeVar);
      u.uSeaForce.value.set(state.breaking, state.roughness, level.tile, state.fresh ? 1 : 0);
      u.uChop.value = state.roughness;
      u.uWaterWeather.value.set(weather?.rain ?? weather?.wet ?? 0, weather?.snow ?? 0, weather?.runoff ?? 0, weather?.dust ?? 0);
      // (the sheet's own place in the tiles: the sheet's y runs along −z, wrapped where every tile is whole)
      const wrap = (a) => ((a % WRAP) + WRAP) % WRAP;
      u.uAnchor.value.set(wrap(x), wrap(-z));
      swellPhase(state, x, -z, t, train);
      u.uTrain.value.fromArray(train);
      // (a ship low over the water holds it still under its hull, where the level it lands on is the mean one)
      const over = Number.isFinite(ship.y) ? ship.y - spec.water.level : Infinity;
      u.uReach.value.y = 1 - Math.min(1, Math.max(0, (over - 4) / 10));
      const beat = (t * 0.8) % TAU;
      u.uBeat.value = beat;
      const drift = t * (0.024 + 0.033 * state.roughness);
      const dx = Math.cos(state.windHeading), dy = Math.sin(state.windHeading);
      u.uAdvection.value.set((-dx * drift) % 1, (-dy * drift) % 1, ((0.6 * dy - 0.8 * dx) * drift * 0.42) % 1, (-(0.6 * dx + 0.8 * dy) * drift * 0.42) % 1);
      return state.roughness;
    },
    dispose() {
      mesh.onBeforeRender = () => {};
      field.texture.dispose();
      farField.texture.dispose();
      tiles.dispose();
      maps.dispose();
    },
  };
}

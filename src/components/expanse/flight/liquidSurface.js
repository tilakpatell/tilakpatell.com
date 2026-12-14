// Generated planets on High and Ultra. Keep the standard light, shadow,
// atmosphere and tone-map passes. All distances below are chart metres.
import * as T from 'three';
import { loadTexture } from '../../../lib/three/textures';
import { waveMap } from './waveMap';
import { BED_LIMIT, liquidContact } from './liquidContact';
import { teachShade } from './flightShade';

const U = value => ({ value });
const TAU = 2 * Math.PI;
export function liquidMaps(lava, load = loadTexture) {
  const urls = lava ? ['/astra/melt.webp', '/astra/meltgrain.webp'] : ['/astra/seadetail.webp'];
  const uniforms = { uMapsReady: U(0), uLiquidDetail: U(waveMap()), uMeltGrain: U(waveMap()) };
  let closed = false;
  // The terrain and liquid share each decoded texture through the page cache.
  const ready = load !== loadTexture || typeof document !== 'undefined'
    ? Promise.all(urls.map(url => load(url, { color: false, wrap: true }))).then(([detail, grain]) => {
      if (closed) return;
      uniforms.uLiquidDetail.value = detail;
      if (grain) uniforms.uMeltGrain.value = grain;
      uniforms.uMapsReady.value = 1;
    }).catch(() => {}) // The procedural surface is always available.
    : Promise.resolve();
  return { uniforms, ready, dispose() { closed = true; } };
}

// Uniform ten-metre grid over the nearby swell. The last flat ring extends
// to the original fog limit. A kilometre snap is exactly 100 cells.
function seaGrid(size) {
  const g = new T.PlaneGeometry(size, size, 162, 162);
  const { position, uv } = g.attributes;
  const coord = i => Math.abs(i) === 81 ? Math.sign(i) * size / 2 : i * 10;
  for (let i = 0; i < position.count; i++) {
    const x = coord(i % 163 - 81), y = coord(81 - Math.floor(i / 163));
    position.setXY(i, x, y);
    uv.setXY(i, x / size + .5, y / size + .5);
  }
  return g;
}

const varying = 'varying vec2 vLiquidMetres;';
const swell = /* glsl */ `
uniform vec4 uSwellA, uSwellB, uSwellC;
uniform vec2 uHull;
vec3 crestOf(vec4 mode, vec2 metres) {
  float phase = dot(mode.xy, metres) + mode.z;
  return mode.w * vec3(mode.xy * cos(phase), sin(phase));
}
`;
const displace = /* glsl */ `
{
  vec2 m = position.xy;
  vec3 train = crestOf(uSwellA, m) + crestOf(uSwellB, m) + crestOf(uSwellC, m);
  float range = length(m - uHull);
  float gain = smoothstep(12.0, 36.0, range) * (1.0 - smoothstep(165.0, 295.0, range));
  transformed.z += gain * train.z;
  vNormal = normalize(normalMatrix * vec3(-gain * train.xy, 1.0));
}
`;
const common = /* glsl */ `
uniform sampler2D uContact, uLiquidDetail, uLiquidNoise;
uniform vec2 uPatch, uHull;
uniform vec4 uAdvection;
uniform float uMapsReady, uBeat;
vec3 liquidContactAt(vec2 metres) {
  vec2 uv = (metres * vec2(1., -1.) - uPatch) / 128.;
  // Fade relative to the traveller, not the snapped texture centre.
  float mask = 1. - smoothstep(37., 55., length(metres - uHull));
  vec2 sampleRG = texture2D(uContact, uv + .5).rg;
  float metresDeep = (1. - sampleRG.g) * (${BED_LIMIT.toFixed(1)} * 255. / 254.);
  return vec3(sampleRG.r * mask, metresDeep, mask * smoothstep(0., 1. / 255., sampleRG.g));
}
`;
const sea = /* glsl */ `
uniform vec3 uDeepSea, uSkyBand, uSkyTop;
uniform float uChop;
uniform vec4 uWaterWeather; // rain, snow, runoff, dust
`;
const oceanLight = /* glsl */ `
{
  vec2 m = vLiquidMetres;
  vec3 contact = liquidContactAt(m);
  float shore = contact.x;
  float distanceM = length(vViewPosition);
  vec2 swellUv = mat2(.8,.6,-.6,.8) * m * .005 + uAdvection.zw;
  vec4 gust = texture2D(uLiquidNoise, swellUv);
  vec2 v = m * .125 + uAdvection.xy;
  vec2 crossUv = mat2(.8,.6,-.6,.8) * m * .34 + uAdvection.zw;
  vec3 a = texture2D(uLiquidDetail, v).rgb;
  vec3 b = texture2D(uLiquidDetail, crossUv).rgb;
  vec2 detail = (a.rg - .5) + .54 * ((b.rg - .5) * mat2(.8,.6,-.6,.8));
  float wind = (.28 + uChop) * (.68 + .8 * gust.a);
  // Astra's depth-limited swell. Short ripples survive over a shallow bar.
  wind *= mix(1., .3 + .7 * smoothstep(0., .12 + uChop, .78 * contact.y), contact.z);
  vec2 slope = wind * (.36 * (gust.rg - .5) + detail * mix(.24, .68, uMapsReady));
  slope += .12 * uWaterWeather.x * (1. - uWaterWeather.y) * (b.rg - .5);
  normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x, 0., -slope.y) * (1. - smoothstep(160., 1100., distanceM)));
  // Water reflects more of the planet's sky toward a grazing angle.
  vec3 eye = normalize(vViewPosition);
  float mu = clamp(dot(normal, eye), 0., 1.);
  float liquidFresnel = .0204 + .9796 * pow(1. - mu, 5.);
  float elevation = (vec4(reflect(-eye, normal), 0.) * viewMatrix).y;
  vec3 sky = mix(uSkyBand, uSkyTop, smoothstep(0., .78, elevation));
  float runUp = sin(uBeat + 6. * gust.a);
  float breaker = smoothstep(.12, .97, shore * (1. + .48 * (gust.a - .3) + .2 * runUp));
  // Short reflected ripples travel away from the obstacle as the foam drains.
  vec2 bankSlope = vec2(dFdx(shore), dFdy(shore));
  float ripple = sin(23. * shore + 3. * uBeat) * (1. - .45 * runUp) * shore;
  normal = normalize(normal + vec3(bankSlope, 0.) * ripple * min(7., .055 / max(.0001, length(bankSlope))));
  float froth = breaker * smoothstep(.15, .68, .4 * gust.a + .45 * a.b + .26 * b.r);
  float depthMix = (1. - shore) * (.2 + .64 * smoothstep(16., 340., distanceM));
  float sediment = 0.;
  if (contact.z > 0.) {
    // Runoff entrains sediment close to banks and over shallow bars.
    float shoal = max(shore, 1. - smoothstep(.25, 6., contact.y));
    sediment = uWaterWeather.z * shoal * (.58 + .42 * gust.a);
    // The light path through the water bends toward the normal (index
    // 1.333). Clear worlds reveal more of the bed than turbid ones.
    float waterPath = contact.y * inversesqrt(1. - .5625 * (1. - mu * mu));
    float extinction = mix(.23, .82, smoothstep(.78, .95, diffuseColor.a));
    float transmittance = exp(-(extinction + 1.65 * sediment) * waterPath);
    depthMix = mix(depthMix, 1. - transmittance, contact.z);
    float bedOpacity = 1. - transmittance * (1. - .28 * diffuseColor.a);
    diffuseColor.a = mix(diffuseColor.a, bedOpacity, contact.z);
  }
  float clearPatch = 1. - smoothstep(.5, .85, diffuseColor.g);
  diffuseColor.rgb = mix(diffuseColor.rgb, uDeepSea, depthMix * clearPatch);
  vec3 silt = mix(vec3(.16,.123,.072), vec3(.28,.136,.046), uWaterWeather.w);
  silt = mix(silt, vec3(.185,.23,.202), .65 * uWaterWeather.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, silt, .72 * sediment * contact.z * clearPatch);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.89,.95,.97), froth);
  float reflected = liquidFresnel * (1. - .84 * froth);
  #ifndef USE_ENVMAP
    diffuseColor.rgb *= 1. - reflected;
    totalEmissiveRadiance += reflected * sky;
  #endif
  diffuseColor.a = mix(diffuseColor.a, 1., max(reflected, froth));
  roughnessFactor = mix(clamp(roughnessFactor + .055 * gust.a, .065, .45), .55, froth);
}
`;

const lava = /* glsl */ `
uniform sampler2D uMeltGrain;
vec3 lavaSpectrum(float heat) {
  float k = heat * heat;
  return k * vec3(.98 + 3.18*k, .009 + .39*k*k, .00042 + .032*k*k*k);
}
`;
const molten = /* glsl */ `
{
  vec2 m = vLiquidMetres;
  float bank = liquidContactAt(m).x;
  vec4 raft = texture2D(uLiquidNoise, m * .013 + uAdvection.zw);
  vec4 fold = texture2D(uLiquidNoise, m * .047 + .13 * raft.rg + uAdvection.xy);
  vec2 bent = m * .1 + uAdvection.xy + .23 * (fold.rg - .5) + .52 * (raft.rg - .5);
  vec3 skin = texture2D(uLiquidDetail, bent).rgb;
  vec3 grain = texture2D(uMeltGrain, bent).rgb;
  vec3 folds = texture2D(uLiquidDetail, vec2(.022,.045) * m + uAdvection.zw + .14 * fold.rg).rgb;
  float gap = raft.r - .5 + .24 * (fold.g - .5) + .12 * (skin.r - .5);
  float seam = 1. - smoothstep(.004, .018 + min(.05, fwidth(gap)), abs(gap));
  float turnover = smoothstep(.3,.78,.55 * skin.b + .38 * folds.b + .43 * raft.a);
  float exposed = mix(.76 * skin.g + .41 * folds.g, .58 * skin.b + .42 * folds.b, turnover);
  float heat = mix(.15 + .74 * fold.a + .27 * raft.a, .035 + .93 * exposed + .22 * turnover, uMapsReady);
  float fissure = seam * (.48 + .6 * fold.a);
  heat = max(heat, fissure);
  // Stationary black glass forms on the bank. Moving plates briefly expose
  // bright seams through it, then the cool rim covers the melt again.
  vec4 stone = texture2D(uLiquidNoise, m * .19);
  float chilled = smoothstep(.12,.97,bank) * (.62 + .38 * stone.a);
  float opening = smoothstep(.42,.93,fold.a + .23 * sin(uBeat + 8. * stone.a));
  heat = mix(heat, .035 + .2 * stone.a + opening * (.23 + fissure), chilled);
  // From altitude, individual slabs recede into groups of basalt rafts.
  // Retain the larger, cooler rafts instead of averaging to one hot colour.
  float farField = smoothstep(60., 750., length(vViewPosition));
  vec4 current = texture2D(uLiquidNoise, m * .0016 + .09 * raft.rg + uAdvection.zw);
  float plate = current.r - .5 + .36 * (raft.g - .5) + .14 * (fold.r - .5);
  float broadSeam = 1. - smoothstep(.003, .026 + min(.07,fwidth(plate)), abs(plate));
  float vent = smoothstep(.49, .78, current.g + .27 * (raft.r - .5));
  float lake = .13 + .22 * raft.a + .15 * fold.a + .35 * vent + .48 * broadSeam;
  heat = mix(heat, lake, farField * (1. - chilled));
  vec2 gradient = mix(grain.rg - .5 + .42 * (fold.rg - .5), stone.rg - .5, chilled);
  normal = normalize(normal + mat3(viewMatrix) * vec3(gradient.x, 0., -gradient.y) * (1. - farField));
  float crust = clamp(.75 * skin.r + .32 * grain.b + .2 * chilled, 0., 1.);
  diffuseColor.rgb = mix(vec3(.005,.004,.006), vec3(.085,.067,.059), crust) * (1. - .65 * heat);
  roughnessFactor = mix(.37, .88, crust);
  totalEmissiveRadiance = lavaSpectrum(clamp(heat, 0., 1.));
}
`;

export function liquidSurface(scene, spec, mesh, size) {
  const hot = spec.water.kind === 'lava';
  const maps = liquidMaps(hot);
  const field = liquidContact(scene, spec.water.level, { depth: !hot });
  const mat = mesh.material;
  const heading = (spec.seed ?? 0) * .003 % TAU;
  const chop = spec.water.chop ?? (spec.water.kind === 'lake' ? .23 : Math.min(.92, .42 + .32 * (spec.astra?.jet ?? .5)));
  const u = {
    ...maps.uniforms, uLiquidNoise: U(waveMap()), uContact: U(field.texture),
    uAdvection: U(new T.Vector4()), uPatch: U(new T.Vector2()), uHull: U(new T.Vector2()), uBeat: U(0),
  };
  const modes = [];
  if (!hot) {
    mesh.geometry.dispose();
    mesh.geometry = seaGrid(size);
    u.uChop = U(chop);
    u.uWaterWeather = U(new T.Vector4(0, 0, 0, 0));
    u.uDeepSea = U(new T.Color(spec.water.deep ?? spec.water.colour ?? '#165a72'));
    u.uSkyBand = U(scene.fog?.color ?? new T.Color(spec.palette.skyLow ?? '#98bed8'));
    u.uSkyTop = U(new T.Color(spec.palette.skyHigh ?? '#39608d'));
    const mode = (length, angle, gain) => {
      const k = TAU / length;
      const wave = new T.Vector4(k * Math.cos(angle), k * Math.sin(angle), 0, gain * (.05 + chop * chop));
      modes.push({ wave, gain, speed: Math.sqrt((spec.astra?.gravity ?? 9.81) * k) });
      return U(wave);
    };
    u.uSwellA = mode(87, heading, .53);
    u.uSwellB = mode(56, heading + .52, .26);
    u.uSwellC = mode(42, heading - .84, .17);
  }
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + varying + (hot ? '' : swell))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLiquidMetres = position.xy;\n' + (hot ? '' : displace));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + varying + common + (hot ? lava : sea))
      .replace('#include <emissivemap_fragment>', (hot ? molten : oceanLight) + '\n#include <emissivemap_fragment>');
  };
  mat.customProgramCacheKey = () => key + (hot ? '|astra-melt' : '|astra-sea');
  mesh.receiveShadow = true;
  teachShade(mat);
  const dx = Math.cos(heading), dy = Math.sin(heading);
  return {
    place(ship, x, z, t, weather) {
      field.update(ship.x, ship.z);
      u.uPatch.value.set(field.centre.x - x, field.centre.y - z);
      u.uHull.value.set(ship.x - x, z - ship.z);
      if (!hot) {
        // Change the amplitude, never the phase or advection, as fronts pass.
        const active = chop + (1 - chop) * .85 * (weather?.wind ?? 0);
        u.uChop.value = active;
        u.uWaterWeather.value.set(weather?.rain ?? weather?.wet ?? 0, weather?.snow ?? 0, weather?.runoff ?? 0, weather?.dust ?? 0);
        for (const { wave, gain, speed } of modes) {
          wave.z = (wave.x * x - wave.y * z - speed * t) % TAU;
          wave.w = gain * (.05 + active * active);
        }
      }
      const beat = t * .8 % TAU;
      u.uBeat.value = beat;
      const drift = hot ? t * .012 : t * (.024 + .033 * chop) + .025 * Math.sin(beat);
      u.uAdvection.value.set(-dx * drift % 1, -dy * drift % 1, (.6 * dy - .8 * dx) * drift * .42 % 1, -(.6 * dx + .8 * dy) * drift * .42 % 1);
      return u.uChop?.value;
    },
    dispose() {
      field.texture.dispose();
      maps.dispose();
    },
  };
}

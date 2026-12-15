// A generated planet's lava on High and Ultra, and what every liquid shares: the bank and bed read
// from the contact chart (LIQUID_COMMON), and the fine maps (liquidMaps). A sea or lake is
// ./ocean/seaSurface.js's. Keep the standard light, shadow, atmosphere and tone-map passes. All
// distances below are chart metres.
import * as T from 'three';
import { loadTexture } from '../../../lib/three/textures';
import { waveMap } from './waveMap';
import { BED_LIMIT, liquidContact } from './liquidContact';
import { teachShade } from './flightShade';

const U = value => ({ value });
const TAU = 2 * Math.PI;
export function liquidMaps(lava, load = loadTexture, detail = '/astra/seadetail.webp') {
  const urls = lava ? ['/astra/melt.webp', '/astra/meltgrain.webp'] : [detail];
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

export const LIQUID_VARYING = 'varying vec2 vLiquidMetres;';
export const LIQUID_COMMON = /* glsl */ `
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

export function liquidSurface(scene, spec, mesh) {
  const maps = liquidMaps(true);
  const field = liquidContact(scene, spec.water.level, { depth: false });
  const mat = mesh.material;
  const u = {
    ...maps.uniforms, uLiquidNoise: U(waveMap()), uContact: U(field.texture),
    uAdvection: U(new T.Vector4()), uPatch: U(new T.Vector2()), uHull: U(new T.Vector2()), uBeat: U(0),
  };
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + LIQUID_VARYING)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLiquidMetres = position.xy;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LIQUID_VARYING + LIQUID_COMMON + lava)
      .replace('#include <emissivemap_fragment>', molten + '\n#include <emissivemap_fragment>');
  };
  mat.customProgramCacheKey = () => key + '|astra-melt';
  mesh.receiveShadow = true;
  teachShade(mat);
  const heading = (spec.seed ?? 0) * .003 % TAU;
  const dx = Math.cos(heading), dy = Math.sin(heading);
  return {
    place(ship, x, z, t) {
      field.update(ship.x, ship.z);
      u.uPatch.value.set(field.centre.x - x, field.centre.y - z);
      u.uHull.value.set(ship.x - x, z - ship.z);
      u.uBeat.value = t * .8 % TAU;
      const drift = t * .012;
      u.uAdvection.value.set(-dx * drift % 1, -dy * drift % 1, (.6 * dy - .8 * dx) * drift * .42 % 1, -(.6 * dx + .8 * dy) * drift * .42 % 1);
    },
    dispose() {
      field.texture.dispose();
      maps.dispose();
    },
  };
}

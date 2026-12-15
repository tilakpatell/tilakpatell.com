// A generated planet's sky, drawn: the dome round the camera that
// ./skyLook.js describes. The air from the horizon up, the sun's disc with
// its limb, its glow and the warm band a low sun lays along the horizon, a
// binary's other stars beside it, each a smaller disc with a glow of its own, a
// deck of cloud lit from the sun's side with a thin veil over it, and by
// night the stars, the galaxy's band, and the planet's moons and rings lit
// from where its sun is (the moons in their phases, the planet's own shadow
// across its rings). Authored planets keep their own dome (./dome.js).
//
// The horizon is the fog's: the house look fogs the far ground toward
// houseSky(dir) (lib/three/house.js: the low colour under the horizon, a
// square root up to the high one, the halo's lobe round the sun), in the
// numbers the screen shows, since the flight draws straight to the canvas
// and three fogs after its tone map. The dome draws that same function
// first, in those same numbers, and everything else it adds fades out toward
// the horizon; `air` is what the house is handed, so the two cannot drift.
//
//   skyDefines(look, tier) → the shader's defines: what this sky has, and how fine (pure)
//   createSky(look, { tier }) → { mesh, air: { low, high, below, halo } (the house's fog sky),
//     sunDir (Vector3: the sun's way, the light's on a world with none), tick(clock),
//     set(look) (the same sky at another hour, the day having turned),
//     envMaterial (the same sky on the same uniforms, without the sun's disc, whose light the
//       sun gives, in linear light: what ./flightLight.js bakes into the environment) }
//   shownOf('#rrggbb') → the colour as the screen shows it, its numbers unconverted: what the
//     house's fog mixes with (./scene.js hands the fifty's two colours through it as well)

import * as THREE from 'three';
import { SKY_R } from './dome';
import { airFunctions, airUniforms, modAir, weatherFronts } from './astraAir';
import { touchScreen } from './water';
import { nightLayers } from './astraNight';
import { CATALOGUE_GLSL } from './starPlate';
import { SURVEY_GLSL } from '../../universe/shared/sky';
import { gasSteps, stormGLSL, weatherDeck } from './astraGiant';
import { LIGHT_GLSL } from '../../../lib/three/light/develop';

const MOONS = 3;
const COMPANIONS = 2; // (a trinary's two: ./skyLook.js)

const VERT = /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`;

const FRAG = /* glsl */ `
      uniform vec3 uLow;
      uniform vec3 uHigh;
      uniform float uBelow;
      uniform vec3 uHalo;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec4 uSun; // its angular radius (0: none), how much comes through, day, dusk
      uniform vec4 uNight; // stars, murk, the seed, the clock
      uniform vec4 uCloud; // cover, drift, veil
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform vec3 uBand;
      #ifdef SKY_RINGS
      uniform vec3 uRingN;
      uniform vec3 uRing;
      #ifdef AS_CHART
      uniform vec4 asRing;
      float ringHash(float x) { return fract(sin(x * 127.1 + asRing.z * 311.7) * 43758.5453); }
      #ifdef AS_RING_ATLAS
      uniform sampler2D asRingAtlas;
      #endif
      #endif
      #endif
      #ifdef SKY_COMPANIONS
      uniform vec4 uComps[${COMPANIONS}]; // each one's way, and its angular radius
      uniform vec4 uCompCols[${COMPANIONS}]; // its colour, and how much comes through
      uniform int uCompCount;
      #endif
      #ifdef SKY_MOONS
      uniform vec4 uMoons[${MOONS}];
      uniform vec3 uMoonColours[${MOONS}];
      uniform int uMoonCount;
      #endif
      varying vec3 vDir;

      #ifdef AS_CHART
      uniform mat3 asDisc;
      uniform vec3 asCore, asOld, asYoung;
      uniform vec4 asDrift;
      ${SURVEY_GLSL}
      ${CATALOGUE_GLSL}
      #endif

      // (the screen's numbers from the scene's: three's own transfer)
      vec3 shown(vec3 c) {
        c = max(c, vec3(0.0));
        return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(vec3(0.0031308), c));
      }
      float skyHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float skyHash3(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      // (a coarser one for what needs no grain: the veil, and the look toward the sun)
      float skyFbm3(vec2 q) {
        return (0.5 * skyNoise(q) + 0.25 * skyNoise(q * 2.03 + vec2(1.7, 9.2)) + 0.125 * skyNoise(q * 4.12 + vec2(5.2, 27.9))) / 0.875;
      }
      float skyFbm(vec2 q) {
        float n = 0.0;
        float a = 0.5;
        float sum = 0.0;
        for (int k = 0; k < SKY_OCTAVES; k++) {
          n += a * skyNoise(q);
          sum += a;
          q = q * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return n / sum;
      }
      // one layer of stars: a point in some of the cells the view passes through, each its
      // own brightness and colour, round and soft so none is under a pixel
      vec3 skyStars(vec3 dir, float cells, float share, float seed, float pixelWidth) {
        vec3 p = dir * cells + seed;
        vec3 cell = floor(p);
        float h = skyHash3(cell);
        if (h > share) return vec3(0.0);
        vec3 at = vec3(skyHash3(cell + 11.3), skyHash3(cell + 23.7), skyHash3(cell + 37.1)) * 0.4 + 0.3;
        float d = length(fract(p) - at);
        float mag = h / share;
        mag = 0.13 + 2.3 * pow(mag,8.);
        vec3 tint = mix(vec3(0.74, 0.84, 1.0), vec3(1.0, 0.84, 0.66), skyHash3(cell + 51.9));
        float twinkle = 1. + .062 * sin(uNight.w * (1.5 + 3.0 * h) + h * 400.0);
        float sigma = min(.146,max(.029+.014*mag,.81*pixelWidth*cells));
        float psf = exp(-d*d/(sigma*sigma));
        float falloff = 1.-smoothstep(.12,.29,cells*pixelWidth);
        return tint * mag * twinkle * psf * falloff;
      }

      #ifdef AS_AIR
      ${airFunctions}
      ${stormGLSL}
      #endif
      void main() {
        vec3 dir = normalize(vDir);
        float angularPixel = max(length(dFdx(dir)),length(dFdy(dir)));
        float y = dir.y;
        vec3 low = shown(uLow);
        vec3 high = shown(uHigh);
        // the fog's own sky, so the far ground melts into this with no line
        vec3 c = y < 0.0 ? low * uBelow : mix(low, high, sqrt(y));
        float mu = dot(dir, uSunDir);
        c += uHalo * pow(max(mu, 0.0), 6.0);
        // (what else is added keeps clear of the horizon: 0 at it, whole a few degrees up)
        float clear = smoothstep(0.0, 0.09, y);
        // deeper overhead
        c *= 1.0 - (0.24 + 0.14 * uSun.z) * smoothstep(0.2, 1.0, y);
        #ifdef AS_AIR
        c = asDiffuseAir(dir,mu,c);
        #endif
        float sunUp = uSun.x > 0.0 ? smoothstep(-0.03, 0.03, uSunDir.y) : 0.0;
        // a low sun's light along the horizon, strongest toward it, just over the haze
        float toward = max(dot(normalize(dir.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5))), 0.0);
        c += uSunCol * uSun.w * uSun.y * 0.34 * (0.25 + 0.75 * toward * toward * toward) * (y * 9.0) * exp(1.0 - y * 9.0) * step(0.0, y);

        // ── the night: stars, and the galaxy's band across them ──
        vec3 night = vec3(0.0);
        if (uNight.x > 0.003) {
          #ifdef AS_CHART
          vec3 gal = normalize(asDisc * dir);
          float towardCore = clamp(.5+.5*dot(gal,asCore),0.,1.);
          vec3 warp = gal + asDrift.xyz*.051;
          float clouds = skyFbm3(warp.xz*4.35 + warp.y*vec2(7.45,11.));
          float grain = skyFbm(vec2(warp.x-.47*warp.z,warp.y)*vec2(17.,74.)+clouds);
          float r = gal.y + .075*(clouds-.5);
          float band = exp(-r*r*31.);
          float dust = smoothstep(.16,.85,grain+.26*(clouds-.5)) * exp(-r*r*729.);
          vec3 tint = mix(asYoung,asOld,towardCore*towardCore);
          vec3 deep = tint*(.53+grain)*band*(.05+.125*towardCore*towardCore);
          deep += asOld * .18 * pow(towardCore,19.) * (.27+.73*clouds);
          deep *= 1.-.83*dust;
          #ifdef SKY_SURVEY
          deep = surveyLight(gal,asCore,angularPixel,deep,tint);
          #endif
          night = deep * asDrift.w;
          vec3 field = gal + .012*asDrift.xyz;
          vec3 foreground = skyStars(field,104.,.084+.122*band*asDrift.w,81.,angularPixel);
          foreground += skyStars(field,48.,.043,47.,angularPixel)*1.24;
          #ifdef SKY_VEIL
          foreground += skyStars(field,207.,.051+.217*band*asDrift.w,168.,angularPixel)*.54;
          #endif
          #ifdef AS_CATALOGUE
          foreground = foreground * (1. - asCatalogueGain) + asStars(gal, angularPixel);
          #endif
          night += foreground;
          #else
          float bd = dot(dir, uBand);
          float band = exp(-bd * bd * 11.0);
          float dust = skyFbm3(vec2(dot(dir, uBand.yzx), dot(dir, uBand.zxy)) * 7.0 + uNight.z);
          night += skyStars(dir, 96.0, 0.075 + 0.06 * band * dust, uNight.z,angularPixel);
          night += skyStars(dir, 41.0, 0.02, uNight.z + 7.0,angularPixel) * 1.7;
          night += vec3(0.5, 0.56, 0.78) * band * dust * dust * 0.22;
          #endif
          // (dimmer through the thick air near the horizon)
          night *= uNight.x * smoothstep(-0.01, 0.3, y) * (1.0 - 0.6 * uNight.y * (1.0 - y));
        }

        #ifdef SKY_RINGS
        // the rings round the planet's equator, 1.5 to 2.3 of its radii out: where the view
        // meets their plane (uRingN, the planet's axis here; up is 1 radius from its middle),
        // an arc across the sky toward the equator. Lit from the sun's side of them, thin
        // light through from the other, and dark where the planet's own shadow falls
        float dn = dot(dir, uRingN);
        if (dn < -0.001) {
          vec3 at = vec3(0.0, 1.0, 0.0) - dir * (uRingN.y / dn);
          float rho = length(at);
          #ifdef AS_CHART
          // Same radial interval and seeded inset as the view from space.
          float inner = ringHash(17.) * .30;
          float outer = ringHash(23.) * .25;
          float lane = ((rho - asRing.x) / (asRing.y - asRing.x) - inner) / (1. - inner - outer);
          #else
          float lane = (rho - 1.45) / .85;
          #endif
          float edge = smoothstep(0., .05, lane) * (1. - smoothstep(.93, 1., lane));
          // (broad lanes with finer ones in them, and one clear gap)
          float lanes = 0.6 * skyNoise(vec2(rho * 6.0, uNight.z)) + 0.28 * skyNoise(vec2(rho * 19.0, uNight.z + 3.0)) + 0.12 * skyNoise(vec2(rho * 53.0, uNight.z + 5.0));
          float gap = 1.0 - 0.85 * (1.0 - smoothstep(0.012, 0.035, abs(rho - 1.93)));
          float ring = edge * gap * (0.35 + 0.65 * smoothstep(0.2, 0.75, lanes));
          vec3 pigment = shown(uRing);
          #ifdef AS_RING_ATLAS
          if (asRing.w > 0. && edge > 0.) {
            float u = lane + (ringHash(46.) - .5) * .13 * sin(3.14159265 * lane);
            // Bound the footprint analytically: derivatives in a non-uniform
            // branch near the horizon can return the wrong mip level.
            float span = (asRing.y - asRing.x) * (1. - inner - outer);
            float px = angularPixel * uRingN.y / (span * dn * dn);
            vec4 atlas = textureLod(asRingAtlas, vec2(u, .5), log2(max(1., 8192. * px)));
            pigment *= .6 + min(vec3(1.2), 2.4 * atlas.rgb);
            ring = mix(ring, edge * atlas.a * (.75 + .35 * lanes), .91);
          }
          #endif
          float lit = 0.07;
          if (uSun.x > 0.0) {
            float along = dot(at, uSunDir);
            float shadow = along < 0.0 ? smoothstep(0.97, 1.04, length(at - along * uSunDir)) : 1.0;
            lit = mix(0.2, 1.0, smoothstep(-0.06, 0.06, dot(uSunDir, uRingN))) * mix(0.05, 1.0, shadow);
          }
          ring *= clear;
          night *= 1.0 - 0.75 * ring;
          // (light added to the sky's, never past white: pale by day, bright at night)
          c += pigment * (1.0 - c) * ring * lit * (0.9 - 0.5 * uSun.z);
        }
        #endif

        #ifdef SKY_MOONS
        // the moons: each a ball lit from where the sun is, so its phase is the hour's; its
        // dark side is the sky's colour by day and hides the stars by night
        for (int i = 0; i < ${MOONS}; i++) {
          if (i >= uMoonCount) break;
          vec3 m = uMoons[i].xyz;
          vec3 off = (dir - m * dot(dir, m)) / uMoons[i].w;
          float r = length(off);
          if (r < 1.0 && dot(dir, m) > 0.0) {
            vec3 n = off - m * sqrt(1.0 - r * r);
            float lit = uSun.x > 0.0 ? smoothstep(-0.08, 0.3, dot(n, uSunDir)) : 0.12;
            float marks = 0.72 + 0.4 * skyFbm(off.xy * 2.6 + off.z * 1.7 + float(i) * 7.3) - 0.18 * smoothstep(0.55, 0.75, skyNoise(off.xy * 6.0 + float(i) * 3.1));
            float disc = 1.0 - smoothstep(0.93, 1.0, r);
            vec3 face = mix(shown(uMoonColours[i]), vec3(0.82, 0.8, 0.76), 0.5) * marks * (0.72 + 0.28 * sqrt(1.0 - r * r));
            night *= 1.0 - disc;
            c += face * (lit + 0.015) * disc * clear * (1.0 - 0.42 * uSun.z);
          }
        }
        #endif
        c += night;

        #ifdef SKY_COMPANIONS
        // ── its system's other stars: each a smaller sun, a disc and a tight glow, over the horizon ──
        for (int i = 0; i < ${COMPANIONS}; i++) {
          if (i >= uCompCount) break;
          float a = acos(clamp(dot(dir, uComps[i].xyz), -1.0, 1.0));
          float r = a / uComps[i].w;
          float over = smoothstep(-0.006, 0.004, y) * smoothstep(-0.03, 0.03, uComps[i].y);
          float disc = smoothstep(1.05, 0.9, r);
          vec3 col = uCompCols[i].rgb;
          c += col * uCompCols[i].w * over * exp(-r * 0.9) * 0.4 * (0.35 + 0.65 * clear);
          c = mix(c, max(mix(col, vec3(1.0), 0.6), c + 0.06), disc * over * (0.35 + 0.65 * uCompCols[i].w));
        }
        #endif

        // ── the sun: a disc dimmer at its limb, a tight glow and a wide one ──
        if (uSun.x > 0.0) {
          float a = acos(clamp(mu, -1.0, 1.0));
          float r = a / uSun.x;
          float over = smoothstep(-0.006, 0.004, y) * sunUp;
          float disc = smoothstep(1.05, 0.9, r);
          vec3 face = mix(uSunCol, vec3(1.0), 0.6) * (0.8 + 0.2 * sqrt(max(0.0, 1.0 - r * r)));
          c += uSunCol * uSun.y * over * (exp(-r * 0.6) * 0.55 * (0.35 + 0.65 * clear) + exp(-a * 7.0) * 0.2 * clear);
          // (never dimmer than the glow it sits in)
          c = mix(c, max(face, c + 0.06), disc * over * (0.35 + 0.65 * uSun.y));
        }

        // ── the clouds: a deck overhead, lit from the sun's side, and a veil above it ──
        #ifdef AS_AIR
        #ifdef AS_GIANT
        vec3 upper = mix(c,asCloudDeck(dir,mu,low,c),.54);
        c = asStormLight(dir,upper,low,mu);
        #else
        c = asCloudDeck(dir,mu,low,c);
        #endif
        #else
        vec2 q = dir.xz / max(.1,y + 0.12) * 1.4 + uNight.w * uCloud.y * vec2(1.0, 0.35);
        #ifdef SKY_VEIL
        float veil = skyFbm3(q * vec2(0.22, 0.75) + vec2(31.0, 17.0) + uNight.w * uCloud.y * 0.6);
        float wisp = smoothstep(0.5, 0.85, veil) * uCloud.z * clear;
        c = mix(c, mix(uCloudShade, uCloudLit, 0.8), wisp * 0.55);
        #endif
        float n = skyFbm(q);
        float edge = 0.75 - 0.5 * uCloud.x;
        float cloud = smoothstep(edge - 0.08, edge + 0.12, n);
        if (cloud > 0.0) {
          float core = smoothstep(edge, edge + 0.3, n);
          #ifdef SKY_LIT
          // thinner toward the sun here: this is a sunward edge, and bright
          vec2 sunward = normalize(uSunDir.xz + vec2(1e-5)) * (uSun.x > 0.0 ? 1.0 : 0.0);
          float light = clamp(0.62 + (skyFbm3(q) - skyFbm3(q + sunward * 0.32)) * 2.6, 0.0, 1.0) * (1.0 - 0.5 * core);
          #else
          float light = 0.7 - 0.4 * core;
          #endif
          vec3 body = mix(uCloudShade, uCloudLit, light);
          // a bright rim where the sun stands behind thin cloud
          body += uSunCol * uSun.y * sunUp * pow(max(mu, 0.0), 14.0) * (1.0 - core) * 0.45;
          // far cloud takes the haze's colour
          body = mix(body, low, exp(-y * 10.0) * 0.85);
          c = mix(c, body, cloud * 0.94 * smoothstep(0.0, 0.11, y) * step(.001,uCloud.x));
        }
        #endif
        // (dust or ash in the air: the low sky flatter)
        c = mix(c, low, uNight.y * 0.3 * (1.0 - smoothstep(0.0, 0.45, y)) * step(0.0, y));
        // (a grain under the eye's notice, so the long gradients don't band)
        c += (skyHash(gl_FragCoord.xy) - 0.5) / 255.0;
        #ifdef SKY_ENV
        // (baked as light: the screen's numbers back to the scene's)
        c = max(c, vec3(0.0));
        c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
        #endif
        #ifdef SKY_HDR
        // (drawn into a frame of scene light: the light the tone map turns into this sky)
        c = shownLight(max(c, vec3(0.0)), uShown);
        #endif
        gl_FragColor = vec4(c, 1.0);
      }`;
// the sun's disc and its limb, left out of the sky baked as light (the sun's own light gives it)
const DISC = 'c = mix(c, max(face, c + 0.06), disc * over * (0.35 + 0.65 * uSun.y));';

// what a tier draws: the noise's octaves, whether the clouds are lit by a second look
// toward the sun, and the veil over them
const FINE = { low: { octaves: 3, lit: false, veil: false }, mid: { octaves: 4, lit: true, veil: false }, high: { octaves: 5, lit: true, veil: true } };

export function skyDefines(look, tier = 'mid') {
  const fine = FINE[tier] ?? (tier === 'ultra' ? FINE.high : FINE.mid);
  return {
    SKY_OCTAVES: fine.octaves,
    ...(fine.lit ? { SKY_LIT: '' } : {}),
    ...(fine.veil ? { SKY_VEIL: '' } : {}),
    ...(look.rings ? { SKY_RINGS: '' } : {}),
    ...(look.moons.length ? { SKY_MOONS: '' } : {}),
    ...(look.companions?.length ? { SKY_COMPANIONS: '' } : {}),
  };
}

// a colour as the screen shows it, its numbers unconverted: what the house's fog mixes with
export const shownOf = (hex) => new THREE.Color().setRGB(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), THREE.LinearSRGBColorSpace);

// (`shown`: { value }, the exposure of a frame of scene light the dome is drawn into, mapped by a
// later pass: the dome then writes the light that maps to its colours, lib/three/light/develop.js)
export function createSky(look, { tier = 'mid', renderer, chart, load, turning = false, shown = null } = {}) {
  const giant = look.astra?.k === 3 || look.astra?.k === 4;
  const air = look.astra && (tier !== 'low' || giant) ? airUniforms(look.astra) : null;
  const fronts = air && weatherFronts(look, { tier, renderer, coarse: touchScreen(), load });
  const night = nightLayers(chart,renderer,tier,look.stars>.003 || turning, Boolean(look.rings));
  const defines = { ...skyDefines(look, tier), ...(air ? { AS_AIR: 1 } : {}), ...night?.defines,
    ...(fronts ? { AS_FRONTS: 1 } : {}),
    ...(giant ? { AS_GIANT: 1, AS_STEPS:gasSteps(tier) } : {}) };
  const sunDir = new THREE.Vector3(...(look.sun?.dir ?? look.light.dir));
  const halo = shownOf(look.halo);
  const moons = Array.from({ length: MOONS }, (_, i) => look.moons[i]);
  const uniforms = {
    ...(shown ? { uShown: shown } : {}),
    ...air,
    ...fronts?.uniforms,
    ...night?.uniforms,
    ...(giant ? weatherDeck(look.astra) : {}),
    // (the scene's own colours: an occurrence tints these, and the shader shows them)
    uLow: { value: new THREE.Color(look.low) },
    uHigh: { value: new THREE.Color(look.high) },
    uBelow: { value: look.below },
    uHalo: { value: halo },
    uSunDir: { value: sunDir },
    uSunCol: { value: shownOf(look.sun?.colour ?? '#000000') },
    uSun: { value: new THREE.Vector4(look.sun?.size ?? 0, look.sun?.glow ?? 0, look.hour.day, look.hour.dusk) },
    uNight: { value: new THREE.Vector4(look.stars, look.murk, look.seed, 0) },
    uCloud: { value: new THREE.Vector4(look.clouds.cover, look.clouds.drift, look.clouds.veil, 0) },
    uCloudLit: { value: shownOf(look.clouds.lit) },
    uCloudShade: { value: shownOf(look.clouds.shade) },
    uBand: { value: new THREE.Vector3(...look.band) },
  };
  if (look.rings) {
    // (the planet's axis as it leans here: `tilt` the latitude, `yaw` the way north)
    const { tilt, yaw } = look.rings;
    uniforms.uRingN = { value: new THREE.Vector3(Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt), Math.sin(yaw) * Math.cos(tilt)) };
    uniforms.uRing = { value: new THREE.Color(look.rings.colour) };
  }
  if (look.moons.length) {
    uniforms.uMoons = { value: moons.map((m) => (m ? new THREE.Vector4(...m.dir, m.size) : new THREE.Vector4(0, 1, 0, 1))) };
    uniforms.uMoonColours = { value: moons.map((m) => new THREE.Color(m?.colour ?? '#000000')) };
    uniforms.uMoonCount = { value: Math.min(MOONS, look.moons.length) };
  }
  const companions = look.companions ?? [];
  if (companions.length) {
    const comp = Array.from({ length: COMPANIONS }, (_, i) => companions[i]);
    uniforms.uComps = { value: comp.map((k) => (k ? new THREE.Vector4(...k.dir, k.size) : new THREE.Vector4(0, -1, 0, 1e-3))) };
    uniforms.uCompCols = { value: comp.map((k) => (k ? new THREE.Vector4(...shownOf(k.colour).toArray(), k.glow) : new THREE.Vector4())) };
    uniforms.uCompCount = { value: Math.min(COMPANIONS, companions.length) };
  }
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms,
    defines: shown ? { ...defines, SKY_HDR: '' } : defines,
    vertexShader: VERT,
    fragmentShader: shown ? FRAG.replace('void main()', `uniform float uShown;${LIGHT_GLSL}\n      void main()`) : FRAG,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.name = 'flight-sky';
  const envMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms,
    defines: { ...defines, SKY_ENV: '' },
    vertexShader: VERT,
    fragmentShader: FRAG.replace(DISC, '#ifndef SKY_ENV\n        ' + DISC + '\n        #endif'),
  });
  const fogSky = { low: shownOf(look.low), high: shownOf(look.high), below: look.below, halo };
  const hexInto = (c, hex) => c.setRGB(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), THREE.LinearSRGBColorSpace);
  return {
    mesh,
    envMaterial,
    fronts: fronts?.uniforms,
    air: fogSky,
    sunDir,
    // the same sky at another hour (./skyLook.js's look again, the day having turned): its air, its
    // sun, its clouds' light and its stars, into the uniforms it was made with. What hangs in it
    // (the moons, the rings, the companions' places) stays as it was made
    set(now) {
      uniforms.uLow.value.set(now.low);
      uniforms.uHigh.value.set(now.high);
      uniforms.uBelow.value = now.below;
      hexInto(halo, now.halo);
      sunDir.set(...(now.sun?.dir ?? now.light.dir));
      hexInto(uniforms.uSunCol.value, now.sun?.colour ?? '#000000');
      uniforms.uSun.value.set(now.sun?.size ?? 0, now.sun?.glow ?? 0, now.hour.day, now.hour.dusk);
      uniforms.uNight.value.x = now.stars;
      uniforms.uNight.value.y = now.murk;
      hexInto(uniforms.uCloudLit.value, now.clouds.lit);
      hexInto(uniforms.uCloudShade.value, now.clouds.shade);
      hexInto(fogSky.low, now.low);
      hexInto(fogSky.high, now.high);
      fogSky.below = now.below;
    },
    // the clouds' drift and the stars' twinkle
    tick(clock, eye, at = [0,0,0]) {
      uniforms.uNight.value.w = clock;
      fronts?.tick(clock);
      if (air && eye) {
        air.asEye.value.set(modAir(eye.x+at[0]), modAir(eye.z+at[2]), eye.y+at[1], 0);
      }
      if (eye) night?.tick(eye.x+at[0],eye.z+at[2]);
    },
    dispose() {
      fronts?.dispose();
      night?.dispose();
    },
  };
}

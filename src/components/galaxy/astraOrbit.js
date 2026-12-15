// The Expanse, including ?seed pockets. The shader runs inside the same draw
// and uses the site's planet frame, projected footprint and stellar lights.
// Both texture objects live for the lifetime of the visible set, not per star.
import * as T from 'three';
import { takeAstraMap } from './shared/astraMaps';
import { giantTracks, placeGiantTracks } from '../../lib/space/giantWeather';
import { giantDeck } from './astraGiantDeck';
import { atmosphere, light, minerals } from './astraShell';

let turbulence = null;
let giantUsers = 0;

// Astra's surface lattice stores consecutive depth slices in R/G. Only
// those two channels are needed here. Terrain erosion never runs for a gas
// giant, and the 512² RG8 texture is shared across every active giant.
function giantNoise() {
  if (turbulence) return turbulence;
  const size = 512;
  const data = new Uint8Array(size * size * 2);
  let seed = 118009;
  for (let i = 0; i < data.length; i += 2) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    data[2 * (y * size + x) + 1] = data[2 * (((y + 17) & 511) * size + ((x + 37) & 511))];
  }
  turbulence = new T.DataTexture(data, size, size, T.RGFormat);
  turbulence.wrapS = turbulence.wrapT = T.RepeatWrapping;
  turbulence.minFilter = turbulence.magFilter = T.LinearFilter;
  turbulence.needsUpdate = true;
  return turbulence;
}

export function orbitGrade(px) {
  const t = T.MathUtils.clamp((px - 110) / 655, 0, 1);
  return t * t * (3 - 2 * t);
}

export const giantOf = (profile) => profile.k === 3 || profile.k === 4;

// Every level wears the same orbit shading. A level reads the weather and
// the erosion tile at its own size (scripts/astra-weather.mjs's two,
// scripts/astra-relief-tiers.mjs's three), and marches the cloud column in
// its own number of samples (uAstraDetail.w, astraShell.js): fewer texels and
// fewer steps on a weaker chip, never a missing layer.
export const ASTRA_MAPS = {
  low: { weather: 'weather-sm', relief: 'relief-xs' },
  mid: { weather: 'weather-sm', relief: 'relief-sm' },
  high: { weather: 'weather', relief: 'relief' },
  ultra: { weather: 'weather', relief: 'relief' },
};
// The disc's height in pixels at which the erosion tile is asked for: where
// orbitGrade leaves zero, so the tile is in hand as its relief starts to show.
export const RELIEF_PX = 110;

export function astraOrbit(profile, tier, uniforms, load) {
  const sharp = tier === 'ultra' || tier === 'high';
  const maps = ASTRA_MAPS[tier] ?? ASTRA_MAPS.mid;
  const cloud = profile.air > 0 && profile.cloud > .005;
  const gas = giantOf(profile);
  const tracks = gas ? giantTracks(profile) : null;
  const cells = gas ? new Float32Array(16) : null;
  const flow = gas ? new Float32Array(16) : null;
  const bindings = [];
  const state = new T.Vector4();
  const ray = profile.ray ?? [0, 0, 0];
  Object.assign(uniforms, {
    uAstraWorld: { value: new T.Vector4(profile.seed, profile.k, profile.radiusKm, profile.temp) },
    uAstraAir: { value: new T.Vector4(profile.air, profile.haze, profile.cloud, profile.jet) },
    uAstraRay: { value: new T.Vector3(...ray) },
    uAstraDisc: { value: new T.Vector2() },
    uAstraDetail: { value: state },
    uWeatherVolume: { value: null },
    uRockField: { value: null },
  });
  if (gas) {
    Object.assign(uniforms, {
      uGiantCells: { value: cells },
      uGiantDynamics: { value: flow },
      uGiantTint: { value: new T.Color(profile.tint ?? 0xcca785) },
      uGiantNoise: { value: null },
      uGiantTime: { value: 0 },
    });
  }
  let gone = false, seenAir = false, seenRock = false, giantTime = -Infinity;
  const read = (name, slot) => {
    const ref = takeAstraMap(name, load);
    bindings.push(ref);
    ref.ready.then(t => { if (t && !gone) slot.value = t; });
  };
  return {
    draw(px) {
      if (gone) return;
      state.x = orbitGrade(px);
      if (!seenAir && px > 52 && (gas || cloud)) {
        seenAir = true;
        if (gas) {
          uniforms.uGiantNoise.value = giantNoise();
          giantUsers++;
        } else read(maps.weather, uniforms.uWeatherVolume);
      }
      if (!seenRock && px > RELIEF_PX && !gas) {
        seenRock = true;
        read(maps.relief, uniforms.uRockField);
      }
    },
    step(dt, time) {
      if (gas && seenAir && Math.abs(giantTime - time) >= .1) {
        giantTime = time;
        placeGiantTracks(cells, flow, tracks, profile.radiusKm, time);
        uniforms.uGiantTime.value = time % 98304;
      }
      if (uniforms.uWeatherVolume.value || (gas && seenAir)) state.y = Math.min(1, state.y + dt * .96);
      if (uniforms.uRockField.value) state.z = Math.min(1, state.z + dt * 1.2);
      state.w = sharp ? 1 : 0;
    },
    dispose() {
      if (gone) return;
      gone = true;
      if (gas && seenAir && --giantUsers === 0) {
        turbulence.dispose();
        turbulence = null;
      }
      for (const ref of bindings) ref.dispose();
      bindings.length = 0;
    },
  };
}

// Apply after the skin splice so orbit and non-orbit planets sample the same
// atmosphere. The shader key includes code, never the seed or the texture.
export function astraFragment(frag, gas = false) {
  const clouds = gas
    ? 'if (uAstraDetail.y > 0.) astraGiantDeck(P, eyeDir, s, Gt);'
    : 'astraClouds(P, eyeDir, s, thick);';
  // Replace the complete light loop, including bodySkin's point-source glint.
  // Keep its wet shore / sea / ice masks even as the orbit map fades in.
  const start = frag.indexOf('  vec3 ccol = vec3(0.0);');
  const end = frag.indexOf('  vec3 nightSky = NIGHT_LIGHT *', start);
  if (start < 0 || end < 0) throw new Error('Astra orbital light loop has moved');
  const finish = frag.includes('float gGloss =') ? 'gGloss, gRough' : '0., .5';
  const direct = `  vec3 ccol = vec3(0.);
  float variance = min(.18, .32 * (dot(dFdx(N),dFdx(N)) + dot(dFdy(N),dFdy(N))));
  for (int i = 0; i < 2; i++) {
    if (dot(uSunCol[i], uSunCol[i]) == 0.) continue;
    vec3 L = uSunDir[i];
    float mu = dot(Ng, L);
    float disc = max(.004, uAstraDisc[i]);
    float lit = smoothstep(-disc, disc, mu);
    vec3 source = uSunCol[i] * astraSun(max(mu, 0.) + .35 * max(0., disc - abs(mu)));
    col += astraSurfaceLight(s, N, V, L, nv, mu, disc, variance, ${finish}, source * lit, uSunCol[i]);
    ccol += astraCloudLight * source * smoothstep(-.15, .45, mu) * (.4 + .6 * smoothstep(-.05, .7, mu));
  }
`;
  return (frag.slice(0, start) + direct + frag.slice(end))
    .replace('void main() {', atmosphere + minerals + light + (gas ? giantDeck : '') + '\nvoid main() {')
    .replace('  vec3 N = normalize(R * normalize(P - Gt));', `  vec3 eyeDir = normalize(transpose(R) * (cameraPosition - vWorld));
  astraRelief(P, Gt, s);
  ${clouds}
  vec3 N = normalize(R * normalize(P - Gt));`)
    // Astra has no night fill: its ambient is the sky's share of the sun's
    // light at the point, and its bounce carries max(0, mu) (astra-universe
    // src/terrain.js:1640-1650). Past the terminator a world is black but
    // for what it emits. So the family shader's night light and its floors
    // are taken to nothing here.
    .replace('  vec3 nightSky = NIGHT_LIGHT *', '  vec3 nightSky = 0. * NIGHT_LIGHT *')
    .replace('0.018 + nightSky', 'nightSky')
    .replace('+ 0.012 + nightSky', '+ nightSky');
}

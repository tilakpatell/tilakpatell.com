// The Expanse, including ?seed pockets. The shader runs inside the same draw
// and uses the site's planet frame, projected footprint and stellar lights.
// Both texture objects live for the lifetime of the visible set, not per star.
import * as T from 'three';
import { forgetTexture } from '../../lib/three/textures';
import { atmosphere, light, minerals } from './astraShell';

const shared = new Map();
function take(url, load) {
  let entry = shared.get(url);
  if (!entry) {
    const ready = load(url, { color: false, wrap: true, aniso: 4 }).then(t => {
      if (!t) return null;
      t.wrapS = T.RepeatWrapping;
      t.wrapT = url.includes('weather') ? T.ClampToEdgeWrapping : T.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    }).catch(() => null);
    entry = { ready, refs: 0 };
    shared.set(url, entry);
  }
  entry.refs++;
  return {
    ready: entry.ready,
    dispose() {
      if (--entry.refs > 0) return;
      shared.delete(url);
      forgetTexture(url);
      entry.ready.then(t => t?.dispose());
    },
  };
}

export function orbitGrade(px) {
  const t = T.MathUtils.clamp((px - 110) / 655, 0, 1);
  return t * t * (3 - 2 * t);
}

export function astraOrbit(profile, tier, uniforms, load) {
  const sharp = tier === 'ultra' || tier === 'high';
  const cloud = profile.air > 0 && profile.cloud > .005;
  const gas = profile.k >= 3 && profile.k <= 5;
  const bindings = [];
  const state = new T.Vector4();
  const ray = profile.ray ?? [0, 0, 0];
  Object.assign(uniforms, {
    uAstraWorld: { value: new T.Vector4(profile.seed, profile.k, profile.radiusKm, profile.temp) },
    uAstraAir: { value: new T.Vector4(profile.air, profile.haze, profile.cloud, profile.jet) },
    uAstraRay: { value: new T.Vector3(...ray) },
    uAstraDetail: { value: state },
    uWeatherVolume: { value: null },
    uRockField: { value: null },
  });
  let gone = false, seenAir = false, seenRock = false;
  const read = (name, slot) => {
    const ref = take('/astra/' + name + '.webp', load);
    bindings.push(ref);
    ref.ready.then(t => { if (t && !gone) slot.value = t; });
  };
  return {
    draw(px) {
      if (gone) return;
      state.x = orbitGrade(px);
      if (!seenAir && px > 52 && (gas || cloud)) {
        seenAir = true;
        read('weather', uniforms.uWeatherVolume);
      }
      if (!seenRock && px > 190 && !gas && sharp) {
        seenRock = true;
        read('relief', uniforms.uRockField);
      }
    },
    step(dt) {
      if (uniforms.uWeatherVolume.value) state.y = Math.min(1, state.y + dt * .96);
      if (uniforms.uRockField.value) state.z = Math.min(1, state.z + dt * 1.2);
      state.w = sharp ? 1 : 0;
    },
    dispose() {
      gone = true;
      for (const ref of bindings) ref.dispose();
      bindings.length = 0;
    },
  };
}

// Apply after the skin splice so orbit and non-orbit planets sample the same
// atmosphere. The shader key includes code, never the seed or the texture.
export function astraFragment(frag) {
  return frag
    .replace('void main() {', atmosphere + minerals + light + '\nvoid main() {')
    .replace('  vec3 N = normalize(R * normalize(P - Gt));', `  vec3 eyeDir = normalize(transpose(R) * (cameraPosition - vWorld));
  astraRelief(P, Gt, s);
  astraClouds(P, eyeDir, s, thick);
  vec3 N = normalize(R * normalize(P - Gt));`)
    .replace('  vec3 ccol = vec3(0.0);', `  vec3 ccol = vec3(0.0);
  float variance = min(.18, .32 * (dot(dFdx(N),dFdx(N)) + dot(dFdy(N),dFdy(N))));
  float cloudScatter = astraCloudLight;`)
    .replace('    float lit = smoothstep(-0.05, 0.12, mu);', `    float lit = smoothstep(-.022, .054, mu);
    sunC *= astraSun(mu);`)
    .replace(/ {4}float spec = [^;]+;/, '    float spec = astraGlint(nh, nv, ndl, dot(V,H), variance);')
    .replace('    ccol += sunC *', '    ccol += cloudScatter * sunC *')
    .replace('  vec3 nightSky = NIGHT_LIGHT *', '  vec3 nightSky = .155 * NIGHT_LIGHT *')
    .replace('0.018 + nightSky', '0.0024 + nightSky')
    .replace('+ 0.012 + nightSky', '+ 0.002 + nightSky');
}

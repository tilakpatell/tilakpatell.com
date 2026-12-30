// Shared shader-free house-look core for ./house.js (classic GLSL) and
// ./houseNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';

export const LOOK = {
  shadow: 0x9d93c4,
  edge: [0.16, 0.82],
  mix: 1,
  form: 1,
  formFloor: 0.4,
  formCap: 2,
  fogLow: 0xf6dfb0,
  fogHigh: 0x3f7ccc,
  fogBelow: 0.92,
  halo: 0x000000,
  fogMix: 1,
  exposure: 1.4,
};

export const PHYSICAL = Object.freeze({ physical: true, mix: 0, exposure: 1 });
export const STANDARD = { roughness: 0.6, metalness: 0 };
export const ownShade = (m) => Boolean(m.userData.spaceLight || m.userData.floorShadow);
export const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial));
export const colour = (v, out) => (v?.isColor ? out.copy(v) : out.set(v));

const VIOLET = new THREE.Color(0x7a6ad8);
export const lumOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export function makeLookUniforms(wrap, extra = {}) {
  return {
    ...extra,
    uLookRef: wrap(new THREE.Color(1, 1, 1)),
    uLookShadow: wrap(new THREE.Color()),
    uLookEdge: wrap(new THREE.Vector2()),
    uLookMix: wrap(1),
    uLookFogLow: wrap(new THREE.Color()),
    uLookFogHigh: wrap(new THREE.Color()),
    uLookFogBelow: wrap(1),
    uLookSunDir: wrap(new THREE.Vector3(0, 1, 0)),
    uLookHalo: wrap(new THREE.Color()),
    uLookFogMix: wrap(1),
    uLookBounce: wrap(new THREE.Vector3(1.5, 0.5, 0.6)),
    uLookTint: wrap(new THREE.Color(0, 0, 0)),
    uLookForm: wrap(new THREE.Vector3(0, 1, 1)),
  };
}

export function createHouseBase({ look = {}, uniforms, patched, patch, adoptMaterial = null, makeMaterial, onGround }) {
  const physical = look.physical === true;
  const form = { amount: 1, floor: 1, cap: 1, sky: new THREE.Color(0, 0, 0) };
  const retint = () => {
    const { uLookTint: t, uLookShadow: sh, uLookForm: f } = uniforms;
    const known = lumOf(form.sky) > 1e-4;
    f.value.set(known ? form.amount : 0, form.floor, form.cap);
    if (known) t.value.setRGB(sh.value.r / Math.max(form.sky.r, 1e-4), sh.value.g / Math.max(form.sky.g, 1e-4), sh.value.b / Math.max(form.sky.b, 1e-4));
    else t.value.setRGB(0, 0, 0);
  };
  const set = (o = {}) => {
    const u = uniforms;
    if (o.shadow != null) colour(o.shadow, u.uLookShadow.value);
    if (o.edge) u.uLookEdge.value.set(o.edge[0], o.edge[1]);
    if (o.mix != null) u.uLookMix.value = o.mix;
    if (o.fogLow != null) colour(o.fogLow, u.uLookFogLow.value);
    if (o.fogHigh != null) colour(o.fogHigh, u.uLookFogHigh.value);
    if (o.fogBelow != null) u.uLookFogBelow.value = o.fogBelow;
    if (o.halo != null) colour(o.halo, u.uLookHalo.value);
    if (o.fogMix != null) u.uLookFogMix.value = o.fogMix;
    if (o.form != null) form.amount = o.form;
    if (o.formFloor != null) form.floor = o.formFloor;
    if (o.formCap != null) form.cap = o.formCap;
    retint();
  };
  set({ ...LOOK, ...look });

  const tmp = new THREE.Color();
  return {
    uniforms,
    toneMapping: physical ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping,
    exposure: look.exposure ?? LOOK.exposure,
    physical,
    set,
    adopt(root) {
      let n = 0;
      root?.traverse?.((o) => {
        if (adoptMaterial) {
          if (!o.material) return;
          if (Array.isArray(o.material)) o.material = o.material.map(adoptMaterial);
          else o.material = adoptMaterial(o.material);
        }
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (patch(m)) n += 1;
      });
      return n;
    },
    material(opts = {}) {
      const m = makeMaterial(opts, physical);
      patch(m);
      return m;
    },
    light({ sun = null, hemi = null, ambient = null, env = null } = {}) {
      const ref = uniforms.uLookRef.value.setRGB(0, 0, 0);
      const sky = form.sky.setRGB(0, 0, 0);
      if (hemi) sky.add(tmp.copy(hemi.color).multiplyScalar(hemi.intensity));
      if (ambient) sky.add(tmp.copy(ambient.color).multiplyScalar(ambient.intensity));
      sky.multiplyScalar(1 / Math.PI);
      if (env?.level) sky.add(tmp.copy(env.level).multiplyScalar(env.intensity ?? 1));
      ref.copy(sky);
      if (sun) ref.add(tmp.copy(sun.color).multiplyScalar(sun.intensity / Math.PI));
      ref.setRGB(Math.max(ref.r, 1e-3), Math.max(ref.g, 1e-3), Math.max(ref.b, 1e-3));
      retint();
    },
    ground(map, { height = 1.5, strength = 0.5, offset = 0.6 } = {}) {
      Object.assign(uniforms, map.uniforms);
      uniforms.uLookBounce.value.set(height, strength, offset);
      onGround(map);
      for (const m of patched) m.needsUpdate = true;
    },
    sky({ low = null, high = null, below = null, sunDir = null, halo = null } = {}) {
      if (low) colour(low, uniforms.uLookFogLow.value);
      if (high) colour(high, uniforms.uLookFogHigh.value);
      if (below != null) uniforms.uLookFogBelow.value = below;
      if (sunDir) uniforms.uLookSunDir.value.copy(sunDir).normalize();
      if (halo) colour(halo, uniforms.uLookHalo.value);
    },
  };
}

export function shadowFor(mood) {
  if (mood.shadow != null) return mood.shadow;
  const sky = new THREE.Color(mood.hemiSky ?? 0xcfe2ff);
  const want = 0.42 * lumOf(sky) * (mood.hemi ?? 1);
  const c = sky.clone().lerp(VIOLET, 0.35);
  const l = lumOf(c);
  if (l > 0) c.multiplyScalar(want / l);
  return c.getHex();
}

export function houseOnWith(createHouse, { renderer, scene, sun = null, hemi = null, ambient = null, env = null, keepExposure = false, toneMap = true, look = {} }, afterAdopt = null) {
  const house = createHouse(look);
  if (toneMap) {
    renderer.toneMapping = house.toneMapping;
    if (!keepExposure) renderer.toneMappingExposure *= house.exposure;
  }
  const sky = hemi ?? ambient;
  house.adopt(scene);
  afterAdopt?.(renderer, scene, house);
  const seen = { hex: -1, k: -1 };
  let pinned = look.shadow ?? null;
  house.shade = (c = null) => {
    pinned = c;
    if (c != null) house.set({ shadow: c });
    seen.hex = -1;
    seen.k = -1;
  };
  const envLight = env ? { level: null, intensity: 1, of: null } : null;
  house.follow = ({ adopt = false } = {}) => {
    if (envLight) {
      if (env.texture !== envLight.of) {
        envLight.of = env.texture;
        envLight.level = envLevel(env.texture);
        seen.k = -1;
      }
      envLight.intensity = typeof env.intensity === 'function' ? env.intensity() : (env.intensity ?? 1);
    }
    house.light({ sun, hemi, ambient, env: envLight });
    if (pinned != null) {
      // pinned shadow colour kept as set
    } else if (envLight?.level) {
      if (envLight.intensity !== seen.k) {
        seen.k = envLight.intensity;
        house.set({ shadow: shadowFromEnv(envLight.level, envLight.intensity) });
      }
    } else if (sky) {
      const hex = sky.color.getHex();
      if (hex !== seen.hex || sky.intensity !== seen.k) {
        seen.hex = hex;
        seen.k = sky.intensity;
        house.set({ shadow: shadowFor({ hemiSky: hex, hemi: sky.intensity }) });
      }
    }
    if (adopt) house.adopt(scene);
  };
  house.follow();
  return house;
}

export function envLevel(texture) {
  const img = texture?.image;
  const data = img?.data;
  if (!data || !img.width || !img.height) return texture?.userData?.level ?? null;
  const { width: w, height: h } = img;
  const ch = Math.round(data.length / (w * h));
  const half = data instanceof Uint16Array;
  const read = (k) => (half ? THREE.DataUtils.fromHalfFloat(data[k]) : data[k]);
  const sum = [0, 0, 0];
  let weight = 0;
  const sx = Math.max(1, Math.floor(w / 256));
  const sy = Math.max(1, Math.floor(h / 128));
  for (let y = 0; y < h; y += sy) {
    const lat = (0.5 - (y + 0.5) / h) * Math.PI;
    const wy = Math.cos(lat);
    for (let x = 0; x < w; x += sx) {
      const k = (y * w + x) * ch;
      sum[0] += read(k) * wy;
      sum[1] += read(k + 1) * wy;
      sum[2] += read(k + 2) * wy;
      weight += wy;
    }
  }
  return new THREE.Color(sum[0] / weight, sum[1] / weight, sum[2] / weight);
}

export function shadowFromEnv(level, intensity = 1) {
  const c = level.clone();
  const l = lumOf(c);
  if (l <= 0) return 0x000000;
  c.multiplyScalar(1 / Math.max(c.r, c.g, c.b)).lerp(VIOLET, 0.35);
  c.multiplyScalar((1.33 * l * intensity) / lumOf(c));
  return c.getHex();
}

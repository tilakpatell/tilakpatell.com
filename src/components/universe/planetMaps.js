// The universe map's planet maps: which there are, the file for each at a
// detail level, loading them all (the set every planet wears from the start)
// and the finer set a planet wears near (nearMaps.js), swapped in place.
//
//   mapFile(name, level) → the file for a planet map at lib/detail's level
//   loadTextures({ small, level, maxTextureSize, onStep, only }) → the textures (any that fail are just missing;
//     onStep(k) hears the share of them in, 0 to 1, for the map's loading screen)
//   mapsOf(id), nearSet(id, level) → a planet's maps, and the finer ones it wears near
//   mapSwapper(group, T, names) → swap(T2 | null)
//   mapFade(mat) → { uFadeMap, uFadeMix } | null: a colour map faded from the
//     one it wore, as the near one goes on (fadeStep says how far by when)

import * as THREE from 'three';
import { MAP_SLOTS, loadTexture, sharpen } from '../../lib/three/textures';
import { detailLevel } from '../../lib/detail';
import { device } from '../../lib/device';
import K8_BAKED from '../../../public/textures/universe/k8.json';
import REAL16_BAKED from '../../../public/textures/universe/real16.json';

const BASE = '/textures/universe/';
const ASTRA = '/astra/explorer/assets/';
// Earth's measured maps at 8,192 (scripts/real-maps.mjs: NASA's Blue Marble
// and Black Marble), worn near where the device has room for them.
const EARTH = { earth: 'earth-8k.webp', 'earth-night': 'earth-night-8k.webp' };
// Each map: whether it's a colour (sRGB) or data (normals, roughness, a
// cloud's alpha), and which sizes it comes in: `sm`, a half-size copy for a
// phone or a weak device; `hq`, a copy at twice the texels for a strong
// graphics card (lib/detail's 'ultra'), so a planet filling the screen and
// the Milky Way behind it stay sharp as the camera comes in. The fandoms'
// own maps are baked by scripts/build-fandom-planets.mjs (Middle-earth,
// Breaking Bad, the Caribbean, C-137, the Office, Music, Marvel's Earth-616,
// Hogwarts' world) at all three sizes, and Cronenberg World's coasts; Earth's, the sun's and the sky's by
// scripts/build-universe-textures.py (--hq for the -hq set); Cybertron's and
// Invincible's by their own scripts (Invincible's at all three sizes and an
// -xl; Cybertron's 2048 on high and up, 1024 below, and an -xl worn near;
// `wide`: its standard copy is twice the other planets', so a desktop starts
// on the half and wears the 2048 near, as the others wear their -hq).
// 'sky-glow' is the Milky Way's light only, baked from the 8K sky by
// scripts/bake-universe-sky.mjs; the map lights with it and draws
// galaxy/sky.js's sky. 'sky' itself, with its stars, is the Earth's.
// `half`: its -sm copy on every device. It's only ever drawn into the light
// the map is lit by (post.js's createSpaceEnvironment: a cube 256 a face,
// 1024 texels round), so the 2048 already has twice what's read; the 4096 a
// desktop took was 390 kB more of the front door and 33 MB more on the card.
const map = (names, opts) => names.map((n) => [n, opts]);
const MAPS = Object.fromEntries([
  ...map(['music', 'middleearth', 'marvel', 'breakingbad', 'caribbean', 'office', 'rickmorty', 'potter', 'invincible'], { sm: true, hq: true, xl: true, colour: true }),
  ...map(['middleearth-clouds', 'rickmorty-clouds', 'earth', 'earth-night', 'sun'], { sm: true, hq: true, colour: true }),
  ...map(['middleearth-normal', 'office-normal', 'breakingbad-normal', 'caribbean-clouds', 'earth-clouds', 'potter-clouds'], { sm: true, hq: true, colour: false }),
  ...map(['caribbean-normal', 'invincible-normal', 'potter-normal'], { sm: false, hq: true, colour: false }),
  ...map(['transformers-normal'], { sm: true, hq: false, wide: true, colour: false }),
  ...map(['transformers'], { sm: true, hq: false, xl: true, wide: true, colour: true }),
  ...map(['middleearth-night', 'breakingbad-night', 'invincible-night'], { sm: true, hq: false, colour: true }),
  ...map(['sky-glow'], { sm: true, hq: false, half: true, colour: true }),
  ...map(['breakingbad-clouds', 'invincible-clouds'], { sm: true, hq: false, colour: false }),
  ...map(['middleearth-glow', 'caribbean-night', 'rickmorty-night', 'invincible-glow', 'potter-night', 'potter-glow', 'marvel-night', 'office-night'], { sm: false, hq: false, colour: true }),
  // (the home stations' plating, 1,024 and a 512 copy: scripts/bake-station-plates.mjs)
  ...map(['plates', 'hull'], { sm: true, hq: false, colour: true }),
  ...map(['plates-normal', 'plates-rough', 'hull-normal', 'hull-rough'], { sm: true, hq: false, colour: false }),
  ...map(['transformers-glow-sm', 'middleearth-rough', 'office-rough', 'breakingbad-rough', 'caribbean-rough', 'earth-rough', 'rickmorty-rough', 'invincible-rough', 'potter-rough', 'marvel-rough', 'music-rough', 'transformers-rough', 'cronenberg-land'], { sm: false, hq: false, colour: false }),
]);

export const MAP_NAMES = Object.keys(MAPS);

// The cloud shadows and the flowing solar surface sample past the longitude seam.
// Set wrapping on load, before the first upload, as the chip keeps the
// wrapping it was sent with (clamped, its last column smeared into stripes
// along the latitudes past the turn). wrapRound(name, texture) → texture
export function wrapRound(name, t) {
  if (t && (name.endsWith('-clouds') || name === 'sun' || name === 'earth-normal')) t.wrapS = THREE.RepeatWrapping;
  return t;
}

// The file for a map at a detail level (lib/detail): on a strong card the
// `-xl` (4096, KTX2: a quarter of the memory raw would take) where there is
// one, else the `-hq` copy where there is one; the standard file on a
// desktop; the `-sm` half on a phone or a weak device where there is one.
// `xl: false` passes over the -xl (what ultra wears from the start: the -xl
// is only ever worn near, nearMaps.js). `far: true` is what a planet wears
// from across the map: on a desktop a `wide` map's half (Cybertron's two
// 2048 maps were 1 MB of the front door's first load, on a planet a few
// pixels across from the home system), the same file otherwise.
export function mapFile(name, level = 'high', { xl: big = true, far = false } = {}) {
  const { sm = true, hq = false, xl = false, wide = false, half: always = false } = MAPS[name] ?? {};
  if (level === 'ultra' && xl && big) return `${name}-xl.ktx2`;
  const half = sm && (always || level === 'mid' || level === 'low' || (level === 'high' && far && wide));
  const suffix = half ? '-sm' : level === 'ultra' ? (hq ? '-hq' : '') : '';
  return `${name}${suffix}.webp`;
}

// The colour maps baked at 8192 too (scripts/build-fandom-planets.mjs
// --ultra writes `<name>-8k.ktx2` and lists it in k8.json): worn near at
// ultra only, over the -xl. Too big to keep in the repository (about 20 MB
// each): the list is empty until they're baked on the owner's machine and
// published with the site, and nothing asks for one that isn't listed.
export const K8 = new Set(K8_BAKED);

// The real bodies' day sides baked at 16,384 (scripts/real-maps.mjs --16k
// writes `<name>-16k.ktx2` and lists it in real16.json): worn near at ultra
// on a chip whose textures go that wide, over the 8,192.
export const REAL16 = new Set(REAL16_BAKED);

// A planet's own maps: those named for it ('middleearth', 'middleearth-normal'…;
// Earth's world is 'travel', its maps 'earth').
const MAP_PREFIX = { travel: 'earth' };
export function mapsOf(id) {
  const pre = MAP_PREFIX[id] ?? id;
  const names = MAP_NAMES.filter((n) => n === pre || n.startsWith(`${pre}-`));
  if (id === 'travel') names.push('earth-normal');
  return names;
}

// At Mid, distinguish a desktop choosing lighter effects from a phone or
// a small computer. Even a manual override must fit the graphics device.
// Two mipmapped 8K images alone take about 341 MiB of GPU memory. Keep
// those for desktops with ample RAM or an otherwise ungraded Ultra card.
function mapLimits(level, maxTextureSize, { phone, memory, saveData, detail, auto }) {
  const manualMid = level === 'mid' && detail === 'mid' && (auto === 'high' || auto === 'ultra');
  const desktop = level === 'high' || level === 'ultra' || manualMid;
  const large = desktop && !phone && !saveData && (memory == null || memory > 4) && maxTextureSize >= 4096;
  const native = large && !manualMid && maxTextureSize >= 8192 && (memory >= 8 || (memory == null && auto === 'ultra'));
  return { large, native, manualMid };
}

function farFile(name, level, large) {
  // Earth's -hq pair is itself 4096 wide. Never ask for it above the limit.
  const size = EARTH[name] && level === 'ultra' && !large ? 'high' : level;
  return mapFile(name, size, { xl: false, far: true });
}

// The ten authored colour maps stay their own even at 4096. Earth wears
// its measured day, night, relief and seas (docs/assets/real-bodies.md). A local fallback must never alias
// the resident far texture, which stays alive when the near set is freed.
export function nearSet(id, level, { k8 = K8, real16 = REAL16, maxTextureSize = Infinity, hardware = device() } = {}) {
  if (level === 'low') return [];
  const { large, native } = mapLimits(level, maxTextureSize, hardware);
  const set = [];
  for (const name of mapsOf(id)) {
    if (name === 'earth-normal') {
      if (native) set.push({ name, file: 'earth-normal-8k.webp', fallback: 'earth-normal-4k.webp', colour: false });
      else if (large) set.push({ name, file: 'earth-normal-4k.webp', colour: false });
      continue;
    }
    const { colour, xl } = MAPS[name];
    const standard = (level === 'mid' || EARTH[name]) && !large;
    const files = [mapFile(name, standard ? 'high' : 'ultra', { xl: false })];
    if (large && xl) files.unshift(mapFile(name, 'ultra'));
    if (large && name === 'earth-clouds') files.unshift('earth-clouds-4k.webp');
    if (large && name === 'earth-rough') files.unshift('earth-rough-4k.webp');
    if (large && level === 'ultra' && maxTextureSize >= 8192 && k8.has(name)) files.unshift(`${name}-8k.ktx2`);
    else if (native && EARTH[name]) files.unshift(EARTH[name]);
    if (native && level === 'ultra' && maxTextureSize >= 16384 && real16.has(name)) files.unshift(`${name}-16k.ktx2`);
    const far = farFile(name, level, large);
    const [file, fallback] = files.filter((f) => f !== far);
    if (file) set.push({ name, file, ...(fallback ? { fallback } : {}), colour });
  }
  return set;
}

export async function loadTextures({ small = false, level = small ? 'mid' : detailLevel(), maxTextureSize = Infinity, hardware = device(), onStep = null, only = null } = {}) {
  const T = { small }; // (and whether this is a phone, for the builders)
  const { large, manualMid } = mapLimits(level, maxTextureSize, hardware);
  const get = async (name, colour) => {
    const file = farFile(name, level, large);
    const standard = mapFile(name, 'high');
    const urls = [BASE + file];
    if (file !== standard) urls.push(BASE + standard);
    // The sun has no planet-style near swap. Use Astra's native 4096×2048
    // solar map on capable desktops and keep the site's own sizes as fallbacks.
    if (name === 'sun' && large && (!small || manualMid)) urls.unshift(ASTRA + 'sun.webp');
    for (const url of urls) {
      try {
        T[name] = wrapRound(name, await loadTexture(url, { color: colour }));
        return;
      } catch {
        // Try the next size. The shader provides a fallback if none load.
      }
    }
  };
  // (`only`: these names alone, for one who draws a ship and no planet: heroShip.js)
  const all = Object.entries(MAPS).filter(([name]) => !only || only.includes(name));
  let done = 0;
  await Promise.all(
    all.map(([name, { colour }]) => get(name, colour).then(() => onStep?.(++done / all.length))),
  );
  // Compile the ground's relief path once. A single level texel lives on
  // the far globe and is restored when the measured normals are evicted.
  if (T.earth && large) {
    const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
    T['earth-normal'] = wrapRound('earth-normal', sharpen(flat, { color: false }));
  }
  return T;
}

// A planet's maps swapped in place for its near ones, wherever they're
// worn: a material's slots and the uniforms its hooks read (the night side,
// the clouds' shadows), each taking the old one's wrapping, repeat, offset,
// colour space and anisotropy. mapSwapper(group, T, names) → swap(T2 | null);
// null puts its own back.
export function mapSwapper(group, T, names) {
  const own = names.filter((n) => T[n]);
  let swapped = [];
  return (T2) => {
    for (const [holder, key, old] of swapped) holder[key] = old;
    swapped = [];
    if (!T2) return;
    const by = new Map(own.filter((n) => T2[n]).map((n) => [T[n], T2[n]]));
    const put = (holder, key) => {
      const old = holder?.[key];
      const t = old && by.get(old);
      if (!t) return;
      // (the wrapping, the colour space and the sharpness are read as a
      // texture's sent to the chip, which nearMaps did before this: one that
      // differs is sent again, or it never reaches the picture. Loaded as the
      // planet's own were, none differs, and nothing is sent twice)
      const stale = t.wrapS !== old.wrapS || t.wrapT !== old.wrapT || t.colorSpace !== old.colorSpace || t.anisotropy !== old.anisotropy;
      t.wrapS = old.wrapS;
      t.wrapT = old.wrapT;
      t.repeat.copy(old.repeat);
      t.offset.copy(old.offset);
      t.colorSpace = old.colorSpace;
      t.anisotropy = old.anisotropy;
      if (stale) t.needsUpdate = true;
      holder[key] = t;
      swapped.push([holder, key, old]);
    };
    const seen = new Set();
    group.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        if (seen.has(m)) continue;
        seen.add(m);
        for (const slot of MAP_SLOTS) put(m, slot);
        for (const set of [m.uniforms, ...Object.values(m.userData ?? {})]) if (set && typeof set === 'object') for (const v of Object.values(set)) if (v && typeof v === 'object' && 'value' in v) put(v, 'value');
      }
    });
  };
}

// The swap to the near maps cross-faded on the colour map, the one the eye
// catches change (at twelve radii a 1024 map gives way to a 2048: the land
// sharpens and a coast moves a texel). The ground's colour reads both maps
// while uFadeMix runs 0 to 1, the old one in uFadeMap; then the one alone.
// Hooked last, outside every other hook on the ground, so what those multiply
// in after the map (the clouds' shadows, the detail) still comes after it.
// Only swapping in: going out the near set is freed at once, and the planet is
// fifteen radii off, too far for the change to be seen.
export const FADE_S = 0.6;
// how far a fade begun at `start` (s) is at `now`: 0 to 1, eased
export function fadeStep(start, now, len = FADE_S) {
  const k = Math.min(1, Math.max(0, (now - start) / len));
  return k * k * (3 - 2 * k);
}
export function mapFade(mat) {
  if (!mat?.map) return null;
  const u = { uFadeMap: { value: mat.map }, uFadeMix: { value: 1 } };
  mat.userData.fade = u;
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFadeMap;\nuniform float uFadeMix;').replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
      {
        vec4 sampledDiffuseColor = texture2D(map, vMapUv);
        if (uFadeMix < 1.0) sampledDiffuseColor = mix(texture2D(uFadeMap, vMapUv), sampledDiffuseColor, uFadeMix);
        diffuseColor *= sampledDiffuseColor;
      }
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => `fade${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return u;
}

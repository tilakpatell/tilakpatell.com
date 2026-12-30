// Shared shader-free surface-scan core for ./core.js (classic GLSL) and
// ./coreNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import SCANS from '../../../public/cc0/galaxy/index.json';
import { budget } from '../device';
import { loadTexture, sharpen } from './textures';

export const CORE = SCANS;
export const coreOf = (role) => SCANS[role] ?? null;

const BASE = '/cc0/galaxy';

export function coreFiles(role, { xl = false, small = false, index = SCANS, base = BASE } = {}) {
  const big = xl ? index[role]?.xl : null;
  const little = !big && small && index[role]?.sm;
  const file = (name) => (big ? `${base}/${role}/${name}-xl.${big}` : little ? `${base}/${role}/${name}-sm.webp` : `${base}/${role}/${name}.webp`);
  return { color: file('color'), normal: file('normal'), arm: index[role]?.arm ? `${base}/${role}/arm.webp` : null };
}

const loaded = new Map();
export function loadCore(role, { xl = false, small = false, base = BASE, index = SCANS } = {}) {
  const files = coreFiles(role, { xl, small, base, index });
  const key = files.color;
  if (!loaded.has(key)) {
    const loader = new THREE.TextureLoader();
    const get = (url, srgb) =>
      (/\.ktx2$/.test(url) ? loadTexture(url, { color: srgb }) : loader.loadAsync(url)).then((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        sharpen(t);
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      });
    const fallback = key !== coreFiles(role, { base, index }).color ? () => loadCore(role, { base, index }) : () => null;
    loaded.set(
      key,
      Promise.all([get(files.color, true), get(files.normal, false), files.arm ? get(files.arm, false) : null])
        .then(([map, normalMap, arm]) => ({ map, normalMap, arm }))
        .catch(fallback),
    );
  }
  return loaded.get(key);
}

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function meanColour(texture) {
  const img = texture?.image;
  if (!img) return null;
  let data = img.data;
  if (!data && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    try {
      g.drawImage(img, 0, 0, 16, 16);
      data = g.getImageData(0, 0, 16, 16).data;
    } catch {
      return null;
    }
  }
  if (!data?.length) return null;
  const srgb = texture.colorSpace === THREE.SRGBColorSpace || !img.data;
  const sum = [0, 0, 0];
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4)
    for (let k = 0; k < 3; k++) {
      const v = data[i + k] / 255;
      sum[k] += srgb ? toLin(v) : v;
    }
  return new THREE.Color().setRGB(sum[0] / n, sum[1] / n, sum[2] / n, THREE.LinearSRGBColorSpace);
}

const standIns = new Map();
function standIn(mean) {
  let s = standIns.get(mean);
  if (!s) {
    const px = (r, g, b) => {
      const t = new THREE.DataTexture(Uint8Array.from([r, g, b, 255]), 1, 1);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    };
    const v = Math.round(255 * mean ** 2.2);
    s = { map: px(v, v, v), normalMap: px(128, 128, 255) };
    standIns.set(mean, s);
  }
  return s;
}

export async function dressWith(wear, isLit, materials, roles, { strength = 0.55, normal = 0.9, keep = false, load = loadCore, tier = budget().tier } = {}) {
  const sized = tier === 'low' ? { small: true } : undefined;
  const jobs = Object.entries(roles).map(async ([name, role]) => {
    const m = materials[name];
    if (!isLit(m) || m.userData.core) return 0;
    const { metres = 2, mean: centre = 0.8 } = coreOf(role) ?? {};
    let worn = m;
    if (keep) worn = materials[name] = wear(m, standIn(centre), { metres, mean: centre, strength, normal });
    const scan = await load(role, sized);
    if (keep) {
      const u = worn.userData.core;
      if (!scan?.map) {
        u.uCoreStrength.value = 0;
        u.uCoreNormalStrength.value = 0;
        return 0;
      }
      u.uCoreMap.value = scan.map;
      u.uCoreNormal.value = scan.normalMap ?? u.uCoreNormal.value;
      u.uCoreNormalStrength.value = scan.normalMap ? normal : 0;
      return 1;
    }
    if (!scan) return 0;
    const mean = meanColour(m.map);
    if (mean) m.color.multiply(mean);
    if (m.map) m.map = null;
    if (m.normalMap) m.normalMap = null;
    materials[name] = wear(m, scan, { metres, mean: centre, strength, normal });
    return 1;
  });
  return (await Promise.all(jobs)).reduce((a, b) => a + b, 0);
}

const NOT_WORN = /skin|eye|glow|hair|lava|flame|fire|water|glass|pane|lamp|lantern|void|smoke|plume|web|silk|wax|food|bread|meat|flower|blossom|leaf|tuft|thatch|banner|flag|cloth|velvet|tapestry|fur|page|parchment|book|mouth|tooth|fang|gold|gilt|brass|pewter|ember|coal|statue|carve|emblem|shadow|robe/i;
const ROLE_NAMES = [
  [/bark/i, 'bark'],
  [/wood|timber|beam|log|plank|board|fence|barn|cart/i, 'wood'],
  [/turf|grass|lawn|moss/i, 'grass'],
  [/plaster|adobe|daub|^house$/i, 'adobe'],
  [/iron|steel|metal|gauntlet|armou?r/i, 'metal'],
  [/rock|cliff|crag|boulder|obsidian/i, 'rock'],
  [/stone|paving|wall|court|marble|ashlar|cobble|trim|vault|hearth/i, 'stone'],
  [/road|gravel/i, 'gravel'],
  [/sand/i, 'sand'],
  [/snow/i, 'snow'],
  [/mud|soil/i, 'mud'],
  [/^ash$/i, 'ash'],
];

export function rolesForWith(isLit, materials) {
  const out = {};
  for (const [name, m] of Object.entries(materials ?? {})) {
    if (!isLit(m) || m.userData?.noCore || m.emissiveMap || NOT_WORN.test(name)) continue;
    if (m.transparent && m.opacity < 1) continue;
    if (m.alphaMap || (m.alphaTest > 0 && m.map)) continue;
    const glow = m.emissive ? Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * (m.emissiveIntensity ?? 1) : 0;
    if (glow > 0.05) continue;
    const hit = ROLE_NAMES.find(([re]) => re.test(name));
    if (hit && coreOf(hit[1])) out[name] = hit[1];
  }
  return out;
}

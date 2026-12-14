// The materials a built hull wears, one a slot of lib/three/hull/build.js's,
// and its geometry from the builder's numbers. The plating, the worn plate
// and the dark steel are tiled PBR sets (scripts/space-hull-textures.mjs:
// colour, normal, and occlusion, roughness and metalness packed), at 4,096 on
// High and Ultra, 2,048 on Mid and 1,024 on Low: the same material on every
// level, its maps the level's. A part's own paint is its vertex colour over
// the set's colour, which is near white.
//
//   HULL_SIZE: { [level]: '4k' | '2k' | '1k' }; hullMapUrl(set, role, level)
//   hullMaterials({ renderer, level }) → Promise<{ [slot]: material }>, the maps loaded
//       (lib/three/textures' loadTexture: one download and one texture a file, whoever asks)
//   hullGeometry({ position, normal, uv, color }) → BufferGeometry
//   BAY_LIGHT: what a bay's baked light of 1 is worth to the room (its lightMap's strength)
//
// The slots: plating, worn, dark (the sets); rock (a craggy stone, its colour the
// material's own); bay (the worn plate, its vertex
// colour the light its strips throw there, baked by the plan, laid on as a
// light map of one texel: lit by its fixtures on every level, with no light
// added to the scene); pane (dark glass); glow and blink (what gives light:
// their vertex colours over 1, drawn as they are for the bloom to find).

import * as THREE from 'three';
import { loadTexture } from '../textures';

export const HULL_SIZE = Object.freeze({ low: '1k', mid: '2k', high: '4k', ultra: '4k' });
export const hullMapUrl = (set, role, level = 'high') => `/textures/space/hull/${set}-${role}-${HULL_SIZE[level] ?? '2k'}.ktx2`;
export const BAY_LIGHT = 2.6;

const SETS = Object.freeze({
  plating: { set: 'plating', metalness: 0.12, roughness: 1, normal: 1.4 },
  worn: { set: 'worn', metalness: 0.3, roughness: 1, normal: 1.2 },
  dark: { set: 'dark', metalness: 0.85, roughness: 1, normal: 1 },
  bay: { set: 'worn', metalness: 0.3, roughness: 1, normal: 1.2 },
  rock: { set: 'rock', normal: 1.6, plain: true },
});

export function hullGeometry({ position, normal, uv, color }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeBoundingSphere();
  return g;
}

let white = null;
const whiteTexel = () => {
  if (!white) {
    white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    white.channel = 0; // (the hull has one set of UVs)
    white.needsUpdate = true;
  }
  return white;
};

export async function hullMaterials({ renderer = null, level = 'high', load = loadTexture } = {}) {
  const maps = new Map();
  const mapOf = (set, role) => {
    const url = hullMapUrl(set, role, level);
    if (!maps.has(url)) maps.set(url, load(url, { renderer, color: role === 'color', wrap: true }));
    return maps.get(url);
  };
  const out = {};
  await Promise.all(
    Object.entries(SETS).map(async ([slot, s]) => {
      const [map, normalMap, arm] = await Promise.all([mapOf(s.set, 'color'), mapOf(s.set, 'normal'), s.plain ? null : mapOf(s.set, 'arm')]);
      // (stone: its scan's roughness reads wet under a low star, so it is matt throughout and no metal)
      const m = s.plain
        ? new THREE.MeshStandardMaterial({ map, normalMap, metalness: 0, roughness: 0.94 })
        : new THREE.MeshStandardMaterial({ map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm, metalness: s.metalness, roughness: s.roughness, vertexColors: true });
      // (stone's relief is eased at 1,024, where its fine normals glitter under a low star)
      m.normalScale.setScalar(s.plain && level === 'low' ? s.normal * 0.6 : s.normal);
      if (slot === 'bay') {
        m.lightMap = whiteTexel();
        m.lightMapIntensity = BAY_LIGHT;
      }
      m.name = `hull-${slot}`;
      out[slot] = m;
    }),
  );
  out.pane = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0.9, vertexColors: true, name: 'hull-pane' });
  out.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: 'hull-glow' });
  out.blink = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: 'hull-blink' });
  return out;
}

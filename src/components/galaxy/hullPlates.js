// The galaxy's ships whose hulls came without a full set of maps.
// scripts/fleet-panels.mjs bakes one set of weathered metal for all of
// them. Project on the model once, before making copies of it. Use the
// original UVs for markings, UV2 for nozzle light and UV3 for the plates.
import * as THREE from 'three';
import { surfaceLayer } from '../../lib/three/light/surfaceLayer';
import { modelTexCap } from '../../lib/detail';
import { device } from '../../lib/device';
import { loadTexture } from '../../lib/three/textures';
import { completeRing } from './lucrehulk';

// Tile repeats over the longest side, the material that carries the
// plating and, where the model came bare or in uniform scratched metal,
// its paint. A row without paint keeps the file's own markings.
const metal = /^ScratchedMetal(Dark)?$/;
const ships = {
  // Low brings the one-piece silhouette up close. Its vertex colours
  // supply the broad tonal variation under this set of 512 px tiles.
  destroyer:   { repeats: 5, match: /^Imperial alloy$/ },
  shuttle:     { repeats: 1, match: metal, paint: 0xfffef7, dark: 0x9ca4aa },
  executor:    { repeats: 7, match: metal, paint: 0xa9bbe1, dark: 0x51648b },
  gozanti:     { repeats: 1.7, match: metal, paint: 0xb9c8dc, dark: 0x7185a0 },
  freighter:   { repeats: 1.1, match: metal, paint: 0xe5daca, dark: 0x7c7270 },
  transport:   { repeats: 1.8, match: metal, paint: 0xf9e9d5, dark: 0x66605b },
  lightcruiser: { repeats: 3.5, match: /ImperialCruiser_PanelTile/, paint: 0xb8c1cc },
  lucrehulk:   { repeats: 5, match: /DroidBattleShip_MainHull/, paint: 0xbfcfe0 },
  acclamator:  { repeats: 3, match: /^(Material\.018|Mat_[012])$/, paint: 0x505967 },
  coreship:    { repeats: 3.4, match: /^Material(\.001)?$/, paint: 0x6b6960 },
  ig2000:      { repeats: 0.88, match: /^(base_white|Base_Color|Steel_|Copper_|Indigenous_)/ },
  delta7:      { repeats: 0.62, match: /^Delta7_/ },
  nebulon:     { repeats: 2.6, match: /^(Plane|Rear)$/ },
  venator:     { repeats: 3.5 },
  moncal:      { repeats: 3.5, paint: 0xc0cce0 },
};

export const plateSize = (cap, saveData = false) => saveData || cap < 1024 ? 512 : cap < 4096 ? 1024 : 4096;

export function plateUrls(size) {
  const path = import.meta.env.BASE_URL + 'models/galaxy/plates/';
  return { colour: path + 'colour-' + size + '.ktx2', normal: path + 'normal-' + size + '.ktx2', orm: path + 'orm-' + size + '.ktx2' };
}

const deviceSize = () => plateSize(modelTexCap(), device().saveData);
const native = (map) => Math.max(map?.image?.width ?? 0, map?.image?.height ?? 0) >= 4096;

export async function loadPlates(kind, load = loadTexture, { colour: paint = true, relief = true, size = deviceSize() } = {}) {
  if (!Object.hasOwn(ships, kind)) return null;
  const urls = plateUrls(size);
  try {
    const [colour, normal, orm] = await Promise.all([
      paint ? load(urls.colour, { color: true, wrap: true }) : null,
      relief ? load(urls.normal, { color: false, wrap: true }) : null,
      relief ? load(urls.orm, { color: false, wrap: true }) : null,
    ]);
    for (const map of [colour, normal, orm]) if (map) map.channel = 3;
    return { colour, normal, orm };
  } catch {
    // A missing sidecar must never cost a ship its entire model.
    return null;
  }
}

// Project along the biggest component of the face normal. A corner can
// have a different projection on either side of a crease, so give each
// triangle its own vertices. Work after all mesh transforms, including
// the scales introduced by quantisation. Only the new UVs use that frame.
function platedGeometry(o, scale, centre) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  const positions = g.attributes.position;
  const uv = new THREE.BufferAttribute(new Float32Array(2 * positions.count), 2);
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), n = a.clone();
  const tri = [a, b, c];
  for (let i = 0; i < positions.count; i += 3) {
    for (let k = 0; k < 3; k++) tri[k].fromBufferAttribute(positions, i + k).applyMatrix4(o.matrixWorld).sub(centre);
    THREE.Triangle.getNormal(a, b, c, n);
    const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    const side = x > y && x > z, top = !side && y > z;
    for (let k = 0; k < 3; k++) {
      const p = tri[k];
      uv.setXY(i + k, 0.5 + scale * (side ? p.z : p.x), 0.5 + scale * (top ? p.z : p.y));
    }
  }
  g.setAttribute('uv3', uv);
  return g;
}

// A colour sample over the original livery. The KTX2 is sampled in
// linear space. Its last BC7 mip is sRGB 199, or 0.571 linear, so the
// paint keeps its brightness when the hull shrinks to a few pixels.
// With `relief` (a file's own maps under FLOOR: galaxy/models.js's PBR),
// the plates' normal is laid over the file's own as well, in a frame of
// its own taken from uv3, so its map and its normal stay the file's.
const RELIEF = 0.6;
function layerPaint(m, colour, relief = null) {
  if (m.plateColourMap || m.map === colour) return;
  m.plateColourMap = colour;
  m.plateReliefMap = relief;
  surfaceLayer(m, relief ? 'hull-plates+relief' : 'hull-plates', (shader) => {
    shader.uniforms.uHullPaint = { value: colour };
    if (relief) shader.uniforms.uHullRelief = { value: relief };
    // A complete kit can use this colour alone. Three declares uv3
    // itself only when a standard material slot also uses that channel.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
#ifndef USE_UV3
  attribute vec2 uv3;
#endif
varying vec2 vHullUv;`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvHullUv = uv3;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vHullUv;\nuniform sampler2D uHullPaint;${relief ? '\nuniform sampler2D uHullRelief;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 plate = texture2D( uHullPaint, vHullUv ).rgb;
        diffuseColor.rgb *= 1.0 + 0.68 * (plate - 0.571);`);
    if (relief) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition );
          vec2 st0 = dFdx( vHullUv ), st1 = dFdy( vHullUv );
          vec3 q1perp = cross( q1, normal ), q0perp = cross( normal, q0 );
          vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          float det = max( dot( T, T ), dot( B, B ) );
          vec3 d = texture2D( uHullRelief, vHullUv ).xyz * 2.0 - 1.0;
          normal = normalize( normal + ( T * d.x + B * d.y ) * ( det == 0.0 ? 0.0 : inversesqrt( det ) ) * ${RELIEF.toFixed(2)} );
        }`);
    }
  });
  // Tinted copies and the fleet's light clone the material. Three's
  // default copy omits custom textures and compile hooks.
  const clone = m.clone;
  m.clone = function () {
    const copy = clone.call(this);
    copy.plateColourMap = this.plateColourMap;
    copy.plateReliefMap = this.plateReliefMap;
    copy.onBeforeCompile = this.onBeforeCompile;
    copy.customProgramCacheKey = this.customProgramCacheKey;
    copy.clone = this.clone;
    return copy;
  };
}

// a file's own colour map under the audit's floor (scripts/ship-audit.test.mjs's FLOOR)
export const OWN_FLOOR = 1024;
const small = (map) => Math.max(map?.image?.width ?? 0, map?.image?.height ?? 0) < OWN_FLOOR;

const needsPaint = (m) => !m.map || metal.test(m.name);

const needsRelief = (m, ship) => Boolean(ship.match) || !m.normalMap || !m.roughnessMap || !m.metalnessMap;
const needsColour = (m, high) => needsPaint(m) || (high && !native(m.map));

function wantsPlates(m, ship, high) {
  // (a material the capital restore baked keeps its own maps: docs/assets/capital-restore.md)
  if (m?.userData?.capitalRestore) return false;
  if (!m?.isMeshStandardMaterial) return false;
  if (ship.match) return ship.match.test(m.name);
  // capitalPaint identifies the hulls of the Venator and MC80.
  return m.userData.plate && (needsColour(m, high) || needsRelief(m, ship));
}

// `own`: the file's maps are its own (galaxy/models.js's PBR). A material
// with a colour map keeps it and its normal and metal-rough; under
// OWN_FLOOR it takes the plates' colour and relief as detail over them. A
// material with no colour map is plated as before.
export function bindPlates(root, kind, maps, { own = false } = {}) {
  if (!maps || !Object.hasOwn(ships, kind)) return;
  const ship = ships[kind];
  const box = new THREE.Box3().setFromObject(root, true);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const scale = ship.repeats / Math.max(size.x, size.y, size.z, 1e-6);
  // Several primitives may share the same material. Find them all
  // before binding anything, or only the first one will get its UVs.
  const targets = [];
  const high = native(maps.colour);
  root.traverse((o) => {
    if (o.isMesh && wantsPlates(o.material, ship, high) && !(own && o.material.map && !small(o.material.map))) targets.push(o);
  });
  for (const o of targets) {
    const m = o.material;
    const g = platedGeometry(o, scale, centre);
    o.geometry = g;
    if (own && m.map) {
      if (maps.colour) layerPaint(m, maps.colour, maps.normal);
      continue;
    }
    if (needsPaint(m)) {
      m.map = maps.colour;
      if (ship.paint) m.color.set(m.name.endsWith('Dark') ? ship.dark : ship.paint);
    } else if (high && !native(m.map)) layerPaint(m, maps.colour);
    if (!m.normalMap || m.normalMap === maps.normal || ship.match) {
      // The file's tangents follow its first UV set. Let the renderer
      // compute the frame from the plate UVs instead.
      g.deleteAttribute('tangent');
      m.normalMap = maps.normal;
      m.normalScale.setScalar(kind === 'shuttle' || kind === 'delta7' ? 0.55 : 0.85);
    }
    if (!m.roughnessMap || ship.match) {
      m.roughnessMap = maps.orm;
      m.roughness = 1;
      m.userData.plated = true;
    }
    if (!m.metalnessMap || ship.match) {
      m.metalnessMap = maps.orm;
      m.metalness = ship.match ? 1 : Math.max(m.metalness, 0.55);
    }
    if (maps.orm) m.aoMap ??= maps.orm;
    m.needsUpdate = true;
  }
}

export async function plateShip(root, kind, options = {}) {
  if (kind === 'lucrehulk') completeRing(root);
  if (!Object.hasOwn(ships, kind)) return;
  const ship = ships[kind];
  const { load = loadTexture, size = deviceSize(), ownMaps = false } = options;
  // (a file with its own maps, galaxy/models.js's PBR: plates on its bare hull, detail over a small map)
  if (ownMaps) {
    let wanted = false;
    root.traverse((o) => {
      if (o.isMesh && wantsPlates(o.material, ship, false) && (!o.material.map || small(o.material.map))) wanted = true;
    });
    if (wanted) bindPlates(root, kind, await loadPlates(kind, load, { size }), { own: true });
    return;
  }
  let colour = false, relief = false;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    // The kit calls the whole engine housing an engine and a hatch a
    // LightCruiser. Neither one is a light.
    if ((kind === 'lightcruiser' || kind === 'lucrehulk') && /Engine|LightCruiser/.test(m.name)) m.userData.hull = true;
    if (wantsPlates(m, ship, size >= 4096)) {
      colour ||= needsColour(m, size >= 4096);
      relief ||= needsRelief(m, ship);
    }
  });
  if (colour || relief) bindPlates(root, kind, await loadPlates(kind, load, { colour, relief, size }));
}

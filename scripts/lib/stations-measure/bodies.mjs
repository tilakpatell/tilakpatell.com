// The stations' measure: the four home stations' bodies on the map (src/components/universe/stations.js) exist only as
// built geometry, every part a multiple of the station's size, so they are built here, headless, as planets.js builds
// them, and measured by the box of their visible meshes (glows and haze left out: additive, see-through or not
// writing depth). three.js builds geometry in Node; the builders' canvases (painted textures) get a 2D context that
// draws nothing, which changes no size. Not pure; seconds.
//
//   bodiesOf(root, ids) → { [id]: { size: [x, y, z] map units, meshes, triangles, materials: { [type]: n },
//     mapped: { world, uv } } }: the meshes that carry a map (the plating, kit.js's hull()), their area in map units²
//     and in their maps' repeats², for table.mjs's texel density (texel.mjs); the builders are handed a texture a
//     name (T), so a map's repeat is what the builder sets

import { join } from 'node:path';
import { areas } from './texel.mjs';

function stubBrowser() {
  const g = globalThis;
  const ctx2d = () =>
    new Proxy(
      {},
      {
        get: (t, k) => {
          if (k in t) return t[k];
          if (k === 'canvas') return { width: 1, height: 1 };
          if (k === 'getImageData' || k === 'createImageData') return (w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * Math.max(1, w | 0) * Math.max(1, h | 0)), width: w, height: h });
          if (k === 'measureText') return () => ({ width: 10 });
          if (typeof k === 'string' && k.startsWith('create')) return () => ({ addColorStop() {} });
          return () => {};
        },
        set: (t, k, v) => ((t[k] = v), true),
      },
    );
  const canvas = () => ({ getContext: () => ctx2d(), style: {}, width: 1, height: 1 });
  g.window ??= g;
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  g.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  g.requestAnimationFrame ??= () => 0;
  g.document ??= { createElement: canvas, createElementNS: canvas };
  g.OffscreenCanvas ??= class {
    constructor(w, h) {
      Object.assign(this, { width: w, height: h });
    }
    getContext() {
      return ctx2d();
    }
  };
}

export async function bodiesOf(root, ids) {
  stubBrowser();
  const THREE = await import(join(root, 'node_modules/three/build/three.module.js'));
  const { STATIONS } = await import(join(root, 'src/components/universe/stations.js'));
  const { byId } = await import(join(root, 'src/components/universe/universes.js'));
  const out = {};
  for (const id of ids) {
    if (!STATIONS[id]) continue;
    const u = byId(id);
    const group = new THREE.Group();
    const spinner = new THREE.Group();
    group.add(spinner);
    // (planets.js's sphere: the station's hit body, hidden by its builder)
    const body = new THREE.Mesh(new THREE.SphereGeometry(u.size, 8, 6), new THREE.MeshStandardMaterial());
    spinner.add(body);
    const p = { group, body, orbits: [], tick: [], focus: [], slot: null, rings: [], sun: new THREE.Vector3(1, 0, 0), solids: null, lit: false };
    // (a texture for every map a builder asks T for, so kit.js's tiled() keeps the repeat it sets)
    const T = new Proxy({ small: false }, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? (t[k] = Object.assign(new THREE.Texture(), { image: { width: 1024, height: 1024 } })) : undefined) });
    STATIONS[id](p, { u, T, tier: 'high' });
    group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const materials = {};
    let meshes = 0;
    let triangles = 0;
    const mapped = { world: 0, uv: 0 };
    group.traverseVisible((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      materials[m?.type ?? 'none'] = (materials[m?.type ?? 'none'] ?? 0) + 1;
      meshes += 1;
      const g = o.geometry;
      const n = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
      triangles += n * (o.isInstancedMesh ? o.count : 1);
      if (m?.map && g.attributes.uv && !o.isInstancedMesh) {
        const pos = g.attributes.position.clone().applyMatrix4(o.matrixWorld).array;
        const a = areas(pos, g.attributes.uv.array, g.index?.array ?? null, [m.map.repeat.x, m.map.repeat.y]);
        mapped.world += a.world;
        mapped.uv += a.uv;
      }
      if (m && (m.blending === THREE.AdditiveBlending || (m.transparent && m.opacity < 0.6) || m.depthWrite === false)) return;
      g.computeBoundingBox();
      box.union(g.boundingBox.clone().applyMatrix4(o.matrixWorld));
    });
    const s = box.getSize(new THREE.Vector3());
    out[id] = { size: [s.x, s.y, s.z], meshes, triangles: Math.round(triangles), materials, mapped };
  }
  return out;
}

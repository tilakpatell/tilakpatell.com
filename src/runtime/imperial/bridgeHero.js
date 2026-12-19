// The bridge’s hero parts as the owner built them in Blender, put where ./bridgeArch.js’s plan has
// them: the kit (public/models/imperial/interior/bridge-hero-kit.glb: `PitStair`, `WallLampJamb`,
// `WallLampAft`, `ViewportMullion`, their gunmetal, brushed steel, anodised black and tread plate
// with their own colour, normal and roughness maps, the lamps’ diffusers and cores lit) and the
// Empire’s crest (public/models/imperial/interior/imperial-crest.glb: six bevelled spokes, the cog ring, the
// hub, the bezel and its fasteners in brushed steel on a recessed gunmetal backing, 1.25 m across).
//
//   HERO_MODELS: { kit, crest }   the two files, under the site’s base
//   partMatrices(part) → [Matrix4]   where each copy of a kit part stands, in the bridge’s frame (its
//     lamps on their faces, its stairs in their bays, its struts sheared along the bays’ frames and
//     fitted from the sill’s crest to the header); crestMatrices() → [Matrix4] the four crests
//   mountBridgeHero({ scene, kit, crest, anisotropy }) → { group, drawn, set, count, dispose }
//     kit, crest: loaded GLTFs, or null (a file that will not load leaves ./bridgeArch.js to draw its
//     own parts, never a throw); drawn: { lamps, stairs, mullions, crest }, each true where the
//     file’s part stands; set({ white, red }): the kit’s lit diffusers dimmed with the room’s lamps
//     (./deckLamps.js’s `set`); anisotropy: the renderer’s, on every map they carry
//
// Each part is one instanced mesh a material: a model with its own maps (`userData.fitting`), not
// the room’s scanned metal, static, in the room’s baked light with the rest of it. The meshes, maps
// and materials are the loader’s cache’s and are left to it; the lit materials (copies, dimmed) and
// the crest’s merged geometry are this file’s and freed with it.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CRESTS, LUMINAIRES, MULLIONS, STAIRS } from './bridgeArch';
import { VIEWPORTS } from './bridgePlan';

export const HERO_MODELS = Object.freeze({ kit: 'models/imperial/interior/bridge-hero-kit.glb', crest: 'models/imperial/interior/imperial-crest.glb' });
// the kit’s strut, as it was modelled: upright, from y 0.86 to 3.68
const STRUT = Object.freeze({ foot: 0.86, head: 3.68 });
const at = (x, y, z, yaw) => new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z);

export function partMatrices(part) {
  if (part === 'WallLampJamb' || part === 'WallLampAft') return LUMINAIRES.filter((l) => l.kit === part).map((l) => at(...l.at, l.yaw));
  if (part === 'PitStair') return STAIRS.map((st) => at(st.x, 0, st.top, 0));
  if (part === 'ViewportMullion') {
    const fit = (VIEWPORTS.struts.head - VIEWPORTS.struts.foot) / (STRUT.head - STRUT.foot);
    return MULLIONS.map((mu) => {
      // fitted from the sill’s crest to the header, then sheared so its middle follows the frame
      // between the bays: x moves by sign × slope × (middle − y), level parts kept level
      const k = mu.sign * mu.slope;
      const shear = new T.Matrix4().set(1, -k, 0, k * VIEWPORTS.middle, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
      const height = new T.Matrix4().makeScale(1, fit, 1).setPosition(0, mu.foot - STRUT.foot * fit, 0);
      return at(mu.at[0], 0, mu.at[2], mu.yaw).multiply(shear).multiply(height);
    });
  }
  return [];
}
export const crestMatrices = () => CRESTS.map((c) => at(...c.at, c.yaw));

// a node’s meshes, each with its place under the node
function meshesOf(node) {
  const out = [];
  node.updateMatrixWorld(true);
  const inv = node.matrixWorld.clone().invert();
  node.traverse((o) => { if (o.isMesh && o.geometry) out.push({ geometry: o.geometry, material: o.material, local: inv.clone().multiply(o.matrixWorld) }); });
  return out;
}

export function mountBridgeHero({ scene, kit = null, crest = null, anisotropy = 1 } = {}) {
  const group = new T.Group();
  group.name = 'bridge-hero-kit';
  const owned = { geometries: [], materials: [] };
  const lit = [];
  const copies = new Map();
  let placed = 0;
  // (a lit material is copied once, so the room’s alarm dims this bridge’s and not the cache’s)
  const own = (m) => {
    if (!m?.emissive || !(m.emissiveIntensity > 0) || m.emissive.getHex() === 0) return m;
    if (!copies.has(m)) {
      const c = m.clone();
      owned.materials.push(c);
      lit.push({ m: c, rest: c.emissive.clone() });
      copies.set(m, c);
    }
    return copies.get(m);
  };
  const sharpen = (m) => {
    for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
      const t = m?.[key];
      if (t?.isTexture && t.anisotropy !== anisotropy) { t.anisotropy = anisotropy; t.needsUpdate = Boolean(t.image); }
    }
  };
  const instance = (geometry, material, matrices, name) => {
    const mesh = new T.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.fitting = true;
    sharpen(material);
    group.add(mesh);
    placed += matrices.length;
  };

  const drawn = { lamps: false, stairs: false, mullions: false, crest: false };
  const root = kit?.scene ?? null;
  const parts = { lamps: ['WallLampJamb', 'WallLampAft'], stairs: ['PitStair'], mullions: ['ViewportMullion'] };
  for (const [role, names] of Object.entries(parts)) {
    const nodes = names.map((n) => root?.getObjectByName(n) ?? null);
    if (nodes.some((n) => !n)) continue;
    names.forEach((name, i) => {
      const where = partMatrices(name);
      for (const { geometry, material, local } of meshesOf(nodes[i])) {
        instance(geometry, own(material), where.map((w) => w.clone().multiply(local)), `bridge-hero-${name}`);
      }
    });
    drawn[role] = true;
  }

  // the crest’s parts merged by material (three draws for its eleven parts), four of each
  const crestRoot = crest?.scene ?? null;
  if (crestRoot) {
    const byMaterial = new Map();
    for (const { geometry, material, local } of meshesOf(crestRoot)) {
      const g = geometry.clone().applyMatrix4(local);
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!byMaterial.has(material)) byMaterial.set(material, []);
      byMaterial.get(material).push(g);
    }
    const where = crestMatrices();
    for (const [material, list] of byMaterial) {
      // (all indexed or none, as the merge needs)
      const ready = list.every((g) => g.index) || list.every((g) => !g.index) ? list : list.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = (ready.length > 1 ? mergeGeometries(ready) : ready[0]) ?? null;
      for (const g of new Set([...list, ...ready])) if (g !== merged) g.dispose();
      if (!merged) continue;
      owned.geometries.push(merged);
      instance(merged, material, where, 'bridge-crest');
    }
    drawn.crest = byMaterial.size > 0;
  }

  scene?.add(group);
  function set({ white = 1, red = 0 } = {}) {
    for (const { m, rest } of lit) m.emissive.setRGB(rest.r * white + 0.6 * red, rest.g * white, rest.b * white);
  }
  return {
    group, drawn, set,
    count: () => placed,
    dispose() {
      group.parent?.remove(group);
      group.children.forEach((m) => m.dispose?.());
      owned.geometries.forEach((g) => g.dispose());
      owned.materials.forEach((m) => m.dispose());
    },
  };
}

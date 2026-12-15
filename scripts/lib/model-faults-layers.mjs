// A source material's extras against one glTF primitive. A mesh can lack
// the coordinates its neighbour has, even when both use the same material.
// bindings names source slots known to be baked into another map. An open
// gap stays in the report, marked as such, never counted as a new loss.
import { slotOfParameter } from './bf2017-textures.mjs';

const roles = { color: 'colour', normal: 'normal', packed: 'surface', emissive: 'emissive' };
function roleOf(slot) {
  if (/scorch|destruction|damage|parallax|shadow/i.test(slot)) return null;
  if (/decal|marking|stripe/i.test(slot)) return 'markings';
  if (/dirt|weather|grime|wear|rust/i.test(slot)) return 'weathering';
  if (/detail|tiling|breakup/i.test(slot)) return 'detail';
  if (/^_?RGBAUnique$/i.test(slot)) return 'surface';
  return roles[slotOfParameter(slot)];
}

export function layerFaults(game, { material, attributes, bindings = [] }, { open = [] } = {}) {
  const faults = [];
  const missing = (slot, role) => faults.push(open.includes(slot) ? { slot, role, open: true } : { slot, role });
  const pbr = material.pbrMetallicRoughness ?? {};
  const maps = [
    ['colour', pbr.baseColorTexture],
    ['normal', material.normalTexture],
    ['surface', pbr.metallicRoughnessTexture],
    ['surface', material.occlusionTexture],
    ['emissive', material.emissiveTexture],
  ];
  const present = new Set();
  for (const [role, info] of maps) {
    if (info?.index == null) continue;
    present.add(role);
    const set = info.extensions?.KHR_texture_transform?.texCoord ?? info.texCoord ?? 0;
    const slot = `TEXCOORD_${set}`;
    if (attributes[slot] == null && !faults.some((f) => f.slot === slot && f.role === role)) missing(slot, role);
  }
  for (const [slot, name] of Object.entries(game.textures ?? {})) {
    const role = roleOf(slot);
    if (name && role && !present.has(role) && !bindings.includes(slot)) missing(slot, role);
  }
  if (/vert(?:ex)?colou?r/i.test(game.shader) && attributes.COLOR_0 == null) missing('COLOR_0', 'vertex colour');
  return faults;
}

// Compare only declared map names. A repeated material name or a shared
// atlas is not enough evidence to assign a source shader to a primitive.
const leaf = (path) => String(path ?? '').split('/').pop().toLowerCase().replace(/\.(ktx2|png|webp|jpe?g)$/, '').replace(/__(normal|orm_[0-9a-f]+)$/, '');

function matchOf(json, material, sources) {
  if (material.extras?.textures || material.extras?.shader) return { match: 'embedded', game: material.extras };
  const named = material.name ? sources.filter((s) => s.name === material.name) : [];
  if (named.length === 1) return { match: 'name', game: named[0].extras };
  const pbr = material.pbrMetallicRoughness ?? {};
  const names = new Set();
  for (const info of [pbr.baseColorTexture, pbr.metallicRoughnessTexture, material.normalTexture, material.occlusionTexture, material.emissiveTexture]) {
    const texture = json.textures?.[info?.index];
    if (!texture) continue;
    const image = json.images?.[texture.extensions?.KHR_texture_basisu?.source ?? texture.extensions?.EXT_texture_webp?.source ?? texture.source];
    for (const value of [texture.name, image?.name, image?.uri]) if (value && !value.startsWith('data:')) names.add(leaf(value));
  }
  const shared = (named.length ? named : sources).filter((s) => Object.values(s.extras.textures ?? {}).some((v) => v && names.has(leaf(v))));
  return shared.length === 1 ? { match: 'texture', game: shared[0].extras } : { match: 'unknown', game: {} };
}

export function auditLayers(json, source = {}) {
  const sources = (source.materials ?? []).filter((m) => m.extras?.shader || m.extras?.textures);
  const matches = new Map();
  const rows = [];
  for (const [mesh, m] of (json.meshes ?? []).entries()) {
    for (const [primitive, p] of m.primitives.entries()) {
      if (p.material == null) continue;
      const material = json.materials[p.material];
      if (!matches.has(p.material)) matches.set(p.material, matchOf(json, material, sources));
      const { match, game } = matches.get(p.material);
      const faults = layerFaults(game, { material, attributes: p.attributes });
      rows.push({ mesh, primitive, material: material.name ?? p.material, match, faults });
    }
  }
  return rows;
}

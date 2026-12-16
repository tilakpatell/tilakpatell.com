// glbstat: read a GLB's JSON + image headers: tris, maps by slot with sizes, skin joints, clips, height
import fs from 'node:fs';
export function stat(buf) {
  const jl = buf.readUInt32LE(12); const j = JSON.parse(buf.subarray(20, 20 + jl).toString());
  const binStart = 20 + jl + 8; const bin = buf.subarray(binStart);
  const acc = j.accessors ?? [];
  let tris = 0, verts = 0, minY = Infinity, maxY = -Infinity;
  const nodesWithMesh = (j.nodes ?? []).filter((n) => n.mesh !== undefined);
  for (const n of nodesWithMesh) {
    const m = j.meshes[n.mesh];
    for (const p of m.primitives) {
      const pos = acc[p.attributes.POSITION];
      tris += p.indices !== undefined ? acc[p.indices].count / 3 : pos.count / 3;
      verts += pos.count;
      if (pos.min) { minY = Math.min(minY, pos.min[1]); maxY = Math.max(maxY, pos.max[1]); }
    }
  }
  const imgSize = (i) => {
    const im = j.images?.[i]; if (!im || im.bufferView === undefined) return im?.uri ? 'uri' : null;
    const bv = j.bufferViews[im.bufferView]; const b = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b.subarray(0, 4).toString() === 'RIFF') { // webp
      const t = b.subarray(12, 16).toString();
      if (t === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
      if (t === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
      if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    }
    if (b[0] === 0xab && b.subarray(1, 7).toString() === 'KTX 20') return [b.readUInt32LE(20), b.readUInt32LE(24)];
    if (b[0] === 0xff && b[1] === 0xd8) { let o = 2; while (o < b.length) { if (b[o] !== 0xff) break; const mk = b[o + 1]; const len = b.readUInt16BE(o + 2); if (mk >= 0xc0 && mk <= 0xc3) return [b.readUInt16BE(o + 7), b.readUInt16BE(o + 5)]; o += 2 + len; } }
    return '?';
  };
  const texImg = (ti) => { const t = j.textures?.[ti]; if (!t) return null; const src = t.source ?? t.extensions?.KHR_texture_basisu?.source ?? t.extensions?.EXT_texture_webp?.source; return imgSize(src); };
  const layers = {};
  for (const m of j.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {};
    const put = (k, ref) => { if (ref) { const s = texImg(ref.index); const px = Array.isArray(s) ? Math.max(...s) : 0; layers[k] = Math.max(layers[k] ?? 0, px); } };
    put('color', pbr.baseColorTexture); put('mr', pbr.metallicRoughnessTexture); put('normal', m.normalTexture); put('ao', m.occlusionTexture); put('emissive', m.emissiveTexture);
    for (const [e, v] of Object.entries(m.extensions ?? {})) for (const [k, r] of Object.entries(v)) if (r?.index !== undefined) put(`${e.replace('KHR_materials_', '')}.${k}`, r);
  }
  const skins = (j.skins ?? []).map((s) => s.joints.length);
  const clips = (j.animations ?? []).map((a) => a.name);
  return { tris: Math.round(tris), verts, mats: (j.materials ?? []).length, layers, skins, clips, height: isFinite(maxY) ? +(maxY - minY).toFixed(2) : null, ext: j.extensionsUsed ?? [], bytes: buf.length, bones: (j.skins?.[0]?.joints ?? []).map((i) => j.nodes[i].name) };
}
if (process.argv[1]?.endsWith('glbstat.mjs')) for (const f of process.argv.slice(2)) { const s = stat(fs.readFileSync(f)); delete s.bones; console.log(f, JSON.stringify(s)); }

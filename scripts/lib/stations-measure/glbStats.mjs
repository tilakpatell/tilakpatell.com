// The stations' measure, Part 2: what a model file is made of, read from its own bytes. Pure: a buffer in, numbers out.
//
//   imageSize(bytes, mime) → [w, h] from a PNG, JPEG, WebP or KTX2 header, or null
//   glbStats(buffer) → { triangles, maps: [{ size, mime, bytes }], materials: [{ colour, normal, roughness,
//     metalness, occlusion, emissive, flat }] }: triangles through every node that draws a mesh (an instanced node
//     counted once); `flat` a material with no map at all, one colour and one roughness
//   levelBytes(stems, sizes) → { ultra, high, mid, low }: the bytes a level fetches of these models, by the home
//     stations' cuts (`<stem>hq` on ultra and high, `<stem>` on mid, `<stem>lo` on low; the plain file where a cut
//     is missing); `sizes` maps a file name to its bytes

const u32be = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const u16le = (b, i) => b[i] | (b[i + 1] << 8);
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

export function imageSize(b, mime) {
  if (!b || b.length < 16) return null;
  if (mime === 'image/png') return ascii(b, 12, 4) === 'IHDR' ? [u32be(b, 16), u32be(b, 20)] : null;
  if (mime === 'image/ktx2') return b[0] === 0xab && ascii(b, 1, 3) === 'KTX' ? [u32le(b, 20), u32le(b, 24)] : null;
  if (mime === 'image/webp') {
    if (ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return null;
    const kind = ascii(b, 12, 4);
    if (kind === 'VP8 ') return [u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff];
    if (kind === 'VP8L') {
      const bits = u32le(b, 21);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    if (kind === 'VP8X') return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))];
    return null;
  }
  if (mime === 'image/jpeg') {
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      const len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
      i += 2 + len;
    }
  }
  return null;
}

function chunks(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u32le(b, 0) !== 0x46546c67) throw new Error('not a GLB');
  let json = null;
  let bin = null;
  for (let i = 12; i + 8 <= b.length; ) {
    const len = u32le(b, i);
    const type = u32le(b, i + 4);
    const data = b.subarray(i + 8, i + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data));
    else if (type === 0x004e4942) bin = data;
    i += 8 + len;
  }
  return { json, bin };
}

export function glbStats(buf) {
  const { json: g, bin } = chunks(buf);
  const acc = g.accessors ?? [];
  const meshTris = (g.meshes ?? []).map((m) => m.primitives.reduce((n, p) => n + ((p.mode ?? 4) === 4 ? (p.indices != null ? acc[p.indices].count : (acc[p.attributes.POSITION]?.count ?? 0)) / 3 : 0), 0));
  const triangles = Math.round((g.nodes ?? []).reduce((n, node) => n + (node.mesh != null ? meshTris[node.mesh] : 0), 0));
  const maps = (g.images ?? []).map((im) => {
    const mime = im.mimeType ?? (im.uri?.match(/\.(\w+)$/)?.[1] ? `image/${im.uri.match(/\.(\w+)$/)[1]}` : 'unknown');
    const view = im.bufferView != null ? g.bufferViews[im.bufferView] : null;
    const bytes = view?.byteLength ?? null;
    const data = view && bin ? bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength) : null;
    return { size: imageSize(data, mime), mime, bytes };
  });
  const materials = (g.materials ?? []).map((m) => {
    const pbr = m.pbrMetallicRoughness ?? {};
    const colour = Boolean(pbr.baseColorTexture);
    const rm = Boolean(pbr.metallicRoughnessTexture);
    const out = { name: m.name ?? null, colour, normal: Boolean(m.normalTexture), roughness: rm, metalness: rm, occlusion: Boolean(m.occlusionTexture), emissive: Boolean(m.emissiveTexture) || (m.emissiveFactor ?? [0, 0, 0]).some((n) => n > 0) };
    out.flat = !colour && !rm && !out.normal && !out.occlusion;
    return out;
  });
  return { triangles, maps, materials };
}

export function levelBytes(stems, sizes) {
  const pick = (stem, cut) => sizes[`${stem}${cut}.glb`] ?? sizes[`${stem}.glb`] ?? 0;
  const sum = (cut) => stems.reduce((n, s) => n + pick(s, cut), 0);
  return { ultra: sum('hq'), high: sum('hq'), mid: sum(''), low: sum('lo') };
}

// A Quaternius model that its pack keeps as OBJ only (the Stylized Nature
// Pack's five palms: their glTF folder has the palms' maps but not the
// palms) turned into the glTF the import reads, beside the pack's own:
//
//   node scripts/kit/obj.mjs <pack> <Name> … [--out <dir>]
//   (e.g. node scripts/kit/obj.mjs nature PalmTree_1 PalmTree_2 PalmTree_3 PalmTree_4 PalmTree_5)
//
// Each lab/assets/<pack>/OBJ/<Name>.obj, its faces in the materials its .mtl
// names (fans of each face's corners; positions, UVs and normals as written),
// becomes <out>/glTF/<Name>.gltf, every material wearing the pack's own map of
// its name from lab/assets/<pack>/glTF/ (`<material>.png` or `.jpg`, and
// `<material>_Normal.png` as its normal map): a leaf's map with alpha is cut
// out (MASK). The maps are written beside it, so the import reads <out> as the
// pack (`node scripts/kit/import.mjs <pack> <family> --from <out>`). Out is
// lab/assets/<pack>-obj by default.
//
// parseObj(text) → { positions, uvs, normals, groups: [{ material, corners: [[v, vt, vn]] }] } (pure, tested)

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';

export function parseObj(text) {
  const positions = [];
  const uvs = [];
  const normals = [];
  const groups = [];
  let group = null;
  const index = (s, n) => {
    if (!s) return -1;
    const i = Number(s);
    return i < 0 ? n + i : i - 1;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const [head, ...rest] = line.split(/\s+/);
    if (head === 'v') positions.push(rest.slice(0, 3).map(Number));
    else if (head === 'vt') uvs.push(rest.slice(0, 2).map(Number));
    else if (head === 'vn') normals.push(rest.slice(0, 3).map(Number));
    else if (head === 'usemtl') groups.push((group = { material: rest[0], corners: [] }));
    else if (head === 'f') {
      if (!group) groups.push((group = { material: 'default', corners: [] }));
      const face = rest.map((c) => {
        const [v, vt, vn] = c.split('/');
        return [index(v, positions.length), index(vt, uvs.length), index(vn, normals.length)];
      });
      for (let k = 1; k + 1 < face.length; k++) group.corners.push(face[0], face[k], face[k + 1]);
    }
  }
  return { positions, uvs, normals, groups: groups.filter((g) => g.corners.length) };
}

function build(name, obj, maps) {
  const doc = new Document();
  const buffer = doc.createBuffer(name);
  const node = doc.createNode(name);
  const mesh = doc.createMesh(name);
  const mats = new Map();
  const texture = (file) => {
    return doc.createTexture(file).setURI(file).setImage(readFileSync(join(maps, file))).setMimeType(file.endsWith('.png') ? 'image/png' : 'image/jpeg');
  };
  for (const g of obj.groups) {
    if (!mats.has(g.material)) {
      const mat = doc.createMaterial(g.material).setRoughnessFactor(1).setMetallicFactor(0);
      const colour = ['.png', '.jpg'].map((e) => `${g.material}${e}`).find((f) => existsSync(join(maps, f)));
      if (colour) {
        mat.setBaseColorTexture(texture(colour));
        if (colour.endsWith('.png')) mat.setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true);
      }
      if (existsSync(join(maps, `${g.material}_Normal.png`))) mat.setNormalTexture(texture(`${g.material}_Normal.png`));
      mats.set(g.material, mat);
    }
    const n = g.corners.length;
    const pos = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    const nor = new Float32Array(n * 3);
    g.corners.forEach(([v, vt, vn], i) => {
      pos.set(obj.positions[v], i * 3);
      // (OBJ's v runs up the picture, glTF's down it)
      if (vt >= 0) uv.set([obj.uvs[vt][0], 1 - obj.uvs[vt][1]], i * 2);
      if (vn >= 0) nor.set(obj.normals[vn], i * 3);
    });
    const indices = Uint32Array.from({ length: n }, (_, i) => i);
    const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const prim = doc
      .createPrimitive()
      .setMaterial(mats.get(g.material))
      .setIndices(accessor('SCALAR', indices))
      .setAttribute('POSITION', accessor('VEC3', pos))
      .setAttribute('TEXCOORD_0', accessor('VEC2', uv))
      .setAttribute('NORMAL', accessor('VEC3', nor));
    mesh.addPrimitive(prim);
  }
  node.setMesh(mesh);
  doc.createScene(name).addChild(node);
  return doc;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  const [pack, ...names] = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
  if (!pack || !names.length) throw new Error('usage: node scripts/kit/obj.mjs <pack> <Name> … [--out <dir>]');
  const src = join('lab/assets', pack);
  const out = at >= 0 ? args[at + 1] : join('lab/assets', `${pack}-obj`);
  const dir = join(out, 'glTF');
  mkdirSync(dir, { recursive: true });
  const io = new NodeIO();
  for (const name of names) {
    const obj = parseObj(readFileSync(join(src, 'OBJ', `${name}.obj`), 'utf8'));
    const doc = build(name, obj, join(src, 'glTF'));
    await io.write(join(dir, `${name}.gltf`), doc);
    console.log(`${name}: ${obj.groups.map((g) => `${g.material} ${g.corners.length / 3}`).join(', ')} triangles → ${join(dir, `${name}.gltf`)}`);
  }
}

import { describe, expect, it } from 'vitest';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { SIZE, glassFrom, painted, rough, shape } from './imperial-hull.mjs';

const box = (sx, sy, sz) => {
  const doc = new Document();
  const buf = doc.createBuffer();
  const pos = doc.createAccessor().setType('VEC3').setBuffer(buf).setArray(new Float32Array([0, 0, 0, sx, sy, sz, sx, 0, 0]));
  const mesh = doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos).setMaterial(doc.createMaterial('m')));
  doc.createScene().addChild(doc.createNode('raw').setMesh(mesh));
  return doc;
};

describe('a generated hull in the fleet’s frame', () => {
  it('is scaled to the old hull’s nose-to-tail length, centred, and named for the fleet', () => {
    const doc = box(2, 3, 1);
    const { size } = shape(doc, 'Imperial fighter', 'tie-fighter');
    expect(size[2]).toBeCloseTo(SIZE['tie-fighter'][2], 4);
    expect(size[0] / size[2]).toBeCloseTo(2, 4);
    const top = doc.getRoot().listScenes()[0].listChildren()[0];
    expect(top.getName()).toBe('Imperial fighter');
    expect(doc.getRoot().listMaterials()[0].getName()).toBe('hull');
  });
  it('turns a result that came out facing elsewhere before it measures', () => {
    const doc = box(1, 1, 4);
    const { size } = shape(doc, 'Imperial striker', 'tie-striker', { yaw: Math.PI / 2 });
    expect(size[2]).toBeCloseTo(SIZE['tie-striker'][2], 3);
    expect(size[0]).toBeCloseTo(size[2] * 4, 2);
  });
  it('names a lit part lamps and a part with no colour map trim', async () => {
    const doc = box(1, 1, 1);
    const lit = doc.createMaterial('hull').setEmissiveTexture(doc.createTexture('e'));
    const stray = doc.createMaterial('Material.001');
    await painted(doc, sharp, { lo: 0.45, hi: 0.9, lamps: true });
    expect(lit.getName()).toBe('lamps');
    expect(stray.getName()).toBe('trim');
    const front = doc.createMaterial('hull').setEmissiveTexture(doc.createTexture('f'));
    await painted(doc, sharp, { lo: 0.45, hi: 0.9 });
    expect(front.getName()).toBe('hull');
    // (a part named for its light, as the galaxy lights it, or for its glass, keeps its name)
    const glow = doc.createMaterial('BlueEngineGlow');
    const glass = doc.createMaterial('Glass');
    await painted(doc, sharp, { lo: 0.45, hi: 0.9 });
    expect([glow.getName(), glass.getName()]).toEqual(['BlueEngineGlow', 'Glass']);
  });
  it('paints bare bright metal the fleet’s grey', async () => {
    const doc = box(1, 1, 1);
    const raw = (px) => sharp(Buffer.from(px), { raw: { width: 2, height: 1, channels: 3 } }).png().toBuffer();
    const col = doc.createTexture('c').setImage(new Uint8Array(await raw([200, 200, 200, 220, 220, 220]))).setMimeType('image/png');
    const mr = doc.createTexture('mr').setImage(new Uint8Array(await raw([255, 128, 255, 255, 128, 200]))).setMimeType('image/png');
    doc.getRoot().listMaterials()[0].setName('hull').setBaseColorTexture(col).setMetallicRoughnessTexture(mr);
    await painted(doc, sharp, { lo: 0.45, hi: 0.9, metal: 0.2, grey: 0.47 });
    const c = [...(await sharp(Buffer.from(col.getImage())).raw().toBuffer())];
    expect((c[0] + c[3]) / 2).toBeCloseTo(0.47 * 255, -1);
    expect(c[3]).toBeGreaterThan(c[0]);
    const m = [...(await sharp(Buffer.from(mr.getImage())).raw().toBuffer())];
    expect([m[2], m[5]]).toEqual([51, 40]);
  });
  it('takes a colour cast out of grey paint', async () => {
    const doc = box(1, 1, 1);
    const png = await sharp(Buffer.from([120, 110, 40]), { raw: { width: 1, height: 1, channels: 3 } }).png().toBuffer();
    const col = doc.createTexture('c').setImage(new Uint8Array(png)).setMimeType('image/png');
    doc.getRoot().listMaterials()[0].setName('hull').setBaseColorTexture(col);
    await painted(doc, sharp, { lo: 0.45, hi: 0.9, sat: 0 });
    const [r, g, b] = await sharp(Buffer.from(col.getImage())).raw().toBuffer();
    expect(r).toBe(g);
    expect(g).toBe(b);
  });
  it('makes a glossy map matte, keeping its wear and its metalness, and the glass smooth', async () => {
    expect(rough(0, 0.45, 0.9)).toBe(115);
    expect(rough(255, 0.45, 0.9)).toBe(230);
    const doc = box(1, 1, 1);
    const png = await sharp(Buffer.from([255, 77, 40, 255, 128, 40]), { raw: { width: 2, height: 1, channels: 3 } }).png().toBuffer();
    const mr = doc.createTexture('mr').setImage(new Uint8Array(png)).setMimeType('image/png');
    doc.getRoot().listMaterials()[0].setMetallicRoughnessTexture(mr);
    const glass = doc.createMaterial('viewport').setRoughnessFactor(1);
    expect(await painted(doc, sharp, { lo: 0.45, hi: 0.9 })).toBe(1);
    const px = await sharp(Buffer.from(mr.getImage())).raw().toBuffer();
    expect([...px]).toEqual([255, rough(77, 0.45, 0.9), 40, 255, rough(128, 0.45, 0.9), 40]);
    expect(glass.getRoughnessFactor()).toBe(0.05);
    expect(glass.getMetallicFactor()).toBe(0);
    expect(glass.getAlphaMode()).toBe('BLEND');
  });
  it('gives back the glass a retexture merged, from the source mesh’s own glass faces', () => {
    // two triangles: the source names one glass; the retexture is the same
    // two, recentred, scaled by 3 and in one material
    const tris = [0, 0, 0, 1, 0, 0, 0, 1, 0, 4, 0, 0, 5, 0, 0, 4, 1, 0];
    const make = (k, dx, mats) => {
      const doc = new Document();
      const buf = doc.createBuffer();
      const mesh = doc.createMesh();
      mats.forEach((name, i) => {
        const pos = doc.createAccessor().setType('VEC3').setBuffer(buf).setArray(new Float32Array(tris.slice(9 * i, 9 * i + 9).map((v, j) => (j % 3 === 0 ? v + dx : v) * k)));
        mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos).setIndices(doc.createAccessor().setType('SCALAR').setBuffer(buf).setArray(new Uint32Array([0, 1, 2]))).setMaterial(doc.createMaterial(name)));
      });
      doc.createScene().addChild(doc.createNode('n').setMesh(mesh));
      return doc;
    };
    const src = make(1, 0, ['Metal', 'DarkWindow']);
    const one = new Document();
    const buf = one.createBuffer();
    const pos = one.createAccessor().setType('VEC3').setBuffer(buf).setArray(new Float32Array(tris.map((v, j) => (j % 3 === 0 ? v - 2.5 : v) * 3)));
    const prim = one.createPrimitive().setAttribute('POSITION', pos).setIndices(one.createAccessor().setType('SCALAR').setBuffer(buf).setArray(new Uint32Array([0, 1, 2, 3, 4, 5]))).setMaterial(one.createMaterial(''));
    one.createScene().addChild(one.createNode('n').setMesh(one.createMesh().addPrimitive(prim)));
    expect(glassFrom(one, src, ['DarkWindow'])).toBe(1);
    const prims = one.getRoot().listMeshes()[0].listPrimitives();
    expect(prims.map((p) => [p.getMaterial().getName(), [...p.getIndices().getArray()]])).toEqual([['', [0, 1, 2]], ['viewport', [3, 4, 5]]]);
  });

  it('gives back each named part as its own source material, with `keep` (a lamp keeps its glow and its name)', () => {
    const tris = [0, 0, 0, 1, 0, 0, 0, 1, 0, 4, 0, 0, 5, 0, 0, 4, 1, 0, 8, 0, 0, 9, 0, 0, 8, 1, 0];
    const src = new Document();
    const sbuf = src.createBuffer();
    const smesh = src.createMesh();
    ['Metal', 'RedGlow', 'Glass'].forEach((name, i) => {
      const m = src.createMaterial(name);
      if (name === 'RedGlow') m.setEmissiveFactor([1, 0.1, 0.1]).setBaseColorFactor([0.5, 0, 0, 1]);
      const pos = src.createAccessor().setType('VEC3').setBuffer(sbuf).setArray(new Float32Array(tris.slice(9 * i, 9 * i + 9)));
      smesh.addPrimitive(src.createPrimitive().setAttribute('POSITION', pos).setIndices(src.createAccessor().setType('SCALAR').setBuffer(sbuf).setArray(new Uint32Array([0, 1, 2]))).setMaterial(m));
    });
    src.createScene().addChild(src.createNode('n').setMesh(smesh));
    const one = new Document();
    const buf = one.createBuffer();
    const pos = one.createAccessor().setType('VEC3').setBuffer(buf).setArray(new Float32Array(tris.map((v, j) => (j % 3 === 0 ? v - 4.5 : v) * 2)));
    const prim = one.createPrimitive().setAttribute('POSITION', pos).setIndices(one.createAccessor().setType('SCALAR').setBuffer(buf).setArray(new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]))).setMaterial(one.createMaterial(''));
    one.createScene().addChild(one.createNode('n').setMesh(one.createMesh().addPrimitive(prim)));
    expect(glassFrom(one, src, ['RedGlow', 'Glass'], { keep: true })).toBe(2);
    const prims = one.getRoot().listMeshes()[0].listPrimitives();
    expect(prims.map((p) => [p.getMaterial().getName(), [...p.getIndices().getArray()]])).toEqual([['', [0, 1, 2]], ['RedGlow', [3, 4, 5]], ['Glass', [6, 7, 8]]]);
    expect(prims[1].getMaterial().getEmissiveFactor()).toEqual([1, 0.1, 0.1]);
  });
});

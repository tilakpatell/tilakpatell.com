import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { modelFaults } from './model-faults.mjs';

const picture = new Uint8Array(400).fill(7);

function ship() {
  const doc = new Document();
  const buf = doc.createBuffer();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(9)).setBuffer(buf);
  const uv = doc.createAccessor().setType('VEC2').setArray(new Float32Array(6)).setBuffer(buf);
  const t = doc.createTexture('hull_cs').setImage(picture).setMimeType('image/ktx2');
  const m = doc.createMaterial('hull').setBaseColorTexture(t);
  const mesh = doc.createMesh('hull').addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('TEXCOORD_0', uv).setMaterial(m));
  doc.createScene().addChild(doc.createNode('hull').setMesh(mesh));
  return { doc, buf, mesh, m };
}

describe('modelFaults', () => {
  it('passes a model whose every map is bound and has its picture', () => {
    expect(modelFaults(ship().doc)).toEqual([]);
  });

  it('checks coordinates and vertex colours on each primitive, including a shared material', () => {
    const { doc, mesh, m } = ship();
    const first = mesh.listPrimitives()[0];
    first.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(new Float32Array(9)));
    mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', first.getAttribute('POSITION')).setMaterial(m));
    m.setExtras({ shader: 'DecalVertColor' });
    expect(modelFaults(doc)).toEqual([
      'hull primitive 1: hull needs TEXCOORD_0 for colour',
      'hull primitive 1: hull needs COLOR_0 for vertex colour',
    ]);
    m.getBaseColorTextureInfo().setTexCoord(1);
    expect(modelFaults(doc)[0]).toBe('hull primitive 0: hull needs TEXCOORD_1 for colour');
  });

  it('finds a missing map, a stand-in and an unbound one', () => {
    const { doc, m } = ship();
    m.setNormalTexture(doc.createTexture('hull_n').setMimeType('image/png'));
    m.setMetallicRoughnessTexture(doc.createTexture('__missing').setImage(new Uint8Array(60)).setMimeType('image/png'));
    doc.createTexture('loose').setImage(picture);
    const faults = modelFaults(doc);
    expect(faults.some((f) => /Normal bound to a texture with no picture/.test(f))).toBe(true);
    expect(faults.some((f) => /MetallicRoughness is a 1×1 stand-in/.test(f))).toBe(true);
    expect(faults.some((f) => /loose: bound by no material/.test(f))).toBe(true);
  });

  it('finds a weighted mesh with no skin, and a bind pose collapsed or exploded', () => {
    const { doc, buf, mesh } = ship();
    const p = mesh.listPrimitives()[0];
    p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint16Array(12)).setBuffer(buf));
    p.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(12)).setBuffer(buf));
    expect(modelFaults(doc).some((f) => /no skin binds it/.test(f))).toBe(true);

    const bones = [doc.createNode('hips'), doc.createNode('spine')];
    const ibm = new Float32Array(32);
    ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0);
    ibm.set([1e-6, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 16);
    const skin = doc.createSkin('body').addJoint(bones[0]).addJoint(bones[1]).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
    doc.getRoot().listNodes().find((n) => n.getMesh()).setSkin(skin);
    const faults = modelFaults(doc);
    expect(faults.some((f) => /no skin binds it/.test(f))).toBe(false);
    expect(faults).toEqual(["body: joint 1's bind scale 0.00000100 is out of range"]);
  });

  it('finds a ship mostly without colour, where asked', () => {
    const { doc, buf, mesh } = ship();
    const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(27)).setBuffer(buf);
    mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos).setMaterial(doc.createMaterial('bare hull')));
    expect(modelFaults(doc)).toEqual([]);
    expect(modelFaults(doc, { bare: 0.25 })).toEqual(['75% of its triangles have no colour map (over 25%)']);
    expect(modelFaults(doc, { bare: 0.8 })).toEqual([]);
  });

  it('finds hair or a visor with no colour map to cut its edges from', () => {
    const { doc, buf, mesh } = ship();
    const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(9)).setBuffer(buf);
    mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos).setMaterial(doc.createMaterial('braids').setAlphaMode('MASK')));
    expect(modelFaults(doc)).toEqual(['braids: alpha-tested with no colour map to cut its edges from']);
    // (glass, blended in one tint with no map, passes)
    const pane = ship();
    const p2 = pane.doc.createAccessor().setType('VEC3').setArray(new Float32Array(9)).setBuffer(pane.buf);
    pane.mesh.addPrimitive(pane.doc.createPrimitive().setAttribute('POSITION', p2).setMaterial(pane.doc.createMaterial('glass').setAlphaMode('BLEND').setBaseColorFactor([0.1, 0.1, 0.12, 0.3])));
    expect(modelFaults(pane.doc)).toEqual([]);
  });
});

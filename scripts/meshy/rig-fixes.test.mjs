import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FIXES, greenShin, hsv, rgb, stiffenAnkles } from './rig-fixes.mjs';

// A pair of legs on Meshy's skeleton: hips at 0.9 m, knees at 0.5, ankles at
// 0.1, toes at the ground, the left leg at x = +0.1 and the right at -0.1.
const BONES = { UpLeg: 0.9, Leg: 0.5, Foot: 0.1, ToeBase: 0.02 };
function legs(verts) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const skin = doc.createSkin();
  const ibm = [];
  for (const [side, x] of [
    ['Left', 0.1],
    ['Right', -0.1],
  ]) {
    for (const [bone, y] of Object.entries(BONES)) {
      skin.addJoint(doc.createNode(`${side}${bone}`));
      // (the inverse of the joint's place: a translation back)
      ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, 0, 1);
    }
  }
  skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(new Float32Array(ibm)).setBuffer(buffer));
  const joint = (name) => skin.listJoints().findIndex((j) => j.getName() === name);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(verts.flatMap((v) => v.at))).setBuffer(buffer))
    .setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint16Array(verts.flatMap((v) => [0, 1, 2, 3].map((k) => (v.on[k] ? joint(v.on[k][0]) : 0))))).setBuffer(buffer))
    .setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(verts.flatMap((v) => [0, 1, 2, 3].map((k) => v.on[k]?.[1] ?? 0)))).setBuffer(buffer));
  doc.createMesh().addPrimitive(prim);
  // a vertex's bones and weights after, the empty slots left out
  const after = (v) => {
    const j = prim.getAttribute('JOINTS_0').getElement(v, []);
    const w = prim.getAttribute('WEIGHTS_0').getElement(v, []);
    return Object.fromEntries(w.map((x, k) => [skin.listJoints()[j[k]].getName(), x]).filter(([, x]) => x > 0));
  };
  return { doc, after };
}

describe('stiffening the ankles of a Meshy rig', () => {
  it('takes the other leg’s weight off a vertex below the knee, and leaves the thighs’ blend', () => {
    const { doc, after } = legs([
      { at: [0.1, 0.3, 0], on: [['LeftLeg', 0.8], ['RightLeg', 0.2]] },
      { at: [0.1, 0.7, 0], on: [['LeftUpLeg', 0.7], ['RightUpLeg', 0.3]] },
    ]);
    expect(stiffenAnkles(doc, { shafts: false })).toBe(1);
    expect(after(0)).toEqual({ LeftLeg: 1 });
    expect(after(1).LeftUpLeg).toBeCloseTo(0.7, 6);
    expect(after(1).RightUpLeg).toBeCloseTo(0.3, 6);
  });

  it('moves the foot’s share above the ankle to the shin, eased in over the first 5 cm', () => {
    const { doc, after } = legs([
      { at: [0.1, 0.3, 0], on: [['LeftFoot', 1]] },
      { at: [-0.1, 0.125, 0], on: [['RightFoot', 1]] },
      { at: [0.1, 0.05, 0], on: [['LeftFoot', 1]] },
    ]);
    expect(stiffenAnkles(doc)).toBe(2);
    expect(after(0)).toEqual({ LeftLeg: 1 });
    // (halfway up the easing: half each)
    expect(after(1).RightFoot).toBeCloseTo(0.5, 6);
    expect(after(1).RightLeg).toBeCloseTo(0.5, 6);
    // (below the ankle the foot keeps it)
    expect(after(2)).toEqual({ LeftFoot: 1 });
  });

  it('leaves the shafts alone for `ankles: legs`', () => {
    const { doc, after } = legs([{ at: [0.1, 0.3, 0], on: [['LeftFoot', 1]] }]);
    expect(stiffenAnkles(doc, { shafts: false })).toBe(0);
    expect(after(0)).toEqual({ LeftFoot: 1 });
  });

  it('does nothing to a model with no skin', () => {
    expect(stiffenAnkles(new Document())).toBe(0);
  });
});

describe('greening a shin that came out blue', () => {
  it('turns the blue texels the left shin covers to its own green, and no others', async () => {
    // an 8 × 8 map: the left half green over blue, the right half blue
    const W = 8;
    const px = new Uint8Array(W * W * 4);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) px.set(x < 4 && y < 4 ? [40, 180, 60, 255] : [40, 60, 200, 255], (y * W + x) * 4);
    const png = await sharp(px, { raw: { width: W, height: W, channels: 4 } }).png().toBuffer();
    const doc = new Document();
    const buffer = doc.createBuffer();
    const tex = doc.createTexture().setImage(png).setMimeType('image/png');
    // a figure 2 m tall and 2 m wide: two triangles on his left shin (+x,
    // below the knee) over the map's left half, two elsewhere over its right
    const at = [0.1, 0.1, 0, 0.5, 0.1, 0, 0.1, 0.8, 0, 0.5, 0.1, 0, 0.5, 0.8, 0, 0.1, 0.8, 0, -1, 0, 0, -0.6, 0, 0, -1, 2, 0, 1, 2, 0, 0.9, 2, 0, 1, 1.9, 0];
    const uv = [0, 0, 0.5, 0, 0, 1, 0.5, 0, 0.5, 1, 0, 1, 0.5, 0, 1, 0, 0.5, 1, 1, 1, 0.9, 1, 1, 0.9];
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(at)).setBuffer(buffer))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buffer))
      .setMaterial(doc.createMaterial().setBaseColorTexture(tex));
    doc.createMesh().addPrimitive(prim);
    expect(FIXES.shin).toBe(greenShin);
    expect(await greenShin(doc)).toBe(16);
    const { data } = await sharp(tex.getImage()).raw().toBuffer({ resolveWithObject: true });
    const hue = (x, y) => hsv(data[(y * W + x) * 4], data[(y * W + x) * 4 + 1], data[(y * W + x) * 4 + 2])[0];
    expect(hue(1, 6)).toBeCloseTo(hue(1, 1), 0); // (the shin's blue is its green now)
    expect(hue(6, 6)).toBeGreaterThan(190); // (the rest stays blue)
  });

  it('leaves a model with no map alone', async () => {
    expect(await greenShin(new Document())).toBe(0);
  });
});

describe('hue, saturation and value', () => {
  it('round-trips a colour', () => {
    for (const c of [
      [40, 180, 60],
      [40, 60, 200],
      [200, 120, 30],
    ]) {
      expect(rgb(...hsv(...c))).toEqual(c);
    }
  });
});

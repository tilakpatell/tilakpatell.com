import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, InstancedMesh, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, Object3D } from 'three';
import { BAND, MM, TOLERANCE, inRoom, meshOf, sign, signWithHints } from './roomSignature.js';

// a seeded generator, so a failure is the same failure every run
const rng = (seed) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32;
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// a mesh whose every number sits as near a half millimetre as a float allows, on either side
function edgy(r, n = 600) {
  const positions = new Float64Array(n);
  for (let i = 0; i < n; i++) positions[i] = (Math.floor(r() * 40000) - 20000 + 0.5 + (r() - 0.5) * 2 * (BAND + TOLERANCE)) / MM;
  const copies = Array.from({ length: 4 }, () => I.map((v, i) => (i >= 12 && i < 15 ? (Math.floor(r() * 9000) + 0.5 + (r() - 0.5) * 0.02) / MM : v)));
  return { positions, index: Uint32Array.from({ length: n / 3 }, (_, i) => i), copies };
}
const nudge = (mesh, r, by) => ({
  ...mesh,
  positions: mesh.positions.map((x) => x + ((r() * 2 - 1) * by) / MM),
  copies: mesh.copies.map((m) => m.map((x) => x + ((r() * 2 - 1) * by) / MM)),
});

describe('a room’s signature', () => {
  it('is 8 hex digits, the same from the bake and from the page given the bake’s hints', () => {
    const mesh = edgy(rng(1));
    const { signature, hints } = signWithHints(mesh);
    expect(signature).toMatch(/^[0-9a-f]{8}$/);
    expect(sign(mesh, hints)).toBe(signature);
    expect(hints.length).toBeGreaterThan(0);
  });

  it('never refuses a build whose numbers differ within the tolerance, even on the edge of a millimetre', () => {
    const r = rng(7);
    for (let trial = 0; trial < 200; trial++) {
      const baked = edgy(r, 300);
      const { signature, hints } = signWithHints(baked);
      // another browser: every number moved by up to just under the tolerance, either way
      expect(sign(nudge(baked, r, TOLERANCE * 0.999), hints)).toBe(signature);
    }
  });

  it('would refuse such a build without the hints: plain rounding is not enough', () => {
    const r = rng(11);
    let split = 0;
    for (let trial = 0; trial < 50; trial++) {
      const baked = edgy(r, 300);
      if (sign(nudge(baked, r, TOLERANCE * 0.999)) !== sign(baked)) split++;
    }
    expect(split).toBeGreaterThan(40);
  });

  it('refuses a corner moved a millimetre, a copy moved a millimetre, a corner lost or the index changed', () => {
    const mesh = edgy(rng(3));
    const { signature, hints } = signWithHints(mesh);
    const moved = { ...mesh, positions: mesh.positions.map((x, i) => (i === 10 ? x + 1 / MM : x)) };
    expect(sign(moved, hints)).not.toBe(signature);
    const shifted = { ...mesh, copies: mesh.copies.map((m, c) => (c === 2 ? m.map((x, i) => (i === 13 ? x + 1 / MM : x)) : m)) };
    expect(sign(shifted, hints)).not.toBe(signature);
    expect(sign({ ...mesh, positions: mesh.positions.slice(3) }, hints)).not.toBe(signature);
    const index = mesh.index.slice();
    [index[0], index[1]] = [index[1], index[0]];
    expect(sign({ ...mesh, index }, hints)).not.toBe(signature);
  });

  it('signs a mesh with no index apart from one with an index', () => {
    const mesh = edgy(rng(5));
    expect(sign({ ...mesh, index: null })).not.toBe(sign(mesh));
  });
});

describe('inRoom', () => {
  it('takes a copy out of the room’s placement in the hull', () => {
    // the room put 800 m along x and turned a quarter about y; a copy 2 m along its own z
    const room = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 800, 0, 0, 1];
    const roomInverse = [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, -800, 1];
    const local = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 2, 1];
    const world = inRoom(room, local);
    expect(inRoom(roomInverse, world).map((x) => Math.round(x * 1e9) / 1e9 + 0)).toEqual(local);
  });
});

describe('meshOf', () => {
  const box = () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };

  it('reads a plain mesh in its parent’s place, and an instanced one a copy at a time', () => {
    const root = new Object3D();
    root.position.set(5, 0, 0);
    const plain = new Mesh(box());
    root.add(plain);
    const many = new InstancedMesh(box(), null, 2);
    many.setMatrixAt(0, new Matrix4().makeTranslation(0, 2, 0));
    many.setMatrixAt(1, new Matrix4().makeScale(3, 1, 0.5));
    root.add(many);
    root.updateMatrixWorld(true);
    const a = meshOf(plain);
    expect(a.copies).toHaveLength(1);
    expect(a.copies[0][12]).toBe(5);
    expect(Array.from(a.index)).toEqual([0, 1, 2, 0, 2, 3]);
    const b = meshOf(many);
    expect(b.copies.map((m) => [m[0], m[10], m[12], m[13]])).toEqual([
      [1, 1, 5, 2],
      [3, 0.5, 5, 0],
    ]);
  });

  it('takes the room’s placement off with its inverse', () => {
    const room = new Object3D();
    room.position.set(800, 0, 0);
    room.rotation.y = 0.7;
    const m = new Mesh(box());
    m.position.set(1, 2, 3);
    room.add(m);
    room.updateMatrixWorld(true);
    const inverse = room.matrixWorld.clone().invert().elements;
    const [c] = meshOf(m, inverse).copies;
    expect([c[12], c[13], c[14]].map((x) => Math.round(x * 1e9) / 1e9)).toEqual([1, 2, 3]);
  });

  it('reads compressed and interleaved corners as metres, so they sign as the plain ones do', () => {
    const plain = new Mesh(box());
    const g = new BufferGeometry();
    const q = new BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 32767, 32767, 0, 0, 32767, 0]), 3, true);
    g.setAttribute('position', q);
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const packed = new Mesh(g);
    const ib = new InterleavedBuffer(new Float32Array([0, 0, 0, 9, 1, 0, 0, 9, 1, 1, 0, 9, 0, 1, 0, 9]), 4);
    const gi = new BufferGeometry();
    gi.setAttribute('position', new InterleavedBufferAttribute(ib, 3, 0));
    gi.setIndex([0, 1, 2, 0, 2, 3]);
    const woven = new Mesh(gi);
    for (const o of [plain, packed, woven]) o.updateMatrixWorld(true);
    const s = sign(meshOf(plain));
    expect(sign(meshOf(packed))).toBe(s);
    expect(sign(meshOf(woven))).toBe(s);
  });
});

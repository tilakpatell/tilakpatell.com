import { describe, expect, it } from 'vitest';
import { baseOf, piecesOf, restOf } from './pieces';

// a gun as a model has it: a house (a dense box of points) and a barrel (a thin sliver) off one side
function gun(at, way) {
  const pos = [];
  const idx = [];
  const tri = (a, b, c) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    idx.push(base, base + 1, base + 2);
  };
  // the house: a fan of small triangles round a point, all sharing it
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2;
    tri(at, [at[0] + Math.cos(a), at[1] + 1, at[2] + Math.sin(a)], [at[0] + Math.cos(b), at[1] + 1, at[2] + Math.sin(b)]);
  }
  // the barrel: from the house's middle out along `way`
  tri(at, [at[0] + way[0] * 6, at[1] + 0.5, at[2] + way[2] * 6], [at[0] + way[0] * 6, at[1] + 0.8, at[2] + way[2] * 6]);
  return { pos, idx };
}
function join(...guns) {
  const pos = [], idx = [];
  for (const g of guns) {
    const base = pos.length / 3;
    pos.push(...g.pos);
    idx.push(...g.idx.map((i) => i + base));
  }
  return { pos, idx };
}

describe('a mesh that holds several things as one', () => {
  it('tells each apart, with its own box', () => {
    const { pos, idx } = join(gun([0, 0, 0], [0, 0, 1]), gun([40, 2, 0], [0, 0, 1]), gun([-40, 2, 10], [1, 0, 0]));
    const pieces = piecesOf(pos, idx, 1);
    expect(pieces).toHaveLength(3);
    const xs = pieces.map((p) => Math.round(baseOf(p)[0] / 10) * 10).sort((a, b) => a - b);
    expect(xs).toEqual([-40, 0, 40]);
    expect(pieces.every((p) => p.vertices.length === 27)).toBe(true);
  });

  it('keeps as one two parts that all but touch, and leaves out a stray scrap', () => {
    const a = gun([0, 0, 0], [0, 0, 1]);
    const near = gun([1.2, 0, 0], [0, 0, 1]);
    const scrap = { pos: [200, 0, 0, 201, 0, 0, 200, 1, 0], idx: [0, 1, 2] };
    expect(piecesOf(join(a, near, scrap).pos, join(a, near, scrap).idx, 1)).toHaveLength(1);
  });

  it('reads which way a gun points from where its barrel reaches', () => {
    const one = (way) => restOf(piecesOf(gun([5, 0, 5], way).pos, gun([5, 0, 5], way).idx, 1)[0]);
    expect(one([0, 0, 1])).toEqual([0, 0, 1]);
    expect(one([0, 0, -1])).toEqual([0, 0, -1]);
    expect(one([1, 0, 0])).toEqual([1, 0, 0]);
    expect(one([-1, 0, 0])).toEqual([-1, 0, 0]);
  });

  it('turns a piece about the middle of its box, at its foot', () => {
    const p = piecesOf(gun([10, 3, -4], [0, 0, 1]).pos, gun([10, 3, -4], [0, 0, 1]).idx, 1)[0];
    const b = baseOf(p);
    expect(b[1]).toBe(3);
    expect(b[0]).toBeCloseTo(10, 0);
  });

  it('reads triangles given in order where there are no indices', () => {
    const g = gun([0, 0, 0], [0, 0, 1]);
    expect(piecesOf(g.pos, null, 1)).toHaveLength(1);
  });
});

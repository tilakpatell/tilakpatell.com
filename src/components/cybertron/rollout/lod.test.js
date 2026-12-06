import { describe, expect, it } from 'vitest';
import { Matrix4 } from 'three';
import { nearAndFar } from './lod';

// an instanced copy as lib/models hands one out, keeping what it was given
const copy = () => {
  const meshes = [{ count: 99, visible: true }, { count: 99, visible: true }];
  const c = { meshes, zs: [], commits: 0, setMatrixAt: (i, m) => (c.zs[i] = -m.elements[14]), commit: () => (c.commits += 1), addTo: (p) => p.push(c) };
  return c;
};
const at = (z, s = 1) => new Matrix4().makeScale(s, s, s).setPosition(0, 0, -z);

describe('a prop near and far', () => {
  it('draws the model for what is within reach and the far copy for the rest', () => {
    const a = copy();
    const b = copy();
    const both = nearAndFar(a, b, 4, 60);
    [10, 50, 70, 300].forEach((z, i) => both.setMatrixAt(i, at(z)));
    both.sort(0);
    expect(a.meshes.map((m) => m.count)).toEqual([2, 2]);
    expect(b.meshes.map((m) => m.count)).toEqual([2, 2]);
    expect(a.zs.slice(0, 2)).toEqual([10, 50]);
    expect(b.zs.slice(0, 2)).toEqual([70, 300]);
  });

  it('hands a place to the model as you come up to it, and touches nothing between', () => {
    const a = copy();
    const b = copy();
    const both = nearAndFar(a, b, 3, 60);
    [10, 70, 300].forEach((z, i) => both.setMatrixAt(i, at(z)));
    both.sort(0);
    const commits = a.commits;
    both.sort(5); // 70 is 65 ahead: still far
    expect(a.commits).toBe(commits);
    both.sort(11); // 59 ahead
    expect(a.meshes[0].count).toBe(2);
    expect(b.meshes[0].count).toBe(1);
    expect(a.commits).toBe(commits + 1);
  });

  it('draws a hidden place with neither, and hides a copy with nothing to draw', () => {
    const a = copy();
    const b = copy();
    const both = nearAndFar(a, b, 2, 60);
    both.setMatrixAt(0, at(20, 0));
    both.setMatrixAt(1, at(200));
    both.sort(0);
    expect(a.meshes.map((m) => [m.count, m.visible])).toEqual([[0, false], [0, false]]);
    expect(b.meshes.map((m) => [m.count, m.visible])).toEqual([[1, true], [1, true]]);
  });

  it('lays a place again when the band moves it down the road', () => {
    const a = copy();
    const b = copy();
    const both = nearAndFar(a, b, 1, 60);
    both.setMatrixAt(0, at(10));
    both.sort(0);
    expect(a.meshes[0].count).toBe(1);
    both.setMatrixAt(0, at(400));
    both.sort(40);
    expect(a.meshes[0].count).toBe(0);
    expect(b.zs[0]).toBe(400);
  });

  it('joins a parent as both copies', () => {
    const parent = [];
    const a = copy();
    const b = copy();
    nearAndFar(a, b, 1, 60).addTo(parent);
    expect(parent).toEqual([a, b]);
  });
});

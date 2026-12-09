import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bamboo, bench, box, cyl, rod, sheet, stood, tint, tube, weld } from './craft';

const bounds = (geo) => {
  geo.computeBoundingBox();
  return geo.boundingBox;
};
const uvSpan = (geo) => {
  const uv = geo.attributes.uv;
  let [u, v] = [0, 0];
  for (let i = 0; i < uv.count; i++) {
    u = Math.max(u, Math.abs(uv.getX(i)));
    v = Math.max(v, Math.abs(uv.getY(i)));
  }
  return [u, v];
};

describe('the stations’ joinery', () => {
  it('makes a box with its middle where asked and its UVs in metres', () => {
    const geo = box(3, 0.5, 2, 1, 2, -4);
    const b = bounds(geo);
    expect([b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z]).toEqual([-0.5, 2.5, 1.75, 2.25, -5, -3]);
    // (the longest side of any face is three metres: no face’s picture is stretched past it)
    const [u, v] = uvSpan(geo);
    expect(Math.max(u, v)).toBeCloseTo(3, 6);
  });

  it('stands a cylinder on its foot, its side’s picture as long as it is tall', () => {
    const geo = cyl(0.1, 0.1, 4, 0, 1, 0, 8);
    const b = bounds(geo);
    expect(b.min.y).toBeCloseTo(1, 6);
    expect(b.max.y).toBeCloseTo(5, 6);
    expect(uvSpan(geo)[1]).toBeCloseTo(4, 6);
  });

  it('lays a rod and a cane from one point to the other', () => {
    for (const geo of [rod([1, 0, 0], [1, 0, 3], 0.05), bamboo([1, 0, 0], [1, 0, 3], 0.05)]) {
      const b = bounds(geo);
      expect(b.min.z).toBeCloseTo(0, 5);
      expect(b.max.z).toBeCloseTo(3, 5);
      expect(Math.max(Math.abs(b.min.x - 1), Math.abs(b.max.x - 1))).toBeLessThan(0.08);
    }
  });

  it('colours every corner, shaded by where it is', () => {
    const geo = tint(box(1, 1, 1), 0xffffff, (x, y) => (y > 0 ? 1 : 0.5));
    const col = geo.attributes.color;
    const pos = geo.attributes.position;
    for (let i = 0; i < col.count; i++) expect(col.getX(i)).toBeCloseTo(pos.getY(i) > 0 ? 1 : 0.5, 6);
  });

  it('welds parts made in different ways into one geometry', () => {
    const parts = [box(1, 1, 1), tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 1, 0)], 0.02, 4), sheet(2, 2, (u, v) => [u, 0, v])];
    const corners = parts.map((g) => (g.index ? g.index.count : g.attributes.position.count));
    const one = weld(parts);
    expect(one.index).toBeNull();
    expect(one.attributes.position.count).toBe(corners.reduce((a, b) => a + b, 0));
    for (const name of ['position', 'normal', 'uv', 'color']) expect(one.attributes[name], name).toBeDefined();
  });

  it('gathers a station’s parts by surface: one mesh each, sized by the surface’s picture', () => {
    const b = bench({ wood: 2 });
    b.add('wood', 0x804020, box(4, 1, 1), box(1, 1, 1, 5, 0, 0));
    b.add('wood:fine', 0x804020, box(4, 1, 1));
    b.add('paint', 0xff0000, cyl(0.5, 0.5, 1));
    expect(b.surfaces()).toEqual(['wood', 'wood:fine', 'paint']);
    const material = new THREE.MeshBasicMaterial();
    const wood = b.mesh('wood', material);
    expect(wood.geometry.attributes.position.count).toBe(72);
    // (four metres of wood is two repeats of a two-metre picture, its small things’ too)
    expect(uvSpan(wood.geometry)[0]).toBeCloseTo(2, 6);
    expect(uvSpan(b.mesh('wood:fine', material).geometry)[0]).toBeCloseTo(2, 6);
    expect(b.mesh('wood', material)).toBeNull();
    expect(b.surfaces()).toEqual(['paint']);
  });

  it('shares the corners its parts have in common when asked, keeping hard edges hard', () => {
    const make = () => {
      const b = bench();
      b.add('paint', 0xff0000, box(1, 1, 1), cyl(0.5, 0.5, 1, 3, 0, 0, 12));
      return b;
    };
    const loose = make().mesh('paint', new THREE.MeshBasicMaterial()).geometry;
    const shared = make().mesh('paint', new THREE.MeshBasicMaterial(), undefined, { indexed: true }).geometry;
    expect(loose.index).toBeNull();
    // the same triangles, drawn from far fewer corners
    expect(shared.index.count).toBe(loose.attributes.position.count);
    expect(shared.attributes.position.count).toBeLessThan(loose.attributes.position.count / 2);
    // (a box's corner is three corners still, one a face: its faces stay flat)
    expect(shared.attributes.position.count).toBeGreaterThanOrEqual(24);
  });

  it('stands a thing built about the origin where it goes, turned', () => {
    const b = bench();
    b.add('paint', 0xffffff, box(1, 1, 1, 9, 0, 9));
    stood(b, { x: 10, z: -2, turn: Math.PI / 2 }, () => b.add('paint', 0xffffff, box(0.2, 0.2, 0.2, 1, 0, 0)));
    const geo = b.mesh('paint', new THREE.MeshBasicMaterial()).geometry;
    const pos = geo.attributes.position;
    // the first box stays; the second, a metre along x, is turned onto −z and moved
    let [cx, cz] = [0, 0];
    for (let i = 36; i < 72; i++) {
      cx += pos.getX(i) / 36;
      cz += pos.getZ(i) / 36;
    }
    expect(cx).toBeCloseTo(10, 5);
    expect(cz).toBeCloseTo(-3, 5);
    expect(pos.getX(0)).toBeGreaterThan(8);
  });
});

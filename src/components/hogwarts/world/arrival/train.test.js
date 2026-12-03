import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRoomKit } from '../../rooms/kit';
import { pierced, seeded, shapes } from './build';
import { CARRIAGE, ENGINE, buildCarriage, buildEngine, windowsOf } from './train';
import { HOUSE, buildCanopy, buildHouse, buildLamp, buildTrolley } from './platform';
import { STATION } from './sets';

// every material by name: the builders ask for many, the count is what is tested
const mats = (K) => new Proxy({}, { get: (t, k) => (k === 'inside' ? mats(K) : (t[k] ??= K.paint(`#${(Object.keys(t).length * 9973 + 1193046).toString(16).slice(-6)}`))) });
const built = (fn) => {
  const K = createRoomKit({ tier: 'low' });
  fn(shapes(K), mats(K));
  const group = new THREE.Group();
  const out = K.build(group);
  const box = new THREE.Box3().setFromObject(group);
  K.dispose();
  return { ...out, box };
};

describe('the train at the platform', () => {
  it('is an engine with relief, inside a hero prop’s budget, standing on the rail', () => {
    const e = built((S, M) => buildEngine(S, M));
    expect(e.triangles).toBeGreaterThan(8000);
    expect(e.triangles).toBeLessThan(60000);
    // (buffer beam at 0, the tender’s back at −length; nothing under the rail’s top, the chimney its tallest)
    expect(e.box.min.x).toBeGreaterThan(-ENGINE.length - 0.6);
    expect(e.box.max.x).toBeLessThan(0.8);
    expect(e.box.min.y).toBeGreaterThan(-0.02);
    expect(e.box.max.y).toBeCloseTo(ENGINE.chimney[1], 0);
    // (it clears the platform’s edge)
    expect(e.box.max.z).toBeLessThan(STATION.platform.z0 - STATION.track.z);
  });

  it('is a carriage of eight lit compartments, each with its window', () => {
    const c = built((S, M) => buildCarriage(S, M, seeded(3)));
    expect(c.triangles).toBeGreaterThan(6000);
    expect(c.triangles).toBeLessThan(40000);
    expect(c.box.max.z).toBeLessThan(STATION.platform.z0 - STATION.track.z);
    const w = windowsOf(-10);
    expect(w).toHaveLength(CARRIAGE.bays);
    expect(w[0]).toBeLessThan(-10 - CARRIAGE.first);
    expect(w.at(-1)).toBeGreaterThan(-10 - CARRIAGE.length + CARRIAGE.first);
    for (let i = 1; i < w.length; i++) expect(w[i - 1] - w[i]).toBeCloseTo(CARRIAGE.pitch, 6);
  });
});

describe('what stands on the platform', () => {
  it('is a house with its windows cut through the wall, a canopy clear of the walkers’ heads', () => {
    let house;
    let canopy;
    const h = built((S, M) => {
      house = buildHouse(S, M);
      canopy = buildCanopy(S, M);
    });
    expect(house.windows).toHaveLength(4);
    expect(house.front).toBeGreaterThan(STATION.platform.z1);
    expect(HOUSE.canopy.y).toBeGreaterThan(3);
    expect(canopy.hung.every(([, y]) => y > 2.4)).toBe(true);
    expect(h.triangles).toBeLessThan(40000);
  });

  it('builds a lamp and a trolley out of real parts, cheaply', () => {
    const l = built((S, M) => buildLamp(S, M, 0, 0));
    expect(l.triangles).toBeGreaterThan(150);
    expect(l.triangles).toBeLessThan(1500);
    const t = built((S, M) => buildTrolley(S, M, 0, 0, seeded(5)));
    expect(t.triangles).toBeLessThan(4000);
    expect(t.box.min.y).toBeGreaterThan(-0.01);
  });
});

describe('the sets’ shapes', () => {
  it('seeds the same set every visit', () => {
    const a = seeded(9);
    const b = seeded(9);
    for (let i = 0; i < 20; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('cuts a wall’s windows as holes', () => {
    const s = pierced(4, 3, [[-1, 1, 0.8, 1.2], [1, 1, 0.8, 1.2, 0.3]]);
    expect(s.holes).toHaveLength(2);
    const g = new THREE.ShapeGeometry(s);
    g.computeBoundingBox();
    expect(g.boundingBox.max.x - g.boundingBox.min.x).toBeCloseTo(4, 6);
    // (less than the whole wall: the holes are open)
    let area = 0;
    const p = g.attributes.position;
    const ix = g.index;
    for (let i = 0; i < ix.count; i += 3) {
      const [a, b, c] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
      area += Math.abs((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getX(c) - p.getX(a)) * (p.getY(b) - p.getY(a))) / 2;
    }
    expect(area).toBeLessThan(12 - 1.7);
    expect(area).toBeGreaterThan(12 - 2.1);
  });
});

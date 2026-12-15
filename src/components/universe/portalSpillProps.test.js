import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PROPS } from './portalSpillProps';
import { ALL_THINGS as THINGS } from './portalSpillPlan';

describe('the things that come out of the portal, built', () => {
  it('has one for every kind the spill throws', () => {
    expect(Object.keys(PROPS).sort()).toEqual([...THINGS].sort());
  });

  it('builds each about a unit across, centred, with its colours on it, and light enough to throw about', () => {
    for (const kind of THINGS) {
      const geo = PROPS[kind]();
      const pos = geo.getAttribute('position');
      const col = geo.getAttribute('color');
      expect(col.count, kind).toBe(pos.count);
      // (painted, and the portal's light falls on it besides: a face's normal is a unit, the ink's is none)
      const nor = geo.getAttribute('normal');
      expect(nor.count, kind).toBe(pos.count);
      let faces = 0;
      let lines = 0;
      for (let i = 0; i < nor.count; i++) {
        const l = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
        if (l === 0) lines++;
        else {
          expect(l, kind).toBeCloseTo(1, 4);
          faces++;
        }
      }
      expect(faces, kind).toBeGreaterThan(0);
      expect(lines, kind).toBeGreaterThan(0);
      const box = new THREE.Box3().setFromBufferAttribute(pos);
      const size = box.getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z), kind).toBeCloseTo(1, 5);
      expect(box.getCenter(new THREE.Vector3()).length(), kind).toBeLessThan(1e-6);
      expect(pos.count / 3, kind).toBeLessThan(1200); // triangles, outline and all
      for (let i = 0; i < pos.count * 3; i++) expect(Number.isFinite(pos.array[i])).toBe(true);
    }
  });

  it('inks each one’s outline, and lights what is lit from inside over the bloom', () => {
    const brightest = (kind) => {
      const col = PROPS[kind]().getAttribute('color');
      let most = 0;
      let dark = 0;
      for (let i = 0; i < col.count; i++) {
        most = Math.max(most, col.getX(i), col.getY(i), col.getZ(i));
        if (col.getX(i) + col.getY(i) + col.getZ(i) < 0.05) dark++;
      }
      return { most, dark };
    };
    for (const kind of THINGS) expect(brightest(kind).dark, kind).toBeGreaterThan(30);
    for (const kind of ['telly', 'flask', 'box', 'portalgun']) expect(brightest(kind).most, kind).toBeGreaterThan(1.7);
    for (const kind of ['couch', 'pickle', 'mailbox', 'plumbus', 'wafers']) expect(brightest(kind).most, kind).toBeLessThanOrEqual(1);
  });

  it('builds the same thing every time, each a geometry of its own', () => {
    const a = PROPS.couch();
    const b = PROPS.couch();
    expect(a).not.toBe(b);
    expect(Array.from(a.getAttribute('position').array.slice(0, 60))).toEqual(Array.from(b.getAttribute('position').array.slice(0, 60)));
  });
});

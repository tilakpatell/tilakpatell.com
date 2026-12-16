import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { METRES, PROPS } from './portalSpillProps';
import { ALL_THINGS as THINGS } from './portalSpillPlan';

describe('the things that come out of the portal, built', () => {
  it('has one for every kind the spill throws, each with its true length', () => {
    expect(Object.keys(PROPS).sort()).toEqual([...THINGS].sort());
    expect(Object.keys(METRES).sort()).toEqual([...THINGS].sort());
    for (const kind of THINGS) {
      expect(METRES[kind], kind).toBeGreaterThan(0.1);
      expect(METRES[kind], kind).toBeLessThan(2.5); // (somebody's things: nothing bigger than a couch)
    }
    expect(METRES.couch).toBeGreaterThan(METRES.telly);
    expect(METRES.telly).toBeGreaterThan(METRES.pickle);
  });

  it('builds each about a unit across, centred, its faces lit by the scene: normals, UVs for the wear, no ink', () => {
    for (const kind of THINGS) {
      const geo = PROPS[kind]();
      const pos = geo.getAttribute('position');
      for (const name of ['normal', 'uv', 'color', 'surface']) expect(geo.getAttribute(name)?.count, `${kind} ${name}`).toBe(pos.count);
      const nor = geo.getAttribute('normal');
      for (let i = 0; i < nor.count; i++) expect(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i)), kind).toBeCloseTo(1, 3); // (every face takes light: no outline shell)
      const box = new THREE.Box3().setFromBufferAttribute(pos);
      const size = box.getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z), kind).toBeCloseTo(1, 5);
      expect(box.getCenter(new THREE.Vector3()).length(), kind).toBeLessThan(1e-6);
      expect(pos.count / 3, kind).toBeLessThan(2500); // triangles: a draw each, a few out at once
      for (let i = 0; i < pos.count * 3; i++) expect(Number.isFinite(pos.array[i])).toBe(true);
    }
  });

  it('gives every part a physical surface: its own colour, a roughness, metal or not, and a glow only where lit from inside', () => {
    const read = (kind) => {
      const geo = PROPS[kind]();
      const col = geo.getAttribute('color');
      const sur = geo.getAttribute('surface');
      let brightest = 0;
      let glow = 0;
      let metal = 0;
      const roughs = new Set();
      for (let i = 0; i < sur.count; i++) {
        brightest = Math.max(brightest, col.getX(i), col.getY(i), col.getZ(i));
        expect(sur.getX(i), kind).toBeGreaterThan(0.02);
        expect(sur.getX(i), kind).toBeLessThanOrEqual(1);
        expect([0, 1, 0.05]).toContain(Math.round(sur.getY(i) * 100) / 100);
        glow = Math.max(glow, sur.getZ(i));
        metal = Math.max(metal, sur.getY(i));
        roughs.add(sur.getX(i).toFixed(2));
      }
      return { brightest, glow, metal, roughs: roughs.size };
    };
    for (const kind of THINGS) {
      const r = read(kind);
      expect(r.brightest, kind).toBeLessThanOrEqual(1); // (a colour, never a painted light)
    }
    for (const kind of ['telly', 'flask', 'box', 'portalgun']) expect(read(kind).glow, kind).toBeGreaterThan(1);
    for (const kind of ['couch', 'pickle', 'mailbox', 'plumbus', 'wafers']) expect(read(kind).glow, kind).toBe(0);
    for (const kind of ['telly', 'mailbox', 'portalgun', 'box']) expect(read(kind).metal, kind).toBe(1);
    for (const kind of ['couch', 'telly', 'box', 'portalgun']) expect(read(kind).roughs, kind).toBeGreaterThan(1); // (more than one material)
  });

  it('builds the same thing every time, each a geometry of its own', () => {
    const a = PROPS.couch();
    const b = PROPS.couch();
    expect(a).not.toBe(b);
    expect(Array.from(a.getAttribute('position').array.slice(0, 60))).toEqual(Array.from(b.getAttribute('position').array.slice(0, 60)));
  });
});

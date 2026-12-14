import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createCurveFleet, fitModel } from './fleet';
import { KINDS, RING, tripAt } from './traffic';

// a canvas that takes any drawing and keeps none of it (the built ships paint
// their plating on one; nothing here looks at the paint), as trafficKit.test.js's
const anything = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : anything()), apply: () => anything(), set: () => true });
const had = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => anything() }) };
});
afterAll(() => {
  globalThis.document = had;
});

const shown = (root, name) => root.children.filter((o) => o.visible && o.name.startsWith(name));

describe('the Curve’s fleet, drawn', () => {
  it('makes one of each kind ahead, all hidden, and a portal for its shader', () => {
    const scene = new THREE.Scene();
    const fleet = createCurveFleet(scene);
    const kinds = new Set(fleet.root.children.filter((o) => o.name.startsWith('traffic-')).map((o) => o.name));
    expect(kinds.size).toBeGreaterThanOrEqual(Object.keys(KINDS).length - 1); // (the Gazorpians' stand-in is the gunship till the model's in)
    expect(shown(fleet.root, 'traffic-')).toHaveLength(0);
    expect(fleet.root.children.some((o) => o.name === 'curve-traffic-portal')).toBe(true);
    fleet.dispose();
    expect(scene.children).not.toContain(fleet.root);
  });

  it('draws a wing of three coming in by a fold of its own, never a portal, and puts the ships back when the trip is done', () => {
    const fleet = createCurveFleet(new THREE.Scene());
    const trip = { id: 1, kind: 'patrol', size: 1.1, crew: 3, from: [0, 0, 0], dir: [1, 0, 0], long: 40, speed: 4, born: 0 };
    const mid = (0.45 + (trip.long / 2 + trip.size) / trip.speed);
    fleet.update(mid, { trips: [trip] });
    expect(shown(fleet.root, 'traffic-patrol')).toHaveLength(3);
    const s = tripAt(trip, mid);
    const lead = shown(fleet.root, 'traffic-patrol').map((o) => o.position.distanceTo(new THREE.Vector3(...s.at)));
    expect(Math.min(...lead)).toBeLessThan(1e-6);
    // (a patrol is not Rick's: no green portal opens for it at any point of its trip)
    for (const t of [0.2, 0.45, 1, mid]) {
      fleet.update(t, { trips: [trip] });
      expect(shown(fleet.root, 'curve-traffic-portal'), `at ${t}`).toHaveLength(0);
    }
    fleet.update(0.45, { trips: [trip] });
    expect(shown(fleet.root, 'curve-fold')).toHaveLength(1);
    const before = fleet.root.children.length;
    fleet.update(mid + 1, { trips: [] });
    expect(shown(fleet.root, 'curve-fold')).toHaveLength(0);
    expect(shown(fleet.root, 'traffic-')).toHaveLength(0);
    expect(shown(fleet.root, 'curve-traffic-portal')).toHaveLength(0);
    fleet.update(mid + 2, { trips: [{ ...trip, id: 2, born: mid + 2 - mid }] });
    expect(fleet.root.children.length).toBe(before); // (from the pool: none made anew)
    fleet.dispose();
  });

  it('opens a green portal at each end of a trip for the Council of Ricks’ saucers alone', () => {
    const fleet = createCurveFleet(new THREE.Scene());
    const trip = { id: 7, kind: 'councilship', size: 1.4, crew: 1, from: [0, 0, 0], dir: [1, 0, 0], long: 40, speed: 4, born: 0 };
    fleet.update(0.45, { trips: [trip] });
    expect(shown(fleet.root, 'curve-traffic-portal')).toHaveLength(1);
    expect(shown(fleet.root, 'curve-fold')).toHaveLength(0);
    fleet.dispose();
  });

  it('draws the Council’s rings only near the Citadel, and the hunting pack folding in, with no portal', () => {
    const fleet = createCurveFleet(new THREE.Scene());
    fleet.update(1, { ringNear: false });
    expect(shown(fleet.root, 'traffic-councilship')).toHaveLength(0);
    fleet.update(1, { ringNear: true });
    expect(shown(fleet.root, 'traffic-councilship')).toHaveLength(RING.count);
    const hunt = { ships: [0, 1, 2].map((i) => ({ at: [i * 4, 0, 10], dir: [0, 0, 1] })), portal: { at: [0, 0, 0], normal: [0, 0, 1], k: 1 } };
    fleet.update(2, { hunt });
    expect(shown(fleet.root, 'traffic-').length).toBeGreaterThanOrEqual(3);
    expect(shown(fleet.root, 'curve-traffic-portal')).toHaveLength(0);
    expect(shown(fleet.root, 'curve-fold')).toHaveLength(1);
    fleet.update(3, { hunt: { ships: [], portal: null } });
    expect(shown(fleet.root, 'curve-fold')).toHaveLength(0);
    expect(shown(fleet.root, 'traffic-')).toHaveLength(0);
    fleet.dispose();
  });

  it('fits a loaded model nose to +z, centred and one long', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4));
    mesh.position.set(5, 5, 5);
    const m = fitModel(mesh);
    m.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m.group);
    expect(box.getSize(new THREE.Vector3()).z).toBeCloseTo(1, 6);
    expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(1e-6);
  });
});

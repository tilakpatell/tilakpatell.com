import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FACE_AHEAD, FACE_STEPS, LONE_SHAPES, faceRadius, faceSoon, loneShape, loneTurn } from './loneShape';

const DIRS = [[0, 0, 1], [1, 0, 0], [0, -1, 0], [0.6, 0.48, -0.64], [-0.36, 0.48, 0.8]];
const AT = [[100, -20, 300], [-4512.5, 7, 913.25]];

describe('a lone rock’s drawn shape and its face', () => {
  it('draws each kind inside its unit ball, out to it', () => {
    for (const kind of LONE_SHAPES) {
      const pos = loneShape(kind).attributes.position;
      let most = 0;
      for (let i = 0; i < pos.count; i++) most = Math.max(most, Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i)));
      expect(most, kind).toBeCloseTo(1, 6);
      expect(loneShape(kind), kind).toBe(loneShape(kind));
    }
  });

  it('turns each the same way from its place and time, and slowly', () => {
    for (const at of AT) {
      expect(loneTurn(at, 50).equals(loneTurn(at, 50))).toBe(true);
      // (at most 0.01 of a radian a second about its middle axis)
      expect(loneTurn(at, 50).angleTo(loneTurn(at, 51))).toBeLessThanOrEqual(0.01 + 1e-9);
    }
    expect(loneTurn(AT[0], 0).equals(loneTurn(AT[1], 0))).toBe(false);
  });

  it('finds the face inside the ball, on the drawn shape, the way asked, as turned', () => {
    for (const kind of LONE_SHAPES) {
      for (const at of AT) {
        for (const t of [0, 777]) {
          const q = loneTurn(at, t);
          const mesh = new THREE.Mesh(loneShape(kind), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
          mesh.quaternion.copy(q);
          mesh.updateMatrixWorld(true);
          for (const dir of DIRS) {
            const f = faceRadius(kind, at, t, dir);
            expect(f, `${kind} ${dir}`).toBeGreaterThan(0.2);
            expect(f, `${kind} ${dir}`).toBeLessThanOrEqual(1 + 1e-6);
            // (the turned mesh, met from outside along the way in: the same face)
            const d = new THREE.Vector3(...dir).normalize();
            const hit = new THREE.Raycaster(d.clone().multiplyScalar(3), d.clone().negate()).intersectObject(mesh, false)[0];
            expect(3 - hit.distance, `${kind} ${dir} at ${t}`).toBeCloseTo(f, 5);
          }
        }
      }
    }
  });

  it('reads the same face as a raycast against every triangle, any way at all: the poles and the seam too', () => {
    // (faceRadius tests only the triangles filed by the way it looks: none may be missed)
    const at = [0, 0, 0];
    const q = loneTurn(at, 0).invert();
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (const kind of LONE_SHAPES) {
      const mesh = new THREE.Mesh(loneShape(kind), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const ways = [[0, 1, 0], [0, -1, 0], [-1, 0, 1e-9], [-1, 0, -1e-9], [-1, 1e-3, 0]];
      while (ways.length < 2000) ways.push([rand(), rand(), rand()]);
      for (const w of ways) {
        // (the way in the shape's own frame, turned back into the map's for faceRadius)
        const own = new THREE.Vector3(...w).normalize();
        const map = own.clone().applyQuaternion(q.clone().invert());
        const hit = new THREE.Raycaster(own.clone().multiplyScalar(2), own.clone().negate(), 0, 2).intersectObject(mesh, false)[0];
        expect(faceRadius(kind, at, 0, map.toArray()), `${kind} ${w}`).toBeCloseTo(2 - hit.distance, 6);
      }
    }
  });

  it('takes the face at its most over the next minute, one look a second', () => {
    expect(FACE_AHEAD / (FACE_STEPS - 1)).toBe(1);
    for (const kind of LONE_SHAPES) {
      for (const dir of DIRS) {
        const soon = faceSoon(kind, AT[0], 100, dir);
        for (let k = 0; k <= FACE_AHEAD; k++) expect(soon).toBeGreaterThanOrEqual(faceRadius(kind, AT[0], 100 + k, dir));
        expect(soon).toBe(Math.max(...Array.from({ length: FACE_STEPS }, (_, k) => faceRadius(kind, AT[0], 100 + k, dir))));
      }
    }
  });
});

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TRACED, shadeAt } from '../../lib/three/light/traced';
import { STAR_FAR, traceOf, writeTrace } from './eclipse';
import { sunAngle } from './hullShadow';

const solids = [
  { id: 'planet', at: [0, 0, 0], r: 40, planet: true },
  { id: 'moon-0', at: [300, 0, 0], r: 6 },
  { id: 'station', at: [0, 80, 0], r: 12 },
];

describe('the galaxy’s worlds for the trace', () => {
  it('puts the sun far along its way at the angle the sky draws it, and the worlds nearest the ship first', () => {
    const t = traceOf({ solids, parent: { at: [-2000, 0, 0], r: 300 }, sunDir: [0, 0, 2], sunSize: 1, ship: [0, 0, -100], most: 3 });
    expect(t.star.at).toEqual([0, 0, -100 + STAR_FAR]);
    expect(Math.atan(t.star.r / STAR_FAR)).toBeCloseTo(sunAngle(1), 9);
    expect(t.casters.map((c) => c.r)).toEqual([40, 6, 300]); // (no station: a world only)
    expect(traceOf({ solids, sunDir: [0, 0, 1], ship: [0, 0, 0], most: 1 }).casters).toHaveLength(1);
  });

  it('darkens a point behind the planet and leaves one beside it lit, as the trace works it', () => {
    const sun = [0, 0, 1];
    const behind = [0, 0, -100];
    const beside = [0, 200, -100];
    const shade = (p) => {
      const t = traceOf({ solids, sunDir: sun, ship: p, most: 2 });
      return shadeAt(p, t.star, t.casters.map((c) => ({ ...c, air: null, ring: 0 })))[0];
    };
    expect(shade(behind)).toBeCloseTo(0, 6);
    expect(shade(beside)).toBeCloseTo(1, 6);
  });

  it('writes the uniforms in the camera’s view: shadows on, reflections off, the unused slots empty', () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0, 50);
    camera.updateMatrixWorld();
    const t = traceOf({ solids, sunDir: [0, 1, 0], ship: [0, 0, 0], most: 1 });
    writeTrace(TRACED, t, camera, [0, 1, 0]);
    expect(TRACED.uSlTrace.value.toArray()).toEqual([1, 0]);
    expect(TRACED.uSlWorld.value[0].toArray()).toEqual([0, 0, -50, 40]);
    expect(TRACED.uSlWorld.value[1].w).toBe(0);
    expect(TRACED.uSlStar.value.w).toBeCloseTo(t.star.r, 6);
    expect(TRACED.uSlKeyDir.value.y).toBeCloseTo(1, 9);
  });
});

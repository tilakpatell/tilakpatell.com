import { describe, expect, it } from 'vitest';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { livery } from './livery';

const carriage = { x0: -4.4, repeat: 18.4, first: 1, pitch: 1.9375, floor: 1.05, sill: 2.05, head: 3.05 };

describe('the train’s livery', () => {
  it('paints a carriage’s colour, roughness and relief in nodes', () => {
    const m = livery(new MeshStandardNodeMaterial(), { kind: 'carriage', rail: -0.89, carriage });
    expect(m.colorNode).toBeTruthy();
    expect(m.roughnessNode).toBeTruthy();
    expect(m.normalNode).toBeTruthy();
    expect(m.userData.livery).toBe('carriage');
  });
  it('gives the black only its soot, no relief', () => {
    const m = livery(new MeshStandardNodeMaterial(), { kind: 'soot', rail: -0.89 });
    expect(m.colorNode).toBeTruthy();
    expect(m.normalNode).toBeFalsy();
  });
});

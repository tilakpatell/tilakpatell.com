import { describe, expect, it } from 'vitest';
import { createCliff } from './water';

function cave() {
  const rocks = [];
  const kit = {
    paint: () => 'rock',
    glow: () => 'flame',
    cyl() {},
    add(material, geometry) {
      if (material === 'rock') rocks.push(geometry);
      else geometry.dispose();
    },
  };
  const cliff = createCliff({ kit, tier: 'low' });
  const ivy = cliff.group.children.find((mesh) => mesh.isInstancedMesh);
  return {
    rocks, ivy,
    dispose() {
      for (const geometry of rocks) geometry.dispose();
      cliff.dispose();
    },
  };
}

describe('the Black Lake cave', () => {
  it('keeps its ivy in place when the crossing is replayed', () => {
    const first = cave();
    const replay = cave();
    expect(replay.ivy.instanceMatrix.array).toEqual(first.ivy.instanceMatrix.array);
    expect(replay.ivy.geometry.attributes.aIvy.array).toEqual(first.ivy.geometry.attributes.aIvy.array);
    first.dispose();
    replay.dispose();
  });

  it('blends light across the weathered faces of a boulder', () => {
    const { rocks, dispose } = cave();
    const normals = rocks[0].attributes.normal;
    let smoothFaces = 0;
    for (let i = 0; i < normals.count; i += 3) {
      const difference = Math.hypot(normals.getX(i) - normals.getX(i + 1), normals.getY(i) - normals.getY(i + 1), normals.getZ(i) - normals.getZ(i + 1));
      if (difference > 0.01) smoothFaces++;
    }
    expect(smoothFaces).toBeGreaterThan(normals.count / 6);
    dispose();
  });
});

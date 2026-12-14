import { expect, it } from 'vitest';
import { ShaderLib } from 'three';
import { grassRadius, tuftGrass } from './tuftGrass';

const world = { round: {}, seed: 81, palette: { low: '#523d21', high: '#7b9642', accent: '#537621' } };

it('advects wind past rooted blades without moving instances or recompiling', () => {
  const grass = tuftGrass({ ...world, seed: undefined }, 'high', false, () => 0);
  const material = grass.mesh.material;
  const shader = { ...ShaderLib.lambert, uniforms: {} };
  material.onBeforeCompile(shader);
  expect(shader.vertexShader).toContain('max(position.y, 0.)');
  expect(shader.vertexShader).toContain('instanceMatrix[3].xz');
  const wind = shader.uniforms.uTuftWind.value;
  const version = grass.mesh.instanceMatrix.version;
  grass.setWind(3, 0);
  const calm = wind.clone();
  grass.setWind(4, 1);
  expect(wind.x).toBeGreaterThan(calm.x);
  expect(wind.y).toBeGreaterThan(calm.y);
  expect(Math.hypot(wind.z, wind.w)).toBeCloseTo(1);
  expect(grass.mesh.instanceMatrix.version).toBe(version);
  grass.setWind(NaN, NaN);
  expect(wind.toArray().every(Number.isFinite)).toBe(true);
  grass.dispose();
});

it('keeps the grass radius and instance capacity within the device budget', () => {
  expect(grassRadius('low')).toBe(0);
  for (const [tier, touch, radius, blades] of [['mid', false, 20, 40], ['high', false, 30, 128], ['ultra', false, 36, 160], ['ultra', true, 20, 40]]) {
    const grass = tuftGrass(world, tier, touch, () => 0);
    expect(grassRadius(tier, touch)).toBe(radius);
    const row = { rows: new Float32Array([0, 0, 0, 0, 1, 90]) };
    for (const d of [1, radius - 2, radius, radius + 1]) grass.add(row, 0, d);
    grass.finish();
    expect(grass.mesh.count).toBe(2);
    const distant = touch || tier === 'mid' ? 0 : 3;
    expect(grass.farMesh?.count ?? 0).toBe(distant);
    expect(grass.triangles()).toBe(2 * blades * 3 + distant * blades / 8);
    expect(grass.mesh.instanceMatrix.array[16 + 5]).toBeLessThan(.2);
    expect(grass.mesh.instanceMatrix.count).toBeLessThanOrEqual(676);
    grass.dispose();
  }
});

it('keeps curved blades on every visit, with shaded roots and lighter wind-bent tips', () => {
  const patches = [81, 81, 91].map(seed => tuftGrass({ ...world, seed }, 'high', false, () => 0));
  const [a, b, c] = patches.map(p => p.mesh.geometry.attributes);
  expect(a.position.array).toEqual(b.position.array);
  expect(a.position.array).not.toEqual(c.position.array);
  expect(a.color.array).toEqual(b.color.array);
  for (let i = 0; i < a.position.count; i += 5) {
    const y = k => a.position.getY(i + k);
    expect(y(0)).toBeLessThan(0);
    expect(y(2)).toBeGreaterThan(0);
    expect(y(4)).toBeGreaterThan(y(2));
    expect(a.color.getY(i + 4)).toBeGreaterThan(a.color.getY(i));
  }
  for (const p of patches) p.dispose();
});

it('trades each bunch for a single wider blade from the same seed and fades both levels', () => {
  const grass = tuftGrass(world, 'high', false, () => 0);
  const { mesh, farMesh } = grass;
  expect(farMesh.material).toBe(mesh.material);
  expect(farMesh.material.transparent).toBe(false);
  expect(farMesh.geometry.index.count / 3).toBe(16);
  for (let i = 0; i < 16; i++) {
    const tip = (8 * i + i % 8) * 5 + 4;
    for (const attr of ['position', 'color']) {
      const close = mesh.geometry.attributes[attr].array;
      const far = farMesh.geometry.attributes[attr].array;
      expect(far.slice(i * 9 + 6, i * 9 + 9)).toEqual(close.slice(tip * 3, tip * 3 + 3));
    }
  }
  const row = { rows: new Float32Array([7, 1, 2, .35, 1, 90]) };
  for (const distance of [21, 25.5, 30, 60, 85.5, 90]) grass.add(row, 0, distance);
  grass.finish();
  expect(mesh.count).toBe(2);
  expect(farMesh.count).toBe(4);
  expect(mesh.instanceMatrix.array[16 + 5]).toBeCloseTo(.5);
  expect(farMesh.instanceMatrix.array[5]).toBeCloseTo(Math.sqrt(.5));
  expect(farMesh.instanceMatrix.array[16 + 5]).toBe(1);
  expect(farMesh.instanceMatrix.array[48 + 5]).toBeCloseTo(.5);
  grass.finish();
  expect(farMesh.visible).toBe(false);
  expect(grass.triangles()).toBe(0);
  grass.dispose();
});

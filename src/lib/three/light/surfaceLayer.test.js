import { expect, it } from 'vitest';
import { MeshStandardMaterial } from 'three';
import { surfaceLayer } from './surfaceLayer';

it('applies colour layers in order and keeps live keys on the preceding material', () => {
  const m = new MeshStandardMaterial();
  m.customProgramCacheKey = function () { return this.name; };
  surfaceLayer(m, 'paint', (s) => s.order.push('paint'));
  surfaceLayer(m, 'mirror', (s) => s.order.push('mirror'));
  const s = { order: [] };
  m.onBeforeCompile(s);
  expect(s.order).toEqual(['paint', 'mirror']);
  m.name = 'cool';
  expect(m.customProgramCacheKey()).toBe('cool|paint|mirror');
  expect(m.userData.maskSafe).toBe(true);
});

it('keeps a custom vertex hook out of the depth prepass and in the program key', () => {
  const m = new MeshStandardMaterial();
  m.onBeforeCompile = (s) => { s.warped = true; };
  const before = m.customProgramCacheKey();
  surfaceLayer(m, 'paint', (s) => { s.coated = s.warped; });
  const s = {};
  m.onBeforeCompile(s);
  expect(s.coated).toBe(true);
  expect(m.customProgramCacheKey()).toBe(before + '|paint');
  expect(m.userData.maskSafe).toBeUndefined();
});

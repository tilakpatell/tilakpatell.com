import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildHold, cameras } from './index';

// Built once, as the bake builds it: no document, so no maps and no sprites.
let hold;
beforeAll(async () => {
  hold = await buildHold({ bake: true });
});
const meshes = () => hold.scene.children.filter((o) => o.isMesh);

describe('the main hold, built', () => {
  it('has a vertex for every byte of its baked lighting, so the shade lands where it was made', () => {
    const vertices = meshes().reduce((n, o) => n + o.geometry.attributes.position.count, 0);
    expect(vertices).toBe(statSync(fileURLToPath(new URL('../../../../public/falcon/hold/ambient.bin', import.meta.url))).size);
  });

  it('is one mesh a finish', () => {
    const list = meshes();
    expect(list).toHaveLength(31);
    expect(new Set(list.map((o) => o.material)).size).toBe(31);
  });

  it('fits a room 7.8 m square under a 2.9 m ceiling, with the long passage running forward out of it', () => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const o of meshes()) {
      o.geometry.computeBoundingBox();
      o.geometry.boundingBox.min.toArray().forEach((v, i) => (lo[i] = Math.min(lo[i], v)));
      o.geometry.boundingBox.max.toArray().forEach((v, i) => (hi[i] = Math.max(hi[i], v)));
    }
    expect(hi[1]).toBeLessThan(3);
    expect(lo[1]).toBeGreaterThan(-1); // (the passages’ lining dips under the deck)
    expect(hi[2]).toBeLessThan(6); // (the aft stub)
    expect(lo[2]).toBeLessThan(-9); // (the passage to the cockpit)
  });

  it('is lit by its sky and ten lamps, and counts seven kinds of lens for the instrument lights', () => {
    expect(hold.lights).toHaveLength(11);
    expect(hold.lights.filter((l) => l.isPointLight)).toHaveLength(10);
    expect(hold.emissives).toHaveLength(7);
    for (const l of hold.lights.filter((x) => x.isPointLight)) expect(l.position.y).toBeGreaterThan(1.4);
  });

  it('stands each camera at head height inside the room or its passage', () => {
    expect(hold.cameras).toBe(cameras);
    expect(cameras.map((c) => c.name)).toEqual(['Main hold', 'Dejarik table', 'Corridor']);
    for (const c of cameras) {
      expect(c.position[1]).toBeGreaterThan(1.2);
      expect(c.position[1]).toBeLessThan(1.4);
      expect(Math.abs(c.position[0])).toBeLessThan(3.7);
    }
  });
});

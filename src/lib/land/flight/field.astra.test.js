// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { planetField } from './field';
import { PLANETS, planetSpecOf } from './fixtures/expanse.js';
import { worldOf } from '../../space/world';
import { RELIEF_BOUND, reliefCharacter } from '../../../astra/relief.js';
import { seeded } from '../../seeded.js';

// field.test.js's ground check for the Expanse's planets, restated for Astra's worlds: the ground is Astra's own
// height (./hosted.js, astra/terrain.js's terrainHeight), so the bound is Astra's own and not the site's
// generator's −200…1200 m.
//
// What terrainHeight guarantees. Its base is `H·max(−1, min(1.1, h))` radii, with H = min(0.024, c / radiusKm) and
// c 6 km on rock and ice, 8.5 km on a wet world, 10 km on a dry one: from −c to 1.1·c km on a world over c / 0.024
// across (a wet world's sea is its datum, so it is never under 0). Over the base stands relief.js's detail, "no
// detail higher than RELIEF_BOUND times its 6 km amplitude", and the amplitude is at most what reliefCharacter gives
// the kind at the top of a mountain in its roughest province.
const CAP = { 0: 6, 1: 8.5, 2: 10, 6: 6 }; // km
function boundsOf({ k, radiusKm }) {
  const base = Math.min(0.024, CAP[k] / radiusKm) * radiusKm * 1000;
  const detail = RELIEF_BOUND * reliefCharacter(k, 1, 1, 1).amp;
  return [(k === 1 ? 0 : -base) - detail, 1.1 * base + detail];
}

// the four Expanse types whose planets' ground moved past the old bound, by the ids field.test.js reads them at, and
// then a world of each kind of ground Astra makes, the first of each in sector (1, 0), with air and without
const OLD = ['desert', 'forest', 'lava', 'ocean'].map((t) => [`expanse ${t}`, PLANETS.find((p) => p.type === t && p.id.startsWith('e:')).id]);
const KINDS = new Map();
for (let i = 0; i < 60; i++) for (let p = 0; p < 8; p++) {
  const id = `e:1,0:${i}:${p}`;
  // (the planets Astra's system holds, never one an index wraps onto)
  if (worldOf(id)?.id.split(':')[3] !== String(p)) continue;
  const s = planetSpecOf(id);
  const name = `Astra’s ${s.type}${s.astra.air ? '' : ', airless'}`;
  if (!s.soft && !KINDS.has(name)) KINDS.set(name, id);
}

describe('planetField', () => {
  it('reads every kind of ground Astra makes', () => {
    expect([...new Set([...KINDS.values()].map((id) => planetSpecOf(id).type))].sort()).toEqual(['desert', 'forest', 'ice', 'lava', 'rock']);
    expect(new Set([...KINDS.values()].map((id) => planetSpecOf(id).hosted.k))).toEqual(new Set([0, 1, 2, 6]));
  });

  // 2,000 points over 40 km, each with a neighbour 4 m off; the ship at its slowest clears 60 m in 4 m
  it.each([...OLD, ...KINDS])('%s: finite, within Astra’s own bounds for its kind, never more than 60 m in 4 m', (name, id) => {
    const spec = planetSpecOf(id);
    expect(spec.hosted, id).toBeTruthy();
    const g = planetField(spec);
    const [least, most] = boundsOf(spec.hosted);
    const rnd = seeded(7);
    const nearPoi = (x, z) => [...spec.pois, ...spec.pits.map((p) => ({ ...p, edge: 0 }))].some((q) => Math.hypot(x - q.at[0], z - q.at[1]) < q.r + (q.edge ?? 0) + 8);
    for (let i = 0; i < 2000; i++) {
      const x = (rnd() * 2 - 1) * 20000, z = (rnd() * 2 - 1) * 20000;
      const h = g.heightAt(x, z);
      expect(Number.isFinite(h)).toBe(true);
      expect(h, `${id} at ${x}, ${z}`).toBeGreaterThanOrEqual(least);
      expect(h, `${id} at ${x}, ${z}`).toBeLessThanOrEqual(most);
      if (nearPoi(x, z)) continue;
      const a = rnd() * Math.PI * 2;
      expect(Math.abs(g.heightAt(x + Math.cos(a) * 4, z + Math.sin(a) * 4) - h), `${id} at ${x}, ${z}`).toBeLessThanOrEqual(60);
    }
  });
});

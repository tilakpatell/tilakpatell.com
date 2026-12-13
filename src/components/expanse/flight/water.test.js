import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createWater } from './water';
import { planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { lookupOf, randomSystems } from '../../../lib/land/flight/fixtures/generated';
import { planetSpecOf as rosterSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';

// (Scarif's sea as main drew it before a generated sea had one of its own)
const SCARIF = { color: '#247681', opacity: 0.86, roughness: 0.12, transparent: true };
const look = (spec) => {
  const scene = new THREE.Scene();
  const w = createWater(scene, spec);
  const m = w.mesh.material;
  const out = { color: `#${m.color.getHexString()}`, roughness: m.roughness, opacity: m.opacity, transparent: m.transparent };
  w.dispose?.();
  return out;
};
const rows = randomSystems(300, 9).flat();
const lookup = lookupOf(rows);
const generated = rows.filter((r) => r.type === 'ocean').slice(0, 12).map((r) => planetSpecOf(r.id, { expanse: lookup }));

describe('the planet flight’s water', () => {
  it('keeps the fifty’s seas as they were: Scarif’s, its material pinned', () => {
    // (Scarif, one of the fifty: no sea of its own, so the site's colour, roughness and clarity)
    expect(look(rosterSpecOf('scarif'))).toEqual(SCARIF);
  });

  it('wears a generated ocean’s own sea: its shallows, its glint by its chop, its clarity', () => {
    expect(generated.length).toBe(12);
    const seen = new Set();
    for (const spec of generated) {
      const w = spec.water;
      expect(w.shallow, spec.id).toMatch(/^#[0-9a-f]{6}$/);
      const m = look(spec);
      expect(m.roughness).toBe(w.rough);
      expect(m.opacity).toBe(w.clear);
      expect(m.color).toBe(`#${new THREE.Color(w.shallow).lerp(new THREE.Color(spec.palette.accent), 0.15).getHexString()}`);
      seen.add(`${m.color} ${m.roughness} ${m.opacity}`);
    }
    // (twelve oceans, twelve seas)
    expect(seen.size).toBe(12);
  });

  it('never lets lava or a swamp take a sea’s clarity or glint', () => {
    const spec = generated[0];
    for (const kind of ['lava', 'swamp']) {
      const plain = look({ ...spec, water: { kind, level: 0 } });
      expect(look({ ...spec, water: { kind, level: 0, shallow: '#00ff00', rough: 0.3, clear: 0.78 } })).toEqual(plain);
    }
  });
});

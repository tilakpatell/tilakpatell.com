import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_MODELS, CITY_RINGS, cityModelsOf, cityShipsOf } from './cityModels.js';
import { SOLID } from './leafMesh.js';
import { WORLDS } from './planetTables.js';

describe('a city world’s buildings as models', () => {
  it('names only worlds the site has, city kinds, known rings, and files that are there', () => {
    for (const [id, kinds] of Object.entries(CITY_MODELS)) {
      const w = WORLDS.find((x) => x.id === id);
      expect(w, id).toBeTruthy();
      const named = new Set(w.clutter.flatMap((c) => c.kinds ?? [c.kind]));
      for (const [kind, rings] of Object.entries(kinds)) {
        expect(SOLID[kind], kind).toBeTruthy();
        expect(named.has(kind), `${id} scatters ${kind}`).toBe(true);
        // (every kind reaches the haze as a model: no code-built shape is left on the horizon)
        expect(rings.far, `${kind} has a far cut`).toBeTruthy();
        for (const [ring, m] of Object.entries(rings)) {
          expect(CITY_RINGS, ring).toContain(ring);
          for (const url of [m.url, m.hq && `/${m.hq}`].filter(Boolean)) expect(existsSync(`public${url}`), url).toBe(true);
        }
      }
    }
  });

  it('keeps the owner’s film-made tower the nearest towers’ on Coruscant, and is null for a world with none', () => {
    expect(cityModelsOf('coruscant').tower.near).toBeUndefined();
    expect(WORLDS.find((x) => x.id === 'coruscant').hero.url).toMatch(/corutower\.glb$/);
    expect(cityModelsOf('tatooine')).toBeNull();
  });

  it('names the vehicle Coruscant’s nearest traffic is drawn as, both cuts there', () => {
    const cab = cityShipsOf('coruscant');
    for (const ring of ['near', 'lo']) expect(existsSync(`public${cab[ring].url}`), cab[ring].url).toBe(true);
    expect(cityShipsOf('tatooine')).toBeNull();
  });
});

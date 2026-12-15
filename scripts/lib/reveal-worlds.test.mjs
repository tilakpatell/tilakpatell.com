import { createContext, runInContext, runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { WORLDS, worldAt } from '../../src/components/worlds/worlds.js';
import { SURFACES } from '../../src/components/galaxy/surface/sites/index.js';
import { MOONS } from '../../src/components/universe/universes.js';
import { CHAPTERS } from '../../src/components/middleearth/chapters.js';
import { HIDDEN } from '../../src/components/middleearth/hidden.js';
import { HEAVY } from './perf-routes.mjs';
import { WORLD_JOURNEYS } from './reveal-worlds.mjs';

const paths = Object.values(WORLD_JOURNEYS).map(({ route }) => route.split('?')[0]);

describe('the worlds in reveal-check', () => {
  it('opens every world from the map, with no duplicate or unknown address', () => {
    // The flight through the galaxy itself has its own journey in reveal-check.
    const worlds = WORLDS.filter(({ to }) => to !== '/galaxy');
    for (const { to } of worlds) {
      const flight = HEAVY.find((h) => h.journey === 'fly' && worldAt(h.route)?.to === to);
      expect(paths).toContain(flight?.route ?? to);
    }
    for (const path of paths) expect(worldAt(path), path).toBeTruthy();
    expect(new Set(paths).size).toBe(paths.length);
    for (const to of ['/middle-earth/map', '/middle-earth/study', '/c-137/citadel']) expect(paths).toContain(to);
    for (const { to } of MOONS) expect(paths).toContain(to);
    for (const { id } of [...CHAPTERS, ...HIDDEN]) expect(paths).toContain('/middle-earth/' + id);
  });

  it('visits precisely the galaxy’s open surfaces, including those outside the nightly run', () => {
    expect(paths.filter((p) => p.startsWith('/galaxy/'))).toEqual(SURFACES.map((id) => '/galaxy/' + id + '/surface'));
  });

  it('can run each first-frame check in the page alone, and rejects an empty page', () => {
    const document = { querySelector: () => null };
    const page = createContext({ document, localStorage: { getItem: () => 'high' } });
    for (const [name, { drawn }] of Object.entries(WORLD_JOURNEYS)) {
      expect(runInContext(`(${drawn})()`, page), name).toBe(false);
    }
  });

  it('does not take a surface’s initial landing state alone for a rendered frame', () => {
    const drawn = WORLD_JOURNEYS.yavin.drawn;
    const document = { querySelector: (q) => q === '.surface-page' ? { dataset: { phase: 'landing' } } : null };
    expect(runInNewContext(`(${drawn})()`, { document, localStorage: { getItem: () => 'high' } })).toBe(false);
  });
});

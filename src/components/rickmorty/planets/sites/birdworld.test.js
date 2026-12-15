import { describe, expect, it } from 'vitest';
import { SITE as site } from './birdworld';
import { CARRIED, QUESTS_KEY, carriedTasks } from '../saves';
import { PLANET_SITES, planetSite } from '..';
import { EPISODES } from '../../adventure/episodes';
import { feed, fresh } from '../../adventure/story';
import { DONE, saved } from '../../world/saved';
import { DIAL, pageOf } from '../../world/dimensions/destinations';
import { MOONS } from '../../../universe/universes';
import { SCANS } from '../../../../lib/three/scans';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get: (k, d) => (m.has(k) ? m.get(k) : d), set: (k, v) => m.set(k, v) };
};
// the sector episode's part for Bird World, and the story at it with nothing yet got
const sector = EPISODES.findIndex((e) => e.id === 'sector');
const part = EPISODES[sector].steps[0].steps.findIndex((s) => s.id === 'birdworld');
const at = { ...fresh(), episode: sector, step: 0, got: [] };
// what the adventure's store reads as done (useAdventure.js): C-137's tasks, and those a planet's site took over
const gotBirdWorld = (c137Done, rmQuests) => feed(at, { type: 'none' }, { known: { tasks: [...saved(memory({ [DONE]: c137Done })).addDone(c137Done), ...carriedTasks(rmQuests)], citadel: [] } }).state.got.includes(part);

describe('Bird World, a whole world', () => {
  it('is atlas entry 23: a sunset sky with one large low sun and its pale banded moon, still tannin water, its own scans', () => {
    expect(site.sky.suns).toHaveLength(1);
    expect(site.sky.suns[0].el).toBeLessThan(0.1);
    expect(site.sky.bodies).toHaveLength(1);
    expect(site.sky.bodies[0].size / site.sky.suns[0].size).toBeCloseTo(2, 0);
    expect(site.water).toMatchObject({ kind: 'swamp', color: '#ab8a39' });
    for (const role of [site.ground.detail, site.ground.splat.macro[0]]) expect(SCANS[role], role).toBeTruthy();
  });

  it('stands Birdperson’s house among giant trees, and is made whole as the map names it', () => {
    expect(site.places.find((p) => p.id === 'home').things.some((t) => t.kind === 'birdperson-house')).toBe(true);
    expect(site.things.filter((t) => t.kind === 'tree' && t.scale >= 20).length).toBeGreaterThanOrEqual(6);
    expect(PLANET_SITES.birdworld).toBe(site);
    expect(planetSite('birdworld').name).toBe('Bird World');
    expect(MOONS.find((m) => m.id === 'birdworld').big).toBe(true);
  });

  it('carries C-137’s task over as its quest, by the same id, and the gun’s dial goes to its page', () => {
    expect(CARRIED.birdworld).toEqual(['birdworld']);
    const q = site.quests.find((x) => x.id === 'birdworld');
    expect(q.steps).toEqual([expect.objectContaining({ type: 'collect', item: 'crystal', n: 5 })]);
    expect(q.steps[0].spots).toHaveLength(5);
    expect(DIAL.find((d) => d.id === 'birdworld').to).toBe('/c-137/birdworld');
    expect(pageOf('birdworld')).toBe('/c-137/birdworld');
  });

  it('keeps the adventure’s step done from an old save, a new one, or both, and not done from neither', () => {
    expect(part).toBeGreaterThanOrEqual(0);
    // (an old save: the crystals picked up in C-137's cel place, tp-c137-done)
    expect(gotBirdWorld(['cable', 'birdworld'], {})).toBe(true);
    // (and kept there when C-137 next saves, though no longer C-137's to count)
    expect(saved(memory({ [DONE]: ['cable', 'birdworld'] })).addDone(['cable'], 'butter')).toContain('birdworld');
    // (a new one: the quest finished on the surface, tp-rm-quests)
    expect(QUESTS_KEY).toBe('tp-rm-quests');
    expect(gotBirdWorld(['cable'], { birdworld: ['birdworld'] })).toBe(true);
    expect(gotBirdWorld(['cable', 'birdworld'], { birdworld: ['birdworld'] })).toBe(true);
    expect(gotBirdWorld(['cable'], { birdworld: [] })).toBe(false);
    expect(gotBirdWorld([], { gazorpazorp: ['birdworld'] })).toBe(false);
  });
});

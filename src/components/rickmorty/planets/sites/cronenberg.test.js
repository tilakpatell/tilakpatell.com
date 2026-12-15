import { describe, expect, it } from 'vitest';
import { SITE as site } from './cronenberg';
import { CARRIED, carriedTasks } from '../saves';
import { PLANET_SITES, QUEST_ACHIEVE, planetAchievements, planetSite } from '..';
import { RM_MODELS } from '../catalog';
import { ACHIEVEMENTS } from '../../../Achievements';
import { DONE, saved } from '../../world/saved';
import { TASKS } from '../../world/rules';
import { destinationById, isBigPlanet } from '../../world/dimensions/destinations';
import { MESHY } from '../../portal/meshyCast';
import { MOONS } from '../../../universe/universes';
import { SCANS } from '../../../../lib/three/scans';
import { standable } from '../../../galaxy/surface/sites/validity';
import { AIR } from '../../air';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get: (k, d) => (m.has(k) ? m.get(k) : d), set: (k, v) => m.set(k, v) };
};
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

describe('Earth C-137, a whole world', () => {
  it('is atlas entry 01: a pale cyan midday sky deeper overhead, one high sun, fair cumulus over a quarter of it, no water', () => {
    expect(site.sky.suns).toHaveLength(1);
    expect(site.sky.suns[0].el).toBeGreaterThan(0.8);
    expect(site.sky.bodies ?? []).toHaveLength(0);
    // (blue over green over red, at the horizon and overhead, and paler at the horizon)
    for (const c of [site.sky.zenith, site.sky.horizon]) {
      const [r, g, b] = hex(c);
      expect(b, c).toBeGreaterThan(g);
      expect(g, c).toBeGreaterThan(r);
    }
    expect(hex(site.sky.horizon)[0]).toBeGreaterThan(hex(site.sky.zenith)[0]);
    expect(site.sky.clouds.cover).toBeGreaterThanOrEqual(0.2);
    expect(site.sky.clouds.cover).toBeLessThanOrEqual(0.3);
    expect(site.water).toBeUndefined();
    expect(SCANS[site.ground.detail], site.ground.detail).toBeTruthy();
    // (and the forecast's own clear sky starts from the same cover: ../../air.js)
    expect(AIR.cronenberg.clear).toBeCloseTo(site.sky.clouds.cover, 1);
  });

  it('is flat ground with a paved street, drives to every lot, and nothing built in the road', () => {
    const relief = site.ground.layers.filter((l) => l.type !== 'mountains').reduce((s, l) => s + (l.height ?? 0), 0);
    expect(relief).toBeLessThan(6);
    const street = site.paving[0];
    expect(street.w).toBeGreaterThanOrEqual(8);
    expect(site.ground.palette.road).toBeTruthy();
    const houses = site.things.filter((t) => t.kind === 'brokenhouse');
    expect(houses.length).toBeGreaterThanOrEqual(8);
    expect(site.paving.length).toBeGreaterThanOrEqual(houses.length + 3);
    // (every house, tree and person stands back from the street's lane)
    const z = street.a[1];
    const trees = site.scatter.flatMap((row) => row.items);
    expect(trees).toHaveLength(16);
    for (const t of [...site.things, ...trees]) expect(Math.abs(t.at[1] - z), `${t.kind ?? 'tree'} at ${t.at}`).toBeGreaterThan(street.w / 2 + 2);
    const made = planetSite('cronenberg');
    for (const t of made.things) expect(standable(made, t.at), `${t.kind} at ${t.at}`).toBe(true);
  });

  it('is made of what the site already has: the Smiths’ house and car, the broken houses, the cast’s own people', () => {
    expect(site.places.find((p) => p.id === 'home').things.some((t) => t.kind === 'cronhouse')).toBe(true);
    expect(site.places.find((p) => p.id === 'wreck').things.some((t) => t.kind === 'croncar')).toBe(true);
    for (const a of site.life) {
      const row = RM_MODELS[a.kind];
      expect(row, a.kind).toBeTruthy();
      // (a person is the cast's, at the cast's own height)
      if (row.rigged) expect(row.tall, a.kind).toBe(MESHY[a.kind].h);
    }
    expect(site.life.filter((a) => a.named).map((a) => a.id).sort()).toEqual(['cbeth', 'cjerry', 'csummer']);
    // (the neighbours are the cast's one Cronenberg at its three sizes)
    const sizes = site.life.filter((a) => a.kind === 'cronenberg').map((a) => +((a.scale ?? 1) * RM_MODELS.cronenberg.tall).toFixed(1));
    expect(sizes.sort()).toEqual([MESHY.blob.h, MESHY.cronenberg.h, MESHY.bigcronenberg.h].map((h) => +h.toFixed(1)).sort());
    expect(PLANET_SITES.cronenberg).toBe(site);
  });

  it('is named Earth C-137 on the map, under its old id, and is a whole world there', () => {
    const moon = MOONS.find((m) => m.id === 'cronenberg');
    expect(moon).toMatchObject({ label: 'Earth C-137', place: 'Earth C-137', big: true, to: '/c-137/cronenberg' });
    expect(planetSite('cronenberg').name).toBe('Earth C-137');
    expect(isBigPlanet('cronenberg')).toBe(true);
    expect(destinationById('cronenberg').name).toBe('Earth C-137');
  });

  it('carries C-137’s task over as its quest, by the same id: take the shovel, then talk to Beth', () => {
    expect(CARRIED.cronenberg).toEqual(['cronenberg']);
    const q = site.quests.find((x) => x.id === 'cronenberg');
    expect(q.steps.map((s) => s.type)).toEqual(['collect', 'talk']);
    expect(q.steps[0]).toMatchObject({ item: 'shovel', n: 1 });
    expect(q.steps[1].actor).toBe('cbeth');
    expect(site.life.find((a) => a.id === 'cbeth')).toMatchObject({ kind: 'beth', quest: 'cronenberg' });
    // (the old place's task is retired from C-137's list, and the adventure reads it done from either save)
    expect(TASKS.some((t) => t.id === 'cronenberg')).toBe(false);
    expect(carriedTasks({ cronenberg: ['cronenberg'] })).toContain('cronenberg');
    expect(carriedTasks({ cronenberg: [] })).not.toContain('cronenberg');
    expect(saved(memory({ [DONE]: ['cable', 'cronenberg'] })).addDone(['cable'], 'butter')).toContain('cronenberg');
  });

  it('pays the old place’s achievement as the quest is done', () => {
    expect(QUEST_ACHIEVE.cronenberg).toEqual({ cronenberg: 'cronenberg' });
    expect(ACHIEVEMENTS.cronenberg).toBeTruthy();
    expect(planetAchievements('cronenberg', [], ['cronenberg'])).toEqual(['cronenberg']);
    expect(planetAchievements('cronenberg', ['home'], [])).toEqual([]);
    expect(planetAchievements('gazorpazorp', ['gate'], ['cronenberg'])).toEqual(['gazorp']);
  });
});

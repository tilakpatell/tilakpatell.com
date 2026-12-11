import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STEP_TYPES, spawnProblems, standable } from '../../../galaxy/shared/surface';
import { planetMission, planetSite } from '..';
import { PROPS } from '../props';
import { RM_RIDES } from '../rides';
import { RM_MODELS } from '../catalog';
import { LINES } from '../lines';

const site = planetSite('gazorpazorp');
// (the site's reach is the engine's REACH: planets.test.js holds every planet to it)
const within = (at) => Math.hypot(at[0] - site.land.at[0], at[1] - site.land.at[1]) < site.reach - 40;
const ok = (at) => standable(site, at) && within(at);

describe('Gazorpazorp, finished', () => {
  it('has five places to find, every one on dry ground in reach, the gate among them', () => {
    expect(site.places.map((p) => p.id).sort()).toEqual(['gate', 'glass', 'mesa', 'pit', 'sledrun'].sort());
    for (const p of site.places) {
      expect(ok(p.at), p.id).toBe(true);
      expect(p.name && p.about, p.id).toBeTruthy();
    }
    expect(spawnProblems(site)).toEqual([]);
  });

  it('stands the city’s walls and towers either side of the gate, and the men’s pit, from the planets’ kit', () => {
    const gate = site.things_all.filter((t) => t.place === 'gate').map((t) => t.kind);
    expect(gate).toContain('womenswall');
    expect(gate).toContain('womenstower');
    expect(site.things_all.some((t) => t.place === 'pit' && t.kind === 'fightpit')).toBe(true);
    expect(site.things_all.filter((t) => t.place === 'pit' && t.kind === 'pit-boulder')).toHaveLength(10);
    expect(site.sky.suns).toHaveLength(2);
    for (const t of site.things_all) expect(PROPS[t.kind] ?? RM_MODELS[t.kind], t.kind).toBeTruthy();
  });

  it('has a way in, under the south mesa: the burrow, a room built by the planets’ kit', () => {
    const z = site.zones.find((x) => x.id === 'burrow');
    expect(z).toBeTruthy();
    expect(ok(z.door.at), 'door').toBe(true);
    expect(PROPS[z.inside.build]).toBeTypeOf('function');
    const room = PROPS[z.inside.build]({ build: (parts, o) => ({ parts, ...o }) });
    expect(room.floors.length).toBeGreaterThan(0);
  });

  it('has three quests, a sled race, a collect and a ride, each given by a courier and run by the scene’s steps', () => {
    expect(site.quests.map((q) => q.id).sort()).toEqual(['burrowrun', 'glassbeads', 'sledrace'].sort());
    const types = (id) => site.quests.find((q) => q.id === id).steps.map((s) => s.type);
    expect(types('sledrace')).toEqual(['ride', 'reach', 'race']);
    expect(types('glassbeads')).toContain('collect');
    expect(types('burrowrun')[0]).toBe('ride');
    for (const q of site.quests) {
      for (const s of q.steps) {
        expect(STEP_TYPES, `${q.id} ${s.type}`).toContain(s.type);
        expect(s.text, q.id).toBeTruthy();
        for (const at of [s.at, ...(s.gates ?? []), ...(s.spots ?? [])].filter(Boolean)) if (!s.zone) expect(ok(at), `${q.id} ${JSON.stringify(at)}`).toBe(true);
        if (s.ride || s.kind) expect(RM_RIDES[s.ride ?? s.kind], q.id).toBeTruthy();
      }
    }
  });

  it('has its quests given by the site’s own couriers, R4’s models as they are, in words of their own', () => {
    const COURIER = { pim: '/models/gen3d/courier-wheel.glb', odalie: '/games/meshy/courier-moth.glb', forty: '/models/gen3d/courier-crate.glb' };
    for (const q of site.quests) {
      const giver = site.life.find((a) => a.id === q.giver);
      expect(giver, q.id).toBeTruthy();
      expect(giver.quest, q.id).toBe(q.id);
      expect(RM_MODELS[giver.kind].url, q.id).toBe(COURIER[giver.id]);
      expect(existsSync(new URL(`../../../../../public${RM_MODELS[giver.kind].url}`, import.meta.url)), giver.kind).toBe(true);
      expect(ok(giver.at), q.id).toBe(true);
      // (their lines theirs, by name; none of the show's cast says anything new)
      for (const l of [...(q.intro ?? []), ...(q.done ?? [])]) expect(l[0], q.id).toBe(giver.name);
    }
    expect(new Set(site.quests.map((q) => q.giver)).size).toBe(3);
    const men = site.life.filter((a) => a.kind === 'gazorpian');
    expect(men).toHaveLength(1);
    expect(men[0].says).toEqual(['RAAARGH.', '(He throws a rock at a rock.)', '(He beats his chest at you, then at the sky, to be safe.)']);
  });

  it('keeps the couriers doing something: each wanders a little about its stand', () => {
    for (const a of site.life.filter((x) => ['pim', 'odalie', 'forty'].includes(x.id))) {
      expect(a.still, a.id).toBeFalsy();
      expect(a.roam, a.id).toBeGreaterThan(0);
    }
  });

  it('has a chase mission on the rock sled, its gates on dry ground, with stars and the planet’s own won and lost lines', () => {
    const m = planetMission('gazorpazorp');
    expect(m.kind).toBe('quest');
    expect(m.ride).toBe('rocksled');
    expect(ok(m.start)).toBe(true);
    expect(m.stars[0]).toBeLessThan(m.stars[1]);
    const race = m.quest.steps.find((s) => s.type === 'race');
    for (const g of race.gates) expect(ok(g), JSON.stringify(g)).toBe(true);
    expect(m.lines.won).toEqual(LINES.gazorpazorp.won);
    expect(m.lines.lost).toEqual(LINES.gazorpazorp.lost);
    for (const l of Object.values(m.lines.start).flat()) expect(l[0]).toBeNull();
  });

  it('stays data, with nothing of three.js in it', () => {
    const src = readFileSync(new URL('./gazorpazorp.js', import.meta.url), 'utf8');
    expect(src).not.toMatch(/from 'three'|THREE\./);
  });
});

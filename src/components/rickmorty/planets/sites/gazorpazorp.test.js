import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REACH } from '../../../galaxy/surface/terrain';
import { spawnProblems, standable } from '../../../galaxy/surface/sites/validity';
import { STEP_TYPES } from '../../../galaxy/surface/quests';
import { planetMission, planetSite } from '..';
import { PROPS } from '../props';
import { RM_RIDES } from '../rides';
import { LINES } from '../lines';

const site = planetSite('gazorpazorp');
const within = (at) => Math.hypot(at[0] - site.land.at[0], at[1] - site.land.at[1]) < REACH - 40;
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
    for (const t of site.things_all) if (!['gazorpgate'].includes(t.kind)) expect(PROPS[t.kind] ?? null, t.kind).not.toBeNull();
  });

  it('has a way in, under the south mesa: the burrow, a room built by the planets’ kit', () => {
    const z = site.zones.find((x) => x.id === 'burrow');
    expect(z).toBeTruthy();
    expect(ok(z.door.at), 'door').toBe(true);
    expect(PROPS[z.inside.build]).toBeTypeOf('function');
    const room = PROPS[z.inside.build]({ build: (parts, o) => ({ parts, ...o }) });
    expect(room.floors.length).toBeGreaterThan(0);
  });

  it('has three quests, a sled race, a collect and a ride, each started by finding a place and run by the scene’s steps', () => {
    expect(site.quests.map((q) => q.id).sort()).toEqual(['burrowrun', 'glassbeads', 'sledrace'].sort());
    const types = (id) => site.quests.find((q) => q.id === id).steps.map((s) => s.type);
    expect(types('sledrace')).toEqual(['ride', 'reach', 'race']);
    expect(types('glassbeads')).toContain('collect');
    expect(types('burrowrun')[0]).toBe('ride');
    for (const q of site.quests) {
      expect(site.places.some((p) => p.id === q.place), q.id).toBe(true);
      for (const s of q.steps) {
        expect(STEP_TYPES, `${q.id} ${s.type}`).toContain(s.type);
        expect(s.text, q.id).toBeTruthy();
        for (const at of [s.at, ...(s.gates ?? []), ...(s.spots ?? [])].filter(Boolean)) if (!s.zone) expect(ok(at), `${q.id} ${JSON.stringify(at)}`).toBe(true);
        if (s.ride || s.kind) expect(RM_RIDES[s.ride ?? s.kind], q.id).toBeTruthy();
      }
    }
  });

  it('gives its quests no givers from the show: they start at their places, said by nobody', () => {
    for (const q of site.quests) {
      expect(q.giver, q.id).toBeUndefined();
      for (const l of [...(q.intro ?? []), ...(q.done ?? [])]) expect(l[0], q.id).toBeNull();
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

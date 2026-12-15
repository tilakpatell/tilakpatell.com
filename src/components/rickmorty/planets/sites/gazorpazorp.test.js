import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STEP_TYPES, WALK, roamGround, spawnProblems, standable } from '../../../galaxy/shared/surface';
import { makeHeight } from '../../../galaxy/shared/ground';
import { planetMission, planetSite } from '..';
import { PROPS } from '../props';
import { RM_RIDES } from '../rides';
import { RM_MODELS } from '../catalog';
import { LINES } from '../lines';

const site = planetSite('gazorpazorp');
// Leave enough margin at the edge of the authored region for a sled to turn.
const within = (at) => Math.hypot(at[0] - site.land.at[0], at[1] - site.land.at[1]) < site.reach - 40;
const ok = (at) => standable(site, at) && within(at);

describe('Gazorpazorp, finished', () => {
  it('spreads the old sites and five new destinations across a traversable region', () => {
    expect(site.places.map((p) => p.id).sort()).toEqual(['gate', 'glass', 'mesa', 'pit', 'sledrun', 'reception', 'carrieryard', 'relay', 'narrows', 'excavation'].sort());
    for (const p of site.places) {
      expect(ok(p.at), p.id).toBe(true);
      expect(p.name && p.about, p.id).toBeTruthy();
    }
    expect(spawnProblems(site)).toEqual([]);
  });

  it('mounts every elevated radar module on the roof of a matching building', () => {
    for (const place of site.places) {
      for (const roof of (place.things ?? []).filter((t) => t.kind === 'Roof_Radar')) {
        expect(place.things.some((t) => /^(House_|Building_)/.test(t.kind) && t.scale === roof.scale && t.at[0] === roof.at[0] && t.at[1] === roof.at[1])).toBe(true);
      }
    }
  });

  it('seats distant landmarks on their terraces and leaves a walkable approach between survey readings', () => {
    const height = makeHeight(roamGround(site.ground, site));
    const distant = site.things_all.filter((t) => t.loadWithin);
    expect(distant.length).toBeGreaterThan(25);
    for (const t of distant) {
      expect(Math.hypot(...t.at), t.kind).toBeGreaterThan(t.loadWithin);
      expect(height(...t.at), t.kind).toBeCloseTo(t.y);
    }
    const route = site.quests.find((q) => q.id === 'rangechart').steps;
    let length = 0;
    for (let i = 1; i < route.length; i++) {
      const [x, z] = route[i - 1].at;
      const dx = route[i].at[0] - x;
      const dz = route[i].at[1] - z;
      const leg = Math.hypot(dx, dz);
      length += leg;
      for (let metres = 0; metres < leg; metres += 8) {
        const a = x + dx * metres / leg;
        const b = z + dz * metres / leg;
        const slopeX = (height(a + 1, b) - height(a - 1, b)) / 2;
        const slopeZ = (height(a, b + 1) - height(a, b - 1)) / 2;
        expect(1 / Math.hypot(1, slopeX, slopeZ), route[i].text).toBeGreaterThan(WALK.steep);
      }
    }
    expect(length).toBeGreaterThan(7000);
  });

  it('stands the city’s walls and towers either side of the gate, and the men’s pit, from the planets’ kit', () => {
    const gate = site.things_all.filter((t) => t.place === 'gate').map((t) => t.kind);
    expect(gate).toContain('womenswall');
    expect(gate).toContain('womenstower');
    expect(site.things_all.some((t) => t.place === 'pit' && t.kind === 'fightpit')).toBe(true);
    expect(site.things_all.filter((t) => t.place === 'pit' && t.kind === 'pit-boulder')).toHaveLength(10);
    // (the atlas's sky: one sun low in the haze, the giant neighbour filling a corner, one hue family and no blue)
    expect(site.sky.suns).toHaveLength(1);
    expect(site.sky.bodies.some((b) => b.size >= 0.25)).toBe(true);
    for (const hex of [site.sky.zenith, site.sky.horizon, site.sky.hazeColor]) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(r >= g && g > b, hex).toBe(true);
    }
    const pack = JSON.parse(readFileSync(new URL('../../../../../public/kit/space/index.json', import.meta.url), 'utf8'));
    for (const t of site.things_all) {
      if (!t.model) {
        expect(PROPS[t.kind] ?? RM_MODELS[t.kind], t.kind).toBeTruthy();
        continue;
      }
      const entry = pack.models[t.kind];
      expect(t.model).toBe(`kit:space/${t.kind}`);
      expect(entry?.tris, t.kind).toBeGreaterThan(0);
      expect(entry.rig, t.kind).toBeFalsy();
      expect(existsSync(new URL(`../../../../../public/kit/space/${entry.file}`, import.meta.url)), t.kind).toBe(true);
    }
  });

  it('has a way in, under the south mesa: the burrow, a room built by the planets’ kit', () => {
    const z = site.zones.find((x) => x.id === 'burrow');
    expect(z).toBeTruthy();
    expect(ok(z.door.at), 'door').toBe(true);
    expect(PROPS[z.inside.build]).toBeTypeOf('function');
    const room = PROPS[z.inside.build]({ build: (parts, o) => ({ parts, ...o }) });
    expect(room.floors.length).toBeGreaterThan(0);
  });

  it('keeps the three courier quests and adds an untimed survey of the expanded country', () => {
    expect(site.quests.map((q) => q.id).sort()).toEqual(['burrowrun', 'glassbeads', 'sledrace', 'rangechart'].sort());
    expect(site.quests.find((q) => q.id === 'rangechart').steps.slice(1).map((s) => s.at)).toEqual(['carrieryard', 'relay', 'narrows', 'excavation', 'reception'].map((id) => site.places.find((p) => p.id === id).at));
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

  it('has its courier quests given by the site’s own couriers, R4’s models as they are, in words of their own', () => {
    const COURIER = { pim: '/models/gen3d/courier-wheel.glb', odalie: '/games/meshy/courier-moth.glb', forty: '/models/gen3d/courier-crate.glb' };
    const assigned = site.quests.filter((q) => q.giver);
    for (const q of assigned) {
      const giver = site.life.find((a) => a.id === q.giver);
      expect(giver, q.id).toBeTruthy();
      expect(giver.quest, q.id).toBe(q.id);
      expect(RM_MODELS[giver.kind].url, q.id).toBe(COURIER[giver.id]);
      expect(existsSync(new URL(`../../../../../public${RM_MODELS[giver.kind].url}`, import.meta.url)), giver.kind).toBe(true);
      expect(ok(giver.at), q.id).toBe(true);
      // (their lines theirs, by name; none of the show's cast says anything new)
      for (const l of [...(q.intro ?? []), ...(q.done ?? [])]) expect(l[0], q.id).toBe(giver.name);
    }
    expect(new Set(assigned.map((q) => q.giver)).size).toBe(3);
    const men = site.life.filter((a) => a.kind === 'gazorpian');
    expect(men.some((a) => a.name === 'A scavenger')).toBe(true);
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

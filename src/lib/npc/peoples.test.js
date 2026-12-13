import { describe, expect, it } from 'vitest';
import { REGION_KINDS } from '../space/regions';
import { PEOPLES, RELATIONS, ROLES, peopleOf, peoplesOf, relation, rolesOf } from './peoples';

const ids = PEOPLES.map((p) => p.id);

describe('the peoples of the generated universe', () => {
  it('has five, each with its sounds, a body, a ship family, homes and a mix of roles', () => {
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
    for (const p of PEOPLES) {
      expect(p.name).toMatch(/^the /);
      for (const part of ['starts', 'ends']) expect(p.sounds[part].length).toBeGreaterThanOrEqual(4);
      expect(['biped', 'quadruped', 'floater', 'swarm', 'serpent']).toContain(p.body);
      expect(typeof p.ships).toBe('string');
      expect(p.homes.length).toBeGreaterThan(0);
      for (const h of p.homes) expect(REGION_KINDS.map((k) => k.id)).toContain(h);
      const roles = Object.keys(p.roles);
      expect(roles.length).toBeGreaterThan(0);
      for (const r of roles) expect(ROLES).toContain(r);
      for (const w of Object.values(p.roles)) expect(w).toBeGreaterThan(0);
      expect(p.kit.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('keeps every people’s sounds its own, so two peoples’ names do not sound alike', () => {
    const seen = new Map();
    for (const p of PEOPLES) for (const s of [...p.sounds.starts, ...p.sounds.ends]) {
      expect(seen.get(s) ?? p.id).toBe(p.id);
      seen.set(s, p.id);
    }
  });

  it('says how each people takes every other, and nothing of itself', () => {
    for (const a of ids) for (const b of ids) {
      const r = relation(a, b);
      if (a === b) { expect(r).toEqual({ kind: 'kin', strength: 1 }); continue; }
      expect(RELATIONS).toContain(r.kind);
      expect(r.strength).toBeGreaterThan(0);
      expect(r.strength).toBeLessThanOrEqual(1);
    }
    // a people unknown to the table is ignored, not a throw
    expect(relation('warden', 'nobody')).toEqual({ kind: 'ignores', strength: 0 });
  });

  it('has at least one pair that hunts each other, so they fight with or without you', () => {
    const mutual = ids.flatMap((a) => ids.filter((b) => a < b && relation(a, b).kind === 'hunts' && relation(b, a).kind !== 'ignores'));
    expect(mutual.length).toBeGreaterThan(0);
  });

  it('finds the peoples who live in a kind of region, and someone for every kind', () => {
    for (const k of REGION_KINDS) expect(peoplesOf(k.id).length).toBeGreaterThan(0);
    expect(peoplesOf('nowhere')).toEqual(ids);
    expect(peopleOf('rime').id).toBe('rime');
    expect(peopleOf('nobody')).toBe(null);
    expect(rolesOf('lumen')).toEqual(peopleOf('lumen').roles);
  });

  it('is frozen, so a caller cannot change a people for everyone', () => {
    expect(Object.isFrozen(PEOPLES)).toBe(true);
    expect(Object.isFrozen(PEOPLES[0].sounds.starts)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CAST, KINDS, cutsOf, liftPrompt, conceptPrompt, metresOf, ultraFacesOf } from './cast.mjs';

const recipe = JSON.parse(readFileSync(new URL('../recipes/tatooine/people.json', import.meta.url), 'utf8'));

describe("Tatooine's cast", () => {
  it('reads its numbers from the recipe, one row a model', () => {
    expect(Object.keys(CAST)).toEqual(Object.keys(recipe.cast));
    expect(Object.keys(CAST).length).toBeGreaterThan(10);
  });

  it('gives every model a kind, a true size in metres, what that size measures and its source', () => {
    for (const [name, m] of Object.entries(CAST)) {
      expect(KINDS, name).toContain(m.kind);
      expect(['h', 'l', 'w'], name).toContain(m.along);
      expect(m.metres, name).toBeGreaterThan(0.1);
      expect(m.metres, name).toBeLessThanOrEqual(name === 'sarlacc' ? 100 : 10); // the Sarlacc lies mostly buried: 100 m long
      expect(m.source, name).toMatch(/^(https:\/\/|ours: )/);
    }
  });

  it('holds the people to the one ruler: a person 1.5 to 2.1 m, a Jawa 0.9 to 1.1 m', () => {
    expect(metresOf('tusken')).toBeGreaterThanOrEqual(1.5);
    expect(metresOf('tusken')).toBeLessThanOrEqual(2.1);
    expect(metresOf('settler')).toBeGreaterThanOrEqual(1.5);
    expect(metresOf('settler')).toBeLessThanOrEqual(2.1);
    expect(metresOf('jawa')).toBeGreaterThanOrEqual(0.9);
    expect(metresOf('jawa')).toBeLessThanOrEqual(1.1);
  });

  it('sizes the animals by their published figures', () => {
    expect(CAST.bantha).toMatchObject({ metres: 2.5, along: 'h' });
    expect(CAST.dewback).toMatchObject({ metres: 2, along: 'h' });
    expect(metresOf('ronto')).toBeGreaterThanOrEqual(4);
    expect(metresOf('ronto')).toBeLessThanOrEqual(5);
  });

  it('asks for a lift or a concept picture, never naming the films, and never lettering', () => {
    for (const name of Object.keys(CAST).filter((n) => !CAST[n].keep)) {
      expect(CAST[name].ref || CAST[name].prompt, name).toBeTruthy();
      const p = CAST[name].ref ? liftPrompt(CAST[name]) : conceptPrompt(CAST[name]);
      expect(p, name).not.toMatch(/star wars|tatooine|tusken|jawa|bantha|dewback|eopie|ronto|lucas|disney/i);
      expect(p, name).toMatch(/no lettering/i);
      expect(p, name).toMatch(/plain/i);
    }
  });

  it('asks a body for rigging in its rest pose, alone, with nothing in its hands', () => {
    expect(liftPrompt(CAST.tusken)).toMatch(/A-pose/);
    expect(liftPrompt(CAST.tusken)).toMatch(/empty hands|nothing in (its|their) hands/i);
    expect(liftPrompt(CAST.bantha)).toMatch(/standing square/i);
    expect(liftPrompt(CAST.bantha)).toMatch(/no rider/i);
  });

  it('cuts every body five ways, the crowd cut lightest, never enlarging a map', () => {
    const cuts = cutsOf();
    expect(cuts.map((c) => c.cut)).toEqual(['ultra', 'hq', 'mid', 'lo', 'crowd']);
    expect(cuts.map((c) => c.tex)).toEqual([8192, 4096, 2048, 1024, 512]);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i].faces).toBeLessThan(cuts[i - 1].faces);
    expect(cutsOf(100000, 4096).map((c) => c.tex)).toEqual([4096, 4096, 2048, 1024, 512]);
  });

  it('caps a rigged body on Ultra: a person 120,000 triangles, a large animal 200,000 (the lane rule, 7801826634)', () => {
    expect(ultraFacesOf('tusken')).toBe(120000);
    expect(ultraFacesOf('settler')).toBe(120000);
    expect(ultraFacesOf('bantha')).toBe(200000);
    expect(ultraFacesOf('ronto')).toBe(200000);
    expect(ultraFacesOf('scurrier')).toBeLessThanOrEqual(120000);
    expect(cutsOf(ultraFacesOf('tusken'))[0].faces).toBe(120000);
    expect(cutsOf(ultraFacesOf('tusken'))[4].faces).toBeLessThan(5000);
  });

  it('names the skeleton each body is rigged to', () => {
    expect(CAST.bantha.skeleton).toBe('bf2017');
    expect(CAST.dewback.skeleton).toBe('bf2017');
    expect(CAST.tusken.skeleton).toBe('bf2017');
    for (const [name, m] of Object.entries(CAST)) if (m.kind !== 'droid') expect(['bf2017', 'meshy24', 'own'], name).toContain(m.skeleton);
  });
});

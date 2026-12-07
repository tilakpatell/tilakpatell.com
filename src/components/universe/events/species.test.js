import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REGION_KINDS } from '../../../lib/space/regions';
import { PROPS } from '../meshyProps';
import { BLOOM_TINTS, DWELLERS, MIGRANTS, SIDE_MIGRANTS, SPECIES, bloomTints, dwellerOf, migrantOf, pick, shade } from './species';
import { TEMPER } from './temper';
import { SIDES } from '../sides';

// The universe's wildlife: each kind with a place it lives, a temper of its own and a look,
// picked by the kind of space you're in and the crew you fly with.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const fraction = (n) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);
const counts = (f, n = 400) => {
  const out = {};
  for (const u of fraction(n)) {
    const id = f(u);
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
};

describe('the species', () => {
  it('has a model on disk, a temper and its words, each', () => {
    for (const [id, s] of Object.entries(SPECIES)) {
      expect(s.id).toBe(id);
      expect(PROPS[s.model], `${id}'s model is a prop`).toBeTruthy();
      expect(existsSync(join(ROOT, 'public', 'models', 'universe', 'props', `${s.model}.glb`)), `${id}'s file`).toBe(true);
      expect(TEMPER[s.temper], `${id}'s temper`).toBeTruthy();
      for (const k of ['one', 'many', 'note', 'startled']) expect(typeof s[k], `${id}.${k}`).toBe('string');
      for (const k of ['back', 'belly', 'glow']) expect(s.colours[k]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('never shares a model or a temper between two kinds', () => {
    const models = Object.values(SPECIES).map((s) => s.model);
    const tempers = Object.values(SPECIES).map((s) => s.temper);
    expect(new Set(models).size).toBe(models.length);
    expect(new Set(tempers).size).toBe(tempers.length);
  });
  it('writes British, curly-quoted words', () => {
    for (const s of Object.values(SPECIES)) for (const k of ['note', 'startled', 'drawn']) if (s[k]) expect(s[k]).not.toMatch(/'/);
  });
});

describe('who lives where', () => {
  it('names only species there are, and has a row for every region kind or falls back to its other', () => {
    for (const table of [MIGRANTS, DWELLERS, ...Object.values(SIDE_MIGRANTS)])
      for (const row of Object.values(table)) for (const id of Object.keys(row)) expect(SPECIES[id], id).toBeTruthy();
    for (const k of REGION_KINDS) {
      expect(migrantOf({ region: { kind: k.id }, u: 0.5 })).toBeTruthy();
      expect(dwellerOf({ region: { kind: k.id }, u: 0.5 })).toBeTruthy();
    }
    expect(migrantOf({ region: { kind: 'core' }, u: 0.1 })).toBe(pick(MIGRANTS.other, 0.1));
    expect(dwellerOf({ region: null, u: 0.9 })).toBe(pick(DWELLERS.other, 0.9));
  });
  it('picks by weight, the same u the same species', () => {
    expect(counts((u) => pick({ a: 1, b: 3 }, u))).toEqual({ a: 100, b: 300 });
    expect(pick({ a: 1, b: 1 }, 0)).toBe('a');
    expect(pick({ a: 1, b: 1 }, 1)).toBe('b');
    expect(pick({ a: 0, b: 2 }, 0)).toBe('b');
    expect(pick({}, 0.5)).toBeNull();
  });
  it('makes the Rime’s migrations mostly rays and the reefs’ mostly whales', () => {
    const ice = counts((u) => migrantOf({ region: { kind: 'ice' }, u }));
    expect(ice.ray).toBeGreaterThan(ice.whale * 3);
    const reef = counts((u) => migrantOf({ region: { kind: 'reef' }, u }));
    expect(reef.whale).toBeGreaterThan(reef.ray * 2);
  });
  it('brings the purrgil only to the crews whose leviathan they are', () => {
    const sw = Object.values(SIDES).find((s) => s.leviathan === 'purrgil');
    const rm = Object.values(SIDES).find((s) => s.leviathan === 'cromulon');
    expect(counts((u) => migrantOf({ region: { kind: 'reef' }, side: sw, u })).purrgil).toBeGreaterThanOrEqual(200);
    for (const side of [rm, null]) expect(counts((u) => migrantOf({ region: { kind: 'reef' }, side, u })).purrgil).toBeUndefined();
  });
  it('puts the grazers where there are wrecks and works to graze, and nowhere in the deep', () => {
    for (const kind of ['grave', 'forge']) expect(counts((u) => dwellerOf({ region: { kind }, u })).grazer).toBeGreaterThan(250);
    expect(counts((u) => dwellerOf({ region: { kind: 'deep' }, u })).grazer).toBeUndefined();
  });
});

describe('their looks', () => {
  it('tints a bloom by where it is', () => {
    expect(bloomTints({ kind: 'cradle' })).toEqual(BLOOM_TINTS.cradle);
    expect(bloomTints({ kind: 'core' })).toEqual(BLOOM_TINTS.other);
    expect(bloomTints(null)).toEqual(BLOOM_TINTS.other);
  });
  it('shades a body dark above and pale below, a lighter line along its flank', () => {
    for (const id of Object.keys(SPECIES)) {
      const top = shade(id, 1);
      const under = shade(id, -1);
      const flank = shade(id, 0);
      const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      expect(lum(top), id).toBeLessThan(lum(under));
      expect(lum(flank)).toBeGreaterThan((lum(top) + lum(under)) / 2 - 1e-9);
      for (const c of [...top, ...under, ...flank]) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(1);
      }
    }
  });
});

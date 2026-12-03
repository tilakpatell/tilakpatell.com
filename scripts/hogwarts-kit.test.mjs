import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROWS_IN, TO, modelsIn, subsetOf } from './hogwarts-kit.mjs';

describe('the nature kit as Hogwarts’ grounds use it', () => {
  it('reads the models a file’s rows name, each once, in order', () => {
    expect(modelsIn("{ model: 'Pine_2', on: 'forest' }, { model: 'Birch_3' },\n{ model:  'Pine_2' }, { name: 'Oak' }")).toEqual(['Birch_3', 'Pine_2']);
  });
  it('keeps only those models’ rows, and says which the kit lacks', () => {
    const index = { pack: 'naturemega', licence: 'CC0-1.0', materials: { m: 1 }, models: { A: { file: 'a.glb' }, B: { file: 'b.glb' } } };
    expect(subsetOf(index, ['B'])).toEqual({ pack: 'hogwarts', licence: 'CC0-1.0', materials: { m: 1 }, models: { B: { file: 'b.glb' } } });
    expect(() => subsetOf(index, ['B', 'C'])).toThrow(/no C/);
  });
  it('is in step with the rows: every model they plant is in public/kit/hogwarts, its file beside it', () => {
    const names = modelsIn(ROWS_IN.map((f) => readFileSync(f, 'utf8')).join('\n'));
    const index = JSON.parse(readFileSync(join(TO, 'index.json'), 'utf8'));
    expect(names.length).toBeGreaterThan(8);
    // (a row added without `node scripts/hogwarts-kit.mjs` run again would plant nothing: the kit throws on a name it lacks)
    expect(Object.keys(index.models).sort()).toEqual(names);
    for (const n of names) expect(existsSync(join(TO, index.models[n].file))).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { treeModel } from './trees';

describe('treeModel', () => {
  it('gives a tall tree a pine and a broad one a common tree', () => {
    expect(treeModel({ kind: 1 }, 0)).toMatch(/^Pine_/);
    expect(treeModel({ kind: 0 }, 0)).toMatch(/^CommonTree_/);
  });
  it('turns through its models, so neighbours differ', () => {
    const names = new Set([0, 1, 2].map((i) => treeModel({ kind: 0 }, i)));
    expect(names.size).toBe(3);
  });
  it('names only models the kit has', async () => {
    const { readFile } = await import('node:fs/promises');
    const index = JSON.parse(await readFile(new URL('../../../../public/kit/naturemega/index.json', import.meta.url), 'utf8'));
    for (let i = 0; i < 6; i++) for (const kind of [0, 1]) expect(index.models[treeModel({ kind }, i)]).toBeTruthy();
  });
});

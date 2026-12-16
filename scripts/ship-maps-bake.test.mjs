// The baked finest cuts are the bake's, their source's shape and colour, and
// the files galaxy/models.js's PBR draws (scripts/ship-maps-bake.mjs).

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PBR } from '../src/components/galaxy/models';
import { BAKES, bakeDocument, reader, sameShapeAndColour } from './ship-maps-bake.mjs';

const ROOT = join(import.meta.dirname, '..');
const pub = (url) => join(ROOT, 'public', url);

describe('the baked finest cuts', () => {
  it('are the files PBR draws, each at its levels', () => {
    for (const { kind, to, levels } of BAKES) {
      for (const level of levels) expect(typeof PBR[kind] === 'string' ? PBR[kind] : PBR[kind]?.[level], `${kind} ${level}`).toBe(to);
    }
    const drawn = Object.entries(PBR).flatMap(([kind, u]) => (typeof u === 'string' ? [[kind, u]] : Object.values(u).map((v) => [kind, v])));
    for (const [kind, url] of drawn) expect(BAKES.some((b) => b.kind === kind && b.to === url), url).toBe(true);
  });

  for (const { from, to } of BAKES) {
    it(`${to}: its source's mesh, UVs and colour maps, with a normal and a metal-rough map on every textured material`, async () => {
      expect(existsSync(pub(to))).toBe(true);
      expect(await sameShapeAndColour(pub(from), pub(to))).toEqual({ geometry: true, colour: true });
      const root = (await (await reader()).read(pub(to))).getRoot();
      for (const m of root.listMaterials().filter((m) => m.getBaseColorTexture())) {
        expect(m.getNormalTexture(), m.getName()).toBeTruthy();
        expect(m.getMetallicRoughnessTexture(), m.getName()).toBeTruthy();
      }
    }, 30_000);
  }

  it('is repeatable: the bake made again is the committed file’s maps, byte for byte', async () => {
    const row = BAKES.find((b) => b.kind === 'acclamator');
    const r = await reader();
    const doc = await r.read(pub(row.from));
    await bakeDocument(doc, { strength: row.strength });
    const maps = (d) => d.getRoot().listTextures().filter((t) => /_baked$/.test(t.getName())).map((t) => [t.getName(), Buffer.from(t.getImage()).toString('base64')]);
    expect(maps(doc)).toEqual(maps(await r.read(pub(row.to))));
  }, 30_000);
});

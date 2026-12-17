import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CLUTTER_KIT, CLUTTER_KIT_OF, COVER_KIT, COVER_PER_KM2, EXOTIC_KIT, coverWet, FLORA_TRUNKS, LANDMARKS, LANDMARK_MIN, POI_KITS, SITE_PLACES, TREE_HEIGHT, clutterKitOf, coverOf, landmarkRowsOf } from './landmarkTables.js';
import { PLANETS, planetSpecOf } from './fixtures/expanse.js';
import { rowSpecOf as generatedSpecOf } from './planetSpec.js';
import { lookupOf, randomSystems } from './fixtures/generated.js';
import { CLUTTER_KINDS } from './leafMesh.js';

const manifest = (pack) => JSON.parse(readFileSync(new URL(`../../../../public/kit/${pack}/index.json`, import.meta.url), 'utf8'));
const kitHas = ({ kit, name }) => {
  const row = manifest(kit).models[name];
  return Boolean(row) && !row.rig;
};

describe('the landmark tables', () => {
  it('gives each place a single source of landmarks, including generated kits', () => {
    let n = 0;
    for (const { id } of PLANETS) {
      const spec = planetSpecOf(id, { handMade: true });
      const built = new Set((spec.landmarks ?? []).map((l) => l.at));
      for (const poi of spec.pois) {
        const site = SITE_PLACES[id]?.[poi.id];
        const own = LANDMARKS[id]?.[poi.id];
        if (spec.round) {
          expect(site || own, id).toBeUndefined();
          expect(landmarkRowsOf(spec, poi)).toBe(POI_KITS[poi.kind]);
          expect(landmarkRowsOf(spec, poi).length).toBeGreaterThanOrEqual(LANDMARK_MIN);
        } else if (built.has(poi.id)) expect(Boolean(site || own), `${id}/${poi.id} is lane A's`).toBe(false);
        else expect(Boolean(site) !== Boolean(own), `${id}/${poi.id}`).toBe(true);
        n++;
      }
    }
    expect(n).toBeGreaterThan(80);
  });

  it('names only POIs the planets have', () => {
    for (const table of [SITE_PLACES, LANDMARKS])
      for (const [planet, byPoi] of Object.entries(table)) {
        const ids = new Set(planetSpecOf(planet).pois.map((p) => p.id));
        for (const poi of Object.keys(byPoi)) expect(ids.has(poi), `${planet}/${poi}`).toBe(true);
      }
  });

  it('names only kit models the kits have, and no rig', () => {
    const named = [
      ...Object.values(LANDMARKS).flatMap((byPoi) => Object.values(byPoi).flat()).filter((t) => t.kit).map((t) => t.kit),
      ...Object.values(CLUTTER_KIT).flatMap(Object.values),
      ...Object.values(CLUTTER_KIT_OF).flatMap(Object.values),
      ...Object.values(POI_KITS).flat().filter((t) => t.kit).map((t) => t.kit),
      ...FLORA_TRUNKS,
      ...Object.values(EXOTIC_KIT).flatMap(Object.values),
    ];
    expect(named.length).toBeGreaterThan(5);
    for (const k of named) expect(kitHas(k), `${k.kit}/${k.name}`).toBe(true);
  });

  it('dresses the ground only in trees with green leaves', () => {
    for (const table of [...Object.values(CLUTTER_KIT), ...Object.values(CLUTTER_KIT_OF)])
      for (const { kit, name } of Object.values(table)) {
        const tones = manifest(kit).models[name].tones;
        // (a leafless tree, a rock: no tones, nothing to be green)
        for (const [r, g, b] of tones ?? []) expect(g > r && g > b, `${name}: ${tones}`).toBe(true);
      }
  });

  it('maps only the ground’s clutter kinds, each to a size', () => {
    for (const table of [...Object.values(CLUTTER_KIT), ...Object.values(CLUTTER_KIT_OF)])
      for (const [kind, k] of Object.entries(table)) {
        expect(CLUTTER_KINDS).toContain(kind);
        expect(k.size).toBeGreaterThan(0);
      }
  });

  it('gives a planet its own trees over its type’s', () => {
    expect(clutterKitOf({ id: 'yavin', type: 'forest' }).trunk.name).toBe('GiantPine_4');
    expect(clutterKitOf({ id: 'e:1,0:0:0', type: 'forest' }).trunk.name).toBe('GiantPine_2');
    expect(clutterKitOf({ id: 'x', type: 'gas' })).toEqual({});
    expect(clutterKitOf(null)).toEqual({});
  });
});

describe('a generated planet’s places and growth', () => {
  // (found on claude/trusting-sagan-tda0fm: the plan's sizes stood these trees 6 to 14 m tall)
  it('stands an exotic world’s growth as tall as the code-built shape it replaces', () => {
    const CODE = { trunk: 79, spire: 26 };
    for (const [exotic, kit] of Object.entries(EXOTIC_KIT))
      for (const [kind, { kit: pack, name, size }] of Object.entries(kit)) {
        const tall = manifest(pack).models[name].height * size;
        expect(Math.abs(tall - CODE[kind]) / CODE[kind], `${exotic} ${name}: ${tall.toFixed(1)} m`).toBeLessThanOrEqual(0.1);
      }
  });

  it('gives a giant no growth of its own', () => {
    expect(clutterKitOf({ id: 'e:3,-2:0:0', type: 'gas', exotic: 'glowing' })).toEqual({});
  });

  it('stands every generated POI kind on at least LANDMARK_MIN things', () => {
    for (const kind of ['ruins', 'wreck', 'outpost', 'monolith', 'signal']) expect(POI_KITS[kind].length, kind).toBeGreaterThanOrEqual(LANDMARK_MIN);
  });

  it('gives a generated planet a tree from its flora, and an exotic one its own', () => {
    const spec = { id: 'e:3,-2:0:1', type: 'forest', flora: { family: 'forest', pick: 0.6 } };
    expect(clutterKitOf(spec).trunk).toBe(FLORA_TRUNKS[Math.floor(0.6 * FLORA_TRUNKS.length)]);
    expect(clutterKitOf({ ...spec, flora: { family: 'forest', pick: 0.9999 } }).trunk).toBe(FLORA_TRUNKS.at(-1));
    expect(clutterKitOf({ ...spec, exotic: 'glowing' }).trunk.name).toBe('Tree_Light_1');
  });

  it('draws a generated forest’s trees from five families, each stood at its family’s height', () => {
    const models = manifest('naturemega').models;
    const families = new Set(FLORA_TRUNKS.map((t) => models[t.name].family));
    expect(families.size).toBeGreaterThanOrEqual(5);
    for (const t of FLORA_TRUNKS) {
      expect(TREE_HEIGHT[t.name], t.name).toBeCloseTo(models[t.name].height, 3);
      const tall = models[t.name].height * t.size;
      expect(tall, t.name).toBeGreaterThan(45);
      expect(tall, t.name).toBeLessThan(80);
      // (no tree much heavier at its middle distance than a giant pine)
      expect(models[t.name].tris1, t.name).toBeLessThanOrEqual(1.15 * models.GiantPine_2.tris1);
    }
  });

  it('covers a generated planet’s ground with one low growth by its flora, and only a round one', () => {
    const models = manifest('naturemega').models;
    for (const [family, list] of Object.entries(COVER_KIT)) {
      expect(COVER_PER_KM2[family], family).toBeGreaterThan(0);
      for (const c of list) {
        expect(kitHas(c), c.name).toBe(true);
        const tall = Math.max(models[c.name].height, models[c.name].radius) * c.size;
        expect(tall, c.name).toBeGreaterThan(1);
        expect(tall, c.name).toBeLessThan(4);
      }
    }
    const spec = { id: 'e:3,-2:0:1', type: 'forest', round: { radius: 20000 }, flora: { family: 'forest', pick: 0.3, density: 1 } };
    expect(COVER_KIT.forest).toContain(clutterKitOf(spec).debris);
    expect(clutterKitOf({ ...spec, round: undefined }).debris).toBeUndefined();
    expect(coverOf({ ...spec, flora: { family: 'ice', pick: 0.3 } })).toBeNull();
    expect(coverOf({ ...spec, type: 'gas' })).toBeNull();
    // (too thin to be worth its pool: none)
    expect(coverOf({ ...spec, flora: { family: 'desert', pick: 0.3, density: 0.2 } })).toBeNull();
  });

  it('keeps every cover to the plants’ triangles, each with its wetness', () => {
    const models = manifest('naturemega').models;
    const heaviest = Math.max(...Object.values(COVER_KIT).flat().filter((c) => c.name.startsWith('Plant_')).map((c) => models[c.name].tris));
    for (const c of Object.values(COVER_KIT).flat()) {
      expect(models[c.name].tris, c.name).toBeLessThanOrEqual(heaviest);
      expect(c.wet, c.name).toBeGreaterThanOrEqual(0);
      expect(c.wet, c.name).toBeLessThanOrEqual(1);
    }
    // (the ferns, grasses and clover of the kit's own files)
    const files = new Set(Object.values(COVER_KIT).flat().map((c) => models[c.name].file));
    expect([...files].sort()).toEqual(['clover.glb', 'fern.glb', 'grass.glb', 'plant.glb']);
    expect(Object.values(COVER_KIT).flat().some((c) => c.name === 'Grass_Wheat')).toBe(false);
  });

  it('grows a world’s cover by its own climate: two worlds of one family under other skies differ, a world’s the same every load', () => {
    const world = (kind, amount, pick, density = 1) => ({ id: 'e:3,-2:0:1', type: 'forest', round: { radius: 20000 }, flora: { family: 'forest', pick, density }, weather: { kind, amount } });
    // a wet world wears ferns and broad leaves, a dry one the drier plants, at the same pick
    for (const pick of [0.05, 0.3, 0.55, 0.8]) {
      const wet = coverOf(world('rain', 1, pick));
      const dry = coverOf(world('none', 0, pick, 0.8));
      expect(wet.wet, String(pick)).toBeGreaterThan(dry.wet);
      expect(wet.name, String(pick)).not.toBe(dry.name);
    }
    expect(coverWet(world('rain', 1, 0.3))).toBeGreaterThan(coverWet(world('dust', 0.5, 0.3)));
    // stable: the same world, asked again, grows the same
    const w = world('spores', 0.4, 0.42);
    expect(coverOf(w)).toBe(coverOf({ ...w }));
    // and the worlds of the Expanse spread over the kit: every family grows more than one cover
    const rows = randomSystems(200, 7).flat();
    const lookup = lookupOf(rows);
    const grown = new Map();
    for (const r of rows) {
      const spec = generatedSpecOf(r.id, { expanse: lookup });
      const c = spec?.round ? coverOf(spec) : null;
      if (!c) continue;
      if (!grown.has(spec.flora.family)) grown.set(spec.flora.family, new Set());
      grown.get(spec.flora.family).add(c.name);
      expect(coverOf(generatedSpecOf(r.id, { expanse: lookup }))).toBe(c);
    }
    for (const [family, names] of grown) expect(names.size, family).toBeGreaterThan(1);
  });

  it('reads a generated POI’s rows by its kind, a named one by its id', () => {
    expect(landmarkRowsOf({ id: 'e:3,-2:1:0' }, { id: 'poi-0', kind: 'wreck' })).toBe(POI_KITS.wreck);
    const [planet, byPoi] = Object.entries(LANDMARKS)[0];
    const poi = Object.keys(byPoi)[0];
    expect(landmarkRowsOf({ id: planet }, { id: poi, kind: 'wreck' })).toBe(byPoi[poi]);
    expect(landmarkRowsOf(null, null)).toBeUndefined();
  });
});

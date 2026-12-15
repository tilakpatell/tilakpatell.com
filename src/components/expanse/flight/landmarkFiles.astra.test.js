// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { planetSpecOf } from './planets';
import { PACK } from './pack';
import { landmarkFiles } from './landmarkFiles';
import { clutterKitOf } from '../../../lib/land/flight/landmarkTables';

const pub = (u) => new URL(`../../../../public${u}`, import.meta.url);
const kits = Object.fromEntries(['naturemega', 'space'].map((p) => [p, JSON.parse(readFileSync(pub(`/kit/${p}/index.json`), 'utf8'))]));
const fileOf = (row) => `/kit/${row.kit}/${kits[row.kit].models[row.name].file}`;

describe('landmarkFiles', () => {
  it('lists every ground cover’s file, the fern, grass and clover beside the plant', () => {
    // A generated planet's ground cover is Astra's: the site makes none of the kit's clutter or tufts on a hosted
    // planet (./ground.js), so its list holds none of their files, and still every file of what the site does
    // draw there, its places' models, each in the install's pack.
    const listed = new Set(PACK.urls);
    // (the off state's three, and a living wet world of Astra's, whose spec names a forest's trees and its cover)
    const ids = ['e:-12,0:2:0', 'e:-12,-11:7:0', 'e:-12,-9:2:1', 'e:1,0:0:3'];
    let covers = 0, places = 0;
    for (const id of ids) {
      const spec = planetSpecOf(id);
      expect(spec.hosted, id).toBeTruthy();
      const urls = landmarkFiles(spec, { kits });
      for (const u of urls) expect(listed.has(u), `${id}: ${u}`).toBe(true);
      // (none of the nature kit at all, the fern, the grass and the clover first: every plant, tree and stone of the
      // ground is Astra's, and the places are built of the space kit and the surface's models)
      for (const file of ['fern.glb', 'grass.glb', 'clover.glb']) expect(urls, id).not.toContain(`/kit/naturemega/${file}`);
      expect(urls.filter((u) => u.startsWith('/kit/naturemega/')), id).toEqual([]);
      // (nor any file the cover alone would ask for: one a place's own model shares with it is the place's to list)
      const cover = Object.values(clutterKitOf(spec)).map(fileOf);
      covers += cover.length;
      const placed = new Set(spec.pois.flatMap((poi) => landmarkFiles({ ...spec, type: 'none', flora: null, exotic: null, pois: [poi] }, { kits })));
      for (const level of ['low', 'mid', 'high']) {
        const at = landmarkFiles(spec, { kits, level });
        for (const u of cover) if (!placed.has(u)) expect(at, `${id} ${level}: ${u}`).not.toContain(u);
        // (the same list as the same planet with no cover to name: its places' alone)
        expect(at, `${id} ${level}`).toEqual(landmarkFiles({ ...spec, type: 'none', flora: null, exotic: null }, { kits, level }));
      }
      // the things the site does draw: each place's models are listed still
      expect(spec.pois.length, id).toBeGreaterThan(0);
      for (const poi of spec.pois) {
        const own = landmarkFiles({ ...spec, pois: [poi] }, { kits });
        places += own.length;
        for (const u of own) expect(urls, `${id} ${poi.kind}: ${u}`).toContain(u);
      }
      expect(landmarkFiles({ ...spec, pois: [] }, { kits }), id).toEqual([]);
    }
    // (the premise: these planets' specs do name a cover the site would have fetched, and places it does)
    expect(covers).toBeGreaterThan(ids.length);
    expect(places).toBeGreaterThan(0);
    // (an authored world's cover is the site's still: Endor's trees are fetched as they were)
    expect(landmarkFiles(planetSpecOf('endor'), { kits }).some((u) => u.endsWith('giantpine.glb'))).toBe(true);
  });
});

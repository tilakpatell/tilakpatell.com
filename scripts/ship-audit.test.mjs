// Every ship's finest cut carries its PBR maps (colour, normal, metal-rough) at
// FLOOR or more, and every ship loader dresses it in shadow (lib/three/shipLook.js).
// SHORT is the ships that fall short today, each with what it lacks and what would fix it
// (docs/superpowers/evidence/ship-pbr/README.md). It may only shrink: a ship that
// passes must leave it, and a ship not on it must pass.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditFile, shipFiles } from './ship-audit.mjs';

const ROOT = join(import.meta.dirname, '..');
export const FLOOR = 1024; // the colour map's longest side on a ship's Ultra or High cut

// what each lacks, and the route that fixes it (the asset-fidelity hand-off's rows)
const SHORT = {
  '/models/imperial/tie-striker.glb': 'no normal or metal-rough, 512 colour: its bucket LOD 0 (bf2017-native-up)',
  '/models/universe/death-star.hq.glb': 'no metal-rough: a station, its rough map to bake',
  '/models/universe/death-star.glb': 'no metal-rough: as its .hq',
  '/models/galaxy/hq/nebulon.glb': 'no metal-rough: its bucket max cut (bf2017-fleet --max)',
  '/models/galaxy/bwing.glb': 'no maps (Sketchfab): Meshy PBR remake, hand-off row 1',
  '/models/galaxy/executor.glb': 'no normal, 512 colour: a remake',
  '/models/galaxy/shuttle.glb': 'no maps (Sketchfab): Meshy PBR remake, hand-off row 1',
  '/models/galaxy/lightcruiser.glb': 'the fleet cut at 256: its bucket max cut, hand-off row 2',
  '/models/galaxy/gozanti.glb': 'no metal-rough, 512 colour: a remake',
  '/models/galaxy/lucrehulk.glb': 'the fleet cut at 256: its bucket max cut',
  '/models/galaxy/coreship.glb': 'colour only at 512: its bucket max cut',
  '/models/galaxy/acclamator.glb': 'colour only: its bucket max cut',
  '/models/galaxy/delta7.glb': '512 colour: its bucket surface cut',
  '/models/galaxy/freighter.glb': 'no normal, 512 colour: a remake',
  '/models/galaxy/gunboat.glb': 'no maps (Meshy, no game model): PBR remake, hand-off row 1',
  '/models/galaxy/transport.glb': 'no normal, 512 colour: its bucket max cut',
  '/models/galaxy/ig2000.glb': 'colour only: a remake',
};

const top = shipFiles(ROOT).filter((f) => ['max', 'ultra', 'high'].includes(f.level) && existsSync(join(ROOT, 'public', f.url)));

describe('every ship is served with its PBR maps', () => {
  it('reads the ships', () => expect(top.length).toBeGreaterThan(40));

  for (const { kind, url } of top) {
    it(`${kind}: ${url}`, async () => {
      const a = await auditFile(join(ROOT, 'public', url));
      const ok = (a.maps.baseColor ?? 0) >= FLOOR && a.maps.normal > 0 && a.maps.metalRough > 0;
      if (SHORT[url]) expect(ok, `${url} now passes: take it off SHORT`).toBe(false);
      else expect({ url, ...a.maps, ok }).toMatchObject({ ok: true });
    });
  }

  it('lists no ship that is not served', () => {
    for (const url of Object.keys(SHORT)) expect(top.map((f) => f.url)).toContain(url);
  });
});

describe('every ship loader dresses its ship in shadow and its layers', () => {
  for (const file of ['src/components/galaxy/models.js', 'src/components/universe/heroModel.js']) {
    it(file, () => expect(readFileSync(join(ROOT, file), 'utf8')).toMatch(/dressShip\(/));
  }
});

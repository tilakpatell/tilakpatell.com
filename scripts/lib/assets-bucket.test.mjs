import { describe, expect, it } from 'vitest';
import { ASSETS, assetKey, assetPrefix, assetUrl } from './assets-bucket.mjs';

// Real keys from the 2026-12-17 copy (assets/index.json holds every pair).
const COPIED = [
  ['characters/library/v1/bf2017/crew/arctrooper.far.glb', 'characters/library/v1/crew/arctrooper.far.glb'],
  ['web/models.jsonl', 'data/models.jsonl'],
  ['web/anims.jsonl', 'characters/animations/anims.jsonl'],
  ['web/models/objects/architecture/_galacticempire/bunkersystem_01/bs_01_c90_a_mesh.glb', 'props/models/architecture/_galacticempire/bunkersystem_01/bs_01_c90_a_mesh.glb'],
  ['web/textures/gameplay/vehicles/_commontextures/a_vehiclesgeneric_01_000.png', 'ships/textures/_commontextures/a_vehiclesgeneric_01_000.png'],
  ['web/models/s1/gameplay/vehicles/air/honeyjar/honeyjar_01_mesh.glb', 'ships/models/s1/air/honeyjar/honeyjar_01_mesh.glb'],
  ['web/models/s1/characters/npc/crystalfox_01/crystalfox_01_mesh.glb', 'characters/models/s1/npc/crystalfox_01/crystalfox_01_mesh.glb'],
  ['web/textures/levels/clouds/lighting/textures/t_circlesoft_m.ktx2', 'maps/textures/levels/clouds/lighting/textures/t_circlesoft_m.ktx2'],
  ['web/maps/README.md', 'maps/maps/README.md'],
  ['web/textures/fx/ambient/_mp/deathstar2/internallaserbeam/ds_ray01.ktx2', 'effects/textures/fx/ambient/_mp/deathstar2/internallaserbeam/ds_ray01.ktx2'],
  ['web/physics/Objects/Architecture/Bespin/Backdrop/Backdrop_Buildings_Spire_01_Physics_Win32.glb', 'data/physics/Objects/Architecture/Bespin/Backdrop/Backdrop_Buildings_Spire_01_Physics_Win32.glb'],
  // a file id that holds "bf2" by chance keeps it: only a whole bf2017, bf2 or 2017 token goes
  ['web/textures/a3/levels/sp/m5sta/ds03/reflectionvolumetexture/lgt_s0700_haskencounter/bf21e58b-1cec-467f-8d40-7b003eef7bbb-tex_nx.hdr', 'maps/textures/a3/levels/sp/m5sta/ds03/reflectionvolumetexture/lgt_s0700_haskencounter/bf21e58b-1cec-467f-8d40-7b003eef7bbb-tex_nx.hdr'],
];

describe('the assets bucket', () => {
  it('finds each copied file by its old path', () => {
    for (const [from, to] of COPIED) expect(assetKey(from)).toBe(to);
  });

  it('takes bf2017, bf2 and 2017 out of names', () => {
    expect(assetKey('web/models/objects/bf2017/x_bf2_01.glb')).toBe('props/models/x_01.glb');
  });

  it('has nothing the copy left out', () => {
    for (const k of ['data/FX/smoke.json.gz', 'library/masters/levels/a.png', 'sites/r1/index.html', 'web/models/placeholders/ld_kit/block.glb']) expect(assetKey(k)).toBeNull();
    expect(() => assetUrl('https://r2', 'data/FX/smoke.json.gz')).toThrow(/only in bf2017-assets/);
  });

  it('builds the URL and a folder for listing', () => {
    expect(ASSETS).toBe('assets');
    expect(assetUrl('https://r2/', 'web/models.jsonl')).toBe('https://r2/assets/data/models.jsonl');
    expect(assetPrefix('web/textures/fx')).toBe('effects/textures/fx/');
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import credits from '../../data/modelCredits.json';
import { PAINTABLE } from './shipModelsCore';

describe('the freighter seen from flight and the dock', () => {
  for (const size of ['', '-sm']) it(`keeps the plates, glass and drive separate at ${size || 'full'} detail`, () => {
    const path = `/models/universe/arrivals/falcon${size}.glb`;
    const bytes = readFileSync(new URL('../../../public' + path, import.meta.url));
    const glb = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    const faces = glb.meshes.flatMap(m => m.primitives).reduce((n, p) => n + glb.accessors[p.indices].count / 3, 0);
    if (!size) expect(faces).toBe(590911 + 192); // original hull and the continuous drive grille
    else expect(faces).toBeLessThan(120000);
    expect(glb.materials.filter(m => PAINTABLE.falcon.test(m.name)).map(m => m.name)).toEqual(['Main_Shader1', 'Details_Shader1']);
    for (const name of ['Main_Shader1', 'Details_Shader1']) {
      const m = glb.materials.find(m => m.name === name);
      expect(m.extras.finished).toBe(true);
      expect(m.normalTexture).toBeDefined();
      expect(m.pbrMetallicRoughness.metallicRoughnessTexture).toBeDefined();
    }
    expect(glb.materials.find(m => m.name === 'Drive').emissiveTexture).toBeDefined();
    expect(glb.materials.some(m => m.name === 'Windows_Shader1')).toBe(true);
    expect(Object.values(credits).find(c => c.file === path)?.license).toBe('CC-BY-4.0');
  });
});

import { describe, expect, it } from 'vitest';
import { SURFACES, dress, dressed, surfaceOf } from './deckSurface';

describe('a deck’s metal', () => {
  it('gives every kind relief, a roughness that varies and wear at boot and hand height', () => {
    for (const [kind, row] of Object.entries(SURFACES)) {
      for (const key of ['relief', 'grain', 'rough', 'tone', 'kick', 'hand']) expect(row[key], `${kind}.${key}`).toBeGreaterThan(0);
    }
    expect(surfaceOf('nothing listed')).toBe(SURFACES.painted);
  });
  it('patches a material’s shader with the scan: its relief in the normal, its roughness, its wear', () => {
    const material = { userData: {} };
    const scan = { isTexture: true };
    dress(material, 'bare', { scan, floors: [0, -1.7], shade: 'outgoingLight*=0.5;' });
    expect(dressed(material)).toBe('bare');
    const shader = {
      uniforms: {},
      vertexShader: 'void main(){\n#include <project_vertex>\n}',
      fragmentShader: 'void main(){\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <opaque_fragment>\n}',
    };
    material.onBeforeCompile(shader);
    expect(shader.uniforms.deckScan.value).toBe(scan);
    expect(shader.uniforms.deckWear.value.slice(2)).toEqual([0, -1.7]);
    expect(shader.vertexShader).toContain('deckWorld = (modelMatrix * deckAt).xyz');
    expect(shader.fragmentShader).toContain('roughnessFactor = clamp(roughnessFactor + deckScratch');
    expect(shader.fragmentShader).toContain('normal = normalize((viewMatrix * vec4(deckN, 0.)).xyz)');
    expect(shader.fragmentShader).toContain('outgoingLight*=0.5;');
    // (a kind and a room's shade compile once: the key tells two rooms' programs apart)
    expect(material.customProgramCacheKey()).toContain('deck:bare');
  });
  it('leaves an undressed material named as none', () => {
    expect(dressed({ userData: {} })).toBe(null);
    expect(dressed(null)).toBe(null);
  });
});

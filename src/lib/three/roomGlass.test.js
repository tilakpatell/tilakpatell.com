import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GLASS, glassOptions, roomGlass, roomGlassShader } from './roomGlass';

// three's own shaders, with its chunks still as #include lines (as
// onBeforeCompile is handed them)
const physical = () => ({ vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const standard = () => ({ vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });

describe('glass with rooms behind it', () => {
  it('keeps every number to its range, and a spandrel to half a storey', () => {
    expect(glassOptions()).toEqual({ ...GLASS });
    const o = glassOptions({ pane: -3, floor: 3, spandrel: 2.5, room: 2.6, lit: 4, depth: 'deep' });
    expect(o.pane).toBe(0.4);
    expect(o.spandrel).toBe(1.5);
    expect(o.room).toBe(3);
    expect(o.lit).toBe(1);
    expect(o.depth).toBe(GLASS.depth);
    expect(glassOptions({ coat: 2 }).coat).toBe(0.6);
  });

  it('coats the glass: its mirror square on is the coat, its diffuse next to none', () => {
    const fs = roomGlassShader(physical(), { coat: 0.2 }).fragmentShader;
    // (three's mirror is mix(0.04, colour, metalness): the colour is solved for the coat)
    const scale = Number(fs.match(/vec3 rgCoat = .*\* (\d+\.\d+);/)[1]);
    const metal = Number(fs.match(/diffuseColor\.rgb = rgCoat;\s*metalnessFactor = (\d+\.\d+);/)[1]);
    expect(0.04 * (1 - metal) + scale * metal).toBeCloseTo(0.2, 3);
    expect(scale * (1 - metal)).toBeLessThan(0.02);
  });

  it('finds every place it hooks into, in three’s physical and standard shaders', () => {
    for (const shaders of [physical(), standard()]) {
      const out = roomGlassShader(shaders);
      expect(Object.values(out.swapped).every(Boolean)).toBe(true);
      // (each hook keeps its anchor, so the hooks after it still find theirs)
      for (const a of ['#include <common>', '#include <uv_vertex>', '#include <defaultnormal_vertex>', '#include <worldpos_vertex>']) expect(out.vertexShader).toContain(a);
      for (const a of ['#include <metalnessmap_fragment>', '#include <normal_fragment_maps>', '#include <emissivemap_fragment>']) expect(out.fragmentShader).toContain(a);
      // the rooms come after the material's roughness and metalness are known, and before the light is added up
      const fs = out.fragmentShader;
      expect(fs.indexOf('metalnessFactor = mix')).toBeGreaterThan(fs.indexOf('#include <metalnessmap_fragment>'));
      expect(fs.indexOf('totalEmissiveRadiance += rgLight')).toBeLessThan(fs.indexOf('#include <lights_physical_fragment>'));
    }
  });

  it('writes its numbers as GLSL floats, and leaves the spandrel out where there is none', () => {
    const fs = roomGlassShader(physical(), { pane: 2, floor: 4, spandrel: 0, depth: 5 }).fragmentShader;
    expect(fs).toContain('u / 2.0000');
    expect(fs).not.toContain('the spandrel: back-painted');
    expect(fs).not.toMatch(/[^\w.]\d+\s*\/\s*d\.z/); // (no int over a float)
    expect(roomGlassShader(physical(), { spandrel: 0.7 }).fragmentShader).toContain('the spandrel: back-painted');
  });

  it('chains after a material’s own hooks, with a key of its own for each set of numbers', () => {
    const m = new THREE.MeshPhysicalMaterial();
    const seen = [];
    m.onBeforeCompile = (sh) => {
      seen.push('own');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n// own');
    };
    m.customProgramCacheKey = () => 'own';
    roomGlass(m, { pane: 1.6 });
    const sh = { uniforms: {}, ...physical() };
    m.onBeforeCompile(sh, null);
    expect(seen).toEqual(['own']);
    expect(sh.fragmentShader).toContain('// own');
    expect(sh.fragmentShader).toContain('rgHash');
    const n = roomGlass(new THREE.MeshPhysicalMaterial(), { pane: 2.4 });
    expect(m.customProgramCacheKey()).toMatch(/^own\|roomGlass:/);
    expect(n.customProgramCacheKey()).not.toBe(m.customProgramCacheKey().replace(/^own/, ''));
    expect(m.userData.roomGlass.pane).toBe(1.6);
  });
});

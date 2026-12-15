import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { celShade } from './planetShading';

const FRAG = ['#include <common>', '#include <lights_physical_pars_fragment>', 'void main() {', '#include <lights_fragment_begin>', '#include <opaque_fragment>', '}'].join('\n');
const compiled = (mat) => {
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: FRAG };
  mat.onBeforeCompile(shader, null);
  return shader.fragmentShader;
};
const make = () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });

describe('the show’s planets’ shading', () => {
  it('draws the sun’s light in the show’s flat bands, and inks the limb', () => {
    const frag = compiled(celShade(make()));
    expect(frag).toContain('RE_Direct_Cel');
    expect(frag).toContain('#define RE_Direct RE_Direct_Cel');
    expect(frag).toMatch(/outgoingLight \*= 1\.0 - 0\.8 \* pow\(/);
  });

  it('keeps the drawing and leaves the light alone where the world is lit by its own star', () => {
    // (the owner, 2026-12-14: the show's worlds keep their art and take proper light)
    const frag = compiled(celShade(make(), { light: false }));
    expect(frag).not.toContain('RE_Direct_Cel');
    // (three's own light loop is still there for lib/three/bodyLight.js to hook after it)
    expect(frag).toContain('#include <lights_physical_pars_fragment>');
    expect(frag).toContain('#include <lights_fragment_begin>');
    // (the ink at the limb is the drawing's, and stays)
    expect(frag).toMatch(/outgoingLight \*= 1\.0 - 0\.8 \* pow\(/);
  });

  it('keeps the hooks already on the material, either way', () => {
    for (const opts of [undefined, { light: false }]) {
      const mat = make();
      mat.onBeforeCompile = (shader) => (shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n// first'));
      expect(compiled(celShade(mat, opts))).toContain('// first');
    }
  });

  it('compiles the two as two programs', () => {
    const a = celShade(make()).customProgramCacheKey();
    const b = celShade(make(), { light: false }).customProgramCacheKey();
    expect(a).not.toBe(b);
    expect(b).toMatch(/cel-art/);
  });
});

import { describe, expect, it } from 'vitest';
import { ORBIT_FADE, orbitRadii, orbits } from './stationOrbits';

describe('the home system’s orbits', () => {
  it('draws an orbit once, however many stations share it', () => {
    const positions = { a: [286, 0, 0], b: [0, 0, 286], c: [-202.23254, 0, 202.23254], d: [400, 0, 0], far: [9000, 0, 0] };
    const kind = (id) => (id === 'far' ? 'fandom' : 'core');
    const radii = orbitRadii(['a', 'b', 'c', 'd', 'far'], positions, kind);
    expect(radii.map((o) => Math.round(o.r))).toEqual([286, 400]);
  });

  it('is one draw of lines, a circle an orbit, fainter the further the eye is from it', () => {
    const lines = orbits();
    expect(lines.isLineSegments).toBe(true);
    const n = orbitRadii().length;
    expect(n).toBeGreaterThan(0);
    expect(lines.geometry.attributes.position.count).toBe(n * 256 * 2);
    expect(lines.material.transparent).toBe(true);
    expect(lines.material.depthWrite).toBe(false);
    expect(lines.material.vertexShader).toContain(`${ORBIT_FADE.toFixed(1)} * aRadius`);
    // the scene's `material.opacity` is what the line is drawn at
    lines.material.opacity = 0.012;
    lines.onBeforeRender();
    expect(lines.material.uniforms.uOpacity.value).toBe(0.012);
  });
});

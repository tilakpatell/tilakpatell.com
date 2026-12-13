import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DEPTH, buildFlyoverGalaxy } from './flyoverGalaxy';

const R = 252;
const positions = (g) => g.group.children.map((p) => p.geometry.getAttribute('position'));

describe('the flyover’s galaxy in depth', () => {
  it('fills the disc with clouds and stars, fewer on a small screen', () => {
    const g = buildFlyoverGalaxy(R);
    const [clouds, stars] = positions(g);
    expect(clouds.count).toBe(DEPTH.clouds);
    expect(stars.count).toBe(DEPTH.stars);
    const small = buildFlyoverGalaxy(R, { small: true });
    expect(positions(small)[0].count).toBe(Math.round(DEPTH.clouds * DEPTH.small));
    g.dispose();
    small.dispose();
  });

  it('keeps them within the disc, thick enough to fly in among, and the same every time', () => {
    const g = buildFlyoverGalaxy(R);
    for (const p of positions(g)) {
      let above = 0;
      let below = 0;
      for (let i = 0; i < p.count; i++) {
        expect(Math.hypot(p.getX(i), p.getZ(i))).toBeLessThan(R * 1.15);
        if (p.getY(i) > 10) above++;
        if (p.getY(i) < -10) below++;
      }
      // (some well above and some well below the height the ship skims at, SKIM: crossingFlyover.js)
      expect(above / p.count).toBeGreaterThan(0.02);
      expect(below / p.count).toBeGreaterThan(0.02);
    }
    const again = buildFlyoverGalaxy(R);
    expect(positions(again)[0].array).toEqual(positions(g)[0].array);
    g.dispose();
    again.dispose();
  });

  it('sizes its points for the lens and the view, and dims far clouds only low over the disc', () => {
    const g = buildFlyoverGalaxy(R);
    const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.3, 4000);
    camera.position.set(0, 300, 0);
    g.update(camera, new THREE.Vector2(1920, 1080));
    expect(g.clouds.uScale.value).toBeCloseTo(1080 / (2 * Math.tan((17 * Math.PI) / 180)), 6);
    expect(g.clouds.uMost.value).toBeCloseTo(DEPTH.most * 1080, 6);
    expect(g.clouds.uLow.value).toBe(0);
    camera.position.y = 10;
    g.update(camera, new THREE.Vector2(1920, 1080));
    expect(g.clouds.uLow.value).toBe(1);
    g.dispose();
  });

  it('draws no point faded to nothing, and each cloud only as far out as it has light', () => {
    const g = buildFlyoverGalaxy(R);
    const [clouds, stars] = g.group.children.map((p) => p.material);
    for (const m of [clouds, stars]) expect(m.vertexShader).toMatch(/if \(keep < [\d.]+\) \{ gl_PointSize = 0\.0;/);
    expect(g.clouds.uTrim.value).toBeLessThan(1);
    expect(g.stars.uTrim.value).toBe(1);
    expect(clouds.fragmentShader).toMatch(/smoothstep/);
    g.dispose();
  });

  it('takes itself off what it was put in, and lets go of what it made', () => {
    const g = buildFlyoverGalaxy(R);
    const parent = new THREE.Group();
    parent.add(g.group);
    let gone = 0;
    for (const p of g.group.children) {
      p.geometry.addEventListener('dispose', () => gone++);
      p.material.addEventListener('dispose', () => gone++);
    }
    g.dispose();
    expect(parent.children).toHaveLength(0);
    expect(gone).toBe(4);
  });
});

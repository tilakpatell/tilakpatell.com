import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBelt } from './belt';
import { BELT_DUST, FAR, FINES, createBeltDust, createFines, fineBodies, fineSize, finesFor, hgPhase, lambertPhase } from './beltFines';
import { HOME_BAND, RIM } from './layout';
import { SHIP } from './ship';

describe('a belt’s small bodies', () => {
  it('sizes them by the law: between the least and the most, a count over a size that goes as its −q', () => {
    expect(fineSize(0)).toBeCloseTo(FINES.least, 12);
    expect(fineSize(1)).toBeCloseTo(FINES.most, 9);
    let last = 0;
    for (let u = 0; u <= 1; u += 0.01) {
      const d = fineSize(u);
      expect(d).toBeGreaterThanOrEqual(last);
      expect(d).toBeGreaterThanOrEqual(FINES.least);
      expect(d).toBeLessThanOrEqual(FINES.most + 1e-9);
      last = d;
    }
    // (the share over a size D: (D^-q − most^-q) / (least^-q − most^-q); the sampler's inverse)
    const over = (d) => (d ** -FINES.q - FINES.most ** -FINES.q) / (FINES.least ** -FINES.q - FINES.most ** -FINES.q);
    for (const u of [0.1, 0.5, 0.9, 0.99]) expect(over(fineSize(u))).toBeCloseTo(1 - u, 9);
    // most are near the least: half of them under a third again of it
    expect(fineSize(0.5)).toBeLessThan(FINES.least * 1.34);
  });

  it('keeps the largest under the ship’s length: nothing flown through is bigger than the ship', () => {
    expect(FINES.most).toBeLessThan(SHIP.length ?? 0.26);
  });

  it('lights a speck by the share of its disc the sun lights', () => {
    expect(lambertPhase(1)).toBeCloseTo(1, 12); // the sun behind the eye
    expect(lambertPhase(-1)).toBeCloseTo(0, 12); // its night side
    expect(lambertPhase(0)).toBeCloseTo(1 / Math.PI, 12); // a half disc, side on
    let last = 0;
    for (let c = -1; c <= 1.0001; c += 0.02) {
      const p = lambertPhase(c);
      expect(p).toBeGreaterThanOrEqual(last - 1e-12);
      expect(p).toBeLessThanOrEqual(1);
      last = p;
    }
  });

  it('lights a speck by the H–G law: far dimmer off opposition than a Lambert ball', () => {
    expect(hgPhase(1)).toBeCloseTo(1, 12);
    const at = (deg) => hgPhase(Math.cos((deg * Math.PI) / 180));
    // (the law's own table, G = 0.15: 0.552 at 10°, 0.302 at 30°, 0.138 at 60°, 0.054 at 90°)
    expect(at(10)).toBeCloseTo(0.552, 2);
    expect(at(30)).toBeCloseTo(0.302, 2);
    expect(at(60)).toBeCloseTo(0.138, 2);
    expect(at(90)).toBeCloseTo(0.054, 2);
    let last = 1;
    for (let d = 0; d <= 179; d += 1) {
      expect(at(d)).toBeLessThanOrEqual(last + 1e-12);
      expect(at(d)).toBeGreaterThanOrEqual(0);
      last = at(d);
    }
    expect(at(90)).toBeLessThan(lambertPhase(0) / 5);
    expect(createFines({ band: HOME_BAND, tier: 'low', tones: ['#898277'] }).material.vertexShader).toContain('exp(-3.332 * pow(tanHalf, 0.631))');
  });

  it('sows them across the band as the rocks are, the same every time', () => {
    const a = fineBodies({ band: HOME_BAND, count: 4000, tones: ['#8b857c', '#6f6a63'] });
    const b = fineBodies({ band: HOME_BAND, count: 4000, tones: ['#8b857c', '#6f6a63'] });
    expect(a.position).toEqual(b.position);
    expect(a.size).toEqual(b.size);
    const width = HOME_BAND.outer - HOME_BAND.inner;
    let inBand = 0;
    for (let i = 0; i < 4000; i++) {
      const r = Math.hypot(a.position[i * 3], a.position[i * 3 + 2]);
      expect(r).toBeGreaterThan(HOME_BAND.inner - width * 0.13);
      expect(r).toBeLessThan(HOME_BAND.outer + width * 0.13);
      expect(Math.abs(a.position[i * 3 + 1])).toBeLessThanOrEqual(HOME_BAND.height / 2);
      expect(a.size[i]).toBeGreaterThanOrEqual(FINES.least * 0.999);
      expect(a.size[i]).toBeLessThanOrEqual(FINES.most * 1.001);
      if (r > HOME_BAND.inner && r < HOME_BAND.outer) inBand++;
    }
    expect(inBand / 4000).toBeGreaterThan(0.97);
    // (another band's are sized by its scale, as its rocks are)
    const rim = fineBodies({ band: RIM, count: 100, scale: 14 });
    expect(Math.max(...rim.size)).toBeLessThanOrEqual(FINES.most * 14 * 1.001);
  });

  it('draws fewer on a weaker chip and a small screen, never none', () => {
    expect(finesFor({ tier: 'high' })).toBeGreaterThan(finesFor({ tier: 'mid' }));
    expect(finesFor({ tier: 'mid' })).toBeGreaterThan(finesFor({ tier: 'low' }));
    expect(finesFor({ tier: 'low', small: true })).toBeGreaterThan(1000);
    expect(finesFor({ tier: 'high', small: true })).toBeLessThan(finesFor({ tier: 'high' }));
  });

  it('is one draw of points, its light already times its cover, writing no depth', () => {
    const points = createFines({ band: HOME_BAND, tier: 'low', tones: ['#8b857c'] });
    expect(points.isPoints).toBe(true);
    expect(points.geometry.attributes.position.count).toBe(finesFor({ tier: 'low' }));
    const m = points.material;
    expect(m.depthWrite).toBe(false);
    expect(m.blending).toBe(THREE.CustomBlending);
    expect(m.blendSrc).toBe(THREE.OneFactor);
    expect(m.blendDst).toBe(THREE.OneMinusSrcAlphaFactor);
    // the eye, in the belt's own turning frame, and the picture's height, each frame it is drawn
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1e5);
    camera.position.set(0, 300, 900);
    camera.updateMatrixWorld();
    points.rotation.y = Math.PI / 2;
    points.updateMatrixWorld();
    points.onBeforeRender({ getRenderTarget: () => ({ height: 720 }) }, null, camera);
    expect(m.uniforms.uEye.value.x).toBeCloseTo(-900, 6);
    expect(m.uniforms.uEye.value.y).toBeCloseTo(300, 6);
    expect(m.uniforms.uFocal.value).toBeCloseTo(360 / Math.tan((25 * Math.PI) / 180), 6);
    // the floor in the picture's own pixels: the same share of the screen at any sharpness
    expect(m.uniforms.uFloor.value).toBeCloseTo(FINES.floor, 9);
    points.onBeforeRender({ getRenderTarget: () => ({ height: 2160 }) }, null, camera);
    expect(m.uniforms.uFloor.value).toBeCloseTo(FINES.floor * 3, 9);
  });

  it('adds the dust as a trace of light over the band, and to the home belt alone', () => {
    const dust = createBeltDust({ band: HOME_BAND });
    expect(dust.material.blending).toBe(THREE.AdditiveBlending);
    expect(dust.material.depthWrite).toBe(false);
    expect(BELT_DUST.strength).toBeLessThan(0.01);
    const names = (b) => b.group.children.flatMap((o) => o.children).map((o) => o.name).filter((n) => n.startsWith('belt '));
    const home = createBelt({ count: 200 });
    expect(names(home)).toEqual(['belt fines', 'belt dust']);
    expect(home.group.children).toHaveLength(4); // (the four shapes, as beltCells.js draws them)
    const rim = createBelt({ count: 50, band: RIM, seed: 2049, scale: 14 });
    expect(names(rim)).toEqual(['belt fines']);
    home.dispose();
    rim.dispose();
  });

  it('draws the home belt’s rocks their own size where the ship is among them, smaller only far off', () => {
    expect(FAR.near).toBeLessThan(FAR.far);
    expect(FAR.least).toBeGreaterThan(0);
    expect(FAR.least).toBeLessThan(1);
    // (from anywhere in the band, a rock within the band's own width of the ship is its own size)
    expect(FAR.near * ((HOME_BAND.inner + HOME_BAND.outer) / 2)).toBeGreaterThan(HOME_BAND.outer - HOME_BAND.inner);
    const shaders = (band) => {
      const belt = createBelt({ count: 200, band });
      const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
      const material = belt.group.children[0].material;
      material.onBeforeCompile(shader, null);
      return { vertex: shader.vertexShader, key: material.customProgramCacheKey() };
    };
    expect(shaders(HOME_BAND).vertex).toContain('beltAway');
    expect(shaders(HOME_BAND).key).toContain('far-smaller');
    expect(shaders(RIM).vertex).not.toContain('beltAway');
  });
});

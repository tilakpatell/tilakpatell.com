import { describe, expect, it } from 'vitest';
import { PARTS, POINT, WIDE, flareWeight, occluded, pointLike } from './flare';

describe('the sun in the lens', () => {
  it('is full in the frame, gone past the edge', () => {
    expect(flareWeight({ ndc: [0, 0] })).toBe(1);
    expect(flareWeight({ ndc: [1.15, 0] })).toBe(0);
    expect(flareWeight({ ndc: [1.0, 0] })).toBeGreaterThan(0);
    expect(flareWeight({ ndc: [1.0, 0] })).toBeLessThan(1);
    expect(flareWeight({ ndc: [0, -1.3] })).toBe(0);
  });

  it('is a point’s: a disc that fills the frame has its spikes smeared out', () => {
    expect(pointLike(0)).toBe(1);
    expect(pointLike(0.06)).toBe(1);
    expect(pointLike(0.46)).toBeLessThan(0.3); // (the home sun from 3.8 of its radii)
    expect(pointLike(0.67)).toBeLessThan(pointLike(0.46)); // (and from the home stations)
    expect(flareWeight({ ndc: [0, 0], size: 0.46 })).toBeCloseTo(pointLike(0.46));
  });

  it('is a trace over the frame: no part past half of white, the streak no wider than the frame is high', () => {
    for (const [name, , size, [w], k] of PARTS) {
      expect(k, name).toBeLessThanOrEqual(0.5);
      expect(size * w, name).toBeLessThanOrEqual(0.5);
    }
    expect(PARTS.filter(([name]) => name === 'ghost').every(([, , , , k]) => k <= 0.1)).toBe(true);
  });

  it('is cut by occlusion', () => {
    expect(flareWeight({ ndc: [0, 0], occluded: 1 })).toBe(0);
    expect(flareWeight({ ndc: [0, 0], occluded: 0.5 })).toBeCloseTo(0.5);
  });

  it('a planet across the ray hides the star, softly at its limb', () => {
    const solids = [{ at: [0, 0, 5], r: 1 }];
    expect(occluded({ from: [0, 0, 0], to: [0, 0, 10], solids })).toBe(1);
    expect(occluded({ from: [0, 0, 0], to: [0, 3, 10], solids })).toBe(0);
    const limb = occluded({ from: [0, 0, 0], to: [0, 1.04 * 2, 10], solids }); // passes 1.02 r from the centre: inside the soft band
    expect(limb).toBeGreaterThan(0);
    expect(limb).toBeLessThan(1);
    expect(occluded({ from: [0, 0, 0], to: [0, 0, 10], solids: [] })).toBe(0);
  });

  it('only counts what’s between the eye and the star, not behind either', () => {
    expect(occluded({ from: [0, 0, 0], to: [0, 0, 10], solids: [{ at: [0, 0, 14], r: 1 }] })).toBe(0);
    expect(occluded({ from: [0, 0, 0], to: [0, 0, 10], solids: [{ at: [0, 0, -4], r: 1 }] })).toBe(0);
  });
});

describe('the flare’s sprites', () => {
  it('sit on the star even with the frame shifted for a panel', async () => {
    const THREE = await import('three');
    const { createFlare } = await import('./flare');
    // (canvases that take every call and draw nothing)
    const g = { addColorStop() {} };
    const canvas = { width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => (k === 'canvas' ? canvas : () => g), set: () => true }) };
    canvas.getContext = () => new Proxy({}, { get: (_, k) => (k === 'canvas' ? canvas : () => g), set: () => true });
    globalThis.document = { createElement: () => ({ ...canvas, getContext: canvas.getContext }) };
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 1000);
    camera.setViewOffset(1600, 900, 200, 0, 1280, 900); // (the picture shifted, as the overview leaves room for its panel)
    camera.updateMatrixWorld();
    const star = new THREE.Vector3(30, 12, -200);
    const ndc = star.clone().project(camera);
    const f = createFlare({ lens: true });
    camera.add(f.group);
    f.set({ ndc: [ndc.x, ndc.y], weight: 1, camera });
    // (one mesh: one draw for the whole flare)
    expect(f.group.children.length).toBe(1);
    const back = f.centres[0].clone().applyMatrix4(camera.matrixWorld).project(camera); // (the halo, along 1: on the star itself)
    expect(back.x).toBeCloseTo(ndc.x, 5);
    expect(back.y).toBeCloseTo(ndc.y, 5);
    const mesh = f.group.children[0];
    const atlas = mesh.material;
    const size = .032;
    f.set({ ndc: [ndc.x, ndc.y], weight: .4, size, camera, colour: '#ffe0ad' });
    const glow = mesh.material;
    expect(glow.uniforms.uSource.value.distanceTo(star.clone().normalize())).toBeLessThan(1e-8);
    expect(glow.uniforms.uSunSize.value).toBeCloseTo(size / camera.projectionMatrix.elements[5]);
    expect(glow.uniforms.uStrength.value).toBe(.4);
    expect(glow.uniforms.uTint.value.r).toBeGreaterThan(glow.uniforms.uTint.value.b);
    expect(mesh.geometry.drawRange.count).toBe(6);
    f.set({ ndc: [ndc.x, ndc.y], weight: 0, size, camera });
    expect(f.group.visible).toBe(false);
    f.set({ ndc: [ndc.x, ndc.y], weight: .8, size: size / 4, camera });
    expect(mesh.material).toBe(glow);
    expect(glow.uniforms.uSunSize.value).toBeCloseTo(size / 4 / camera.projectionMatrix.elements[5]);
    f.set({ ndc: [ndc.x, ndc.y], weight: 1, camera });
    expect(mesh.material).toBe(atlas);
    expect(mesh.geometry.drawRange.count).toBe(6 * PARTS.length);
    f.dispose();
    // (and without `lens`, as every scene has it: a star with no size is the glare too, at POINT, never the sprites)
    const plain = createFlare();
    camera.add(plain.group);
    plain.set({ ndc: [ndc.x, ndc.y], weight: 1, camera });
    const drawn = plain.group.children[0];
    expect(drawn.material.uniforms.uSunSize.value).toBe(POINT);
    expect(drawn.geometry.drawRange.count).toBe(6);
    // (the two wide skirts are a point's: kept for a sun from the ground, gone round a disc on the map, where they
    // stood as a grey veil; the fall at the limb is not under that fade)
    expect(POINT).toBeLessThan(WIDE.from);
    expect(WIDE.from).toBeLessThan(WIDE.to);
    const frag = drawn.material.fragmentShader;
    expect(frag).toContain(`float wide = 1. - smoothstep(${WIDE.from.toFixed(3)}, ${WIDE.to.toFixed(3)}, uSunSize);`);
    expect(frag).toContain('.46*exp(-z*.84) + wide * (.073*exp(-z*.077) + .008*exp(-z*.013))');
    plain.dispose();
    delete globalThis.document;
  });
});

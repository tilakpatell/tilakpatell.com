import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHash } from 'node:crypto';
import { CLASSIC, classicWith } from './landingClassic';
import { PUFFS, drawLandingWith, puffsWith } from './landing';
import { makeLanding } from '../landing';

const tile = new THREE.DataTexture(new Uint8Array(64 * 64), 64, 64, THREE.RedFormat);
tile.image.data.fill(128);

describe('the classic look’s puffs', () => {
  it('keeps CLASSIC’s own colours baked in, as they were', () => {
    const m = CLASSIC.puffs(tile);
    expect(m.fragmentShader).toContain('vec3 smoke = mix(vec3(0.08, 0.08, 0.085), vec3(0.34, 0.34, 0.36), top);');
    expect(m.fragmentShader).toContain('vec3 dust = mix(vec3(0.3, 0.24, 0.17), vec3(0.62, 0.53, 0.4), top);');
    expect(m.fragmentShader).toContain('vec3 white = mix(vec3(0.7, 0.73, 0.78), vec3(1.0), top);');
    expect(m.uniforms.smokeTop).toBeUndefined();
  });

  it('draws classicWith’s in the colours given, as uniforms, the rest of the look the same', () => {
    const look = classicWith({ smoke: '#202020', dust: '#a08050', cloud: '#c0d0e0' });
    const m = look.puffs(tile);
    expect(m.uniforms.smokeTop.value.equals(new THREE.Color('#202020'))).toBe(true);
    expect(m.uniforms.dustTop.value.equals(new THREE.Color('#a08050'))).toBe(true);
    expect(m.uniforms.cloudTop.value.equals(new THREE.Color('#c0d0e0'))).toBe(true);
    expect(m.fragmentShader).toContain('mix(dustTop * 0.50, dustTop, top)');
    expect(m.fragmentShader).not.toContain('vec3(0.62, 0.53, 0.4)');
    expect(m.vertexShader).toContain('vEye = -mvPosition.z;');
    expect(m.fragmentShader).toContain('smoothstep(near.x, near.y, vEye)');
    expect(m.uniforms.near.value.toArray()).toEqual([4, 26]);
    expect(CLASSIC.puffs(tile).vertexShader).not.toContain('vEye');
    expect(look.furrow).toBe(CLASSIC.furrow); // (no furrow colour given: CLASSIC's own)
    expect(m.uniforms.edge.value).toBe(0);
    expect(m.uniforms.tile.value).toBe(tile);
  });
});

describe('the classic look’s furrow', () => {
  const grained = new THREE.DataTexture(new Uint8Array(64 * 64), 64, 64, THREE.RedFormat);
  for (let i = 0; i < grained.image.data.length; i++) grained.image.data[i] = (i * 37 + (i >> 6) * 11) % 256;
  const bytes = (m) =>
    JSON.stringify({ px: Array.from(m.map.image.data), w: m.map.image.width, h: m.map.image.height, rep: m.map.repeat.toArray(), cs: m.map.colorSpace, mat: [m.transparent, m.depthWrite, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.type] });

  it('keeps CLASSIC’s own brown, byte for byte', () => {
    expect(createHash('sha256').update(bytes(CLASSIC.furrow(grained))).digest('hex')).toBe('9dd96cd549ced514ff9f121773e180bf0991f9a8509bf8ca0ed3bbfb5f7a5f49');
  });

  it('ploughs classicWith’s in the colour given, sRGB, its shape CLASSIC’s', () => {
    const m = classicWith({ furrow: '#8090a0' }).furrow(grained);
    const c = CLASSIC.furrow(grained);
    expect(m.map.colorSpace).toBe(THREE.SRGBColorSpace);
    const px = m.map.image.data;
    let top = 0;
    for (let i = 0; i < px.length; i += 4) {
      expect(px[i + 3]).toBe(c.map.image.data[i + 3]); // (the same ragged edge)
      expect(px[i]).toBeLessThanOrEqual(0x80);
      expect(px[i + 2]).toBeGreaterThan(px[i]); // (its hue, not CLASSIC's brown)
      top = Math.max(top, px[i + 2]);
    }
    expect(top).toBeGreaterThan(0xa0 * 0.9);
    expect(classicWith({ furrow: 'brown' }).furrow).toBe(CLASSIC.furrow);
  });
});

describe('a landing drawn with no ship of its own', () => {
  const ground = () => 0;
  const landing = makeLanding({
    ground,
    stand: (at) => ({ walker: { at: [at[0] + 10, at[2]], yaw: 0 }, end: { at: [at[0], at[1] + 20, at[2] + 30], look: at, fov: 50 } }),
    crash: {
      hit: [0, 0],
      out: 150,
      v: [0, -30, -70],
      camera: ({ impact }) => ({ back: () => 20, up: () => 8, side: () => 4, w: () => 4, watch: null, fov: 52, impact }),
    },
  });

  it('draws the puffs and the furrow alone, ready at once, from the plan it is handed', async () => {
    const scene = new THREE.Group();
    const plan = landing.landingPlan('crash');
    const d = drawLandingWith(CLASSIC, { scene, renderer: null, landing, outcome: 'crash', ground, ship: false, plan, tier: 'mid' });
    await d.ready;
    expect(d.ship).toBeNull();
    expect(d.plan).toBe(plan);
    expect(scene.children.map((o) => o.name)).toContain('landing:puffs');
    expect(scene.children.some((o) => o.name === 'landing:ship')).toBe(false);
    d.seek(plan.impact + 1);
    expect(d.step(0)).toEqual(landing.landingAt(plan, plan.impact + 1).camera);
    d.dispose();
    expect(scene.children.length).toBe(0);
  });
});

describe('a furrow on ground that folds under it', () => {
  // (a rounded crest the plough runs along, on a slope: the strip's middle over the crest)
  const ground = (x, z) => -0.05 * x * x + 0.2 * z;
  const landing = makeLanding({
    ground,
    stand: (at) => ({ walker: { at: [at[0] + 10, at[2]], yaw: 0 }, end: { at: [at[0], at[1] + 20, at[2] + 30], look: at, fov: 50 } }),
    crash: {
      hit: [0, 0],
      out: 150,
      v: [0, -30, -70],
      camera: ({ impact }) => ({ back: () => 20, up: () => 8, side: () => 4, w: () => 4, watch: null, fov: 52, impact }),
    },
  });
  // the most the ground rises over the strip, read over each of its triangles
  const rise = (across) => {
    const scene = new THREE.Group();
    const d = drawLandingWith(CLASSIC, { scene, renderer: null, landing, outcome: 'crash', ground, ship: false, plan: landing.landingPlan('crash'), tier: 'mid', ...(across ? { across } : {}) });
    const geo = scene.getObjectByName('landing:furrow').geometry;
    const p = geo.attributes.position.array;
    const ix = geo.index.array;
    let worst = -Infinity;
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
      for (const [u, v] of [[1 / 3, 1 / 3], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
        const q = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v);
        worst = Math.max(worst, ground(q[0], q[2]) - q[1]);
      }
    }
    const count = p.length / 3;
    d.dispose();
    return { worst, count, points: landing.scarOf(landing.landingPlan('crash')).length };
  };

  it('keeps every vertex across on the ground, and the ground under the strip', () => {
    const nine = rise(9);
    expect(nine.count).toBe(nine.points * 9);
    expect(nine.worst).toBeLessThan(0);
    // (two across, a flat world's, as every world's furrow is unless it asks: the crest through it)
    const two = rise();
    expect(two.count).toBe(two.points * 2);
    expect(two.worst).toBeGreaterThan(0.5);
  });
});

describe('the puffs alone', () => {
  it('are the landing’s own puffs, as many as the tier draws, in the same look, gone when let go', () => {
    const scene = new THREE.Group();
    const p = puffsWith(CLASSIC, { scene, tier: 'low' });
    expect(p.count).toBe(PUFFS.low);
    expect(p.mesh.name).toBe('landing:puffs');
    expect(p.mesh.parent).toBe(scene);
    expect(p.mesh.material.fragmentShader).toBe(CLASSIC.puffs(tile).fragmentShader);
    p.set([{ at: [1, 2, 3], size: 4, opacity: 0.5, turn: 1, kind: 'dust' }]);
    expect(p.mesh.count).toBe(1);
    p.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

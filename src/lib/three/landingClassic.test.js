import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CLASSIC, classicWith } from './landingClassic';
import { drawLandingWith } from './landing';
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
    expect(look.furrow).toBe(CLASSIC.furrow);
    expect(m.uniforms.edge.value).toBe(0);
    expect(m.uniforms.tile.value).toBe(tile);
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

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blastMaterial, createExplosions, sparkMaterial } from './explosions';
import { bbTable } from './fx/blastCore';

const META = { name: 'vacuum-fighter-1', frames: 48, fps: 30, cols: 7, rows: 7, halfWidth: 1.6, light: 1, motion: 0.01, top: 1.6, curve: { heat: Array.from({ length: 48 }, (_, i) => Math.max(0, 1 - i / 20)), temp: Array.from({ length: 48 }, (_, i) => Math.max(0, 1 - i / 30)) } };
const LIBRARY = { vacuum: { fighter: [1], freighter: [], section: [] } };
const fake = () => {
  const asked = [];
  const load = (name, level) => {
    asked.push([name, level]);
    return Promise.resolve({ pos: new THREE.Texture(), neg: new THREE.Texture(), mv: new THREE.Texture(), meta: META });
  };
  return { asked, load };
};

describe('explosions', () => {
  it('loads its family’s takes at its level’s size', async () => {
    const { asked, load } = fake();
    const fx = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, level: 'ultra' });
    expect(await fx.ready).toBe(1);
    expect(asked).toEqual([['vacuum-fighter-1', 'ultra']]);
    const small = fake();
    createExplosions({ parent: new THREE.Group(), load: small.load, library: LIBRARY, small: true });
    expect(small.asked[0][1]).toBe('low');
  });

  it('plays a blast through its baked frames and is gone after its last', async () => {
    const { load } = fake();
    const fx = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, pool: 3 });
    await fx.ready;
    fx.burst(new THREE.Vector3(4, 0, 0), 0.4);
    fx.update(0.1);
    const blast = fx.meshes.find((m) => m.name === 'blast' && m.visible);
    expect(blast).toBeTruthy();
    expect(blast.material.uniforms.uTileA.value.x).toBeGreaterThan(0); // (three frames in)
    // (2.2 times its size across, on a card the bake's half width over its gas's radius)
    expect(blast.material.uniforms.uRadius.value).toBeCloseTo(1.1 * 0.4 * 1.6, 6);
    fx.update(1.7);
    expect(fx.active).toBe(0);
    expect(fx.meshes.every((m) => !m.visible)).toBe(true);
  });

  it('says what each live blast lights, from its baked heat, brightest at first and gone as it cools', async () => {
    const { load } = fake();
    const fx = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, pool: 3 });
    await fx.ready;
    fx.burst(new THREE.Vector3(4, 0, 0), 0.8);
    fx.update(0.02);
    const early = fx.glows();
    expect(early).toHaveLength(1);
    expect(early[0].at.x).toBe(4);
    expect(early[0].size).toBe(0.8);
    expect(early[0].strength).toBeGreaterThan(1.7);
    const strength = early[0].strength;
    fx.update(0.4);
    expect(fx.glows()[0].strength).toBeLessThan(strength);
    fx.update(0.6);
    expect(fx.glows()).toEqual([]);
  });

  it('bursts on every level: pop is lighter, not nothing', async () => {
    const { load } = fake();
    const fx = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY });
    await fx.ready;
    fx.setMode('pop');
    fx.burst(new THREE.Vector3(1, 2, 3), 0.8);
    fx.update(0.1);
    expect(fx.active).toBe(1);
    expect(fx.meshes.filter((m) => m.visible)).toHaveLength(2);
    const sparks = fx.meshes.find((m) => m.name === 'blast-sparks');
    const full = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY });
    await full.ready;
    full.burst(new THREE.Vector3(1, 2, 3), 0.8);
    full.update(0.1);
    expect(sparks.geometry.instanceCount).toBeLessThan(full.meshes.find((m) => m.name === 'blast-sparks').geometry.instanceCount);
  });

  it('its sparks fly straight and never slow in vacuum', async () => {
    const { load } = fake();
    const fx = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, pool: 1 });
    await fx.ready;
    fx.burst(new THREE.Vector3(0, 0, 0), 0.5);
    fx.update(0.2);
    const head = fx.meshes.find((m) => m.name === 'blast-sparks').geometry.getAttribute('aHead');
    const at1 = new THREE.Vector3().fromBufferAttribute(head, 0).length();
    fx.update(0.2);
    const at2 = new THREE.Vector3().fromBufferAttribute(head, 0).length();
    expect(at2 / at1).toBeCloseTo(2, 4);
  });

  it('pools its blasts: one draw each and one for all the sparks, all gone after', async () => {
    const parent = new THREE.Group();
    const { load } = fake();
    const fx = createExplosions({ parent, load, library: LIBRARY, pool: 3 });
    await fx.ready;
    expect(fx.meshes).toHaveLength(4);
    fx.burst(new THREE.Vector3(0, 0, 0), 0.8);
    fx.burst(new THREE.Vector3(5, 0, 0), 0.2);
    fx.update(0.2);
    expect(fx.active).toBe(2);
    expect(fx.meshes.filter((m) => m.visible)).toHaveLength(3); // (two blasts and the sparks)
    // a fourth burst takes the oldest's place
    for (let i = 0; i < 4; i++) fx.burst(new THREE.Vector3(i, 0, 0), 0.5);
    fx.update(0.01);
    expect(fx.active).toBe(3);
    fx.update(2);
    expect(fx.active).toBe(0);
    expect(fx.meshes.every((m) => !m.visible)).toBe(true);
    fx.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('a blast whose take never loads draws nothing and is let go', () => {
    const fx = createExplosions({ parent: new THREE.Group(), load: () => Promise.reject(new Error('offline')), library: LIBRARY });
    fx.burst(new THREE.Vector3(), 0.5);
    fx.update(0.1);
    expect(fx.meshes.find((m) => m.name === 'blast').visible).toBe(false);
    fx.update(2.5);
    expect(fx.active).toBe(0);
  });

  it('declares in each fragment shader the matrices three gives only the vertex shader', () => {
    // (three's fragment prefix has viewMatrix and cameraPosition, not these: an undeclared one fails to compile)
    for (const m of [blastMaterial(bbTable()), sparkMaterial(bbTable())]) {
      for (const name of ['projectionMatrix', 'modelViewMatrix', 'modelMatrix', 'normalMatrix']) {
        if (new RegExp(`\\b${name}\\b`).test(m.fragmentShader)) expect(m.fragmentShader).toMatch(new RegExp(`uniform\\s+(highp\\s+)?mat[34]\\s+${name}\\b`));
      }
    }
  });

  it('is as big and as slow as the dead ship’s fireball, in metres, for a take that states its size', async () => {
    const meta = { ...META, extentMetres: [36.5, 36.5, 36.5], radiusMetres: 11.4 };
    const load = () => Promise.resolve({ pos: new THREE.Texture(), neg: new THREE.Texture(), mv: new THREE.Texture(), meta });
    // (sizes in metres here: one unit a metre)
    const fx = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, pool: 2, metresOf: (size) => size });
    await fx.ready;
    fx.burst(new THREE.Vector3(), 7.24); // a TIE
    fx.burst(new THREE.Vector3(), 90); // a GR-75
    fx.update(0.5);
    const [tie, gr75] = fx.meshes.filter((m) => m.name === 'blast').map((m) => m.material.uniforms);
    expect(tie.uRadius.value).toBeGreaterThan(18.25 * 0.99);
    expect(tie.uRadius.value).toBeLessThan(18.25 * 1.01);
    expect(gr75.uRadius.value).toBeCloseTo((18.25 * 90) / 11.4, -1);
    // half a second in, the TIE's fireball is well along and the GR-75's has barely begun
    expect(fx.active).toBe(2);
    fx.update(1.5); // two seconds: the TIE's is over, the GR-75's is not
    expect(fx.active).toBe(1);
  });

  it('draws each frame’s tile at its own scale on a card as wide as the wider frame it blends', async () => {
    const meta = { ...META, extentMetres: [20, 20, 36], radiusMetres: 11.4, frameMetres: Array.from({ length: 48 }, (_, i) => Math.min(20, 6 + i)) };
    const load = () => Promise.resolve({ pos: new THREE.Texture(), neg: new THREE.Texture(), mv: new THREE.Texture(), meta });
    const fx = createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, pool: 1, metresOf: (size) => size });
    await fx.ready;
    fx.burst(new THREE.Vector3(), 7.24);
    fx.update(0.001);
    const u = fx.meshes.find((m) => m.name === 'blast').material.uniforms;
    // frames 0 and 1, 6 m and 7 m across: a card 7 m across (times the jitter's pace, not its size)
    expect(u.uRadius.value).toBeCloseTo(3.5, 1);
    expect(u.uScaleA.value).toBeCloseTo(7 / 6, 2);
    expect(u.uScaleB.value).toBe(1);
    fx.update(1.2); // later, both frames 20 m across
    expect(u.uScaleA.value).toBe(1);
    expect(u.uRadius.value).toBeCloseTo(10, 1);
  });
});

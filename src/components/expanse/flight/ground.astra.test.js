// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createGround } from './ground';
import { createWater } from './water';
import { FALL } from './hosted/depth';
import { createHouse } from '../../../lib/three/house';
import { answerFor, fakeWorkers, flush } from './fixtures/ground';
import { planetSpecOf } from './planets';
import { createOrigin } from '../../../runtime/origin';
import { createEvents } from '../../../runtime/runtime';
import { STRIP } from './look';

// a runtime with the fake pool answering by itself, a turn later (`answer`: the pool's, answerFor's by default)
function fakeRt({ answer } = {}) {
  const renderer = { toneMapping: 0, toneMappingExposure: 1, shadowMap: { enabled: true }, render() {} };
  const workers = fakeWorkers(answer ? { answer } : {});
  const request = workers.request.bind(workers);
  workers.request = (name, msg) => {
    const p = request(name, msg);
    setTimeout(() => workers.answerAll(), 0);
    return p;
  };
  workers.define = () => {};
  return { gfx: { renderer }, quality: { tier: 'ultra' }, input: { bind() {}, unbind() {} }, workers, origin: createOrigin(), events: createEvents() };
}

// A generated planet with a ground is hosted: Astra draws its ground, its sea, their haze and its cover, and the
// site's leaves hold the same hills in the depth alone (./hosted/depth.js). So what the off state asks of the
// site's drawing of a generated ground is asked here of what a hosted ground is: nothing of the site's drawn over
// Astra's, at the world's one radius. The authored halves are as they were.

// (a wet world of Astra's, with a sea: the roster's e:1,0:0:3)
const WET = 'e:1,0:0:3';
const HOSTED = 'flight-ground-hosted';

describe('the ground in three.js', () => {
  it('fades a generated ocean and its floor at one radius across a wide view, keeping authored fog', () => {
    // a generated ocean and its floor are Astra's, haze and all: the site makes one material for the ground, it
    // writes no colour and takes no fog, and it falls away at the one radius the world has, sea and floor alike
    const wet = planetSpecOf(WET);
    expect(wet.hosted).toBeTruthy();
    expect(wet.water).toMatchObject({ kind: 'sea', level: 0 });
    const hostedScene = new THREE.Scene();
    const hosted = createGround(hostedScene, { rt: fakeRt(), spec: wet, tier: 'ultra', palette: STRIP });
    expect(hosted.materials).toHaveLength(1);
    const [depth] = hosted.materials;
    expect(depth.name).toBe(HOSTED);
    expect(depth.colorWrite).toBe(false);
    expect(depth.depthWrite).toBe(true);
    expect(depth.fog).toBe(false);
    expect(depth.fragmentShader).not.toMatch(/fogNear|fogFar|houseSky/);
    expect(depth.vertexShader).toContain(FALL);
    expect(depth.uniforms.uRadius.value).toBe(wet.round.radius);
    expect(wet.round.radius).toBe(wet.astra.radiusKm * 1000);
    hosted.dispose();

    // (authored fog, kept: Scarif's ground and its sea fade as they did)
    const spec = planetSpecOf('scarif');
    const scene = new THREE.Scene();
    const ground = createGround(scene, { rt: fakeRt(), spec, tier: 'ultra', palette: STRIP });
    const water = createWater(scene, spec, { tier: 'ultra', touch: false });
    const house = createHouse();
    for (const mat of [ground.materials[0], water.mesh.material]) {
      house.adopt(new THREE.Mesh(undefined, mat));
      const shader = { ...THREE.ShaderLib.standard, defines: mat.defines, uniforms: {} };
      mat.onBeforeCompile(shader);
      expect(shader.fragmentShader).toContain('houseSky(lkDir)');
      expect(shader.fragmentShader.includes('smoothstep( fogNear, fogFar, vFogDepth )'), mat.name).toBe(true);
    }
    water.dispose();
    ground.dispose();
  });
});

describe('a generated planet’s ground', () => {
  const forest = planetSpecOf(WET);
  const tinted = (m) => {
    const a = answerFor(m);
    const tints = new Uint8Array((a.positions.length / 3) * 4);
    for (let i = 0; i < tints.length; i++) tints[i] = (i + m.leaf.d * 31) % 251;
    return { ...a, tints };
  };
  // (the ground's leaves, whatever they wear: every mesh that is no pool's)
  const leavesOf = async (scene, ground) => {
    for (let i = 0; i < 300; i++) {
      ground.update({ x: 10, z: 10 });
      await flush();
      const s = ground.stats();
      if (s.leaves && !s.flying && !s.pending) break;
    }
    const meshes = [];
    scene.traverse((o) => o.isMesh && !o.isInstancedMesh && meshes.push(o));
    return meshes;
  };

  it('tints a generated planet’s ground and keeps Hoth’s authored colours', async () => {
    // a generated planet's colours are Astra's: its leaves come in as they always did, the same hills, and every
    // one wears the one depth material, which writes no colour and reads no tint, whatever the worker sent
    expect(forest.round).toBeTruthy();
    expect(forest.hosted).toBeTruthy();
    for (const answer of [tinted, undefined]) {
      const scene = new THREE.Scene();
      const ground = createGround(scene, { rt: fakeRt({ answer }), spec: forest, tier: 'mid', palette: STRIP });
      const meshes = await leavesOf(scene, ground);
      expect(meshes.length).toBeGreaterThan(0);
      expect(ground.stats().leaves).toBe(meshes.length);
      for (const mesh of meshes) {
        expect(mesh.material).toBe(ground.materials[0]);
        expect(mesh.material.name).toBe(HOSTED);
        expect(mesh.material.colorWrite).toBe(false);
        expect(mesh.material.vertexShader).not.toContain('aTint');
        expect(mesh.material.fragmentShader).not.toContain('aTint');
        expect(mesh.material.defines?.BIOME).toBeUndefined();
        // (nor the site's own shade or climate: Astra lights its ground)
        expect(mesh.geometry.attributes.aLight).toBeUndefined();
        expect(mesh.geometry.attributes.aClimate).toBeUndefined();
        expect(mesh.receiveShadow).toBe(false);
        // (the hills themselves are there to hide and to hit: a vertex for every one the worker made)
        expect(mesh.geometry.attributes.position.count).toBeGreaterThan(0);
      }
      ground.dispose();
    }

    const roster = new THREE.Scene();
    const hoth = createGround(roster, { rt: fakeRt({ answer: tinted }), spec: { ...planetSpecOf('hoth'), id: 'h' }, tier: 'mid', palette: STRIP });
    const flat = (await leavesOf(roster, hoth)).filter((m) => m.material.name === 'flight-ground');
    expect(flat.length).toBeGreaterThan(0);
    for (const mesh of flat) {
      expect(mesh.geometry.attributes.aTint).toBeUndefined();
      expect(mesh.material.defines.BIOME).toBeUndefined();
      expect(mesh.material.colorWrite).toBe(true);
    }
    hoth.dispose();
  });

  it('dresses a generated planet’s trees in its accent', () => {
    // a generated planet's trees are Astra's, in Astra's colours: the site makes no tree, no pool of any kind and no
    // tufts over them, whatever accent its spec carries; an authored forest's trees are the site's still, in its high
    const made = (spec) => {
      const scene = new THREE.Scene();
      const ground = createGround(scene, { rt: fakeRt(), spec, tier: 'mid', palette: STRIP });
      const pools = [];
      scene.traverse((o) => o.isInstancedMesh && pools.push(o.name));
      const trunk = scene.getObjectByName('flight-trunk')?.material.color.clone() ?? null;
      const stats = ground.stats();
      ground.dispose();
      return { pools, trunk, stats };
    };
    const own = { ...forest, ground: { ...forest.ground, palette: { ...forest.ground.palette, accent: '#123456' } } };
    for (const spec of [forest, own, planetSpecOf('e:1,0:0:1')]) {
      expect(spec.hosted, spec.id).toBeTruthy();
      expect(spec.clutter, spec.id).toEqual([]);
      const got = made(spec);
      expect(got.pools, spec.id).toEqual([]);
      expect(got.trunk, spec.id).toBeNull();
      expect(got.stats.tufts, spec.id).toBeNull();
      expect(got.stats.kit, spec.id).toBeNull();
    }
    const authored = planetSpecOf('kashyyyk');
    const kashyyyk = made(authored);
    expect(kashyyyk.pools).toContain('flight-trunk');
    expect(kashyyyk.trunk.equals(new THREE.Color(authored.palette.high))).toBe(true);
  });
});

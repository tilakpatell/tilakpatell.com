import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TRIES, createGroundCore, wholeAnswer } from './groundCore';
import { createGround, heroOf } from './ground';
import { createWater } from './water';
import { createHouse } from '../../../lib/three/house';
import flight from './module';
import { answerFor, fakeSink, fakeWorkers, flush, settle, spec } from './fixtures/ground';
import { MAX_DEPTH, keyOf, sizeAt } from '../../../lib/land/flight/quadtree';
import { rowSpecOf as planetSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';
import { createOrigin } from '../../../runtime/origin';
import { createEvents } from '../../../runtime/runtime';
import { STRIP } from './look';
import { CLUTTER_KINDS } from '../../../lib/land/flight/leafMesh';

// the leaf under (x, z) at the finest depth, and its parent
const under = (x, z, d = MAX_DEPTH) => keyOf(d, Math.floor(x / sizeAt(d)), Math.floor(z / sizeAt(d)));

describe('an answer the ground takes', () => {
  const msg = { key: 'k', leaf: { size: 256, d: 6, x0: 0, z0: 0 }, n: 9 };
  it('is whole: every buffer its length, every number finite', () => {
    expect(wholeAnswer(answerFor(msg), 9)).toBe(true);
    expect(wholeAnswer(answerFor(msg), 33)).toBe(false);
    expect(wholeAnswer({ ...answerFor(msg), heights: new Float32Array(3) }, 9)).toBe(false);
    const nan = answerFor(msg);
    nan.positions[4] = NaN;
    expect(wholeAnswer(nan, 9)).toBe(false);
    const inf = answerFor(msg);
    inf.clutter = new Float32Array([1, Infinity, 1, 0, 1, 0]);
    expect(wholeAnswer(inf, 9)).toBe(false);
    const far = answerFor(msg);
    far.indices[0] = 1e6;
    expect(wholeAnswer(far, 9)).toBe(false);
    expect(wholeAnswer(null, 9)).toBe(false);
    // (High's leaf, with its own shade: two bytes a vertex, or it is not whole)
    const verts = 9 * 9 + 4 * 9 - 4;
    expect(wholeAnswer({ ...answerFor(msg), light: new Uint8Array(verts * 2) }, 9)).toBe(true);
    expect(wholeAnswer({ ...answerFor(msg), light: new Uint8Array(verts) }, 9)).toBe(false);
    expect(wholeAnswer({ ...answerFor(msg), light: new Float32Array(verts * 2) }, 9)).toBe(false);
  });

  it('is whole with its tints: four bytes a vertex, or none', () => {
    const verts = 81 + 32;
    expect(wholeAnswer({ ...answerFor(msg), tints: null }, 9)).toBe(true);
    expect(wholeAnswer({ ...answerFor(msg), tints: new Uint8Array(verts * 4) }, 9)).toBe(true);
    expect(wholeAnswer({ ...answerFor(msg), tints: new Uint8Array(verts * 4 - 4) }, 9)).toBe(false);
    expect(wholeAnswer({ ...answerFor(msg), tints: new Float32Array(verts * 4) }, 9)).toBe(false);
  });
});

describe('the ground when a leaf goes wrong', () => {
  it('drops an answer not whole, asks once more, then gives the leaf up until a reset', async () => {
    const bad = under(10, 10);
    const workers = fakeWorkers({ answer: (m) => (m.key === bad ? { ...answerFor(m), heights: new Float32Array([NaN]) } : answerFor(m)) });
    const warned = [];
    const core = createGroundCore({ workers, sink: fakeSink(), spec, tier: 'ultra', warn: (t) => warned.push(t) });
    await settle(core, workers, { x: 10, z: 10 });
    expect(workers.asked.filter((m) => m.key === bad)).toHaveLength(TRIES.bad);
    expect(core.stats().failed).toBe(1);
    expect(warned).toHaveLength(1);
    // (and not again, however long it flies there)
    for (let i = 0; i < 20; i++) core.update({ x: 10, z: 10 });
    expect(workers.asked.filter((m) => m.key === bad)).toHaveLength(TRIES.bad);
  });

  it('asks again when its worker dies; three in a row warn once and leave the coarser ground under it', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    const warned = [];
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra', warn: (t) => warned.push(t) });
    // the ground in at one place, then a few leaves on: the ground there splits
    await settle(core, workers, { x: 10, z: 10 });
    const at = { x: 10 + sizeAt(MAX_DEPTH) * 7, z: 10 };
    const doomed = under(at.x, at.z);
    // its worker dies on it every time (the pool settles the job null and makes another)
    const answerAll = workers.answerAll.bind(workers);
    workers.answerAll = () => {
      const job = workers.jobs.get(doomed);
      if (job) {
        workers.jobs.delete(doomed);
        job.resolve(null);
      }
      answerAll();
    };
    await settle(core, workers, at);
    expect(workers.asked.filter((m) => m.key === doomed)).toHaveLength(TRIES.error);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toMatch(doomed);
    // no hole: one drawn leaf covers the ship's ground, and it is coarser than the one given up on
    const shown = [...sink.meshes.values()].filter((m) => m.visible).map((m) => m.leaf);
    const over = shown.filter((l) => at.x >= l.x0 && at.x < l.x0 + l.size && at.z >= l.z0 && at.z < l.z0 + l.size);
    expect(over).toHaveLength(1);
    expect(over[0].d).toBeLessThan(MAX_DEPTH);
    expect(Number.isFinite(core.heightUnder(at.x, at.z))).toBe(true);
  });
});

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

describe('the ground in three.js', () => {
  it('fades a generated ocean and its floor at one radius across a wide view, keeping authored fog', () => {
    for (const id of ['e:1,0:1:1', 'scarif']) {
      const spec = planetSpecOf(id);
      const scene = new THREE.Scene();
      const ground = createGround(scene, { rt: fakeRt(), spec, tier: 'ultra', palette: STRIP });
      const water = createWater(scene, spec, { tier: 'ultra', touch: false });
      const house = createHouse();
      for (const mat of [ground.materials[0], water.mesh.material]) {
        house.adopt(new THREE.Mesh(undefined, mat));
        const shader = { ...THREE.ShaderLib.standard, defines: mat.defines, uniforms: {} };
        mat.onBeforeCompile(shader);
        expect(shader.fragmentShader).toContain('houseSky(lkDir)');
        // A plain sea has only four vertices. Measure its distance per pixel.
        const depth = id === 'scarif' ? 'vFogDepth' : 'length( vViewPosition )';
        expect(shader.fragmentShader.includes(`smoothstep( fogNear, fogFar, ${depth} )`), mat.name).toBe(true);
      }
      water.dispose();
      ground.dispose();
    }
  });

  it('frees a dropped leaf’s geometry and its clutter slots', async () => {
    const rt = fakeRt();
    const scene = new THREE.Scene();
    const ground = createGround(scene, { rt, spec: { ...planetSpecOf('hoth'), id: 'g' }, tier: 'ultra', palette: STRIP });
    const fly = async (x, z) => {
      for (let i = 0; i < 300; i++) {
        ground.update({ x, z });
        await flush();
        const s = ground.stats();
        if (!s.flying && !s.pending && i > 2) break;
      }
      ground.update({ x, z });
    };
    await fly(10, 10);
    const before = ground.stats();
    expect(before.geometries).toBe(before.leaves);
    expect(before.clutter).toBeGreaterThan(0);
    // far off: every leaf of the first place goes, and its clutter with it
    await fly(300000, 300000);
    const after = ground.stats();
    expect(after.geometries).toBe(after.leaves);
    const drawn = (name) => {
      const m = scene.getObjectByName(name);
      const zero = new THREE.Matrix4();
      let n = 0;
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, zero);
        if (zero.elements[0] !== 0) n++;
      }
      return n;
    };
    expect(drawn('flight-rock') + drawn('flight-spire') + drawn('flight-debris')).toBe(after.clutter);
    ground.dispose();
    expect(ground.stats().geometries).toBe(0);
    expect(ground.stats().clutter).toBe(0);
  });
  it('keeps the chase camera over a code-built rock: its drawn shape’s top, its footprint wide', async () => {
    const rock = CLUTTER_KINDS.indexOf('rock');
    const answer = (m) => {
      const a = answerFor(m);
      // a rock of scale 2 in the middle of the leaf at (0, 0), on ground 11 m up
      a.clutter = m.leaf.d === MAX_DEPTH && m.leaf.ix === 0 && m.leaf.iz === 0 ? new Float32Array([128, 11, 128, 0, 2, rock]) : new Float32Array(0);
      return a;
    };
    const scene = new THREE.Scene();
    const ground = createGround(scene, { rt: fakeRt({ answer }), spec: { ...planetSpecOf('hoth'), id: 'r' }, tier: 'ultra', palette: STRIP });
    for (let i = 0; i < 300; i++) {
      ground.update({ x: 10, z: 10 });
      await flush();
      const s = ground.stats();
      if (!s.flying && !s.pending && i > 2) break;
    }
    const box = new THREE.Box3().setFromBufferAttribute(scene.getObjectByName('flight-rock').geometry.attributes.position);
    expect(ground.topUnder(128, 128)).toBeCloseTo(11 + box.max.y * 2, 4);
    expect(ground.topUnder(128, 128)).toBeGreaterThan(ground.heightUnder(128, 128));
    // (well off it: the ground alone)
    expect(ground.topUnder(10, 10)).toBe(ground.heightUnder(10, 10));
    ground.dispose();
  });
});

describe('a crash’s clearing, told to every layer', () => {
  it('hands the same shapes to the clutter and to each layer that asks, late or not, until it lets go', () => {
    const ground = createGround(new THREE.Scene(), { rt: fakeRt(), spec: { ...planetSpecOf('hoth'), id: 'c' }, tier: 'mid', palette: STRIP });
    const early = [];
    const off = ground.onClear((s) => early.push(s));
    ground.clear([{ a: [0, 0], b: [100, 0], r: 20 }, { a: [100, 0], r: 30 }]);
    expect(early).toEqual([[{ a: [0, 0], b: [100, 0], r: 20 }, { a: [100, 0], b: [100, 0], r: 30 }]]);
    // (a layer come later: told at once of the set held)
    const late = [];
    ground.onClear((s) => late.push(s));
    expect(late).toEqual(early);
    off();
    ground.clear([]);
    expect(early).toHaveLength(1);
    expect(late).toEqual([...early, []]);
    ground.dispose();
  });

  it('clears the tufts by the same shapes as the clutter', () => {
    const ground = createGround(new THREE.Scene(), { rt: fakeRt(), spec: { ...planetSpecOf('hoth'), id: 't' }, tier: 'mid', palette: STRIP });
    expect(ground.stats().tufts.clearings).toBe(0);
    ground.clear([{ a: [0, 0], b: [100, 0], r: 20 }, { a: [100, 0], r: 30 }]);
    expect(ground.stats().tufts.clearings).toBe(2);
    ground.clear([]);
    expect(ground.stats().tufts.clearings).toBe(0);
    ground.dispose();
  });
});

describe('a generated planet’s ground', () => {
  // a round forest of the Expanse, and its leaves' answers with a tint a vertex (bytes by vertex)
  const forest = planetSpecOf('e:1,0:6:0');
  const tinted = (m) => {
    const a = answerFor(m);
    const tints = new Uint8Array((a.positions.length / 3) * 4);
    for (let i = 0; i < tints.length; i++) tints[i] = (i + m.leaf.d * 31) % 251;
    return { ...a, tints };
  };
  const leavesOf = async (scene, ground) => {
    for (let i = 0; i < 300; i++) {
      ground.update({ x: 10, z: 10 });
      await flush();
      const s = ground.stats();
      if (s.leaves && !s.flying && !s.pending) break;
    }
    const meshes = [];
    scene.traverse((o) => o.isMesh && !o.isInstancedMesh && o.material.name === 'flight-ground' && meshes.push(o));
    return meshes;
  };

  it('tints a generated planet’s ground and keeps Hoth’s authored colours', async () => {
    expect(forest.round).toBeTruthy();
    const scene = new THREE.Scene();
    // (every answer the pool gave a leaf: one may be asked again)
    const answers = new Map();
    const answer = (m) => {
      const a = tinted(m);
      answers.set(m.key, [...(answers.get(m.key) ?? []), a.tints]);
      return a;
    };
    const ground = createGround(scene, { rt: fakeRt({ answer }), spec: forest, tier: 'mid', palette: STRIP });
    const meshes = await leavesOf(scene, ground);
    expect(meshes.length).toBeGreaterThan(0);
    for (const mesh of meshes) {
      const a = mesh.geometry.attributes.aTint;
      // the worker's bytes as they came, four a vertex, read as 0…1
      expect(answers.get(mesh.name)).toContain(a.array);
      expect(a.itemSize).toBe(4);
      expect(a.normalized).toBe(true);
      expect(a.count).toBe(mesh.geometry.attributes.position.count);
      expect(mesh.material.defines.BIOME).toBe('');
    }
    // (a leaf that came without tints leans nowhere, never toward black)
    ground.dispose();
    const bare = new THREE.Scene();
    const plain = createGround(bare, { rt: fakeRt(), spec: forest, tier: 'mid', palette: STRIP });
    for (const mesh of await leavesOf(bare, plain)) expect([...new Set(mesh.geometry.attributes.aTint.array)]).toEqual([0]);
    plain.dispose();

    const roster = new THREE.Scene();
    const hoth = createGround(roster, { rt: fakeRt({ answer: tinted }), spec: { ...planetSpecOf('hoth'), id: 'h' }, tier: 'mid', palette: STRIP });
    const flat = await leavesOf(roster, hoth);
    expect(flat.length).toBeGreaterThan(0);
    for (const mesh of flat) {
      expect(mesh.geometry.attributes.aTint).toBeUndefined();
      expect(mesh.material.defines.BIOME).toBeUndefined();
    }
    hoth.dispose();
  });

  it('dresses a generated planet’s trees in its accent', () => {
    const colourOf = (spec) => {
      const scene = new THREE.Scene();
      const ground = createGround(scene, { rt: fakeRt(), spec, tier: 'mid', palette: STRIP });
      const c = scene.getObjectByName('flight-trunk').material.color.clone();
      ground.dispose();
      return c;
    };
    // the accent the ground wears (an ocean's is its land's, not its sea's)
    expect(colourOf(forest).equals(new THREE.Color(forest.ground.palette.accent))).toBe(true);
    const own = { ...forest, ground: { ...forest.ground, palette: { ...forest.ground.palette, accent: '#123456' } } };
    expect(colourOf(own).equals(new THREE.Color('#123456'))).toBe(true);
    const authored = planetSpecOf('kashyyyk');
    expect(colourOf(authored).equals(new THREE.Color(authored.palette.high))).toBe(true);
    const seeded = planetSpecOf('e:1,0:0:1');
    expect(colourOf(seeded).equals(new THREE.Color(seeded.ground.palette.accent))).toBe(true);
  });
});

describe('the ship after a crash', () => {
  const ready = async (world, ship) => {
    for (let i = 0; i < 400 && !Number.isFinite(world.groundUnder?.() ?? NaN); i++) {
      world.step(1 / 60, { axis: () => 0, stick: { x: 0, y: 0 } });
      world.ship = ship;
      await flush();
    }
  };

  it('comes back 200 m over the ground drawn, never under it', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    const still = { x: 10, z: 10, y: 400, pitch: 0, roll: 0, speed: 40 };
    await ready(world, still);
    const h = world.groundUnder();
    expect(Number.isFinite(h)).toBe(true);
    world.ship = { y: h - 50 };
    world.step(1 / 60, { axis: () => 0, stick: { x: 0, y: 0 } });
    expect(world.ship.y).toBeGreaterThan(h + 150);
    world.dispose();
  });

  it('waits where the ground isn’t in yet, and then goes up over it', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    world.ship = { x: 10, z: 10, y: -500, pitch: 0, roll: 0, speed: 40 };
    world.respawn();
    world.step(1 / 60, { axis: () => 0, stick: { x: 0, y: 0 } });
    // nothing drawn under it yet: held where it was
    expect(world.ship).toMatchObject({ x: 10, z: 10, y: -500 });
    for (let i = 0; i < 400 && world.ship.y === -500; i++) {
      world.step(1 / 60, { axis: () => 0, stick: { x: 0, y: 0 } });
      await flush();
    }
    expect(world.ship.y).toBe(world.groundUnder() + 200);
    world.dispose();
  });

  it('never crashes on a soft world: Bespin’s deck is cloud', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('bespin') });
    for (let i = 0; i < 400 && !Number.isFinite(world.groundUnder()); i++) {
      world.step(1 / 60, { axis: () => 0, stick: { x: 0, y: 0 } });
      world.ship = { x: 10, z: 10, y: 400 };
      await flush();
    }
    const h = world.groundUnder();
    world.ship = { y: h - 30 };
    world.step(1 / 60, { axis: () => 0, stick: { x: 0, y: 0 } });
    expect(world.ship.y).toBeLessThan(h);
    world.dispose();
  });
});

describe('the clutter’s kinds', () => {
  it('has a pool only for the kinds the planet names, a shape for each', () => {
    const rt = fakeRt();
    for (const [id, kinds] of [['kashyyyk', ['trunk', 'rock', 'debris']], ['geonosis', ['hive', 'rock', 'debris']], ['cybertron', ['crystal', 'debris', 'spire']], ['dot-matrix', ['block', 'spire']], ['kamino', []]]) {
      const scene = new THREE.Scene();
      const ground = createGround(scene, { rt, spec: planetSpecOf(id), tier: 'mid', palette: STRIP });
      const pools = [];
      scene.traverse((o) => o.isInstancedMesh && pools.push(o.name.replace('flight-', '')));
      expect(pools.sort(), id).toEqual([...kinds].sort());
      scene.traverse((o) => o.isInstancedMesh && expect(o.geometry.attributes.position.count).toBeGreaterThan(0));
      ground.dispose();
    }
  });

  it('makes the film-made tower one geometry, 100 m tall, standing on its middle', () => {
    const root = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(10, 40, 10), new THREE.MeshStandardMaterial());
    a.position.set(50, 20, -30);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 10), a.material);
    b.position.set(50, 45, -30);
    root.add(a, b);
    root.scale.setScalar(3);
    const made = heroOf(root);
    made.geometry.computeBoundingBox();
    const box = made.geometry.boundingBox;
    expect(box.max.y - box.min.y).toBeCloseTo(100, 4);
    expect(box.min.y).toBeCloseTo(0, 4);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(0, 4);
    expect(made.material).toBe(a.material);
    expect(heroOf(new THREE.Group())).toBeNull();
  });

  it('stands a city kind’s own model in for its code-built shape, ring by ring, and never shows the shape while a model is coming', async () => {
    // (a slab and a needle on every leaf from a kilometre down)
    const kindOf = (k) => CLUTTER_KINDS.indexOf(k);
    const rt = fakeRt({ answer: (msg) => ({ ...answerFor(msg), clutter: msg.leaf.d >= 4 ? new Float32Array([msg.leaf.x0 + 1, 5, msg.leaf.z0 + 1, 0, 1, kindOf('slab'), msg.leaf.x0 + 9, 5, msg.leaf.z0 + 9, 0, 1, kindOf('needle')]) : new Float32Array(0) }) });
    const scene = new THREE.Scene();
    const ground = createGround(scene, { rt, spec: planetSpecOf('coruscant'), tier: 'ultra', palette: STRIP });
    const laid = async () => {
      for (let i = 0; i < 400; i++) {
        ground.update({ x: 10, z: 10 });
        await flush();
        if (ground.stats().leaves > 100 && !ground.stats().flying && !ground.stats().pending && !ground.stats().stale) break;
      }
    };
    await laid();
    const count = (name) => scene.getObjectByName(name)?.count ?? 0;
    // (Coruscant's kinds each have a model coming: no box is drawn meanwhile)
    expect(count('flight-slab')).toBe(0);
    expect(count('flight-needle')).toBe(0);
    const made = () => ({ geometry: new THREE.BoxGeometry(10, 100, 10), material: new THREE.MeshStandardMaterial() });
    // (a kind that is no city kind, a ring that is none, a second model for a ring: nothing)
    expect(ground.cityModel('rock', 'far', made())).toBeNull();
    expect(ground.cityModel('slab', 'nowhere', made())).toBeNull();
    const far = ground.cityModel('slab', 'far', made());
    expect(far.name).toBe('flight-city-slab-far');
    expect(ground.cityModel('slab', 'far', made())).toBeNull();
    await laid();
    // (every slab wears the far model now, near and far alike; the needles are still held back)
    expect(far.count).toBeGreaterThan(0);
    expect(count('flight-slab')).toBe(0);
    expect(count('flight-needle')).toBe(0);
    const placed = ground.stats().clutter;
    const near = ground.cityModel('slab', 'near', made());
    await laid();
    // (the nearest leaves' slabs move to the near model, the rest stay; nothing placed is lost)
    expect(near.count).toBeGreaterThan(0);
    expect(ground.stats().clutter).toBe(placed);
    // (the models given up on: the needles, with none after all, wear their code-built shape; no slab does)
    ground.citySettled();
    await laid();
    expect(count('flight-needle')).toBeGreaterThan(0);
    expect(count('flight-slab')).toBe(0);
    expect(ground.stats().clutter).toBeGreaterThan(placed);
    ground.dispose();
  });

  it('draws a pool only as far as its highest slot in use', async () => {
    const rt = fakeRt();
    const scene = new THREE.Scene();
    const ground = createGround(scene, { rt, spec: { ...planetSpecOf('hoth'), id: 'h' }, tier: 'ultra', palette: STRIP });
    const rock = () => scene.getObjectByName('flight-rock');
    expect(rock().count).toBe(0);
    for (let i = 0; i < 300; i++) {
      ground.update({ x: 10, z: 10 });
      await flush();
      if (ground.stats().clutter && !ground.stats().flying && !ground.stats().pending) break;
    }
    const placed = ground.stats().clutter;
    expect(placed).toBeGreaterThan(0);
    expect(rock().count).toBeGreaterThan(0);
    expect(rock().count).toBeLessThan(rock().instanceMatrix.count);
    ground.dispose();
  });
});

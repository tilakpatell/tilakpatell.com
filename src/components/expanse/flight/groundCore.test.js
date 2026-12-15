import { describe, expect, it } from 'vitest';
import { COVER, IN_FLIGHT, REDO, UPLOADS_PER_FRAME, createGroundCore, cutRows, gridFor, inClearing } from './groundCore';
import { MAX_DEPTH, keyOf, leafOf, leavesFor, sizeAt } from '../../../lib/land/flight/quadtree';

const CELL = sizeAt(MAX_DEPTH);
import { answerFor, fakeSink, fakeWorkers, flush, settle, spec } from './fixtures/ground';
import { CLUTTER_KINDS, SOLID } from '../../../lib/land/flight/leafMesh';

describe('the ground on the page', () => {
  it('keeps the spec’s numbers', () => {
    expect(IN_FLIGHT).toBe(6);
    expect(UPLOADS_PER_FRAME).toEqual({ low: 1, mid: 2, high: 3, ultra: 3 });
    expect(gridFor('mid')).toBe(33);
    expect(gridFor('low')).toBe(33);
    expect(gridFor('high')).toBe(65);
    expect(gridFor('ultra')).toBe(65);
  });

  it('streams the extended horizon while keeping the landing ready across a detail change', async () => {
    const workers = fakeWorkers();
    const ship = { x: 10, z: 10 };
    const core = createGroundCore({
      workers, sink: fakeSink(), tier: 'ultra',
      spec: { ...spec, astra: {}, round: { radius: 22000 } },
    });
    await settle(core, workers, ship);
    expect(workers.asked[0].key).toBe(keyOf(MAX_DEPTH, 0, 0));
    expect(core.stats()).toMatchObject({ holes: 0, under: true, pending: 0 });
    expect(core.depthUnder(38000, 10)).toBeGreaterThanOrEqual(0);
    const count = core.stats().leaves;
    const height = core.heightUnder(ship.x, ship.z);
    core.setTier('mid');
    core.update(ship);
    expect(core.heightUnder(ship.x, ship.z)).toBe(height);
    await settle(core, workers, ship);
    expect(core.stats().leaves).toBeLessThan(count);
    expect(core.stats()).toMatchObject({ holes: 0, under: true });
    expect(core.depthUnder(38000, 10)).toBeGreaterThanOrEqual(0);
    expect(core.heightUnder(ship.x, ship.z)).toBe(height);
    core.dispose();
  });

  it('asks for the ship’s own ground first, then the covers, then the rest coarse to fine', async () => {
    const workers = fakeWorkers();
    const core = createGroundCore({ workers, sink: fakeSink(), spec, tier: 'mid' });
    for (let i = 0; i < 200 && workers.asked.length < 80; i++) {
      core.update({ x: 0, z: 0 });
      workers.answerAll();
      await flush();
      core.update({ x: 0, z: 0 });
    }
    // first the ship's own ground: its cell's leaf, then the eight round it, at the finest depth and ahead in the pool
    const own = workers.asked.filter((m) => m.priority === -2);
    expect(own.length).toBe(16);
    expect(own.every((m) => m.leaf.d === MAX_DEPTH)).toBe(true);
    expect(workers.asked[0].key).toBe(keyOf(MAX_DEPTH, 0, 0));
    expect(workers.asked.slice(0, IN_FLIGHT).every((m) => m.priority === -2)).toBe(true);
    // the rest of the wanted leaves, coarse to fine, each at its depth's priority
    const view = leavesFor(CELL / 2, CELL / 2);
    const wanted = workers.asked.filter((m) => view.has(m.key) && m.priority >= 0);
    const ds = wanted.map((m) => m.leaf.d);
    for (let i = 1; i < ds.length; i++) expect(ds[i]).toBeGreaterThanOrEqual(ds[i - 1]);
    for (const m of wanted) expect(m.priority).toBe(m.leaf.d);
    expect(wanted.length).toBeGreaterThan(0);
    // and the covers (ground nothing covered yet: stream.js's), at COVER or, over the ship's own ground, finer,
    // next in the pool, each square as leavesFor makes it
    const covers = workers.asked.filter((m) => !view.has(m.key));
    expect(covers.length).toBeGreaterThan(0);
    for (const m of covers) {
      expect(m.leaf.d).toBeGreaterThanOrEqual(COVER);
      expect(m.leaf.d).toBeLessThan(MAX_DEPTH);
      expect(m.priority).toBe(-1);
      expect(m.leaf).toEqual(leafOf(m.leaf.d, m.leaf.ix, m.leaf.iz));
    }
  });

  it('uses a temporary tile for contact when movement makes that exact tile permanent', async () => {
    const workers = fakeWorkers();
    const core = createGroundCore({ workers, sink: fakeSink(), spec, tier: 'mid' });
    const ship = { x: 0, z: 0 };
    let cover;
    for (let i = 0; i < 40 && !cover; i++) {
      core.update(ship);
      cover = workers.asked.find(m => m.priority === -1 && m.leaf.d === COVER)?.leaf;
      workers.answerAll();
      await flush();
    }
    expect(cover).toBeDefined();
    core.update(ship, { uploads: IN_FLIGHT });
    const x = cover.x0 + cover.size / 2, z = cover.z0 + cover.size / 2;
    expect(core.depthUnder(x, z)).toBe(-1);
    const next = { x: x + 2 * cover.size, z };
    expect(leavesFor(next.x + CELL / 2, z + CELL / 2).has(cover.key)).toBe(true);
    core.update(next);
    expect(core.depthUnder(x, z)).toBe(COVER);
    expect(core.heightUnder(x, z)).toBe(5 + COVER);
    core.dispose();
  });

  it('covers the view coarse first on arrival: no hole once that level is in, and a cover never stood on', async () => {
    const workers = fakeWorkers();
    const core = createGroundCore({ workers, sink: fakeSink(), spec, tier: 'mid' });
    // only the first level answers: the ship's own ground, the covers and the wanted leaves no finer than
    // the cover depth; the rest held back
    const first = async () => {
      for (const [key, { msg, resolve }] of [...workers.jobs]) {
        if (msg.priority >= 0 && msg.leaf.d > COVER) continue;
        workers.jobs.delete(key);
        resolve(answerFor(msg));
      }
      await flush();
    };
    core.update({ x: 0, z: 0 });
    expect(core.stats().holes).toBeGreaterThan(0);
    for (let i = 0; i < 400 && core.stats().holes > 0; i++) {
      await first();
      core.update({ x: 0, z: 0 });
    }
    expect(core.stats().holes).toBe(0);
    // the ship stands on its own ground, in already
    expect(core.stats().under).toBe(true);
    expect(core.depthUnder(10, 10)).toBe(MAX_DEPTH);
    expect(Number.isFinite(core.heightUnder(10, 10))).toBe(true);
    // a cover's ground is drawn and not stood on: nothing to hit there until its own leaves come
    const cover = workers.asked.find((m) => m.priority === -1).leaf;
    const [cx, cz] = [cover.x0 + cover.size / 2, cover.z0 + cover.size / 2];
    expect(core.heightUnder(cx, cz)).toBeNaN();
    expect(core.depthUnder(cx, cz)).toBe(-1);
    // all the ground comes: the covers go, nothing is a hole, and it is stood on everywhere
    await settle(core, workers, { x: 0, z: 0 });
    expect(core.stats().holes).toBe(0);
    expect(Number.isFinite(core.heightUnder(cx, cz))).toBe(true);
    expect(core.stats().leaves).toBe(leavesFor(CELL / 2, CELL / 2).size);
  });

  it('never has more than IN_FLIGHT asked at once', async () => {
    const workers = fakeWorkers();
    const core = createGroundCore({ workers, sink: fakeSink(), spec, tier: 'mid' });
    for (let i = 0; i < 5; i++) core.update({ x: 0, z: 0 });
    expect(workers.jobs.size).toBe(IN_FLIGHT);
  });

  it('makes at most UPLOADS_PER_FRAME meshes a frame', async () => {
    for (const tier of ['low', 'mid', 'high']) {
      const workers = fakeWorkers();
      const sink = fakeSink();
      const core = createGroundCore({ workers, sink, spec, tier });
      core.update({ x: 0, z: 0 });
      workers.answerAll();
      await flush();
      expect(core.stats().pending).toBe(IN_FLIGHT);
      core.update({ x: 0, z: 0 });
      expect(sink.meshes.size).toBe(UPLOADS_PER_FRAME[tier]);
    }
  });

  it('makes no mesh of an answer for ground the ship has left', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    const core = createGroundCore({ workers, sink, spec, tier: 'mid' });
    core.update({ x: 0, z: 0 });
    const first = workers.asked.map((m) => m.key);
    // it flies a long way before anything comes back
    core.update({ x: 400000, z: 400000 });
    expect(workers.cancelled.sort()).toEqual([...first].sort());
    workers.answerAll();
    await flush();
    for (let i = 0; i < 10; i++) core.update({ x: 400000, z: 400000 });
    for (const key of first) expect(sink.meshes.has(key)).toBe(false);
  });

  it('refuses an answer that comes after its leaf was cancelled', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    core.update({ x: 0, z: 0 });
    workers.answerAll();
    await flush();
    // answered, waiting to be uploaded, and then not wanted any more
    core.update({ x: 400000, z: 400000 }, { uploads: 0 });
    for (let i = 0; i < 10; i++) core.update({ x: 400000, z: 400000 });
    expect([...sink.meshes.keys()].every((k) => !workers.asked.slice(0, IN_FLIGHT).some((m) => m.key === k))).toBe(true);
  });

  it('reads the height from the finest leaf it shows', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    expect(core.heightUnder(10, 10)).toBeNaN();
    await settle(core, workers, { x: 10, z: 10 });
    // the fake ground is 5 m plus the leaf's depth
    expect(core.heightUnder(10, 10)).toBe(5 + MAX_DEPTH);
    const under = leafOf(MAX_DEPTH, 0, 0).key;
    expect(sink.meshes.get(under).visible).toBe(true);
  });

  it('says how deep the leaf shown under a point is, and −1 where none is', async () => {
    const workers = fakeWorkers();
    const core = createGroundCore({ workers, sink: fakeSink(), spec, tier: 'mid' });
    expect(core.depthUnder(10, 10)).toBe(-1);
    await settle(core, workers, { x: 10, z: 10 });
    expect(core.depthUnder(10, 10)).toBe(MAX_DEPTH);
    // (kilometres off, a coarser leaf: the one heightUnder reads, the fake ground 5 m plus its depth)
    const far = core.depthUnder(10, 6000);
    expect(far).toBeGreaterThanOrEqual(0);
    expect(far).toBeLessThan(MAX_DEPTH);
    expect(core.heightUnder(10, 6000)).toBe(5 + far);
    // (past the ground asked for, nothing)
    expect(core.depthUnder(900000, 900000)).toBe(-1);
  });

  it('shows every leaf it wants once settled, and their clutter with them', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    const shown = [...sink.meshes.values()].filter((m) => m.visible);
    expect(shown.length).toBe(sink.meshes.size);
    expect(sink.clutter.size).toBe(shown.filter((m) => m.leaf.d >= 5).length);
    expect(core.stats()).toMatchObject({ leaves: sink.meshes.size, flying: 0, pending: 0, clutter: sink.clutter.size });
  });

  it('puts a shown leaf’s clutter in again once a kit’s model is in, REDO leaves a frame', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    let epoch = 0;
    sink.clutterEpoch = () => epoch;
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    const ship = { x: 10, z: 10 };
    await settle(core, workers, ship);
    const before = new Set(sink.clutter);
    const leaves = [...sink.meshes.values()].filter((m) => m.visible && m.leaf.d >= 5).length;
    expect(before.size).toBeGreaterThan(0);
    expect(leaves).toBeGreaterThan(REDO);
    // (nothing new in: no leaf's clutter touched)
    core.update(ship);
    expect(sink.clutter).toEqual(before);
    // a model in: the leaves already shown take theirs again, a few a frame, till all have
    expect(core.stats().stale).toBe(0);
    epoch = 1;
    expect(core.stats().stale).toBe(leaves);
    core.update(ship);
    expect(core.stats().stale).toBe(leaves - REDO);
    const fresh = [...sink.clutter].filter((id) => !before.has(id)).length;
    expect(fresh).toBe(REDO);
    for (let i = 0; i < leaves; i++) core.update(ship);
    expect(sink.clutter.size).toBe(before.size);
    expect([...sink.clutter].some((id) => before.has(id))).toBe(false);
    expect(core.stats()).toMatchObject({ clutter: sink.clutter.size, stale: 0 });
    // (and then left alone)
    const after = new Set(sink.clutter);
    core.update(ship);
    expect(sink.clutter).toEqual(after);
  });

  it('swaps a split with its parent still drawn until the children are in', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    // a few leaves on: the ground under it splits and merges
    const at = { x: 10 + sizeAt(MAX_DEPTH) * 6, z: 10 };
    core.update(at);
    // nothing has come back: what was drawn is drawn still, and nothing new
    const visible = () => [...sink.meshes.values()].filter((m) => m.visible).map((m) => m.leaf);
    const covers = (x, z) => visible().filter((l) => x >= l.x0 && x < l.x0 + l.size && z >= l.z0 && z < l.z0 + l.size).length;
    for (const [x, z] of [[at.x, at.z], [0, 0], [-3000, 2000], [5000, -100]]) expect(covers(x, z)).toBe(1);
    await settle(core, workers, at);
    for (const [x, z] of [[at.x, at.z], [0, 0], [-3000, 2000], [5000, -100]]) expect(covers(x, z)).toBe(1);
  });

  it('follows the origin', () => {
    const sink = fakeSink();
    const core = createGroundCore({ workers: fakeWorkers(), sink, spec, tier: 'mid' });
    core.origin([50000, 0, -50000]);
    expect(sink.root).toEqual([-50000, 50000]);
  });

  it('frees everything and cancels every flight on dispose', async () => {
    const workers = fakeWorkers();
    const sink = fakeSink();
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    core.update({ x: 90000, z: 0 });
    const flying = [...workers.jobs.keys()];
    expect(flying.length).toBeGreaterThan(0);
    core.dispose();
    expect(sink.meshes.size).toBe(0);
    expect(sink.clutter.size).toBe(0);
    for (const k of flying) expect(workers.cancelled).toContain(k);
    expect(workers.closed).toBe(true);
  });

  it('counts a city’s towers as ground: their tops inside their footprints, the street beside', async () => {
    const tower = CLUTTER_KINDS.indexOf('tower');
    const workers = fakeWorkers({
      answer: (m) => {
        const a = answerFor(m);
        // a tower 3 × 100 m tall on the leaf at (0, 0)'s middle, as the worker would place it
        if (m.leaf.d === MAX_DEPTH && m.leaf.ix === 0 && m.leaf.iz === 0) a.clutter = new Float32Array([128, 11, 128, 0, 3, tower]);
        return a;
      },
    });
    const core = createGroundCore({ workers, sink: fakeSink(), spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    expect(core.heightUnder(128, 128)).toBe(11 + SOLID.tower.h * 3);
    expect(core.heightUnder(128 + SOLID.tower.r * 3 - 1, 128)).toBe(11 + 300);
    expect(core.heightUnder(128 + SOLID.tower.r * 3 + 1, 128)).toBe(11);
    // from the next leaf over, still
    expect(core.heightUnder(256 + 5, 128)).toBe(11);
  });

  it('gives the chase camera a floor over every rock and tree, a pad wider, from the leaf beside too', async () => {
    const rock = CLUTTER_KINDS.indexOf('rock');
    const tower = CLUTTER_KINDS.indexOf('tower');
    const workers = fakeWorkers({
      answer: (m) => {
        const a = answerFor(m);
        // a rock of scale 2 at the leaf at (0, 0)'s east edge, and a tower in its middle
        if (m.leaf.d === MAX_DEPTH && m.leaf.ix === 0 && m.leaf.iz === 0) a.clutter = new Float32Array([250, 11, 128, 0, 2, rock, 128, 11, 128, 0, 1, tower]);
        return a;
      },
    });
    const sink = { ...fakeSink(), extentOf: (kind) => (kind === rock ? { r: 3, h: 4 } : null) };
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    expect(core.topUnder(250, 128)).toBe(11 + 4 * 2);
    // (its footprint 3 × 2 m, and the pad past it)
    expect(core.topUnder(250 + 5, 128)).toBe(11 + 8);
    expect(core.topUnder(250 + 7, 128)).toBe(11);
    expect(core.topUnder(250 + 7, 128, 2)).toBe(11 + 8);
    // (a city's tower, as solid as heightUnder has it)
    expect(core.topUnder(128, 128)).toBe(11 + SOLID.tower.h);
    // (nowhere shown: none)
    expect(core.topUnder(90000, 0)).toBeNaN();
  });

  it('gives a walker every rock and trunk round it to walk round, never a crown overhead', async () => {
    const rock = CLUTTER_KINDS.indexOf('rock');
    const pine = CLUTTER_KINDS.indexOf('trunk');
    const tower = CLUTTER_KINDS.indexOf('tower');
    const workers = fakeWorkers({
      answer: (m) => {
        const a = answerFor(m);
        if (m.leaf.d === MAX_DEPTH && m.leaf.ix === 0 && m.leaf.iz === 0) a.clutter = new Float32Array([150, 11, 128, 0, 2, rock, 128, 11, 140, 0, 1, pine, 60, 11, 60, 0, 1, tower]);
        return a;
      },
    });
    const sink = { ...fakeSink(), extentOf: (kind) => (kind === rock ? { r: 3, h: 4 } : kind === pine ? { r: 6, h: 40, b: 28, core: 1 } : null) };
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    const near = core.solidsNear(140, 128, 11, 30);
    // (the rock by its whole footprint, the tree by its trunk; the tower past reach left out)
    expect(near).toEqual(expect.arrayContaining([{ x: 150, z: 128, r: 6 }, { x: 128, z: 140, r: 1 }]));
    expect(near.some((o) => o.x === 60)).toBe(false);
    expect(core.solidsNear(60, 60, 11, 30)).toEqual([{ x: 60, z: 60, r: SOLID.tower.r }]);
    // (a walker over the rock's top meets nothing of it)
    expect(core.solidsNear(150, 128, 11 + 9, 30).some((o) => o.x === 150)).toBe(false);
    expect(core.solidsNear(90000, 0, 0)).toEqual([]);
  });

  it('puts a camera under a tree’s crown under nothing, and one in its crown or its trunk over its top', async () => {
    const pine = CLUTTER_KINDS.indexOf('trunk');
    const workers = fakeWorkers({
      answer: (m) => {
        const a = answerFor(m);
        if (m.leaf.d === MAX_DEPTH && m.leaf.ix === 0 && m.leaf.iz === 0) a.clutter = new Float32Array([128, 11, 128, 0, 1, pine]);
        return a;
      },
    });
    // (40 m tall, its crown 6 m round from 28 m up, its trunk 1 m round)
    const sink = { ...fakeSink(), extentOf: (kind) => (kind === pine ? { r: 6, h: 40, b: 28, core: 1 } : null) };
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    const ground = core.topUnder(133, 128, 0, 11 + 5);
    expect(ground).toBeLessThan(11 + 28);
    expect(core.topUnder(133, 128, 0, 11 + 30)).toBe(11 + 40);
    expect(core.topUnder(128.5, 128, 0, 11 + 5)).toBe(11 + 40);
    // (the pad reaches down from the crown's foot too)
    expect(core.topUnder(133, 128, 2, 11 + 27)).toBe(11 + 40);
    // (no height asked: every top whose footprint covers the point)
    expect(core.topUnder(133, 128)).toBe(11 + 40);
  });

  it('falls a cone of a pine’s top to nothing at its rim', async () => {
    const pine = CLUTTER_KINDS.indexOf('trunk');
    const workers = fakeWorkers({
      answer: (m) => {
        const a = answerFor(m);
        if (m.leaf.d === MAX_DEPTH && m.leaf.ix === 0 && m.leaf.iz === 0) a.clutter = new Float32Array([128, 11, 128, 0, 2, pine]);
        return a;
      },
    });
    // (a pine 20 m round and 40 m tall at scale 2, its crown to the ground)
    const sink = { ...fakeSink(), extentOf: (kind) => (kind === pine ? { r: 10, h: 20, b: 0, core: 1, cone: true } : null) };
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    await settle(core, workers, { x: 10, z: 10 });
    expect(core.topUnder(128, 128, 0, 0)).toBe(11 + 40);
    expect(core.topUnder(138, 128, 0, 0)).toBeCloseTo(11 + 20, 5);
    // (the pad holds the rim's height out past it)
    expect(core.topUnder(138, 128, 2, 0)).toBeCloseTo(11 + 24, 5);
  });
});

describe('the ground’s own shade', () => {
  it('asks each leaf with the sun where it is given one, and without where not', () => {
    const lit = fakeWorkers();
    createGroundCore({ workers: lit, sink: fakeSink(), spec, tier: 'high', sun: [0.6, 0.2, -0.7] }).update({ x: 0, z: 0 });
    expect(lit.asked.length).toBeGreaterThan(0);
    expect(lit.asked.every((m) => m.sun?.[1] === 0.2)).toBe(true);
    const plain = fakeWorkers();
    createGroundCore({ workers: plain, sink: fakeSink(), spec, tier: 'mid' }).update({ x: 0, z: 0 });
    expect(plain.asked.every((m) => m.sun === null)).toBe(true);
  });
});

describe('a crash’s clearing', () => {
  const rock = CLUTTER_KINDS.indexOf('rock');
  const tower = CLUTTER_KINDS.indexOf('tower');
  // (a rock every 32 m over a finest leaf, as the worker would place them)
  const field = (leaf) => {
    const rows = [];
    for (let z = 16; z < leaf.size; z += 32) for (let x = 16; x < leaf.size; x += 32) rows.push(leaf.x0 + x, 5, leaf.z0 + z, 0, 1, rock);
    return new Float32Array(rows);
  };
  // (the furrow from the strike to the rest, 20 m either side, and the rest's own 40 m)
  const plan = () => [{ a: [-100, 128], b: [200, 128], r: 20 }, { a: [200, 128], r: 40 }];
  const shapes = plan().map(({ a, b = a, r }) => ({ a, b, r }));
  // a sink that keeps where each piece it holds stands
  const placing = () => {
    const sink = fakeSink();
    const at = new Map();
    sink.clutterAdd = (rows) => {
      const slots = [];
      for (let r = 0; r < rows.length; r += 6) {
        const id = Symbol('slot');
        sink.clutter.add(id);
        at.set(id, [rows[r], rows[r + 2], rows[r + 5]]);
        slots.push(id);
      }
      return slots;
    };
    sink.standing = () => [...sink.clutter].map((id) => at.get(id));
    return sink;
  };
  const answer = (m) => {
    const a = answerFor(m);
    if (m.leaf.d === MAX_DEPTH) a.clutter = field(m.leaf);
    return a;
  };

  it('takes out the rows in it, the same for the same plan, a city’s solids kept, and none outside', () => {
    const leaf = leafOf(MAX_DEPTH, 0, 0);
    const rows = new Float32Array([...field(leaf), 128, 5, 128, 0, 1, tower]);
    const once = cutRows(rows, leaf, shapes);
    expect(Array.from(cutRows(rows, leaf, plan().map(({ a, b = a, r }) => ({ a, b, r }))))).toEqual(Array.from(once));
    for (let r = 0; r < once.length; r += 6) {
      if (once[r + 5] === tower) continue;
      expect(inClearing(once[r], once[r + 2], shapes)).toBe(false);
    }
    // (every row left out was in it; the tower stays)
    const kept = new Set();
    for (let r = 0; r < once.length; r += 6) kept.add(`${once[r]},${once[r + 2]}`);
    for (let r = 0; r < rows.length; r += 6) if (!kept.has(`${rows[r]},${rows[r + 2]}`)) expect(inClearing(rows[r], rows[r + 2], shapes)).toBe(true);
    expect(kept.has('128,128')).toBe(true);
    expect(once.length).toBeLessThan(rows.length);
    // (a leaf it doesn't reach: the very rows, nothing copied)
    const far = leafOf(MAX_DEPTH, 40, 40);
    const there = field(far);
    expect(cutRows(there, far, shapes)).toBe(there);
  });

  it('keeps the clutter out of it on the leaves shown and on every leaf after, flown away and back', async () => {
    const workers = fakeWorkers({ answer });
    const sink = placing();
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    const ship = { x: 10, z: 10 };
    await settle(core, workers, ship);
    const before = sink.standing().length;
    expect(sink.standing().some(([x, z]) => inClearing(x, z, shapes))).toBe(true);
    core.clear(plan());
    expect(core.stats().stale).toBeGreaterThan(0);
    for (let i = 0; i < 200 && core.stats().stale > 0; i++) core.update(ship);
    expect(sink.standing().some(([x, z]) => inClearing(x, z, shapes))).toBe(false);
    expect(before - sink.standing().length).toBe(core.stats().cleared);
    expect(core.stats().cleared).toBeGreaterThan(0);
    // (far off and back: the leaves asked again, the clearing still held)
    await settle(core, workers, { x: 300000, z: 300000 });
    await settle(core, workers, ship);
    expect(sink.standing().some(([x, z]) => inClearing(x, z, shapes))).toBe(false);
    expect(sink.standing().length).toBe(before - core.stats().cleared);
  });

  it('touches no leaf it doesn’t reach', async () => {
    const workers = fakeWorkers({ answer });
    const sink = placing();
    const core = createGroundCore({ workers, sink, spec, tier: 'ultra' });
    const ship = { x: 10, z: 10 };
    await settle(core, workers, ship);
    const before = new Set(sink.clutter);
    // (a clearing 100 km off: nothing here put in again, nothing taken)
    core.clear([{ a: [100000, 100000], r: 50 }]);
    expect(core.stats().stale).toBe(0);
    core.update(ship);
    expect(core.stats().cleared).toBe(0);
    expect(sink.clutter).toEqual(before);
  });
});


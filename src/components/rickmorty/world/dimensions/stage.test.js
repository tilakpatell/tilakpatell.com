import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { stage } from './stage';
import { portalFace } from '../fx';
import { REPLAY } from './records';
import { CLOCK_SHARE, dayKey, riftOf } from './rift';

// A place built through stage() in Node, as a builder builds it, on a fake
// room kit: the mats painted and toon as plain materials, the portal the
// world's own (../fx.js's, before its atlas has come), the cast's models fetched at once and each
// figure made as the cast makes one (none for a kind in `missing`: its model
// didn't load), and the town's kit models never coming (no network here).
// The place's crowd is stood in for (./crowd.js has its own test), its hops
// counted, so the stage's cheer is read off it.
const crowd = vi.hoisted(() => ({ hops: 0 }));
vi.mock('./crowd', () => ({ createCrowd: () => ({ ready: Promise.resolve(), hop: () => (crowd.hops += 1), turn: () => {}, show: () => {}, counts: () => ({}) }) }));
vi.mock('../../../../lib/three/gltf', () => ({ gltfLoader: () => ({ loadAsync: () => new Promise(() => {}) }) }));

const figure = (kind) => ({ kind, group: new THREE.Group(), height: 1.7, update() {}, look() {}, react() {}, play() {}, stop() {} });
function fakeKit(missing) {
  return {
    tier: 'high',
    fit: { tier: 'high' },
    mats: {
      painted: (name, w, h, draw, opts) => Object.assign(new THREE.MeshBasicMaterial(), { name, userData: { tile: opts?.tile ?? 0 } }),
      toon: () => new THREE.MeshBasicMaterial(),
    },
    portal: portalFace,
    need: async () => {},
    track: (p) => p,
    cast: { make: (kind) => (missing.includes(kind) ? null : figure(kind)), prop: () => null },
  };
}
// (every fetch above settles in microtasks: a turn of the clock, and the cast's in)
const settle = () => new Promise((r) => setTimeout(r, 0));

// a visit: the place staged (`build(S)`: what its builder does before done()),
// Morty at its way in, and what it says through the render state kept
function visit(id, { missing = [], build } = {}) {
  const S = stage(fakeKit(missing), id);
  build?.(S);
  const area = S.done({ fog: [0xffffff, 60, 280] }, () => {});
  const said = [];
  const state = { morty: { x: S.d.arrive.x, z: S.d.arrive.z, y: 0, face: 0, speed: 0, air: false }, done: [], fading: false, emit: (name, e) => said.push([name, e]) };
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(S.d.arrive.x, 3, S.d.arrive.z + 4);
  let t = 0;
  const step = (n = 1, dt = 1 / 30) => {
    for (let i = 0; i < n; i++) area.update((t += dt), dt, state, camera);
  };
  const heard = (name) => said.filter(([n]) => n === name).map(([, e]) => e);
  return { S, area, state, said, step, heard, camera };
}

describe('a place built through stage() in Node, on a fake room kit', () => {
  it('stands the portal home at its way back as the one portal fluid on its funnel, turned to the camera and shut while the camera’s on it', () => {
    const v = visit('blooddome');
    const homes = [];
    v.area.group.traverse((o) => o.geometry?.userData.portal && homes.push(o));
    expect(homes).toHaveLength(1);
    const [home] = homes;
    // (a funnel with its drops, never a flat card; the lip 2.9 × 3.3 m doorway's, as the swirl's plane was)
    expect(home.geometry.type).toBe('BufferGeometry');
    expect(home.children.filter((c) => c.isInstancedMesh)).toHaveLength(1);
    expect([home.scale.x, home.scale.y]).toEqual([1.45 / 1.22, 1.65 / 1.22]);
    expect([home.position.x, home.position.z]).toEqual([v.S.d.back.x, v.S.d.back.z]);
    const open = () => home.material.uniforms.uOpen.value;
    v.camera.position.set(home.position.x + 6, 3, home.position.z);
    v.step();
    expect(open()).toBe(1);
    expect(home.rotation.y).toBeCloseTo(Math.PI / 2, 6);
    expect(home.material.uniforms.uTime.value).toBeCloseTo(1 / 30, 9);
    v.camera.position.set(home.position.x, 3, home.position.z + 1);
    v.step();
    expect(open()).toBe(0);
  });

  it('offers a rendered extra at their live position and removes them when their scene hides them', async () => {
    let visible = true;
    const v = visit('gromflomites', { build: S => S.people({ extras: { when: () => visible } }) });
    await settle();
    v.step();
    const fart = v.area.actions.residents().find(row => row.id === 'fart-0');
    expect(fart).toMatchObject({ name: 'Fart', rendered: true, ai: { bark: { lines: expect.any(Array) } } });
    expect(fart.x).toBe(v.S.d.extras[0].x);
    visible = false;
    v.step();
    expect(v.area.actions.residents().some(row => row.id === 'fart-0')).toBe(false);
  });

  it('builds the Blood Dome: its room, its world round, its actions, and its people once the cast lands', async () => {
    const v = visit('blooddome', { build: (S) => S.people() });
    expect(v.area.group.children.length).toBeGreaterThan(0);
    expect(Object.keys(v.area.actions)).toEqual(expect.arrayContaining(['calm', 'npcs', 'fire', 'bodies', 'hit', 'hop', 'turn', 'show', 'crowd']));
    v.step();
    expect(v.area.actions.npcs()).toEqual([]);
    await settle();
    v.step();
    expect(v.area.actions.npcs().map((n) => n.id)).toContain('hemorrhage');
  });
});

describe('a duel whose duellist never stood (his model didn’t load)', () => {
  it('cast.make returns null for hemorrhage: hunt(true) after the cast lands emits one note, after the ring’s line', async () => {
    const v = visit('blooddome', { missing: ['hemorrhage'], build: (S) => S.people() });
    await settle();
    v.step();
    expect(v.area.actions.npcs().map((n) => n.id)).not.toContain('hemorrhage');
    v.S.hunt(true); // (the ring's fight: ./blooddome.js)
    v.step(30);
    expect(v.heard('note')).toEqual([{ area: 'blooddome', text: 'Hemorrhage didn’t load: reload the page for the fight.', after: true }]);
  });

  it('checks a fight called while the cast is on its way once it lands: Evil Rick’s, the last pod freed', async () => {
    const v = visit('evilrick', { missing: ['evilrick'], build: (S) => S.people() });
    v.S.hunt(true); // (./evilrick.js's collected)
    v.step(5);
    expect(v.heard('note')).toEqual([]);
    await settle();
    v.step(5);
    expect(v.heard('note')).toEqual([{ area: 'evilrick', text: 'Evil Rick didn’t load: reload the page for the fight.', after: true }]);
  });

  it('says nothing when he stood (he comes), once the duel’s won, or once Morty’s left', async () => {
    const stood = visit('blooddome', { build: (S) => S.people() });
    await settle();
    stood.S.hunt(true);
    stood.step(5);
    expect(stood.heard('note')).toEqual([]);
    expect(stood.area.actions.npcs().filter((n) => n.hunting).map((n) => n.id)).toEqual(['hemorrhage']);

    const won = visit('evilrick', { missing: ['evilrick'], build: (S) => S.people() });
    won.state.done = ['evilrick'];
    await settle();
    won.S.hunt(true);
    won.step(5);
    expect(won.heard('note')).toEqual([]);

    const left = visit('blooddome', { missing: ['hemorrhage'], build: (S) => S.people() });
    left.S.hunt(true);
    left.area.actions.calm();
    await settle();
    left.step(5);
    expect(left.heard('note')).toEqual([]);
  });
});

describe('Heist-Con’s crew gate (the stage’s `collected`)', () => {
  it('holds the job till the crew’s in: the plan or a booth before it gives the `before` note, collected makes the sequence ready, the plan then starts it', () => {
    const v = visit('heistcon');
    const sq = v.S.d.sequence;
    v.step();
    v.area.actions['sequence-start']();
    v.step();
    v.area.actions[`sequence-${sq.items[0]}`]();
    v.step();
    expect(v.heard('note').map((e) => e.text)).toEqual([sq.before, sq.before]);
    expect(v.area.actions.sequence()).toMatchObject({ phase: 'idle', ready: false });
    v.area.actions.collected();
    v.step();
    expect(v.area.actions.sequence()).toMatchObject({ phase: 'idle', ready: true });
    // (a booth now says only that the job hasn't started)
    v.area.actions[`sequence-${sq.items[0]}`]();
    v.step();
    expect(v.heard('note').map((e) => e.text)).toEqual([sq.before, sq.before, sq.early]);
    v.area.actions['sequence-start']();
    v.step();
    expect(v.area.actions.sequence().phase).toBe('run');
    expect(v.heard('spotted').map((e) => e.text)).toEqual([sq.spotted]);
    expect(v.heard('note')).toHaveLength(3);
  });
});

describe('a catch in the update the job’s won in (../news.js hears the win through its fade)', () => {
  it('says the catch first, then the win: the people step before the place’s game', async () => {
    const v = visit('heistcon', { build: (S) => S.people() });
    await settle();
    v.step();
    v.area.actions.collected();
    v.step();
    v.area.actions['sequence-start']();
    v.step();
    const { order } = v.area.actions.sequence();
    for (const id of order.slice(0, -1)) {
      v.area.actions[`sequence-${id}`]();
      v.step();
    }
    v.step(15);
    const cat = v.area.actions.npcs().find((n) => n.id === 'heister-b1');
    expect(cat.hunting).toBe(true);
    // (Morty in her reach, and the last booth lifted, in the one update)
    Object.assign(v.state.morty, { x: cat.x + 0.6, z: cat.z });
    v.said.length = 0;
    v.area.actions[`sequence-${order.at(-1)}`]();
    v.step();
    expect(v.said.map(([n, e]) => [n, e.who ?? e.task ?? null])).toEqual([
      ['caught', 'heister-b1'],
      ['done', 'heistcon'],
      ['won', null], // (its record kept: a replay's pay, the purse's won)
    ]);
  });
});

describe('the stage’s climb (Fantasy World’s Stair Goblins)', () => {
  const tread = (d, i) => d.solids.find((s) => s.id === d.climb.stairs[i].steps[0]);
  const onTread = (v, l) => Object.assign(v.state.morty, { x: l.x, z: l.z, y: l.top, air: false });

  it('steps climbing() on Morty’s own position and poses a stair that stood: on its tread through its bite, he’s bitten', () => {
    const goblin = new THREE.Group();
    const v = visit('fantasy', { build: (S) => S.climb({ stairs: { [S.d.climb.stairs[0].id]: goblin } }) });
    const l = tread(v.S.d, 0);
    onTread(v, l);
    let low = 1;
    for (let i = 0; i < 100 && v.area.actions.climb().phase !== 'lost'; i++) {
      v.step(1, 0.05);
      low = Math.min(low, goblin.scale.y);
    }
    v.step(4, 0.05); // (the bite seen through, the game stood at its loss)
    low = Math.min(low, goblin.scale.y);
    expect(v.area.actions.climb()).toMatchObject({ phase: 'lost', on: l.id });
    expect(v.heard('caught').map((e) => e.text)).toEqual([v.S.d.climb.lost]);
    expect(low).toBeLessThan(0.95); // (the bite's snap down)
  });

  it('poses only the figures that stood: a stair whose figure never did is tame, and he stands on its tread through its bite', () => {
    const goblin = new THREE.Group();
    const v = visit('fantasy', { build: (S) => S.climb({ stairs: { [S.d.climb.stairs[1].id]: goblin } }) });
    const l = tread(v.S.d, 0);
    onTread(v, l);
    v.step(100, 0.05);
    expect(v.area.actions.climb()).toMatchObject({ phase: 'run', on: l.id });
    expect(v.area.actions.climb().t).toBeCloseTo(5, 5);
    expect(v.heard('caught')).toEqual([]);
    expect(goblin.userData.rest).toEqual({ ry: 0, s: 1 }); // (the one that stood, posed from its rest)
  });

  it('once its task’s done, sways the stairs at rest till he climbs again; then they bite as before, and nothing’s done again', () => {
    const goblin = new THREE.Group();
    const v = visit('fantasy', { build: (S) => S.climb({ stairs: { [S.d.climb.stairs[0].id]: goblin } }) });
    v.state.done = [v.S.d.climb.task];
    const turns = new Set();
    for (let i = 0; i < 100; i++) {
      v.step(1, 0.05);
      turns.add(goblin.rotation.y.toFixed(3));
    }
    expect(v.area.actions.climb().phase).toBe('idle');
    expect(goblin.scale.y).toBe(1);
    expect(turns.size).toBeGreaterThan(10); // (a slow sway)
    expect(v.area.actions.meter().on).toBe(false); // (no meter at rest)
    onTread(v, tread(v.S.d, 0));
    for (let i = 0; i < 100 && v.area.actions.climb().phase !== 'lost'; i++) v.step(1, 0.05);
    expect(v.area.actions.climb().phase).toBe('lost');
    expect(v.heard('caught').map((e) => e.text)).toEqual([v.S.d.climb.lost]);
    // (only its achievement, handed over once on the visit as ever)
    expect(v.heard('done')).toEqual([{ area: 'fantasy', task: 'fantasy', unlock: 'fantasy' }]);
  });
});

describe('the crowd’s cheer (the stage’s world round)', () => {
  it('hops the crowd on the beat from the frame its game’s task is done, and not for a task done before the visit', () => {
    crowd.hops = 0;
    const v = visit('blooddome');
    v.step(3);
    expect(crowd.hops).toBe(0);
    v.state.done = ['blooddome'];
    v.step();
    expect(crowd.hops).toBe(1);
    v.step(35, 0.1); // (a hop a beat, 1.5 s, for 6 s)
    expect(crowd.hops).toBe(3);
    v.step(60, 0.1);
    expect(crowd.hops).toBe(5);

    crowd.hops = 0;
    const back = visit('blooddome');
    back.state.done = ['blooddome'];
    back.step(60, 0.1);
    expect(crowd.hops).toBe(0);
  });
});

// a browser's localStorage, as a plain map, for the record's save
function withStore() {
  const m = new Map();
  vi.stubGlobal('window', { localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) } });
  return m;
}

describe('a place’s game run again once won, every win a run kept (./records.js)', () => {
  afterEach(() => vi.unstubAllGlobals());

  // (the first day from 2026-01-01 whose Rift is `place`, at noon)
  const dayOf = (place) => {
    for (let i = 0; i < 2000; i++) {
      const t = new Date(2026, 0, 1 + i, 12);
      if (riftOf(dayKey(t)).place === place) return t;
    }
    throw new Error(`no Rift at ${place}`);
  };

  // (each test here is played on gearworld’s Rift day, a place none of them visits, whatever today is: on a
  // place’s own Rift day its replay’s clock is short and its win says the Rift’s word last, ./rift.js. The
  // Rift’s own tests set their day over this one)
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(dayOf('gearworld'));
  });
  afterEach(() => vi.useRealTimers());

  // the Microverse's cells, carried in `steps` frames a trip
  const carry = (v, steps = 3) => {
    for (let i = 0; i < v.S.d.power.need; i++) {
      v.area.actions['power-take']();
      v.step(steps);
      v.area.actions['power-give']();
      v.step(steps);
    }
  };

  it('keeps the first win as a run, says nothing over the story’s toast, and deals the game again once the task’s kept', async () => {
    const m = withStore();
    const v = visit('microverse');
    await settle();
    v.step();
    carry(v);
    // (said every frame till the task's kept, as ever)
    expect(new Set(v.heard('done').map((e) => JSON.stringify(e)))).toEqual(new Set([JSON.stringify({ area: 'microverse', task: 'microverse', unlock: null })]));
    // (a first win's toast is the story's: no note to push it off)
    expect(v.heard('note')).toEqual([]);
    const best = JSON.parse(m.get('tp-rm-bests')).microverse;
    expect(best.stars).toBe(3);
    expect(best.t).toBeGreaterThan(0);
    expect(v.area.actions.power().phase).toBe('won'); // (still won till the task's kept)
    v.state.done = ['microverse'];
    v.step();
    expect(v.area.actions.power()).toMatchObject({ phase: 'idle', delivered: 0 });
    expect(v.area.actions.record()).toMatchObject({ t: 0, recorded: false, par: 15 });
  });

  it('deals the game with the perks on the render state, and as ever with none', async () => {
    withStore();
    const v = visit('microverse');
    await settle();
    v.step();
    expect(v.area.actions.power()).toMatchObject({ charge: 25, max: 25 });
    v.state.perks = { hearts: 0, clock: 1.2, stun: 0, laser: 1, window: 1 };
    v.step();
    expect(v.area.actions.power().max).toBeCloseTo(30);
    v.state.perks = null;
    v.step();
    expect(v.area.actions.power()).toMatchObject({ charge: 25, max: 25 });
  });

  it('hears a catch a spare heart forgave as a miss, and the run isn’t clean', async () => {
    withStore();
    const v = visit('needful');
    await settle();
    v.state.perks = { hearts: 1, clock: 1, stun: 0, laser: 1, window: 1 };
    v.step();
    const dl = v.S.d.deal;
    v.area.actions.setDeal({ bad: [dl.items[0]], left: 0 });
    for (let i = 0; i < 2; i++) {
      v.area.actions[`deal-${dl.items[0]}`]();
      v.step();
    }
    expect(v.area.actions.deal().phase).toBe('run');
    expect(v.heard('miss')).toHaveLength(1);
    expect(v.heard('caught')).toEqual([]);
    expect(v.area.actions.record().hurt).toBe(true);
  });

  it('hands over the place’s achievement once its game’s won, not only for the talk (the Microverse’s, Zeep’s)', async () => {
    withStore();
    const v = visit('microverse');
    await settle();
    v.step();
    carry(v);
    v.state.done = ['microverse'];
    v.step(3);
    expect(v.heard('done').filter((e) => e.unlock)).toEqual([{ area: 'microverse', task: 'microverse', unlock: 'microverse' }]);
  });

  it('plays the replay as the first: no task done again, a slower run not kept, and a loss still a catch', async () => {
    const m = withStore();
    const v = visit('microverse');
    v.state.done = ['microverse'];
    await settle();
    v.step();
    carry(v, 20);
    carry(v, 20); // (the second carried at once after the first: it's dealt again)
    // (no task done again: only the place's achievement, handed over once on the visit, ./records.js and `achieve`)
    expect(v.heard('done')).toEqual([{ area: 'microverse', task: 'microverse', unlock: 'microverse' }]);
    expect(v.heard('note').every((e) => e.after)).toBe(true);
    const notes = v.heard('note').map((e) => e.text);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatch(/^Run: \d+\.\d s, ★★★ \(par 15 s\)\. A new best\.$/);
    expect(notes[1]).toMatch(/Best: \d+\.\d s, ★★★\.$/);
    expect(Object.keys(JSON.parse(m.get('tp-rm-bests')))).toEqual(['microverse']);
    // (a third, left to run down: caught, as ever)
    v.area.actions['power-take']();
    v.step(30 * 30);
    expect(v.heard('caught')).toHaveLength(1);
  });

  it('marks a run with a wrong pick as not clean: a Jerry taken who isn’t ours', async () => {
    const m = withStore();
    const v = visit('jerryboree');
    await settle();
    v.step();
    const fd = v.S.d.find;
    v.area.actions.setFind({ ours: fd.items[0] });
    const wrong = fd.items[1];
    for (const u of [wrong, wrong, fd.items[0], fd.items[0]]) {
      v.area.actions[`find-${u}`]();
      v.step();
    }
    expect(v.area.actions.find().phase).toBe('won');
    expect(v.area.actions.record()).toMatchObject({ hurt: true, recorded: true });
    expect(JSON.parse(m.get('tp-rm-bests')).jerryboree.stars).toBeLessThan(3);
  });

  it('readies Heist-Con’s job again without its crew once its task’s done', () => {
    const v = visit('heistcon');
    v.state.done = ['heistcon'];
    v.step();
    expect(v.area.actions.sequence()).toMatchObject({ phase: 'idle', ready: true });
    v.area.actions['sequence-start']();
    v.step();
    expect(v.area.actions.sequence().phase).toBe('run');
    expect(v.area.actions.meter().on).toBe(true);
  });

  it('leaves a won freeze till the next visit: his first step would start it again at the vat', async () => {
    withStore();
    const v = visit('vat');
    await settle();
    v.step();
    v.area.actions.setFreeze({ phase: 'won' });
    v.step();
    v.state.done = ['vat'];
    v.step(10);
    expect(v.area.actions.freeze().phase).toBe('won');
    v.area.actions.calm();
    v.step();
    expect(v.area.actions.freeze().phase).toBe('idle');
  });

  it('plays a won sequence again as a memory game: its order shown, then hidden, a set longer each win', async () => {
    withStore();
    const v = visit('cablestudio');
    v.state.done = ['cablestudio'];
    await settle();
    v.step();
    const len = v.area.actions.sequence().order.length;
    expect(len).toBe(v.S.d.sequence.need);
    v.area.actions['sequence-start']();
    v.step(1, 0.05);
    const first = v.area.actions.sequence();
    expect(first.showing).toBe(first.order[0]);
    expect(v.area.actions.meter().line).toMatch(/^Watch the order: 1 of /);
    v.step(Math.ceil((len * 0.8 + 0.7) / 0.05), 0.05);
    expect(v.area.actions.sequence()).toMatchObject({ showing: null, hidden: true });
    expect(v.area.actions.meter().line).toMatch(/which is next\?/);
    for (const u of v.area.actions.sequence().order) {
      v.area.actions[`sequence-${u}`]();
      v.step(1, 0.05);
    }
    v.step(2, 0.05);
    expect(v.heard('note').at(-1).text).toMatch(/^Run: /);
    const next = v.area.actions.sequence();
    expect(next).toMatchObject({ phase: 'idle' });
    expect(next.order).toHaveLength(len + 1);
    // (the record's time is the run's alone, not the showing)
    expect(v.area.actions.record().t).toBe(0);
  });

  it('deals a replay a step harder: power’s ramp, the deal’s window, the find’s two clues; the first as ever', async () => {
    withStore();
    const fresh = visit('microverse');
    await settle();
    fresh.step();
    expect(fresh.area.actions.power().ramp).toBe(0);
    const again = visit('microverse');
    again.state.done = ['microverse'];
    await settle();
    again.step();
    expect(again.area.actions.power().ramp).toBe(REPLAY.ramp);
    const jerrys = visit('jerryboree');
    jerrys.state.done = ['jerryboree'];
    await settle();
    jerrys.step();
    expect(jerrys.area.actions.find().clues).toBe(2);
  });

  it('pushes its luck on a replayed deal: one more in the window, then banked and said', async () => {
    withStore();
    const v = visit('needful');
    v.state.done = ['needful'];
    await settle();
    v.step();
    const dl = v.S.d.deal;
    const [clean, more] = dl.items;
    v.area.actions.setDeal({ bad: dl.items.slice(2), left: 5 });
    for (const u of [clean, clean]) {
      v.area.actions[`deal-${u}`]();
      v.step();
    }
    expect(v.area.actions.deal().phase).toBe('more');
    for (const u of [more, more]) {
      v.area.actions[`deal-${u}`]();
      v.step();
    }
    expect(v.area.actions.deal()).toMatchObject({ phase: 'more', extra: 1 });
    v.step(Math.ceil(REPLAY.push / 0.05) + 2, 0.05);
    expect(v.heard('note').map((e) => e.text)).toContain(REPLAY.words.banked(1));
    expect(v.heard('caught')).toEqual([]);
  });

  it('deals the same run from the same seed', async () => {
    const order = async (seed) => {
      const v = visit('cablestudio');
      await settle();
      v.step();
      v.area.actions.setSeed(seed);
      return [v.area.actions.sequence().order, v.area.actions.seed()];
    };
    const [a, sa] = await order(42);
    const [b, sb] = await order(42);
    expect(a).toEqual(b);
    expect(sa).toBe(sb);
    const [c] = await order(43);
    expect(c).not.toEqual(a);
  });

  it('runs a place’s ring to hold: pressed, filled with him in it, the hunters on him, and its run kept with no task done', async () => {
    const m = withStore();
    const v = visit('gromflomites', { build: (S) => S.people() });
    await settle();
    v.step();
    const hd = v.S.d.hold;
    expect(v.area.actions.hold().phase).toBe('idle');
    v.area.actions['hold-start']();
    v.step();
    expect(v.area.actions.hold().phase).toBe('run');
    Object.assign(v.state.morty, { x: hd.x, z: hd.z });
    v.step(10);
    expect(v.area.actions.meter().line).toMatch(/^In the ring: \d+% held$/);
    // (no one on him at first; some by halfway, ../games/hold.js's released)
    expect(v.area.actions.npcs().some((n) => n.hunting)).toBe(false);
    v.area.actions.setHold({ fill: 0.5 });
    v.step();
    const after = v.area.actions.npcs().filter((n) => n.hunting).length;
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(v.area.actions.npcs().length + 1);
    // (out of it, it drains)
    const was = v.area.actions.hold().fill;
    Object.assign(v.state.morty, { x: hd.x + hd.r + 2 });
    v.step(5);
    expect(v.area.actions.hold().fill).toBeLessThan(was);
    v.area.actions.setHold({ fill: 0.99 });
    Object.assign(v.state.morty, { x: hd.x });
    v.step(10);
    expect(v.area.actions.hold().phase).toBe('idle'); // (won, kept, and dealt again)
    expect(v.heard('done')).toEqual([]);
    expect(v.heard('note').at(-1).text).toMatch(/^Run: /);
    expect(JSON.parse(m.get('tp-rm-bests')).gromflomites.stars).toBeGreaterThanOrEqual(1);
    expect(v.area.actions.npcs().every((n) => !n.hunting)).toBe(true);
  });

  it('plays today’s Rift as the day says: its seed, its short clock, said as he arrives, its win the streak’s', async () => {
    const m = withStore();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(dayOf('microverse'));
    try {
      const v = visit('microverse');
      v.state.done = ['microverse'];
      await settle();
      v.step(2);
      expect(v.area.actions.power().max).toBeCloseTo(25 * CLOCK_SHARE);
      expect(v.heard('note').map((e) => e.text)).toContain('Rift of the day: the clock’s short here today');
      carry(v);
      v.step(2);
      expect(JSON.parse(m.get('tp-rm-rift'))).toMatchObject({ last: dayKey(new Date()), streak: 1 });
      expect(v.heard('note').map((e) => e.text)).toContain('The Rift of the day is closed. Come back tomorrow for the next');
      // (and the first, story play of it is as ever: no short clock)
      const first = visit('microverse');
      await settle();
      first.step(2);
      expect(first.area.actions.power().max).toBe(25);
      // (and its story win, which makes it a replay, says nothing of the Rift over the story's own line)
      carry(first);
      first.state.done = ['microverse'];
      first.step(3);
      expect(first.heard('note').map((e) => e.text)).not.toContain('Rift of the day: the clock’s short here today');
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets a ring’s hunters out twice as fast on its Rift day, and as ever on another', async () => {
    withStore();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const out = async (day) => {
        vi.setSystemTime(day);
        const v = visit('gromflomites', { build: (S) => S.people() });
        await settle();
        v.step();
        v.area.actions['hold-start']();
        v.step();
        v.area.actions.setHold({ fill: 0.3 });
        v.step();
        return v.area.actions.npcs().filter((n) => n.hunting).length;
      };
      const rift = dayOf('gromflomites');
      let other = new Date(rift);
      other.setDate(other.getDate() + 1);
      while (riftOf(dayKey(other)).place === 'gromflomites') other.setDate(other.getDate() + 1);
      expect(await out(rift)).toBeGreaterThan(0);
      expect(await out(other)).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});


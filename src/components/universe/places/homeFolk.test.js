import { describe, expect, it, vi } from 'vitest';
import { meshyRig, withHands } from '../../../lib/three/meshyRig.fixture';

// (the clip library, stood in by the fixture’s clips: nothing is fetched in a test)
vi.mock('../../../lib/three/clipLibrary', async (actual) => {
  const lib = await actual();
  const rig = withHands(meshyRig());
  return { ...lib, forFigure: async (name) => (name === 'walk.ual' ? rig.clips.walk : rig.clips.idle).clone() };
});
// (the shared animator as it is, each one's updates written down: a figure is posed before it is first drawn)
const steps = vi.hoisted(() => []);
vi.mock('../../../lib/three/animator', async (actual) => {
  const lib = await actual();
  return {
    ...lib,
    createAnimator: (...a) => {
      const anim = lib.createAnimator(...a);
      const calls = [];
      steps.push(calls);
      const update = anim.update.bind(anim);
      anim.update = (dt, o) => (calls.push(o?.lodRate ?? 1), update(dt, o));
      return anim;
    },
  };
});
import { FOLK, LIVE } from './homeCast';
import { createHomeFolk } from './homeFolk';
import { homeThingsOf, planOf } from './homePlan';

// A station of the universe’s own aliens (their walks are files of their own; their idles the library’s,
// stood in above): each load a fresh figure on Meshy’s skeleton, as a file’s parse is.
const station = (cast) => ({ id: 'home', hall: { kind: 'atrium', w: 24, d: 16, h: 9 }, things() {}, cast });
const load = async (url) => {
  const rig = withHands(meshyRig());
  if (/-idle\.glb$/.test(url)) return { animations: [rig.clips.idle] };
  if (/-walk\.glb$/.test(url)) return { animations: [rig.clips.walk] };
  return { scene: rig.model, animations: [] };
};
const make = async (cast, tier = 'mid') => {
  const s = station(cast);
  const plan = planOf(s);
  const folk = createHomeFolk({ id: 'home', tier, plan, things: homeThingsOf('home', plan, s), load, station: s });
  await folk?.ready;
  return folk;
};
const frames = (folk, me, n = 30) => {
  for (let i = 0; i < n; i++) folk.update(1 / 30, me);
};

describe('the people in a home station, drawn', () => {
  it('is nobody where a station names nobody and stands no crowd, and only the crowd where it names nobody', async () => {
    const s = { ...station([]), crowd: false };
    const plan = planOf(s);
    expect(createHomeFolk({ id: 'home', tier: 'mid', plan, things: homeThingsOf('home', plan, s), load, station: s })).toBe(null);
    const folk = await make([]);
    expect(folk.count).toBe(0);
    expect(folk.crowd()).toBe(null);
    folk.fill();
    expect(folk.crowd().count).toBeGreaterThan(20);
    folk.dispose();
  });

  it('draws everyone as a still copy, a draw a body a room, and a draw a room for the spots under them', async () => {
    const folk = await make([{ who: 'lumen' }, { who: 'lumen' }, { who: 'brakk' }, { who: 'vex', room: 'lobby' }]);
    expect(folk.count).toBe(4);
    const drawn = folk.root.children.filter((o) => o.isInstancedMesh);
    const bodies = drawn.filter((o) => o.name !== 'home-folk-spots');
    expect(bodies.map((o) => [o.name, o.count]).sort()).toEqual([['home-folk-brakk', 1], ['home-folk-lumen', 2], ['home-folk-vex', 1]]);
    expect(drawn.filter((o) => o.name === 'home-folk-spots').map((o) => o.count).sort()).toEqual([1, 3]);
    // (nobody alive till someone walks the station)
    expect(folk.debug().people.every((p) => !p.alive)).toBe(true);
    folk.dispose();
  });

  it('gives the nearest few a skeleton, no more than the level allows, and lets them go still again', async () => {
    const folk = await make(Array.from({ length: 6 }, () => ({ who: 'tikk' })), 'low');
    const all = folk.debug().people;
    const first = all[0];
    frames(folk, { x: first.x + 1, z: first.z, yaw: 0, room: 'hall' });
    const live = folk.debug().people.filter((p) => p.alive);
    expect(live).toHaveLength(Math.min(LIVE.low, all.length));
    expect(live.map((p) => p.id)).toContain(first.id);
    expect(folk.root.children.filter((o) => o.name.startsWith('home-folk-live-') && o.visible)).toHaveLength(live.length);
    // (and their still copies not drawn at all, not stood at nothing: lane Z found Rick drawn twice, 82,150 triangles)
    const still = () => folk.root.children.filter((o) => o.isInstancedMesh && o.name !== 'home-folk-spots').reduce((n, o) => n + o.count, 0);
    expect(still()).toBe(all.length - live.length);
    // (gone still again, a different few: each copy drawn once, where it stands)
    frames(folk, { x: all.at(-1).x + 1, z: all.at(-1).z, yaw: 0, room: 'hall' });
    expect(still()).toBe(all.length - folk.debug().people.filter((p) => p.alive).length);
    // (out of the hall’s sight: nobody)
    frames(folk, null);
    folk.dispose();
  });

  it('poses whoever comes alive before they are drawn, however seldom the budget steps them (no bind pose, no T)', async () => {
    // (lane Z: a Twi’lek in Experience’s nave and Rick in the Terminal’s den were seen in their rig’s T: a figure
    // 10 to 28 m off is stepped on half the frames, beyond that a quarter, and was shown before its first step)
    steps.length = 0;
    const folk = await make(Array.from({ length: 3 }, () => ({ who: 'tikk' })), 'high');
    const first = folk.debug().people[0];
    frames(folk, { x: first.x + 20, z: first.z, yaw: 0, room: 'hall' }, 1);
    expect(folk.debug().people.some((p) => p.alive)).toBe(true);
    expect(steps.length).toBeGreaterThan(0);
    for (const calls of steps) expect(calls[0]).toBe(1);
    folk.dispose();
  });

  it('has two stood face to face take turns, one talking while the other listens', async () => {
    const folk = await make(Array.from({ length: 8 }, () => ({ who: 'quill' })), 'ultra');
    const pair = folk.debug().people.find((p) => p.mate);
    expect(pair).toBeTruthy();
    // (stood well off, so neither turns to you)
    const me = { x: pair.x + 6, z: pair.z, yaw: 0, room: 'hall' };
    const turn = () => {
      const all = folk.debug().people;
      const a = all.find((p) => p.id === pair.id);
      const b = all.find((p) => p.id === pair.mate);
      return [a.upper, b.upper];
    };
    for (let i = 0; i < 40; i++) {
      frames(folk, me, 1);
      await Promise.resolve();
    }
    const first = turn();
    expect(first.sort()).toEqual(['listen', 'talk']);
    // (after a turn, the other speaks)
    const said = turn().indexOf('talk');
    for (let i = 0; i < 30 * 5; i++) {
      frames(folk, me, 1);
      if (i % 10 === 0) await Promise.resolve();
    }
    expect(turn().indexOf('talk')).not.toBe(-1);
    expect(turn()[said]).toBe('listen');
    folk.dispose();
  });

  it('answers E with their lines in turn, to whoever you face', async () => {
    const folk = await make([{ who: 'sable', line: ['One.', 'Two.'] }, { who: 'orrin' }]);
    const p = folk.debug().people.find((x) => x.who === 'sable');
    const me = { x: p.x, z: p.z + 1.5, yaw: 0, room: 'hall' };
    frames(folk, me);
    const spot = folk.near(me);
    expect(spot).toMatchObject({ kind: 'talk', name: FOLK.sable.name });
    expect(spot.say()).toEqual({ name: FOLK.sable.name, line: 'One.' });
    expect(folk.near(me).say().line).toBe('Two.');
    expect(folk.near(me).say().line).toBe('One.');
    expect(folk.near({ ...me, yaw: Math.PI })).toBe(null);
    // (nothing to say: nothing to press)
    const mute = folk.debug().people.find((x) => x.who === 'orrin');
    expect(folk.near({ x: mute.x, z: mute.z + 1.5, yaw: 0 })?.id).not.toBe(mute.id);
    folk.dispose();
  });

  it('walks a walker along its round while it is alive, and stands you round whoever stays', async () => {
    const folk = await make([{ who: 'tikk', does: 'walk', to: ['hall', 'hall'] }, { who: 'quill' }]);
    const w = () => folk.debug().people.find((x) => x.who === 'tikk');
    const was = w();
    for (let i = 0; i < 30 * 40; i++) folk.update(1 / 30, { x: w().x + 5, z: w().z, yaw: 0, room: 'hall' });
    expect(Math.hypot(w().x - was.x, w().z - was.z)).toBeGreaterThan(0.5);
    expect(folk.bodies()).toHaveLength(1);
    expect(folk.solids()).toHaveLength(1);
    expect(folk.solids()[0].circle.r).toBeGreaterThan(0.2);
    folk.dispose();
  });
});

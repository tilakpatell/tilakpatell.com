import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldCast } from '../../lib/npc/world.js';
import { CAST_WORLD } from './crewAi.js';
import { HOLD_SECONDS } from './crewDialogue.js';
import { REACTION_CLIPS, RELIEF, archetypeOf, createTourCrew, membersOf, presenceOf } from './tourCrew.js';

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
};
// a deck's figure at (x, z): its post, a holder that stands it, and an animator that records what it plays
function figureAt(id, x, z, { kind = 'officer', y = 0, clips = [...Object.values(REACTION_CLIPS), RELIEF] } = {}) {
  const holder = new T.Group();
  holder.position.set(x, y, z);
  // (facing aft, toward the walker at the origin)
  holder.rotation.y = 0;
  const plays = [];
  const looks = [];
  const anim = { has: (name) => clips.includes(name), play: (name) => { plays.push(name); return Promise.resolve('done'); }, look: (t) => looks.push(t ? t.toArray() : null) };
  return { post: { id, kind, at: [x, z], y }, holder, anim, plays, looks };
}
const roomWith = (id, figures) => ({ id, crew: { figures } });
const EYE = [0, 1.89, 0];

function make({ meter = true } = {}) {
  const paid = [];
  const gestures = [];
  const rests = new Map();
  const crew = createTourCrew({
    cast: createWorldCast({ world: CAST_WORLD, storage: memoryStorage(), now: () => 1000 }),
    can: (power, now) => meter && !((rests.get(power) ?? -Infinity) > now),
    pay: (power, now) => {
      paid.push(power);
      rests.set(power, now + 4);
      return { ok: true };
    },
    gesture: (name) => gestures.push(name) > 0,
    world: () => ({ shieldsPct: 80, foesRemaining: 3, battlePhase: 'engaged', alarm: 'none' }),
  });
  return { crew, paid, gestures };
}
const run = (crew, from, frames, opts = {}) => {
  for (let i = 0; i < frames; i++) crew.step(0.1, { eye: EYE, yaw: 0, who: 'vader', now: from + i * 0.1, force: { meter: 100, max: 100 }, ...opts });
};

describe('the crew a room stands, as minds', () => {
  it('names each post’s kind of person by its room and its place', () => {
    expect(archetypeOf('bridge', { kind: 'trooper' })).toBe('stormtrooper');
    expect(archetypeOf('bridge', { kind: 'officer', y: -1.7 })).toBe('pit_tech');
    expect(archetypeOf('bridge', { kind: 'officer' })).toBe('bridge_officer');
    expect(archetypeOf('hangar', { kind: 'officer' })).toBe('hangar_officer');
    expect(archetypeOf('gunnery', { kind: 'officer' })).toBe('gunnery_officer');
    expect(archetypeOf('corridor', { kind: 'officer' })).toBe('bridge_officer');
    expect(archetypeOf('bridge', { kind: 'admiral' })).toBe('admiral_piett');
  });
  it('stands each one where his figure stands, and the one left stood among them', () => {
    const members = membersOf(roomWith('bridge', [figureAt('o1', 0.5, -2.5)]), { who: 'vader', x: 1, z: 2, yaw: 0 });
    expect(members.map((m) => [m.npc.id, m.npc.archetype, m.npc.room])).toEqual([['o1', 'bridge_officer', 'bridge'], ['vader', 'darth_vader', 'bridge']]);
    expect(members[0].npc.position).toEqual([0.5, 0, -2.5]);
    expect(membersOf({ id: 'holocomm' })).toEqual([]);
  });
  it('reads the alarm as presence’s state: the acts stay offered under red, with no help', () => {
    expect(presenceOf('none')).toBe('calm');
    expect(presenceOf('alert')).toBe('calm');
    expect(presenceOf('red')).toBe('alert');
  });
});

describe('talking to the crew on the walk', () => {
  it('takes nobody and leaves G, R, F and Q to the Force until the right button is held on someone', () => {
    const { crew } = make();
    crew.show(roomWith('bridge', [figureAt('o1', 0, -2.5)]));
    run(crew, 1, 1);
    expect(crew.talking()).toBe(false);
    expect(crew.press('answer1', true, 'vader')).toBe(false);
    crew.hold(true);
    run(crew, 1.1, 1);
    expect(crew.talking()).toBe(true);
    // (on the helm, the plot or in a call the hold takes nobody)
    run(crew, 1.2, 1, { free: false });
    expect(crew.talking()).toBe(false);
    run(crew, 1.3, 1);
    expect(crew.talking()).toBe(true);
    crew.hold(false);
    run(crew, 1.4, 1);
    expect(crew.talking()).toBe(false);
  });

  it('pays F’s Force warning from the one meter, raises Vader’s hand, and staggers the one it is turned on, who breathes again after', () => {
    const { crew, paid, gestures } = make();
    const officer = figureAt('o1', 0, -2.5);
    crew.show(roomWith('bridge', [officer]));
    crew.hold(true);
    run(crew, 1, 1);
    expect(crew.press('answer3', true, 'vader')).toBe(true);
    run(crew, 1.1, Math.ceil(HOLD_SECONDS / 0.1) + 1);
    expect(paid).toEqual(['grip']);
    expect(gestures).toEqual(['force']);
    expect(officer.plays).toContain(REACTION_CLIPS.throatClutch);
    // (the grip rests: no second warning is offered unpaid)
    crew.press('answer3', false, 'vader');
    expect(crew.press('answer3', true, 'vader')).toBe(true);
    run(crew, 2, Math.ceil(HOLD_SECONDS / 0.1) + 1);
    expect(paid).toEqual(['grip']);
    // (the fright passes: relief)
    run(crew, 3, 40);
    expect(officer.plays.at(-1)).toBe(RELIEF);
    // (and his head turned to the one before him while he saw him)
    expect(officer.looks.some(Boolean)).toBe(true);
  });

  it('says a tap’s words and pays nothing for them; Piett has no Force to pay with', () => {
    const { crew, paid, gestures } = make();
    crew.show(roomWith('bridge', [figureAt('o1', 0, -2.5)]));
    crew.hold(true);
    run(crew, 1, 1);
    expect(crew.press('answer1', true, 'vader')).toBe(true);
    const model = crew.step(0.1, { eye: EYE, yaw: 0, who: 'vader', now: 1.2 });
    expect(model.subtitle?.playerLine).toBeTruthy();
    expect(paid).toEqual([]);
    expect(gestures).toEqual([]);
    crew.press('answer1', false, 'vader');
    run(crew, 2, 1, { who: 'piett' });
    // (Piett's F is the fleet briefing: words alone)
    expect(crew.press('answer3', true, 'piett')).toBe(true);
    run(crew, 2.1, Math.ceil(HOLD_SECONDS / 0.1) + 1, { who: 'piett' });
    expect(paid).toEqual([]);
  });

  it('dims the Force acts while the meter cannot pay, and never says one unpaid', () => {
    const { crew, paid } = make({ meter: false });
    crew.show(roomWith('bridge', [figureAt('o1', 0, -2.5)]));
    crew.hold(true);
    const model = crew.step(0.1, { eye: EYE, yaw: 0, who: 'vader', now: 1, force: { meter: 10, max: 100 } });
    expect(model.lockOn.prompts.find((p) => p.key === 'F')).toMatchObject({ cooling: true });
    crew.press('answer3', true, 'vader');
    run(crew, 1.1, 10);
    expect(paid).toEqual([]);
  });

  it('lets the crew in reach feel a power used near them, and nobody the sense', () => {
    const { crew } = make();
    const near = figureAt('o1', 0, -2.5);
    const far = figureAt('o2', 0, -30);
    crew.show(roomWith('bridge', [near, far]));
    run(crew, 1, 1);
    expect(crew.felt('sense', EYE, 0, 'vader')).toEqual([]);
    const felt = crew.felt('grip', EYE, 0, 'vader');
    expect(felt.map((r) => r.id)).toEqual(['o1']);
    expect(crew.felt('push', EYE, 0, 'piett')).toEqual([]);
  });

  it('lets one room’s crew go for the next, and keeps nothing of a room with none', () => {
    const { crew } = make();
    crew.show(roomWith('bridge', [figureAt('o1', 0, -2.5)]));
    expect(crew.npcs()).toHaveLength(1);
    crew.show(roomWith('hangar', [figureAt('h1', 1, -2), figureAt('h2', -1, -2)]));
    expect(crew.npcs().map((n) => n.room)).toEqual(['hangar', 'hangar']);
    crew.show({ id: 'holocomm' });
    expect(crew.npcs()).toEqual([]);
    expect(crew.step(0.1, { eye: EYE })).toBeNull();
    crew.dispose();
  });
});

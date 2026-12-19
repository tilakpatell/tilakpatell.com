import { describe, expect, it, vi } from 'vitest';
import { CAST_KEY } from '../../lib/npc/ledger.js';
import { CLIPS } from '../../lib/three/clipLibrary.js';

// only the clips' registry is read here: no file is loaded, so the loader is left out
vi.mock('../../lib/three/gltf', () => ({ gltfLoader: () => null }));
import { createCrewMember } from './crewAi.js';
import { HOLD_SECONDS } from './crewDialogue.js';
import {
  NEEDS_MOTION, POSE_AFTER, POSE_CLIPS, POSE_KEYS, createCrewInteraction, createFocus, createPose, findFocusedNpc, forceReactions, playablePose, stepFocus, stepPose, triggerPose,
} from './crewInteract.js';

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), data };
};
const savedPeople = (storage) => Object.fromEntries(JSON.parse(storage.data.get(CAST_KEY)).universes.tilakverse.people);
// an officer at (x, z), facing aft toward the origin
const officerAt = (id, x, z, extra = {}) => createCrewMember({ id, archetype: 'bridge_officer', room: 'bridge', at: [x, z], yaw: Math.PI, ...extra });
const VADER = { who: 'vader', position: [0, 0, 0], yaw: 0, room: 'bridge' };
const HELD = { held: true };
const battle = { shieldsPct: 0.7, foesRemaining: 2, battlePhase: 'engaged', hangarReady: 1, room: 'bridge' };

describe('findFocusedNpc, the candidate in the eye', () => {
  const crew = [officerAt('ahead', 0, -3), officerAt('aside', 1.6, -3), officerAt('far', 0, -6), officerAt('behind', 0, 3)];

  it('picks the person nearest the middle of the view, within reach and the cone', () => {
    expect(findFocusedNpc(crew, [0, 0, 0], 0)?.id).toBe('ahead');
    expect(findFocusedNpc(crew, [0, 0, 0], Math.PI)?.id).toBe('behind');
    expect(findFocusedNpc(crew, { x: 0, z: 0 }, -0.49)?.id).toBe('aside');
  });

  it('picks nobody past the reach, outside the cone, hidden, or the walked one’s own figure', () => {
    expect(findFocusedNpc([crew[2]], [0, 0, 0], 0)).toBeNull();
    expect(findFocusedNpc([crew[0]], [0, 0, 0], 0.6)).toBeNull();
    expect(findFocusedNpc([{ ...crew[0], hidden: true }], [0, 0, 0], 0)).toBeNull();
    expect(findFocusedNpc([{ ...crew[0], self: true }], [0, 0, 0], 0)).toBeNull();
    expect(findFocusedNpc(crew, null, 0)).toBeNull();
    expect(findFocusedNpc([crew[2]], [0, 0, 0], 0, 7)?.id).toBe('far');
  });
});

describe('stepFocus, the gate', () => {
  it('never owns without a hold, nor with a hold and nobody in the eye', () => {
    const s = createFocus();
    expect(stepFocus(s, { candidate: 'a', held: false })).toEqual({ target: null, owns: false });
    expect(stepFocus(s, { candidate: null, held: true })).toEqual({ target: null, owns: false });
  });

  it('keeps its person after they leave the cone, never jumps to a neighbour, and lets go on release', () => {
    const s = createFocus();
    expect(stepFocus(s, { candidate: 'a', held: true })).toEqual({ target: 'a', owns: true });
    expect(stepFocus(s, { candidate: null, held: true })).toEqual({ target: 'a', owns: true });
    expect(stepFocus(s, { candidate: 'b', held: true })).toEqual({ target: 'a', owns: true });
    expect(stepFocus(s, { candidate: 'b', held: false })).toEqual({ target: null, owns: false });
    expect(stepFocus(s, { candidate: 'b', held: true }).target).toBe('b');
  });

  it('does not own while the Force holds something: G again is a throw, not a word', () => {
    const s = createFocus();
    expect(stepFocus(s, { candidate: 'a', held: true, forceBusy: true })).toEqual({ target: 'a', owns: false });
    expect(stepFocus(s, { candidate: 'a', held: true, forceBusy: false }).owns).toBe(true);
  });
});

describe('poses', () => {
  it('eases a weight up, holds it, and lets it fall', () => {
    const pose = triggerPose(createPose(), { throatClutch: 1 }, 1);
    for (let i = 0; i < 5; i++) stepPose(pose, 0.1);
    expect(pose.throatClutch).toBeGreaterThan(0.9);
    for (let i = 0; i < 20; i++) stepPose(pose, 0.1);
    expect(pose.throatClutch).toBeLessThan(0.05);
    expect(POSE_KEYS).toEqual(['salute', 'attention', 'throatClutch', 'flinch', 'nod', 'kneel', 'cower']);
  });

  it('plays recorded clips that are on main, by their names in clipLibrary.js, and only the throat waits on a motion job', () => {
    const named = POSE_KEYS.map((k) => POSE_CLIPS[k]).filter((c) => c != null);
    expect(named.length).toBe(POSE_KEYS.length - 1);
    for (const clip of [...named, ...Object.values(POSE_AFTER)]) expect(Object.hasOwn(CLIPS, clip), clip).toBe(true);
    expect(POSE_CLIPS).toMatchObject({ salute: 'alert', attention: 'alert', flinch: 'hit.face', nod: 'nod', kneel: 'kneel.fix', cower: 'scared' });
    expect(CLIPS[POSE_CLIPS.nod].url).toMatch(/ual-nod\.glb$/);
    expect(CLIPS[POSE_CLIPS.flinch].url).toMatch(/act-hit\.face\.glb$/);
    expect(POSE_AFTER).toEqual({ kneel: 'stand.up' });
    expect(NEEDS_MOTION).toEqual(['throatClutch']);
  });

  it('turns toward a yaw at a measured rate, the short way round', () => {
    const pose = createPose();
    stepPose(pose, 0.1, 3);
    expect(pose.turnYaw).toBe(3);
    // 3 to −3 is 0.28 rad through the back, not 6 rad the long way
    stepPose(pose, 0.1, -3);
    expect(pose.turnYaw).toBeCloseTo(-3);
    const slow = createPose();
    stepPose(slow, 0.1, 0);
    stepPose(slow, 0.1, 2);
    expect(slow.turnYaw).toBeCloseTo(0.4);
    stepPose(pose, 0.1, null);
    expect(pose.turnYaw).toBeNull();
  });

  it('draws only the weights whose clip the body has', () => {
    const pose = triggerPose(createPose(), { salute: 1, flinch: 1, throatClutch: 1 }, 2);
    stepPose(pose, 0.1, 1);
    const none = playablePose(pose);
    expect(POSE_KEYS.every((k) => none[k] === 0)).toBe(true);
    expect(none.turnYaw).toBe(1);
    const some = playablePose(pose, (clip) => clip === POSE_CLIPS.flinch);
    expect(some.flinch).toBeGreaterThan(0);
    expect(some.salute).toBe(0);
    // a body that has every clip still draws no throat held until one is recorded
    expect(playablePose(pose, () => true).throatClutch).toBe(0);
  });
});

describe('the Force near the crew', () => {
  it('makes everyone in the room within reach react, the gripped one most, once a happening', () => {
    const crew = [officerAt('a', 0, -3), officerAt('b', 2, -2), officerAt('c', 0, -20), createCrewMember({ id: 'g', archetype: 'gunnery_officer', room: 'gunnery', at: [0, -1] })];
    const out = forceReactions(crew, 'grip', [0, 0, 0], 8, { room: 'bridge', targetId: 'b' });
    expect(out.map((r) => r.id)).toEqual(['a', 'b']);
    expect(out.find((r) => r.id === 'b').reaction).toBe('throat_clutch');
    expect(forceReactions(crew, 'grip', [0, 0, 0], 8, { room: 'bridge', targetId: 'b' })).toEqual([]);
    expect(forceReactions(crew, 'lightning', [0, 0, 0], 8)).toEqual([]);
  });
});

describe('createCrewInteraction', () => {
  const make = (extra = {}) => {
    const storage = memoryStorage();
    const results = [];
    const crew = [officerAt('o1', 0, -2.5), officerAt('o2', 1.5, -3)];
    const ix = createCrewInteraction({ crew, storage, now: () => 1000, hud: false, onResult: (r) => results.push(r), ...extra });
    return { ix, storage, results, crew };
  };

  it('leaves G, R, F and Q to the Force unless focus is held on a person', () => {
    const { ix } = make();
    ix.focus([0, 0, 0], 0, VADER);
    expect(ix.focused).toBeNull();
    expect(ix.press('G', true, VADER, battle)).toBe(false);
    ix.focus([0, 0, 0], Math.PI, VADER, HELD);
    expect(ix.focused).toBeNull();
    ix.focus([0, 0, 0], 0, VADER, { held: false });
    ix.focus([0, 0, 0], 0, VADER, HELD);
    expect(ix.focused?.id).toBe('o1');
    expect(ix.press('G', true, VADER, battle)).toBe(true);
    expect(ix.press('X', true, VADER, battle)).toBe(false);
    expect(ix.press('C', true, VADER, battle)).toBe(false);
    // a slot can be handed in as well as its letter
    expect(ix.press('answer3', true, VADER, battle)).toBe(true);
  });

  it('reads the letters from the caps table it is handed', () => {
    const { ix, results } = make({ caps: { answer1: '1', answer2: '2', answer3: '3', answer4: '4' } });
    ix.focus([0, 0, 0], 0, VADER, HELD);
    expect(ix.press('G', true, VADER, battle)).toBe(false);
    expect(ix.press('1', true, VADER, battle)).toBe(true);
    expect(results[0].action).toBe('demand_report');
    expect(ix.step(0.1, { tSeconds: 0.1, player: VADER, world: battle }).lockOn.prompts.map((p) => p.key)).toEqual(['1', '2', '3', '4']);
  });

  it('keeps the lock while the eye wanders, and gives the keys back while the Force holds something', () => {
    const { ix } = make();
    ix.focus([0, 0, 0], 0, VADER, HELD);
    ix.focus([0, 0, 0], 1.2, VADER, HELD);
    expect(ix.focused?.id).toBe('o1');
    ix.focus([0, 0, 0], 0, VADER, { held: true, forceBusy: true });
    expect(ix.focused).toBeNull();
    expect(ix.locked?.id).toBe('o1');
    expect(ix.press('G', true, VADER, battle)).toBe(false);
  });

  it('speaks on a tap and puts the line in the subtitle', () => {
    const { ix, results } = make();
    ix.focus([0, 0, 0], 0, VADER, HELD);
    ix.press('G', true, VADER, { ...battle, tSeconds: 1 });
    expect(results[0]).toMatchObject({ action: 'demand_report', success: true });
    const model = ix.step(0.1, { tSeconds: 1.2, player: VADER, world: battle });
    expect(model.subtitle.playerLine).toBe('Report.');
    expect(model.lockOn).toMatchObject({ active: true, id: 'o1' });
  });

  it('fires a held act only after HOLD_SECONDS, and not if let go early', () => {
    const { ix, results } = make();
    ix.focus([0, 0, 0], 0, VADER, HELD);
    ix.press('R', true, VADER, battle);
    ix.step(0.1, { tSeconds: 0.1, player: VADER, world: battle });
    ix.step(0.1, { tSeconds: 0.2, player: VADER, world: battle });
    expect(ix.model.lockOn.prompts[1].progress).toBeGreaterThan(0.3);
    expect(ix.press('R', false, VADER, battle)).toBe(true);
    ix.step(0.1, { tSeconds: 0.8, player: VADER, world: battle });
    expect(results).toEqual([]);
    ix.press('R', true, VADER, battle);
    for (let i = 0; i < Math.ceil(HOLD_SECONDS / 0.1); i++) ix.step(0.1, { tSeconds: 1 + i * 0.1, player: VADER, world: battle });
    expect(results[0]).toMatchObject({ action: 'force_warning', lethal: false });
    expect(ix.poseOf('o1').throatClutch).toBeGreaterThan(0);
  });

  it('takes a held key’s down once: a repeated key-down neither starts it again nor resets its hold', () => {
    const { ix, results } = make();
    ix.focus([0, 0, 0], 0, VADER, HELD);
    ix.press('R', true, VADER, battle);
    ix.step(0.3, { tSeconds: 0.1, player: VADER, world: battle });
    ix.step(0.1, { tSeconds: 0.2, player: VADER, world: battle });
    expect(ix.press('R', true, VADER, battle)).toBe(true);
    expect(ix.hold.t).toBeCloseTo(0.2);
    for (let i = 0; i < 4; i++) ix.step(0.1, { tSeconds: 0.3 + i * 0.1, player: VADER, world: battle });
    expect(results.map((r) => r.action)).toEqual(['force_warning']);
    // a tap is spoken once for one down, however often the key repeats
    ix.press('G', true, VADER, { ...battle, tSeconds: 2 });
    ix.press('G', true, VADER, { ...battle, tSeconds: 2.1 });
    expect(results.map((r) => r.action)).toEqual(['force_warning', 'demand_report']);
    expect(ix.press('G', false, VADER, battle)).toBe(true);
    expect(ix.press('G', false, VADER, battle)).toBe(false);
  });

  it('goes by presence’s state as given: one key in a fight, nothing in down, and no state read from the alarm', () => {
    const { ix } = make();
    ix.focus([0, 0, 0], 0, VADER, HELD);
    const model = ix.step(0.1, { tSeconds: 0.1, player: VADER, world: battle, presence: 'fight' });
    expect(model.lockOn.prompts.map((p) => p.key)).toEqual(['G']);
    expect(ix.press('R', true, VADER, battle)).toBe(false);
    expect(ix.press('G', true, VADER, battle)).toBe(true);
    const red = ix.step(0.1, { tSeconds: 0.2, player: VADER, world: { ...battle, alarm: 'red' } });
    expect(red.state).toBe('calm');
    expect(red.lockOn.prompts).toHaveLength(4);
    const down = ix.step(0.1, { tSeconds: 0.3, player: VADER, world: battle, presence: 'down' });
    expect(down.lockOn).toBeNull();
    expect(ix.press('F', true, VADER, battle)).toBe(false);
  });

  it('makes those who saw a Force warning warier, says what it spends, and keeps no cooldown of its own', () => {
    const { ix, crew } = make();
    const r = ix.interact('o1', 'force_warning', VADER, { ...battle, tSeconds: 5 });
    expect(r.spends).toBe('grip');
    expect(crew[1].gossip.caution).toBeGreaterThan(0);
    expect(ix).not.toHaveProperty('force');
    ix.focus([0, 0, 0], 0, VADER, HELD);
    // the Force acts are offered again at once: only the one meter rests them
    ix.step(0.1, { tSeconds: 5.1, player: VADER, world: battle });
    expect(ix.model.lockOn.prompts.find((p) => p.key === 'Q').cooling).toBe(false);
    const resting = { ...VADER, forceReady: false };
    ix.step(0.1, { tSeconds: 5.2, player: resting, world: battle, force: { meter: 5, max: 100 } });
    expect(ix.model.lockOn.prompts.find((p) => p.key === 'Q')).toMatchObject({ cooling: true, meter: 0.05 });
    // a resting Force still keeps its key from the powers while a person is held
    expect(ix.press('Q', true, resting, battle)).toBe(true);
  });

  it('writes only the person addressed to the cast, a reprimand as a grudge, and brings it back next visit', () => {
    const { ix, storage, crew } = make();
    for (const t of [1, 2, 3]) ix.interact('o1', 'force_warning', VADER, { ...battle, tSeconds: t });
    ix.dispose();
    const people = savedPeople(storage);
    expect(people['destroyer:bridge:o1'].tally.grudge).toBe(3);
    expect(people['destroyer:bridge:o1'].events.some((e) => e.type === 'grudge' && e.data?.act === 'reprimand')).toBe(true);
    expect(people['destroyer:bridge:o1'].role).toBe('caller');
    expect(people['destroyer:bridge:o2']).toBeUndefined();
    expect(crew[1].gossip.caution).toBeGreaterThan(0);
    const again = createCrewInteraction({ crew: [officerAt('o1', 0, -2.5)], storage, hud: false });
    expect(again.npcs[0].memoryRecord.grudgeScore).toBe(36);
    expect(again.npcs[0].memoryRecord.scarsAndInjuries).toContain('bruised_throat');
  });

  it('lets nobody feel the sense, and nobody keep a grudge for it', () => {
    const { ix, storage, crew } = make();
    const fear = crew[1].meters.fear;
    expect(ix.notifyForceEvent('sense', [0, 0, 0], 8, { room: 'bridge', targetId: 'o2', tSeconds: 2 })).toEqual([]);
    expect(crew[1].meters.fear).toBe(fear);
    ix.flush();
    expect(storage.data.has(CAST_KEY) ? savedPeople(storage)['destroyer:bridge:o2'] : undefined).toBeUndefined();
  });

  it('makes nearby crew flinch at a power and remembers only the one it was turned on', () => {
    const { ix, storage } = make();
    const reacted = ix.notifyForceEvent('grip', [0, 0, 0], 8, { room: 'bridge', targetId: 'o2', tSeconds: 2 });
    expect(reacted.map((r) => r.id).sort()).toEqual(['o1', 'o2']);
    ix.step(0.1, { tSeconds: 2.1, player: { ...VADER, position: [0, 0, 20] }, world: battle });
    expect(ix.poseOf('o1').flinch).toBeGreaterThan(0);
    expect(ix.poseOf('o2').throatClutch).toBeGreaterThan(0);
    ix.flush();
    const people = savedPeople(storage);
    expect(people['destroyer:bridge:o2'].tally.grudge).toBe(1);
    expect(people['destroyer:bridge:o1']).toBeUndefined();
  });

  it('takes a cast it is handed, and writes nothing to the save itself', () => {
    const noted = [];
    const cast = { recall: () => ({ met: 0 }), note: (...a) => noted.push(a), flush: () => true };
    const ix = createCrewInteraction({ crew: [officerAt('o1', 0, -2.5)], cast, hud: false });
    ix.interact('o1', 'demand_report', VADER, battle);
    ix.interact('o1', 'demand_report', VADER, { ...battle, tSeconds: 1 });
    // a meeting is noted once a visit, not at every press
    expect(noted).toEqual([['destroyer:bridge:o1', { seed: 'o1', role: 'caller' }, { type: 'spoke', place: 'bridge' }]]);
  });

  it('lists who is in a room for the Force’s sense', () => {
    const { ix } = make();
    expect(ix.peopleFor('bridge').map((p) => p.id)).toEqual(['o1', 'o2']);
    expect(ix.peopleFor('hangar')).toEqual([]);
  });

  it('turns heads toward Vader as he comes near, and salutes', () => {
    const { ix } = make();
    for (let i = 0; i < 5; i++) ix.step(0.1, { tSeconds: i * 0.1, player: VADER, world: battle });
    const pose = ix.poseOf('o1');
    expect(pose.turnYaw).not.toBeNull();
    expect(pose.salute).toBeGreaterThan(0);
  });

  it('as Piett before a standing Vader, reports up the chain', () => {
    const vader = createCrewMember({ id: 'vader', archetype: 'darth_vader', room: 'bridge', at: [0, -2], yaw: Math.PI });
    const ix = createCrewInteraction({ crew: [vader], storage: memoryStorage(), hud: false });
    const piett = { who: 'piett', position: [0, 0, 0], yaw: 0, room: 'bridge' };
    ix.focus([0, 0, 0], 0, piett, HELD);
    expect(ix.focused?.id).toBe('vader');
    ix.press('G', true, piett, battle);
    const model = ix.step(0.1, { tSeconds: 0.1, player: piett, world: battle });
    expect(model.subtitle.line).toBe('Proceed.');
    expect(model.lockOn.who).toBe('Darth Vader · Lord Vader');
  });

  it('shows a panicked person’s fear in how they stand, not in numbers', () => {
    const { ix, crew } = make();
    crew[0].meters.fear = 0.95;
    ix.step(0.1, { tSeconds: 0.1, player: { ...VADER, position: [0, 0, 20] }, world: battle });
    expect(crew[0].mood).toBe('panicked');
    expect(ix.poseOf('o1').cower).toBeGreaterThan(0);
    expect(ix.poseOf('o2').cower).toBe(0);
  });

  it('paints a HUD painter it is handed', () => {
    const painted = [];
    const ix = createCrewInteraction({ crew: [officerAt('o1', 0, -2.5)], storage: memoryStorage(), hud: { update: (m) => painted.push(m), dispose() {} } });
    ix.focus([0, 0, 0], 0, VADER, HELD);
    ix.step(0.1, { tSeconds: 0.1, player: VADER, world: battle });
    expect(painted.at(-1).lockOn.id).toBe('o1');
  });
});

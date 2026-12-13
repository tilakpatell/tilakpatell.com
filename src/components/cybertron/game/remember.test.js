import { describe, expect, it } from 'vitest';
import { createWorldCast } from '../../../lib/npc/world';
import { AREAS } from './areas';
import { ARRIVALS, GREETS, VOICED, WORLD, bossLine, greetLine, idOf, newVisit, notesOf, talkLine } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const STRANGER = { met: 0, again: false, known: false };
const AGAIN = { met: 1, again: true, known: true };
const person = (area, id) => AREAS[area].people.find((p) => p.id === id);

describe('Cybertron on the cast', () => {
  it('keeps one id a person, a boss or a talk alike', () => {
    expect(idOf('shockwave')).toBe(`${WORLD}:shockwave`);
    expect(idOf(person('kaon', 'shockwave'))).toBe(idOf('shockwave'));
  });

  it('moves every person’s lines to the matcher, the round going as before', () => {
    for (const area of Object.values(AREAS)) {
      for (const p of area.people ?? []) {
        for (let k = 0; k < (p.lines?.length ?? 0) * 2; k++) expect(talkLine(p, k)).toBe(p.lines[k % p.lines.length]);
      }
    }
  });

  it('greets someone met before in the side’s own words, a stranger not at all, once a visit', () => {
    expect(greetLine(person('base', 'ratchet'), 'base', STRANGER, {})).toBeNull();
    const memory = {};
    expect(greetLine(person('base', 'ratchet'), 'base', AGAIN, memory)).toBe('Good to have you back, Optimus.');
    expect(greetLine(person('base', 'ratchet'), 'base', AGAIN, memory)).toBeNull();
    expect(greetLine(person('iacon', 'grimlock'), 'iacon', AGAIN, {})).toMatch(/Me Grimlock remember/);
    // the side's greeting for each of them, once each
    const one = {};
    expect(greetLine(person('base', 'ratchet'), 'base', AGAIN, one)).toBe('Good to have you back, Optimus.');
    expect(greetLine(person('base', 'bulkhead'), 'base', AGAIN, one)).toBe('Good to have you back, Optimus.');
    expect(greetLine(person('iacon', 'grimlock'), 'iacon', AGAIN, one)).toMatch(/Me Grimlock remember/);
    expect(greetLine(person('iacon', 'grimlock'), 'iacon', AGAIN, one)).toBeNull();
    expect(greetLine(person('kaon', 'soundwave'), 'kaon', AGAIN, {})).toMatch(/Lord Megatron returns/);
    expect(greetLine(person('kaon', 'starscream'), 'kaon', AGAIN, {})).toMatch(/throne warm/);
  });

  it('has a boss say how the last fight went, only when it happened', () => {
    expect(bossLine('megatron', STRANGER, {})).toBeNull();
    expect(bossLine('megatron', { ...AGAIN, downed: 1, downedYou: 0 }, {})).toMatch(/threw me down/);
    expect(bossLine('zeta', { ...AGAIN, downed: 0, downedYou: 1 }, {})).toMatch(/Kneel again/);
    const memory = {};
    expect(bossLine('shockwave', { ...AGAIN, downed: 1 }, memory)).toMatch(/corrected/);
    expect(bossLine('shockwave', { ...AGAIN, downed: 1 }, memory)).toBeNull();
  });

  it('writes a meeting to the one person in it', () => {
    const v = newVisit();
    const kindOf = (id) => ({ m1: 'megatron', v1: 'vehicon' })[id] ?? null;
    expect(notesOf(v, { type: 'talk', id: 'ratchet' }, kindOf)).toEqual([[idOf('ratchet'), { type: 'spoke' }]]);
    expect(notesOf(v, { type: 'boss', kind: 'megatron', id: 'm1' }, kindOf)).toEqual([[idOf('megatron'), { type: 'met' }]]);
    expect(notesOf(v, { type: 'hitMe', by: 'v1' }, kindOf)).toEqual([]);
    expect(notesOf(v, { type: 'kill', id: 'm1', kind: 'megatron', boss: true }, kindOf)).toEqual([[idOf('megatron'), { type: 'downed', data: { clean: true } }]]);
    notesOf(v, { type: 'hitMe', by: 'm1' }, kindOf);
    expect(notesOf(v, { type: 'kill', id: 'm1', kind: 'megatron', boss: true }, kindOf)).toEqual([[idOf('megatron'), { type: 'downed', data: { clean: false } }]]);
    expect(notesOf(v, { type: 'dead', by: 'm1' }, kindOf)).toEqual([[idOf('megatron'), { type: 'downedYou' }]]);
    // the crowd is nobody's on the cast
    expect(notesOf(v, { type: 'dead', by: 'v1' }, kindOf)).toEqual([]);
    expect(notesOf(v, { type: 'kill', id: 'v1', kind: 'vehicon' }, kindOf)).toEqual([]);
  });

  it('remembers a talk through the save', () => {
    const storage = disk();
    let t = 1;
    const first = createWorldCast({ world: WORLD, storage, now: () => t++ });
    for (const [id, n] of notesOf(newVisit(), { type: 'talk', id: 'grimlock' }, () => null)) first.note(id, { authored: true }, n);
    first.flush();
    const second = createWorldCast({ world: WORLD, storage, now: () => t++ });
    expect(greetLine(person('iacon', 'grimlock'), 'iacon', second.recall(idOf('grimlock')), {})).toMatch(/Me Grimlock remember/);
  });

  it('lists its fixed new lines in the voices of those who say them', () => {
    expect(VOICED.length).toBeGreaterThan(GREETS.length + ARRIVALS.length);
    for (const l of VOICED) expect(typeof l.who).toBe('string');
    expect(VOICED.filter((l) => l.text === 'Good to have you back, Optimus.').map((l) => l.who)).toContain('ratchet');
  });
});

describe('the cast in the world, played', () => {
  const still = { moveX: 0, moveZ: 0, run: false, jump: false, throttle: 0, steer: 0, boost: false, fire: false, transform: false, use: false, aimYaw: 0, aimPitch: 0 };
  const castOf = (facts) => ({ recall: (id) => facts[id] ?? { met: 0, again: false, known: false } });

  it('greets first as a beat of its own, then the round as it was', async () => {
    const { createSim } = await import('./sim');
    // everything done, so nobody has a mission to hand out: the talk is the person's own
    const done = ['report', 'mine', 'relic', 'hold-gates', 'energon-run', 'wake-metroplex', 'defend-pad', 'matrix'];
    const sim = createSim({ area: 'base', done, cast: castOf({ [idOf('ratchet')]: AGAIN }) });
    const r = sim.area.people.find((p) => p.id === 'ratchet');
    sim.player.x = r.x - 4;
    sim.player.z = r.z;
    sim.step(still, 1 / 60);
    sim.use();
    expect(sim.talk.line).toBe('Good to have you back, Optimus.');
    sim.use();
    expect(sim.talk.line).toBe(r.lines[0]);
    const stranger = createSim({ area: 'base', done, cast: castOf({}) });
    stranger.player.x = r.x - 4;
    stranger.player.z = r.z;
    stranger.step(still, 1 / 60);
    stranger.use();
    expect(stranger.talk.line).toBe(r.lines[0]);
  });

  it('tells a boss as he comes up, and he says how the last fight went', async () => {
    const { createSim } = await import('./sim');
    const sim = createSim({ done: ['hold-gates', 'energon-run', 'wake-metroplex', 'defend-pad'], active: 'matrix', step: 2, cast: castOf({ [idOf('shockwave')]: { ...AGAIN, downedYou: 1 } }) });
    const out = sim.step(still, 1 / 60);
    const boss = out.find((e) => e.type === 'boss');
    // (the Matrix's last step is Shockwave's)
    expect(boss).toMatchObject({ kind: 'shockwave' });
    expect(sim.talk.line).toMatch(/as I calculated/);
    // said once: a second step tells nothing more
    expect(sim.step(still, 1 / 60).some((e) => e.type === 'boss')).toBe(false);
  });
});

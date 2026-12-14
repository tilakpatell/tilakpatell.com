import { describe, expect, it } from 'vitest';
import { createLines } from '../../../../lib/npc/lines';
import { createWorldCast } from '../../../../lib/npc/world';
import { BARKS } from './brains';
import { CAST } from './cast';
import { drain, newGame, step } from './game';
import { chooseHere, conversationTarget, reachable } from './play/act';
import { AUTHORED, BARK_RULES, CALLBACKS, GREETS, VOICED, WORLD, barkFor, castIdOf, greetFor, nameFor, notesOf, whoOf } from './remember';

const disk = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const STILL = { dir: { x: 0, z: 0 }, yaw: 0, pitch: 0 };
// a recall that remembers one person and nobody else
const castOf = (facts = {}, gone = new Set()) => ({ recall: (id) => facts[id] ?? { met: 0, again: false, known: false }, gone: (id) => gone.has(id) });

describe('the Death Star’s people, on the cast', () => {
  it('gives the named a fixed id, Vader the map’s own, and the garrison its station’s', () => {
    const g = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3 });
    expect(AUTHORED.vader).toBe('vader');
    expect(AUTHORED.tarkin).toBe(`${WORLD}:tarkin`);
    const trooper = g.crew.people.find((p) => p.kind === 'stormtrooper');
    expect(castIdOf(g, trooper)).toBe(`${WORLD}:ds1:rebel:${trooper.id}`);
    expect(whoOf(g, trooper)).toMatchObject({ seed: trooper.id, role: 'fodder' });
    // the droids are the crowd: no record
    const droid = g.crew.people.find((p) => p.kind === 'mouse' || p.kind === 'gonk');
    if (droid) expect(castIdOf(g, droid)).toBeNull();
    expect(castIdOf(g, { id: 'x', kind: 'tarkin' })).toBe(AUTHORED.tarkin);
    expect(whoOf(g, { id: 'x', kind: 'tarkin' })).toMatchObject({ authored: true });
  });

  it('moves the garrison’s barks to the matcher without changing one', () => {
    const lines = createLines(BARK_RULES);
    for (const [when, said] of Object.entries(BARKS)) {
      for (let i = 0; i < said.length; i++) {
        const r = (i + 0.5) / said.length;
        // the old pick was lines[floor(rand × n)]
        expect(lines.ask({ concept: when, who: 'stormtrooper' }, { rand: () => r }).say[0][1]).toBe(said[i]);
      }
    }
  });

  it('says a callback only when what it refers to happened', () => {
    const g = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: castOf() });
    const trooper = g.crew.people.find((p) => p.kind === 'stormtrooper');
    const plain = barkFor(g, trooper, 'seen', () => 0);
    expect(BARKS.seen).toContain(plain);
    const id = castIdOf(g, trooper);
    const g2 = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: castOf({ [id]: { met: 1, again: true, known: true, downedYou: 1, spoke: 0, last: 'downedYou' } }) });
    const same = g2.crew.people.find((p) => p.id === trooper.id);
    const back = barkFor(g2, same, 'seen', () => 0);
    expect(BARKS.seen).not.toContain(back);
    expect(CALLBACKS.map((r) => r.say[0][1])).toContain(back);
  });

  it('greets someone met before, by what happened, and a stranger not at all', () => {
    const g = newGame({ station: 'ds1', side: 'imperial', mode: 'roam', seed: 5, cast: castOf({ [AUTHORED.tarkin]: { met: 2, again: true, known: true, last: 'met' } }) });
    expect(greetFor(g, { id: 'q', kind: 'tarkin' }, () => 0)).toMatch(/Tarkin|face/);
    const officer = g.crew.people.find((p) => p.kind === 'officer');
    expect(greetFor(g, officer, () => 0)).toBeNull();
    const id = castIdOf(g, officer);
    const g2 = newGame({ station: 'ds1', side: 'imperial', mode: 'roam', seed: 5, cast: castOf({ [id]: { met: 1, again: true, known: true, spoke: 1, last: 'met' } }) });
    const line = greetFor(g2, g2.crew.byId.get(officer.id), () => 0);
    expect(GREETS.map((r) => r.say[0][1])).toContain(line);
    // once a visit, though two rules fit him (met before, and talked to)
    expect(greetFor(g2, g2.crew.byId.get(officer.id), () => 0)).toBeNull();
  });

  it('names a person met before by the world’s own designation, and nobody else', () => {
    const g = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: castOf() });
    const trooper = g.crew.people.find((p) => p.kind === 'stormtrooper');
    expect(nameFor(g, trooper)).toBeNull();
    const id = castIdOf(g, trooper);
    const g2 = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: castOf({ [id]: { met: 1, again: true, known: true } }) });
    const name = nameFor(g2, g2.crew.byId.get(trooper.id));
    expect(name).toMatch(/^Stormtrooper TK-\d{3}$/);
    expect(name).not.toBe('Stormtrooper TK-421');
    expect(nameFor(g2, g2.crew.byId.get(trooper.id))).toBe(name);
  });

  it('leaves out a nameless one beaten for good, in free roam only', () => {
    const g = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3 });
    const trooper = g.crew.people.find((p) => p.kind === 'stormtrooper');
    const gone = new Set([castIdOf(g, trooper)]);
    const g2 = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: castOf({}, gone) });
    expect(g2.crew.byId.has(trooper.id)).toBe(false);
    expect(g2.crew.people.length).toBe(g.crew.people.length - 1);
    const story = newGame({ station: 'ds1', side: 'rebel', mode: 'story', hero: 'luke', seed: 3, cast: castOf({}, gone) });
    const told = newGame({ station: 'ds1', side: 'rebel', mode: 'story', hero: 'luke', seed: 3 });
    expect(story.crew.people.length).toBe(told.crew.people.length);
  });

  it('turns what happened into notes for the people in it, and only them', () => {
    const g = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: castOf() });
    const [a, b] = g.crew.people.filter((p) => p.kind === 'stormtrooper');
    const known = new Set();
    const state = { hitBy: new Set(), known: (id) => known.has(id) };
    // a shooter who downs you: noted
    expect(notesOf(g, { type: 'hurt', by: a.id }, state)).toEqual([]);
    const downed = notesOf(g, { type: 'down', by: a.id }, state);
    expect(downed).toEqual([[castIdOf(g, a), whoOf(g, a), { type: 'downedYou' }]]);
    known.add(castIdOf(g, a));
    // a stranger shot dead is the crowd; one you knew is a record, clean or not
    b.hurtBy = 'you';
    expect(notesOf(g, { type: 'died', id: b.id, kind: b.kind }, state)).toEqual([]);
    a.hurtBy = 'you';
    expect(notesOf(g, { type: 'died', id: a.id, kind: a.kind }, state)).toEqual([[castIdOf(g, a), whoOf(g, a), { type: 'downed', data: { clean: false } }]]);
    // talked to: a record, whoever
    expect(notesOf(g, { type: 'talked', npc: b.id, talk: 'trooper-bark' }, state)).toEqual([[castIdOf(g, b), whoOf(g, b), { type: 'spoke', data: { talk: 'trooper-bark' } }]]);
    // nothing else is a meeting
    expect(notesOf(g, { type: 'room', to: 'x' }, state)).toEqual([]);
  });

  it('meets, leaves, comes back and is remembered: the whole round through the save', () => {
    const storage = disk();
    let t = 1;
    const visit = () => createWorldCast({ world: WORLD, storage, now: () => t++ });
    const first = visit();
    const g = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: first });
    const trooper = g.crew.people.find((p) => p.kind === 'stormtrooper');
    const state = { hitBy: new Set(), known: first.known };
    for (const [id, who, e] of notesOf(g, { type: 'down', by: trooper.id }, state)) first.note(id, who, e);
    expect(first.flush()).toBe(true);
    const second = visit();
    const g2 = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 4, cast: second });
    const same = g2.crew.byId.get(trooper.id);
    expect(nameFor(g2, same)).toMatch(/^Stormtrooper TK-/);
    expect(CALLBACKS.map((r) => r.say[0][1])).toContain(barkFor(g2, same, 'seen', () => 0));
  });

  it('carries the callback into the game’s own lines when the trooper sees you', () => {
    const g = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3 });
    const trooper = g.crew.people.find((p) => p.kind === 'stormtrooper');
    const id = castIdOf(g, trooper);
    const g2 = newGame({ station: 'ds1', side: 'rebel', mode: 'roam', seed: 3, cast: castOf({ [id]: { met: 1, again: true, known: true, downedYou: 1, last: 'downedYou' } }) });
    const same = g2.crew.byId.get(trooper.id);
    g2.teleport(same.room, same.x + Math.sin(same.yaw) * 3, same.z - Math.cos(same.yaw) * 3);
    const said = [];
    for (let i = 0; i < 90; i++) {
      step(g2, STILL);
      said.push(...drain(g2).filter((e) => e.type === 'say' && e.id === same.id));
    }
    expect(said.length).toBeGreaterThan(0);
    expect(said[0].name).toMatch(/^Stormtrooper TK-/);
    expect(CALLBACKS.map((r) => r.say[0][1])).toContain(said[0].text);
  });

  it('greets as a beat of its own before the talk, when you talk to someone met before', () => {
    const g0 = newGame({ station: 'ds1', side: 'imperial', mode: 'roam', seed: 5 });
    const officer = g0.crew.people.find((p) => p.kind === 'officer' && !p.tag);
    const id = castIdOf(g0, officer);
    const g = newGame({ station: 'ds1', side: 'imperial', mode: 'roam', seed: 5, cast: castOf({ [id]: { met: 1, again: true, known: true, spoke: 1, last: 'met' } }) });
    const p = g.crew.byId.get(officer.id);
    let input = STILL;
    for (let i = 0; i < 8; i++) {
      const a = p.yaw + (i * Math.PI) / 4;
      g.teleport(p.room, p.x + Math.sin(a), p.z - Math.cos(a));
      g.you.yaw = Math.atan2(p.x - g.you.x, -(p.z - g.you.z));
      input = { ...STILL, yaw: g.you.yaw };
      if (conversationTarget(reachable(g)) === p.id) break;
    }
    step(g, { ...input, use: true });
    const greeted = drain(g).filter((e) => e.type === 'say');
    expect(greeted).toHaveLength(1);
    expect(greeted[0].text).toBe('You again. Last time you asked a lot of questions for a trooper.');
    expect(greeted[0].name).toMatch(/^Lieutenant /);
    expect(g.talk.choices).toEqual([]);
    chooseHere(g, 0);
    const then = drain(g).filter((e) => e.type === 'say');
    expect(then[0].text).toMatch(/off your post/);
    expect(g.talk.choices.length).toBeGreaterThan(0);
  });

  it('lists its fixed new lines for the voices, in voices the site has', () => {
    const rules = [...CALLBACKS, ...GREETS];
    expect(VOICED.length).toBe(rules.filter((r) => r.voice).length + 2 * rules.filter((r) => !r.voice).length);
    const voices = new Set(Object.values(CAST).map((c) => c.voice).filter(Boolean));
    for (const l of VOICED) expect(['tarkin', 'jerjerrod', ...voices]).toContain(l.who);
  });
});

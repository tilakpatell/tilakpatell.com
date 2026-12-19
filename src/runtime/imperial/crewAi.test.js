import { describe, expect, it } from 'vitest';
import {
  CREW_ARCHETYPES, FOCAL_DOT, FORCE_DREAD, MAX_DT, SALUTE_LEAVE, MOOD_DWELL, crewName, peopleFor, PERIPHERAL_DOT, ROUTINE_SECONDS, ROUTINES, STARE, ZONES,
  createCrewMember, crewLedgerId, forwardOf, ledgerWho, memoryFromFacts, moodOf, nextRoutine,
  propagateDeckGossip, routineBehaviour, sightOf, stepCrewPerception, stepRoutine, witnessCrewEvent, yawToward, zoneOf,
} from './crewAi.js';

// an officer at the origin facing the bow (−z)
const officer = (extra = {}) => createCrewMember({ id: 'o1', archetype: 'bridge_officer', room: 'bridge', at: [0, 0], yaw: 0, ...extra });
// the walked one at `z` in front of the officer, looking back at him
const vaderAt = (z, extra = {}) => ({ who: 'vader', position: [0, 0, -z], yaw: Math.PI, room: 'bridge', ...extra });

describe('the crew archetypes', () => {
  it('has the seven kinds aboard, Vader among them, each with a rank and the three meters', () => {
    expect(Object.keys(CREW_ARCHETYPES).sort()).toEqual(
      ['admiral_piett', 'bridge_officer', 'darth_vader', 'gunnery_officer', 'hangar_officer', 'pit_tech', 'stormtrooper'],
    );
    for (const data of Object.values(CREW_ARCHETYPES)) {
      for (const m of ['fear', 'morale', 'loyalty', 'resolve']) expect(data[m]).toBeGreaterThanOrEqual(0);
      expect(data.rank).toBeGreaterThan(0);
    }
    expect(CREW_ARCHETYPES.darth_vader.rank).toBeGreaterThan(CREW_ARCHETYPES.admiral_piett.rank);
  });

  it('keeps Tatooine’s sight cones and the deck’s three zones', () => {
    expect(FOCAL_DOT).toBeCloseTo(Math.cos((38 * Math.PI) / 180));
    expect(PERIPHERAL_DOT).toBeCloseTo(Math.cos((78 * Math.PI) / 180));
    expect(ZONES).toEqual({ intrusion: 1.3, command: 2.8, social: 5.5 });
    expect([1, 2, 5, 9].map(zoneOf)).toEqual(['intrusion', 'command', 'social', 'outside']);
  });

  it('makes a person in Tatooine’s shape, with meters from their kind', () => {
    const npc = officer();
    expect(npc.memoryRecord).toMatchObject({ trust: 0, grudgeScore: 0, grudgeStage: 'none', scarsAndInjuries: [] });
    expect(npc.meters.fear).toBe(CREW_ARCHETYPES.bridge_officer.fear);
    expect(npc.gossip.received).toBeInstanceOf(Set);
    expect(npc.routine.state).toBe('normal_watch');
    expect(createCrewMember({ id: 'x', archetype: 'nobody' }).archetype).toBe('bridge_officer');
  });
});

describe('sight and the deck’s yaw', () => {
  it('reads yaw 0 as the bow (−z) and turns toward a point', () => {
    expect(forwardOf(0)[2]).toBeCloseTo(-1);
    expect(yawToward([0, 0, 0], [0, 0, -5])).toBeCloseTo(0);
    expect(Math.abs(yawToward([0, 0, 0], [0, 0, 5]))).toBeCloseTo(Math.PI);
  });

  it('sees ahead in the focal cone, catches movement aside, and nothing behind', () => {
    const npc = officer();
    expect(sightOf(npc, [0, 0, -6])).toBe('focal');
    expect(sightOf(npc, [4, 0, -2])).toBeNull();
    expect(sightOf(npc, [4, 0, -2], { moving: true })).toBe('peripheral');
    expect(sightOf(npc, [0, 0, 4], { moving: true })).toBeNull();
    expect(sightOf(npc, [0, 0, -6], { lineOfSight: () => false })).toBeNull();
  });
});

describe('perception of the one walked', () => {
  it('salutes once as Vader comes into the command zone, then stands at attention', () => {
    const npc = officer();
    stepCrewPerception(npc, vaderAt(8), 0.1);
    expect(npc.perception.zone).toBe('outside');
    stepCrewPerception(npc, vaderAt(2.4), 0.1, { tSeconds: 1 });
    expect(npc.perception.reaction).toBe('salute');
    expect(npc.routine.state).toBe('saluting');
    stepCrewPerception(npc, vaderAt(2.4), 0.1, { tSeconds: 1.1 });
    expect(npc.perception.reaction).toBe('attention');
  });

  it('salutes once for pacing at the command zone’s line, and again only after leaving it well behind', () => {
    const npc = officer();
    const salutes = [];
    const line = ZONES.command;
    // back and forth across the line, a little either side of it
    [line - 0.1, line + 0.1, line - 0.1, line + 0.2, line - 0.1].forEach((z, i) => {
      stepCrewPerception(npc, vaderAt(z), 0.1, { tSeconds: i * 4 });
      if (npc.perception.reaction === 'salute') salutes.push(i);
    });
    expect(salutes).toEqual([0]);
    stepCrewPerception(npc, vaderAt(line * SALUTE_LEAVE + 0.2), 0.1, { tSeconds: 30 });
    stepCrewPerception(npc, vaderAt(line - 0.1), 0.1, { tSeconds: 34 });
    expect(npc.perception.reaction).toBe('salute');
  });

  it('times a stare and raises fear under Vader’s, the coward looking away when it breaks', () => {
    const npc = officer({ temperament: 'coward' });
    const fear0 = npc.meters.fear;
    for (let i = 0; i < 70; i++) stepCrewPerception(npc, vaderAt(4), 0.1);
    expect(npc.perception.stareSeconds).toBeGreaterThanOrEqual(STARE.breaks);
    expect(npc.meters.fear).toBeGreaterThan(fear0);
    expect(npc.perception.reaction).toBe('avert_eyes');
  });

  it('lets fear ease back once Vader has gone', () => {
    const npc = officer();
    npc.meters.fear = 0.9;
    for (let i = 0; i < 600; i++) stepCrewPerception(npc, { who: 'vader', position: [0, 0, 30], room: 'bridge' }, 0.5, { tSeconds: i * 0.1 });
    expect(npc.meters.fear).toBeLessThan(0.5);
  });

  it('sees nobody in another room', () => {
    const npc = officer();
    stepCrewPerception(npc, vaderAt(2, { room: 'hangar' }), 0.1);
    expect(npc.perception.canSeePlayer).toBe(false);
  });

  it('as Piett, an outranked officer salutes and an equal only nods', () => {
    const npc = officer();
    stepCrewPerception(npc, { who: 'piett', position: [0, 0, -2], yaw: Math.PI, room: 'bridge' }, 0.1);
    expect(npc.perception.reaction).toBe('salute');
    const vader = createCrewMember({ id: 'v', archetype: 'darth_vader', at: [0, 0], yaw: 0 });
    stepCrewPerception(vader, { who: 'piett', position: [0, 0, -2], yaw: Math.PI, room: 'bridge' }, 0.1);
    expect(vader.perception.reaction).toBe('regard');
    stepCrewPerception(vader, { who: 'piett', position: [0, 0, -1], yaw: Math.PI, room: 'bridge' }, 0.1);
    expect(vader.perception.reaction).toBe('loom');
    expect(vader.meters.fear).toBe(0);
  });

  it('never has the walked person seen by his own standing figure', () => {
    const admiral = createCrewMember({ id: 'piett', archetype: 'admiral_piett', at: [0, 0] });
    stepCrewPerception(admiral, { who: 'piett', position: [0, 0, -2], room: 'bridge' }, 0.1);
    expect(admiral.perception.canSeePlayer).toBe(false);
  });
});

describe('witnessing', () => {
  it('flinches at the Force near it and clutches its throat when gripped itself', () => {
    const a = officer();
    const near = witnessCrewEvent(a, { type: 'force', power: 'push', position: [0, 0, -3], room: 'bridge' });
    expect(near).toEqual({ perceived: true, reaction: 'flinch' });
    const b = officer({ id: 'o2' });
    const gripped = witnessCrewEvent(b, { type: 'force', power: 'grip', targetId: 'o2' });
    expect(gripped.reaction).toBe('throat_clutch');
    expect(b.memoryRecord.scarsAndInjuries).toContain('bruised_throat');
    expect(b.memoryRecord.grudgeScore).toBeGreaterThan(0);
    expect(b.meters.fear).toBeGreaterThan(a.meters.fear);
    expect(b.perception.witnessed.at(-1)).toMatchObject({ type: 'force', power: 'grip', target: true });
  });

  it('misses the Force in another room, feels no sense, and hears red alert ship-wide', () => {
    const npc = officer();
    expect(witnessCrewEvent(npc, { type: 'force', power: 'slam', position: [0, 0, -2], room: 'hangar' }).perceived).toBe(false);
    // nobody feels a sense, even turned on them
    expect(FORCE_DREAD).not.toHaveProperty('sense');
    const sensed = officer({ id: 's' });
    const before = { ...sensed.meters, grudge: sensed.memoryRecord.grudgeScore };
    expect(witnessCrewEvent(sensed, { type: 'force', power: 'sense', targetId: 's' }).perceived).toBe(false);
    expect({ ...sensed.meters, grudge: sensed.memoryRecord.grudgeScore }).toEqual(before);
    expect(witnessCrewEvent(npc, { type: 'red_alert' }, { tSeconds: 3 })).toEqual({ perceived: true, reaction: 'brace' });
    expect(npc.routine.state).toBe('red_alert');
  });

  it('kneels when reprimanded, and victory lifts morale', () => {
    const npc = officer();
    expect(witnessCrewEvent(npc, { type: 'reprimand', targetId: 'o1' }).reaction).toBe('kneel');
    expect(npc.routine.state).toBe('reprimanded');
    const morale = npc.meters.morale;
    witnessCrewEvent(npc, { type: 'victory' });
    expect(npc.meters.morale).toBeGreaterThan(morale);
  });

  it('leaves Vader unmoved by anything', () => {
    const vader = createCrewMember({ id: 'v', archetype: 'darth_vader' });
    expect(witnessCrewEvent(vader, { type: 'force', power: 'grip', targetId: 'v' }).perceived).toBe(false);
  });
});

describe('watch routines', () => {
  it('runs normal → red alert → post victory → normal, a reprimand outranking the alarm', () => {
    expect(ROUTINES).toEqual(['normal_watch', 'red_alert', 'post_victory', 'reprimanded', 'saluting']);
    const npc = officer();
    stepRoutine(npc, 0.1, { tSeconds: 0, alarm: 'red' });
    expect(npc.routine.state).toBe('red_alert');
    witnessCrewEvent(npc, { type: 'victory' }, { tSeconds: 5 });
    stepRoutine(npc, 0.1, { tSeconds: 6, alarm: 'none' });
    expect(npc.routine.state).toBe('post_victory');
    stepRoutine(npc, 0.1, { tSeconds: 5 + ROUTINE_SECONDS.post_victory, alarm: 'none' });
    expect(npc.routine.state).toBe('normal_watch');
    witnessCrewEvent(npc, { type: 'reprimand', targetId: 'o1' }, { tSeconds: 40 });
    expect(nextRoutine(npc, { tSeconds: 41, alarm: 'red' })).toBe('reprimanded');
    expect(nextRoutine(npc, { tSeconds: 40 + ROUTINE_SECONDS.reprimanded, alarm: 'red' })).toBe('red_alert');
  });

  it('returns from a salute to the watch it interrupted', () => {
    const npc = officer();
    stepRoutine(npc, 0, { tSeconds: 0, alarm: 'red' });
    stepCrewPerception(npc, vaderAt(2), 0.1, { tSeconds: 1 });
    expect(npc.routine.state).toBe('saluting');
    stepRoutine(npc, 0.1, { tSeconds: 1 + ROUTINE_SECONDS.saluting, alarm: 'red' });
    expect(npc.routine.state).toBe('red_alert');
  });

  it('carries each watch its own way', () => {
    expect(routineBehaviour('red_alert')).toMatchObject({ posture: 'action_station', chatter: false });
    expect(routineBehaviour('reprimanded').pace).toBe(0);
    expect(routineBehaviour('nonsense')).toBe(routineBehaviour('normal_watch'));
  });
});

describe('deck gossip', () => {
  const watch = () => [
    officer({ id: 'src' }),
    officer({ id: 'near', at: [1.5, 0] }),
    // behind the source's back, ten metres off: it is ahead of them, so they see it
    officer({ id: 'far', at: [0, 10] }),
    // beside, ten metres off and looking away: neither sees nor hears
    officer({ id: 'deaf', at: [10, 0] }),
    createCrewMember({ id: 'gun', archetype: 'gunnery_officer', room: 'gunnery', at: [1, 0] }),
    createCrewMember({ id: 'v', archetype: 'darth_vader', room: 'bridge', at: [0.5, 0] }),
  ];

  it('raises caution in whoever saw or heard it in the room, nearer more, and only once a piece of news', () => {
    const crew = watch();
    const told = propagateDeckGossip(crew, { id: 'grip-1', type: 'throat_grip', position: [0, 0], sourceId: 'src' }, 'bridge');
    expect(told).toEqual(['near', 'far']);
    const [, near, far, deaf, gun, vader] = crew;
    expect(deaf.gossip.caution).toBe(0);
    expect(near.gossip.caution).toBeGreaterThan(far.gossip.caution);
    expect(gun.gossip.caution).toBe(0);
    expect(vader.gossip.caution).toBe(0);
    expect(near.mood).toBe('cautious');
    expect(propagateDeckGossip(crew, { id: 'grip-1', type: 'throat_grip', position: [0, 0], sourceId: 'src' }, 'bridge')).toEqual([]);
  });

  it('stops at the radius and ignores news it has no weight for', () => {
    const crew = watch();
    expect(propagateDeckGossip(crew, { id: 'g', type: 'reprimand', position: [0, 0] }, 'bridge', { radius: 2 })).toEqual(['src', 'near']);
    expect(propagateDeckGossip(watch(), { id: 'k', type: 'reprimand', position: [0, 0] }, 'bridge', { hearing: 30 })).toContain('deaf');
    expect(propagateDeckGossip(crew, { id: 'h', type: 'weather' }, 'bridge')).toEqual([]);
  });
});

describe('names, the room’s people and the bounds', () => {
  it('calls a nameless crewman by a designation from their seed, the same every time', () => {
    const a = createCrewMember({ id: 'post-3', archetype: 'stormtrooper' });
    expect(a.name).toMatch(/^TK-\d{3}$/);
    expect(createCrewMember({ id: 'post-3', archetype: 'stormtrooper' }).name).toBe(a.name);
    expect(a.title).toBe('Stormtrooper');
    expect(createCrewMember({ id: 'p', archetype: 'admiral_piett' }).name).toBe('Admiral Piett');
    expect(crewName('x', 'gunnery_officer')).toMatch(/^GN-/);
  });

  it('lists who stands in a room, for the Force’s sense', () => {
    const crew = [officer(), createCrewMember({ id: 'h', archetype: 'hangar_officer', room: 'hangar', at: [2, 3] })];
    expect(peopleFor(crew, 'hangar')).toEqual([{ id: 'h', archetype: 'hangar_officer', place: [2, 0, 3] }]);
    expect(peopleFor(crew).length).toBe(2);
  });

  it('clamps every meter at both bounds and a long frame to MAX_DT', () => {
    const npc = officer();
    for (let i = 0; i < 40; i++) witnessCrewEvent(npc, { id: `f${i}`, type: 'force', power: 'grip', targetId: 'o1' }, { tSeconds: i });
    expect(npc.meters.fear).toBe(1);
    expect(npc.meters.morale).toBe(0);
    for (let i = 0; i < 40; i++) witnessCrewEvent(npc, { id: `v${i}`, type: 'victory' }, { tSeconds: 50 + i });
    expect(npc.meters.fear).toBe(0);
    expect(npc.meters.morale).toBe(1);
    expect(npc.meters.loyalty).toBeLessThanOrEqual(1);
    expect(npc.memoryRecord.grudgeScore).toBeLessThanOrEqual(100);
    const slept = officer({ id: 's' });
    stepCrewPerception(slept, vaderAt(4), 60);
    expect(slept.perception.stareSeconds).toBeCloseTo(MAX_DT);
  });

  it('counts one happening once, by its id or twice within the window', () => {
    const npc = officer();
    witnessCrewEvent(npc, { id: 'a', type: 'force', power: 'push', position: [0, 0, -2] }, { tSeconds: 1 });
    const fear = npc.meters.fear;
    expect(witnessCrewEvent(npc, { id: 'a', type: 'force', power: 'push', position: [0, 0, -2] }, { tSeconds: 9 }).duplicate).toBe(true);
    expect(witnessCrewEvent(npc, { type: 'red_alert' }, { tSeconds: 2 }).duplicate).toBeUndefined();
    expect(witnessCrewEvent(npc, { type: 'red_alert' }, { tSeconds: 2.2 }).duplicate).toBe(true);
    expect(npc.meters.fear).toBeGreaterThan(fear);
    expect(npc.perception.recent.length).toBeLessThanOrEqual(12);
  });

  it('holds a mood MOOD_DWELL seconds before the face changes again', () => {
    const npc = officer();
    witnessCrewEvent(npc, { type: 'force', power: 'grip', targetId: 'o1' }, { tSeconds: 0 });
    expect(npc.mood).toBe('cautious');
    npc.meters.fear = 0.9;
    stepCrewPerception(npc, {}, 0.1, { tSeconds: 0.5 });
    expect(npc.mood).toBe('cautious');
    stepCrewPerception(npc, {}, 0.1, { tSeconds: MOOD_DWELL + 0.1 });
    expect(npc.mood).toBe('panicked');
  });
});

describe('the living cast’s names and facts', () => {
  it('names Piett and Vader by the home universe’s ids and the rest as the Destroyer’s own', () => {
    expect(crewLedgerId(createCrewMember({ id: 'p', archetype: 'admiral_piett' }))).toBe('piett');
    expect(crewLedgerId(createCrewMember({ id: 'v', archetype: 'darth_vader' }))).toBe('vader');
    expect(crewLedgerId(officer())).toBe('destroyer:bridge:o1');
    expect(ledgerWho(officer())).toEqual({ seed: 'o1', role: 'caller' });
    expect(ledgerWho(createCrewMember({ id: 'p', archetype: 'admiral_piett' }))).toEqual({ seed: 'piett', authored: true });
    expect(ledgerWho(createCrewMember({ id: 't', archetype: 'stormtrooper' })).role).toBe('fodder');
  });

  it('turns remembered grudges into memory, and a stranger into none', () => {
    expect(memoryFromFacts({})).toEqual({ grudgeScore: 0, trust: 0, scarsAndInjuries: [] });
    const m = memoryFromFacts({ grudge: 3, spoke: 1 });
    expect(m.grudgeScore).toBe(36);
    expect(m.trust).toBeLessThan(0);
    expect(m.scarsAndInjuries).toContain('bruised_throat');
    const npc = createCrewMember({ id: 'g', memoryRecord: m });
    expect(npc.memoryRecord.grudgeStage).toBe('resentful');
    expect(moodOf(npc)).toBe('cautious');
  });
});

import { describe, expect, it } from 'vitest';
import { createCrewMember } from './crewAi.js';
import { POWERS } from '../../lib/force/powers.js';
import {
  ACTION_LABELS, ACTS, BEARINGS, CREW_LINES, DEFAULT_CAPS, FIGHT_ENDS, FORCE_SPENDS, HOLD_ACTIONS, HOLD_SECONDS, SLOTS, VOICED,
  bearingOf, executeCrewDialogue, factsFor, getCrewPrompts, rangeBand, slotOf,
} from './crewDialogue.js';

const crew = (archetype = 'bridge_officer', extra = {}) => createCrewMember({ id: `${archetype}-1`, archetype, room: 'bridge', ...extra });
const VADER = { who: 'vader', forceReady: true };
const PIETT = { who: 'piett' };
const battle = { shieldsPct: 0.62, foesRemaining: 3, battlePhase: 'engaged', hangarReady: 0.5, room: 'bridge', tSeconds: 10 };

describe('the prompts', () => {
  it('puts Vader’s four acts in the four slots, capped G, R, F and Q, the edge and the Force held', () => {
    expect(SLOTS).toEqual(['answer1', 'answer2', 'answer3', 'answer4']);
    expect(HOLD_SECONDS).toBe(0.55);
    const prompts = getCrewPrompts(crew(), VADER);
    expect(prompts.map((p) => [p.slot, p.key, p.action, p.hold])).toEqual([
      ['answer1', 'G', 'demand_report', false], ['answer2', 'R', 'force_probe', true], ['answer3', 'F', 'force_warning', true], ['answer4', 'Q', 'dismiss', false],
    ]);
    expect(prompts.every((p) => p.label === ACTION_LABELS[p.action])).toBe(true);
  });

  it('gives Piett his own four, and a report up the chain before Vader', () => {
    expect(getCrewPrompts(crew(), PIETT).map((p) => p.action)).toEqual(['status_report', 'bark_order', 'fleet_briefing', 'at_ease']);
    const vader = crew('darth_vader');
    expect(getCrewPrompts(vader, PIETT).map((p) => p.action)).toEqual(['report_to_vader', 'request_orders', 'brief_vader', 'withdraw']);
    expect(getCrewPrompts(vader, VADER)).toEqual([]);
    expect(getCrewPrompts(null, VADER)).toEqual([]);
  });

  it('keys the acts by slot, with the letters in one table, binding none', () => {
    expect(ACTS.vader).toEqual(['demand_report', 'force_probe', 'force_warning', 'dismiss']);
    expect(Object.isFrozen(ACTS.piett)).toBe(true);
    expect(DEFAULT_CAPS).toEqual({ answer1: 'G', answer2: 'R', answer3: 'F', answer4: 'Q' });
    expect(Object.isFrozen(DEFAULT_CAPS)).toBe(true);
    expect([slotOf('G'), slotOf('Q'), slotOf('answer3'), slotOf('X')]).toEqual(['answer1', 'answer4', 'answer3', null]);
    // another hand's caps move the letters, never the acts
    const caps = { answer1: '1', answer2: '2', answer3: '3', answer4: '4' };
    expect(getCrewPrompts(crew(), VADER, caps).map((p) => `${p.key}:${p.action}`)).toEqual(['1:demand_report', '2:force_probe', '3:force_warning', '4:dismiss']);
    expect(slotOf('2', caps)).toBe('answer2');
    expect(slotOf('G', caps)).toBeNull();
  });

  it('shows the Force acts dimmed while the Force rests', () => {
    const prompts = getCrewPrompts(crew(), { who: 'vader', forceReady: false });
    expect(prompts.find((p) => p.key === 'F').cooling).toBe(true);
    expect(prompts.find((p) => p.key === 'R').cooling).toBe(true);
    expect(prompts.find((p) => p.key === 'G').cooling).toBe(false);
    expect(prompts.find((p) => p.key === 'Q').cooling).toBe(false);
    expect(HOLD_ACTIONS).toContain('bark_order');
  });
});

describe('a report, turn by turn, from the battle as it stands', () => {
  it('reads the shields, then the foes, then the phase, then has nothing more', () => {
    const npc = crew();
    const lines = [0, 1, 2, 3].map((i) => executeCrewDialogue(npc, 'demand_report', VADER, { ...battle, tSeconds: 10 + i }));
    expect(lines[0].playerLine).toBe('Report.');
    expect(lines[0].line).toContain('62 per cent, my lord');
    expect(lines[1].line).toContain('3 hostile ships remain');
    expect(lines[2].line).toContain('We are engaged');
    expect(lines[3].effect).toBe('report_complete');
    expect(lines.every((r) => r.success && r.speaker === npc.name)).toBe(true);
    expect(npc.name).toMatch(/^BR-/);
    expect(lines[0].ledger).toEqual({ type: 'spoke', place: 'bridge' });
    // a meeting is kept once a visit, not at every word
    expect(lines.slice(1).map((r) => r.ledger)).toEqual([null, null, null]);
    expect(executeCrewDialogue(npc, 'demand_report', VADER, { ...battle, tSeconds: 90 }).ledger).toBeNull();
    expect(executeCrewDialogue(npc, 'dismiss', VADER, { ...battle, tSeconds: 91 }).ledger).toEqual({ type: 'helped', place: 'bridge' });
  });

  it('starts where each kind of person looks first, and calls Piett Admiral', () => {
    const hangar = executeCrewDialogue(crew('hangar_officer'), 'status_report', PIETT, battle);
    expect(hangar.line).toContain('50 per cent ready, Admiral');
    const trooper = executeCrewDialogue(crew('stormtrooper'), 'demand_report', VADER, { ...battle, alarm: 'red' });
    expect(trooper.line).toBe('Red alert, my lord. This deck is at action stations.');
  });

  it('takes shields as a share or as a percentage, and warns when they are low', () => {
    expect(executeCrewDialogue(crew(), 'demand_report', VADER, { shieldsPct: 85 }).line).toContain('85 per cent');
    expect(executeCrewDialogue(crew(), 'demand_report', VADER, { shieldsPct: 0.2 }).line).toBe('Shields down to 20 per cent, my lord.');
  });

  it('says how the fight ended as it ended: won, lost or broken off, never a lost ship as a victory', () => {
    const phaseOf = (fightEnd) => {
      const npc = crew('admiral_piett');
      return executeCrewDialogue(npc, 'demand_report', VADER, { battlePhase: 'ended', fightEnd, foesRemaining: 0 }).line;
    };
    expect(FIGHT_ENDS).toEqual(['none', 'won', 'lost', 'broken-off']);
    expect(phaseOf('won')).toBe('The enemy is beaten, my lord. Their last capital ship is out of the fight.');
    expect(phaseOf('lost')).toBe('The ship is lost, my lord.');
    expect(phaseOf('broken-off')).toBe('We have broken off, my lord. No enemy capital ship is in range.');
    expect(phaseOf(undefined)).toBe('The engagement is over, my lord.');
    for (const end of ['lost', 'broken-off', undefined]) expect(phaseOf(end)).not.toMatch(/beaten|out of the fight/);
    const brief = (fightEnd) => executeCrewDialogue(crew(), 'fleet_briefing', PIETT, { battlePhase: 'ended', fightEnd }).playerLine;
    expect([brief('won'), brief('lost'), brief('broken-off')]).toEqual([
      'Gentlemen, the enemy is beaten. Well done.', 'Gentlemen, the ship is lost. Make for the hangar.', 'Gentlemen, we have broken off. Keep to your stations.',
    ]);
  });

  it('says where the enemy is only from a bearing and a range handed in, and names only a target handed in', () => {
    const foes = (world) => {
      const npc = crew('pit_tech');
      return executeCrewDialogue(npc, 'demand_report', VADER, { ...battle, ...world }).line;
    };
    expect(foes({})).toBe('3 hostile ships remain, my lord.');
    expect(foes({ foeBearing: 'port quarter', foeRange: 5000 })).toBe('3 hostile ships remain, my lord. The nearest is off the port quarter and inside our guns’ range.');
    expect(foes({ foeBearing: 'astern', foeRange: 12000 })).toBe('3 hostile ships remain, my lord. The nearest is dead astern and beyond our guns’ range.');
    expect(foes({ foeBearing: 'starboard beam' })).toBe('3 hostile ships remain, my lord. The nearest is off the starboard beam.');
    expect(foes({ foeRange: 4000, foesRemaining: 1 })).toBe('One hostile ship remains, my lord, inside our guns’ range.');
    // a word not on the list is not said
    expect(foes({ foeBearing: 'over the horizon', foeRange: 'close' })).toBe('3 hostile ships remain, my lord.');
    const npc = crew();
    for (const t of [0, 1]) executeCrewDialogue(npc, 'demand_report', VADER, { ...battle, tSeconds: t });
    expect(executeCrewDialogue(npc, 'demand_report', VADER, { ...battle, target: 'Redoubt', tSeconds: 2 }).line).toBe('We are engaged, my lord. Our guns are on the Redoubt.');
    expect(executeCrewDialogue(crew(), 'bark_order', PIETT, { ...battle, target: 'Redoubt' }).playerLine).toBe('Concentrate every battery on the Redoubt!');
  });

  it('turns an angle from the bow into one of eight points, and metres into the engagement’s bands', () => {
    expect(BEARINGS).toHaveLength(8);
    expect([0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2, -Math.PI / 4, 2 * Math.PI + 0.1].map(bearingOf))
      .toEqual(['ahead', 'starboard bow', 'starboard beam', 'astern', 'port beam', 'port bow', 'ahead']);
    expect(bearingOf(NaN)).toBeNull();
    expect([0, 8000, 8001, 20000, 20001, NaN, -1].map(rangeBand)).toEqual([0, 0, 1, 1, 2, -1, -1]);
  });

  it('starts over after half a minute’s silence', () => {
    const npc = crew();
    executeCrewDialogue(npc, 'demand_report', VADER, { ...battle, tSeconds: 0 });
    const again = executeCrewDialogue(npc, 'demand_report', VADER, { ...battle, tSeconds: 45 });
    expect(again.turn).toBe(0);
  });
});

describe('Vader’s other acts', () => {
  it('warns by the Force: a throat clutched and let go, a grudge and a bruise, never a death', () => {
    const npc = crew();
    const fear = npc.meters.fear;
    const r = executeCrewDialogue(npc, 'force_warning', VADER, battle);
    expect(r).toMatchObject({ success: true, effect: 'force_warning', lethal: false, released: true });
    expect(r.pose.throatClutch).toBe(1);
    expect(r.gossip.type).toBe('throat_grip');
    expect(r.ledger).toEqual({ type: 'grudge', data: { act: 'reprimand' }, place: 'bridge' });
    expect(npc.meters.fear).toBeGreaterThan(fear);
    expect(npc.memoryRecord.scarsAndInjuries).toContain('bruised_throat');
    expect(npc.routine.state).toBe('reprimanded');
    const again = executeCrewDialogue(npc, 'force_warning', VADER, { ...battle, tSeconds: 12 });
    expect(again.pose.kneel).toBe(1);
    expect(again.line).toContain('Forgive me');
  });

  it('humbles Piett without felling him', () => {
    const piett = crew('admiral_piett');
    const r = executeCrewDialogue(piett, 'force_warning', VADER, battle);
    expect(r.lethal).toBe(false);
    expect(r.pose.kneel).toBe(0);
    expect(r.line).toBe('My lord. The fleet will close at once.');
  });

  it('dismisses: fear eases, morale lifts, a reprimand is over', () => {
    const npc = crew();
    executeCrewDialogue(npc, 'force_warning', VADER, battle);
    const fear = npc.meters.fear;
    const r = executeCrewDialogue(npc, 'dismiss', VADER, { ...battle, tSeconds: 11 });
    expect(r.playerLine).toBe('Carry on.');
    expect(npc.meters.fear).toBeLessThan(fear);
    expect(npc.routine.state).toBe('normal_watch');
    expect(r.ledger.type).toBe('helped');
  });

  it('probes a mind and reads only what is in it: words, no change to the battle, no caption of its own', () => {
    const gunner = executeCrewDialogue(crew('gunnery_officer'), 'force_probe', VADER, battle);
    expect(gunner.insight).toMatchObject({ type: 'read_mind' });
    expect(gunner.insight).not.toHaveProperty('damageMultiplier');
    expect(gunner.insight).not.toHaveProperty('readiness');
    expect(gunner.insight.line).toMatch(/^This one/);
    expect(gunner).toMatchObject({ line: null, playerLine: null, spends: 'sense' });
    expect(gunner.pose.flinch).toBeGreaterThan(0);
    const thin = executeCrewDialogue(crew('pit_tech', { meters: { loyalty: 0.4 } }), 'force_probe', VADER, battle);
    expect(thin.insight.line).toContain('loyalty is thin');
    const loyal = executeCrewDialogue(crew('stormtrooper'), 'force_probe', VADER, battle);
    expect(loyal.insight.line).toContain('loyal to the bone');
    const resting = executeCrewDialogue(crew(), 'force_probe', { who: 'vader', forceReady: false }, battle);
    expect(resting).toMatchObject({ success: false, effect: 'force_resting', ledger: null });
    expect(resting).not.toHaveProperty('spends');
  });

  it('says what each Force act costs, as one of the powers’ own, and keeps no cooldown', () => {
    expect(FORCE_SPENDS).toEqual({ force_warning: 'grip', force_probe: 'sense' });
    for (const power of Object.values(FORCE_SPENDS)) expect(POWERS[power].cost).toBeGreaterThan(0);
    expect(executeCrewDialogue(crew(), 'force_warning', VADER, battle).spends).toBe('grip');
    expect(executeCrewDialogue(crew(), 'demand_report', VADER, battle)).not.toHaveProperty('spends');
  });
});

describe('Piett’s acts', () => {
  it('barks the order the battle wants and is answered smartly', () => {
    expect(executeCrewDialogue(crew(), 'bark_order', PIETT, { ...battle, shieldsPct: 0.3 }).playerLine).toContain('forward shields');
    expect(executeCrewDialogue(crew(), 'bark_order', PIETT, battle).playerLine).toContain('lead ship');
    expect(executeCrewDialogue(crew('stormtrooper'), 'bark_order', PIETT, { foesRemaining: 0, hangarReady: 0.4 })).toMatchObject({ line: 'Sir!' });
  });

  it('stands the crew at ease and briefs them, morale following the shields', () => {
    const npc = crew();
    const fear = npc.meters.fear;
    executeCrewDialogue(npc, 'at_ease', PIETT, battle);
    expect(npc.meters.fear).toBeLessThan(fear);
    const steady = crew();
    executeCrewDialogue(steady, 'fleet_briefing', PIETT, battle);
    const shaken = crew();
    executeCrewDialogue(shaken, 'fleet_briefing', PIETT, { ...battle, shieldsPct: 0.1 });
    expect(steady.meters.morale).toBeGreaterThan(shaken.meters.morale);
  });

  it('briefs the crew in the Admiral’s own words, not a report said to “gentlemen”', () => {
    const r = executeCrewDialogue(crew(), 'fleet_briefing', PIETT, battle);
    expect(r.playerLine).toBe('Gentlemen, 3 enemy ships remain. Every station holds until relieved.');
    expect(r.line).toBe('Understood, Admiral. We’ll see it done.');
    const low = executeCrewDialogue(crew(), 'fleet_briefing', PIETT, { ...battle, shieldsPct: 0.2 });
    expect(low.playerLine).toBe('Gentlemen, the shields stand at 20 per cent. We hold, whatever it costs.');
    const reports = CREW_LINES.filter((rule) => rule.concept === 'report').flatMap((rule) => rule.say.map(([, text]) => text));
    const briefings = CREW_LINES.filter((rule) => rule.concept === 'briefing').flatMap((rule) => rule.say.map(([who, text]) => [who, text]));
    expect(briefings.every(([who, text]) => who === 'piett' && text.startsWith('Gentlemen') && !reports.includes(text))).toBe(true);
  });

  it('reports to Vader with Vader’s answers beneath, and tries his patience if repeated', () => {
    const vader = crew('darth_vader');
    const first = executeCrewDialogue(vader, 'report_to_vader', PIETT, battle);
    expect(first.playerLine).toContain('my lord');
    expect(first.line).toBe('Proceed.');
    expect(executeCrewDialogue(vader, 'request_orders', PIETT, battle).line).toContain('lead cruiser');
    executeCrewDialogue(vader, 'brief_vader', PIETT, { ...battle, tSeconds: 11 });
    const again = executeCrewDialogue(vader, 'brief_vader', PIETT, { ...battle, tSeconds: 12 });
    expect(again.effect).toBe('vader_impatient');
    expect(vader.mood).toBe('impatient');
    expect(executeCrewDialogue(vader, 'withdraw', PIETT, battle).line).toContain('Go.');
  });

  it('refuses an act that is not his', () => {
    expect(executeCrewDialogue(crew(), 'force_warning', PIETT, battle)).toMatchObject({ success: false, reason: 'unknown_dialogue_action' });
  });
});

describe('the words', () => {
  // every line any act can produce, in a calm and a desperate battle, by both speakers
  const allLines = () => {
    const out = [];
    const worlds = [battle, { shieldsPct: 0.1, foesRemaining: 1, hangarReady: 0, battlePhase: 'sortie', alarm: 'red' }, { foesRemaining: 0, hangarReady: true, battlePhase: 'victory' }];
    for (const world of worlds) {
      for (const archetype of ['admiral_piett', 'bridge_officer', 'pit_tech', 'stormtrooper', 'hangar_officer', 'gunnery_officer', 'darth_vader']) {
        for (const player of [VADER, PIETT]) {
          for (const p of getCrewPrompts(crew(archetype), player)) {
            const npc = crew(archetype, { memoryRecord: { scarsAndInjuries: ['bruised_throat'] } });
            for (let i = 0; i < 4; i++) {
              const r = executeCrewDialogue(npc, p.action, player, { ...world, tSeconds: i });
              out.push(r.line, r.playerLine, r.insight?.line, ...(r.commentary ?? []).map((c) => c.line));
            }
          }
        }
      }
    }
    return out.filter(Boolean);
  };

  it('keeps British spelling, curly apostrophes and no name from the later films', () => {
    const text = allLines().join('\n');
    expect(text.length).toBeGreaterThan(500);
    expect(text).not.toMatch(/'/);
    expect(text).not.toMatch(/"/);
    expect(text).not.toMatch(/\b(armor|honor|color|defense|maneuver|center)\b/i);
    expect(text).not.toMatch(/\{\w+\}/);
    // a body's doing is its pose, never a stage direction in the words
    expect(text).not.toMatch(/[[\]]/);
  });

  it('keeps what a figure does out of the words: a rule with none gives no caption, and the body moves', () => {
    expect(CREW_LINES.every((rule) => rule.say.every(([, text]) => !/[[\]]/.test(text)))).toBe(true);
    const grip = executeCrewDialogue(crew(), 'force_warning', VADER, battle);
    expect(grip.line).toBe('It will be done, my lord. At once.');
    const vader = crew('darth_vader');
    const go = executeCrewDialogue(vader, 'withdraw', PIETT, battle);
    expect(go.line).toBe('Go.');
    expect(go.pose.nod).toBe(1);
    const trooper = executeCrewDialogue(crew('stormtrooper'), 'at_ease', PIETT, battle);
    expect(trooper).toMatchObject({ playerLine: 'At ease.', line: null });
    expect(trooper.pose.nod).toBeGreaterThan(0);
    const red = executeCrewDialogue(crew(), 'demand_report', VADER, { ...battle, alarm: 'red' });
    expect(red.commentary).toEqual([{ type: 'notice_alarm', line: null, does: { attention: 1 } }]);
  });

  it('lists the fixed lines for the voices job, each with its speaker, none with a slot', () => {
    expect(VOICED.length).toBeGreaterThan(30);
    expect(VOICED.every((v) => typeof v.who === 'string' && v.text && !v.text.includes('{') && !/[[\]]/.test(v.text))).toBe(true);
    expect(VOICED).toContainEqual({ who: 'piett', text: 'With your permission, my lord.' });
    expect(VOICED).toContainEqual({ who: 'stormtrooper', text: 'Sir!' });
    expect(CREW_LINES.every((rule) => typeof rule.concept === 'string' && Array.isArray(rule.say))).toBe(true);
  });

  it('chooses the most particular line: Piett, red alert, shields low', () => {
    const r = executeCrewDialogue(crew(), 'bark_order', PIETT, { ...battle, shieldsPct: 0.2, alarm: 'red' });
    expect(r.playerLine).toContain('seal the damaged sections');
    const pressed = executeCrewDialogue(crew('admiral_piett'), 'demand_report', VADER, { ...battle, shieldsPct: 0.2, alarm: 'red' });
    expect(pressed.line).toContain('hard pressed');
  });

  it('reads the facts as numbers, an unknown reading as −1', () => {
    const f = factsFor(crew(), PIETT, {});
    expect(f).toMatchObject({ shields: -1, foes: 0, ready: 100, phase: 'calm', end: 'none', bearing: '', seen: 0, band: -1, target: '', aimed: 0, to: 'Admiral', steady: 1 });
    expect(factsFor(crew(), VADER, { battlePhase: 'exchange', foesRemaining: 2 }).phase).toBe('engaged');
    expect(factsFor(crew(), VADER, { battlePhase: 'exchange', fightEnd: 'lost' })).toMatchObject({ phase: 'ended', end: 'lost' });
    expect(factsFor(crew(), VADER, { shieldsPct: 140, hangarReady: false }).shields).toBe(100);
  });
});

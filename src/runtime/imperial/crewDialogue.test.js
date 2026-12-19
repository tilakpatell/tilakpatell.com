import { describe, expect, it } from 'vitest';
import { createCrewMember } from './crewAi.js';
import { sequelIn } from '../../components/galaxy/sequel.js';
import { ACTION_LABELS, ACT_KEYS, CREW_LINES, HOLD_ACTIONS, HOLD_SECONDS, PROMPT_KEYS, VOICED, executeCrewDialogue, factsFor, getCrewPrompts } from './crewDialogue.js';

const crew = (archetype = 'bridge_officer', extra = {}) => createCrewMember({ id: `${archetype}-1`, archetype, room: 'bridge', ...extra });
const VADER = { who: 'vader', forceReady: true };
const PIETT = { who: 'piett' };
const battle = { shieldsPct: 0.62, foesRemaining: 3, battlePhase: 'engaged', hangarReady: 0.5, room: 'bridge', tSeconds: 10 };

describe('the prompts', () => {
  it('puts Vader’s four acts on G, R, F and Q, the edge and the Force held', () => {
    expect(PROMPT_KEYS).toEqual(['G', 'R', 'F', 'Q']);
    expect(HOLD_SECONDS).toBe(0.55);
    const prompts = getCrewPrompts(crew(), VADER);
    expect(prompts.map((p) => [p.key, p.action, p.hold])).toEqual([
      ['G', 'demand_report', false], ['R', 'force_warning', true], ['F', 'dismiss', false], ['Q', 'force_probe', true],
    ]);
    expect(prompts.every((p) => p.label === ACTION_LABELS[p.action])).toBe(true);
  });

  it('gives Piett his own four, and a report up the chain before Vader', () => {
    expect(getCrewPrompts(crew(), PIETT).map((p) => p.action)).toEqual(['status_report', 'bark_order', 'at_ease', 'fleet_briefing']);
    const vader = crew('darth_vader');
    expect(getCrewPrompts(vader, PIETT).map((p) => p.action)).toEqual(['report_to_vader', 'request_orders', 'withdraw', 'brief_vader']);
    expect(getCrewPrompts(vader, VADER)).toEqual([]);
    expect(getCrewPrompts(null, VADER)).toEqual([]);
  });

  it('keeps the keys as data, binding none', () => {
    expect(ACT_KEYS.vader).toEqual({ G: 'demand_report', R: 'force_warning', F: 'dismiss', Q: 'force_probe' });
    expect(Object.isFrozen(ACT_KEYS.piett)).toBe(true);
  });

  it('shows the Force acts dimmed while the Force rests', () => {
    const prompts = getCrewPrompts(crew(), { who: 'vader', forceReady: false });
    expect(prompts.find((p) => p.key === 'Q').cooling).toBe(true);
    expect(prompts.find((p) => p.key === 'R').cooling).toBe(true);
    expect(prompts.find((p) => p.key === 'G').cooling).toBe(false);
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
  });

  it('starts where each kind of person looks first, and calls Piett Admiral', () => {
    const hangar = executeCrewDialogue(crew('hangar_officer'), 'status_report', PIETT, battle);
    expect(hangar.line).toContain('50 per cent ready, Admiral');
    const trooper = executeCrewDialogue(crew('stormtrooper'), 'demand_report', VADER, { ...battle, alarm: 'red' });
    expect(trooper.line).toContain('blast doors are sealed');
  });

  it('takes shields as a share or as a percentage, and warns when they are low', () => {
    expect(executeCrewDialogue(crew(), 'demand_report', VADER, { shieldsPct: 85 }).line).toContain('85 per cent');
    expect(executeCrewDialogue(crew(), 'demand_report', VADER, { shieldsPct: 0.2 }).line).toContain('will fail');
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
    expect(r.line).toContain('The fleet will close at once');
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

  it('probes a mind for what the battle hides', () => {
    const gunner = executeCrewDialogue(crew('gunnery_officer'), 'force_probe', VADER, battle);
    expect(gunner.insight).toMatchObject({ type: 'weak_turret', target: 'enemy_cruiser' });
    const hangar = executeCrewDialogue(crew('hangar_officer'), 'force_probe', VADER, battle);
    expect(hangar.insight).toMatchObject({ type: 'scramble_boost', readiness: 0.2 });
    const calm = executeCrewDialogue(crew('pit_tech'), 'force_probe', VADER, { foesRemaining: 0, hangarReady: true, battlePhase: 'calm' });
    expect(calm.insight.type).toBe('read_mind');
    const resting = executeCrewDialogue(crew(), 'force_probe', { who: 'vader', forceReady: false }, battle);
    expect(resting).toMatchObject({ success: false, effect: 'force_resting', ledger: null });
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
    expect(sequelIn(text)).toBeFalsy();
  });

  it('lists the fixed lines for the voices job, each with its speaker, none with a slot', () => {
    expect(VOICED.length).toBeGreaterThan(30);
    expect(VOICED.every((v) => typeof v.who === 'string' && v.text && !v.text.includes('{'))).toBe(true);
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
    expect(f).toMatchObject({ shields: -1, foes: 0, ready: 100, phase: 'calm', to: 'Admiral', steady: 1 });
    expect(factsFor(crew(), VADER, { shieldsPct: 140, hangarReady: false }).shields).toBe(100);
  });
});

// Talking to the crew: four acts while a person is held in focus, as
// Tatooine's triad has them (src/tatooine/ai/dialogueTriad.js: the opener,
// the edge held, standing down, the Force held). What each act does turns on
// who is walked: Vader commands, warns, dismisses and reaches into a mind;
// Piett inspects, gives orders, stands the crew at ease and briefs them, and
// reports up the chain when the one before him is Vader himself. Pure: no
// DOM, no three.js, no key bound.
//
// The acts are keyed by slot (`answer1` … `answer4`, the `talk` place's rows
// in src/lib/input/), never by a letter. DEFAULT_CAPS is the one table of the
// letters a slot shows and is pressed by until Wave 2 reads those rows for the
// hand in use; nothing else here writes a letter.
//
// Every word is a rule for the living cast's matcher (src/lib/npc/lines.js):
// a query of facts handed in (the shields, the foes, the hangar, the fight's
// phase and how it ended, the alarm, who speaks), and the rule with the most
// criteria wins, so "Piett, red alert, shields low" beats the general line.
// A report says only what a fact handed in says: a number as it was read
// ({shields}, {foes}, {ready}), a bearing, a range band and a target's name
// each from a closed list or not said at all. A rule's `say` is words only;
// what the one addressed does with their body is its `does` (pose weights,
// played as clips: ./crewInteract.js's POSE_CLIPS), never a bracket in a
// caption, and a rule with no words gives no caption. A warning by the Force
// frightens and humbles; it never kills, and never harms Piett beyond his pride.
//
// Wave 1: a probe and an order are words only. The probe reads the mind it is
// turned on (the meters this module keeps) and changes nothing in the battle;
// an order is a sentence said, applied by nothing. Wave 2 gives the probe a
// true thing the player could not see (the real `target` order with its
// `part`) and makes an order one of lib/capital/orders.js's, given through the
// watch and refused by its code. A Force act costs a power of
// lib/force/powers.js's (`spends`), which the tour spends from ./force.js's one
// meter; nothing here keeps a cooldown.
//
//   SLOTS, DEFAULT_CAPS, slotOf(input, caps) → a slot | null;  ACTS: { vader, piett, piettToVader } → four acts by slot
//   HOLD_SECONDS, HOLD_ACTIONS, ACTION_LABELS, FORCE_SPENDS: { act: power }
//   BEARINGS, bearingOf(angleFromBow) → a BEARINGS word;  rangeBand(metres) → −1 | 0 | 1 | 2 (lib/capital/outcome.js's ENGAGE)
//   FIGHT_ENDS: 'none' and outcome.js's three ends (fight.end.how)
//   CREW_LINES: the rules;  VOICED: [{ who, text }] the fixed words, for the desktop's voices job
//   factsFor(npc, player, world) → the query's facts (pure)
//   getCrewPrompts(npc, player, caps?) → [{ slot, key, action, label, hold, cooling }]   in slot order
//   executeCrewDialogue(npc, action, player, world) → {
//     success, action, line, playerLine, speaker, effect, pose, spends?, insight?, gossip?, ledger, commentary }
//   player: { who: 'vader' | 'piett', forceReady? (the one meter can pay for a Force act) }
//   world: { shieldsPct, foesRemaining, battlePhase (outcome.js's phase), fightEnd (fight.end.how),
//     foeBearing (a BEARINGS word, the nearest enemy's), foeRange (metres to it), target (its name),
//     hangarReady, room, alarm, tSeconds, rand }

import { ENGAGE } from '../../lib/capital/outcome.js';
import { createLines, fill } from '../../lib/npc/lines.js';
import { clamp, isVader, recordCrewGrudge, witnessCrewEvent } from './crewAi.js';

export const SLOTS = Object.freeze(['answer1', 'answer2', 'answer3', 'answer4']);
// the one table of letters: the cap a slot shows and the key that presses it
export const DEFAULT_CAPS = Object.freeze({ answer1: 'G', answer2: 'R', answer3: 'F', answer4: 'Q' });
export const slotOf = (input, caps = DEFAULT_CAPS) => (SLOTS.includes(input) ? input : SLOTS.find((s) => caps[s] === input) ?? null);
export const HOLD_SECONDS = 0.55;
export const ENCOUNTER_SECONDS = 30;

// the four acts for each pair of speakers, in slot order: G the report, R the probe or the order,
// F the Force warning (the Force's own pull letter, the act its meter pays for) or the briefing, and
// Q the one that sends them away (#3001's walk lane, 2026-12-19: F intimidates, Q dismisses)
export const ACTS = Object.freeze({
  vader: Object.freeze(['demand_report', 'force_probe', 'force_warning', 'dismiss']),
  piett: Object.freeze(['status_report', 'bark_order', 'fleet_briefing', 'at_ease']),
  piettToVader: Object.freeze(['report_to_vader', 'request_orders', 'brief_vader', 'withdraw']),
});
export const ACTION_LABELS = Object.freeze({
  demand_report: 'Demand report', force_warning: 'Force warning', dismiss: 'Carry on', force_probe: 'Force probe',
  status_report: 'Status report', bark_order: 'Bark order', at_ease: 'At ease', fleet_briefing: 'Fleet briefing',
  report_to_vader: 'Report', request_orders: 'Request orders', withdraw: 'By your leave', brief_vader: 'Fleet briefing',
});
// an act that frightens, commands or reaches into a mind is held, not tapped (the second and fourth slots)
export const HOLD_ACTIONS = Object.freeze(['force_warning', 'force_probe', 'bark_order', 'fleet_briefing', 'request_orders', 'brief_vader']);
// the power whose cost a Force act spends from the one meter: the warning is a grip let go; the
// probe costs what a sense does, but is turned on one mind, and that mind feels it
export const FORCE_SPENDS = Object.freeze({ force_warning: 'grip', force_probe: 'sense' });

function setFor(npc, who) {
  if (isVader(npc)) return who === 'piett' ? ACTS.piettToVader : null;
  return who === 'vader' ? ACTS.vader : who === 'piett' ? ACTS.piett : null;
}

export function getCrewPrompts(npc, player = {}, caps = DEFAULT_CAPS) {
  const set = npc ? setFor(npc, player.who) : null;
  if (!set) return [];
  return SLOTS.map((slot, i) => {
    const action = set[i];
    const cooling = Object.hasOwn(FORCE_SPENDS, action) && player.forceReady === false;
    return { slot, key: caps[slot] ?? '', action, label: ACTION_LABELS[action], hold: HOLD_ACTIONS.includes(action), cooling };
  });
}

// --- the facts a line is chosen by

// the eight points round the ship, clockwise from the bow
export const BEARINGS = Object.freeze(['ahead', 'starboard bow', 'starboard beam', 'starboard quarter', 'astern', 'port quarter', 'port beam', 'port bow']);
// angle: radians from the bow, positive to starboard
export function bearingOf(angle) {
  if (!Number.isFinite(angle)) return null;
  const turn = (((angle / (2 * Math.PI)) % 1) + 1) % 1;
  return BEARINGS[Math.round(turn * BEARINGS.length) % BEARINGS.length];
}
// metres to the nearest enemy: 0 inside the heavy guns' range, 1 in sight, 2 beyond; −1 unread
export function rangeBand(metres) {
  if (!Number.isFinite(metres) || metres < 0) return -1;
  return metres <= ENGAGE.range ? 0 : metres <= ENGAGE.sight ? 1 : 2;
}
// a bearing as a report says it
const AT = (bearing) => (bearing === 'ahead' || bearing === 'astern' ? `dead ${bearing}` : `off the ${bearing}`);
export const FIGHT_ENDS = Object.freeze(['none', 'won', 'lost', 'broken-off']);

const pct = (v) => (Number.isFinite(v) ? Math.round(clamp(v <= 1 ? v * 100 : v, 0, 100)) : -1);
// outcome.js's phases (and the tour's own words for a quiet ship) as the lines' four
const PHASES = Object.freeze({
  calm: 'calm', quiet: 'calm', patrol: 'calm', docked: 'calm',
  approach: 'engaged', exchange: 'engaged', decision: 'engaged', engaged: 'engaged', battle: 'engaged', combat: 'engaged',
  sortie: 'sortie', launch: 'sortie', ended: 'ended',
});

// Numbers are always numbers (−1 for a reading the bridge has not got), so a
// range criterion can be asked of them; the hangar unreported reads as ready.
// A word from a closed list is '' when it was not handed in, and its flag 0.
export function factsFor(npc, player = {}, world = {}) {
  const foes = Math.max(0, Math.round(world.foesRemaining ?? 0));
  const ready = world.hangarReady === true || world.hangarReady == null ? 100 : world.hangarReady === false ? 0 : Math.max(0, pct(world.hangarReady));
  const shields = pct(world.shieldsPct);
  const end = FIGHT_ENDS.includes(world.fightEnd) ? world.fightEnd : 'none';
  const bearing = BEARINGS.includes(world.foeBearing) ? world.foeBearing : '';
  const target = typeof world.target === 'string' ? world.target.trim() : '';
  const meter = (k) => Math.round(clamp(npc.meters?.[k] ?? 0.5) * 100);
  return {
    who: npc.archetype, speaker: player.who === 'piett' ? 'piett' : 'vader',
    to: player.who === 'piett' ? 'Admiral' : 'my lord',
    shields, foes, ready, end, phase: end !== 'none' ? 'ended' : PHASES[world.battlePhase] ?? (foes > 0 ? 'engaged' : 'calm'),
    bearing, at: bearing ? AT(bearing) : '', seen: bearing ? 1 : 0, band: foes > 0 ? rangeBand(world.foeRange) : -1, target, aimed: target ? 1 : 0,
    alarm: world.alarm ?? 'none', steady: shields < 0 || shields >= 40 ? 1 : 0,
    coward: npc.temperament === 'coward' ? 1 : 0, fear: meter('fear'), morale: meter('morale'), loyalty: meter('loyalty'),
    scar: npc.memoryRecord?.scarsAndInjuries?.includes('bruised_throat') ? 1 : 0,
  };
}

// --- the lines, as rules ('crew' speaks for whichever crewman is addressed;
// `does`: what the one addressed does, as pose weights)

const r = (concept, when, say, who, does) => ({ concept, ...(who ? { who } : {}), ...(when ? { when } : {}), say, ...(does ? { does } : {}) });
const ABOVE = [1, 999];
// where the nearest enemy is, as far as the facts say
const WHERE = [
  [{}, ''],
  [{ seen: 1 }, '{at}'],
  [{ band: [0, 0] }, 'inside our guns’ range'],
  [{ band: [1, 2] }, 'beyond our guns’ range'],
  [{ seen: 1, band: [0, 0] }, '{at} and inside our guns’ range'],
  [{ seen: 1, band: [1, 2] }, '{at} and beyond our guns’ range'],
];
export const CREW_LINES = Object.freeze([
  // a report, topic by topic, from the battle as it stands
  r('report', { topic: 'shields', shields: [-1, -1] }, [['crew', 'Shield readings are not reaching the bridge, {to}.']]),
  r('report', { topic: 'shields', shields: [80, 100] }, [['crew', 'Shields holding at {shields} per cent, {to}.']]),
  r('report', { topic: 'shields', shields: [40, 79] }, [['crew', 'Shields at {shields} per cent, {to}.']]),
  r('report', { topic: 'shields', shields: [0, 39] }, [['crew', 'Shields down to {shields} per cent, {to}.']]),
  r('report', { topic: 'foes', foes: [0, 0] }, [['crew', 'No hostile contacts remain on the scopes, {to}.']]),
  ...WHERE.map(([when, where]) => r('report', { topic: 'foes', foes: [1, 1], ...when }, [['crew', where ? `One hostile ship remains, {to}, ${where}.` : 'One hostile ship remains, {to}.']])),
  ...WHERE.map(([when, where]) => r('report', { topic: 'foes', foes: [2, 999], ...when }, [['crew', `{foes} hostile ships remain, {to}.${where ? ` The nearest is ${where}.` : ''}`]])),
  r('report', { topic: 'hangar', ready: [100, 100] }, [['crew', 'The hangar reports every fighter ready, {to}.']]),
  r('report', { topic: 'hangar', ready: [1, 99] }, [['crew', 'The fighters are {ready} per cent ready, {to}.']]),
  r('report', { topic: 'hangar', ready: [0, 0] }, [['crew', 'The hangar is not ready, {to}.']]),
  r('report', { topic: 'phase' }, [['crew', 'We are not engaged, {to}.']]),
  r('report', { topic: 'phase', phase: 'engaged' }, [['crew', 'We are engaged, {to}.']]),
  r('report', { topic: 'phase', phase: 'engaged', aimed: 1 }, [['crew', 'We are engaged, {to}. Our guns are on the {target}.']]),
  r('report', { topic: 'phase', phase: 'sortie' }, [['crew', 'Our fighters are away, {to}.']]),
  r('report', { topic: 'phase', phase: 'ended' }, [['crew', 'The engagement is over, {to}.']]),
  r('report', { topic: 'phase', phase: 'ended', end: 'won' }, [['crew', 'The enemy is beaten, {to}. Their last capital ship is out of the fight.']]),
  r('report', { topic: 'phase', phase: 'ended', end: 'lost' }, [['crew', 'The ship is lost, {to}.']]),
  r('report', { topic: 'phase', phase: 'ended', end: 'broken-off' }, [['crew', 'We have broken off, {to}. No enemy capital ship is in range.']]),
  r('report', { topic: 'phase', phase: 'engaged', alarm: 'red', shields: [0, 39] }, [['crew', 'We are hard pressed, {to}. Red alert, and the shields at {shields} per cent.']]),
  r('report', { topic: 'security' }, [['crew', 'Nothing to report from this deck, {to}.']]),
  r('report', { topic: 'security', alarm: 'alert' }, [['crew', 'This deck is on alert, {to}.']]),
  r('report', { topic: 'security', alarm: 'red' }, [['crew', 'Red alert, {to}. This deck is at action stations.']]),
  r('report_done', null, [['crew', 'That is all I have to report, {to}.']]),
  r('ask', { speaker: 'vader', turn: [0, 0] }, [['vader', 'Report.']]),
  r('ask', { speaker: 'vader', turn: [1, 1] }, [['vader', 'Continue.']]),
  r('ask', { speaker: 'vader', turn: [2, 99] }, [['vader', 'What else?']]),
  r('ask', { speaker: 'piett', turn: [0, 0] }, [['piett', 'Your report.']]),
  r('ask', { speaker: 'piett', turn: [1, 1] }, [['piett', 'Go on.']]),
  r('ask', { speaker: 'piett', turn: [2, 99] }, [['piett', 'And the rest?']]),
  // Vader's warning by the Force: felt, let go, never more than a bruise
  r('warning', { repeated: 0 }, [['vader', 'Your excuses bore me. Do better.'], ['crew', 'It will be done, my lord. At once.']], null, { throatClutch: 1 }),
  r('warning', { repeated: 1 }, [['vader', 'I will not warn you again.'], ['crew', 'Forgive me, my lord. You will have no further cause.']], null, { kneel: 1 }),
  r('warning', { repeated: 0 }, [['vader', 'Your watch was slack.'], ['crew', 'Understood, my lord!']], 'stormtrooper', { attention: 1 }),
  r('warning', { repeated: 1 }, [['vader', 'Do not make me repeat myself.'], ['crew', 'It will not happen again, my lord.']], 'stormtrooper', { kneel: 1 }),
  r('warning', { repeated: 0 }, [['vader', 'Admiral. Your caution is becoming a habit.'], ['piett', 'My lord. The fleet will close at once.']], 'admiral_piett', { attention: 1 }),
  r('warning', { repeated: 1 }, [['vader', 'I will not say it a third time.'], ['piett', 'Understood, my lord. You will have no cause.']], 'admiral_piett', { attention: 1 }),
  r('dismiss', null, [['vader', 'Carry on.'], ['crew', 'At once, my lord.']]),
  r('dismiss', null, [['vader', 'Carry on.'], ['crew', 'Sir!']], 'stormtrooper'),
  r('dismiss', null, [['vader', 'Carry on.'], ['piett', 'My lord.']], 'admiral_piett'),
  // the probe is felt, not said: no words, a flinch
  r('probe', null, [], null, { flinch: 0.6 }),
  // what the probe reads in the mind it is turned on: only the meters this module keeps
  r('insight', null, [['vader', 'This one is steady. Duty keeps them at their post.']]),
  r('insight', { fear: [50, 100] }, [['vader', 'This one is afraid, and hides it badly.']]),
  r('insight', { loyalty: [0, 59] }, [['vader', 'This one’s loyalty is thin. It is fear, not duty, that keeps them at their post.']]),
  r('insight', { loyalty: [80, 100] }, [['vader', 'This one is loyal to the bone, and more afraid of failing me than of dying.']]),
  r('insight', { morale: [0, 30] }, [['vader', 'This one has stopped believing in the fight.']]),
  // Piett's orders: words in Wave 1, the one the battle wants
  r('order', { foes: [0, 0] }, [['piett', 'Tighten the watch. I want reports every quarter hour.']]),
  r('order', { foes: [0, 0], ready: [0, 99] }, [['piett', 'Get those fighters onto the launch racks!']]),
  r('order', { foes: ABOVE }, [['piett', 'Concentrate every battery on the lead ship!']]),
  r('order', { foes: ABOVE, aimed: 1 }, [['piett', 'Concentrate every battery on the {target}!']]),
  r('order', { foes: ABOVE, shields: [0, 39] }, [['piett', 'Divert all power to the forward shields!']]),
  r('order', { foes: ABOVE, shields: [0, 39], alarm: 'red' }, [['piett', 'All power to the forward shields, and seal the damaged sections!']]),
  r('order_reply', null, [['crew', 'Yes, Admiral!']], null, { attention: 1 }),
  r('order_reply', { coward: 1 }, [['crew', 'Right away, Admiral!']], null, { flinch: 0.3, attention: 1 }),
  r('order_reply', null, [['crew', 'Sir!']], 'stormtrooper', { attention: 1 }),
  r('at_ease', null, [['piett', 'At ease.'], ['crew', 'Thank you, Admiral.']], null, { nod: 1 }),
  r('at_ease', null, [['piett', 'At ease.']], 'stormtrooper', { nod: 0.5 }),
  // Piett's briefing to his crew: his own words, from the same facts
  r('briefing', null, [['piett', 'Gentlemen, we are not engaged. Keep to your watch.']]),
  r('briefing', { phase: 'engaged' }, [['piett', 'Gentlemen, we are engaged. Every station holds until relieved.']]),
  r('briefing', { phase: 'engaged', foes: [1, 1] }, [['piett', 'Gentlemen, one enemy ship remains. Every station holds until relieved.']]),
  r('briefing', { phase: 'engaged', foes: [2, 999] }, [['piett', 'Gentlemen, {foes} enemy ships remain. Every station holds until relieved.']]),
  r('briefing', { phase: 'engaged', foes: ABOVE, shields: [0, 39] }, [['piett', 'Gentlemen, the shields stand at {shields} per cent. We hold, whatever it costs.']]),
  r('briefing', { phase: 'sortie' }, [['piett', 'Gentlemen, our fighters are away. Keep your stations.']]),
  r('briefing', { phase: 'ended' }, [['piett', 'Gentlemen, the engagement is over. Stand by for orders.']]),
  r('briefing', { phase: 'ended', end: 'won' }, [['piett', 'Gentlemen, the enemy is beaten. Well done.']]),
  r('briefing', { phase: 'ended', end: 'lost' }, [['piett', 'Gentlemen, the ship is lost. Make for the hangar.']]),
  r('briefing', { phase: 'ended', end: 'broken-off' }, [['piett', 'Gentlemen, we have broken off. Keep to your stations.']]),
  r('briefing_reply', { steady: 1 }, [['crew', 'Understood, Admiral. We’ll see it done.']], null, { attention: 1 }),
  r('briefing_reply', { steady: 0 }, [['crew', 'Understood, Admiral. We’ll hold.']], null, { attention: 1, flinch: 0.3 }),
  // Piett before a standing Vader: his words above, Vader's beneath
  r('vader_reply', { topic: 'phase' }, [['vader', 'Proceed.']]),
  r('vader_reply', { topic: 'phase', phase: 'ended', end: 'lost' }, [['vader', 'Then get us off this ship, Admiral.']]),
  r('vader_reply', { topic: 'shields' }, [['vader', 'Continue.']]),
  r('vader_reply', { topic: 'shields', shields: [0, 39] }, [['vader', 'Then hold them, Admiral. Whatever it costs.']]),
  r('vader_reply', { topic: 'foes', foes: [0, 0] }, [['vader', 'Good.']]),
  r('vader_reply', { topic: 'foes', foes: ABOVE }, [['vader', 'None of them is to escape.']]),
  r('vader_reply', { topic: 'hangar', ready: [100, 100] }, [['vader', 'Have them stand by.']]),
  r('vader_reply', { topic: 'hangar', ready: [0, 99] }, [['vader', 'Ready them faster.']]),
  r('vader_done', null, [['piett', 'That is the whole of it, my lord.'], ['vader', 'Then see to your fleet, Admiral.']]),
  r('orders', { foes: [0, 0] }, [['piett', 'Your orders, my lord?'], ['vader', 'Hold position. Let them come to us.']]),
  r('orders', { foes: [0, 0], ready: [0, 99] }, [['piett', 'Your orders, my lord?'], ['vader', 'Ready the fighters. I want them launched within the minute.']]),
  r('orders', { foes: ABOVE }, [['piett', 'Your orders, my lord?'], ['vader', 'Bring us about. Every battery on the lead cruiser.']]),
  r('orders', { foes: ABOVE, aimed: 1 }, [['piett', 'Your orders, my lord?'], ['vader', 'Bring us about. Every battery on the {target}.']]),
  r('withdraw', null, [['piett', 'With your permission, my lord.'], ['vader', 'Go.']], null, { nod: 1 }),
  r('brief_reply', { repeated: 0 }, [['vader', 'I am aware of it, Admiral. Keep me informed.']]),
  r('brief_reply', { repeated: 1 }, [['vader', 'You are repeating yourself, Admiral.']]),
  // what a person shows before a word is said: a body, no caption
  r('notice_scar', { scar: 1, speaker: 'vader' }, [], null, { throatClutch: 0.3 }),
  r('notice_alarm', { alarm: 'red' }, [], null, { attention: 1 }),
]);

// the fixed words, those with no slot to fill, by who says them
export const VOICED = Object.freeze(
  CREW_LINES.flatMap((rule) => rule.say.filter(([, text]) => text && !text.includes('{')).map(([who, text]) => Object.freeze({ who: who === 'crew' ? rule.who ?? 'crew' : who, text }))),
);

const LINES = createLines(CREW_LINES);

// one rule's words as the subtitle shows them (the walked one's above, the other's beneath), and
// what the one addressed does
function speak(concept, facts, { rand, player, ...more } = {}) {
  const query = { ...facts, ...more, concept };
  const hit = LINES.ask(query, { rand: rand ?? (() => 0) });
  if (!hit) return { playerLine: null, line: null, does: null };
  const mine = [];
  const theirs = [];
  for (const [who, text] of hit.say) if (text) (who === player ? mine : theirs).push(fill(text, query));
  return { playerLine: mine.join(' ') || null, line: theirs.join(' ') || null, does: hit.rule.does ?? null };
}

// --- the acts

const REPORT_ORDER = Object.freeze({
  admiral_piett: ['phase', 'shields', 'hangar'], bridge_officer: ['shields', 'foes', 'phase'], pit_tech: ['foes', 'shields', 'phase'],
  stormtrooper: ['security', 'hangar', 'phase'], hangar_officer: ['hangar', 'foes', 'phase'], gunnery_officer: ['foes', 'shields', 'phase'],
  darth_vader: ['phase', 'shields', 'foes', 'hangar'],
});
const POSE_WEIGHTS = Object.freeze(['salute', 'attention', 'throatClutch', 'flinch', 'nod', 'kneel', 'cower']);
const pose = (weights = {}) => ({ ...Object.fromEntries(POSE_WEIGHTS.map((k) => [k, 0])), ...weights });
// the greater of each weight
function withPose(base, ...more) {
  const out = { ...base };
  for (const w of more) for (const [k, v] of Object.entries(w ?? {})) if (k in out && v > out[k]) out[k] = Math.min(1, v);
  return out;
}

function report(npc, facts, ctx, turn) {
  const order = REPORT_ORDER[npc.archetype] ?? REPORT_ORDER.bridge_officer;
  const ask = speak('ask', facts, { ...ctx, turn }).playerLine;
  if (turn >= order.length) return { success: true, playerLine: ask, line: speak('report_done', facts, ctx).line, effect: 'report_complete', pose: pose({ attention: 1 }) };
  const topic = order[turn];
  return { success: true, playerLine: ask, line: speak('report', facts, { ...ctx, topic }).line, effect: 'report', topic, turn, pose: pose({ attention: 1, salute: turn === 0 ? 0.6 : 0 }) };
}

function forceWarning(npc, facts, ctx, world, repeated) {
  const t = world.tSeconds ?? 0;
  // the grip is felt and let go; then the reprimand is heard. Nobody is harmed past a bruise.
  witnessCrewEvent(npc, { type: 'force', power: 'grip', targetId: npc.id }, { tSeconds: t });
  witnessCrewEvent(npc, { type: 'reprimand', targetId: npc.id }, { tSeconds: t });
  if (repeated) npc.meters.fear = clamp(npc.meters.fear + 0.1);
  const piett = npc.archetype === 'admiral_piett';
  return {
    success: true, ...speak('warning', facts, { ...ctx, repeated: repeated ? 1 : 0 }), effect: 'force_warning', lethal: false, released: true,
    pose: pose({ throatClutch: piett ? 0.7 : 1, kneel: piett ? 0 : repeated ? 1 : 0.5, attention: piett ? 1 : 0 }),
    gossip: { type: 'throat_grip', severity: repeated ? 1 : 0.75 },
  };
}

function dismiss(npc, facts, ctx) {
  npc.meters.fear = clamp(npc.meters.fear - 0.15);
  npc.meters.morale = clamp(npc.meters.morale + 0.08);
  if (npc.routine.state === 'reprimanded') npc.routine.state = 'normal_watch';
  return { success: true, ...speak('dismiss', facts, ctx), effect: 'dismissed', pose: pose({ salute: 1, nod: 0.5 }) };
}

// Words only in Wave 1: what the probe finds is the mind's own state, read before it is touched.
function forceProbe(npc, facts, ctx, player) {
  if (player.forceReady === false) return { success: false, line: null, effect: 'force_resting', pose: pose() };
  const insight = { type: 'read_mind', fear: npc.meters.fear, morale: npc.meters.morale, loyalty: npc.meters.loyalty };
  insight.line = speak('insight', facts, ctx).playerLine;
  npc.meters.fear = clamp(npc.meters.fear + 0.06);
  return { success: true, ...speak('probe', facts, ctx), effect: 'force_probe', insight, pose: pose({ flinch: 0.6, attention: 1 }) };
}

function barkOrder(npc, facts, ctx) {
  const coward = facts.coward === 1;
  npc.meters.fear = clamp(npc.meters.fear + (coward ? 0.1 : 0.04));
  npc.meters.loyalty = clamp(npc.meters.loyalty + 0.02);
  npc.meters.morale = clamp(npc.meters.morale + (coward ? -0.02 : 0.04));
  const { playerLine } = speak('order', facts, ctx);
  const reply = speak('order_reply', facts, ctx);
  return { success: true, playerLine, line: reply.line, does: reply.does, effect: 'order_given', order: playerLine, pose: pose({ salute: 1, attention: 1 }) };
}

function atEase(npc, facts, ctx) {
  npc.meters.fear = clamp(npc.meters.fear - 0.15);
  npc.meters.morale = clamp(npc.meters.morale + 0.05);
  return { success: true, ...speak('at_ease', facts, ctx), effect: 'at_ease', pose: pose({ nod: 1 }) };
}

function fleetBriefing(npc, facts, ctx) {
  const steady = facts.steady === 1;
  npc.meters.morale = clamp(npc.meters.morale + (steady ? 0.1 : -0.03));
  npc.meters.fear = clamp(npc.meters.fear + (steady ? -0.05 : 0.08));
  const reply = speak('briefing_reply', facts, ctx);
  return { success: true, playerLine: speak('briefing', facts, ctx).playerLine, line: reply.line, does: reply.does, effect: 'fleet_briefing', pose: pose({ attention: 1, nod: 0.5 }) };
}

// Piett's briefing up the chain: his report's own lines, as said to Vader
function briefingForVader(facts, ctx) {
  const at = { ...ctx, to: 'my lord' };
  return [speak('report', facts, { ...at, topic: 'phase' }).line, speak('report', facts, { ...at, topic: 'foes' }).line].filter(Boolean).join(' ');
}

function reportToVader(facts, ctx, turn) {
  const order = REPORT_ORDER.darth_vader;
  if (turn >= order.length) return { success: true, ...speak('vader_done', facts, ctx), effect: 'report_complete', pose: pose({ nod: 0.5 }) };
  const topic = order[turn];
  const said = speak('report', facts, { ...ctx, topic, to: 'my lord' }).line;
  return { success: true, playerLine: said, line: speak('vader_reply', facts, { ...ctx, topic }).line, effect: 'report', topic, turn, pose: pose({ nod: 0.4 }) };
}

function briefVader(npc, facts, ctx, repeated) {
  if (repeated) npc.mood = 'impatient';
  return {
    success: true, playerLine: briefingForVader(facts, ctx), line: speak('brief_reply', facts, { ...ctx, repeated: repeated ? 1 : 0 }).line,
    effect: repeated ? 'vader_impatient' : 'fleet_briefing', pose: pose({ attention: repeated ? 1 : 0, nod: repeated ? 0 : 0.4 }),
  };
}

// what the cast records of each act (ledger.js's types; a reprimand is a grudge that says so)
const LEDGER = Object.freeze({
  force_warning: { type: 'grudge', data: { act: 'reprimand' } }, dismissed: { type: 'helped' }, at_ease: { type: 'helped' },
});

export function executeCrewDialogue(npc, action, player = {}, world = {}) {
  const set = npc ? setFor(npc, player.who) : null;
  if (!set || !set.includes(action)) return { success: false, action, reason: 'unknown_dialogue_action' };
  // the visit's state with this person: the exchange under way, and whether they have been met
  const state = npc.conversation ??= { history: [], reportTurn: 0, lastTurnAt: null, met: false };
  const now = world.tSeconds ?? state.lastTurnAt ?? 0;
  if (state.lastTurnAt !== null && (now < state.lastTurnAt || now - state.lastTurnAt > ENCOUNTER_SECONDS)) {
    state.history.length = 0;
    state.reportTurn = 0;
  }
  const repeated = state.history.at(-1)?.action === action;
  if (!['demand_report', 'status_report', 'report_to_vader'].includes(action)) state.reportTurn = 0;
  const facts = factsFor(npc, player, world);
  const ctx = { rand: world.rand, player: facts.speaker };
  const commentary = isVader(npc) ? [] : ['notice_scar', 'notice_alarm']
    .map((concept) => ({ type: concept, ...speak(concept, facts, ctx) }))
    .filter((c) => c.line || c.does)
    .map(({ type, line, does }) => ({ type, line, does }));
  let out;
  switch (action) {
    case 'demand_report':
    case 'status_report': out = report(npc, facts, ctx, state.reportTurn++); break;
    case 'report_to_vader': out = reportToVader(facts, ctx, state.reportTurn++); break;
    case 'force_warning': out = forceWarning(npc, facts, ctx, world, repeated); break;
    case 'dismiss': out = dismiss(npc, facts, ctx); break;
    case 'force_probe': out = forceProbe(npc, facts, ctx, player); break;
    case 'bark_order': out = barkOrder(npc, facts, ctx); break;
    case 'at_ease': out = atEase(npc, facts, ctx); break;
    case 'fleet_briefing': out = fleetBriefing(npc, facts, ctx); break;
    case 'request_orders': out = { success: true, ...speak('orders', facts, ctx), effect: 'orders_received', pose: pose({ nod: 0.6 }) }; break;
    case 'withdraw': out = { success: true, ...speak('withdraw', facts, ctx), effect: 'withdrawn', pose: pose() }; break;
    default: out = briefVader(npc, facts, ctx, repeated);
  }
  const { does, ...result } = out;
  // the body: the act's own pose, what the line has the person do, and what they showed before it
  result.pose = withPose(result.pose, does, ...commentary.map((c) => c.does));
  if (result.effect === 'orders_received') result.order = result.line;
  if (result.success && Object.hasOwn(FORCE_SPENDS, action)) result.spends = FORCE_SPENDS[action];
  // a calm word softens an old grudge a little, in this visit
  if (result.success && (result.effect === 'dismissed' || result.effect === 'at_ease') && npc.memoryRecord) recordCrewGrudge(npc, -1);
  state.history.push({ action: result.success ? action : null, time: now });
  if (state.history.length > 8) state.history.shift();
  state.lastTurnAt = now;
  // the cast keeps an act that changes how this person stands with you, and a meeting once a visit
  const kept = result.success ? LEDGER[result.effect] ?? (state.met ? null : { type: 'spoke' }) : null;
  if (result.success) state.met = true;
  const ledger = kept ? { ...kept, place: world.room ?? npc.room ?? null } : null;
  return { ...result, action, speaker: npc.name, commentary, ledger };
}

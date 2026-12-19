// Talking to the crew: four acts while a person is held in focus, as
// Tatooine's triad has them (src/tatooine/ai/dialogueTriad.js: G the opener,
// R the edge held, F standing down, Q the Force held). What each act does
// turns on who is walked: Vader commands, warns, dismisses and reaches into a
// mind; Piett inspects, gives orders, stands the crew at ease and briefs them,
// and reports up the chain when the one before him is Vader himself. Pure:
// no DOM, no three.js, no key bound (tour.js binds ACT_KEYS).
//
// Every word is a rule for the living cast's matcher (src/lib/npc/lines.js):
// a query of live facts (the shields, the foes, the hangar, the fight's
// phase, the alarm, who speaks), and the rule with the most criteria wins, so
// "Piett, red alert, shields low" beats the general line. Slots ({shields},
// {to}) are filled from the same facts. A warning by the Force frightens and
// humbles; it never kills, and never harms Piett beyond his pride.
//
//   ACT_KEYS: { vader, piett, piettToVader } → { G, R, F, Q } acts;  PROMPT_KEYS, HOLD_SECONDS, HOLD_ACTIONS, ACTION_LABELS
//   CREW_LINES: the rules;  VOICED: [{ who, text }] the fixed lines, for the desktop's voices job
//   factsFor(npc, player, world) → the query's facts (pure)
//   getCrewPrompts(npc, player) → [{ key, action, label, hold, cooling }]   in key order
//   executeCrewDialogue(npc, action, player, world) → {
//     success, action, line, playerLine, speaker, effect, pose, insight?, gossip?, ledger, commentary }
//   player: { who: 'vader' | 'piett', forceReady? }
//   world: { shieldsPct, foesRemaining, battlePhase, hangarReady, room, alarm, tSeconds, rand }

import { createLines, fill } from '../../lib/npc/lines.js';
import { clamp, isVader, recordCrewGrudge, witnessCrewEvent } from './crewAi.js';

export const PROMPT_KEYS = Object.freeze(['G', 'R', 'F', 'Q']);
export const HOLD_SECONDS = 0.55;
export const ENCOUNTER_SECONDS = 30;

// the four acts for each pair of speakers, each on its own key
export const ACT_KEYS = Object.freeze({
  vader: Object.freeze({ G: 'demand_report', R: 'force_warning', F: 'dismiss', Q: 'force_probe' }),
  piett: Object.freeze({ G: 'status_report', R: 'bark_order', F: 'at_ease', Q: 'fleet_briefing' }),
  piettToVader: Object.freeze({ G: 'report_to_vader', R: 'request_orders', F: 'withdraw', Q: 'brief_vader' }),
});
export const ACTION_LABELS = Object.freeze({
  demand_report: 'Demand report', force_warning: 'Force warning', dismiss: 'Carry on', force_probe: 'Force probe',
  status_report: 'Status report', bark_order: 'Bark order', at_ease: 'At ease', fleet_briefing: 'Fleet briefing',
  report_to_vader: 'Report', request_orders: 'Request orders', withdraw: 'By your leave', brief_vader: 'Fleet briefing',
});
// an act that frightens, commands or reaches into a mind is held, not tapped (R and Q)
export const HOLD_ACTIONS = Object.freeze(['force_warning', 'force_probe', 'bark_order', 'fleet_briefing', 'request_orders', 'brief_vader']);
const FORCE_ACTIONS = new Set(['force_warning', 'force_probe']);

function setFor(npc, who) {
  if (isVader(npc)) return who === 'piett' ? ACT_KEYS.piettToVader : null;
  return who === 'vader' ? ACT_KEYS.vader : who === 'piett' ? ACT_KEYS.piett : null;
}

export function getCrewPrompts(npc, player = {}) {
  const set = npc ? setFor(npc, player.who) : null;
  if (!set) return [];
  return PROMPT_KEYS.map((key) => {
    const action = set[key];
    const cooling = FORCE_ACTIONS.has(action) && player.forceReady === false;
    return { key, action, label: ACTION_LABELS[action], hold: HOLD_ACTIONS.includes(action), cooling };
  });
}

// --- the facts a line is chosen by

const pct = (v) => (Number.isFinite(v) ? Math.round(clamp(v <= 1 ? v * 100 : v, 0, 100)) : -1);
const PHASES = Object.freeze({
  calm: 'calm', patrol: 'calm', docked: 'calm', quiet: 'calm', engaged: 'engaged', battle: 'engaged', combat: 'engaged',
  approach: 'engaged', exchange: 'engaged', decision: 'engaged', sortie: 'sortie', launch: 'sortie', victory: 'victory', won: 'victory', ended: 'victory',
});

// Numbers are always numbers (−1 for a reading the bridge has not got), so a
// range criterion can be asked of them; the hangar unreported reads as ready.
export function factsFor(npc, player = {}, world = {}) {
  const foes = Math.max(0, Math.round(world.foesRemaining ?? 0));
  const ready = world.hangarReady === true || world.hangarReady == null ? 100 : world.hangarReady === false ? 0 : Math.max(0, pct(world.hangarReady));
  const shields = pct(world.shieldsPct);
  return {
    who: npc.archetype, speaker: player.who === 'piett' ? 'piett' : 'vader',
    to: player.who === 'piett' ? 'Admiral' : 'my lord',
    shields, foes, ready, phase: PHASES[world.battlePhase] ?? (foes > 0 ? 'engaged' : 'calm'),
    alarm: world.alarm ?? 'none', steady: shields < 0 || shields >= 40 ? 1 : 0,
    coward: npc.temperament === 'coward' ? 1 : 0, loyalty: Math.round(clamp(npc.meters?.loyalty ?? 0.5) * 100),
    scar: npc.memoryRecord?.scarsAndInjuries?.includes('bruised_throat') ? 1 : 0,
  };
}

// --- the lines, as rules ('crew' speaks for whichever crewman is addressed)

const r = (concept, when, say, who) => ({ concept, ...(who ? { who } : {}), ...(when ? { when } : {}), say });
const ALL = [0, 999];
const ABOVE = [1, 999];
export const CREW_LINES = Object.freeze([
  // a report, topic by topic, from the battle as it stands
  r('report', { topic: 'shields', shields: [-1, -1] }, [['crew', 'Shield readings are not reaching the bridge, {to}. I have sent a tech to the relay.']]),
  r('report', { topic: 'shields', shields: [80, 100] }, [['crew', 'Shields holding at {shields} per cent, {to}. The deflectors are steady along the whole of the bow.']]),
  r('report', { topic: 'shields', shields: [40, 79] }, [['crew', 'Shields at {shields} per cent, {to}. We are drawing power from the aft batteries to hold the forward screen.']]),
  r('report', { topic: 'shields', shields: [0, 39] }, [['crew', 'Shields down to {shields} per cent, {to}. Another salvo like the last and the forward screen will fail.']]),
  r('report', { topic: 'foes', foes: [0, 0] }, [['crew', 'No hostile contacts remain on the scopes, {to}.']]),
  r('report', { topic: 'foes', foes: [1, 1] }, [['crew', 'One hostile ship remains, {to}. It is holding at the very edge of turbolaser range.']]),
  r('report', { topic: 'foes', foes: [2, 999] }, [['crew', '{foes} hostile ships remain, {to}. They keep to the port quarter, clear of our heaviest guns.']]),
  r('report', { topic: 'hangar', ready: [100, 100] }, [['crew', 'The hangar reports every fighter fuelled and racked, {to}. They can launch on your word.']]),
  r('report', { topic: 'hangar', ready: [1, 99] }, [['crew', 'The fighters are {ready} per cent ready, {to}. The deck crews are rearming as fast as the cranes allow.']]),
  r('report', { topic: 'hangar', ready: [0, 0] }, [['crew', 'The hangar is not ready, {to}. Fuel lines are still coupled on the launch racks.']]),
  r('report', { topic: 'phase' }, [['crew', 'We hold our place on the patrol line, {to}. Every deck keeps a normal watch.']]),
  r('report', { topic: 'phase', phase: 'engaged' }, [['crew', 'We are engaged, {to}. The batteries fire in sequence and the bridge awaits your orders.']]),
  r('report', { topic: 'phase', phase: 'sortie' }, [['crew', 'Our fighters are away, {to}. Their flight leader expects contact within the minute.']]),
  r('report', { topic: 'phase', phase: 'victory' }, [['crew', 'The last of the enemy has broken off, {to}. Damage parties are already at work.']]),
  r('report', { topic: 'phase', phase: 'engaged', alarm: 'red', shields: [0, 39] }, [['crew', 'We are hard pressed, {to}. Red alert on every deck, and the forward screen is failing.']]),
  r('report', { topic: 'security' }, [['crew', 'The deck is secure, {to}. Every patrol has reported in on time.']]),
  r('report', { topic: 'security', alarm: 'red' }, [['crew', 'Every trooper is at his station, {to}. The blast doors are sealed along the aft corridors.']]),
  r('report_done', null, [['crew', 'That is all I have to report, {to}.']]),
  r('ask', { speaker: 'vader', turn: [0, 0] }, [['vader', 'Report.']]),
  r('ask', { speaker: 'vader', turn: [1, 1] }, [['vader', 'Continue.']]),
  r('ask', { speaker: 'vader', turn: [2, 99] }, [['vader', 'What else?']]),
  r('ask', { speaker: 'piett', turn: [0, 0] }, [['piett', 'Your report.']]),
  r('ask', { speaker: 'piett', turn: [1, 1] }, [['piett', 'Go on.']]),
  r('ask', { speaker: 'piett', turn: [2, 99] }, [['piett', 'And the rest?']]),
  // Vader's warning by the Force: felt, let go, never more than a bruise
  r('warning', { repeated: 0 }, [['vader', 'Your excuses bore me. Do better.'], ['crew', '[Gasps as the grip lets go] It will be done, my lord. At once.']]),
  r('warning', { repeated: 1 }, [['vader', 'I will not warn you again.'], ['crew', '[Drops to one knee] Forgive me, my lord. You will have no further cause.']]),
  r('warning', { repeated: 0 }, [['vader', 'Your watch was slack.'], ['crew', '[Staggers, then snaps back to attention] Understood, my lord!']], 'stormtrooper'),
  r('warning', { repeated: 1 }, [['vader', 'Do not make me repeat myself.'], ['crew', '[Drops to one knee] It will not happen again, my lord.']], 'stormtrooper'),
  r('warning', { repeated: 0 }, [['vader', 'Admiral. Your caution is becoming a habit.'], ['piett', '[Straightens his collar, breathing hard] My lord. The fleet will close at once.']], 'admiral_piett'),
  r('warning', { repeated: 1 }, [['vader', 'I will not say it a third time.'], ['piett', '[Steadies himself on the rail] Understood, my lord. You will have no cause.']], 'admiral_piett'),
  r('dismiss', null, [['vader', 'Carry on.'], ['crew', 'At once, my lord.']]),
  r('dismiss', null, [['vader', 'Carry on.'], ['crew', 'Sir!']], 'stormtrooper'),
  r('dismiss', null, [['vader', 'Carry on.'], ['piett', 'My lord.']], 'admiral_piett'),
  r('probe', null, [['vader', '[Reaches out with the Force]'], ['crew', '[Shivers, eyes fixed on the deck]']]),
  r('insight', { insight: 'weak_turret' }, [['vader', 'The lead cruiser’s dorsal battery is running hot. Its shield flickers each time it fires.']]),
  r('insight', { insight: 'scramble_boost' }, [['vader', 'The flight crews hesitate at the racks. Under your eye they will launch the faster.']]),
  r('insight', { insight: 'read_mind' }, [['vader', 'This one’s loyalty is thin. It is fear, not duty, that keeps them at their post.']]),
  r('insight', { insight: 'read_mind', loyalty: [70, 100] }, [['vader', 'This one is loyal to the bone, and more afraid of failing you than of dying.']]),
  // Piett's orders: the one the battle wants
  r('order', { foes: [0, 0] }, [['piett', 'Tighten the watch. I want reports every quarter hour.']]),
  r('order', { foes: [0, 0], ready: [0, 99] }, [['piett', 'Get those fighters onto the launch racks!']]),
  r('order', { foes: ABOVE }, [['piett', 'Concentrate every battery on the lead ship!']]),
  r('order', { foes: ABOVE, shields: [0, 39] }, [['piett', 'Divert all power to the forward shields!']]),
  r('order', { foes: ABOVE, shields: [0, 39], alarm: 'red' }, [['piett', 'All power to the forward shields, and seal the damaged sections!']]),
  r('order_reply', null, [['crew', 'Yes, Admiral!']]),
  r('order_reply', { coward: 1 }, [['crew', '[Flustered] Right away, Admiral!']]),
  r('order_reply', null, [['crew', 'Sir!']], 'stormtrooper'),
  r('at_ease', null, [['piett', 'At ease.'], ['crew', 'Thank you, Admiral.']]),
  r('at_ease', null, [['piett', 'At ease.'], ['crew', '[Relaxes his stance a fraction]']], 'stormtrooper'),
  r('briefing_reply', { steady: 1 }, [['crew', 'Understood, Admiral. We’ll see it done.']]),
  r('briefing_reply', { steady: 0 }, [['crew', '[Swallows] Understood, Admiral. We’ll hold.']]),
  // Piett before a standing Vader: his words above, Vader's beneath
  r('vader_reply', { topic: 'phase' }, [['vader', 'Proceed.']]),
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
  r('withdraw', null, [['piett', 'With your permission, my lord.'], ['vader', '[Inclines his head] Go.']]),
  r('brief_reply', { repeated: 0 }, [['vader', 'I am aware of it, Admiral. Keep me informed.']]),
  r('brief_reply', { repeated: 1 }, [['vader', 'You are repeating yourself, Admiral.']]),
  // what a person shows before a word is said
  r('notice_scar', { scar: 1, speaker: 'vader' }, [['crew', '[Touches the collar of their tunic without meaning to]']]),
  r('notice_alarm', { alarm: 'red' }, [['crew', '[Glances at the red battle lamps]']]),
  r('notice_alarm', { alarm: 'red', foes: ALL, shields: [0, 39] }, [['crew', '[Glances at the red battle lamps, then at the shield board]']]),
]);

// the fixed lines, those with no slot to fill, by who says them
export const VOICED = Object.freeze(
  CREW_LINES.flatMap((rule) => rule.say.filter(([, text]) => !text.includes('{')).map(([who, text]) => Object.freeze({ who: who === 'crew' ? rule.who ?? 'crew' : who, text }))),
);

const LINES = createLines(CREW_LINES);

// one rule's words as the subtitle shows them: the walked one's above, the other's beneath
function speak(concept, facts, { rand, player, ...more } = {}) {
  const query = { ...facts, ...more, concept };
  const hit = LINES.ask(query, { rand: rand ?? (() => 0) });
  if (!hit) return { playerLine: null, line: null };
  const mine = [];
  const theirs = [];
  for (const [who, text] of hit.say) (who === player ? mine : theirs).push(fill(text, query));
  return { playerLine: mine.join(' ') || null, line: theirs.join(' ') || null };
}

// --- the acts

const REPORT_ORDER = Object.freeze({
  admiral_piett: ['phase', 'shields', 'hangar'], bridge_officer: ['shields', 'foes', 'phase'], pit_tech: ['foes', 'shields', 'phase'],
  stormtrooper: ['security', 'hangar', 'phase'], hangar_officer: ['hangar', 'foes', 'phase'], gunnery_officer: ['foes', 'shields', 'phase'],
  darth_vader: ['phase', 'shields', 'foes', 'hangar'],
});
const pose = (weights = {}) => ({ salute: 0, attention: 0, throatClutch: 0, flinch: 0, nod: 0, kneel: 0, ...weights });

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

// what the Force shows of the battle in this mind, the first that holds
function insightOf(npc, facts) {
  if (facts.foes > 0 && ['gunnery_officer', 'bridge_officer', 'pit_tech', 'admiral_piett'].includes(npc.archetype)) {
    return { type: 'weak_turret', target: 'enemy_cruiser', turret: 'dorsal', damageMultiplier: 1.5, seconds: 30 };
  }
  if (facts.ready < 100 || facts.phase === 'sortie' || ['hangar_officer', 'stormtrooper'].includes(npc.archetype)) return { type: 'scramble_boost', readiness: 0.2 };
  return { type: 'read_mind', fear: npc.meters.fear, loyalty: npc.meters.loyalty };
}

function forceProbe(npc, facts, ctx, player) {
  if (player.forceReady === false) return { success: false, line: null, effect: 'force_resting', pose: pose() };
  const insight = insightOf(npc, facts);
  npc.meters.fear = clamp(npc.meters.fear + 0.06);
  insight.line = speak('insight', facts, { ...ctx, insight: insight.type }).playerLine;
  return { success: true, ...speak('probe', facts, ctx), effect: 'force_probe', insight, pose: pose({ flinch: 0.6, attention: 1 }) };
}

function barkOrder(npc, facts, ctx) {
  const coward = facts.coward === 1;
  npc.meters.fear = clamp(npc.meters.fear + (coward ? 0.1 : 0.04));
  npc.meters.loyalty = clamp(npc.meters.loyalty + 0.02);
  npc.meters.morale = clamp(npc.meters.morale + (coward ? -0.02 : 0.04));
  const { playerLine } = speak('order', facts, ctx);
  return { success: true, playerLine, line: speak('order_reply', facts, ctx).line, effect: 'order_given', order: playerLine, pose: pose({ salute: 1, attention: 1 }) };
}

function atEase(npc, facts, ctx) {
  npc.meters.fear = clamp(npc.meters.fear - 0.15);
  npc.meters.morale = clamp(npc.meters.morale + 0.05);
  return { success: true, ...speak('at_ease', facts, ctx), effect: 'at_ease', pose: pose({ nod: 1 }) };
}

function briefing(facts, ctx, to) {
  const at = { ...ctx, to };
  return [speak('report', facts, { ...at, topic: 'phase' }).line, speak('report', facts, { ...at, topic: 'foes' }).line].filter(Boolean).join(' ');
}

function fleetBriefing(npc, facts, ctx) {
  const steady = facts.steady === 1;
  npc.meters.morale = clamp(npc.meters.morale + (steady ? 0.1 : -0.03));
  npc.meters.fear = clamp(npc.meters.fear + (steady ? -0.05 : 0.08));
  return { success: true, playerLine: briefing(facts, ctx, 'gentlemen'), line: speak('briefing_reply', facts, ctx).line, effect: 'fleet_briefing', pose: pose({ attention: 1, nod: 0.5 }) };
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
    success: true, playerLine: briefing(facts, ctx, 'my lord'), line: speak('brief_reply', facts, { ...ctx, repeated: repeated ? 1 : 0 }).line,
    effect: repeated ? 'vader_impatient' : 'fleet_briefing', pose: pose({ attention: repeated ? 1 : 0, nod: repeated ? 0 : 0.4 }),
  };
}

// what the cast records of each act (ledger.js's types; a reprimand is a grudge that says so)
const LEDGER = Object.freeze({
  force_warning: { type: 'grudge', data: { act: 'reprimand' } }, dismissed: { type: 'helped' }, at_ease: { type: 'helped' },
});

export function executeCrewDialogue(npc, action, player = {}, world = {}) {
  const set = npc ? setFor(npc, player.who) : null;
  if (!set || !Object.values(set).includes(action)) return { success: false, action, reason: 'unknown_dialogue_action' };
  const state = npc.conversation ??= { history: [], reportTurn: 0, lastTurnAt: null };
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
    .map((concept) => ({ type: concept, line: speak(concept, facts, ctx).line })).filter((c) => c.line);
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
  if (out.effect === 'orders_received') out.order = out.line;
  // a calm word softens an old grudge a little, in this visit
  if (out.success && (out.effect === 'dismissed' || out.effect === 'at_ease') && npc.memoryRecord) recordCrewGrudge(npc, -1);
  state.history.push({ action: out.success ? action : null, time: now });
  if (state.history.length > 8) state.history.shift();
  state.lastTurnAt = now;
  const ledger = out.success ? { type: 'spoke', ...LEDGER[out.effect], place: world.room ?? npc.room ?? null } : null;
  return { ...out, action, speaker: npc.name, commentary, ledger };
}

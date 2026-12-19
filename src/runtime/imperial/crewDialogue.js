// Talking to the crew: four keys while a person is held in view, as Tatooine's
// triad has them (src/tatooine/ai/dialogueTriad.js: G the opener, R the edge
// held, F standing down, Q the Force held). What each key does turns on who
// is walked: Vader commands, warns, dismisses and reaches into a mind; Piett
// inspects, gives orders, stands the crew at ease and briefs them, and
// reports up the chain when the one before him is Vader himself. A report
// reads the battle as it is this moment. Pure: no DOM, no three.js.
//
// The words are the site's own, in British spelling. A warning by the Force
// frightens and humbles; it never kills, and never harms Piett beyond his pride.
//
//   PROMPT_KEYS, HOLD_SECONDS, HOLD_ACTIONS, ACTION_LABELS
//   getCrewPrompts(npc, player) → [{ key, action, label, hold, cooling }]   in cap order
//   executeCrewDialogue(npc, action, player, world) → {
//     success, action, line, playerLine, speaker, effect, pose, insight?, gossip?, ledger, commentary }
//   player: { who: 'vader' | 'piett', forceReady? }
//   world: { shieldsPct, foesRemaining, battlePhase, hangarReady, room, alarm, tSeconds, roll }

import { clamp, isVader, recordCrewGrudge, witnessCrewEvent } from './crewAi.js';

export const PROMPT_KEYS = Object.freeze(['G', 'R', 'F', 'Q']);
export const HOLD_SECONDS = 0.55;
export const ENCOUNTER_SECONDS = 30;

// the four acts for each pair of speakers, each on its own key
const SETS = Object.freeze({
  vader: Object.freeze({ G: 'demand_report', R: 'force_warning', F: 'dismiss', Q: 'force_probe' }),
  piett: Object.freeze({ G: 'status_report', R: 'bark_order', F: 'at_ease', Q: 'fleet_briefing' }),
  piettToVader: Object.freeze({ G: 'report_to_vader', R: 'request_orders', F: 'withdraw', Q: 'brief_vader' }),
});
export const ACTION_LABELS = Object.freeze({
  demand_report: 'Demand Report', force_warning: 'Force Warning', dismiss: 'Carry On', force_probe: 'Force Probe',
  status_report: 'Status Report', bark_order: 'Bark Order', at_ease: 'At Ease', fleet_briefing: 'Fleet Briefing',
  report_to_vader: 'Report', request_orders: 'Request Orders', withdraw: 'By Your Leave', brief_vader: 'Fleet Briefing',
});
// an act that frightens, commands or reaches into a mind is held, not tapped (R and Q)
export const HOLD_ACTIONS = Object.freeze(['force_warning', 'force_probe', 'bark_order', 'fleet_briefing', 'request_orders', 'brief_vader']);
const FORCE_ACTIONS = new Set(['force_warning', 'force_probe']);

function setFor(npc, who) {
  if (isVader(npc)) return who === 'piett' ? SETS.piettToVader : null;
  return who === 'vader' ? SETS.vader : who === 'piett' ? SETS.piett : null;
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

// --- the battle as a report reads it

const pct = (v) => {
  if (!Number.isFinite(v)) return null;
  return Math.round(clamp(v <= 1 ? v * 100 : v, 0, 100));
};
const readiness = (v) => (v === true ? 100 : v === false ? 0 : pct(v));

const PHASES = Object.freeze({
  calm: 'calm', patrol: 'calm', docked: 'calm', engaged: 'engaged', battle: 'engaged', combat: 'engaged',
  sortie: 'sortie', launch: 'sortie', victory: 'victory', won: 'victory',
});
const phaseOf = (world) => PHASES[world.battlePhase] ?? (world.foesRemaining > 0 ? 'engaged' : 'calm');

const TOPIC = Object.freeze({
  shields(world, to) {
    const p = pct(world.shieldsPct);
    if (p == null) return `Shield readings are not reaching the bridge, ${to}. I have sent a tech to the relay.`;
    if (p >= 80) return `Shields holding at ${p} per cent, ${to}. The deflectors are steady along the whole of the bow.`;
    if (p >= 40) return `Shields at ${p} per cent, ${to}. We are drawing power from the aft batteries to hold the forward screen.`;
    return `Shields down to ${p} per cent, ${to}. Another salvo like the last and the forward screen will fail.`;
  },
  foes(world, to) {
    const n = Math.max(0, Math.round(world.foesRemaining ?? 0));
    if (n === 0) return `No hostile contacts remain on the scopes, ${to}.`;
    if (n === 1) return `One hostile ship remains, ${to}. It is holding at the very edge of turbolaser range.`;
    return `${n} hostile ships remain, ${to}. They keep to the port quarter, clear of our heaviest guns.`;
  },
  hangar(world, to) {
    const r = readiness(world.hangarReady);
    if (r == null || r >= 100) return `The hangar reports every fighter fuelled and racked, ${to}. They can launch on your word.`;
    if (r > 0) return `The fighters are ${r} per cent ready, ${to}. The deck crews are rearming as fast as the cranes allow.`;
    return `The hangar is not ready, ${to}. Fuel lines are still coupled on the launch racks.`;
  },
  phase(world, to) {
    switch (phaseOf(world)) {
      case 'engaged': return `We are engaged, ${to}. The batteries fire in sequence and the bridge awaits your orders.`;
      case 'sortie': return `Our fighters are away, ${to}. Their flight leader expects contact within the minute.`;
      case 'victory': return `The last of the enemy has broken off, ${to}. Damage parties are already at work.`;
      default: return `We hold our place on the patrol line, ${to}. Every deck keeps a normal watch.`;
    }
  },
  security(world, to) {
    if (world.alarm === 'red') return `Every trooper is at his station, ${to}. The blast doors are sealed along the aft corridors.`;
    return `The deck is secure, ${to}. Every patrol has reported in on time.`;
  },
});

// what each kind of person speaks to first, then second, then third
const REPORT_ORDER = Object.freeze({
  admiral_piett: ['phase', 'shields', 'hangar'],
  bridge_officer: ['shields', 'foes', 'phase'],
  pit_tech: ['foes', 'shields', 'phase'],
  stormtrooper: ['security', 'hangar', 'phase'],
  hangar_officer: ['hangar', 'foes', 'phase'],
  gunnery_officer: ['foes', 'shields', 'phase'],
  darth_vader: ['phase', 'shields', 'foes', 'hangar'],
});
const ASKS = Object.freeze({
  vader: ['Report.', 'Continue.', 'What else?'],
  piett: ['Your report.', 'Go on.', 'And the rest?'],
});

const pose = (weights = {}) => ({ salute: 0, attention: 0, throatClutch: 0, flinch: 0, nod: 0, kneel: 0, ...weights });
const trooperish = (npc) => npc.archetype === 'stormtrooper';

// --- the acts

function report(npc, player, world, turn) {
  const to = player.who === 'vader' ? 'my lord' : 'Admiral';
  const order = REPORT_ORDER[npc.archetype] ?? REPORT_ORDER.bridge_officer;
  const ask = ASKS[player.who][Math.min(turn, 2)];
  if (turn >= order.length) {
    return { success: true, playerLine: ask, line: `That is all I have to report, ${to}.`, effect: 'report_complete', pose: pose({ attention: 1 }) };
  }
  const topic = order[turn];
  return { success: true, playerLine: ask, line: TOPIC[topic](world, to), effect: 'report', topic, turn, pose: pose({ attention: 1, salute: turn === 0 ? 0.6 : 0 }) };
}

const WARNINGS = Object.freeze({
  admiral_piett: [
    ['Admiral. Your caution is becoming a habit.', '[Straightens his collar, breathing hard] My lord. The fleet will close at once.'],
    ['I will not say it a third time.', '[Steadies himself on the rail] Understood, my lord. You will have no cause.'],
  ],
  stormtrooper: [
    ['Your watch was slack.', '[Staggers, then snaps back to attention] Understood, my lord!'],
    ['Do not make me repeat myself.', '[Drops to one knee] It will not happen again, my lord.'],
  ],
  default: [
    ['Your excuses bore me. Do better.', '[Gasps as the grip lets go] It will be done, my lord. At once.'],
    ['I will not warn you again.', '[Drops to one knee] Forgive me, my lord. You will have no further cause.'],
  ],
});

function forceWarning(npc, player, world, repeated) {
  const lines = WARNINGS[npc.archetype] ?? WARNINGS.default;
  const [playerLine, line] = lines[repeated ? 1 : 0];
  const t = world.tSeconds ?? 0;
  // the grip is felt and let go; then the reprimand is heard. Nobody is harmed past a bruise.
  witnessCrewEvent(npc, { type: 'force', power: 'grip', targetId: npc.id }, { tSeconds: t });
  witnessCrewEvent(npc, { type: 'reprimand', targetId: npc.id }, { tSeconds: t });
  if (repeated) npc.meters.fear = clamp(npc.meters.fear + 0.1);
  const piett = npc.archetype === 'admiral_piett';
  return {
    success: true, playerLine, line, effect: 'force_warning', lethal: false, released: true,
    pose: pose({ throatClutch: piett ? 0.7 : 1, kneel: repeated && !piett ? 1 : piett ? 0 : 0.5, attention: piett ? 1 : 0 }),
    gossip: { type: 'throat_grip', severity: repeated ? 1 : 0.75 },
  };
}

function dismiss(npc) {
  npc.meters.fear = clamp(npc.meters.fear - 0.15);
  npc.meters.morale = clamp(npc.meters.morale + 0.08);
  if (npc.routine.state === 'reprimanded') npc.routine.state = 'normal_watch';
  const line = npc.archetype === 'admiral_piett' ? 'My lord.' : trooperish(npc) ? 'Sir!' : 'At once, my lord.';
  return { success: true, playerLine: 'Carry on.', line, effect: 'dismissed', pose: pose({ salute: 1, nod: 0.5 }), gossip: { type: 'dismissed', severity: 0.5 } };
}

// what the Force shows of the battle in this mind, the first that holds
function insightOf(npc, world) {
  const foes = Math.max(0, Math.round(world.foesRemaining ?? 0));
  const ready = readiness(world.hangarReady);
  const phase = phaseOf(world);
  if (foes > 0 && ['gunnery_officer', 'bridge_officer', 'pit_tech', 'admiral_piett'].includes(npc.archetype)) {
    return {
      type: 'weak_turret', target: 'enemy_cruiser', turret: 'dorsal', damageMultiplier: 1.5, seconds: 30,
      line: 'The lead cruiser’s dorsal battery is running hot. Its shield flickers each time it fires.',
    };
  }
  if ((ready != null && ready < 100) || phase === 'sortie' || ['hangar_officer', 'stormtrooper'].includes(npc.archetype)) {
    return {
      type: 'scramble_boost', readiness: 0.2,
      line: 'The flight crews hesitate at the racks. Under your eye they will launch the faster.',
    };
  }
  const { fear, loyalty } = npc.meters;
  return {
    type: 'read_mind', fear, loyalty,
    line: loyalty >= 0.7 ? 'This one is loyal to the bone, and more afraid of failing you than of dying.'
      : 'This one’s loyalty is thin. It is fear, not duty, that keeps them at their post.',
  };
}

function forceProbe(npc, player, world) {
  if (player.forceReady === false) return { success: false, line: null, effect: 'force_resting', pose: pose() };
  npc.meters.fear = clamp(npc.meters.fear + 0.06);
  const insight = insightOf(npc, world);
  return {
    success: true, playerLine: '[Reaches out with the Force]', line: '[Shivers, eyes fixed on the deck]',
    effect: 'force_probe', insight, pose: pose({ flinch: 0.6, attention: 1 }), gossip: { type: 'force', severity: 0.3 },
  };
}

function barkOrder(npc, world) {
  const foes = Math.max(0, Math.round(world.foesRemaining ?? 0));
  const shields = pct(world.shieldsPct);
  const ready = readiness(world.hangarReady);
  const playerLine = foes > 0 && shields != null && shields < 40 ? 'Divert all power to the forward shields!'
    : foes > 0 ? 'Concentrate every battery on the lead ship!'
      : ready != null && ready < 100 ? 'Get those fighters onto the launch racks!'
        : 'Tighten the watch. I want reports every quarter hour.';
  const coward = npc.temperament === 'coward';
  npc.meters.fear = clamp(npc.meters.fear + (coward ? 0.1 : 0.04));
  npc.meters.loyalty = clamp(npc.meters.loyalty + 0.02);
  npc.meters.morale = clamp(npc.meters.morale + (coward ? -0.02 : 0.04));
  const line = trooperish(npc) ? 'Sir!' : coward ? '[Flustered] Right away, Admiral!' : 'Yes, Admiral!';
  return { success: true, playerLine, line, effect: 'order_given', order: playerLine, pose: pose({ salute: 1, attention: 1 }) };
}

function atEase(npc) {
  npc.meters.fear = clamp(npc.meters.fear - 0.15);
  npc.meters.morale = clamp(npc.meters.morale + 0.05);
  return { success: true, playerLine: 'At ease.', line: trooperish(npc) ? '[Relaxes his stance a fraction]' : 'Thank you, Admiral.', effect: 'at_ease', pose: pose({ nod: 1 }) };
}

function fleetBriefing(npc, world) {
  const steady = (pct(world.shieldsPct) ?? 100) >= 40;
  const playerLine = `${TOPIC.phase(world, 'gentlemen')} ${TOPIC.foes(world, 'gentlemen')}`;
  npc.meters.morale = clamp(npc.meters.morale + (steady ? 0.1 : -0.03));
  npc.meters.fear = clamp(npc.meters.fear + (steady ? -0.05 : 0.08));
  const line = steady ? 'Understood, Admiral. We’ll see it done.' : '[Swallows] Understood, Admiral. We’ll hold.';
  return { success: true, playerLine, line, effect: 'fleet_briefing', pose: pose({ attention: 1, nod: 0.5 }) };
}

// --- Piett before Vader: his words go above, Vader's beneath

const VADER_REPLIES = Object.freeze({
  shields: (world) => ((pct(world.shieldsPct) ?? 100) < 40 ? 'Then hold them, Admiral. Whatever it costs.' : 'Continue.'),
  foes: (world) => ((world.foesRemaining ?? 0) > 0 ? 'None of them is to escape.' : 'Good.'),
  hangar: (world) => ((readiness(world.hangarReady) ?? 100) < 100 ? 'Ready them faster.' : 'Have them stand by.'),
  phase: () => 'Proceed.',
});

function reportToVader(world, turn) {
  const order = REPORT_ORDER.darth_vader;
  if (turn >= order.length) {
    return { success: true, playerLine: 'That is the whole of it, my lord.', line: 'Then see to your fleet, Admiral.', effect: 'report_complete', pose: pose({ nod: 0.5 }) };
  }
  const topic = order[turn];
  return { success: true, playerLine: TOPIC[topic](world, 'my lord'), line: VADER_REPLIES[topic](world), effect: 'report', topic, turn, pose: pose({ nod: 0.4 }) };
}

function requestOrders(world) {
  const foes = Math.max(0, Math.round(world.foesRemaining ?? 0));
  const ready = readiness(world.hangarReady);
  const line = foes > 0 ? 'Bring us about. Every battery on the lead cruiser.'
    : ready != null && ready < 100 ? 'Ready the fighters. I want them launched within the minute.'
      : 'Hold position. Let them come to us.';
  return { success: true, playerLine: 'Your orders, my lord?', line, effect: 'orders_received', order: line, pose: pose({ nod: 0.6 }) };
}

function briefVader(npc, world, repeated) {
  const playerLine = `${TOPIC.phase(world, 'my lord')} ${TOPIC.foes(world, 'my lord')}`;
  if (repeated) {
    npc.mood = 'impatient';
    return { success: true, playerLine, line: 'You are repeating yourself, Admiral.', effect: 'vader_impatient', pose: pose({ attention: 1 }) };
  }
  return { success: true, playerLine, line: 'I am aware of it, Admiral. Keep me informed.', effect: 'fleet_briefing', pose: pose({ nod: 0.4 }) };
}

// --- one turn

function readSet(npc, player) {
  return setFor(npc, player.who);
}

// what the person notices about the one before them, before a word is said
function commentaryOf(npc, player, world) {
  const out = [];
  if (isVader(npc)) return out;
  if (npc.memoryRecord?.scarsAndInjuries?.includes('bruised_throat') && player.who === 'vader') {
    out.push({ type: 'remembers_grip', line: '[Touches the collar of their tunic without meaning to]' });
  }
  if (world.alarm === 'red') out.push({ type: 'red_alert', line: '[Glances at the red battle lamps]' });
  return out;
}

const LEDGER = Object.freeze({
  force_warning: 'grudge', dismissed: 'helped', at_ease: 'helped', vader_impatient: 'spoke',
});

export function executeCrewDialogue(npc, action, player = {}, world = {}) {
  const set = npc ? readSet(npc, player) : null;
  if (!set || !Object.values(set).includes(action)) return { success: false, action, reason: 'unknown_dialogue_action' };
  const state = npc.conversation ??= { history: [], reportTurn: 0, lastTurnAt: null };
  const now = world.tSeconds ?? state.lastTurnAt ?? 0;
  if (state.lastTurnAt !== null && (now < state.lastTurnAt || now - state.lastTurnAt > ENCOUNTER_SECONDS)) {
    state.history.length = 0;
    state.reportTurn = 0;
  }
  const last = state.history.at(-1)?.action ?? null;
  const repeated = last === action;
  const reportAction = action === 'demand_report' || action === 'status_report' || action === 'report_to_vader';
  if (!reportAction) state.reportTurn = 0;
  const commentary = commentaryOf(npc, player, world);
  let out;
  switch (action) {
    case 'demand_report':
    case 'status_report': out = report(npc, player, world, state.reportTurn++); break;
    case 'report_to_vader': out = reportToVader(world, state.reportTurn++); break;
    case 'force_warning': out = forceWarning(npc, player, world, repeated); break;
    case 'dismiss': out = dismiss(npc); break;
    case 'force_probe': out = forceProbe(npc, player, world); break;
    case 'bark_order': out = barkOrder(npc, world); break;
    case 'at_ease': out = atEase(npc); break;
    case 'fleet_briefing': out = fleetBriefing(npc, world); break;
    case 'request_orders': out = requestOrders(world); break;
    case 'withdraw': out = { success: true, playerLine: 'With your permission, my lord.', line: '[Inclines his head] Go.', effect: 'withdrawn', pose: pose() }; break;
    default: out = briefVader(npc, world, repeated);
  }
  // kindness is remembered a little: a calm word softens an old grudge
  if (out.success && (out.effect === 'dismissed' || out.effect === 'at_ease') && npc.memoryRecord) recordCrewGrudge(npc, -1);
  state.history.push({ action: out.success ? action : null, time: now });
  if (state.history.length > 8) state.history.shift();
  state.lastTurnAt = now;
  return {
    ...out, action, speaker: npc.name, commentary,
    ledger: out.success ? { type: LEDGER[out.effect] ?? 'spoke', place: world.room ?? npc.room ?? null } : null,
  };
}

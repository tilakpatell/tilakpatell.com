// The Emperor's holocomm, as rules: the chamber off the command passage where it is taken
// (./holocomm.js, numbers in ./holocommPlan.js), when the one walked may use it, how a transmission
// plays from the beam's first flicker to its collapse, what each frame's figures and lights are
// weighted at (how far, and how fast anything in it flickers), which of the Emperor's recorded clips
// plays under each line, and where the camera stands for it. Pure; the drawing is ./palpatineHolo.js
// and the words ./palpatineLines.js.
//
//   PALPATINE_PAD: { at: [x, y, z], mount, reach, floor, stand: { x, z, yaw } }   the HoloNet dais in
//     the chamber's frame (./holocommPlan.js's ANCHORS): at its middle on the pit's floor, mount the
//     emitter's aperture (the hologram's foot), reach the metres round it a call is offered from, the
//     pit's floor; stand the kneeling mark (yaw the camera's, facing the dais)
//   KNEEL: { stand, enter, hold, rise, enterSeconds, riseSeconds, reach, forward }   Vader's recorded kneel
//     (public/models/imperial/interior/vader-holocomm-anims.glb, on his own mixamo rig): stand → enter (1.63 s)
//     → hold (a loop) → rise (1.53 s) → stand; reach: the metres round the mark his kneel covers
//   EMPEROR_CLIPS: { idle, speak, command }   the Emperor's three recorded clips
//     (public/models/imperial/interior/palpatine-holocomm.glb); CROSSFADE: seconds between any two, either figure's
//   emperorClipOf(state) → 'idle' | 'speak' | 'command'   speaking his line, commanding when the
//     exchange grants an order, idle otherwise
//   palpatineNear(room, x, z, yaw, figure) → 'palpatine' | null   in the holocomm chamber's pit,
//     within reach of the dais, facing it, and only with the Emperor's figure there to answer
//     (figure: true once it has loaded)
//   PALPATINE_KEYS: { choices: { vader, piett } → [{ id, key, alt }], view, end }   the keys a call
//     reads, as data: nothing here or in the drawing binds a key (the tour's one key table does)
//   CONNECT: seconds the beam takes to come up (Vader's kneel, KNEEL.enterSeconds); CLOSE: the close,
//     to the end of his rise (KNEEL.riseSeconds), the beam gone in its first BEAM_CLOSE; DIM: the
//     share of the chamber's lamps' light while on
//   FLICKER: { hz, depth }   the one flicker of the beam, the figure and their lamp: no part of it
//     faster than `hz` (under the three flashes a second of WCAG 2.3.1), and never more than `depth`
//     of their light; SCAN: { perMetre, hz, depth } the figure's level scan lines, `hz` lines a second
//     past any point;  flickerOf(t, still) → 1 − depth … 1 (1 when still)
//   createTransmission({ still }?) → state (idle)   still: the visitor asks for less motion
//     (lib/hooks.js's prefersReducedMotion): the beam, the figure and the lamp then hold steady
//   beginTransmission(state, ctx) → state   ctx: { who, foesRemaining, capitalsRemaining, battlePhase,
//     shieldsPct, playerKills, priorCalls, still? } (./palpatineLines.js's readBattle); idle → connecting
//   chooseBranch(state, choiceOrKey, ctx?) → state   one of the offered choices by id or key
//     ('report' | 'G' | '1' …), each once a call; 'end' says goodbye and closes once it is said;
//     a ctx given reads the battle afresh first. `state.orders` only ever gains what the Emperor
//     grants ({ broadside: true }, { launch: true }, a stance), and `state.granted` says this
//     exchange granted one: a refusal is words, never a lock, and nothing a call says takes away
//     what the visitor may do
//   endTransmission(state) → state   closes at once (Esc held, walked away, the room left)
//   stepTransmission(state, dt) → state   time on; the phases turn and `weights` is read again
//   toggleView(state) → state   C: Vader's kneel seen from the chamber's cameras or through his eyes
//   weightsOf(state) → { beamAlpha, holoScaleY, interference, lightDim, kneelProgress, attention,
//     speechProgress, nodWeight, gestureWeight, flicker, jitter, scanRate, framing }   each 0 … 1
//     (holoScaleY overshoots to about 1.06 as it lands; scanRate is SCAN.hz, or 0 when still;
//     framing: the camera's way from the chamber's wide view to its kneeling one)
//   speakingOf(state) → { index, by, text, progress } | null   the line being said
//   cameraPoseFor(state, who) → { mode, position: [x, y, z], target: [x, y, z], fov }   in the
//     chamber's frame: the export's cam_wide eased to its cam_kneel as the call connects, held there
//     after; through Vader's eyes at the mark, kneeling with him; Piett at attention on the mark
//   recordCall(ledger, state), readCallCount(ledger)   the living cast's ledger (src/lib/npc/ledger.js)
//     remembers each call as a meeting with the Emperor

import { smoothstep, lerp } from '../../lib/noise';
import { PEOPLE } from './shipPlan';
import { ANCHORS, PIT, DAIS, aimOf, inPit } from './holocommPlan';
import { BRANCHES, farewell, opening, readBattle, reply } from './palpatineLines';

// (the dais in the pit, the hologram standing on its aperture, Vader kneeling facing it: the export's
// own anchors)
const MARK = ANCHORS.kneel_mark;
// Vader's kneel, on his own rig: his leading foot lands `forward` ahead of where he kneels (the hold's
// right toe, 0.71 m, with its cap), his trailing toe and his cape within `reach` behind and beside
export const KNEEL = Object.freeze({
  stand: 'vader_stand_idle', enter: 'vader_kneel_enter', hold: 'vader_kneel_hold', rise: 'vader_kneel_rise',
  enterSeconds: 1.63, riseSeconds: 1.53, reach: 0.65, forward: 0.78,
});
// He kneels set back from the export's mark along his facing (its 0.34 m to the dais's plinth is
// short of his stride): far enough that his leading foot stays off the plinth and its rail.
const FACE = [-Math.sin(MARK.yaw), -Math.cos(MARK.yaw)];
const SETBACK = Math.max(0, KNEEL.forward - (Math.hypot(MARK.at[0] - DAIS.at[0], MARK.at[2] - DAIS.at[1]) - DAIS.radius));
export const PALPATINE_PAD = Object.freeze({
  at: Object.freeze([DAIS.at[0], PIT.y, DAIS.at[1]]), mount: ANCHORS.emitter_mount[1], reach: 3.6, floor: PIT.y,
  stand: Object.freeze({ x: MARK.at[0] - FACE[0] * SETBACK, z: MARK.at[2] - FACE[1] * SETBACK, yaw: MARK.yaw }),
});
const AT = PALPATINE_PAD.at;
export const EMPEROR_CLIPS = Object.freeze({ idle: 'palpatine_holo_idle', speak: 'palpatine_holo_speak', command: 'palpatine_holo_command' });
export const CROSSFADE = 0.35;
// the hologram's own size: 3.4 m tall, standing `base` over the emitter's aperture (PALPATINE_PAD.mount)
export const HOLO = Object.freeze({ base: 0, height: 3.4 });
// (the chamber's landing to the figure's feet)
export const HOLO_FOOT = PALPATINE_PAD.mount + HOLO.base;
// how squarely the one walked must face the pad: within about 60° of it
export const FACING = 0.5;

export const CONNECT = KNEEL.enterSeconds;
export const CLOSE = KNEEL.riseSeconds;
export const BEAM_CLOSE = 0.8;
export const DIM = 0.35;
export const FLICKER = Object.freeze({ hz: 1.7, depth: 0.12 });
// (fine lines, 120 a metre of his height, each taking a little under a fifth of the light at its darkest)
export const SCAN = Object.freeze({ perMetre: 120, hz: 1.5, depth: 0.18 });

const choiceKeys = (who) => Object.freeze(BRANCHES[who].map(({ id, key, alt }) => Object.freeze({ id, key, alt })));
export const PALPATINE_KEYS = Object.freeze({
  choices: Object.freeze({ vader: choiceKeys('vader'), piett: choiceKeys('piett') }),
  view: 'C',
  end: 'Escape',
});
const SECONDS_PER_WORD = 0.32;
const LINE_PAUSE = 0.7;
const NOD = 0.6;

export function palpatineNear(room, x, z, yaw, figure = false) {
  // (no figure, no call: a beam with nobody in it is not a transmission)
  if (figure !== true || room !== 'holocomm' || ![x, z, yaw].every(Number.isFinite)) return null;
  // (from the pit's floor alone, before the dais: never from the landing or the stair)
  if (!inPit(x, z)) return null;
  const dx = AT[0] - x;
  const dz = AT[2] - z;
  const d = Math.hypot(dx, dz);
  if (d > PALPATINE_PAD.reach) return null;
  // stood on the pad itself: nowhere to face, and no call made from inside the beam
  if (d < 1e-6) return null;
  const facing = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d;
  return facing >= FACING ? 'palpatine' : null;
}

// ——— the transmission ———

const IDLE = Object.freeze({
  phase: 'idle', t: 0, who: 'vader', view: 'third', battle: null,
  exchange: [], said: 0, used: [], orders: {}, granted: false, leaving: false, turn: 0, still: false,
});

const withWeights = (s) => ({ ...s, weights: weightsOf(s) });
export const createTransmission = ({ still = false } = {}) => withWeights({ ...IDLE, still: still === true });
// what an answer grants, and nothing else: a refusal (false, null) is dropped, never kept as a lock
const grants = (orders) => Object.fromEntries(Object.entries(orders ?? {}).filter(([, v]) => v === true || (typeof v === 'string' && v)));

export const lineSeconds = (text) => LINE_PAUSE + String(text).split(/\s+/).filter(Boolean).length * SECONDS_PER_WORD;
const total = (exchange) => exchange.reduce((sum, l) => sum + lineSeconds(l.text), 0);
const said = (s) => s.phase === 'active' && s.said >= total(s.exchange);

export function beginTransmission(state, ctx = {}) {
  if (state?.phase && state.phase !== 'idle') return state;
  const who = ctx.who === 'piett' ? 'piett' : 'vader';
  const battle = readBattle(ctx);
  const still = typeof ctx.still === 'boolean' ? ctx.still : state?.still === true;
  return withWeights({
    ...IDLE, view: state?.view ?? 'third', phase: 'connecting', who, battle, still,
    exchange: opening(who, battle),
  });
}

// the choices still offered: each once a call, the end always
export function choicesOf(state) {
  if (state?.phase !== 'active' || state.leaving) return [];
  return BRANCHES[state.who].filter((c) => c.id === 'end' || !state.used.includes(c.id));
}

export function branchForKey(who, key) {
  const k = String(key ?? '');
  const id = k === 'Escape' ? 'Esc' : k;
  return BRANCHES[who === 'piett' ? 'piett' : 'vader'].find((c) => c.id === k || c.key === id.toUpperCase() || c.alt === id) ?? null;
}

export function chooseBranch(state, choiceOrKey, ctx) {
  if (state?.phase !== 'active' || state.leaving) return state;
  const c = branchForKey(state.who, choiceOrKey);
  if (!c || !choicesOf(state).includes(c)) return state;
  const battle = ctx ? readBattle({ ...ctx, priorCalls: ctx.priorCalls ?? state.battle.calls }) : state.battle;
  if (c.id === 'end') {
    return withWeights({ ...state, battle, exchange: farewell(state.who, battle), said: 0, granted: false, leaving: true, turn: state.turn + 1 });
  }
  const r = reply(state.who, c.id, battle);
  const given = grants(r.orders);
  return withWeights({
    ...state, battle, exchange: r.exchange, said: 0, used: [...state.used, c.id],
    orders: { ...state.orders, ...given }, granted: Object.keys(given).length > 0, turn: state.turn + 1,
  });
}

export function endTransmission(state) {
  if (state?.phase !== 'connecting' && state?.phase !== 'active') return state;
  // (closing from part-way up: the collapse, and his rise, start from where they stand)
  const from = state.phase === 'connecting' ? Math.max(0, CLOSE * (1 - state.t / CONNECT)) : 0;
  return withWeights({ ...state, phase: 'closing', t: from, leaving: true });
}

export function stepTransmission(state, dt) {
  if (!state || state.phase === 'idle') return state;
  const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.25)) : 0;
  let s = { ...state, t: state.t + step };
  if (s.phase === 'connecting' && s.t >= CONNECT) s = { ...s, phase: 'active', t: s.t - CONNECT, said: s.t - CONNECT };
  else if (s.phase === 'active') s = { ...s, said: s.said + step };
  if (s.phase === 'active' && s.leaving && said(s)) s = { ...s, phase: 'closing', t: 0 };
  if (s.phase === 'closing' && s.t >= CLOSE) {
    return withWeights({ ...IDLE, view: s.view, who: s.who, battle: s.battle, orders: s.orders, turn: s.turn, still: s.still });
  }
  return withWeights(s);
}

export const toggleView = (state) => withWeights({ ...state, view: state.view === 'first' ? 'third' : 'first' });

// the Emperor's clip under the line being said: speaking it, or commanding when this exchange grants
// an order; idle while Vader or Piett speaks, as the beam comes up and as it goes
export function emperorClipOf(state) {
  const line = speakingOf(state);
  if (!line || line.by !== 'emperor' || line.progress >= 1) return 'idle';
  return state.granted ? 'command' : 'speak';
}

// the line being said, and how far through it
export function speakingOf(state) {
  if (state?.phase !== 'active' || !state.exchange.length) return null;
  let at = state.said;
  for (let index = 0; index < state.exchange.length; index++) {
    const line = state.exchange[index];
    const len = lineSeconds(line.text);
    if (at < len || index === state.exchange.length - 1) {
      return { index, by: line.by, text: line.text, progress: Math.min(1, Math.max(0, at / len)), left: Math.max(0, len - at) };
    }
    at -= len;
  }
  return null;
}

// the one flicker: two slow sines multiplied, so nothing in it turns faster than their sum
// (1.1 + 0.6 = FLICKER.hz) and it never falls below 1 − FLICKER.depth; steady when still
const F1 = 1.1;
const F2 = FLICKER.hz - F1;
export function flickerOf(t, still = false) {
  if (still || !Number.isFinite(t)) return 1;
  const m = 0.5 + 0.5 * Math.sin(2 * Math.PI * F1 * t) * Math.cos(2 * Math.PI * F2 * t + 1.7);
  return 1 - FLICKER.depth * m;
}
// the Emperor's own scanline bursts while he is up: a short tear every 7.3 s
const burst = (t) => {
  const m = ((t % 7.3) + 7.3) % 7.3;
  return m < 0.14 ? Math.sin((m / 0.14) * Math.PI) * 0.6 : 0;
};
// lands a little past full and settles (a back-out ease, held to 1 at its end)
const landing = (u) => {
  const c = 1.2;
  const v = u - 1;
  return u >= 1 ? 1 : 1 + (c + 1) * v * v * v + c * v * v;
};

export function weightsOf(state) {
  const s = state ?? IDLE;
  const vader = s.who !== 'piett';
  const w = {
    beamAlpha: 0, holoScaleY: 0, interference: 0, lightDim: 1, kneelProgress: 0, attention: 0,
    speechProgress: 0, nodWeight: 0, gestureWeight: 0, flicker: 1, jitter: 0, scanRate: 0, framing: 0,
  };
  const still = s.still === true;
  if (s.phase === 'connecting') {
    const u = Math.min(1, s.t / CONNECT);
    const up = smoothstep(0, 0.45, u);
    w.beamAlpha = up;
    w.holoScaleY = Math.max(0, landing(smoothstep(0.25, 1, u)));
    w.interference = 1 - smoothstep(0.3, 1, u);
    w.lightDim = lerp(1, DIM, smoothstep(0, 1, u));
    w.kneelProgress = vader ? smoothstep(0, 1, u) : 0;
    w.attention = vader ? 0 : smoothstep(0, 0.5, u);
    w.framing = smoothstep(0, 1, u);
  } else if (s.phase === 'active') {
    w.beamAlpha = 1;
    w.holoScaleY = 1;
    w.interference = 0.05 + (still ? 0 : burst(s.said));
    w.lightDim = DIM;
    w.kneelProgress = vader ? 1 : 0;
    w.attention = vader ? 0 : 1;
    w.framing = 1;
    const len = total(s.exchange);
    w.speechProgress = len > 0 ? Math.min(1, s.said / len) : 1;
    const line = speakingOf(s);
    if (line && line.by === 'emperor' && line.progress < 1) {
      w.gestureWeight = 0.8 * Math.sin(Math.PI * line.progress);
      if (line.left < NOD) w.nodWeight = Math.sin(Math.PI * (1 - line.left / NOD));
    }
  } else if (s.phase === 'closing') {
    // (the beam is gone in its first BEAM_CLOSE; he rises over the whole of it)
    const u = Math.min(1, s.t / BEAM_CLOSE);
    const r = Math.min(1, s.t / CLOSE);
    w.beamAlpha = 1 - smoothstep(0.2, 1, u);
    w.holoScaleY = 1 - smoothstep(0, 0.75, u);
    w.interference = smoothstep(0, 0.4, u) * (1 - smoothstep(0.75, 1, u));
    w.lightDim = lerp(DIM, 1, smoothstep(0.3, 1, u));
    w.kneelProgress = vader ? 1 - smoothstep(0, 1, r) : 0;
    w.attention = vader ? 0 : 1 - smoothstep(0.5, 1, r);
    w.framing = 1;
    w.speechProgress = 1;
  }
  if (s.phase !== 'idle') {
    w.flicker = flickerOf(s.phase === 'active' ? s.said : s.t, still);
    w.jitter = still ? 0 : w.interference;
    w.scanRate = still ? 0 : SCAN.hz;
  }
  return w;
}

// ——— the camera ———

const KNEEL_EYE = 1.18;
const HOLO_FACE = HOLO_FOOT + HOLO.height * 0.93;
const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
// the export's two cameras and where each looks across the dais
const WIDE = Object.freeze({ at: ANCHORS.cam_wide.at, aim: Object.freeze(aimOf(ANCHORS.cam_wide)) });
const CLOSE_IN = Object.freeze({ at: ANCHORS.cam_kneel.at, aim: Object.freeze(aimOf(ANCHORS.cam_kneel)) });

export function cameraPoseFor(state, who = state?.who) {
  const { stand, floor } = PALPATINE_PAD;
  const face = [AT[0], HOLO_FACE, AT[2]];
  if (who === 'piett') {
    return { mode: 'attention', position: [stand.x, floor + PEOPLE.piett.eye, stand.z], target: face, fov: 50 };
  }
  const w = weightsOf(state);
  if (state?.view === 'first') {
    const k = w.kneelProgress;
    const fx = -Math.sin(stand.yaw);
    const fz = -Math.cos(stand.yaw);
    const standing = [stand.x, floor + PEOPLE.vader.eye, stand.z];
    const kneeling = [stand.x + fx * 0.12, floor + KNEEL_EYE, stand.z + fz * 0.12];
    const target = mix3([AT[0], floor + PEOPLE.vader.eye, AT[2]], face, k);
    return { mode: 'first-person-kneel', position: mix3(standing, kneeling, k), target, fov: 50 };
  }
  // the chamber's wide view from the landing, eased down to its low one behind his shoulder as he kneels
  const k = w.framing;
  return { mode: 'third-person-kneel', position: mix3(WIDE.at, CLOSE_IN.at, k), target: mix3(WIDE.aim, CLOSE_IN.aim, k), fov: lerp(56, 44, k) };
}

// ——— the living cast ———

export const EMPEROR_ID = 'emperor-holocomm';
const EMPEROR = Object.freeze({ seed: 'emperor', people: 'human', role: 'emperor', power: 10, authored: true });

export function recordCall(ledger, state) {
  if (!ledger?.notice) return null;
  const data = { who: state?.who === 'piett' ? 'piett' : 'vader', phase: state?.battle?.phase ?? 'calm', used: (state?.used ?? []).length };
  return ledger.notice(EMPEROR_ID, EMPEROR, { type: 'met', place: 'destroyer-holocomm', data, by: 'you' });
}

export function readCallCount(ledger) {
  const r = ledger?.get?.(EMPEROR_ID);
  return r?.tally?.met ?? 0;
}

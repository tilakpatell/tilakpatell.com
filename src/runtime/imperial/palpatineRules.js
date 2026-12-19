// The Emperor's holocomm on the Destroyer's bridge, as rules: where its pad
// stands, when the one walked may use it, how a transmission plays from the
// beam's first flicker to its collapse, what each frame's figures and lights
// are weighted at (how far, and how fast anything in it flickers), and where
// the camera stands for it. Pure; the drawing is ./palpatineHolo.js and the
// words ./palpatineLines.js.
//
//   PALPATINE_PAD: { at: [x, y, z], radius, reach, stand: { x, z, yaw } }   plain data, the bridge's own
//     metres (stand: where the one walked kneels or stands to it; yaw the camera's, facing the pad).
//     The emitter's metalwork is architecture: bridgeArch.js (sd-bridge) builds it round and dressed
//     by the room's scan, and holds these same numbers; Wave 2 reads them from there, and until then
//     palpatineRules.test.js names them in both
//   KNEEL: { clip, settled, reach }   Vader's kneel, a recorded clip (lib/three/clipLibrary.js's
//     'kneel.fix', UAL's Fixing_Kneeling): its first `settled` seconds take him from standing to
//     settled on one knee; `reach` the metres round the stand his kneel covers (his trailing toe)
//   kneelClipTime(kneelProgress) → seconds into KNEEL.clip   (rising plays the same seconds back)
//   palpatineNear(room, x, z, yaw, figure) → 'palpatine' | null   on the bridge, within reach, facing
//     it, and only with the Emperor's figure there to answer (figure: true once it has loaded)
//   PALPATINE_KEYS: { choices: { vader, piett } → [{ id, key, alt }], view, end }   the keys a call
//     reads, as data: nothing here or in the drawing binds a key (the tour's one key table does)
//   CONNECT, CLOSE: seconds the beam takes to come up and to collapse;  DIM: the share of the bridge's
//     lamps' light while on, laid over whatever the lamps stand at (dimLamps)
//   dimLamps(lamp, share) → lamp × share   shipState.js's lampOf ({ white, red }) multiplied, never
//     replaced, so red alert's pulse carries on under the call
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
//     grants ({ broadside: true }, { launch: true }, a stance): a refusal is words, never a lock,
//     and nothing a call says takes away what the visitor may do
//   endTransmission(state) → state   closes at once (Esc held, walked away, the room left)
//   stepTransmission(state, dt) → state   time on; the phases turn and `weights` is read again
//   toggleView(state) → state   C: Vader's kneel seen from over his shoulder or through his eyes
//   weightsOf(state) → { beamAlpha, holoScaleY, interference, lightDim, kneelProgress, attention,
//     speechProgress, nodWeight, gestureWeight, flicker, jitter, scanRate }   each 0 … 1 (holoScaleY
//     overshoots to about 1.06 as it lands; scanRate is SCAN.hz, or 0 when still)
//   speakingOf(state) → { index, by, text, progress } | null   the line being said
//   cameraPoseFor(state, who) → { mode, position: [x, y, z], target: [x, y, z], fov }
//   recordCall(ledger, state), readCallCount(ledger)   the living cast's ledger (src/lib/npc/ledger.js)
//     remembers each call as a meeting with the Emperor

import { smoothstep, lerp } from '../../lib/noise';
import { PEOPLE } from './shipPlan';
import { BRANCHES, farewell, opening, readBattle, reply } from './palpatineLines';

const AT = [-3.4, 0, -5.3];
// (on the deck, forward of the port crew pit: its lip runs (−3.9, −3.5) to (−1.2, −4.8), bridge.js;
// the stand is 1.05 m from it and 1.35 m from Piett's post at the glass, (−1.6, −6.9), so the whole
// kneel, KNEEL.reach round it, stays on the plate with the rail's margin to spare)
const STAND = { x: -1.95, z: -5.6 };
// (the camera looks along (−sin yaw, −cos yaw): this turn points it from the stand to the pad)
const STAND_YAW = Math.atan2(-(AT[0] - STAND.x), -(AT[2] - STAND.z));
export const PALPATINE_PAD = Object.freeze({
  at: Object.freeze(AT),
  radius: 0.85,
  reach: 2.15,
  stand: Object.freeze({ ...STAND, yaw: STAND_YAW }),
});
export const KNEEL = Object.freeze({ clip: 'kneel.fix', settled: 0.85, reach: 0.65 });
export const kneelClipTime = (k) => Math.min(1, Math.max(0, Number.isFinite(k) ? k : 0)) * KNEEL.settled;
// the hologram's own size: 3.0 m tall, standing from just over the lens
export const HOLO = Object.freeze({ base: 0.28, height: 3.0 });
// how squarely the one walked must face the pad: within about 60° of it
export const FACING = 0.5;

export const CONNECT = 1.1;
export const CLOSE = 0.8;
export const DIM = 0.35;
export const dimLamps = (lamp, share) => ({ white: (lamp?.white ?? 1) * share, red: (lamp?.red ?? 0) * share });
export const FLICKER = Object.freeze({ hz: 1.7, depth: 0.12 });
export const SCAN = Object.freeze({ perMetre: 22, hz: 1.5, depth: 0.32 });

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
  if (figure !== true || room !== 'bridge' || ![x, z, yaw].every(Number.isFinite)) return null;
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
  exchange: [], said: 0, used: [], orders: {}, leaving: false, turn: 0, still: false,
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
    return withWeights({ ...state, battle, exchange: farewell(state.who, battle), said: 0, leaving: true, turn: state.turn + 1 });
  }
  const r = reply(state.who, c.id, battle);
  return withWeights({
    ...state, battle, exchange: r.exchange, said: 0, used: [...state.used, c.id],
    orders: { ...state.orders, ...grants(r.orders) }, turn: state.turn + 1,
  });
}

export function endTransmission(state) {
  if (state?.phase !== 'connecting' && state?.phase !== 'active') return state;
  // (closing from part-way up: the collapse starts from where the beam stands)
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
    speechProgress: 0, nodWeight: 0, gestureWeight: 0, flicker: 1, jitter: 0, scanRate: 0,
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
  } else if (s.phase === 'active') {
    w.beamAlpha = 1;
    w.holoScaleY = 1;
    w.interference = 0.05 + (still ? 0 : burst(s.said));
    w.lightDim = DIM;
    w.kneelProgress = vader ? 1 : 0;
    w.attention = vader ? 0 : 1;
    const len = total(s.exchange);
    w.speechProgress = len > 0 ? Math.min(1, s.said / len) : 1;
    const line = speakingOf(s);
    if (line && line.by === 'emperor' && line.progress < 1) {
      w.gestureWeight = 0.8 * Math.sin(Math.PI * line.progress);
      if (line.left < NOD) w.nodWeight = Math.sin(Math.PI * (1 - line.left / NOD));
    }
  } else if (s.phase === 'closing') {
    const u = Math.min(1, s.t / CLOSE);
    w.beamAlpha = 1 - smoothstep(0.2, 1, u);
    w.holoScaleY = 1 - smoothstep(0, 0.75, u);
    w.interference = smoothstep(0, 0.4, u) * (1 - smoothstep(0.75, 1, u));
    w.lightDim = lerp(DIM, 1, smoothstep(0.3, 1, u));
    w.kneelProgress = vader ? 1 - smoothstep(0.25, 1, u) : 0;
    w.attention = vader ? 0 : 1 - smoothstep(0.5, 1, u);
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
const HOLO_FACE = HOLO.base + HOLO.height * 0.9;
const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

export function cameraPoseFor(state, who = state?.who) {
  const { stand } = PALPATINE_PAD;
  const fx = -Math.sin(stand.yaw);
  const fz = -Math.cos(stand.yaw);
  // (right of the facing: the forward turned a quarter clockwise seen from above)
  const rx = -fz;
  const rz = fx;
  const face = [AT[0], HOLO_FACE, AT[2]];
  if (who === 'piett') {
    const eye = PEOPLE.piett.eye;
    return { mode: 'attention', position: [stand.x, eye, stand.z], target: face, fov: 50 };
  }
  const k = weightsOf(state).kneelProgress;
  const standing = [stand.x, PEOPLE.vader.eye, stand.z];
  const kneeling = [stand.x + fx * 0.12, KNEEL_EYE, stand.z + fz * 0.12];
  if (state?.view === 'first') {
    const target = mix3([AT[0], PEOPLE.vader.eye, AT[2]], face, k);
    return { mode: 'first-person-kneel', position: mix3(standing, kneeling, k), target, fov: 50 };
  }
  // over his right shoulder, a pace and a half behind, the Emperor towering in frame
  const shoulder = [stand.x - fx * 1.65 + rx * 0.62, 1.72, stand.z - fz * 1.65 + rz * 0.62];
  const target = [AT[0] - rx * 0.25, lerp(PEOPLE.vader.eye, HOLO.base + HOLO.height * 0.62, k), AT[2] - rz * 0.25];
  return { mode: 'third-person-kneel', position: mix3(standing, shoulder, k), target, fov: lerp(50, 42, k) };
}

// ——— the living cast ———

export const EMPEROR_ID = 'emperor-holocomm';
const EMPEROR = Object.freeze({ seed: 'emperor', people: 'human', role: 'emperor', power: 10, authored: true });

export function recordCall(ledger, state) {
  if (!ledger?.notice) return null;
  const data = { who: state?.who === 'piett' ? 'piett' : 'vader', phase: state?.battle?.phase ?? 'calm', used: (state?.used ?? []).length };
  return ledger.notice(EMPEROR_ID, EMPEROR, { type: 'met', place: 'destroyer-bridge', data, by: 'you' });
}

export function readCallCount(ledger) {
  const r = ledger?.get?.(EMPEROR_ID);
  return r?.tally?.met ?? 0;
}

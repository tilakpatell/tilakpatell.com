// The Emperor's holocomm on the Destroyer's bridge, as rules: where its pad
// stands, when the one walked may use it, how a transmission plays from the
// beam's first flicker to its collapse, what each frame's figures and lights
// are weighted at, and where the camera stands for it. Pure; the drawing is
// ./palpatineHolo.js and the words ./palpatineLines.js.
//
//   PALPATINE_PAD: { at: [x, y, z], radius, reach, stand: { x, z, yaw } }   the bridge's own metres
//     (stand: where the one walked kneels or stands to it; yaw the camera's, facing the pad)
//   palpatineNear(room, x, z, yaw) → 'palpatine' | null   on the bridge, within reach, facing it
//   CONNECT, CLOSE: seconds the beam takes to come up and to collapse;  DIM: the bridge's lamps' share while on
//   createTransmission() → state (idle)
//   beginTransmission(state, ctx) → state   ctx: { who, foesRemaining, capitalsRemaining, battlePhase,
//     shieldsPct, playerKills, priorCalls } (./palpatineLines.js's readBattle); idle → connecting
//   chooseBranch(state, choiceOrKey, ctx?) → state   one of the offered choices by id or key
//     ('report' | 'G' | '1' …), each once a call; 'end' says goodbye and closes once it is said;
//     a ctx given reads the battle afresh first
//   endTransmission(state) → state   closes at once (Esc held, walked away, the room left)
//   stepTransmission(state, dt) → state   time on; the phases turn and `weights` is read again
//   toggleView(state) → state   C: Vader's kneel seen from over his shoulder or through his eyes
//   weightsOf(state) → { beamAlpha, holoScaleY, interference, lightDim, kneelProgress, attention,
//     speechProgress, nodWeight, gestureWeight }   each 0 … 1 (holoScaleY overshoots to about 1.06 as it lands)
//   speakingOf(state) → { index, by, text, progress } | null   the line being said
//   cameraPoseFor(state, who) → { mode, position: [x, y, z], target: [x, y, z], fov }
//   recordCall(ledger, state), readCallCount(ledger)   the living cast's ledger (src/lib/npc/ledger.js)
//     remembers each call as a meeting with the Emperor

import { smoothstep, lerp } from '../../lib/noise';
import { PEOPLE } from './shipPlan';
import { BRANCHES, farewell, opening, readBattle, reply } from './palpatineLines';

const AT = [-3.4, 0, -5.3];
const STAND = { x: -2.35, z: -4.45 };
// (the camera looks along (−sin yaw, −cos yaw): this turn points it from the stand to the pad)
const STAND_YAW = Math.atan2(-(AT[0] - STAND.x), -(AT[2] - STAND.z));
export const PALPATINE_PAD = Object.freeze({
  at: Object.freeze(AT),
  radius: 0.85,
  reach: 2.15,
  stand: Object.freeze({ ...STAND, yaw: STAND_YAW }),
});
// the hologram's own size: 3.0 m tall, standing from just over the lens
export const HOLO = Object.freeze({ base: 0.28, height: 3.0 });
// how squarely the one walked must face the pad: within about 60° of it
export const FACING = 0.5;

export const CONNECT = 1.1;
export const CLOSE = 0.8;
export const DIM = 0.35;
const SECONDS_PER_WORD = 0.32;
const LINE_PAUSE = 0.7;
const NOD = 0.6;

export function palpatineNear(room, x, z, yaw) {
  if (room !== 'bridge' || ![x, z, yaw].every(Number.isFinite)) return null;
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
  exchange: [], said: 0, used: [], orders: {}, leaving: false, turn: 0,
});

const withWeights = (s) => ({ ...s, weights: weightsOf(s) });
export const createTransmission = () => withWeights({ ...IDLE });

export const lineSeconds = (text) => LINE_PAUSE + String(text).split(/\s+/).filter(Boolean).length * SECONDS_PER_WORD;
const total = (exchange) => exchange.reduce((sum, l) => sum + lineSeconds(l.text), 0);
const said = (s) => s.phase === 'active' && s.said >= total(s.exchange);

export function beginTransmission(state, ctx = {}) {
  if (state?.phase && state.phase !== 'idle') return state;
  const who = ctx.who === 'piett' ? 'piett' : 'vader';
  const battle = readBattle(ctx);
  return withWeights({
    ...IDLE, view: state?.view ?? 'third', phase: 'connecting', who, battle,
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
    orders: { ...state.orders, ...r.orders }, turn: state.turn + 1,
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
    return withWeights({ ...IDLE, view: s.view, who: s.who, battle: s.battle, orders: s.orders, turn: s.turn });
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

// a deterministic flicker, 0 … 1: three sines that never fall into step
const flicker = (t) => 0.5 + 0.5 * Math.sin(t * 37.1) * Math.sin(t * 11.3 + 1.7) * Math.cos(t * 5.9);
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
    speechProgress: 0, nodWeight: 0, gestureWeight: 0,
  };
  if (s.phase === 'connecting') {
    const u = Math.min(1, s.t / CONNECT);
    const up = smoothstep(0, 0.45, u);
    w.beamAlpha = up * (u < 0.6 ? 0.6 + 0.4 * flicker(s.t) : 1);
    w.holoScaleY = Math.max(0, landing(smoothstep(0.25, 1, u)));
    w.interference = 1 - smoothstep(0.3, 1, u);
    w.lightDim = lerp(1, DIM, smoothstep(0, 1, u));
    w.kneelProgress = vader ? smoothstep(0, 1, u) : 0;
    w.attention = vader ? 0 : smoothstep(0, 0.5, u);
  } else if (s.phase === 'active') {
    w.beamAlpha = 1;
    w.holoScaleY = 1;
    w.interference = 0.05 + burst(s.said);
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

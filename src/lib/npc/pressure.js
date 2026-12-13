// When a shot may land: the hit budget every shooter after one target
// shares (the living cast's design, “How hard”; Game AI Pro 3, ch. 33).
// Written by lane B for the ship's fight, in lane A's folder, for lane A to
// adopt; pure, no three.js, no storage, the clock handed in.
//
// The scatter it replaces was the one accuracy rule that mattered, and it
// did not care what you did: turning hard took no hits off, sitting still
// added none. Here everyone may fire, but a shot only lands when the
// budget says so: a shooter holding a token, and the target's own wait run
// out. The wait is `base` (the one number difficulty turns) times what you
// are doing: flying straight (turning under `straightAt`) for `straightFor`
// seconds halves it (sitting
// still is punished), jinking (a turn broken or reversed, which a lead can't
// allow for) or boosting doubles it (flying well is rewarded), close in
// halves it. A fresh target waits `settle` first, so a
// first burst still misses. Tokens: only `tokens` shooters land hits at
// once, and a token held by one that has not fired for `hold` seconds goes
// to whoever fires next, so one shooter is always live and a rush is never
// free (The Last of Us's opportunistic shooter). A shot the budget refuses
// is a miss aimed where it will be seen going by; that is the caller's.
// The wait's bounds and the spacing of hits are proved in
// proofs/Proofs/Pressure.lean.
//
//   waitOf({ straight, weaving, close }, o = PRESSURE) → seconds
//   createPressure(opts) → {
//     observe(dt, vel, fast)  a frame of the target: its velocity [x, y, z], whether it's boosting
//     fresh()                 a target found afresh (a new pack): its aim settles again
//     may(id, dist, k = 1) → bool  may this shooter's shot, fired now from `dist` away, land? (spends the
//                             wait, `k` times it: a better shot waits less)
//     drop(id)                a shooter gone (down, fled): its token freed
//     holders() → [id]        who holds a token
//     tune(opts)              new numbers (difficulty's base, tokens, settle), kept from here on
//     now, state              its clock; { straight, weaving, since } (since: seconds flown straight)
//   }

export const PRESSURE = {
  base: 1, // seconds between hits that may land (difficulty's)
  settle: 2.5, // seconds a fresh target waits before anything lands (difficulty's: how fast aim settles)
  tokens: 3, // shooters whose shots may land at once (difficulty's)
  hold: 2, // seconds a token stays with a shooter that hasn't fired
  straightFor: 1.5, // seconds of flying straight before it counts
  straight: 0.5, // the wait, flying straight
  weave: 2, // the wait, jinking or boosting
  jinkAt: 1.6, // radians a second the turn itself swings by (a break, a reversal): past this, a jink
  steady: 0.35, // seconds over which a turn counts as steady (a lead allows for a steady turn)
  straightAt: 0.15, // radians a second the way you're going swings under: straight (between, a turn: neither)
  jinkFor: 1, // seconds a jink counts after the swing (the next shot is aimed where you were going)
  close: 0.5, // the wait, close in
  near: 8, // map units: close in
  min: 0.12, // the wait is never shorter
  max: 8, // nor longer
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function waitOf({ straight = false, weaving = false, close = false } = {}, o = PRESSURE) {
  const base = Number.isFinite(o.base) ? Math.max(0, o.base) : o.max;
  const w = base * (straight ? o.straight : 1) * (weaving ? o.weave : 1) * (close ? o.close : 1);
  return clamp(w, o.min, o.max);
}

export function createPressure(opts = {}) {
  const o = { ...PRESSURE, ...opts };
  let now = 0;
  let next = o.settle;
  let since = 0; // seconds flown straight
  let weaving = false;
  let jinked = -Infinity; // (when it last swung hard, or boosted)
  const dir = [0, 0, 0];
  const turn = [0, 0, 0]; // (the steady turn, radians a second about its axis)
  let seen = false; // (a direction to compare against)
  const held = new Map(); // id → when it last fired with its token
  const state = { straight: false, weaving: false, since: 0 };

  return {
    get now() {
      return now;
    },
    get state() {
      state.straight = since >= o.straightFor;
      state.weaving = weaving;
      state.since = since;
      return state;
    },
    observe(dt, vel, fast = false) {
      if (!(dt > 0) || !Number.isFinite(dt)) return;
      now += dt;
      const l = Math.hypot(vel[0], vel[1], vel[2]);
      let rate = 0;
      let swing = 0;
      if (l > 1e-6) {
        const x = vel[0] / l;
        const y = vel[1] / l;
        const z = vel[2] / l;
        if (seen) {
          // the turn: the way you're going swung through this frame (its axis and rate), against the
          // steady turn of the last moment; a lead allows for a steady turn, not for a change in it
          const wx = (dir[1] * z - dir[2] * y) / dt;
          const wy = (dir[2] * x - dir[0] * z) / dt;
          const wz = (dir[0] * y - dir[1] * x) / dt;
          rate = Math.hypot(wx, wy, wz);
          swing = Math.hypot(wx - turn[0], wy - turn[1], wz - turn[2]);
          const k = Math.min(1, dt / o.steady);
          turn[0] += (wx - turn[0]) * k;
          turn[1] += (wy - turn[1]) * k;
          turn[2] += (wz - turn[2]) * k;
        }
        dir[0] = x;
        dir[1] = y;
        dir[2] = z;
        seen = true;
      }
      if (fast || swing > o.jinkAt) jinked = now;
      weaving = now - jinked <= o.jinkFor;
      since = weaving || rate > o.straightAt ? 0 : since + dt;
    },
    fresh() {
      next = Math.max(next, now + o.settle);
    },
    may(id, dist, k = 1) {
      // the token: kept, or a free one, or one held idle past `hold`
      if (!held.has(id)) {
        if (held.size >= o.tokens) {
          let idle = null;
          for (const [k, t] of held) if (now - t > o.hold && (idle === null || t < held.get(idle))) idle = k;
          if (idle === null) return false;
          held.delete(idle);
        }
      }
      held.set(id, now);
      if (now < next) return false;
      next = now + clamp(waitOf({ straight: since >= o.straightFor, weaving, close: dist < o.near }, o) * (k > 0 ? k : 1), o.min, o.max);
      return true;
    },
    drop(id) {
      held.delete(id);
    },
    holders() {
      return [...held.keys()];
    },
    tune(next = {}) {
      for (const k of Object.keys(next)) if (k in PRESSURE && Number.isFinite(next[k])) o[k] = next[k];
    },
  };
}

// Shared pure, deterministic blade-on-blade lightsaber clash engine.
// Used by BOTH Vader's Training Room (sevenFormsFight.js) and site-wide
// open-world planetary surfaces (saber2017.js / galaxy/surface/), and
// exported cleanly via createOpenWorldSaberAdapter() for any other surface.
//
// Zero Three.js or DOM imports: pure numbers in, pure numbers out.
//
//   ARC_NAMES                ['left', 'right', 'overhead', 'thrust', 'low']
//   CLASH_TUNING             parry, chain, directional block, bind & deflect constants
//   arcOfMove(moveIdOrClip)  → { arc, sign }   geometric cut plane of a strike
//   evaluateBladeParry(opt)  → { kind, perfect, glancing, chain, postureShock, staminaGain,
//                                drainScale, riposteWindow, deflectImpulse }
//   shouldTriggerBind(opt)   → bool
//   createBind(opt)          → bind state object
//   stepBind(bind, opt)      → { bind, broken, winner, loser, draw }
//   evaluateBoltDeflect(opt) → { perfect, speedMult, costMult, deflectAngle }
//   createOpenWorldSaberAdapter(opt) → reusable stateful adapter for open-world surfaces

export const ARC_NAMES = Object.freeze(['left', 'right', 'overhead', 'thrust', 'low']);

export const CLASH_TUNING = Object.freeze({
  perfectWindow: 0.14,
  dirPerfectBonus: 0.03,
  standardWindow: 0.22,
  parryRearm: 0.45,
  dirBlockReduction: 0.35, // matching guard side cuts posture drain by 35%
  dirMismatchPenalty: 0.15, // wrong guard side adds 15% posture drain
  perfectPostureShock: 38,
  standardPostureShock: 28,
  perfectStaminaGain: 18,
  standardStaminaGain: 12,
  perfectRiposteSecs: 1.5,
  standardRiposteSecs: 1.25,
  maxChainBonus: 4,
  bindHeavyPower: 1.25,
  bindDuration: 2.8,
  bindCooldown: 4.0,
  bindDistance: 1.15,
  bindTapPush: 0.24,
  bindMightRate: 0.18,
  bindWinPostureShock: 40,
  bindWinStagger: 1.35,
  boltPerfectWindow: 0.16,
  boltPerfectSpeed: 1.5,
});

// Classify any Seven Forms move id OR BF2017/walrus clip name into a directional cut plane.
export function arcOfMove(moveIdOrClip = '') {
  const s = String(moveIdOrClip || '').toLowerCase();
  if (!s) return { arc: 'right', sign: 1 };
  if (/thrust|stab|lunge|^th\d*$/.test(s)) return { arc: 'thrust', sign: 0 };
  if (/overhead|down|slam|crush|smash|jump|air|^oh$|^hh$|^ja$|^sj$|^ax$|^attack$/.test(s)) {
    return { arc: 'overhead', sign: 0 };
  }
  if (/upward|upper|low|sweep|rising|^up$|^gs$/.test(s)) return { arc: 'low', sign: 1 };
  if (/left|ls\d|w1b|w2b|dc2|tc2|wc2|rp2|db/.test(s)) return { arc: 'left', sign: -1 };
  if (/right|rs|w1a|w2a|dc1|tc1|wc1|rp1|cs|spin|sp/.test(s)) return { arc: 'right', sign: 1 };
  // deterministic tie-break for combo finishers (3rd cuts sweep left across)
  if (/3$|c$/.test(s)) return { arc: 'left', sign: -1 };
  return { arc: 'right', sign: 1 };
}

// Compute the nearest geometric guard side for a fighter facing an incoming arc.
// Directional blocks reward reading left vs right vs overhead vs thrust vs low.
export function guardMatchesArc(guardSide, incomingArc) {
  if (!guardSide || !incomingArc) return false;
  if (guardSide === incomingArc) return true;
  if (guardSide === 'center' && (incomingArc === 'overhead' || incomingArc === 'thrust')) return true;
  return false;
}

// Evaluate a blade meeting a raised guard. Pure and side-effect free.
export function evaluateBladeParry({
  raisedFor = 0,
  parryWindow = CLASH_TUNING.standardWindow,
  perfectWindow = CLASH_TUNING.perfectWindow,
  parryOpen = true,
  incomingArc = 'right',
  guardSide = null,
  chain = 0,
} = {}) {
  const matched = guardMatchesArc(guardSide, incomingArc);
  const effPerfect = Math.min(parryWindow, perfectWindow + (matched ? CLASH_TUNING.dirPerfectBonus : 0));
  const safeRaised = Number.isFinite(raisedFor) ? Math.max(0, raisedFor) : Infinity;

  if (parryOpen && safeRaised <= parryWindow) {
    const perfect = safeRaised <= effPerfect;
    const nextChain = Math.max(1, (Number.isFinite(chain) ? chain : 0) + 1);
    const chainBonus = Math.min(nextChain - 1, CLASH_TUNING.maxChainBonus);
    return {
      kind: 'parry',
      perfect,
      glancing: false,
      matched,
      chain: nextChain,
      postureShock: (perfect ? CLASH_TUNING.perfectPostureShock : CLASH_TUNING.standardPostureShock) + chainBonus * 3,
      staminaGain: (perfect ? CLASH_TUNING.perfectStaminaGain : CLASH_TUNING.standardStaminaGain) + chainBonus * 2,
      drainScale: 0,
      riposteWindow: perfect ? CLASH_TUNING.perfectRiposteSecs : CLASH_TUNING.standardRiposteSecs,
      deflectImpulse: (perfect ? 1.35 : 1.0) + chainBonus * 0.06,
    };
  }

  // Standard held block: directional read lowers posture drain, wrong side pays a slight penalty.
  const drainScale = matched
    ? 1 - CLASH_TUNING.dirBlockReduction
    : guardSide && incomingArc
      ? 1 + CLASH_TUNING.dirMismatchPenalty
      : 1;
  return {
    kind: 'block',
    perfect: false,
    glancing: matched,
    matched,
    chain: 0,
    postureShock: 0,
    staminaGain: 0,
    drainScale,
    riposteWindow: 0,
    deflectImpulse: matched ? 0.65 : 0.45,
  };
}

// Decide whether a blade-on-blade contact escalates into a Saber Lock (Blade Bind).
export function shouldTriggerBind({
  powerA = 0,
  powerB = 0,
  bothAttacking = false,
  riposteParried = false,
  chain = 0,
  cooldown = 0,
  activeBind = false,
} = {}) {
  if (activeBind || cooldown > 0) return false;
  if (bothAttacking && powerA >= CLASH_TUNING.bindHeavyPower && powerB >= CLASH_TUNING.bindHeavyPower) {
    return true;
  }
  if (riposteParried && chain >= 2) return true;
  return false;
}

export function createBind({
  a = 0,
  b = 1,
  at = [0, 0],
  duration = CLASH_TUNING.bindDuration,
  initialPressure = 0,
} = {}) {
  return {
    active: true,
    a,
    b,
    at: [Number(at[0]) || 0, Number(at[1]) || 0],
    duration: Math.max(0.6, duration),
    elapsed: 0,
    pressure: Math.max(-0.9, Math.min(0.9, initialPressure)), // +1 favours `a`, -1 favours `b`
    intensity: 0.72,
    sparksRate: 1.0,
    winner: null,
  };
}

// Advance an active Saber Lock tug-of-war by `dt` seconds.
// Returns `{ bind, broken, winner, loser, draw }`.
export function stepBind(
  bind,
  { pushA = 0, pushB = 0, mightA = 1, mightB = 1, dt = 1 / 60 } = {},
) {
  if (!bind || !bind.active) {
    return { bind: null, broken: false, winner: null, loser: null, draw: false };
  }
  const stepDt = Math.max(0, dt);
  const tapDelta = (Number(pushA) - Number(pushB)) * CLASH_TUNING.bindTapPush;
  const mightDelta = (Number(mightA) - Number(mightB)) * CLASH_TUNING.bindMightRate * stepDt;
  // Tiny elastic pull back toward 0 when neither fighter pushes so locks stay tense.
  const drift = -bind.pressure * 0.14 * stepDt;
  const pressure = Math.max(-1, Math.min(1, bind.pressure + tapDelta + mightDelta + drift));
  const elapsed = bind.elapsed + stepDt;
  const tension = elapsed / bind.duration;
  const intensity = Math.min(1.5, 0.72 + Math.abs(pressure) * 0.55 + tension * 0.35);
  const sparksRate = 0.85 + Math.abs(pressure) * 0.9 + tension * 0.5;

  const next = { ...bind, pressure, elapsed, intensity, sparksRate };
  if (Math.abs(pressure) >= 1) {
    const winA = pressure > 0;
    next.active = false;
    next.winner = winA ? 'a' : 'b';
    return {
      bind: next,
      broken: true,
      winner: winA ? bind.a : bind.b,
      loser: winA ? bind.b : bind.a,
      draw: false,
    };
  }
  if (elapsed >= bind.duration) {
    if (Math.abs(pressure) >= 0.25) {
      const winA = pressure > 0;
      next.active = false;
      next.winner = winA ? 'a' : 'b';
      return {
        bind: next,
        broken: true,
        winner: winA ? bind.a : bind.b,
        loser: winA ? bind.b : bind.a,
        draw: false,
      };
    }
    next.active = false;
    next.winner = 'draw';
    return { bind: next, broken: true, winner: null, loser: null, draw: true };
  }
  return { bind: next, broken: false, winner: null, loser: null, draw: false };
}

// Evaluate a blaster bolt hitting a lightsaber guard.
export function evaluateBoltDeflect(raisedFor = Infinity, perfectWindow = CLASH_TUNING.boltPerfectWindow) {
  const safe = Number.isFinite(raisedFor) ? Math.max(0, raisedFor) : Infinity;
  const perfect = safe <= perfectWindow;
  return {
    perfect,
    speedMult: perfect ? CLASH_TUNING.boltPerfectSpeed : 1.0,
    costMult: perfect ? 0 : 1,
    deflectAngle: perfect ? 0 : 0.14,
  };
}

// Clean, zero-dependency stateful adapter for any open-world planetary surface
// (including /galaxy/:system/surface and sibling /tatooine if it opts in).
export function createOpenWorldSaberAdapter({ perfectWindow = CLASH_TUNING.perfectWindow, parryWindow = CLASH_TUNING.standardWindow } = {}) {
  let blockStartedAt = -99;
  let lastBlockEndedAt = -99;
  let blocking = false;
  let parryOpen = false;
  let chain = 0;
  let riposteUntil = -99;
  let bind = null;
  let bindCooldown = 0;

  return {
    setGuard(on, now, guardSide = null) {
      const next = Boolean(on);
      if (next && !blocking) {
        parryOpen = now - lastBlockEndedAt >= CLASH_TUNING.parryRearm;
        blockStartedAt = now;
      } else if (!next && blocking) {
        lastBlockEndedAt = now;
      }
      blocking = next;
      return { blocking, parryOpen, guardSide };
    },
    resolveIncomingStrike(now, { incomingMove = '', guardSide = null, power = 1, bothAttacking = false, at = [0, 0] } = {}) {
      const { arc } = arcOfMove(incomingMove);
      if (bothAttacking && shouldTriggerBind({ powerA: power, powerB: power, bothAttacking, cooldown: bindCooldown, activeBind: Boolean(bind?.active) })) {
        bind = createBind({ a: 'player', b: 'foe', at });
        return { kind: 'bindStart', arc, bind };
      }
      if (!blocking) {
        chain = 0;
        return { kind: 'hit', arc, perfect: false, chain: 0, damageMult: 1 };
      }
      const res = evaluateBladeParry({
        raisedFor: now - blockStartedAt,
        parryWindow,
        perfectWindow,
        parryOpen,
        incomingArc: arc,
        guardSide,
        chain,
      });
      if (res.kind === 'parry') {
        chain = res.chain;
        riposteUntil = now + res.riposteWindow;
      } else {
        chain = 0;
      }
      return { ...res, arc, damageMult: 0 };
    },
    resolveBolt(now) {
      if (!blocking) return { held: false, perfect: false, speedMult: 1, costMult: 1 };
      return { held: true, ...evaluateBoltDeflect(now - blockStartedAt) };
    },
    step(dt, { pushPlayer = 0, pushFoe = 0, mightPlayer = 1.05, mightFoe = 1.0 } = {}) {
      if (bindCooldown > 0) bindCooldown = Math.max(0, bindCooldown - dt);
      if (!bind || !bind.active) return null;
      const out = stepBind(bind, { pushA: pushPlayer, pushB: pushFoe, mightA: mightPlayer, mightB: mightFoe, dt });
      bind = out.bind;
      if (out.broken) {
        bindCooldown = CLASH_TUNING.bindCooldown;
        bind = null;
      }
      return out;
    },
    riposteMultiplier(now) {
      return now <= riposteUntil ? 1.35 : 1.0;
    },
    state() {
      return {
        blocking,
        parryOpen,
        chain,
        riposteActive: bind?.active ? false : riposteUntil > -99,
        riposteUntil,
        bind: bind ? { ...bind } : null,
        bindCooldown,
      };
    },
    reset() {
      blockStartedAt = -99;
      lastBlockEndedAt = -99;
      blocking = false;
      parryOpen = false;
      chain = 0;
      riposteUntil = -99;
      bind = null;
      bindCooldown = 0;
    },
  };
}

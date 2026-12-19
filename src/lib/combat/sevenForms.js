// The owner's lightsaber duel game ("Seven Forms", his own design) as site
// rules: seven forms you switch between, each with its strikes, its guard and
// its multipliers; stamina and posture; block, parry and riposte; the push;
// damage by where a blade lands. Pure: numbers in, numbers out. The numbers
// are the game's own, read from its published build (the hand-over copy on
// claude/wizardly-heisenberg-pmemhp, docs/superpowers/evidence/seven-forms/);
// a scene draws what this decides. Not the 2017 game's rules: those are
// lib/combat/duel.js and saber2017.js, and nothing here reads them.
//
//   TUNING              the duel's constants (stamina, posture, parry window, push)
//   MOVES               id → { clip, t0, t1 (the clip's span, s), h0, h1 (the live edge, s), dmg, power, rate, aim?, multi? }
//   FORMS               the seven, in order: { id, name, tag, light[], heavy[], special[], speed, dmg, block, parry, cost, move, push? }
//   ZONES               where a blade lands → damage multiplier
//   createFighter({ form, hp?, might? }) → f   a fighter's state (plain object)
//   setForm(f, i)       switch form (0…6)
//   attackCost(form, kind)          stamina a light | heavy | special chain costs
//   tryAttack(f, kind)  → chain[] | null       spends stamina, starts a chain, or refuses (no stamina, busy)
//   parryWindow(form)   seconds after raising the guard that a block is a parry
//   live(move, t)       whether a strike's edge is live t seconds into its clip
//   meet(att, def, move, now) → { kind: 'parry'|'block'|'guardBroken'|'crushed'|'hit', … } resolves a strike that reached def
//   strikeDamage(att, def, move, zone, now) → { dmg, bonus: 'counter'|'riposte'|null }
//   push(att, def, dist, facing) → { kind: 'miss'|'guard'|'guardBroken'|'shoved', dmg, posture, kick }
//   regen(f, dt)        stamina and posture come back after their delays
//   STYLES              a playable character's form: vader (Djem So, heavy and slow), and the default (Shii-Cho);
//                       `stances`, the forms it may switch between in a fight, its own first
//   PARRY_SCALE         the player's parry window by difficulty (the living cast's levels)
//   restoreGuard(f)     a broken guard back at TUNING.breakRefill when its stagger ends
//
// The combat system (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md)
// adds beside the game's numbers: a reach for each form, a parry that a guard
// raised again inside `parryRearm` does not open (so a mashed guard only
// blocks), posture held between 0 and its greatest (proofs/Proofs/SaberMeters.lean).

export const PERFECT_PARRY = 0.18;

export const isPerfectParry = (raised, window = TUNING.parryWindow) =>
  Number.isFinite(raised) && raised >= 0 && raised <= Math.min(PERFECT_PARRY, window);

export const TUNING = Object.freeze({
  health: 100,
  stamina: 100,
  posture: 100,
  dmgScale: 0.44,
  staminaRegen: 17,
  staminaDelay: 0.7,
  postureRegen: 9,
  postureDelay: 1.6,
  parryWindow: 0.22,
  parryFloor: 0.15,
  blockCost: 0.55,
  dodgeCost: 16,
  dodgeIFrames: Object.freeze([0.05, 0.38]),
  bladeRadius: 0.055,
  pushRange: 6,
  pushCost: 30,
  pushCone: 0.45,
  counterSecs: 1.8,
  riposteSecs: 1.5,
  bonus: 1.25,
  staggeredBonus: 1.3,
  heavyAt: 1.5,
  // the combat system's: a guard raised again this soon opens no parry window
  // (more than the widest window, Makashi's at easy: 0.33 × 1.5); a broken
  // guard comes back at half, not at 0 (broken again by the next touch) nor full
  parryRearm: 0.5,
  breakRefill: 50,
  costs: Object.freeze({ light: 9, heavy: 18, special: 28 }),
});

const mv = (clip, t0, t1, h0, h1, dmg, extra = {}) =>
  Object.freeze({ clip, t0, t1, h0, h1, dmg, power: 1, rate: 1.3, ...extra });

export const MOVES = Object.freeze({
  RS: mv('Right_Hand_Sword_Slash', 0.1, 1.15, 0.4, 0.76, 11),
  LS1: mv('Left_Slash', 0.2, 1.05, 0.55, 0.95, 10),
  LS2: mv('Left_Slash', 1, 1.95, 1.22, 1.48, 12),
  OH: mv('Attack', 0.5, 1.7, 0.95, 1.18, 20, { aim: 14, power: 1.6, rate: 1.2 }),
  CS: mv('Charged_Slash', 0.55, 1.85, 1.05, 1.32, 19, { aim: -10, power: 1.6, rate: 1.25 }),
  UP: mv('Charged_Upward_Slash', 0.45, 1.75, 0.92, 1.22, 17, { power: 1.4 }),
  TH: mv('Thrust_Slash', 0.25, 1, 0.58, 0.84, 10, { aim: -11, rate: 1.45 }),
  TH2: mv('Thrust_Slash', 0.95, 2.15, 1, 1.66, 15, { power: 1.2 }),
  TC1: mv('Triple_Combo_Attack', 0.3, 1.05, 0.66, 0.89, 10),
  TC2: mv('Triple_Combo_Attack', 1.05, 1.9, 1.43, 1.76, 11),
  TC3: mv('Triple_Combo_Attack', 1.9, 3, 2.1, 2.42, 13),
  DC1: mv('Double_Combo_Attack', 0.15, 1, 0.5, 0.95, 9, { rate: 1.45 }),
  DC2: mv('Double_Combo_Attack', 1, 1.55, 1.03, 1.45, 9, { rate: 1.45 }),
  DC3: mv('Double_Combo_Attack', 1.55, 2.45, 1.66, 1.92, 13, { rate: 1.45 }),
  WC1: mv('Weapon_Combo', 0.15, 1.05, 0.5, 0.88, 10),
  WC2: mv('Weapon_Combo', 1.05, 1.8, 1.22, 1.6, 10, { aim: -40 }),
  WC3: mv('Weapon_Combo', 1.8, 3, 2.02, 2.52, 13),
  W2A: mv('Weapon_Combo_2', 0.5, 1.5, 0.94, 1.26, 14, { aim: 6, power: 1.4, rate: 1.25 }),
  W2B: mv('Weapon_Combo_2', 1.5, 2.5, 1.86, 2.29, 14, { power: 1.4, rate: 1.25 }),
  W2C: mv('Weapon_Combo_2', 2.5, 3.7, 2.78, 3.21, 17, { aim: -12, power: 1.6, rate: 1.25 }),
  W1A: mv('Weapon_Combo_1', 0.1, 1.05, 0.42, 0.92, 9, { rate: 1.5 }),
  W1B: mv('Weapon_Combo_1', 1.05, 2, 1.48, 1.72, 9, { rate: 1.5 }),
  W1C: mv('Weapon_Combo_1', 2, 3.15, 2.36, 2.57, 12, { aim: -27, rate: 1.5 }),
  HH: mv('Heavy_Hammer_Swing', 0.7, 1.83, 1.38, 1.66, 26, { aim: -12, power: 2.2, rate: 1.15 }),
  AX: mv('Axe_Spin_Attack', 0.3, 1.75, 0.76, 1.21, 18, { power: 1.4 }),
  SJ: mv('Sword_Judgment', 0.35, 2.3, 0.88, 1.12, 24, { aim: -20, power: 1.9, rate: 1.25 }),
  JA: mv('Basic_Jump', 1.1, 3.4, 2.18, 2.52, 26, { aim: -27, power: 2, rate: 1.4 }),
  SP: mv('_360_Power_Spin_Jump', 0.3, 2.2, 0.78, 1.26, 22, { power: 1.7, rate: 1.3 }),
  RP1: mv('Reaping_Swing', 2.1, 3, 2.43, 2.82, 12, { rate: 1.5 }),
  RP2: mv('Reaping_Swing', 3, 3.75, 3.11, 3.42, 12, { rate: 1.5 }),
  RP3: mv('Reaping_Swing', 3.75, 5.1, 3.93, 4.67, 15, { rate: 1.5, power: 1.3 }),
  DB: mv('Double_Blade_Spin', 0.35, 2.4, 0.7, 1.82, 20, { power: 1.5, rate: 1.35, multi: 0.5 }),
  GS: mv('Charged_Ground_Slam', 0.95, 2.6, 1.58, 1.82, 28, { aim: 19, power: 2.3, rate: 1.2 }),
});

// reach: a factor on the blade's reach (sevenFormsFight's PACE.reach); thrusts
// and leaps carry further, the defensive form keeps its blade near
const form = (f) => Object.freeze({ push: 1, reach: 1, ...f });

export const FORMS = Object.freeze([
  form({ id: 'I', name: 'Shii-Cho', tag: 'The Determination Form', light: ['LS1', 'RS', 'WC1'], heavy: ['OH'], special: ['WC1', 'WC2', 'WC3'], speed: 1, dmg: 1, block: 1, parry: 1, cost: 1, move: 1, reach: 1 }),
  form({ id: 'II', name: 'Makashi', tag: 'The Contention Form', light: ['TH', 'RS', 'DC1'], heavy: ['TH2'], special: ['DC1', 'DC2', 'DC3'], speed: 1.14, dmg: 0.88, block: 0.85, parry: 1.5, cost: 0.8, move: 1.08, reach: 1.1 }),
  form({ id: 'III', name: 'Soresu', tag: 'The Resilience Form', light: ['RS', 'LS1'], heavy: ['UP'], special: ['AX', 'OH'], speed: 0.96, dmg: 0.85, block: 1.9, parry: 1.35, cost: 0.75, move: 0.95, reach: 0.9 }),
  form({ id: 'IV', name: 'Ataru', tag: 'The Aggression Form', light: ['W1A', 'DC1', 'UP'], heavy: ['JA'], special: ['SP', 'W1C'], speed: 1.2, dmg: 1, block: 0.8, parry: 0.9, cost: 1.3, move: 1.2, reach: 1.15 }),
  form({ id: 'V', name: 'Djem So', tag: 'The Perseverance Form', light: ['W2A', 'CS', 'OH'], heavy: ['HH'], special: ['W2A', 'W2B', 'W2C'], speed: 0.92, dmg: 1.18, block: 1.2, parry: 1, cost: 1.15, move: 0.9, reach: 1 }),
  form({ id: 'VI', name: 'Niman', tag: 'The Moderation Form', light: ['WC1', 'RS', 'WC3'], heavy: ['AX'], special: ['PUSH'], speed: 1, dmg: 0.95, block: 1.1, parry: 1, cost: 0.9, move: 1, reach: 0.95, push: 1.6 }),
  form({ id: 'VII', name: 'Juyo', tag: 'The Ferocity Form', light: ['RP1', 'LS1', 'RP3'], heavy: ['SJ'], special: ['DB', 'GS'], speed: 1.26, dmg: 1.15, block: 0.65, parry: 0.8, cost: 1.25, move: 1.12, reach: 1.05 }),
]);

// Djem So is the form whose counter after a block is rewarded (the game's form index 4).
export const COUNTER_FORM = 4;

export const ZONES = Object.freeze({ head: 1.5, body: 1, leg: 0.75, arm: 0.7 });

// A playable character's form. Vader: the heavy, slow, powerful one (Djem So),
// with a heavier hand than the form alone (`might`) and a slower step.
export const STYLES = Object.freeze({
  default: Object.freeze({ form: 0, might: 1, pace: 1, stances: Object.freeze([0, 1, 2, 3, 4, 5, 6]) }),
  vader: Object.freeze({ form: 4, might: 1.15, pace: 0.85, stances: Object.freeze([4, 6]) }),
  luke: Object.freeze({ form: 4, might: 1, pace: 1, stances: Object.freeze([4, 0, 2]) }),
});

// The player's parry window by the living cast's difficulty (src/lib/npc/pressure.js's LEVELS' keys).
export const PARRY_SCALE = Object.freeze({ easy: 1.5, normal: 1, hard: 0.8, outlaw: 0.7 });

export const styleFor = (who) => STYLES[who] ?? STYLES.default;

export function createFighter({ form: fi = 0, hp = TUNING.health, might = 1, stances = STYLES.default.stances, parryK = 1 } = {}) {
  return {
    formIndex: fi,
    form: FORMS[fi],
    hp,
    stamina: TUNING.stamina,
    staminaT: 0,
    posture: TUNING.posture,
    postureT: 0,
    might,
    state: 'idle',
    blockT: -9,
    parryOpen: true,
    parryK,
    stances: [...stances],
    counterT: -9,
    riposteT: -9,
    chain: null,
    kind: null,
  };
}

export function setForm(f, i) {
  const n = FORMS.length;
  f.formIndex = ((i % n) + n) % n;
  f.form = FORMS[f.formIndex];
  return f;
}

export const attackCost = (fm, kind) => TUNING.costs[kind] * fm.cost;

export function spend(f, n) {
  f.stamina = Math.max(0, f.stamina - n);
  f.staminaT = TUNING.staminaDelay;
}

export function tryAttack(f, kind) {
  if (f.state === 'attack' || f.state === 'stagger' || f.hp <= 0) return null;
  const c = attackCost(f.form, kind);
  if (f.stamina < c) return null;
  const chain = f.form[kind];
  if (!chain || !chain.length) return null;
  spend(f, c);
  f.chain = chain;
  f.kind = kind;
  f.state = 'attack';
  return chain;
}

export function raiseGuard(f, now) {
  if (f.state === 'block') return;
  // a guard raised again inside the rearm blocks but cannot parry
  f.parryOpen = now - f.blockT >= TUNING.parryRearm;
  f.state = 'block';
  f.blockT = now;
}

// k: the difficulty's scale (PARRY_SCALE), 1 for an opponent
export const parryWindow = (fm, k = 1) => Math.max(TUNING.parryFloor, TUNING.parryWindow * fm.parry) * k;

const wear = (f, n) => {
  f.posture = Math.max(0, f.posture - n);
};

export function restoreGuard(f) {
  f.posture = Math.max(f.posture, TUNING.breakRefill);
}

export const live = (m, t) => t >= m.h0 && t <= m.h1;

// A strike that reached `def`. `now` is def's clock, the same one blockT was set on.
export function meet(att, def, m, now) {
  const power = m.power * att.form.dmg;
  if (def.state === 'block') {
    if (def.parryOpen !== false && now - def.blockT < parryWindow(def.form, def.parryK ?? 1)) {
      att.posture = Math.max(0, att.posture - 30);
      att.state = 'stagger';
      def.stamina = Math.min(TUNING.stamina, def.stamina + 14);
      def.counterT = now;
      def.riposteT = now;
      return { kind: 'parry', stagger: 1.6 };
    }
    wear(def, (15 * power) / def.form.block);
    def.postureT = TUNING.postureDelay;
    spend(def, (5 * power) / def.form.block);
    def.counterT = now;
    if (def.posture <= 0) {
      def.state = 'stagger';
      return { kind: 'guardBroken', stagger: 2.8 };
    }
    return { kind: 'block', recoil: power > TUNING.heavyAt };
  }
  if (def.state === 'attack') {
    // blade met blade mid-swing: a clash on posture; the heavier blow carries through
    wear(def, (27 * power) / def.form.block);
    def.postureT = TUNING.postureDelay;
    if (power >= TUNING.heavyAt) {
      const dmg = m.dmg * att.form.dmg * 0.5 * TUNING.dmgScale;
      def.hp = Math.max(0, def.hp - dmg);
      return { kind: 'crushed', dmg };
    }
    return { kind: 'block', recoil: false };
  }
  return { kind: 'hit' };
}

export function strikeDamage(att, def, m, zone, now) {
  let dmg = m.dmg * att.form.dmg * (ZONES[zone] ?? 1) * TUNING.dmgScale * (att.might ?? 1);
  if (def.state === 'stagger') dmg *= TUNING.staggeredBonus;
  let bonus = null;
  if (att.formIndex === COUNTER_FORM && now - att.counterT < TUNING.counterSecs) {
    dmg *= TUNING.bonus;
    bonus = 'counter';
  } else if (now - att.riposteT < TUNING.riposteSecs) {
    dmg *= TUNING.bonus;
    att.riposteT = -9;
    bonus = 'riposte';
  }
  def.hp = Math.max(0, def.hp - dmg);
  return { dmg, bonus, heavy: m.power * att.form.dmg >= TUNING.heavyAt, dead: def.hp <= 0 };
}

export const pushCost = (fm) => TUNING.pushCost / (fm.push ?? 1);

// facing: the dot of att's forward with the direction to def (1 dead ahead).
export function push(att, def, dist, facing) {
  const a = att.form.push ?? 1;
  if (dist > TUNING.pushRange || facing < TUNING.pushCone || def.hp <= 0) return { kind: 'miss', dmg: 0, posture: 0, kick: 0 };
  const l = 1 - (0.5 * dist) / TUNING.pushRange;
  if (def.state === 'block') {
    const posture = 30 * a * l;
    wear(def, posture);
    def.postureT = TUNING.postureDelay;
    const kick = 4.5 * a * l;
    if (def.posture <= 0) {
      def.state = 'stagger';
      return { kind: 'guardBroken', dmg: 0, posture, kick };
    }
    return { kind: 'guard', dmg: 0, posture, kick };
  }
  const dmg = Math.min(def.hp - 1, 6 * a * l);
  def.hp = Math.max(1, def.hp - 6 * a * l);
  def.state = 'stagger';
  return { kind: 'shoved', dmg: Math.max(0, dmg), posture: 0, kick: 6.5 * Math.sqrt(a) * l };
}

export function tryPush(f) {
  const c = pushCost(f.form);
  if (f.stamina < c || f.hp <= 0) return false;
  spend(f, c);
  return true;
}

export function regen(f, dt) {
  if (f.staminaT > 0) f.staminaT = Math.max(0, f.staminaT - dt);
  else f.stamina = Math.min(TUNING.stamina, f.stamina + TUNING.staminaRegen * dt);
  if (f.postureT > 0) f.postureT = Math.max(0, f.postureT - dt);
  else f.posture = Math.min(TUNING.posture, f.posture + TUNING.postureRegen * dt);
}

// A blaster bolt met by a raised blade: deflected (returned accurately on a timed parry, with perfect-timing reward), else a hit.
export function deflectDetail(def, now) {
  if (def.state !== 'block') return { kind: 'hit', perfect: false, raised: Infinity, postureBonus: 0 };
  const raised = now - def.blockT;
  const w = parryWindow(def.form, def.parryK ?? 1);
  spend(def, TUNING.blockCost * 4);
  if (def.parryOpen !== false && raised >= 0 && raised < w) {
    const perfect = isPerfectParry(raised, w);
    def.stamina = Math.min(TUNING.stamina, def.stamina + (perfect ? 10 : 5));
    return { kind: 'return', perfect, raised, postureBonus: perfect ? 15 : 8 };
  }
  return { kind: 'deflect', perfect: false, raised, postureBonus: 0 };
}

export function deflect(def, now) {
  return deflectDetail(def, now).kind;
}

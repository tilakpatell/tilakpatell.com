import { describe, expect, it } from 'vitest';
import { createDuel, fightStep, STEP } from './sevenFormsFight.js';
import { createMind, OPTIONS, COUNTER } from './sevenFormsMind.js';
import { createSquad } from './sevenFormsSquad.js';
import { meleeTokens } from './sevenFormsCast.js';
import { createBot, botControls } from './sevenFormsBots.js';
import { lean } from './sevenFormsRead.js';
import { MOVES } from './sevenForms.js';
import { idleControls } from './sevenFormsAi.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const idle = { light: false, heavy: false, special: false, push: false, block: false, dodge: false, form: -1, wx: 0, wz: 0, run: false, dx: 0, dz: -1 };

// one player (a bot, or a hand) against minds, stepped on the rules' clock
// both sides have health to spare, so a fight runs as long as the test watches it
function play({ habit = 'mixed', level = 'normal', read = true, seed = 1, foes = 1, secs = 60, hand = null, persona = null, onStep = null }) {
  const squad = foes > 1 ? createSquad({ level }) : null;
  const minds = Array.from({ length: foes }, (_, k) => createMind({ level, read, persona, rng: seeded(seed * 7919 + k * 104729 + 1), squad }));
  const at = (k) => [Math.sin((k - (foes - 1) / 2) * 0.7) * 2.6, Math.cos((k - (foes - 1) / 2) * 0.7) * 2.6];
  const duel = createDuel({ a: { pos: [0, 0], hp: 1e6 }, b: { pos: at(0), hp: 1e6, mind: minds[0] }, more: minds.slice(1).map((m, k) => ({ pos: at(k + 1), hp: 1e6, mind: m })), level });
  const bot = createBot({ habit, rng: seeded(seed * 31 + 7) });
  const log = [];
  for (let n = 0; n < secs / STEP && !duel.over; n++) {
    const c = hand ? hand(duel, n * STEP) : botControls(bot, duel, 0, STEP);
    const ev = fightStep(duel, [c, ...minds.map(() => null)], STEP);
    for (const e of ev) log.push({ ...e, t: duel.time, intent: e.by > 0 ? duel.f[e.by].intent : null });
    onStep?.(duel, ev);
  }
  return { duel, minds, log };
}

describe('an opponent’s mind', () => {
  it('fights the same fight from the same seed', () => {
    const a = play({ seed: 5, secs: 20 });
    const b = play({ seed: 5, secs: 20 });
    expect(b.log).toEqual(a.log);
  });

  it('sees a strike only after a person’s reaction time, and at easy is slower than at outlaw', () => {
    for (const [level, react] of [['easy', 0.38], ['outlaw', 0.16]]) {
      const seenAfter = [];
      let started = null;
      play({
        level,
        secs: 30,
        // the hand strikes heavy every two seconds and does nothing else
        hand: (duel, t) => ({ ...idle, heavy: t % 2 < STEP }),
        onStep: (duel, ev) => {
          if (ev.some((e) => e.type === 'strike' && e.by === 0)) started = duel.time;
          const g = duel.f[1].mind.guard;
          if (g && started !== null && g.seenAt >= started && !g.counted) {
            g.counted = true;
            seenAfter.push(g.seenAt - started);
          }
        },
      });
      expect(seenAfter.length).toBeGreaterThan(3);
      for (const s of seenAfter) expect(s).toBeGreaterThanOrEqual(react * 0.8 - STEP);
    }
  });

  it('is wrong sometimes, more often at easy than at hard', () => {
    const wrong = (level) => {
      let n = 0;
      let bad = 0;
      for (let seed = 1; seed <= 2; seed++) {
        const { minds } = play({ level, seed, secs: 30, hand: (duel, t) => ({ ...idle, light: t % 1.5 < STEP }) });
        const a = minds[0].answers;
        n += a.parry + a.block + a.dodge + a.early + a.none;
        bad += a.early + a.none;
      }
      return bad / n;
    };
    const easy = wrong('easy');
    const hard = wrong('hard');
    expect(easy).toBeGreaterThan(0);
    expect(easy).toBeGreaterThan(hard);
  });

  it('learns that a player parries early, and holds its strikes back past the parry', () => {
    const r = play({ habit: 'parrier', seed: 3, secs: 60 });
    const n = play({ habit: 'parrier', seed: 3, secs: 60, read: false });
    const L = lean(r.minds[0].read, r.duel.time);
    expect(L.likely).toBe('parry');
    expect(r.minds[0].counts.delay).toBeGreaterThan(0);
    expect(n.minds[0].counts.delay).toBe(0);
    // a held strike is long in its tell, and the parrier meets it with a block, not a parry
    const held = r.log.filter((e) => e.type === 'tell' && e.by === 1 && e.intent === 'delay');
    expect(held.length).toBeGreaterThan(0);
    const parriesPerStrike = (p) => p.log.filter((e) => e.type === 'parry' && e.by === 0).length / p.log.filter((e) => e.type === 'strike' && e.by === 1).length;
    expect(parriesPerStrike(r)).toBeLessThan(parriesPerStrike(n));
  });

  it('learns which way a player dodges, and feints or tracks it', () => {
    const sides = new Set();
    const { minds } = play({
      habit: 'dodger',
      seed: 2,
      secs: 60,
      onStep: (duel) => {
        const side = lean(duel.f[1].mind.read, duel.time).dodgeSide;
        if (side) sides.add(side);
      },
    });
    expect([...sides]).toEqual(['left']);
    expect(minds[0].counts.track + minds[0].counts.feint).toBeGreaterThan(0);
  });

  it('feints: a strike left before its live edge, the real one at once after', () => {
    const { log } = play({ habit: 'mixed', seed: 4, secs: 60 });
    const feints = log.filter((e) => e.type === 'feint' && e.by === 1);
    expect(feints.length).toBeGreaterThan(0);
    for (const f of feints) {
      const next = log.find((e) => e.type === 'strike' && e.by === 1 && e.t > f.t);
      if (next) expect(next.t - f.t).toBeLessThan(0.2);
    }
  });

  it('takes the counter-stance to a heavy hitter once it has read one', () => {
    const { log } = play({ habit: 'heavy', seed: 4, secs: 60 });
    const forms = log.filter((e) => e.type === 'form' && e.by === 1).map((e) => e.index);
    expect(forms).toContain(COUNTER.heavy);
  });

  it('punishes a whiff or a reeling player', () => {
    const { minds } = play({ habit: 'mixed', seed: 6, secs: 45 });
    expect(minds[0].counts.punish).toBeGreaterThan(0);
  });

  it('answers a strike by its persona: one that breaks left dodges to its left', () => {
    const mind = createMind({ level: 'normal', persona: { role: 'ace', weakness: 'breaksLeft', temper: {} }, rng: seeded(9) });
    expect(mind.n.dodgeSide).toBe('left');
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 2.2], mind } });
    mind.guard = { type: 'dodge', edgeAt: duel.time + 0.1, seenAt: 0 };
    const c = mind.decide(duel, 1, STEP);
    expect(c.dodge).toBe(true);
    expect(c.dx).toBe(-1);
    // facing −z (toward the player), its left is −x: the dodge goes there
    fightStep(duel, [idleControls(), c], STEP);
    for (let k = 0; k < 60; k++) fightStep(duel, [idleControls(), idleControls()], STEP);
    expect(duel.f[1].pos[0]).toBeLessThan(-0.5);
  });

  it('says what it chose: every strike it starts carries an intent from OPTIONS', () => {
    const { log } = play({ habit: 'parrier', seed: 8, secs: 60 });
    const strikes = log.filter((e) => e.type === 'strike' && e.by === 1);
    expect(strikes.length).toBeGreaterThan(5);
    for (const s of strikes) expect(OPTIONS).toContain(s.intent);
  });

  it('takes turns with the rest of its squad: no more strike at once than the level’s tokens', () => {
    for (const level of ['normal', 'hard']) {
      let most = 0;
      play({
        habit: 'mixed',
        level,
        foes: 4,
        seed: 3,
        secs: 20,
        onStep: (duel) => {
          const now = duel.f.filter((f, i) => i > 0 && f.state === 'attack' && f.act && f.act.t <= MOVES[f.act.id].h1).length;
          most = Math.max(most, now);
        },
      });
      expect(most).toBeGreaterThan(0);
      expect(most).toBeLessThanOrEqual(meleeTokens(level));
    }
  }, 60000);
});

// Fights by the hundred, as data: a scripted player (sevenFormsBots.js)
// against one or more opponents with minds (sevenFormsMind.js), seeded, on the
// rules' one clock, and what came of them: who won, how long it took, parries
// a minute, how often each mind chose each option and the longest time anyone
// was out of control. The design's section 9
// (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md); the
// command that runs it in bulk is scripts/saber-bench.mjs.
//
//   fight({ habit, level?, read?, seed?, foes?, secs?, persona? }) → { won, secs, parries, foeParries, choices, longestOut, hp, hurt }
//     hurt: the share of the player's health lost
//     won: 0 the player, 1 the opponents, null none by `secs`
//   tally(results) → { n, playerWins, foeWins, draws, meanSecs, parriesPerMin, foeParriesPerMin, choices (shares), longestOut, hurt }

import { createDuel, fightStep, STEP, winner } from './sevenFormsFight.js';
import { createMind, OPTIONS } from './sevenFormsMind.js';
import { createSquad } from './sevenFormsSquad.js';
import { createBot, botControls } from './sevenFormsBots.js';

const seeded = (s) => {
  let x = Math.max(1, Math.floor(s) % 2147483647);
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
};

const OUT = new Set(['stagger', 'hit']);

export function fight({ habit = 'mixed', level = 'normal', read = true, seed = 1, foes = 1, secs = 150, persona = null } = {}) {
  const squad = foes > 1 ? createSquad({ level }) : null;
  const mind = (k) => createMind({ level, persona, read, rng: seeded(seed * 7919 + k * 104729), squad });
  const at = (k) => {
    const a = (k - (foes - 1) / 2) * 0.7;
    return [Math.sin(a) * 2.6, Math.cos(a) * 2.6];
  };
  const duel = createDuel({
    a: { pos: [0, 0] },
    b: { pos: at(0), mind: mind(1) },
    more: Array.from({ length: foes - 1 }, (_, k) => ({ pos: at(k + 1), mind: mind(k + 2) })),
    level,
  });
  const bot = createBot({ habit, rng: seeded(seed * 31 + 7) });
  const n = duel.f.length;
  const out = new Array(n).fill(0);
  const longestOut = new Array(n).fill(0);
  let parries = 0;
  let foeParries = 0;
  const ctl = new Array(n).fill(null);
  for (let s = 0; s < secs / STEP && !duel.over; s++) {
    ctl[0] = botControls(bot, duel, 0, STEP);
    for (const e of fightStep(duel, ctl, STEP)) {
      if (e.type !== 'parry') continue;
      if (e.by === 0) parries++;
      else foeParries++;
    }
    for (let i = 0; i < n; i++) {
      out[i] = OUT.has(duel.f[i].state) ? out[i] + STEP : 0;
      longestOut[i] = Math.max(longestOut[i], out[i]);
    }
  }
  const choices = Object.fromEntries(OPTIONS.map((o) => [o, 0]));
  for (const f of duel.f) if (f.mind) for (const o of OPTIONS) choices[o] += f.mind.counts[o];
  return { won: winner(duel), secs: duel.time, parries, foeParries, choices, longestOut: Math.max(...longestOut), hp: duel.f.map((f) => f.hp), hurt: 1 - Math.max(0, duel.f[0].hp) / duel.f[0].hpMax };
}

export function tally(results) {
  const n = results.length || 1;
  const mins = results.reduce((a, r) => a + r.secs, 0) / 60 || 1;
  const choices = Object.fromEntries(OPTIONS.map((o) => [o, 0]));
  for (const r of results) for (const o of OPTIONS) if (o !== 'recover' && o !== 'wait' && o !== 'answer') choices[o] += r.choices[o];
  const all = Object.values(choices).reduce((a, b) => a + b, 0) || 1;
  for (const o of OPTIONS) choices[o] = choices[o] / all;
  return {
    n: results.length,
    playerWins: results.filter((r) => r.won === 0).length / n,
    foeWins: results.filter((r) => r.won === 1).length / n,
    draws: results.filter((r) => r.won === null).length / n,
    meanSecs: results.reduce((a, r) => a + r.secs, 0) / n,
    parriesPerMin: results.reduce((a, r) => a + r.parries, 0) / mins,
    foeParriesPerMin: results.reduce((a, r) => a + r.foeParries, 0) / mins,
    choices,
    longestOut: Math.max(0, ...results.map((r) => r.longestOut)),
    hurt: results.reduce((a, r) => a + r.hurt, 0) / n,
  };
}

// A duel run: you against the game's opponent, or two of its opponents
// against each other (a fight watched). Each frame your controls and the
// brain's (lib/combat/sevenFormsAi.js) go through lib/combat/sevenFormsFight.js
// exactly alike, and what happened comes out as its events, for a scene to
// play as sound, sparks and the figures' reactions. Each fighter's state and
// how long it has been in it (`since`), and how it moved against the way it
// faces this frame, are kept here for ./duelPose.js.
//
//   createDuelRun({ a, b, level, rng, watch }) → { duel, step(dt, ctl?) → events,
//     poseArgs(i) → [fighter, since, motion] (for poseOf), winner() }
//     a, b: { who, pos: [x, z], form?, hp? } (a: you, unless `watch`); level: the brain's (0…2)

import { createDuel, fightStep, view, winner } from '../../../lib/combat/sevenFormsFight';
import { createBrain, idleControls, think } from '../../../lib/combat/sevenFormsAi';

export function createDuelRun({ a, b, level = 1, rng = Math.random, watch = false }) {
  const duel = createDuel({ a, b });
  const brains = [watch ? createBrain({ level, rng }) : null, createBrain({ level, rng })];
  const st = duel.f.map(() => ({ state: null, since: 0, pos: null, motion: { along: 0, across: 0 } }));
  return {
    duel,
    step(dt, ctl = idleControls()) {
      const ctls = duel.f.map((f, i) => (brains[i] ? think(brains[i], view(f), view(duel.f[1 - i]), dt) : ctl));
      const before = duel.f.map((f) => [...f.pos]);
      const events = fightStep(duel, ctls, dt);
      duel.f.forEach((f, i) => {
        const s = st[i];
        const key = f.state === 'attack' ? `attack:${f.act?.id}` : f.dodgeT > 0 ? 'dodge' : f.state;
        if (key !== s.state) {
          s.state = key;
          s.since = 0;
        } else s.since += dt;
        // (how it moved this frame against the way it faces: + forward, + right)
        const dx = f.pos[0] - before[i][0];
        const dz = f.pos[1] - before[i][1];
        const k = dt > 0 ? 1 / dt : 0;
        s.motion = { along: (Math.sin(f.yaw) * dx + Math.cos(f.yaw) * dz) * k, across: (Math.cos(f.yaw) * dx - Math.sin(f.yaw) * dz) * k };
      });
      return events;
    },
    poseArgs: (i) => [duel.f[i], st[i].since, st[i].motion],
    winner: () => winner(duel),
  };
}

// A duel run: you against the game's opponent, or two of its opponents
// against each other (a fight watched). Each opponent is a mind (lib/combat/
// sevenFormsMind.js): it sees you a reaction late, learns your habits (how
// you answer, how early your guard goes up, what you strike with) and
// chooses by them, feinting, baiting, holding a strike past an early parry,
// punishing. Each frame your controls and the minds' go through lib/combat/
// sevenFormsFight.js exactly alike, and what happened comes out as its
// events, for a scene to play as sound, sparks and the figures' reactions.
// More than one opponent (`more`) take their turns as a squad
// (sevenFormsSquad.js). A run told to rest (a drill) lets its opponents
// stand, so the room can set you something else to answer. Each fighter's state and
// how long it has been in it (`since`), and how it moved against the way it
// faces this frame, are kept here for ./duelPose.js.
//
// Two things the drawn fight adds to the rules' ground, as the game does:
// a strike carries its fighter by its clip's own travel (`rootOf`: the
// lunge of a combo, a step into a thrust), so the feet never slide under a
// body held in place; and a dodge, which the rules make in one frame, is
// travelled over the dodge's own time along its clip, so nobody jumps.
//
//   createDuelRun({ a, b, more, level, rng, watch, rootOf, bounds, read }) → { duel, step(dt, ctl?, { rest }) → events,
//     poseArgs(i) → [fighter, since, motion, { dodge }] (for poseOf), winner() }
//     a, b: { who, pos: [x, z], form?, hp? } (a: you, unless `watch`); more: further opponents, alike
//     level: 0…2 (the duel game's Initiate, Knight, Master) or the cast's 'easy' | 'normal' | 'hard'
//     read: the minds learn you (false: they answer by fixed chances); bounds: the rules' (a circle or a box)
//     rootOf(i, clip, t) → [x, z] the clip's ground travel at t for fighter i (sevenFormsAnim's rootAt), optional
//   levelName(level) → 'easy' | 'normal' | 'hard'
//   BODY: the nearest two stand, drawn; keepApart(fighters, body, bounds) holds each pair to it and all in the room
//   DODGE: { back, side } the clip each dodge plays; dodgeShare(i, kind, s, rootOf) → 0…1 of the way gone

import { createDuel, fightStep, PACE, winner } from '../../../lib/combat/sevenFormsFight';
import { idleControls } from '../../../lib/combat/sevenFormsAi';
import { createMind } from '../../../lib/combat/sevenFormsMind';
import { DUEL_LEVEL } from '../../../lib/combat/sevenFormsCast';
import { createSquad } from '../../../lib/combat/sevenFormsSquad';
import { inBounds } from '../../../lib/combat/sevenFormsMotion';
import { MOVES } from '../../../lib/combat/sevenForms';

export const DODGE = Object.freeze({ back: 'Back_Jump', side: 'Stand_Dodge' });
// (the back dodge's clip is a hop of 0.93 s: played over the rules' 0.45 s dodge, its own travel paces the way gone)
export const DODGE_CLIP = Object.freeze({ back: 0.93, side: 0.9 });

// m: the nearest two bodies' middles stand, drawn. The rules keep them PACE.apart (0.9 m), where a
// torso, an arm held forward and a cape pass through the other; a lunge's travel would bring them
// nearer still. The drawn ground keeps them this far, each pushed back half the overlap, and in the room.
export const BODY = 1.2;

export const levelName = (level) =>
  typeof level === 'number' && Number.isFinite(level) ? DUEL_LEVEL[Math.max(0, Math.min(2, Math.round(level)))] : DUEL_LEVEL.includes(level) ? level : 'normal';

// (whether a step along (ux, uz) would take one out of the room: then the other gives way for both)
const pinned = (x, ux, uz, bounds) => {
  const p = [x.pos[0] + ux * 0.02, x.pos[1] + uz * 0.02];
  const [qx, qz] = inBounds(p, bounds);
  return Math.hypot(qx - p[0], qz - p[1]) > 1e-4;
};

export function keepApart(f, body = BODY, bounds = { circle: [0, 0, PACE.arena] }) {
  // a few passes, so a pair parted against a wall, or a third standing by, settles
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < f.length; i++) {
      for (let j = i + 1; j < f.length; j++) {
        const a = f[i];
        const b = f[j];
        const dx = b.pos[0] - a.pos[0];
        const dz = b.pos[1] - a.pos[1];
        const d = Math.hypot(dx, dz);
        if (d >= body - 1e-9) continue;
        // (one atop the other: apart along the way the first faces)
        const [ux, uz] = d > 1e-6 ? [dx / d, dz / d] : [Math.sin(a.yaw), Math.cos(a.yaw)];
        const ka = pinned(a, -ux, -uz, bounds) ? 0 : 1;
        const kb = pinned(b, ux, uz, bounds) ? 0 : 1;
        const sum = ka + kb || 2;
        const over = body - d + 1e-7; // (a hair past, so rounding never leaves them nearer)
        const sa = ka + kb ? ka / sum : 0.5;
        const sb = ka + kb ? kb / sum : 0.5;
        a.pos[0] -= ux * over * sa; a.pos[1] -= uz * over * sa;
        b.pos[0] += ux * over * sb; b.pos[1] += uz * over * sb;
        moved = true;
      }
    }
    for (const x of f) {
      const [px, pz] = inBounds(x.pos, bounds);
      x.pos[0] = px;
      x.pos[1] = pz;
    }
    if (!moved) break;
  }
}

const smooth = (k) => k * k * k * (k * (k * 6 - 15) + 10);

export function dodgeShare(i, kind, s, rootOf) {
  const k = Math.min(Math.max(s / PACE.dodge, 0), 1);
  if (kind !== 'back' || !rootOf) return smooth(k);
  const end = rootOf(i, DODGE.back, DODGE_CLIP.back);
  const now = rootOf(i, DODGE.back, k * DODGE_CLIP.back);
  const all = Math.hypot(end[0], end[1]);
  return all > 1e-3 ? Math.min(Math.hypot(now[0], now[1]) / all, 1) : smooth(k);
}

export function createDuelRun({ a, b, more = [], level = 1, rng = Math.random, watch = false, rootOf = null, bounds, read = true }) {
  const lv = levelName(level);
  // (several opponents share a squad, which hands out the turns to strike; one alone strikes when it chooses)
  const squad = more.length ? createSquad({ level: lv }) : null;
  const mind = (o) => o.mind ?? createMind({ level: lv, rng, squad, read });
  const duel = createDuel({
    a: { ...a, mind: watch ? createMind({ level: lv, rng, read }) : null },
    b: { ...b, mind: mind(b) },
    more: more.map((o) => ({ ...o, mind: mind(o) })),
    level: lv,
    bounds,
  });
  const st = duel.f.map(() => ({ state: null, since: 0, motion: { along: 0, across: 0 }, dodge: null, slide: null }));
  const still = idleControls();
  return {
    duel,
    // (null asks a fighter's mind: you are the one fighter given controls, unless the fight is watched)
    step(dt, ctl = idleControls(), { rest = false } = {}) {
      const ctls = duel.f.map((f, i) => (i === 0 && !watch ? ctl : rest ? still : null));
      const before = duel.f.map((f) => [...f.pos]);
      const acts = duel.f.map((f) => (f.state === 'attack' && f.act ? { id: f.act.id, t: f.act.t } : null));
      const events = fightStep(duel, ctls, dt);
      for (const e of events) {
        if (e.type !== 'dodge') continue;
        // (the rules' one-frame dodge, undone and travelled over the dodge's own time)
        const f = duel.f[e.by];
        const s = st[e.by];
        const d = [f.pos[0] - before[e.by][0], f.pos[1] - before[e.by][1]];
        // (by where it truly goes against the way it faces: the hop back only for a dodge back)
        const along = (Math.sin(f.yaw) * d[0] + Math.cos(f.yaw) * d[1]) / (Math.hypot(d[0], d[1]) || 1);
        s.dodge = along < -0.5 ? 'back' : 'side';
        s.slide = { d, s: 0, done: 0 };
        f.pos[0] = before[e.by][0];
        f.pos[1] = before[e.by][1];
      }
      duel.f.forEach((f, i) => {
        const s = st[i];
        if (s.slide) {
          s.slide.s += dt;
          const share = dodgeShare(i, s.dodge, s.slide.s, rootOf);
          f.pos[0] += s.slide.d[0] * (share - s.slide.done);
          f.pos[1] += s.slide.d[1] * (share - s.slide.done);
          s.slide.done = share;
          if (s.slide.s >= PACE.dodge) s.slide = null;
        }
        // a strike carries its fighter by its clip's own travel (the clip's +x is the fighter's left, +z ahead)
        const was = acts[i];
        if (rootOf && was && f.state === 'attack' && f.act?.id === was.id && f.act.t > was.t) {
          const clip = MOVES[was.id].clip;
          const p = rootOf(i, clip, was.t);
          const q = rootOf(i, clip, f.act.t);
          const dx = q[0] - p[0];
          const dz = q[1] - p[1];
          const sin = Math.sin(f.yaw);
          const cos = Math.cos(f.yaw);
          f.pos[0] += dx * cos + dz * sin;
          f.pos[1] += -dx * sin + dz * cos;
        }
      });
      keepApart(duel.f, BODY, duel.bounds);
      duel.f.forEach((f, i) => {
        const s = st[i];
        const key = f.hp <= 0 ? 'dead' : f.state === 'attack' ? `attack:${f.act?.id}` : f.dodgeT > 0 ? 'dodge' : f.state;
        if (key !== s.state) {
          s.state = key;
          s.since = 0;
        } else s.since += dt;
        // (how it moved this frame against the way it faces: + forward, + right, its right at (−cos, sin))
        const dx = f.pos[0] - before[i][0];
        const dz = f.pos[1] - before[i][1];
        const k = dt > 0 ? 1 / dt : 0;
        s.motion = { along: (Math.sin(f.yaw) * dx + Math.cos(f.yaw) * dz) * k, across: (Math.sin(f.yaw) * dz - Math.cos(f.yaw) * dx) * k };
      });
      return events;
    },
    poseArgs: (i) => [duel.f[i], st[i].since, st[i].motion, { dodge: st[i].dodge }],
    winner: () => winner(duel),
  };
}

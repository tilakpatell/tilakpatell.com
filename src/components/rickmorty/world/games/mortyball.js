// Space Mortyball, the first walkway cabinet at Blips and Chitz: the cruiser
// along the foot of the screen, Morty’s head bouncing off it, and the
// Federation’s Gromflomites in rows above to knock out. A wave cleared
// brings the next, faster; a Mega Seed among them widens the cruiser for a
// while; a head past the cruiser is a life. Beat the cabinet’s high score
// before the lives run out. Pure, stepped at a fixed dt by ./Arcade.jsx;
// tested in Node. Its randomness is carried in the state (./cabinet.js’s).
//
//   newMortyball({ seed }) → game
//   stepMortyball(game, input, dt) → game
//     input: { move: -1…1 (held), aim: 0…1 | null (a finger’s x), launch: true (pressed) }
//
// The field is FIELD.w wide and FIELD.h tall, y down. The bounce off the
// cruiser and its speed are proved in proofs/Proofs/Arcade.lean (`paddleBounce`,
// `rampSpeed`): whatever it hits, the head keeps its speed, and off the
// cruiser it always climbs, never flatter than MAX_ANGLE from straight up.

export const FIELD = Object.freeze({ w: 1, h: 1.3 });

export const TUNING = Object.freeze({
  lives: 3,
  target: 6000, // the cabinet’s high score, plus one
  paddle: { w: 0.22, wide: 0.34, y: 1.22, h: 0.035, speed: 1.5, chase: 4.5 },
  ball: { r: 0.024, speed: [0.72, 1.12], ramp: 60 }, // Gromflomites knocked out to full speed
  maxAngle: 1.05, // radians from straight up the cruiser’s edge sends a head (60°)
  serveAngle: 0.38, // and a serve
  serve: 3, // seconds a head waits on the cruiser before it goes by itself
  wideFor: 9, // seconds a Mega Seed widens the cruiser
  cols: 7,
  top: 0.16, // the top row’s top
  brickH: 0.05,
  gap: 0.012,
  points: { grom: 100, officer: 250, seed: 400 },
  wave: 1000, // a wave cleared
  substep: 0.008, // the furthest a head moves in one check (under a third of its radius)
});

// the waves’ rows, top to bottom: g a Gromflomite, o an officer (two hits),
// . nobody; a Mega Seed takes a Gromflomite’s place by chance (SEED_CHANCE)
export const WAVES = [
  ['ggggggg', 'ggggggg', 'ggggggg', 'ggggggg'],
  ['ooooooo', 'ggggggg', 'g.ggg.g', 'ggggggg', 'ggggggg'],
  ['o.o.o.o', '.g.g.g.', 'ggggggg', 'ooggogo', 'ggggggg'],
  ['ooooooo', 'ogggggo', 'og.o.go', 'ogggggo', 'ooooooo'],
];
const SEED_CHANCE = 0.08;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function rand(state) {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

// the head’s speed after `broken` knocked out: from the slow end to the fast,
// linearly, then held (`rampSpeed` in proofs/Proofs/Arcade.lean)
export function speedAt(broken, { speed = TUNING.ball.speed, ramp = TUNING.ball.ramp } = {}) {
  const k = clamp(broken / ramp, 0, 1);
  return speed[0] + (speed[1] - speed[0]) * k;
}

// off the cruiser: where along it the head lands (-1 its left end, 1 its
// right) sets the way it goes, at the same speed (`paddleBounce`)
export function bounceOff(offset, speed, maxAngle = TUNING.maxAngle) {
  const a = clamp(offset, -1, 1) * maxAngle;
  return { vx: speed * Math.sin(a), vy: -speed * Math.cos(a) };
}

// a wave’s Gromflomites, laid out across the field
export function layWave(wave, rng) {
  const rows = WAVES[(wave - 1) % WAVES.length];
  const { cols, top, brickH, gap } = TUNING;
  const w = (FIELD.w - gap * (cols + 1)) / cols;
  const bricks = [];
  let r = rng;
  rows.forEach((row, ri) => {
    for (let ci = 0; ci < cols; ci++) {
      const ch = row[ci];
      if (ch !== 'g' && ch !== 'o') continue;
      let kind = ch === 'o' ? 'officer' : 'grom';
      if (kind === 'grom') {
        let u;
        [u, r] = rand(r);
        if (u < SEED_CHANCE) kind = 'seed';
      }
      bricks.push({ id: `${wave}-${ri}-${ci}`, kind, hp: kind === 'officer' ? 2 : 1, x: gap + ci * (w + gap), y: top + ri * (brickH + gap), w, h: brickH });
    }
  });
  return { bricks, rng: r };
}

function served(paddle) {
  return { x: paddle.x, y: TUNING.paddle.y - TUNING.ball.r - 0.002, vx: 0, vy: 0, held: true, heldT: 0 };
}

export function newMortyball({ seed = 1 } = {}) {
  const paddle = { x: FIELD.w / 2, w: TUNING.paddle.w, dir: 1 };
  const { bricks, rng } = layWave(1, seed >>> 0 || 1);
  return { game: 'cabinet1', rng, t: 0, score: 0, target: TUNING.target, lives: TUNING.lives, phase: 'play', wave: 1, broken: 0, wideT: 0, paddle, ball: served(paddle), bricks, events: [] };
}

// the brick a head at (x, y) overlaps, and which way it bounces off it:
// 'x' off a side, 'y' off the top or the bottom (the shallower way in)
export function hitBrick(bricks, x, y, r) {
  for (const b of bricks) {
    const cx = clamp(x, b.x, b.x + b.w);
    const cy = clamp(y, b.y, b.y + b.h);
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy > r * r) continue;
    // (how far in it is each way: out along the shallower)
    const inX = Math.min(x + r - b.x, b.x + b.w - (x - r));
    const inY = Math.min(y + r - b.y, b.y + b.h - (y - r));
    return { brick: b, axis: inX < inY ? 'x' : 'y' };
  }
  return null;
}

export function stepMortyball(prev, input = {}, dt = 1 / 60) {
  if (prev.phase !== 'play') return { ...prev, events: [] };
  const step = Math.min(dt, 0.1);
  const g = { ...prev, paddle: { ...prev.paddle }, ball: { ...prev.ball }, bricks: prev.bricks.map((b) => ({ ...b })), events: [] };
  const P = TUNING.paddle;
  g.t += step;
  g.wideT = Math.max(0, g.wideT - step);
  g.paddle.w = g.wideT > 0 ? P.wide : P.w;

  // the cruiser: held keys move it; a finger’s x it chases, faster
  const half = g.paddle.w / 2;
  let dx = clamp(input.move ?? 0, -1, 1) * P.speed * step;
  if (input.aim != null) {
    const want = clamp(input.aim, 0, 1) * FIELD.w;
    dx = clamp(want - g.paddle.x, -P.chase * step, P.chase * step);
  }
  if (dx) g.paddle.dir = Math.sign(dx);
  g.paddle.x = clamp(g.paddle.x + dx, half, FIELD.w - half);

  const speed = speedAt(g.broken);
  const B = TUNING.ball;
  const ball = g.ball;
  if (ball.held) {
    ball.x = g.paddle.x;
    ball.heldT += step;
    if (input.launch || ball.heldT >= TUNING.serve) {
      const v = bounceOff((g.paddle.dir * TUNING.serveAngle) / TUNING.maxAngle, speed);
      Object.assign(ball, v, { held: false, heldT: 0 });
      g.events.push({ type: 'launch' });
    }
    return g;
  }

  // (kept at this wave’s speed, its way unchanged)
  const now = Math.hypot(ball.vx, ball.vy) || 1;
  ball.vx *= speed / now;
  ball.vy *= speed / now;
  const n = Math.max(1, Math.ceil((speed * step) / TUNING.substep));
  const h = step / n;
  for (let i = 0; i < n; i++) {
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;
    // the walls: the sides and the top
    if (ball.x < B.r) {
      ball.x = B.r;
      ball.vx = Math.abs(ball.vx);
      g.events.push({ type: 'wall' });
    } else if (ball.x > FIELD.w - B.r) {
      ball.x = FIELD.w - B.r;
      ball.vx = -Math.abs(ball.vx);
      g.events.push({ type: 'wall' });
    }
    if (ball.y < B.r) {
      ball.y = B.r;
      ball.vy = Math.abs(ball.vy);
      g.events.push({ type: 'wall' });
    }
    // the cruiser, coming down onto it
    const p = g.paddle;
    if (ball.vy > 0 && ball.y + B.r >= P.y && ball.y - B.r <= P.y + P.h && ball.x >= p.x - p.w / 2 - B.r && ball.x <= p.x + p.w / 2 + B.r) {
      Object.assign(ball, bounceOff((ball.x - p.x) / (p.w / 2), speed));
      ball.y = P.y - B.r;
      g.events.push({ type: 'bounce' });
    }
    // a Gromflomite
    const hit = hitBrick(g.bricks, ball.x, ball.y, B.r);
    if (hit) {
      const b = hit.brick;
      if (hit.axis === 'x') ball.vx = ball.x < b.x + b.w / 2 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
      else ball.vy = ball.y < b.y + b.h / 2 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
      b.hp -= 1;
      if (b.hp > 0) g.events.push({ type: 'hit', id: b.id, kind: b.kind });
      else {
        g.bricks = g.bricks.filter((o) => o !== b);
        g.broken += 1;
        g.score += TUNING.points[b.kind];
        g.events.push({ type: 'break', id: b.id, kind: b.kind, x: b.x + b.w / 2, y: b.y + b.h / 2 });
        if (b.kind === 'seed') {
          g.wideT = TUNING.wideFor;
          g.events.push({ type: 'wide' });
        }
      }
      if (g.score >= g.target) return won(g);
    }
    // past the cruiser: a life
    if (ball.y - B.r > FIELD.h) {
      g.lives -= 1;
      g.events.push({ type: 'lose' });
      if (g.lives <= 0) {
        g.phase = 'lost';
        g.events.push({ type: 'lost' });
        return g;
      }
      g.ball = served(g.paddle);
      return g;
    }
    // the wave cleared: the next, faster, the head back on the cruiser
    if (!g.bricks.length) {
      g.score += TUNING.wave;
      g.wave += 1;
      const laid = layWave(g.wave, g.rng);
      g.bricks = laid.bricks;
      g.rng = laid.rng;
      g.ball = served(g.paddle);
      g.events.push({ type: 'wave', wave: g.wave });
      if (g.score >= g.target) return won(g);
      return g;
    }
  }
  return g;
}

function won(g) {
  g.phase = 'won';
  g.events.push({ type: 'won' });
  return g;
}

// what's drawn in React (the score line and the cards); the field itself is
// drawn on the canvas every frame
export const drawn = (g) => `${g.score}|${g.lives}|${g.wave}|${g.phase}`;

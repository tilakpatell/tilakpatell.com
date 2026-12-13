// A broom, as plain numbers (docs/superpowers/specs/2026-10-21-hogwarts-
// world-design.md §4.6), in the shape the Invincible world’s flight had
// (gone with that world, 2026-12-07) but slower and gentler: a broom is a stick with a charm on it,
// not a Viltrumite. W leans you forward and you go, S brakes to a hover,
// A and D bank you round (the turn is the bank’s: tighter slow than fast),
// Space climbs, C sinks (straight down: with W too it is a dive, which
// gathers speed that a climb gives back; with Shift a plunge), Shift is
// flat out at 90 km/h. Near the floor the charm cushions a sink, so it
// comes down to `soft` at the touch however it was asked, and a sink with W
// let go flares off its way, so C alone sets you down. There is a ceiling (well over the
// Astronomy Tower’s spire) that the air thins toward, and a floor that
// lands you if you come down onto it slowly where it is flat enough to
// stand on: the ground, or the flat top of something that stands (a wall
// walk, a battlemented roof: rules/airspace.js). Too fast into the ground
// or a wall and you tumble. Past the grounds the wind rises and turns you
// home (`edge`): never a wall you meet, only a wind you can’t fly into.
// Pure: the scene reads the rider and the events each step leaves in `ev`.
//
// The rider: { p: [x, y, z] (where the broom sits), yaw (forward is
// (sin, cos)), spd (forward, m/s), vy, bank (radians, right down
// positive), lean (forward, radians), mode: 'air' | 'ground', tumble
// (seconds left), roll (the tumble’s spin, for the drawing), wind (0…1:
// how far into the edge’s wind), ev }.
//
// Input: { fwd (−1…1: W 1, S −1), side (−1…1: A −1, D 1), up, down
// (0…1: Space, C), boost (Shift) }.
//
//   BROOM, mount({ x, y, z, yaw }) → a rider just up off the floor
//   stepBroom(rider, input, dt, { floorAt, solids, steep, edge }) → rider
//     floorAt(x, z, y) → the floor’s height there (the ground, a deck near y)
//     solids: [{ x, z, r } | { x0, x1, z0, z1 } | { x, z, w, d, turn }], each with
//       y0, y1 (its foot and its top; open-ended if missing), cone (a taper
//       over y1 to a point, metres: a spire, a pitched roof) and flat (its
//       top is somewhere to land); a circle may give `at: [x, z]` for x, z
//     steep(x, z, y) → the floor there is no place to land, for a rider at y (water, a slope, crowns)
//     edge: { soft, hard } metres from the middle (the larger of |x| and |z|)
//     glide: a dive gathers speed and a climb gives it back (free flight’s;
//       the match’s Seekers were tuned without it, rules/quidditch.js)
//   hit(rider, dir) → a rider sent tumbling (a Bludger, a wall)
//   settle(rider, gap) → the input that brings a rider gently down from `gap` metres up
//   cushionOf(gap) → the most a sink may be, m/s, `gap` metres over the floor
//   sinkFor(vert, boost, gap) → the up or down speed the keys ask for (proofs/Proofs/Broom.lean)
//   edgeOf([x, z], edge) → 0…1, how far into the edge’s wind
//   velocity(rider) → [x, y, z], forwardOf(yaw)

export const KMH = 1 / 3.6;
export const BROOM = {
  cruise: 50 * KMH, // W held: 50 km/h
  top: 90 * KMH, // Shift with it: flat out, 25 m/s
  accel: 6, // m/s² toward a cruise
  boostAccel: 9, // and toward flat out
  brake: 14, // S held
  drag: 2.2, // nothing held: slowing to a hover
  climb: 6, // m/s up (Space)
  vAccel: 9,
  bank: 0.8, // radians at full A or D
  bankRate: 4, // how quickly the bank follows the key (per second)
  slowest: 5, // m/s: under this the turn is a hover’s, not a bank’s
  charm: 1.7, // a broom turns tighter than its bank alone would: the charm in it steers too
  lean: 0.35, // radians forward, flat out
  ceiling: 300, // m over the lake: the Astronomy Tower’s spire is about 200
  thin: 25, // metres under the ceiling where the climb fades
  dive: 0.9, // m/s of speed gained a second for each m/s of sink
  climbCost: 0.3, // and given back climbing over a cruise
  crash: 11, // m/s straight into a wall past which you tumble
  slam: 8, // m/s down onto the floor past which you tumble
  wind: 1.4, // radians a second the edge’s wind turns you, deep in it
  land: 4.5, // m/s: onto the floor slower than this and you land
  clear: 0.5, // the broom never flies lower than this over the floor
  hop: 1.2, // the hop up as you mount
  tumble: 2, // seconds of a Bludger’s tumble
  knock: 7, // m/s down it sends you
  r: 0.6, // the rider’s width from the middle, for walls
  sink: 8, // m/s down (C): quicker than the climb, coming down is the easy way
  plunge: 14, // m/s down with Shift: a plunge
  soft: 1.4, // m/s: the sink at the touch, however it was asked (under `slam`, and slow enough to stand)
  cushion: 0.6, // and this much quicker for each metre over the floor (cushion·plunge under vAccel, so it is kept to)
  flare: 6, // m/s² of the broom’s way lost sinking low with W let go: it comes down to land, not skim
  flareGap: 5, // metres over the floor under which a sink flares
};
const G = 9.81;
const STEP = 1 / 120;

export const forwardOf = (yaw) => [Math.sin(yaw), 0, Math.cos(yaw)];
export const velocity = (h) => [Math.sin(h.yaw) * h.spd, h.vy, Math.cos(h.yaw) * h.spd];
const toward = (v, target, rate, dt) => (v < target ? Math.min(target, v + rate * dt) : Math.max(target, v - rate * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function mount({ x, y = 0, z, yaw = 0 }) {
  return { p: [x, y + BROOM.hop, z], yaw, spd: 0, vy: 0, bank: 0, lean: 0, mode: 'air', tumble: 0, roll: 0, gap: BROOM.hop, ev: ['mount'] };
}

// The charm’s cushion: the most a sink may be `gap` metres over the floor,
// `soft` at the clearance and growing a metre at a time, so a sink held all
// the way down touches at `soft`. It falls `cushion` m/s for each metre
// sunk, so at a plunge it asks `cushion · plunge` m/s² of the broom, which
// its vAccel gives: the cushion is kept to, never overrun (Broom.lean).
export const cushionOf = (gap) => BROOM.soft + BROOM.cushion * Math.max(0, gap - BROOM.clear);

// What the keys ask of the broom’s up and down: Space climbs, C sinks, C
// with Shift plunges, the sink no more than the cushion allows
export function sinkFor(vert, boost, gap) {
  if (vert > 0) return vert * BROOM.climb;
  if (vert < 0) return Math.max(vert * (boost ? BROOM.plunge : BROOM.sink), -cushionOf(gap));
  return 0;
}

export function hit(h, dir = null) {
  const out = { ...h, tumble: BROOM.tumble, vy: -BROOM.knock, spd: h.spd * 0.4, ev: [...h.ev, 'tumble'] };
  // (knocked off the line a little, the way the Bludger was going)
  if (dir) out.yaw = h.yaw + (dir[0] * Math.cos(h.yaw) - dir[2] * Math.sin(h.yaw) > 0 ? 0.6 : -0.6);
  return out;
}

const NONE = { fwd: 0, side: 0, up: 0, down: 0, boost: false };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// how deep into the edge’s wind a point is: 0 inside `soft`, 1 at `hard`
export function edgeOf([x, z], edge) {
  if (!edge) return 0;
  const m = Math.max(Math.abs(x), Math.abs(z));
  return clamp((m - edge.soft) / (edge.hard - edge.soft), 0, 1);
}

// down gently from `gap` metres over the floor: the brake on, a steady
// sink that eases near the floor, slow enough at the touch to land
export function settle(h, gap) {
  return { fwd: h.spd > 2 ? -1 : 0, side: 0, up: 0, down: gap > 8 ? 1 : gap > 2 ? 0.7 : 0.45, boost: false };
}

export function stepBroom(h, input = NONE, dt, { floorAt = () => 0, solids = [], steep = null, edge = null, glide = false } = {}) {
  let r = { ...h, p: [...h.p], ev: [] };
  let left = dt;
  const env = { floorAt, solids, steep, edge, glide };
  while (left > 1e-9) {
    const d = Math.min(STEP, left);
    left -= d;
    r = slice(r, input, d, env);
    if (r.mode === 'ground') break;
  }
  return r;
}

function slice(h, input, dt, { floorAt, solids, steep, edge, glide }) {
  if (h.mode === 'ground') {
    // landed: Space takes you up again; anything else is the play’s (it
    // gets you off)
    if ((input.up ?? 0) > 0) return { ...h, mode: 'air', vy: BROOM.climb * 0.6, p: [h.p[0], h.p[1] + BROOM.clear, h.p[2]], ev: [...h.ev, 'takeoff'] };
    return h;
  }
  const tumbling = h.tumble > 0;
  const i = tumbling ? NONE : input;
  const fwd = clamp(i.fwd ?? 0, -1, 1);
  const side = clamp(i.side ?? 0, -1, 1);
  const vert = clamp((i.up ?? 0) - (i.down ?? 0), -1, 1);

  // speed along the broom
  let spd = h.spd;
  if (fwd > 0) {
    const want = (i.boost ? BROOM.top : BROOM.cruise) * fwd;
    spd = spd < want ? toward(spd, want, i.boost ? BROOM.boostAccel : BROOM.accel, dt) : toward(spd, want, BROOM.drag, dt);
  } else if (fwd < 0) spd = toward(spd, 0, BROOM.brake * -fwd, dt);
  else spd = toward(spd, 0, BROOM.drag, dt);

  // the bank follows the key, and the turn follows the bank (a
  // coordinated turn: g·tan(bank)/v, which a hover would make infinite,
  // so under `slowest` it is the hover’s)
  const bank = h.bank + (side * BROOM.bank - h.bank) * Math.min(1, BROOM.bankRate * dt);
  const yawRate = (-G * BROOM.charm * Math.tan(bank)) / Math.max(spd, BROOM.slowest);
  let yaw = h.yaw + yawRate * dt;
  // the edge’s wind: past `soft` it turns you home and holds you back
  const wind = edgeOf([h.p[0], h.p[2]], edge);
  if (wind > 0) {
    const home = wrap(Math.atan2(-h.p[0], -h.p[2]) - yaw);
    yaw += Math.sign(home) * Math.min(Math.abs(home), BROOM.wind * wind * dt);
    spd = toward(spd, Math.min(spd, BROOM.top * (1 - 0.6 * wind)), BROOM.brake * wind, dt);
  }
  const lean = h.lean + ((fwd > 0 ? (i.boost ? 1 : 0.6) : fwd < 0 ? -0.4 : 0) * BROOM.lean - h.lean) * Math.min(1, 3 * dt);

  // a sink low with W let go flares off the broom’s way, so it lands
  const gap = h.gap ?? Infinity;
  if (!tumbling && vert < 0 && fwd <= 0 && gap < BROOM.flareGap) spd = toward(spd, 0, BROOM.flare, dt);

  // up and down, the air thinning toward the ceiling, a sink cushioned near the floor
  let want = sinkFor(vert, i.boost, gap);
  const under = BROOM.ceiling - h.p[1];
  if (want > 0) want *= clamp(under / BROOM.thin, 0, 1);
  if (under < 0) want = Math.min(want, under);
  let vy = tumbling ? h.vy - G * 0.35 * dt : toward(h.vy, want, BROOM.vAccel, dt);
  // gliding, a dive (W held as you sink) gathers speed (up to flat out) and a climb past a cruise gives it back
  if (glide && !tumbling && vy < -0.5 && spd > 2 && fwd > 0) spd = Math.min(Math.max(spd, BROOM.top), spd + -vy * BROOM.dive * dt);
  else if (glide && !tumbling && vy > 0.5 && spd > BROOM.cruise) spd = Math.max(BROOM.cruise, spd - vy * BROOM.climbCost * dt);

  const p = [h.p[0] + Math.sin(yaw) * spd * dt, h.p[1] + vy * dt, h.p[2] + Math.cos(yaw) * spd * dt];
  const ev = [...h.ev];
  const roll = tumbling ? h.roll + 9 * dt : 0;
  const tumble = Math.max(0, h.tumble - dt);
  if (tumbling && tumble === 0) ev.push('steady');

  // the floor: the ground (or a deck near your height), or the top of
  // something standing that you were over; slow onto it where it’s flat and
  // you land, fast down onto it and you tumble, along it and you skim it
  let floor = floorAt(p[0], p[2], p[1]);
  let flat = !steep?.(p[0], p[2], p[1]);
  for (const s of solids) {
    const top = s.y1 ?? Infinity;
    if (top === Infinity || h.p[1] < top - 0.05 || !over(p, s)) continue;
    if (top > floor) {
      floor = top;
      flat = Boolean(s.flat);
    }
  }
  if (p[1] < floor + BROOM.clear) {
    // (straight down hard, or steeply at speed: a dive into the ground)
    if (!tumbling && (vy < -BROOM.slam || (vy < -4.5 && spd > 12 && -vy > spd * 0.3))) {
      p[1] = floor + BROOM.clear;
      return { ...hit({ ...h, p, yaw, spd, vy: 0, bank, lean, roll, wind, ev }), vy: 2.5, gap: BROOM.clear, ev: [...ev, 'crash'] };
    }
    if (vy <= 0 && spd < BROOM.land && !tumbling && flat) {
      return { ...h, p: [p[0], floor, p[2]], yaw, spd: 0, vy: 0, bank: 0, lean: 0, mode: 'ground', tumble: 0, roll: 0, wind, gap: 0, ev: [...ev, 'land'] };
    }
    if (vy < -3) ev.push('scrape');
    p[1] = floor + BROOM.clear;
    vy = Math.max(0, vy);
  }
  const above = p[1] - floor;

  // walls, towers, stands, posts: pushed out sideways, the speed into them
  // lost (and past `crash`, tumbling back off them)
  let crashed = null;
  for (const s of solids) {
    if (p[1] < (s.y0 ?? -Infinity) || p[1] > (s.y1 ?? Infinity) + (s.cone ?? 0)) continue;
    const out = pushOut(p, s);
    if (!out) continue;
    p[0] += out[0];
    p[2] += out[2];
    const n = Math.hypot(out[0], out[2]);
    if (n < 1e-9) continue;
    const into = -(Math.sin(yaw) * out[0] + Math.cos(yaw) * out[2]) / n;
    const vn = spd * Math.max(0, into);
    if (vn > BROOM.crash && !tumbling) crashed = [out[0] / n, 0, out[2] / n];
    if (vn > 4 || spd > 6) ev.push('bump');
    spd = Math.max(0, spd - vn * 0.8);
  }
  if (crashed) {
    // (off the wall the way it faces, the heading turned back from it)
    const away = Math.atan2(crashed[0], crashed[2]);
    const r = hit({ ...h, p, yaw, spd: spd + 6, vy, bank, lean, roll, wind, gap: above, ev: [...ev, 'crash'] });
    return { ...r, yaw: wrap(away + (wrap(yaw - away) > 0 ? 0.5 : -0.5)), vy: Math.min(vy, 0) - 1 };
  }

  // the hard edge, which the wind should never let you reach
  if (edge) {
    p[0] = clamp(p[0], -edge.hard, edge.hard);
    p[2] = clamp(p[2], -edge.hard, edge.hard);
  }
  return { ...h, p, yaw, spd, vy, bank, lean, tumble, roll, wind, gap: above, ev };
}

// a solid is a cylinder { x, z, r }, a box { x0, x1, z0, z1 } or a turned
// box { x, z, w, d, turn } (with optional y0, y1, a cone over y1); the push
// that takes the rider out of it at its height, or null
const centre = (s) => (s.at ? s.at : [s.x, s.z]);
const shrink = (s, y) => (s.cone && y > (s.y1 ?? Infinity) ? Math.max(0, 1 - (y - s.y1) / s.cone) : 1);

// whether a point is over a solid’s footprint (its top under it, for the floor)
function over(p, s) {
  if (s.r != null) {
    const [cx, cz] = centre(s);
    return Math.hypot(p[0] - cx, p[2] - cz) <= s.r;
  }
  if (s.w != null) {
    const [u, v] = local(p, s);
    return Math.abs(u) <= s.w / 2 && Math.abs(v) <= s.d / 2;
  }
  return p[0] >= s.x0 && p[0] <= s.x1 && p[2] >= s.z0 && p[2] <= s.z1;
}
// a point in a turned box’s own frame: u along its width, v along its depth
function local(p, s) {
  const c = Math.cos(s.turn ?? 0);
  const sn = Math.sin(s.turn ?? 0);
  const dx = p[0] - s.x;
  const dz = p[2] - s.z;
  return [dx * c - dz * sn, dx * sn + dz * c];
}

function pushOut(p, s) {
  const R = BROOM.r;
  const k = shrink(s, p[1]);
  if (s.r != null) {
    const [cx, cz] = centre(s);
    const dx = p[0] - cx;
    const dz = p[2] - cz;
    const d = Math.hypot(dx, dz);
    const min = s.r * k + R;
    if (d >= min) return null;
    if (d < 1e-6) return [min, 0, 0];
    return [(dx / d) * (min - d), 0, (dz / d) * (min - d)];
  }
  if (s.w != null) {
    const [u, v] = local(p, s);
    const hw = (s.w / 2) * k + R;
    const hd = (s.d / 2) * k + R;
    if (Math.abs(u) >= hw || Math.abs(v) >= hd) return null;
    // (out the nearer side, back into the world’s frame)
    const du = hw - Math.abs(u);
    const dv = hd - Math.abs(v);
    const [lu, lv] = du < dv ? [Math.sign(u || 1) * du, 0] : [0, Math.sign(v || 1) * dv];
    const c = Math.cos(s.turn ?? 0);
    const sn = Math.sin(s.turn ?? 0);
    return [lu * c + lv * sn, 0, -lu * sn + lv * c];
  }
  if (p[0] < s.x0 - R || p[0] > s.x1 + R || p[2] < s.z0 - R || p[2] > s.z1 + R) return null;
  const outs = [
    [s.x0 - R - p[0], 0, 0],
    [s.x1 + R - p[0], 0, 0],
    [0, 0, s.z0 - R - p[2]],
    [0, 0, s.z1 + R - p[2]],
  ];
  return outs.reduce((a, b) => (Math.abs(a[0] + a[2]) <= Math.abs(b[0] + b[2]) ? a : b));
}

// The flying lesson (quest 2): on the lawn with Madam Hooch, the broom on
// the grass beside you. E and “Up”: it jumps to your hand. E again: you’re
// on it. Then three rings round the lawn, in order, and down again by her.
// A ring is { p: [x, y, z] (its middle), yaw (the way through it faces),
// r }; a rider goes through it when the step from `from` to `to` crosses
// its plane inside it, either way.
//
//   LESSON, ringsRound(centre, { radius, height }) → three rings
//   newLesson(rings) → { step: 'up' | 'mount' | 'rings' | 'land' | 'done', ring }
//   lessonAct(lesson) → the lesson after E (Up, or mount)
//   lessonFly(lesson, from, to, landed) → { lesson, what }
//   through(ring, from, to) → whether that step went through it

export const LESSON = { points: 10, ringR: 3.2, near: 12 };
export const HOOCH = {
  up: 'Right hand over your broom, and say it like you mean it.',
  caught: 'Good. Now, mount, and grip with your knees.',
  rings: 'Three rings round the lawn. In order, if you please.',
  ring: 'Through. Next one.',
  land: 'Lovely. Down you come, gently, by me.',
  done: 'Well flown. Ten points, and the broom is yours to borrow.',
};

export function ringsRound([cx, cy, cz], { radius = 40, height = 8 } = {}) {
  return [0, 1, 2].map((i) => {
    const a = (i * 2 * Math.PI) / 3;
    // (each ring faces along the circle, so the course is a lap)
    return { p: [cx + Math.sin(a) * radius, cy + height + i * 3, cz + Math.cos(a) * radius], yaw: a + Math.PI / 2, r: LESSON.ringR };
  });
}

export function through(ring, from, to) {
  const n = [Math.sin(ring.yaw), 0, Math.cos(ring.yaw)];
  const side = (p) => (p[0] - ring.p[0]) * n[0] + (p[2] - ring.p[2]) * n[2];
  const a = side(from);
  const b = side(to);
  if (a === b || Math.sign(a) === Math.sign(b)) return false;
  const k = a / (a - b);
  const x = from[0] + (to[0] - from[0]) * k - ring.p[0];
  const y = from[1] + (to[1] - from[1]) * k - ring.p[1];
  const z = from[2] + (to[2] - from[2]) * k - ring.p[2];
  return Math.hypot(x, y, z) <= ring.r;
}

export const newLesson = (rings) => ({ rings, step: 'up', ring: 0 });

export function lessonAct(l) {
  if (l.step === 'up') return { lesson: { ...l, step: 'mount' }, what: 'up', says: HOOCH.caught };
  if (l.step === 'mount') return { lesson: { ...l, step: 'rings' }, what: 'mount', says: HOOCH.rings };
  return { lesson: l, what: null, says: null };
}

export function lessonFly(l, from, to, landed = false) {
  if (l.step === 'rings' && through(l.rings[l.ring], from, to)) {
    const ring = l.ring + 1;
    return ring >= l.rings.length ? { lesson: { ...l, ring, step: 'land' }, what: 'ring', says: HOOCH.land } : { lesson: { ...l, ring }, what: 'ring', says: HOOCH.ring };
  }
  if (l.step === 'land' && landed) return { lesson: { ...l, step: 'done' }, what: 'done', says: HOOCH.done };
  return { lesson: l, what: null, says: null };
}

export const lessonResult = (l) => (l.step === 'done' ? { type: 'lesson', id: 'flying', done: true, points: LESSON.points } : null);

// the bot’s line through the rings: to a point ten metres before the
// next one, square on, then through it to ten metres past; then down
export function lessonBot(l, rider) {
  if (l.step === 'up' || l.step === 'mount') return { act: true };
  if (l.step === 'done') return {};
  if (l.step === 'land') return { fwd: rider.spd > 2 ? -1 : 0, down: 1 };
  const g = l.rings[l.ring];
  const n = [Math.sin(g.yaw), 0, Math.cos(g.yaw)];
  const d = [rider.p[0] - g.p[0], rider.p[1] - g.p[1], rider.p[2] - g.p[2]];
  const s = d[0] * n[0] + d[2] * n[2];
  const side = s >= 0 ? 1 : -1;
  const lateral = Math.hypot(d[0] - n[0] * s, d[2] - n[2] * s);
  const lined = lateral < 1.2 && Math.abs(d[1]) < 1.5 && Math.abs(s) < 11;
  const k = lined ? -side * 10 : side * 10;
  const target = [g.p[0] + n[0] * k, g.p[1], g.p[2] + n[2] * k];
  const to = [target[0] - rider.p[0], target[1] - rider.p[1], target[2] - rider.p[2]];
  const diff = Math.atan2(Math.sin(Math.atan2(to[0], to[2]) - rider.yaw), Math.cos(Math.atan2(to[0], to[2]) - rider.yaw));
  const flat = Math.hypot(to[0], to[2]);
  const vert = Math.max(-1, Math.min(1, to[1] / 2));
  return { fwd: Math.abs(diff) > 0.8 ? 0 : Math.min(1, flat / 20 + 0.25), side: Math.max(-1, Math.min(1, -diff * 2)), up: Math.max(0, vert), down: Math.max(0, -vert) };
}

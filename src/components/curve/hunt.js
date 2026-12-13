// The Gazorpians hunting you in the Central Finite Curve (piece 2 of its
// design): fly near Gazorpazorp and a pack of their ships comes out of a
// portal ahead of you and closes in round you, the lead weaving across your
// way ahead to cut you off, the others flanking you, one either side (where
// the chase camera sees them: behind you they'd be behind it). There is no
// fighting in the Curve yet, so they only chase: open the throttle and you
// can lose them (they fly no faster than HUNT.top, slower than a boost), or
// they give up after HUNT.chase seconds; either way a portal opens ahead of
// them and they're gone into it. Go through a portal yourself, or land, and
// they're lost at once. They rest HUNT.rest seconds before they come again.
// Pure numbers, tested in Node; fleet.js draws them.
//
// createHunt() → { update(dt, t, ship, nose, { home, away }) → state, state }
//   ship { x, y, z, speed }, nose a unit [x, y, z]; home: Gazorpazorp's place
//   ({ at, r }); away: the ship's gone through a portal or is landing.
//   state { phase: 'idle' | 'come' | 'on' | 'leave', ships: [{ at, dir }],
//   portal: { at, normal, k } | null, said: 'come' | 'lost' | 'gave' | null }
//   (`said` for one frame: what Rick and Morty have to say about it)
// slotOf(ship, nose, i, t) → [x, y, z]: where the i-th hunter means to be

const { hypot, sin, min, max } = Math;

export const HUNT = Object.freeze({
  reach: 140, // past Gazorpazorp's surface, how near brings them
  rest: 75, // seconds before they come again
  pack: 3,
  come: 1.4, // seconds out of their portal
  leave: 1.5, // and into the next
  chase: 30, // seconds they keep it up
  ahead: 9, // how far ahead of you the lead means to fly
  flank: 3.4, // how far out to either side the others do
  forward: 3.5, // and how far ahead of your middle (where the chase camera sees them)
  out: 30, // how far ahead (and a third of that out to one side) their portal opens
  weave: 0.9, // how far each weaves
  top: 8.5, // their best speed (a boost is 12)
  lose: 70, // how far behind they've lost you
  r: 2.2, // their portal's radius
});

const smooth = (k) => {
  const v = k < 0 ? 0 : k > 1 ? 1 : k;
  return v * v * (3 - 2 * v);
};
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (v) => {
  const l = hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const right = (nose) => unit(Math.abs(nose[1]) > 0.95 ? cross(nose, [1, 0, 0]) : cross([0, 1, 0], nose));
const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// round the ship: the lead ahead, weaving across its way, the others out to
// either side a little ahead, each bobbing on a clock of its own
export function slotOf(ship, nose, i, t) {
  const side = i === 0 ? 0 : i % 2 ? -1 : 1;
  const row = Math.ceil(i / 2);
  const r = right(nose);
  const up = cross(nose, r);
  const at = add([ship.x, ship.y, ship.z], nose, i === 0 ? HUNT.ahead : HUNT.forward - (row - 1) * 2.5);
  const across = i === 0 ? 2 * HUNT.weave * sin(t * 1.1) : side * (HUNT.flank + (row - 1) * 2.5) + HUNT.weave * sin(t * 1.3 + i * 2.1);
  // (a little under your line: the chase camera looks down over you, so level with you is high on the screen)
  return add(add(at, r, across), up, (i === 0 ? -0.2 : -0.6) + 0.5 * HUNT.weave * sin(t * 0.9 + i * 1.7));
}

export function createHunt() {
  const state = { phase: 'idle', ships: [], portal: null, said: null };
  let since = 0; // (when the phase began)
  let restUntil = 0;
  let from = null; // (where they came out, or where they go in)
  const toward = (s, goal, most) => {
    const d = dist(s.at, goal);
    if (d < 1e-6) return;
    const go = min(d, most);
    s.dir = unit([goal[0] - s.at[0], goal[1] - s.at[1], goal[2] - s.at[2]]);
    s.at = add(s.at, s.dir, go);
  };
  const end = (t, said) => {
    state.phase = 'idle';
    state.ships = [];
    state.portal = null;
    state.said = said;
    restUntil = t + HUNT.rest;
  };
  return {
    state,
    update(dt, t, ship, nose, { home = null, away = false } = {}) {
      state.said = null;
      const at = [ship.x, ship.y, ship.z];
      const step = max(0, Number(dt) || 0);
      if (away && state.phase !== 'idle') {
        end(t, 'lost');
        return state;
      }
      if (state.phase === 'idle') {
        if (away || !home || t < restUntil || dist(at, home.at) > home.r + HUNT.reach) return state;
        // out of a portal ahead of the ship and off to one side, facing back at it
        from = add(add(at, nose, HUNT.out), right(nose), HUNT.out / 3);
        const back = unit([at[0] - from[0], at[1] - from[1], at[2] - from[2]]);
        state.phase = 'come';
        since = t;
        state.portal = { at: from, normal: back, k: 0 };
        state.ships = Array.from({ length: HUNT.pack }, () => ({ at: from, dir: back }));
        state.said = 'come';
        return state;
      }
      const age = t - since;
      if (state.phase === 'come') {
        state.portal.k = age < HUNT.come ? smooth(age / 0.45) : 1 - smooth((age - HUNT.come) / 0.35);
        // they ease out of it toward their places, no faster than their best
        state.ships.forEach((s, i) => toward(s, slotOf(ship, nose, i, t), HUNT.top * 1.4 * step));
        if (age > HUNT.come + 0.35) {
          state.phase = 'on';
          state.portal = null;
          since = t;
        }
        return state;
      }
      if (state.phase === 'on') {
        // (nose mostly the way you fly, turned a little the way each weaves: held in its place, its own small moves would have it crabbing)
        state.ships.forEach((s, i) => {
          toward(s, slotOf(ship, nose, i, t), HUNT.top * step);
          s.dir = unit(add(nose, s.dir, 0.35));
        });
        const lost = dist(state.ships[0].at, at) > HUNT.lose;
        if (lost || age > HUNT.chase) {
          // a portal ahead of the lead, and away into it
          from = add(state.ships[0].at, state.ships[0].dir, HUNT.ahead * 1.5);
          state.phase = 'leave';
          since = t;
          state.portal = { at: from, normal: state.ships[0].dir, k: 0 };
          state.said = lost ? 'lost' : 'gave';
        }
        return state;
      }
      // leaving: into the portal ahead of them, then it shuts
      state.portal.k = age < HUNT.leave ? smooth(age / 0.45) : 1 - smooth((age - HUNT.leave) / 0.35);
      state.ships.forEach((s) => toward(s, from, HUNT.top * 1.6 * step));
      if (age > HUNT.leave + 0.35) end(t, null);
      return state;
    },
  };
}

// how much of a hunter shows: none inside its portal, all once a length out of it
export const shownBy = (s, portal) => (portal ? min(1, dist(s.at, portal.at) / 1.5) : 1);

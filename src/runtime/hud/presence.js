// What the quiet flight HUD has out, frame by frame: the thin core is always
// there (the crosshair, the radar, the shields and the speed); the guns, the
// powers and the kills come out for a fight and go six seconds after it, the
// target's card while there's a lock and two seconds after, and the shields'
// warning under 35 %. Stepped by the flight HUD's writer (flight/flightHud.js)
// from the frame's record, and poked by a fight key (FlightHud.jsx). Pure, and
// nothing is made per frame: one record, filled in place.
//
// Beside the three flags (quiet.css reads them), the fight's one state, from a
// closed list (the combat UI's design, §3.2): calm (nothing after you, nothing
// picked), alert (a hostile in range, a missile on you or a pick held, and the
// two seconds after a fight), fight (a shot by you or at you in the last six
// seconds, or a fight key), critical (a fight or alert with the shields under
// 35 %, a system out or a missile on you) and down (your ship is lost). Every
// part the design names says in SHOWS the least state it shows in and, if it
// gives way in a fight, the state it leaves at; no part decides for itself.
//
//   createPresence({ fightMs, lockMs, alertMs, low, out }) → { state, step(now, input) → state, poke(now), reset() }
//     input: { threats (the hostiles with an arrow), hit, kill (a shot of yours, this frame),
//              lock (a lock held), shields (0–1, or null with none: on foot),
//              systems (the least share of the ship's systems, 0–1, or null: none read),
//              missile (a missile on you), lost (your ship is lost) }
//     state: { fight, target, low, state }
//   FIGHT_MS, LOCK_MS, ALERT_MS: how long each stays out after its cause; LOW: the shields' warning;
//   OUT: a system out under this share (the lamps' red line, flight/frame.js's LAMP.red)
//   STATES: the closed list, in order; PARTS: the parts the design names
//   SHOWS: { [part]: { from, until } }: the least state a part shows in, and the state it leaves at (null: never)
//   shows(part, state): whether a part shows in a state; nothing shows in down
//   ENTER_MS, LEAVE_MS: how long a part takes to come in and to leave, for the sheets
//   AWAY: { [state]: 'nav help …' }: the parts that give way and are away in each state, for the map's data-away
// The designs: docs/superpowers/specs/2026-11-18-quiet-hud-design.md,
// docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md (§3.2, §3.10).

export const FIGHT_MS = 6000;
export const LOCK_MS = 2000;
export const ALERT_MS = 2000;
export const LOW = 0.35;
export const OUT = 0.25;
export const ENTER_MS = 150;
export const LEAVE_MS = 400;

export const STATES = Object.freeze(['calm', 'alert', 'fight', 'critical', 'down']);
const RANK = Object.freeze({ calm: 0, alert: 1, fight: 2, critical: 3 });

// a row a part the design names: the reticle, the navigation's marks (the star under the nose, the way to go), the
// pick and its tag, the plot, the powers, the caution line, the voice line, the crew's faces, the help, the hold, the
// view switch, the jump's mark, the law's words, the height's strip, the mark of a foe on your tail, a battle's caption, the throttle's
// arc and the name of the guns in hand
const row = (from, until = null) => Object.freeze({ from, until });
export const SHOWS = Object.freeze({
  reticle: row('calm'),
  nav: row('calm', 'fight'),
  pick: row('alert'),
  plot: row('calm'), // (a ghost in calm: the sheet draws it so)
  powers: row('alert'),
  caution: row('alert'),
  voice: row('calm'),
  faces: row('calm', 'fight'),
  help: row('calm', 'alert'),
  hold: row('calm', 'fight'),
  view: row('calm', 'fight'),
  jump: row('calm', 'alert'),
  law: row('calm', 'fight'),
  height: row('calm', 'fight'), // (the height's strip: the design's §4.10, back in calm)
  tail: row('alert'), // (the mark of a foe on your tail)
  objective: row('alert'), // (a battle's one caption)
  throttle: row('calm'), // (the throttle's arc and the guns' line in hand: each shown by its own change, which the sheet
  guns: row('calm'), //    handles; the table only says where they may)
});
export const PARTS = Object.freeze(Object.keys(SHOWS));

// a state → the parts that give way and are away in it, as one string (the map root's data-away, which a sheet reads
// by part: `[data-away~='nav']`), so no sheet decides by a state for itself
export const AWAY = Object.freeze(Object.fromEntries(STATES.map((s) => [s, PARTS.filter((p) => SHOWS[p].until !== null && !shows(p, s)).join(' ')])));

export function shows(part, state) {
  const r = SHOWS[part];
  const n = RANK[state];
  if (!r || n === undefined) return false;
  return n >= RANK[r.from] && (r.until === null || n < RANK[r.until]);
}

export function createPresence({ fightMs = FIGHT_MS, lockMs = LOCK_MS, alertMs = ALERT_MS, low = LOW, out = OUT } = {}) {
  const state = { fight: false, target: false, low: false, state: 'calm' };
  // (when each was last seen: -Infinity for never. fought is the flag's, threats counted; shot is the state's, a shot
  // by you or at you; alerted, a hostile in range, a missile on you or a pick held)
  let fought = -Infinity;
  let locked = -Infinity;
  let shot = -Infinity;
  let alerted = -Infinity;
  let shields = NaN; // (last frame's, to see them fall: NaN for none)
  const reset = () => {
    fought = -Infinity;
    locked = -Infinity;
    shot = -Infinity;
    alerted = -Infinity;
    shields = NaN;
    state.fight = false;
    state.target = false;
    state.low = false;
    state.state = 'calm';
  };
  return {
    state,
    reset,
    poke(now) {
      fought = now;
      shot = now;
    },
    step(now, input) {
      const s = input.shields;
      const has = typeof s === 'number' && Number.isFinite(s);
      const fired = input.hit || input.kill || (has && s < shields);
      if (input.threats > 0 || fired) fought = now;
      if (fired) shot = now;
      if (input.lock) locked = now;
      if (input.threats > 0 || input.missile || input.lock) alerted = now;
      shields = has ? s : NaN;
      state.fight = now - fought <= fightMs;
      state.target = now - locked <= lockMs;
      state.low = has && s < low;
      // (the state: a fight falls to alert after its six seconds, and alert to calm two after its cause, or the fight)
      const sys = input.systems;
      const fighting = now - shot <= fightMs;
      const alert = now - alerted <= alertMs || now - shot <= fightMs + alertMs;
      const dire = state.low || (typeof sys === 'number' && sys < out) || Boolean(input.missile);
      state.state = input.lost ? 'down' : !alert ? 'calm' : dire ? 'critical' : fighting ? 'fight' : 'alert';
      return state;
    },
  };
}

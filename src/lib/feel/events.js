// What a thing in a fight feels like, besides being seen: one table, a row a
// kind of event, each channel a line in the event's weight (a + b × weight,
// both at least nought, a + b within the channel's cap), so no scene holds a
// number of its own (the combat UI's design, §5, §7.5 and §8). Pure: no three,
// no React. The shake is lib/three/feel.js's trauma, the kick is ./kick.js's,
// the rumble ./rumble.js's; the pause and the slow are the fight's clock.
//
//   feelOf(kind, weight, settings) → { kind, shake, kick: { deg, at }, pause, slow: { scale, ms },
//                                      rumble: { strong, weak, ms, pulses, gap } | null,
//                                      film: { ev, ms, vignette } | null }
//     kind: one of KINDS (anything else throws); weight: 0–1, clamped (what it cannot read is nought)
//     settings: { shake, flash, pause, rumble } each 0–1 (1 when not said), and reduced (motion reduced:
//       no shake and no kick; the pause and the slow stay, as lib/three/feel.js has the hitstop)
//     shake: trauma to add (feel.trauma); kick: degrees and what it points at ('hit', 'clash' or 'none');
//     pause: ms the fight's clock holds; slow: the clock's scale and for how long (scale 1, ms 0: none, and
//       always so when its length comes out at nought);
//     rumble: a pad's two motors (0–1), a pulse's length in ms, how many pulses and the gap between;
//     film: an exposure step (EV, at most nought), its length, and the vignette drawn in (0–1)
//   KINDS: the closed list; TABLE: the rows; CAPS: what no output passes; clamp01(v);
//   bySize(size): a kill's weight by its target's size, nought for a fighter (1) to one from 4
// The proof of the caps and of reduced motion: proofs/Proofs/FeelTable.lean.

export const CAPS = Object.freeze({
  shake: 1, // (lib/three/feel.js's trauma is held to 1)
  kick: 1, // degrees
  pause: 150, // ms
  slowMs: 600,
  slowScale: 0.5, // (the slowest the clock is made to run)
  rumble: 1, // (the Gamepad API's magnitudes)
  rumbleMs: 1000, // a pulse
  pulses: 2,
  ev: 0.3, // (an exposure step down, at most)
  filmMs: 200,
  vignette: 0.1,
});

const NONE = Object.freeze([0, 0]);
const line = (a, b = 0) => Object.freeze([a, b]);
const freeze = (o) => Object.freeze(o);
// (a row: what isn't said is nought)
const row = ({ shake = NONE, kick = NONE, at = 'none', pause = NONE, slow = { scale: 1, ms: NONE }, rumble = null, film = null }) =>
  freeze({
    shake,
    kick,
    at,
    pause,
    slow: freeze(slow),
    rumble: freeze({ strong: NONE, weak: NONE, ms: NONE, pulses: 1, gap: 0, ...rumble }),
    film: freeze({ ev: NONE, ms: NONE, vignette: NONE, ...film }),
  });

// The design's numbers where it gives them (§5's table, §7.5), the kick's floors the lane manager's (#3001, 7800276851:
// a kick under about two pixels at 1080p is not seen); the rest are this table's, said in its pull request.
export const TABLE = freeze({
  // ship against ship
  shieldsStruck: row({ kick: line(0.1, 0.15), at: 'hit', rumble: { weak: line(0.2, 0.3), ms: line(40) } }),
  hullStruck: row({ shake: line(0, 0.7), kick: line(0.25, 0.4), at: 'hit', rumble: { strong: line(0.4, 0.5), weak: line(0.2, 0.3), ms: line(80) }, film: { ev: line(0.15), ms: line(80) } }),
  systemOut: row({ rumble: { strong: line(0.35, 0.25), ms: line(1000) } }),
  shieldsGone: row({ rumble: { strong: line(0.5), weak: line(0.5), ms: line(70), pulses: 2, gap: 70 } }),
  critical: row({ film: { vignette: line(0.06) } }),
  missileOn: row({ rumble: { strong: line(0.1), weak: line(0.4), ms: line(50) } }),
  blastNear: row({ shake: line(0.1, 0.9), rumble: { strong: line(0.1, 0.8), weak: line(0.1, 0.5), ms: line(120, 200) } }),
  shotLands: row({ rumble: { weak: line(0.2), ms: line(15) } }),
  kill: row({ shake: line(0.2), pause: line(60, 40), rumble: { strong: line(0.6), weak: line(0.4), ms: line(60) } }),
  lost: row({ shake: line(0.9), pause: line(90), slow: { scale: 0.5, ms: line(600) }, rumble: { strong: line(1), weak: line(0.6), ms: line(900) } }),
  // a crash into a rock, a body or a ram (heavier than a bolt), and a glance off one or a bump (lighter): rows added
  // so each map's shake keeps its strength (the manager's rule for moving them onto the table)
  crash: row({ shake: line(0.5, 0.4), rumble: { strong: line(0.6, 0.4), weak: line(0.3), ms: line(120, 180) } }),
  glance: row({ shake: line(0, 0.6), rumble: { weak: line(0.1, 0.3), ms: line(40) } }),
  // a controller on a sheet (the game UX and UI lane's menus): a confirm and a refusal, felt in the hand alone
  sheetConfirm: row({ rumble: { weak: line(0.25), ms: line(25) } }),
  sheetRefuse: row({ rumble: { strong: line(0.35), weak: line(0.2), ms: line(45), pulses: 2, gap: 45 } }),
  // sabers on foot
  parry: row({ kick: line(0.15, 0.2), at: 'clash', pause: line(60, 40), rumble: { strong: line(0.2), weak: line(0.7), ms: line(30) } }),
  perfectParry: row({ kick: line(0.4), at: 'clash', pause: line(100), rumble: { strong: line(0.3), weak: line(1), ms: line(30) } }),
  guardBroken: row({ shake: line(0.1, 0.2), kick: line(0.4), at: 'clash', slow: { scale: 0.6, ms: line(250) }, rumble: { strong: line(0.7), weak: line(0.3), ms: line(150) } }),
  hitOnYou: row({ shake: line(0, 0.5), kick: line(0, 0.5), at: 'hit', rumble: { strong: line(0.2, 0.6), weak: line(0.4), ms: line(90) } }),
  finisher: row({ shake: line(0.3), pause: line(80), rumble: { strong: line(1), weak: line(0.6), ms: line(200) } }),
  // a capital ship of yours (the capital lane's events): a section of her breaking, a heavy bolt striking her (a hull
  // strike at her scale: a smaller kick, a longer rumble) and a fighter launched from her bay. All this table's own.
  sectionLost: row({ shake: line(0.4, 0.5), rumble: { strong: line(0.5, 0.4), weak: line(0.1), ms: line(600, 300) } }),
  heavyBolt: row({ shake: line(0.1, 0.3), kick: line(0, 0.2), at: 'hit', rumble: { strong: line(0.3, 0.4), weak: line(0.2), ms: line(150, 150) } }),
  fighterLaunched: row({ rumble: { weak: line(0.25), ms: line(40) } }),
});
export const KINDS = Object.freeze(Object.keys(TABLE));

// a kill's weight by the target's size (the size its rules give it: a fighter 1, the hunters' heaviest 4)
export const bySize = (size) => clamp01((size - 1) / 3);

export const clamp01 = (v) => (typeof v === 'number' && v > 0 ? (v < 1 ? v : 1) : 0);
// (a setting: 1 when not said)
const setting = (v) => (v === undefined || v === null ? 1 : clamp01(v));
// (a channel's line at a weight, scaled by its setting, never past its cap: the table's own test and the proof hold
// that the min never bites)
const at = ([a, b], w, s, cap) => Math.min(cap, (a + b * w) * s);

// (a slow at nought length is no slow: its scale 1, so a caller that reads the scale alone is never slowed by a
// setting turned off)
const slowOf = (sl, w, pause) => {
  const ms = at(sl.ms, w, pause, CAPS.slowMs);
  return { scale: ms > 0 ? sl.scale : 1, ms };
};

export function feelOf(kind, weight, settings = {}) {
  const r = TABLE[kind];
  if (!r) throw new Error(`feelOf: no kind ${kind}`);
  const w = clamp01(weight);
  const moves = settings.reduced ? 0 : 1;
  const shake = setting(settings.shake) * moves;
  const flash = setting(settings.flash);
  const pause = setting(settings.pause);
  const rumble = setting(settings.rumble);
  const rr = r.rumble;
  const strong = at(rr.strong, w, rumble, CAPS.rumble);
  const weak = at(rr.weak, w, rumble, CAPS.rumble);
  const rms = at(rr.ms, w, 1, CAPS.rumbleMs);
  const f = r.film;
  const ev = at(f.ev, w, flash, CAPS.ev);
  const fms = at(f.ms, w, 1, CAPS.filmMs);
  const vignette = at(f.vignette, w, flash, CAPS.vignette);
  return {
    kind,
    shake: at(r.shake, w, shake, CAPS.shake),
    kick: { deg: at(r.kick, w, shake, CAPS.kick), at: r.at },
    pause: at(r.pause, w, pause, CAPS.pause),
    slow: slowOf(r.slow, w, pause),
    rumble: (strong > 0 || weak > 0) && rms > 0 ? { strong, weak, ms: rms, pulses: Math.min(CAPS.pulses, rr.pulses), gap: rr.gap } : null,
    film: ev > 0 || vignette > 0 ? { ev: ev > 0 ? -ev : 0, ms: fms, vignette } : null,
  };
}

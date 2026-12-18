// The jump's timeline in ms, shared by the 2D and 3D versions so either can
// stand in for the other without App noticing (see Hyperspace.jsx).
export const T = { drift: 450, jump: 1150, flash: 1300, tunnel: 1950, end: 2450 };

export const ease = (t) => t * t * (3 - 2 * t);
export const clamp = (t) => Math.max(0, Math.min(1, t));

// How fast the ship is going: a slow drift, a hard acceleration, cruise in
// the tunnel, then a quick stop. The same curve as the 2D version.
export function speedAt(t) {
  if (t < T.drift) return 0.12 + 0.25 * (t / T.drift);
  if (t < T.jump) return 0.37 + 9 * Math.pow((t - T.drift) / (T.jump - T.drift), 2.6);
  if (t < T.tunnel) return 6.5;
  return 6.5 * Math.pow(1 - clamp((t - T.tunnel) / (T.end - T.tunnel)), 3);
}

// How long the eye holds a star's light (its streak), in seconds of travel:
// a dot at first, snapping long at the jump, shrinking back on the exit.
// A jump star's look from one draw `u` (0 … 1, a Math.random()): its brightness, `glow`, many faint
// and a bright few (u^1.6, steeper than the sky's own count of three times as many a magnitude
// fainter, so the few read as bright stars and not a field of even hairlines), and its width,
// `size`, wider only for the brightest, as a lens spreads a bright star (scene.js's stars).
export function starOf(u) {
  const x = clamp(u);
  return { glow: 0.04 + 1.5 * x ** 1.6, size: 0.55 + 0.9 * x ** 3 };
}

export function exposureAt(t) {
  let s;
  if (t < T.drift) s = 1;
  else if (t < T.jump) s = 1 + 26 * ease(clamp((t - T.drift) / (T.jump - T.drift)));
  else if (t < T.tunnel) s = 18;
  else s = 1 + 17 * Math.pow(1 - clamp((t - T.tunnel) / (T.end - T.tunnel)), 2);
  return s * 0.016;
}

// How dark the view is: the departing scene stays visible while stars stretch,
// dims gently across the acceleration, then eases into full dark right as the
// streaks hit full speed and the flash ignites; full dark through the tunnel,
// then clears over the exit. The 2D jump (../Hyperspace.jsx) darkens by it too.
export const DARK_COVER = 180; // ms before T.jump when dark ramps to full
export const darkAt = (t) => {
  if (t <= T.drift) return 0;
  const coverAt = T.jump - DARK_COVER;
  if (t < coverAt) return 0.25 * ease((t - T.drift) / (coverAt - T.drift));
  if (t < T.jump) return 0.25 + 0.75 * ease((t - coverAt) / DARK_COVER);
  if (t < T.tunnel) return 1;
  return 1 - ease(clamp((t - T.tunnel) / (T.end - T.tunnel)));
};

// Whether the page is under the jump's dark: from when the final cover ease
// begins (DARK_COVER ms before T.jump) till the tunnel opens. What a world
// draws then is covered, so the overlay tells lib/screenCover.js.
export const coveredAt = (t) => t >= T.jump - DARK_COVER && t < T.tunnel;

// Whether the dark hides the page whole: from the jump, the dark total
// (darkAt is 1), till OPAQUE_LEAD before the tunnel opens. A world under it
// draws at a slower beat (lib/screenCover's opaque, runtime/coverBeat.js);
// the lead is two of its frames at 30 a second, so the tunnel opens onto a
// fresh picture. Held, the clock stays at HOLD_AT, inside it. A portal's
// crossing is never whole: its cover is the portal's own picture.
export const OPAQUE_LEAD = 100; // ms
export const opaqueAt = (t) => t >= T.jump && t < T.tunnel - OPAQUE_LEAD;

// The white flash on entry: rises fast into T.jump + 20 and drops sharply by
// T.flash + 20, so peak flash above half-power lasts <= 50 ms (<= 3 frames at 60 fps).
export function flashAt(t) {
  const riseFrom = T.jump - 50;
  const peak = T.jump + 20;
  const fallTo = T.flash + 20;
  if (t <= riseFrom || t >= fallTo) return 0;
  if (t < peak) return clamp((t - riseFrom) / (peak - riseFrom)) ** 2;
  return (1 - clamp((t - peak) / (fallTo - peak))) ** 4;
}

// The flash is the exposure blowing out and coming back, not a card laid
// over the picture: at flashAt's 1 (or the drop out's flash) the frame takes
// FLASH_STOPS stops more light, so the radial heart and streaks burn white
// first and the outer walls stay legible. exposureGain(f) -> what the flash
// pass multiplies the overlay's picture by, less one (2^(stops f) - 1);
// exposureFilter(f) -> brightness string when needed, '' when none.
export const FLASH_STOPS = 3.2;
export const exposureGain = (f) => 2 ** (FLASH_STOPS * clamp(f)) - 1;
export const exposureFilter = (f) => (exposureGain(f) < 0.005 ? '' : `brightness(${(exposureGain(f) + 1).toFixed(2)})`);

// A jump held in its tunnel: the galaxy (galaxy/scene.js) jumps between
// star systems through this same jump, and the next system is built behind
// it, so it holds the tunnel until that's done and the light-years are
// flown (or the Empire's Interdictor pulls it out short), then lets it go on
// to its exit. holdJump(most) → let go (call it once; again is harmless):
// held all the while any hold is, and let go on its own after `most` ms so
// the screen is never stuck (long: the galaxy lets go itself once out, or six
// seconds past the tunnel's length at the latest, on its own clock, which on
// a slow machine runs slower than the wall's). holdStart(now, start, encounter) → the start a running
// jump's clock should have now: past HOLD_AT (in the tunnel, after the
// flash) while held by a page or by this overlay’s rendered encounter, it stays there.
export const HOLD_AT = T.tunnel - 150;
let holds = 0;
export const jumpHeld = () => holds > 0;
export function holdJump(most = 60000) {
  holds++;
  let held = true;
  const timer = setTimeout(() => letGo(), most);
  function letGo() {
    if (!held) return;
    held = false;
    clearTimeout(timer);
    holds--;
  }
  return letGo;
}
export const holdStart = (now, start, encounter = false) => ((encounter || holds > 0) && now - start > HOLD_AT ? now - HOLD_AT : start);

// How far the tunnel's streaks have wound, dt s on at t ms in: on through
// the tunnel, but not while the jump is held there. Each turn wraps the
// streaks further round and covers more of the screen, so a tunnel held
// for the galaxy for seconds kept brightening (its mean light 81 to 140 out
// of 255 from two to seven seconds held), and its exit then dropped it at once.
export const swirlOn = (swirl, t, dt) => (t >= T.flash && t < T.tunnel && holds === 0 ? swirl + dt * 0.9 : swirl);

// A hold one page takes and the next lets go: the universe map's jump into
// the galaxy holds the tunnel until the galaxy has drawn its first frame,
// so the jump clears onto the galaxy and not onto its loading line. It's
// taken as the page changes (jumps/jumpOut.js), and galaxy/GalaxyView.jsx
// lets it go then, or as soon as the galaxy won't draw, or when its page
// goes; it lets go on its own after `most` ms if nothing does. handJump(most) holds it (a second takes the
// place of the first); letHandedGo() lets it go, harmless with none held.
let handed = null;
let progress = null; // (how far the page it’s handed to has got: below)
export function handJump(most = 8000) {
  handed?.();
  handed = holdJump(most);
  progress = null; // (the page it’s handed to hasn’t said yet)
}
export function letHandedGo() {
  const go = handed;
  handed = null;
  progress = null;
  go?.();
}
// handJumpTill(onReady, most) hands it on to a page that says it's ready
// the way `onReady(fn) → off` does (curve/ready.js's onCurveReady, called
// at once if it is already): held till then, `most` ms at most. It lets go
// only its own hold, not one handed on since in its place, and stops
// listening as it goes, so a page ready long after can't let go a later
// jump's.
export function handJumpTill(onReady, most = 8000) {
  handJump(most);
  const mine = handed;
  let off = null;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    off?.();
    if (handed === mine) letHandedGo();
  };
  const timer = setTimeout(go, most);
  off = onReady(go) ?? null;
  if (done) off?.();
}

// How far the page holding the tunnel has got (0…1), null while nobody
// says: the galaxy hands on its loading (galaxy/GalaxyView.jsx), and a
// tunnel held past PROGRESS_AFTER ms shows it as a thin line (scene.js), so
// a long wait reads as one that’s moving rather than a stuck screen. Any
// shorter and a galaxy on time would flash a line it had no need of.
export const PROGRESS_AFTER = 4000;
export function setHeldProgress(p) {
  progress = Number.isFinite(p) ? clamp(p) : null;
}
export const heldProgress = () => progress;
export const progressShown = (heldMs) => heldMs > PROGRESS_AFTER;

// A ride (jumps/styles.js’s `ride`: the ship goes through the tunnel with
// the jump) holds its tunnel RIDE seconds past its join, on a hold of its
// own (holdFor), so a galaxy already loaded still gives the ship its time in
// hyperspace; held by a page too, it lasts the longer of the two.
// The stars' streaks give way to the tunnel once the ship is in it: the films
// stretch the stars only as the jump is made, and then it is the tunnel's
// walls going by, not lines (the owner, 2026-12-13: “The hyperspace tunnel
// doesn't look like the movies just a bunch of streaks”). streaksIn(s) → how
// much of the streaks show, `s` seconds after SETTLE_AT (right after peak flash,
// T.jump + 30): whole till SETTLE.from, then easing down over 160 ms to
// SETTLE.left by SETTLE.to (~1400 ms), so streaks melt cleanly into the clouds.
export const SETTLE_AT = T.jump + 30;
export const SETTLE = Object.freeze({ from: 0.06, to: 0.22, left: 0 });
export const streaksIn = (s, settle = SETTLE) => (s > settle.from ? 1 - (1 - settle.left) * ease(clamp((s - settle.from) / (settle.to - settle.from))) : 1);

export const RIDE = 2.2;

// A jump's first frame, drawn: each version calls jumpStarted() as it
// draws it, and onJumpStart(fn) → undo hears it. A page waiting on a
// jump's dark times its fallback from there (jumps/jumpOut.js): timed from
// the click, a jump slow to start (its first frame five seconds late in a
// slow browser) had the page change before it was dark.
const starts = new Set();
export function onJumpStart(fn) {
  starts.add(fn);
  return () => starts.delete(fn);
}
export function jumpStarted() {
  for (const fn of [...starts]) fn();
}

// Whether a jump hides the page: 'coming' from the moment one is asked for
// (its overlay starting, the page not yet dark), 'hides' from its flash,
// where a page changes under it (the event's onPeak), till its way out
// begins (onExit), and 'none' otherwise, its end included. App's Lightspeed
// says so, for every style (the jump to lightspeed, Rick's portal, the Blue
// Sky), with setJumpCover; onJumpCover(fn) → undo hears each change. The
// universe HUD puts a new skin on unseen under it (universe/HudShift.jsx):
// one asked for while a jump is coming waits for its dark, so a ship that
// jumps into a world's region comes out with its HUD already changed.
let cover = 'none';
const covers = new Set();
export const jumpCover = () => cover;
export const jumpHides = () => cover === 'hides';
export function onJumpCover(fn) {
  covers.add(fn);
  return () => covers.delete(fn);
}
export function setJumpCover(next) {
  const was = cover;
  cover = next === 'coming' || next === 'hides' ? next : 'none';
  if (cover !== was) for (const fn of [...covers]) fn(cover);
}

// A running jump's start, so a stall (a frame more than STALL ms after the
// last, where lib/three/pace stops judging frames too) moves its clock on
// by `most` ms only: starved of frames (the page busy building what comes
// next), a jump on the wall's clock skipped its tunnel and cleared out at
// once; this way it waits where it was. Slower frames than that keep the
// wall's time: clamped at 50 ms, every jump below 20 frames a second
// played in slow motion, and its sound, on the wall's clock, landed its
// boom well before the flash. (A long stall can still put it a little off.)
export const STALL = 250;
export const clampStart = (start, lastNow, now, most = 50) => (now - lastNow > STALL ? start + (now - lastNow - most) : start);

// A hitch, under a stall: a frame HITCH.over times later than the usual
// (the page under the overlay mounting, a picture sent, a collection), on
// the wall's clock, moved the picture on by all of it in one frame (a
// 150 ms hitch skipped a fifth of the gate's mouth swelling). Shown instead
// as HITCH.over of the usual frame, the time held back paid back over the
// frames after it, HITCH.pay of each frame's own at most, so the jump eases
// back onto the wall's clock (and its sound) a few frames later rather than
// jumping. `usual` follows the frames drawn, slowly, and a hitch counts in
// it only as far as it was shown. ride(clock, gap) → the clock after a
// frame `gap` ms after the last: { usual, lag } (lag: ms the picture is
// behind the wall's, to take off its start). A stall is clampStart's.
export const HITCH = Object.freeze({ over: 2.5, pay: 0.5, settle: 0.1 });
export function ride(clock, gap, hitch = HITCH) {
  const usual = clock?.usual > 0 ? clock.usual : null;
  const lag = clock?.lag > 0 ? clock.lag : 0;
  if (!(gap > 0) || gap > STALL) return { usual, lag };
  if (usual === null) return { usual: gap, lag };
  const most = usual * hitch.over;
  if (gap > most) return { usual: usual + (most - usual) * hitch.settle, lag: lag + gap - most };
  return { usual: usual + (gap - usual) * hitch.settle, lag: Math.max(0, lag - gap * hitch.pay) };
}

// Whether a jump is at its peak, t ms in: under its flash, or anywhere in
// its tunnel after that (where a held jump waits), so a clock moving on
// whole frames up to a stall can't step over it. Not at the tunnel's end,
// where the intro skips to.
export const atPeak = (t) => t >= T.jump + 20 && t < T.tunnel;

// A jump whose launch the scene has played already (the ship gone up the
// line, lib/flight/jump.js): the overlay joins it at JOIN, a breath before
// its flash, so the boom and the white land as the ship goes. Started part
// way, its dark, its streaks and its glow come up over JOIN_FADE ms from
// its first frame (joinFade), rather than the page going black in a frame
// before the flash had risen over it.
export const JOIN = T.jump - 120;
export const JOIN_FADE = 110;
export const joinFade = (t, from = 0) => (from > 0 ? clamp((t - from) / JOIN_FADE) : 1);

// How long a page holds the tunnel, from the jump's start at `from` ms
// along it, so the tunnel lasts `seconds` past its own (a far jump's
// length, lib/flight/jump.js's lengthOf): to the hold point, then that.
// 0 for none: holdJump's `most`, it lets itself go.
export const holdFor = (seconds, from = 0) => (seconds > 0 ? Math.max(0, HOLD_AT - Math.max(0, from)) + seconds * 1000 : 0);

// When its tunnel starts to clear, in seconds from the jump's start at
// `from` ms along it, held `seconds` for its length: the scene's ship drops
// out then, seen through the clearing (universe/jumpRun.js). A hold let go
// late (the sky still being made) clears it from the hold point: clearAfter(0, HOLD_AT).
export const clearAfter = (seconds, from = 0) => Math.max(0, T.tunnel - Math.max(0, from)) / 1000 + (seconds > 0 ? seconds : 0);

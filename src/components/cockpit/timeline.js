// The launch, in ms from the moment you go. Every vehicle has the same
// beats, at its own pace:
//
//   0 … spool      the wind-up: the levers go forward, Artoo whistles, Rick
//                  fires the portal gun, the RV's engine catches
//   spool … peak   away: the stars stretch into lines and the tunnel, the
//                  cruiser dives for the portal, the RV drives into the night
//   peak           the flash (white, green, or the night): `onPeak` fires
//                  here, and the universe behind the cockpit is uncovered
//   peak … end     the flash clears off the universe; `onDone`
//
// A click, tap or key during the launch skips on to just before the flash.
//
// The RV has beats of its own on the long drive: at dusk its wings swing out
// of its sides (`wings`), the jets under them light (`jets`), it lifts off
// the road (`lift`), and the view cuts outside to watch it climb for space
// with Hank after it (`cut`).
//
// `cruise`: where a launch that gets there with the universe still being
// made behind it flies on, for as long as that takes (CRUISE_MOST at the
// most), instead of flashing onto a loading card: the Falcon and the X-wing
// inside the tunnel, once it has snapped round them; the cruiser through its
// portal, down the flume to the far mouth. The launch's time stands there
// while everything that moves by the clock (the tunnel, the swirl, the
// shudder) goes on; then on to the flash. The RV's long drive is wait
// enough, and has none.
//
// `least`: a cruise this launch always flies, this long at the least, with
// whatever it comes out on ready or not. The cruiser's: Rick's portal is the
// Curve's loading (lib/arrival.js), so you go through it and ride the flume a
// beat (its way through, peak − cruise, and a second inside) even onto a
// Curve already drawn. None with reduced motion, nor once skipped out of
// (leastOf).

export const PLANS = {
  falcon: { spool: 1000, peak: 3050, end: 3500, cruise: 2520 },
  xwing: { spool: 800, peak: 2850, end: 3300, cruise: 2360 },
  cruiser: { spool: 1500, peak: 3300, end: 3750, cruise: 2900, least: 1400 },
  // (the bow holds while the great ship spools up; the tunnel later, round it)
  destroyer: { spool: 1300, peak: 3400, end: 3850, cruise: 2700 },
  rv: { spool: 1100, wings: 3800, jets: 5700, lift: 7900, cut: 9300, peak: 12600, end: 13050 },
};

export const plan = (id) => PLANS[id] ?? PLANS.falcon;

export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const smooth = (t) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};

// Where a launch is: 'spool', 'go', 'out' or 'done', and how far through that
// stretch (0…1).
export function phaseAt(p, t) {
  if (t < p.spool) return { name: 'spool', k: clamp01(t / p.spool) };
  if (t < p.peak) return { name: 'go', k: clamp01((t - p.spool) / (p.peak - p.spool)) };
  if (t < p.end) return { name: 'out', k: clamp01((t - p.peak) / (p.end - p.peak)) };
  return { name: 'done', k: 1 };
}

// Skipping: on to just before the flash (never back, never past it); with
// the universe still being made (`cruise`), on to the cruise instead, where
// there is one, to fly on there rather than flash onto a loading card.
export const LEAD = 350;
export const skipTo = (p, t, { cruise = false } = {}) => Math.max(t, cruise && p.cruise != null ? p.cruise : p.peak - LEAD);

// How much longer a cruise begun at `since` (ms) goes on at `now`: none once
// the universe is made (or what else it comes out on: the Curve drawn, for
// Rick's portal) and the plan's `least` is flown, and none past CRUISE_MOST
// (the arrival's card, or the Curve's own, with its bar, takes over then).
export const CRUISE_MOST = 20000;
export const cruiseLeft = ({ since, now, made, least = 0 }) => {
  const flown = Math.max(0, now - since);
  return Math.max(0, made ? Math.min(least, CRUISE_MOST) - flown : CRUISE_MOST - flown);
};
// The cruise a launch flies whatever (its plan's `least`, ms): none with
// reduced motion, or once the launch is skipped out of (Skip, Esc), where a
// cruise is only for what's still being made.
export const leastOf = (p, { reduced = false, out = false } = {}) => (reduced || out ? 0 : (p?.least ?? 0));

// How often the cockpit draws in a cruise: as often as the launch did, at
// the screen's rate, never less. It used to draw a beat less often once its
// frames were held up, down to every fourth, to give the universe being made
// underneath the chip between: 15 frames a second in the tunnel, which the
// owner saw as the lag (2026-12-16, "while they jump and are in hyperspace
// (which should be smooth no lag it loads the world"). The making takes its
// slices between the frames instead (universe/prepFrame.js, a step a frame
// while the cruise waits on it), and a held frame is a held frame, not
// seconds of a slower tunnel.
export const cruiseCadence = (cadence) => cadence;

// The flash: crisp quadratic lift right before the peak, fast ease-out drop by the end
// so opaque white never lingers.
export function flashAt(p, t) {
  const rise = Math.min(180, (p.peak - p.spool) * 0.35);
  if (t <= p.peak - rise || t >= p.end) return 0;
  if (t < p.peak) {
    const u = clamp01((t - (p.peak - rise)) / rise);
    return u * u;
  }
  const u = clamp01((t - p.peak) / (p.end - p.peak));
  return Math.pow(1 - u, 2.8);
}

// The lines of a launch said between two moments (ms) of it, `cues` being
// [at, line] in order: each once, as the launch passes it, and only while
// it's fresh, so a skip or a jump on says nothing it went past.
export function due(cues, from, to, fresh = 500) {
  return cues.filter(([at]) => at > from && at <= to && to - at < fresh).map(([, line]) => line);
}

// How fast you're going, 0 at rest to 1 flat out: a little creep while
// spooling, then a hard push that keeps building to the flash.
export function throttleAt(p, t) {
  if (t <= 0) return 0;
  if (t < p.spool) return 0.08 * smooth(t / p.spool);
  if (t < p.peak) return 0.08 + 0.92 * Math.pow(clamp01((t - p.spool) / (p.peak - p.spool)), 1.6);
  return 1;
}

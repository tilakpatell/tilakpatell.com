// One capital engagement for each place: its battle (./battle.js's), its clock and its events, held for the page's
// life and stepped once a frame whatever is looking at it (the engagement's design, §1 and piece 4:
// docs/superpowers/specs/2026-12-17-capital-engagement-design.md). Pure, no three.js. The tour's fight
// (src/runtime/imperial/capital/fight.js) and the map's are views of it; each hands in the frame's own timestamp,
// so with both mounted at once (the map held while the visitor is below) the battle is stepped once, not twice.
//
//   engagementAt(place) → engagement   made on first asking, kept by the place's id (a system's, or the flown
//     capital's own off any system)
//   disengage(place)   forgotten (a test, a page left)
//   DT_MAX: the longest step, seconds (a tab hidden for a minute does not fight a minute in one step)
//   KEEP: the most events held for a reader that does not drain
//   engagement.battle: ./battle.js's state; engagement.time: its own sum of steps, seconds
//   engagement.onStep(fn) → off   fn(dt, time), once each step: the rules that step the battle
//   engagement.step(stamp)   stamp: the frame's own milliseconds (performance.now's). The first stamp starts the
//     clock; one no later than the last does nothing; the step is the gap, clamped to DT_MAX
//   engagement.emit(e)   an event given, shaped to ./events.js's table on the engagement's time
//   engagement.reader() → { drain() → [event] }   a reader of its own: every event once, from when it began to read
//   engagement.held() → how many events are still held for a reader that has not drained them
import { createBattle } from './battle';
import { shape } from './events';

export const DT_MAX = 0.1;
export const KEEP = 64;
export const SEED = 1217;

const places = new Map();

function createEngagement(place, seed = SEED) {
  const battle = createBattle();
  const steppers = new Set();
  const readers = new Set();
  let last = null;
  let time = 0;
  let emitted = 0;
  const engagement = {
    place,
    battle,
    get time() { return time; },
    onStep(fn) {
      steppers.add(fn);
      return () => steppers.delete(fn);
    },
    step(stamp) {
      const s = Number(stamp);
      if (!Number.isFinite(s)) return;
      if (last === null) {
        last = s;
        return;
      }
      if (s <= last) return;
      const dt = Math.min(DT_MAX, (s - last) / 1000);
      last = s;
      time += dt;
      for (const fn of steppers) fn(dt, time);
    },
    emit(e) {
      const shaped = shape(e, time, { seed: (seed * 2654435761 + emitted++) >>> 0 });
      for (const r of readers) {
        r.queue.push(shaped);
        if (r.queue.length > KEEP) r.queue.shift();
      }
    },
    reader() {
      const r = { queue: [] };
      readers.add(r);
      return {
        drain() {
          const out = r.queue;
          r.queue = [];
          return out;
        },
        close() { readers.delete(r); },
      };
    },
    held: () => [...readers].reduce((n, r) => n + r.queue.length, 0),
  };
  return engagement;
}

export function engagementAt(place, { seed = SEED } = {}) {
  if (!places.has(place)) places.set(place, createEngagement(place, seed));
  return places.get(place);
}

export const disengage = (place) => places.delete(place);

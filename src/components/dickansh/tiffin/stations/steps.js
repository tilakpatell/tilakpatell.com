// The steps a station is built from, each a small mini-game: the runner in
// ./kit.js plays them in order. Each is { id, weight, controls(s), act(s,
// type, value) → true (the step is finished), false (taken) or null (not
// taken), tick?(s, dt) → finished?, score(s) → { v (0–1), note }, ideal(s),
// start?(s), end?(s) }, `s` being the station's state.
//
// holdStep: fill a meter while held, let go in the band (overshoot costs
//   more than falling short). circleStep: turn enough, as fast as you like
//   (or, with a `pace`, at an even pace: too fast tears, too slow leaves it
//   thick); or turn a meter up into its band. watchStep: a meter that rises
//   by itself (browning, steaming): stop it in the window; with a `moment`,
//   one thing to do at the right time while it does (turn the uttapam as its
//   bubbles set, oil a dosa's edge as it lifts, stir the pot down as it
//   rises). momentStep: a meter rising by itself to one moment (oil the
//   edge, turn it): do it in the window and the step is done. finishStep: the
//   dish's last cooking, on its own and long, done for a while and then
//   burning, taken off (to the ready tray) whenever you come back.
//   pieceStep: each piece its own meter, rising at its own pace,
//   each taken (turned, lifted) on its own in its band. beatStep: tap on the
//   beat, each on it worth more than one off it. pickStep: tap the
//   right options on, none other. countStep: tap one option a number of
//   times. chooseStep: one tap, one answer. orderStep: tap options in the
//   right order. cutStep: a knife sweeps to and fro over the board; cut on
//   each mark.

import { GOLDEN, TONE_NOTE, TURN, bandNote, bandScore, clamp01, mean, mid, tone } from './kit';

// hold to fill a meter (`get`/`set` in its own units, up to `max`) and let
// go in the band; with `slots`, one hold a slot in turn (the steamer's
// moulds). A hold too short to count is ignored; one run to `max` spills
// and ends itself.
export function holdStep({ id, label, hint, rate, target, max = 1, slots = 1, get, set, onSlot, weight = 1, low = 'Too little', high = 'Too much' }) {
  let k = 0;
  const marks = [];
  const meter = (s) => get(s, k) / max;
  const letGo = (s) => {
    s.holding = false;
    if (meter(s) < 0.04) return false;
    marks.push(meter(s));
    k += 1;
    onSlot?.(s, k);
    return k >= slots;
  };
  return {
    id,
    weight,
    controls: (s) => ({ type: 'hold', label: slots > 1 ? `${label} (${Math.min(k + 1, slots)} of ${slots})` : label, hint, value: clamp01(meter(s)), target }),
    act(s, type) {
      if (type === 'hold-start') {
        s.holding = true;
        return false;
      }
      if (type === 'hold-end') return s.holding ? letGo(s) : null;
      if (type !== 'next') return null;
      s.holding = false;
      while (k < slots) {
        marks.push(meter(s));
        k += 1;
      }
      return true;
    },
    tick(s, dt) {
      if (!s.holding) return false;
      set(s, k, Math.min(max, get(s, k) + rate * dt));
      return get(s, k) >= max ? letGo(s) : false;
    },
    score() {
      const v = mean(marks.map((m) => bandScore(m, target))) * (marks.length / slots);
      const worst = marks.reduce((w, m) => (bandScore(m, target) < bandScore(w, target) ? m : w), marks[0] ?? 0);
      return { v, note: marks.length ? bandNote(worst, target, low, high) : low };
    },
    ideal: () => ({ at: mid(target) }),
  };
}

// turn the ladle round. Without a meter: `turns` full turns finish it (as
// fast as you like). With a meter ({ get, target }): each turn raises it,
// and you stop it in its band with next (a meter run to 1 ends itself).
// `pace`: { band: [lo, hi] turns a second, fast: its note, slow: its note }:
// how fast you go is read over each moment you're turning, and the share of
// the turning done in the band counts for half the step.
export function circleStep({ id, label, hint, turns = 3, weight = 1, onTurn, meter, next, pace, low = 'Not enough', high = 'Too much' }) {
  let n = 0;
  let since = 0; // (turned since the last tick)
  let rate = 0; // (turns a second, smoothed)
  const done = { in: 0, fast: 0, slow: 0 }; // (turning done at each pace)
  const value = (s) => (meter ? clamp01(meter.get(s)) : clamp01(n / turns));
  const even = () => {
    const all = done.in + done.fast + done.slow;
    return all ? done.in / all : 1;
  };
  return {
    id,
    weight,
    controls: (s) => ({
      type: 'circle',
      label,
      hint,
      value: value(s),
      ...(meter ? { target: meter.target, next } : {}),
      ...(pace ? { pace: { rate, band: pace.band, even: even() } } : {}),
    }),
    act(s, type, radians) {
      if (type === 'next') return true;
      if (type !== 'circle') return null;
      const d = Math.abs(Number(radians) || 0) / TURN;
      n += d;
      since += d;
      onTurn?.(s, n, d);
      return meter ? meter.get(s) >= 1 : n >= turns;
    },
    tick(s, dt) {
      if (!pace || !(dt > 0)) return false;
      const now = since / dt;
      // (from the first moment's own pace, then smoothed)
      rate = rate ? rate + (now - rate) * Math.min(1, dt * 8) : now;
      if (since > 0) done[rate > pace.band[1] ? 'fast' : rate < pace.band[0] ? 'slow' : 'in'] += since;
      since = 0;
      return false;
    },
    score(s) {
      if (!meter && pace) {
        const v = clamp01(n / turns) * (0.5 + 0.5 * even());
        return { v, note: n / turns < 0.9 ? low : even() >= 0.75 ? null : done.fast >= done.slow ? pace.fast : pace.slow };
      }
      if (!meter) return { v: clamp01(n / turns), note: n / turns >= 0.9 ? null : low };
      return { v: bandScore(meter.get(s), meter.target), note: bandNote(meter.get(s), meter.target, low, high) };
    },
    ideal: () => ({ ...(meter ? { at: mid(meter.target) } : {}), ...(pace ? { pace: mid(pace.band) } : {}) }),
  };
}

// a meter that rises by itself (`advance` moves it on): stop it in the
// window with next. Run to 1 (black, dry) it stops itself. `moment`: { id,
// label, window: [lo, hi] on the meter, then(s) (what doing it does), early,
// late, missed (their notes) }: done in its window it's worth the most;
// it counts for a third of the step.
export function watchStep({ id, label, hint, target = GOLDEN, get, advance, weight = 1, next = 'Stop', judge, start, moment }) {
  let at = null; // (the meter when the moment was done)
  const timing = () => (at == null ? 0 : at >= moment.window[0] && at <= moment.window[1] ? 1 : 0.4);
  return {
    id,
    weight,
    start,
    controls: (s) => ({
      type: 'wait',
      label,
      hint,
      value: clamp01(get(s)),
      target,
      next,
      ...(moment ? { moment: { id: moment.id, label: moment.label, window: moment.window, done: at != null, now: at == null && get(s) >= moment.window[0] && get(s) <= moment.window[1] } } : {}),
    }),
    act(s, type, choice) {
      if (type === 'next') return true;
      if (!moment || type !== 'tap' || choice !== moment.id || at != null) return null;
      at = get(s);
      moment.then?.(s);
      return false;
    },
    tick(s, dt) {
      advance(s, dt);
      return get(s) >= 1;
    },
    score(s) {
      const base = judge ? judge(s) : { v: bandScore(get(s), target), note: TONE_NOTE[tone(get(s))] ?? null };
      if (!moment) return base;
      const said = at == null ? moment.missed : at < moment.window[0] ? moment.early : at > moment.window[1] ? moment.late : null;
      return { v: base.v * (2 / 3) + timing() / 3, note: base.note ?? said };
    },
    ideal: (s) => (moment && at == null && get(s) >= mid(moment.window) ? { at: mid(target), taps: [moment.id] } : { at: mid(target) }),
  };
}

// a meter that rises by itself to one moment (the dosa's edge lifts, the
// uttapam's bubbles set): do it (tap `moment.id`) in the window and the step
// is done; early or late is worth less, and the meter run past the window
// (by `after`) ends it missed. moment: { id, label, window, then(s), early,
// late, missed }.
export function momentStep({ id, label, hint, get, advance, moment, after = 0.08, weight = 1 }) {
  let at = null;
  const { window: w } = moment;
  return {
    id,
    weight,
    controls: (s) => ({
      type: 'wait',
      label,
      hint,
      value: clamp01(get(s)),
      target: w,
      moment: { id: moment.id, label: moment.label, window: w, done: at != null, now: at == null && get(s) >= w[0] && get(s) <= w[1] },
    }),
    act(s, type, choice) {
      if (type !== 'tap' || choice !== moment.id || at != null) return null;
      at = get(s);
      moment.then?.(s);
      return true;
    },
    tick(s, dt) {
      advance(s, dt);
      return get(s) >= w[1] + after;
    },
    score: () => (at == null ? { v: 0, note: moment.missed } : at < w[0] ? { v: 0.4, note: moment.early } : at > w[1] ? { v: 0.4, note: moment.late } : { v: 1, note: null }),
    ideal: (s) => (at == null && get(s) >= mid(w) ? { at: mid(w), taps: [moment.id] } : { at: mid(w) }),
  };
}

// the last of a dish's cooking, on its own (on the tawa, under the lid, in
// the oil): no one has to be there. `secs` till it's done, `band` seconds
// done, then `burn` seconds to burnt; it waits to be taken (next: dragged
// to the ready tray) and is scored by when. `set(s, t, k)` shows it: t the
// seconds it has cooked, k the ramp(from, done) helper (from at 0, done in
// the band's middle, 1 burnt). The meter (value, target) runs over the whole
// of secs + band + burn; past it, it stays burnt.
export function finishStep({ id, label, hint, secs, band, burn, set, start, end, weight = 1, low = 'Underdone', high = 'Burnt', next = 'To the tray' }) {
  let t = 0;
  const total = secs + band + burn;
  const k = (from, done) => (t <= secs + band / 2 ? from + (t / (secs + band / 2)) * (done - from) : done + Math.min(1, (t - secs - band / 2) / (band / 2 + burn)) * (1 - done));
  return {
    id,
    weight,
    start,
    end,
    controls: () => ({ type: 'wait', finish: true, label, hint, value: clamp01(t / total), target: [secs / total, (secs + band) / total], ready: t >= secs, burning: t > secs + band, next }),
    act: (s, type) => (type === 'next' ? true : null),
    tick(s, dt) {
      t += dt;
      set?.(s, t, k);
      return false;
    },
    score() {
      if (t < secs) return { v: clamp01(1 - ((secs - t) / secs) * 2), note: low };
      if (t <= secs + band) return { v: 1, note: null };
      return { v: clamp01(1 - (t - secs - band) / burn), note: high };
    },
    ideal: () => ({ at: (secs + band / 2) / total }),
  };
}

// each piece its own meter, each rising at its own pace (`advance(s, dt, i)`
// moves the ones not yet taken on): tap one (its id, 'p<i>') to take it at
// its meter's reading; next takes all the rest. Scored piece by piece.
export function pieceStep({ id, label, hint, target = GOLDEN, count, get, advance, take, weight = 1, next = 'All of them', judge = (v) => TONE_NOTE[tone(v)] ?? null }) {
  const took = new Map(); // (piece → its meter when it was taken)
  const left = (s) => Array.from({ length: count(s) }, (_, i) => i).filter((i) => !took.has(i));
  const takeOne = (s, i) => {
    took.set(i, get(s, i));
    take?.(s, i);
  };
  return {
    id,
    weight,
    controls: (s) => {
      const n = count(s);
      const vals = Array.from({ length: n }, (_, i) => (took.has(i) ? took.get(i) : get(s, i)));
      return {
        type: 'wait',
        label,
        hint,
        value: clamp01(mean(vals)),
        target,
        next,
        options: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `${i + 1}` })),
        pieces: vals.map((v, i) => ({ id: `p${i}`, value: clamp01(v), done: took.has(i) })),
      };
    },
    act(s, type, choice) {
      if (type === 'next') {
        for (const i of left(s)) takeOne(s, i);
        return true;
      }
      const i = type === 'tap' && /^p\d+$/.test(choice ?? '') ? Number(choice.slice(1)) : -1;
      if (i < 0 || i >= count(s) || took.has(i)) return null;
      takeOne(s, i);
      return left(s).length === 0;
    },
    tick(s, dt) {
      for (const i of left(s)) advance(s, dt, i);
      // (one run to 1 is taken as it is: burnt)
      for (const i of left(s)) if (get(s, i) >= 1) takeOne(s, i);
      return count(s) > 0 && left(s).length === 0;
    },
    score() {
      const vals = [...took.values()];
      const worst = vals.reduce((w, v) => (bandScore(v, target) < bandScore(w, target) ? v : w), vals[0] ?? 0);
      return { v: vals.length ? mean(vals.map((v) => bandScore(v, target))) : 0, note: vals.length ? (bandScore(worst, target) >= 0.9 ? null : judge(worst)) : 'Not done' };
    },
    ideal: (s) => {
      const ready = left(s).filter((i) => get(s, i) >= mid(target));
      return ready.length ? { at: mid(target), taps: ready.map((i) => `p${i}`) } : { at: mid(target) };
    },
  };
}

// tap on the beat (`every` seconds, the first a beat in): one on it raises
// the meter by `on`, one off it by `off` and costs `miss`; stop it in the
// band with next. The beat's phase (0 on the beat) is in controls.
export function beatStep({ id, label, hint, every = 0.9, slack = 0.13, on, off, miss = 0.12, get, set, onBeat, target, weight = 1, next = 'Done', low = 'Not enough', high = 'Too much', missNote = 'Off the beat' }) {
  let t = 0;
  let misses = 0;
  let hits = 0;
  const phase = () => (t / every) % 1;
  const offBy = () => Math.min(phase(), 1 - phase()); // (beats away from the nearest)
  return {
    id,
    weight,
    start: () => {
      t = 0;
    },
    controls: (s) => ({ type: 'beat', label, hint, value: clamp01(get(s)), target, next, beat: { phase: phase(), every, slack, hits, misses } }),
    act(s, type) {
      if (type === 'next') return true;
      if (type !== 'tap') return null;
      const good = offBy() <= slack;
      if (good) hits += 1;
      else misses += 1;
      set(s, Math.min(1, get(s) + (good ? on : off)));
      onBeat?.(s, good);
      return get(s) >= 1;
    },
    tick(s, dt) {
      t += dt;
      return false;
    },
    score(s) {
      const v = bandScore(get(s), target) * clamp01(1 - misses * miss);
      return { v, note: bandNote(get(s), target, low, high) ?? (misses ? missNote : null) };
    },
    ideal: (s) => (get(s) < target[0] && offBy() <= slack * 0.5 ? { at: mid(target), taps: ['pull'] } : { at: mid(target) }),
  };
}

// tap the right options on (tapping one again takes it off), then next:
// every one wanted and none other; `optional` ones are right either way
export function pickStep({ id, label, hint, options, want, optional = [], get, set, weight = 1, next = 'Done', missed = 'Missed a topping', wrong = 'Wrong topping' }) {
  const judge = (picked) => {
    const hits = want.filter((w) => picked.includes(w)).length;
    const extra = picked.filter((p) => !want.includes(p) && !optional.includes(p)).length;
    return { v: want.length + extra ? hits / (want.length + extra) : 1, short: hits < want.length, extra };
  };
  return {
    id,
    weight,
    controls: (s) => ({ type: 'tap', label, hint, value: judge(get(s)).v, options, picked: [...get(s)], next }),
    act(s, type, choice) {
      if (type === 'next') return true;
      if (type !== 'tap' || !options.some((o) => o.id === choice)) return null;
      const picked = get(s);
      set(s, picked.includes(choice) ? picked.filter((p) => p !== choice) : [...picked, choice]);
      return false;
    },
    score(s) {
      const j = judge(get(s));
      return { v: j.v, note: j.extra ? wrong : j.short ? missed : null };
    },
    ideal: (s) => {
      const picked = get(s);
      return { taps: [...want.filter((w) => !picked.includes(w)), ...picked.filter((p) => !want.includes(p) && !optional.includes(p))] };
    },
  };
}

// tap one option a number of times (pieces into the oil, spoons of sugar),
// then next; each one off the asked number costs `per`
export function countStep({ id, label, hint, option, want, max = want + 3, per = 0.35, get, set, weight = 1, next = 'Done', low = 'Too few', high = 'Too many' }) {
  return {
    id,
    weight,
    controls: (s) => ({ type: 'tap', label, hint, value: clamp01(get(s) / Math.max(1, want)), options: [option], picked: [], next, want, got: get(s) }),
    act(s, type, choice) {
      if (type === 'next') return true;
      if (type !== 'tap' || choice !== option.id) return null;
      if (get(s) < max) set(s, get(s) + 1);
      return false;
    },
    score(s) {
      const off = get(s) - want;
      return { v: clamp01(1 - Math.abs(off) * per), note: off < 0 ? low : off > 0 ? high : null };
    },
    ideal: (s) => ({ taps: Array.from({ length: Math.max(0, want - get(s)) }, () => option.id) }),
  };
}

// one tap, one answer
export function chooseStep({ id, label, hint, options, want, set, weight = 1, wrong = 'Wrong choice' }) {
  let chosen = null;
  return {
    id,
    weight,
    controls: () => ({ type: 'choose', label, hint, value: 0, options }),
    act(s, type, choice) {
      if (type === 'next') return true;
      if (type !== 'tap' || !options.some((o) => o.id === choice)) return null;
      chosen = choice;
      set?.(s, choice);
      return true;
    },
    score: () => ({ v: chosen === want ? 1 : 0, note: chosen === want ? null : wrong }),
    ideal: () => ({ taps: [want] }),
  };
}

// tap options in order (a recipe off the shelf): finished when as many are
// in as the recipe has. In its place, full marks; the right thing in the
// wrong place, half
export function orderStep({ id, label, hint, options, want, get, set, weight = 1 }) {
  return {
    id,
    weight,
    controls: (s) => ({ type: 'choose', label: `${label} (${Math.min(get(s).length + 1, want.length)} of ${want.length})`, hint, value: get(s).length / want.length, options, picked: [...get(s)] }),
    act(s, type, choice) {
      if (type === 'next') return true;
      if (type !== 'tap' || !options.some((o) => o.id === choice)) return null;
      set(s, [...get(s), choice]);
      return get(s).length >= want.length;
    },
    score(s) {
      const got = get(s);
      const marks = want.map((w, i) => (got[i] === w ? 1 : want.includes(got[i]) ? 0.5 : 0));
      const note = marks.includes(0) ? 'Wrong ingredient' : marks.includes(0.5) ? 'Wrong order' : null;
      return { v: mean(marks), note };
    },
    ideal: (s) => ({ taps: [want[get(s).length]].filter(Boolean) }),
  };
}

// the knife sweeps to and fro over the board (0–1, `speed` a second) and
// each cut lands where it is: one on each of the `marks` (evenly along the
// board, or as given), then it's done. A cut counts for the nearest mark it
// is within `slack` of; a mark missed or cut twice costs. The knife and the
// cuts are kept on the state (s.knife, s.cuts, s.marks) for the close-up.
export function cutStep({ id, label, hint, marks = 4, speed = 0.55, slack = 0.09, weight = 1, what = null, low = 'Uneven cuts', high = 'Cut it twice' }) {
  const at = Array.isArray(marks) ? [...marks] : Array.from({ length: marks }, (_, i) => 0.15 + (0.7 * (i + 0.5)) / marks);
  let dir = 1;
  const hit = (s) => at.map((m) => s.cuts.filter((c) => Math.abs(c - m) <= slack).reduce((best, c) => Math.min(best, Math.abs(c - m)), Infinity));
  const open = (s) => at.filter((m, i) => hit(s)[i] === Infinity);
  return {
    id,
    weight,
    start(s) {
      s.knife = 0;
      s.cuts = [];
      s.marks = at;
      s.board = what;
      dir = 1;
    },
    controls: (s) => ({ type: 'cut', label, hint, value: clamp01(s.knife ?? 0), marks: at, cuts: [...(s.cuts ?? [])], want: at.length, got: (s.cuts ?? []).length, next: 'Done' }),
    act(s, type) {
      if (type === 'next') return true;
      if (type !== 'cut') return null;
      s.cuts = [...s.cuts, s.knife];
      return open(s).length === 0 || s.cuts.length >= at.length + 3;
    },
    tick(s, dt) {
      let k = s.knife + dir * speed * dt;
      if (k > 1) [k, dir] = [2 - k, -1];
      if (k < 0) [k, dir] = [-k, 1];
      s.knife = clamp01(k);
      return false;
    },
    score(s) {
      const near = hit(s).map((d) => (d === Infinity ? 0 : clamp01(1 - (d / slack) * 0.6)));
      const extra = Math.max(0, s.cuts.length - at.length);
      const v = clamp01(mean(near) - extra * 0.1);
      return { v, note: v >= 0.9 ? null : extra ? high : low };
    },
    // (the open mark the knife is nearest)
    ideal: (s) => {
      const left = open(s);
      if (!left.length) return {};
      return { at: left.reduce((a, m) => (Math.abs(m - s.knife) < Math.abs(a - s.knife) ? m : a), left[0]) };
    },
  };
}

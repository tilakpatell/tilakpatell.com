// The steps a station is built from, each a small mini-game: the runner in
// ./kit.js plays them in order. Each is { id, weight, controls(s), act(s,
// type, value) → true (the step is finished), false (taken) or null (not
// taken), tick?(s, dt) → finished?, score(s) → { v (0–1), note }, ideal(s),
// start?(s), end?(s) }, `s` being the station's state.
//
// holdStep: fill a meter while held, let go in the band (overshoot costs
//   more than falling short). circleStep: turn enough, as fast as you like;
//   or turn a meter up into its band. watchStep: a meter that rises by
//   itself (browning, steaming): stop it in the window. pickStep: tap the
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
export function circleStep({ id, label, hint, turns = 3, weight = 1, onTurn, meter, next, low = 'Not enough', high = 'Too much' }) {
  let n = 0;
  const value = (s) => (meter ? clamp01(meter.get(s)) : clamp01(n / turns));
  return {
    id,
    weight,
    controls: (s) => ({ type: 'circle', label, hint, value: value(s), ...(meter ? { target: meter.target, next } : {}) }),
    act(s, type, radians) {
      if (type === 'next') return true;
      if (type !== 'circle') return null;
      const d = Math.abs(Number(radians) || 0) / TURN;
      n += d;
      onTurn?.(s, n, d);
      return meter ? meter.get(s) >= 1 : n >= turns;
    },
    score(s) {
      if (!meter) return { v: clamp01(n / turns), note: n / turns >= 0.9 ? null : low };
      return { v: bandScore(meter.get(s), meter.target), note: bandNote(meter.get(s), meter.target, low, high) };
    },
    ideal: () => (meter ? { at: mid(meter.target) } : {}),
  };
}

// a meter that rises by itself (`advance` moves it on): stop it in the
// window with next. Run to 1 (black, dry) it stops itself.
export function watchStep({ id, label, hint, target = GOLDEN, get, advance, weight = 1, next = 'Stop', judge, start }) {
  return {
    id,
    weight,
    start,
    controls: (s) => ({ type: 'wait', label, hint, value: clamp01(get(s)), target, next }),
    act: (s, type) => (type === 'next' ? true : null),
    tick(s, dt) {
      advance(s, dt);
      return get(s) >= 1;
    },
    score: (s) => (judge ? judge(s) : { v: bandScore(get(s), target), note: TONE_NOTE[tone(get(s))] ?? null }),
    ideal: () => ({ at: mid(target) }),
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

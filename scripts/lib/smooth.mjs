// The sums behind scripts/dickansh-smooth.mjs, pure and tested beside: what a
// CPU profile says ran in a stall, how far a path stepped at one frame rate
// strays from the same path at another, how much a figure wobbles against the
// view, and a few numbers' summary.
//
//   bursts(profile, { gap }) → [{ start, ms, samples }], the profile's runs of
//     work (every sample but '(idle)'), split where the work stops for more
//     than `gap` ms; `start` in ms from the profile's start
//   busiest(profile, burst, { mine, top }) → { self: [[where, ms]], ours:
//     [[where, ms]] }: inside that run, the functions that took the most time
//     themselves, and the functions of ours (whose url `mine` matches) under
//     which the most time went
//   within(profile, from, ms) → { first, last } the samples from `from` ms after
//     the profile's start, for `ms` (a long task's window), for busiest()
//   under(profile, windows, name) → the longest of the windows ([start, ms], ms from the
//     profile's start: long tasks) that ran `name` (on the stack of a sample inside it), and
//     the ms of samples under `name` in all, and the longest unbroken run of them (`run`, ms:
//     a build's longest slice, whatever task it shares)
//   stray(a, b) → the largest distance between two paths' matching points
//   wobble(track) → { max, rms } of how far each of a track's points ({ t, x,
//     y }, screen px) is off the line between its neighbours in time
//   summary(xs) → { median, p95, max, mean }

const IDLE = new Set(['(idle)']);

const timesOf = (profile) => {
  const at = new Float64Array(profile.samples.length);
  let t = 0;
  for (let i = 0; i < at.length; i++) {
    t += profile.timeDeltas[i] ?? 0;
    at[i] = t / 1000;
  }
  return at;
};

export function bursts(profile, { gap = 3 } = {}) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const at = timesOf(profile);
  const out = [];
  let run = null;
  for (let i = 0; i < at.length; i++) {
    const busy = !IDLE.has(nodes.get(profile.samples[i])?.callFrame.functionName);
    if (!busy) continue;
    // (a sample stands for the time up to the next one)
    const end = i + 1 < at.length ? at[i + 1] : at[i];
    if (run && at[i] - run.end <= gap) {
      run.end = end;
      run.last = i;
      run.samples += 1;
    } else {
      if (run) out.push(run);
      run = { first: i, last: i, begin: at[i], end, samples: 1 };
    }
  }
  if (run) out.push(run);
  return out.map((r) => ({ start: r.begin, ms: r.end - r.begin, samples: r.samples, first: r.first, last: r.last }));
}

const where = (f) => `${f.functionName || '(anonymous)'} ${f.url ? f.url.split('/').pop().split('?')[0] : ''}${f.url ? `:${f.lineNumber + 1}` : ''}`.trim();

export function busiest(profile, burst, { mine = /\/src\/components\/dickansh\//, top = 6 } = {}) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const at = timesOf(profile);
  const self = new Map();
  const ours = new Map();
  for (let i = burst.first; i <= burst.last; i++) {
    const node = nodes.get(profile.samples[i]);
    if (!node || IDLE.has(node.callFrame.functionName)) continue;
    const ms = (i + 1 < at.length ? at[i + 1] : at[i]) - at[i];
    const k = where(node.callFrame);
    self.set(k, (self.get(k) ?? 0) + ms);
    // (each of ours on the stack counted once for this sample)
    const seen = new Set();
    for (let id = node.id; id != null; id = parent.get(id)) {
      const f = nodes.get(id).callFrame;
      if (!mine.test(f.url)) continue;
      const w = where(f);
      if (seen.has(w)) continue;
      seen.add(w);
      ours.set(w, (ours.get(w) ?? 0) + ms);
    }
  }
  const sorted = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top).map(([w, ms]) => [w, Math.round(ms * 10) / 10]);
  return { self: sorted(self), ours: sorted(ours) };
}

export function within(profile, from, ms) {
  const at = timesOf(profile);
  let first = -1;
  let last = -1;
  for (let i = 0; i < at.length; i++) {
    if (at[i] < from || at[i] > from + ms) continue;
    if (first < 0) first = i;
    last = i;
  }
  return { first, last: first < 0 ? -2 : last };
}

export function under(profile, windows, name) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const ran = new Map(); // node id → whether `name` is on its stack
  const runs = (id) => {
    if (ran.has(id)) return ran.get(id);
    const n = nodes.get(id);
    const yes = n.callFrame.functionName === name || (parent.has(id) && runs(parent.get(id)));
    ran.set(id, yes);
    return yes;
  };
  const at = timesOf(profile);
  let ms = 0;
  let longest = 0;
  let run = 0;
  let from = -1;
  for (let i = 0; i < at.length; i++) {
    if (!runs(profile.samples[i])) {
      from = -1;
      continue;
    }
    const end = i + 1 < at.length ? at[i + 1] : at[i];
    ms += end - at[i];
    if (from < 0) from = at[i];
    run = Math.max(run, end - from);
    for (const [start, len] of windows) if (at[i] >= start && at[i] <= start + len) longest = Math.max(longest, len);
  }
  return { longest, ms, run };
}

export function stray(a, b) {
  let most = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) most = Math.max(most, Math.hypot(...a[i].map((v, k) => v - b[i][k])));
  return most;
}

export function wobble(track) {
  let max = 0;
  let sum = 0;
  let n = 0;
  for (let i = 1; i + 1 < track.length; i++) {
    const [a, p, b] = [track[i - 1], track[i], track[i + 1]];
    const u = b.t > a.t ? (p.t - a.t) / (b.t - a.t) : 0.5;
    const off = Math.hypot(p.x - (a.x + (b.x - a.x) * u), p.y - (a.y + (b.y - a.y) * u));
    max = Math.max(max, off);
    sum += off * off;
    n += 1;
  }
  return { max, rms: n ? Math.sqrt(sum / n) : 0 };
}

export function summary(xs) {
  if (!xs.length) return { median: 0, p95: 0, max: 0, mean: 0 };
  const s = [...xs].sort((a, b) => a - b);
  const q = (f) => s[Math.min(s.length - 1, Math.floor(f * s.length))];
  return { median: q(0.5), p95: q(0.95), max: s[s.length - 1], mean: s.reduce((a, b) => a + b, 0) / s.length };
}

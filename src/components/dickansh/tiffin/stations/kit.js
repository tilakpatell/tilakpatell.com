// The stations' shared kit: the bands, the browning and the runner that
// turns a list of steps (./steps.js) into a station. Pure: the HUD reads
// controls(), the close-up draws view(), the tests and the house's own
// cooks play it through ideal().
//
// station({ kind, dish, steps, state, view }) → the object every
//   ./<kind>.js's create() returns: { kind, dish, step, steps, done,
//   controls(), act(type, value), tick(dt), view(), score(), ideal(),
//   holding }. step: the current step's id ('done' once finished); steps:
//   the ids in order; holding: whether a hold is down. controls() → { type:
//   'hold' | 'circle' | 'choose' | 'wait' | 'tap' | 'cut' | 'beat', label, hint?, value
//   (0–1), target? ([lo, hi] on the meter), options? ([{ id, label }]),
//   picked? (the option ids chosen so far), want? and got? (a count step's
//   asked number and how many so far), next? (the label of the button
//   that finishes the step), marks? and cuts? (a cut step's marks and where
//   the knife has cut, 0–1 along the board), pace? (a circle's: { rate, band,
//   even }), moment? (a wait's: { id, label, window, done, now }), pieces?
//   ([{ id, value, done }]), beat? ({ phase, every, slack, hits, misses }), done }. act takes
//   'hold-start', 'hold-end', 'circle' (radians, sign ignored), 'tap' (an
//   option id), 'cut' (where the knife is now) and 'next'
//   (finish the step now), and says whether it was taken. tick(dt) lets dt
//   seconds pass. score() → { total (0–100), parts ({ stepId: 0–100 }),
//   notes }. ideal() → what a perfect cook does now: { taps?: [option ids],
//   at?: the meter value to stop at }.
// bandScore(v, [lo, hi]) → 0–1; bandNote(v, target, low, high) → a note or
//   null; tone(brown) → 'raw' … 'burnt', TONE_NOTE its notes; rng(seed);
//   shuffle(r, list); mid, mean.
// autoplay(station, { skill, seed, turnRate, tapGap }) → { tick(dt) }: a
//   cook at work.

export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const TURN = Math.PI * 2;

// a small, fast, seeded generator (mulberry32), as ../../dosa/rules.js's
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(r, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// full marks inside the band; short of it falls off gently, past it (spilt,
// burnt) harder
export function bandScore(v, [lo, hi], { under = 2.5, over = 4 } = {}) {
  if (v < lo) return clamp01(1 - (lo - v) * under);
  if (v > hi) return clamp01(1 - (v - hi) * over);
  return 1;
}

// the browning every station shares: golden is [0.5, 0.7] of the meter
export const GOLDEN = [0.5, 0.7];
export function tone(brown) {
  if (brown < 0.15) return 'raw';
  if (brown < GOLDEN[0]) return 'pale';
  if (brown <= GOLDEN[1]) return 'golden';
  if (brown < 0.85) return 'crisp';
  return 'burnt';
}
export const TONE_NOTE = { raw: 'Raw', pale: 'Pale', crisp: 'Burnt a little', burnt: 'Burnt' };

export const mid = ([lo, hi]) => (lo + hi) / 2;
export const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

// a meter's note: short, long or right
export const bandNote = (v, target, low, high) => (bandScore(v, target) >= 0.9 ? null : v < target[0] ? low : high);

// ── the runner ──

export function station({ kind, dish, steps, state, view }) {
  let i = 0;
  const parts = {};
  const notes = [];
  const begin = () => steps[i]?.start?.(state);
  const finish = () => {
    const s = steps[i];
    const r = s.score(state);
    parts[s.id] = Math.round(100 * clamp01(r.v));
    if (r.note) notes.push(r.note);
    s.end?.(state);
    state.holding = false;
    i += 1;
    begin();
  };
  state.holding = false;
  state.time = 0;
  begin();
  const api = {
    kind,
    dish: dish.id,
    steps: steps.map((s) => s.id),
    get step() {
      return i < steps.length ? steps[i].id : 'done';
    },
    get done() {
      return i >= steps.length;
    },
    get holding() {
      return state.holding;
    },
    controls() {
      if (api.done) return { type: 'wait', label: 'Ready', value: 1, done: true };
      return { ...steps[i].controls(state), done: false };
    },
    act(type, value) {
      if (api.done) return false;
      const r = steps[i].act(state, type, value);
      if (r === null || r === undefined) return false;
      if (r) finish();
      return true;
    },
    tick(dt) {
      if (!(dt > 0)) return;
      state.time += dt;
      if (!api.done && steps[i].tick?.(state, dt)) finish();
    },
    view: () => view(state),
    score() {
      const weight = steps.reduce((a, s) => a + s.weight, 0);
      const total = Math.round(steps.reduce((a, s) => a + (parts[s.id] ?? 0) * s.weight, 0) / weight);
      const said = [...new Set(notes)];
      if (!api.done) said.push('Not finished');
      return { total, parts: { ...parts }, notes: total >= 95 && !said.length ? ['Perfect'] : said };
    },
    ideal: () => (api.done ? {} : (steps[i].ideal?.(state) ?? {})),
  };
  return api;
}

// ── a cook at work ──
// plays a station through ideal(): skill 1 stops every meter in the middle
// of its band; less, and the cook stops early or late. `turnRate`: turns a
// second; `tapGap`: seconds between taps. The house's cooks (while you're a
// guest) and the tests both use it.
export function autoplay(st, { skill = 1, seed = 1, turnRate = 1.25, tapGap = 0 } = {}) {
  const r = rng(seed);
  const slips = {};
  let rest = tapGap;
  const aim = (at) => {
    const key = `${st.step}:${st.controls().label}`;
    if (!(key in slips)) slips[key] = (1 - skill) * (r() - 0.4) * 0.8;
    return at + slips[key];
  };
  return {
    tick(dt) {
      if (st.done) return;
      const c = st.controls();
      const want = st.ideal();
      const step = st.step;
      // (a cook takes a moment over each tap, the first one too)
      if (c.type !== 'tap' && c.type !== 'choose') rest = tapGap;
      if (c.type === 'tap' || c.type === 'choose') {
        rest -= dt;
        if (rest <= 0) {
          if (want.taps?.length) st.act('tap', want.taps[0]);
          else st.act('next');
          rest = tapGap;
        }
      } else if (c.type === 'hold') {
        st.act('hold-start');
        st.tick(dt);
        if (st.step === step && st.controls().value >= aim(want.at)) st.act('hold-end');
        return;
      } else if (c.type === 'circle') {
        st.act('circle', TURN * turnRate * dt);
        if (want.at !== undefined && st.step === step && st.controls().value >= aim(want.at)) st.act('next');
      } else if (c.type === 'cut') {
        // (cut as the knife passes the mark: the time taken in slices fine
        // enough that it's there to within a few millimetres)
        const n = Math.max(1, Math.ceil(dt * 240));
        for (let k = 0; k < n && st.step === step; k++) {
          const was = st.controls().value;
          st.tick(dt / n);
          const now = st.controls().value;
          const at = st.ideal().at;
          if (at === undefined) continue;
          const a = aim(at);
          if (a >= Math.min(was, now) && a <= Math.max(was, now)) st.act('cut');
        }
        return;
      } else if (c.type === 'wait' || c.type === 'beat') {
        // (a moment, a piece ready or a beat: taken as it comes)
        st.tick(dt);
        if (st.step !== step) return;
        const now = st.ideal();
        if (now.taps?.length) for (const id of now.taps) st.act('tap', id);
        if (st.step === step && !st.controls().pieces && st.controls().value >= aim(want.at)) st.act('next');
        return;
      }
      st.tick(dt);
    },
  };
}

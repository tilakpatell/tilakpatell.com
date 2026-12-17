// The path film's rules: what a strip of frames cannot show by eye, measured.
// Pure (numbers in, numbers out), tested beside; scripts/path-film.mjs feeds
// it from a probe in the page. Every place is in metres with y up, every time
// is the game's clock in milliseconds, every orientation a quaternion [x, y, z, w].
//
//   filmTimes(spanMs, fps) → the game times a strip draws a frame at
//   plants(footSamples) → each run of frames a sole stood on the ground, and how far it slid (cm)
//   floatSink(footSamples) → a planted sole's least and most height over the ground (cm)
//   stride({ speed, clipSpeed }) → the body's speed over its clip's (1 is no skating)
//   pops(frames) → the largest change of any joint between two drawn frames (deg) and when
//   clipSwitches(events) → each change of clip, and whether it faded in under 80 ms
//   turning(frames) → degrees a second, and whether the feet stepped or the body spun
//   cameraTrack(frames) → its distance and height from the walker, its largest jump, under the ground
//   response(pressAt, frames) → game time from a key going down to the body's first move
//   continuity(frames) → every veil, fade or cut of place, with its length
//   judge(numbers) → 'break' | 'rough' | 'absent' | null, by the lane's bar

export const BAR = {
  plantCm: 4, // a sole within this of the ground is planted
  plantFrames: 3, // and must stay so this many frames to be a plant
  slideBreakCm: 5, // a slide over this is a break (the brief)
  slideRoughCm: 2, // over this, rough (the saber lane's bar)
  popDeg: 45, // a joint turning this much between two drawn frames is a pop
  snapMs: 80, // a change of clip faster than this is a snap
  movedM: 0.01, // the body has moved once it is this far from where it was
  cutM: 3, // the camera moving this far in one frame is a cut
  cutDeg: 60, // or turning this far
  veil: 0.5, // a veil or fade this opaque hides the picture
};

const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const flat = (a) => Math.hypot(a[0], a[2]);
const round = (v, k = 1) => Math.round(v * 10 ** k) / 10 ** k;

export function filmTimes(spanMs, fps) {
  if (!(fps > 0) || !(spanMs >= 0)) throw new Error('filmTimes needs a span and a rate');
  const out = [];
  for (let n = 0; ; n++) {
    const t = Math.round((1000 * n) / fps);
    if (t > spanMs) return out;
    out.push(t);
  }
}

const height = (s) => s.p[1] - s.ground;

export function plants(samples, bar = BAR) {
  const out = [];
  let run = [];
  const close = () => {
    if (run.length >= bar.plantFrames) {
      const a = run[0].p;
      let most = 0;
      for (const s of run) most = Math.max(most, flat(sub(s.p, a)));
      out.push({ from: run[0].t, to: run.at(-1).t, cm: round(most * 100, 2) });
    }
    run = [];
  };
  for (const s of samples) {
    if (Number.isFinite(s.ground) && Math.abs(height(s)) * 100 <= bar.plantCm) run.push(s);
    else close();
  }
  close();
  return out;
}

export function floatSink(samples, bar = BAR) {
  const hs = samples.filter((s) => Number.isFinite(s.ground) && Math.abs(height(s)) * 100 <= bar.plantCm).map(height);
  if (!hs.length) return null;
  return { least: round(Math.min(...hs) * 100), most: round(Math.max(...hs) * 100) };
}

export function stride({ speed, clipSpeed }) {
  if (!(clipSpeed > 0)) return null;
  return round(speed / clipSpeed, 2);
}

export function quatAngle(a, b) {
  const d = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]));
  return (2 * Math.acos(d) * 180) / Math.PI;
}

export function pops(frames) {
  let best = { deg: 0, joint: null, at: null };
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].joints;
    const b = frames[i].joints;
    for (const name of Object.keys(b)) {
      if (!a[name]) continue;
      const deg = quatAngle(a[name], b[name]);
      if (deg > best.deg) best = { deg, joint: name, at: frames[i].t };
    }
  }
  return best;
}

export function clipSwitches(events, bar = BAR) {
  const out = [];
  for (let i = 1; i < events.length; i++) {
    if (events[i].clip === events[i - 1].clip) continue;
    out.push({ at: events[i].t, from: events[i - 1].clip, to: events[i].clip, fadeMs: events[i].fade, snap: events[i].fade < bar.snapMs });
  }
  return out;
}

const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export function turning(frames) {
  if (frames.length < 2) return { degPerS: 0, stepped: false };
  let turned = 0;
  for (let i = 1; i < frames.length; i++) turned += Math.abs(wrap(frames[i].yaw - frames[i - 1].yaw));
  const secs = (frames.at(-1).t - frames[0].t) / 1000;
  return { degPerS: round(turned / secs, 2), stepped: frames.some((f) => f.feetMoved) };
}

const angleBetween = (a, b) => {
  const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (len(a) * len(b) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
};

export function cameraTrack(frames) {
  const dists = [];
  const heights = [];
  const under = [];
  let jump = { m: 0, deg: 0, at: null };
  frames.forEach((f, i) => {
    if (f.body) {
      dists.push(len(sub(f.cam, f.body)));
      heights.push(f.cam[1] - f.body[1]);
    }
    if (Number.isFinite(f.ground) && f.cam[1] < f.ground) under.push(f.t);
    if (i) {
      const m = len(sub(f.cam, frames[i - 1].cam));
      const deg = angleBetween(f.look, frames[i - 1].look);
      if (m + deg / 30 > jump.m + jump.deg / 30) jump = { m, deg, at: f.t };
    }
  });
  const span = (xs) => (xs.length ? { least: Math.min(...xs), most: Math.max(...xs) } : null);
  return { dist: span(dists), height: span(heights), under, jump };
}

export function response(pressAt, frames, bar = BAR) {
  const before = frames.filter((f) => f.t <= pressAt).at(-1) ?? frames[0];
  if (!before) return null;
  const moved = frames.find((f) => f.t > pressAt && len(sub(f.body, before.body)) >= bar.movedM);
  return moved ? moved.t - pressAt : null;
}

export function continuity(frames, bar = BAR) {
  const out = [];
  let veilFrom = null;
  frames.forEach((f, i) => {
    const veiled = (f.veil ?? 0) >= bar.veil;
    if (veiled && veilFrom === null) veilFrom = f.t;
    if (!veiled && veilFrom !== null) {
      out.push({ kind: 'veil', at: veilFrom, ms: f.t - veilFrom });
      veilFrom = null;
    }
    if (i) {
      const m = len(sub(f.cam, frames[i - 1].cam));
      const deg = angleBetween(f.look, frames[i - 1].look);
      if (m >= bar.cutM || deg >= bar.cutDeg) out.push({ kind: 'cut', at: f.t, ms: 0, m: round(m, 2), deg: round(deg) });
    }
  });
  if (veilFrom !== null) out.push({ kind: 'veil', at: veilFrom, ms: frames.at(-1).t - veilFrom });
  return out;
}

export function judge({ absent = false, slideCm = 0, popDeg = 0, under = 0, cuts = 0, rest = 0, still = 0, snaps = 0, stride: s = null } = {}, bar = BAR) {
  if (absent) return 'absent';
  if (slideCm > bar.slideBreakCm || popDeg >= bar.popDeg || under > 0 || cuts > 0 || rest > 0 || still > 0) return 'break';
  if (slideCm > bar.slideRoughCm || snaps > 0 || (s !== null && Math.abs(s - 1) > 0.25)) return 'rough';
  return null;
}

// the camera's turn between frames, in degrees a second: the most and the mean over a strip
export function cameraTurn(frames) {
  const rates = [];
  for (let i = 1; i < frames.length; i++) {
    const dt = (frames[i].t - frames[i - 1].t) / 1000;
    if (dt > 0) rates.push(angleBetween(frames[i].look, frames[i - 1].look) / dt);
  }
  if (!rates.length) return { most: 0, mean: 0 };
  return { most: Math.max(...rates), mean: rates.reduce((a, b) => a + b, 0) / rates.length };
}

// the share of a box on the screen that panels over it cover, an overlap counted once (sampled on a 40 × 40 grid)
export function covered(box, rects, n = 40) {
  if (!box || !(box.w > 0 && box.h > 0)) return null;
  let hit = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = box.x + ((i + 0.5) / n) * box.w;
      const y = box.y + ((j + 0.5) / n) * box.h;
      if (rects.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) hit++;
    }
  }
  return round(hit / (n * n), 3);
}

// what each bystander did between a shot and a moment later: moved (over 0.5 m), its mood, its stress
export function reactions(before, after) {
  const now = new Map(after.map((a) => [a.key, a]));
  return before.map((b) => {
    const a = now.get(b.key);
    const did = [];
    if (!a) return { key: b.key, did: ['gone'] };
    const m = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
    if (m > 0.5) did.push(`moved ${round(m)} m`);
    if (a.mood !== b.mood) did.push(`mood ${b.mood} → ${a.mood}`);
    if (Math.abs((a.stress ?? 0) - (b.stress ?? 0)) >= 0.05) did.push(`stress ${a.stress - b.stress > 0 ? '+' : ''}${round(a.stress - b.stress, 2)}`);
    return { key: b.key, did };
  });
}

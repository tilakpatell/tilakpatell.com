// The character's proof on Tatooine's path (#/tatooine?path): what a strip of
// its frames says against the lane's bar (#3001 7802499826). Pure: frames in,
// numbers out; tatooine-path.mjs reads the frames from the page's hook
// (window.__tatooine__.path.read()), one a game frame.
//
//   a frame  { t, body: { at, velocity, grounded }, gait: { rate, call }, figure: { bones, pre,
//              soles, weights, one }, camera: { at, ground } }
//   held(frames)    a planted sole's most slip over its plant and its most height off the ground (cm)
//   strides(frames, clips)  the stride's rate against the ground covered, at a walk, a run and a sprint (%)
//   joints(frames)  the most any joint turns between two frames (deg), and the most the holding adds
//   eye(frames)     the camera's least height over the ground under it (m)
//   played(frames)  each one-shot called and each played as a clip
//   shake(frames)   the camera's most jolt a frame beyond the body's (cm)
//   verdict(numbers) → the breaks, against the bar

export const BAR = Object.freeze({ slipCm: 2, soleCm: 1, strideErr: 0.03, jointDeg: 15, shakeCm: 0.5 });
export const SPEEDS = Object.freeze({ walk: 1.4, run: 3.4, sprint: 6 });

const MOVERS = new Set(['walk', 'run', 'sprint', 'walkBack', 'runBack', 'walkLeft', 'runLeft', 'walkRight', 'runRight']);
const flat = (v) => Math.hypot(v[0], v[2]);
const round = (v, k = 2) => (v === null || v === undefined ? null : Math.round(v * 10 ** k) / 10 ** k);
const angle = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

export function held(frames) {
  let slip = 0, sole = 0, plants = 0;
  for (const side of ['left', 'right']) {
    let from = null;
    for (const f of frames) {
      const s = f.figure?.soles?.[side];
      if (!s?.planted || !f.body.grounded) {
        from = null;
        continue;
      }
      if (!from) {
        from = s.at;
        plants++;
      }
      sole = Math.max(sole, Math.abs(s.sole));
      slip = Math.max(slip, Math.hypot(s.at[0] - from[0], s.at[2] - from[2]));
    }
  }
  return { slipCm: round(slip * 100), soleCm: round(sole * 100), plants };
}

/** At each steady speed, the drawn stride (the rate times the drawn clips' own speed) against the speed. */
export function strides(frames, clips) {
  const out = {};
  for (const [name, speed] of Object.entries(SPEEDS)) {
    const errs = [];
    for (const f of frames) {
      const v = flat(f.body.velocity);
      if (!f.body.grounded || Math.abs(v - speed) > 0.02 * speed) continue;
      let w = 0, natural = 0;
      for (const [role, k] of Object.entries(f.figure?.weights ?? {})) {
        if (!MOVERS.has(role)) continue;
        w += k;
        natural += k * clips[role].speed;
      }
      if (w < 0.99) continue;
      errs.push(Math.abs((f.gait.rate * natural) / w - v) / v);
    }
    out[name] = errs.length ? { frames: errs.length, mostErr: round(Math.max(...errs), 4) } : null;
  }
  return out;
}

export function joints(frames) {
  let most = 0, mostAt = null, added = 0, addedAt = null;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].figure, b = frames[i].figure;
    if (!a || !b) continue;
    for (const [name, q] of Object.entries(b.bones)) {
      if (!a.bones[name]) continue;
      const d = angle(a.bones[name], q);
      if (d > most) [most, mostAt] = [d, `${name} at ${frames[i].t} ms`];
      const own = a.pre?.[name] && b.pre?.[name] ? angle(a.pre[name], b.pre[name]) : d;
      if (d - own > added) [added, addedAt] = [d - own, `${name} at ${frames[i].t} ms`];
    }
  }
  return { mostDeg: round(most, 1), mostAt, addedDeg: round(added, 1), addedAt };
}

export function eye(frames) {
  let least = Infinity, under = 0;
  for (const f of frames) {
    const h = f.camera.at[1] - f.camera.ground;
    least = Math.min(least, h);
    if (h < 0) under++;
  }
  return { leastM: round(least, 3), under };
}

export function played(frames) {
  const calls = [], ones = [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.gait.call) calls.push(`${f.gait.call} at ${f.t} ms`);
    const one = f.figure?.one;
    if (one && one !== frames[i - 1]?.figure?.one) ones.push(`${one} at ${f.t} ms`);
  }
  return { calls, ones };
}

export function shake(frames) {
  let most = 0;
  for (let i = 1; i < frames.length - 1; i++) {
    const c = [0, 1, 2].map((a) => frames[i + 1].camera.at[a] - 2 * frames[i].camera.at[a] + frames[i - 1].camera.at[a]);
    const b = [0, 1, 2].map((a) => frames[i + 1].body.at[a] - 2 * frames[i].body.at[a] + frames[i - 1].body.at[a]);
    most = Math.max(most, Math.hypot(...c) - Math.hypot(...b));
  }
  return { mostCm: round(Math.max(0, most) * 100) };
}

/** The breaks among a strip's numbers. */
export function verdict({ held: h, strides: s, joints: j, eye: e, shake: k = null }, bar = BAR) {
  const out = [];
  if (h.slipCm > bar.slipCm) out.push(`a planted foot slipped ${h.slipCm} cm`);
  if (h.soleCm > bar.soleCm) out.push(`a planted sole ${h.soleCm} cm off the ground`);
  for (const [n, v] of Object.entries(s ?? {})) if (v && v.mostErr > bar.strideErr) out.push(`the ${n}'s stride ${round(v.mostErr * 100, 1)}% off`);
  if (j.addedDeg > bar.jointDeg) out.push(`the holding turned a joint ${j.addedDeg}° in a frame (${j.addedAt})`);
  if (e.under) out.push(`the eye under the ground ${e.under} frames`);
  if (k && k.mostCm > bar.shakeCm) out.push(`the camera jolted ${k.mostCm} cm`);
  return out;
}

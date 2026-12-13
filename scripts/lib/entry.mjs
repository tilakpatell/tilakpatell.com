// The sums behind scripts/dickansh-entry.mjs, pure and tested beside: the
// hero's entry's record cut into its phases.
//
//   phaseRows(rec, { pressed, reelAt, partyAt }) → a row a phase: the press
//     to the count's first frame ('press'), each of the count, the boom, the
//     slow motion (the clip's stretch apart, 'clip', where it played), the
//     reveal, and the party's first second; each with its frames, the longest
//     frame and those over 50 ms, the long tasks, and what the chip was asked
//     for (compiles, links, new pictures, pictures written again and buffers, with their MB) and React's
//     commits.
//   rec: { frames: [[t, gap, phase, clip]], tasks: [[t, ms]], gl: [[t, kind,
//     bytes]], commits: [t] }, `t` in the page's ms.

const round = (x, k = 10) => Math.round(x * k) / k;

export function phaseRows(rec, { pressed = 0, reelAt = null, partyAt = Infinity } = {}) {
  // each frame named: its phase, the clip's stretch apart, the party's first second
  const named = rec.frames.map(([t, gap, phase, clip]) => {
    let name = phase;
    if (phase === 'party' || (t >= partyAt && !['count', 'boom', 'slowmo', 'reveal'].includes(phase))) name = 'party';
    else if (clip && reelAt != null && phase === 'slowmo') name = 'clip';
    else if (!['count', 'boom', 'slowmo', 'reveal'].includes(phase)) name = 'press';
    return { t, gap, name };
  });
  const order = ['press', 'count', 'boom', 'slowmo', 'clip', 'reveal', 'party'];
  const spans = new Map();
  for (const f of named) {
    const s = spans.get(f.name) ?? { from: f.t - f.gap, to: f.t, gaps: [] };
    s.from = Math.min(s.from, f.t - f.gap);
    s.to = Math.max(s.to, f.t);
    s.gaps.push(f.gap);
    spans.set(f.name, s);
  }
  const rows = [];
  for (const phase of order) {
    const s = spans.get(phase);
    if (!s) continue;
    const inside = ([t]) => t >= s.from && t < s.to;
    const tasks = rec.tasks.filter(inside);
    const gl = rec.gl.filter(inside);
    const of = (kind) => gl.filter((g) => g[1] === kind);
    const mb = (list) => round(list.reduce((a, g) => a + (g[2] || 0), 0) / 1048576);
    rows.push({
      phase,
      s: round((s.to - s.from) / 1000, 100),
      frames: s.gaps.length,
      longest: Math.round(Math.max(0, ...s.gaps)),
      over50: s.gaps.filter((g) => g > 50).length,
      tasks: tasks.length,
      taskMs: Math.round(tasks.reduce((a, [, ms]) => a + ms, 0)),
      compiles: of('compile').length,
      links: of('link').length,
      textures: of('texture').length,
      textureMB: mb(of('texture')),
      updates: of('update').length,
      updateMB: mb(of('update')),
      buffers: of('buffer').length,
      bufferMB: mb(of('buffer')),
      commits: rec.commits.filter((t) => t >= s.from && t < s.to).length,
    });
  }
  return rows.map((r) => ({ ...r, since: Math.round(pressed) }));
}

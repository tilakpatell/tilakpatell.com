// A glyph's SVG path read into polylines (the absolute commands the glyphs use: M L H V Q A Z), so the painter draws
// lines only and a stroke can be cut to the middle share of its length (a worn part of the plot's hull). Pure.

const STEPS = 12; // (points along a curve: a glyph is 24 units, so a segment is a unit or two)

// an SVG arc from its two ends to its centre and its two angles (the SVG spec's appendix, F.6.5)
const arcPoints = ([x1, y1], rx, ry, phi, large, sweep, [x2, y2], steps) => {
  const c = Math.cos((phi * Math.PI) / 180);
  const s = Math.sin((phi * Math.PI) / 180);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = c * dx + s * dy;
  const y1p = -s * dx + c * dy;
  const k = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (k > 1) [rx, ry] = [rx * Math.sqrt(k), ry * Math.sqrt(k)];
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const f = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (f * rx * y1p) / ry;
  const cyp = (-f * ry * x1p) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2;
  const cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const out = [];
  for (let i = 1; i <= steps; i++) {
    const t = t1 + (dt * i) / steps;
    const ex = rx * Math.cos(t);
    const ey = ry * Math.sin(t);
    out.push([c * ex - s * ey + cx, s * ex + c * ey + cy]);
  }
  out[out.length - 1] = [x2, y2];
  return out;
};

export const polylines = (d, steps = STEPS) => {
  const runs = [];
  let run = null;
  let at = [0, 0];
  for (const [, cmd, args] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    if (!'MLHVQAZ'.includes(cmd)) throw new Error(`path: no reading for ${cmd}`);
    const n = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
    if (cmd === 'M') {
      run = [[n[0], n[1]]];
      runs.push(run);
      at = [n[0], n[1]];
      for (let i = 2; i + 1 < n.length; i += 2) run.push((at = [n[i], n[i + 1]]));
    } else if (cmd === 'L') for (let i = 0; i + 1 < n.length; i += 2) run.push((at = [n[i], n[i + 1]]));
    else if (cmd === 'H') for (const x of n) run.push((at = [x, at[1]]));
    else if (cmd === 'V') for (const y of n) run.push((at = [at[0], y]));
    else if (cmd === 'Z') run.push((at = [...run[0]]));
    else if (cmd === 'Q') {
      for (let i = 0; i + 3 < n.length; i += 4) {
        const [p0, q, p1] = [at, [n[i], n[i + 1]], [n[i + 2], n[i + 3]]];
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          run.push([
            (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * q[0] + t * t * p1[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * q[1] + t * t * p1[1],
          ]);
        }
        run[run.length - 1] = p1;
        at = p1;
      }
    } else if (cmd === 'A') {
      for (let i = 0; i + 6 < n.length; i += 7) {
        const end = [n[i + 5], n[i + 6]];
        run.push(...arcPoints(at, n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], end, steps));
        at = end;
      }
    }
  }
  return runs;
};

export const lengthOf = (run) =>
  run.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - run[i][0], p[1] - run[i][1]), 0);

// the point at a distance along a run
const along = (run, d) => {
  for (let i = 1; i < run.length; i++) {
    const seg = Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]);
    if (d <= seg || i === run.length - 1) {
      const t = seg ? Math.min(1, d / seg) : 0;
      return {
        i,
        p: [run[i - 1][0] + (run[i][0] - run[i - 1][0]) * t, run[i - 1][1] + (run[i][1] - run[i - 1][1]) * t],
      };
    }
    d -= seg;
  }
  return { i: run.length - 1, p: run.at(-1) };
};

// the middle `share` of a run's length, about its middle
export const trim = (run, share) => {
  if (share >= 1) return run;
  const L = lengthOf(run);
  const a = along(run, (L * (1 - share)) / 2);
  const b = along(run, (L * (1 + share)) / 2);
  return [a.p, ...run.slice(a.i, b.i), b.p];
};

// The one painter (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §3.4, §11, and its first amendment):
// any list of strokes in the sight's units onto a 2D canvas, the casing under (a dark stroke a unit wider each side,
// round-ended) and the line over. It batches: every casing of one weight and dash in one stroke(), then every line of
// one colour, weight and dash in one, so a whole plot is a handful of strokes. It never sets a font, a filter, a shadow
// or a blend, and never reads the page: what it is given is all it knows. expand() is pure; paint() only draws.
//
//   stroke: { role, w, run | runs | arc: [x, y, r, from, to] (bearings: 0 up, clockwise) | dot: [x, y, r] |
//             glyph: id, at, size; dash? }
import { GLYPHS } from './glyphs.js';
import { polylines } from './path.js';

const ROLES = new Set(['ink', 'full', 'faint', 'track', 'accent', 'warn', 'amber', 'friend']);

// a glyph from glyphs.js at its place and size, as runs, arcs and dots in its stroke's role and weight
export const expand = (s) => {
  if (!s.glyph) return [s];
  const items = GLYPHS[s.glyph];
  if (!items) throw new Error(`paint: no glyph ${s.glyph}`);
  const k = s.size / 24;
  const [ox, oy] = s.at;
  const out = [];
  for (const it of items) {
    if (it.dot && it.c) out.push({ role: s.role, dot: [ox + it.c[0] * k, oy + it.c[1] * k, it.c[2] * k] });
    else if (it.c)
      out.push({ role: s.role, w: s.w, arc: [ox + it.c[0] * k, oy + it.c[1] * k, it.c[2] * k, 0, 360], dash: s.dash });
    else if (it.e)
      out.push({
        role: s.role,
        w: s.w,
        ellipse: [ox + it.e[0] * k, oy + it.e[1] * k, it.e[2] * k, it.e[3] * k],
        dash: s.dash,
      });
    else
      out.push({
        role: s.role,
        w: s.w,
        runs: polylines(it.d).map((r) => r.map(([x, y]) => [ox + x * k, oy + y * k])),
        dash: s.dash,
      });
  }
  return out;
};

const rad = (bearing) => ((bearing - 90) * Math.PI) / 180;

const trace = (ctx, s, u, [ox, oy]) => {
  const P = ([x, y]) => [ox + x * u, oy + y * u];
  for (const run of s.runs ?? (s.run ? [s.run] : [])) {
    const [x0, y0] = P(run[0]);
    ctx.moveTo(x0, y0);
    for (const p of run.slice(1)) ctx.lineTo(...P(p));
  }
  if (s.arc) {
    const [x, y, r, a, b] = s.arc;
    const [cx, cy] = P([x, y]);
    const [px, py] = [cx + r * u * Math.cos(rad(a)), cy + r * u * Math.sin(rad(a))];
    ctx.moveTo(px, py);
    ctx.arc(cx, cy, r * u, rad(a), rad(b));
  }
  if (s.ellipse) {
    const [x, y, rx, ry] = s.ellipse;
    const [cx, cy] = P([x, y]);
    ctx.moveTo(cx + rx * u, cy);
    ctx.ellipse(cx, cy, rx * u, ry * u, 0, 0, Math.PI * 2);
  }
  if (s.dot) {
    const [x, y, r] = s.dot;
    const [cx, cy] = P([x, y]);
    ctx.moveTo(cx + r * u, cy);
    ctx.arc(cx, cy, r * u, 0, Math.PI * 2);
  }
};

const keyOf = (s, role) => `${role}|${s.dot ? 'dot' : s.w}|${s.dash ? s.dash.join(',') : ''}`;

export const paint = (ctx, list, look, { at = [0, 0], u = look.u } = {}) => {
  const flat = list.flatMap(expand);
  for (const s of flat) if (!ROLES.has(s.role)) throw new Error(`paint: no colour ${s.role}`);
  // optional underlay fills (e.g. dark translucent radar platter backing), always drawn before casings and lines
  const fills = [];
  const casings = new Map();
  const lines = new Map();
  for (const s of flat) {
    if (s.fill) fills.push(s);
    if (s.fill && !s.w && !s.dot) continue;
    const ck = keyOf(s, 'casing');
    if (!casings.has(ck)) casings.set(ck, []);
    casings.get(ck).push(s);
    const lk = keyOf(s, s.role);
    if (!lines.has(lk)) lines.set(lk, []);
    lines.get(lk).push(s);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of fills) {
    const fillColour = s.fill === true ? look.casing : s.fill in look ? look[s.fill] : s.fill;
    ctx.setLineDash([]);
    ctx.beginPath();
    trace(ctx, s, u, at);
    if (!s.arc && !s.ellipse && !s.dot) ctx.closePath();
    ctx.fillStyle = fillColour;
    ctx.fill();
  }
  const pass = (batch, colour, casing) => {
    const s0 = batch[0];
    ctx.setLineDash(s0.dash ? s0.dash.map((d) => d * u) : []);
    ctx.beginPath();
    for (const s of batch) trace(ctx, s, u, at);
    if (s0.dot && !casing) {
      ctx.fillStyle = colour;
      ctx.fill();
      return;
    }
    ctx.lineWidth = s0.dot ? 2 * u : (s0.w + (casing ? 2 : 0)) * u;
    ctx.strokeStyle = colour;
    ctx.stroke();
  };
  for (const batch of casings.values()) pass(batch, look.casing, true);
  for (const batch of lines.values()) pass(batch, look[batch[0].role], false);
  ctx.setLineDash([]);
};

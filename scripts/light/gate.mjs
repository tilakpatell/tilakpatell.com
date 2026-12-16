// The bench's gate: what the light bench (./bench.mjs) measured, read against
// two lines. TARGET is right: how near a path must come to the reference to
// be called right (src/lib/light/tolerance.js says why each number). BASELINE
// (./baseline.json) is where each path stood when the gate landed; a path
// that moves further from the reference than its baseline by more than the
// noise fails, so nothing gets worse while the lighting lanes bring each path
// to TARGET, and a path's baseline is lowered (never raised) as it improves:
// `node scripts/light/bench.mjs --ci --rebase` writes the better numbers.
// The gate also fails what it cannot vouch for: a measure that is not a number, a path or a measure with no
// baseline (a new case lands with its row: --rebase writes it), and, when the whole set was run (`whole`), a
// baseline row the run no longer measures (a case or a path dropped is a guard dropped: take its row out by hand).
//
// gateOf(report, { baseline, rebase, whole }) → { failed: [lines], past: [lines past TARGET], markdown }

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOISE, NO_EDGE, TARGET, offBy } from '../../src/lib/light/tolerance.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(HERE, 'baseline.json');

export function readBaseline(file = BASELINE) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

// a row's distances from right, one number each, larger worse
export function distances(r) {
  const out = { error: Math.max(...r.channel), energy: offBy(r.energy), lit: offBy(r.lit), shade: offBy(r.shade) };
  if (r.furnace) out.furnace = Math.max(...r.furnace.map((v) => Math.abs(v - 1)));
  if (r.highlights) {
    // (the mirror row, roughness 0.05, is left out: the star's disc on a mirror is a few pixels the reference
    // draws and no real-time lobe does at three's least roughness; its peak is in the report, not the gate)
    const hs = r.highlights.filter((h) => !/ 0\.05$/.test(h.name));
    out.highlight = Math.max(...hs.map((h) => h.shift ?? 0));
    out.lobe = Math.max(...hs.filter((h) => h.width).map((h) => offBy(h.width)));
  }
  if (r.shadow) {
    out.shadowDark = Math.abs(r.shadow.dark - r.shadow.refDark);
    out.penumbra = offBy(r.shadow.refPenumbra > 0 ? r.shadow.penumbra / r.shadow.refPenumbra : 1);
  }
  if (r.glints) {
    out.glint = Math.max(...r.glints.map((g) => offBy(g.energy)));
    out.peak = Math.max(...r.glints.map((g) => offBy(g.peak)));
  }
  if (r.edge) {
    const none = r.edge.width == null;
    out.edgeWidth = none ? NO_EDGE : Math.min(NO_EDGE, offBy(r.edge.width / r.edge.refWidth));
    out.edgeShift = none ? NO_EDGE : Math.min(NO_EDGE, Math.abs(r.edge.at - r.edge.refAt) / r.edge.refWidth);
  }
  if (r.stray != null) out.stray = r.stray;
  if (r.cast) {
    out.cast = 1 - r.cast.overlap;
    out.castDark = Math.abs(r.cast.dark - r.cast.refDark);
  }
  return out;
}

export function gateOf(report, { baseline = readBaseline(), rebase = process.argv.includes('--rebase'), whole = false } = {}) {
  const failed = [];
  const past = [];
  const lines = ['| case | path | energy | lit | shade | error | furnace | highlight | shadow | its own |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'];
  const next = JSON.parse(JSON.stringify(baseline));
  const seen = new Set();
  // one measure against its line: a number, with a baseline, no worse than it
  const hold = (id, k, v, noise, what) => {
    seen.add(id);
    const base = baseline[id]?.[k];
    if (!Number.isFinite(v)) failed.push(`${id} ${k} is not a number (${v}): nothing was measured`);
    else if (rebase) {
      if (base == null || v < base) (next[id] ??= {})[k] = +v.toFixed(3);
    } else if (base == null) failed.push(`${id} ${k} has no baseline: write it with --rebase`);
    else if (v > base + noise) failed.push(what(base));
  };
  for (const c of report.cases) {
    for (const [path, r] of Object.entries(c.paths)) {
      const id = `${c.name}/${c.light}/${path}`;
      if (r.error) {
        failed.push(`${id}: did not draw (${r.error})`);
        continue;
      }
      const d = distances(r);
      for (const [k, v] of Object.entries(d)) {
        if (!(k in TARGET)) continue;
        if (v > TARGET[k]) past.push(`${id} ${k} ${v.toFixed(3)} (right is ≤ ${TARGET[k]})`);
        hold(id, k, v, NOISE[k] ?? 0, (base) => `${id} ${k} ${v.toFixed(3)}, worse than its baseline ${base}`);
      }
      const f = (x) => (x == null ? '' : x.toFixed(2));
      lines.push(`| ${c.name} ${c.light} | ${path} | ${f(r.energy)} | ${f(r.lit)} | ${f(r.shade)} | ${f(Math.max(...r.channel))} | ${f(d.furnace)} | ${d.highlight == null ? '' : `${f(d.highlight)} / ${f(d.lobe)}`} | ${r.shadow ? `${f(r.shadow.dark)} (${f(r.shadow.refDark)}) / ${f(r.shadow.penumbra)} (${f(r.shadow.refPenumbra)})` : ''} | ${['glint', 'peak', 'edgeWidth', 'edgeShift', 'stray', 'cast', 'castDark'].filter((k) => d[k] != null).map((k) => `${k} ${d[k].toFixed(k === 'stray' ? 3 : 2)}`).join(', ')} |`);
    }
    for (const [pair, e] of Object.entries(c.agree ?? {})) {
      const v = offBy(e.energy);
      if (v > TARGET.agree) past.push(`${c.name}/${c.light} ${pair} paths differ by ${v.toFixed(3)} in light (right is ≤ ${TARGET.agree})`);
      const id = `${c.name}/${c.light}/${pair}`;
      hold(id, 'agree', v, NOISE.agree, (base) => `${id} the two paths ${v.toFixed(3)} apart, worse than ${base}`);
    }
  }
  if (whole && !rebase) for (const id of Object.keys(baseline)) if (!seen.has(id)) failed.push(`${id} has a baseline and was not measured: a guard dropped`);
  if (rebase) writeFileSync(BASELINE, `${JSON.stringify(next, null, 1)}\n`);
  const markdown = [
    `# Light bench (${report.mode}, ${report.size.join(' × ')}, ${report.spp} samples)`,
    '',
    'energy, lit, shade: the path’s light ÷ the reference’s over the subject, its brightest third and its darkest third (1 is right); error: the mean absolute error of the worst channel, a share of the subject’s mean light; furnace: how far a white metal sphere under a white sky is from white; highlight: how far the glint sits from the reference’s (sphere radii) / its width’s ratio; shadow: the umbra’s darkness and the penumbra’s width (pixels), the reference’s in brackets; its own: a case’s own measures, each a distance from right (glint and peak: a ball’s whole light and its brightest patch, the worst material, in stops; edgeWidth, edgeShift: a close shadow edge’s width in stops and its place in widths; stray: light where the reference has none, a share of the lit side; cast: one less the overlap of a cast shadow with the reference’s; castDark: the light in it).',
    '',
    ...lines,
    '',
    `## Past right (${past.length})`,
    '',
    ...past.map((l) => `- ${l}`),
    '',
    `## Worse than its baseline (${failed.length})`,
    '',
    ...failed.map((l) => `- ${l}`),
    '',
  ].join('\n');
  return { failed, past, markdown };
}

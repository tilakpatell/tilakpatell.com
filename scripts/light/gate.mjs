// The bench's gate: what the light bench (./bench.mjs) measured, read against
// two lines. TARGET is right: how near a path must come to the reference to
// be called right (src/lib/light/tolerance.js says why each number). BASELINE
// (./baseline.json) is where each path stood when the gate landed; a path
// that moves further from the reference than its baseline by more than the
// noise fails, so nothing gets worse while the lighting lanes bring each path
// to TARGET, and a path's baseline is lowered (never raised) as it improves:
// `node scripts/light/bench.mjs --ci --rebase` writes the better numbers.
//
// gateOf(report, { baseline }) → { failed: [lines], past: [lines past TARGET], markdown }

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOISE, TARGET, offBy } from '../../src/lib/light/tolerance.js';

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
  return out;
}

export function gateOf(report, { baseline = readBaseline(), rebase = process.argv.includes('--rebase') } = {}) {
  const failed = [];
  const past = [];
  const lines = ['| case | path | energy | lit | shade | error | furnace | highlight | shadow |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'];
  const next = JSON.parse(JSON.stringify(baseline));
  for (const c of report.cases) {
    for (const [path, r] of Object.entries(c.paths)) {
      const id = `${c.name}/${c.light}/${path}`;
      if (r.error) {
        failed.push(`${id}: did not draw (${r.error})`);
        continue;
      }
      const d = distances(r);
      const base = baseline[id] ?? null;
      for (const [k, v] of Object.entries(d)) {
        if (!(k in TARGET)) continue;
        if (v > TARGET[k]) past.push(`${id} ${k} ${v.toFixed(3)} (right is ≤ ${TARGET[k]})`);
        if (base && base[k] != null && v > base[k] + (NOISE[k] ?? 0)) failed.push(`${id} ${k} ${v.toFixed(3)}, worse than its baseline ${base[k]}`);
        if (rebase && (!next[id] || next[id][k] == null || v < next[id][k])) (next[id] ??= {})[k] = +v.toFixed(3);
      }
      const f = (x) => (x == null ? '' : x.toFixed(2));
      lines.push(`| ${c.name} ${c.light} | ${path} | ${f(r.energy)} | ${f(r.lit)} | ${f(r.shade)} | ${f(Math.max(...r.channel))} | ${f(d.furnace)} | ${d.highlight == null ? '' : `${f(d.highlight)} / ${f(d.lobe)}`} | ${r.shadow ? `${f(r.shadow.dark)} (${f(r.shadow.refDark)}) / ${f(r.shadow.penumbra)} (${f(r.shadow.refPenumbra)})` : ''} |`);
    }
    for (const [pair, e] of Object.entries(c.agree ?? {})) {
      const v = offBy(e.energy);
      if (v > TARGET.agree) past.push(`${c.name}/${c.light} ${pair} paths differ by ${v.toFixed(3)} in light (right is ≤ ${TARGET.agree})`);
      const id = `${c.name}/${c.light}/${pair}`;
      const base = baseline[id];
      if (base?.agree != null && v > base.agree + NOISE.agree) failed.push(`${id} the two paths ${v.toFixed(3)} apart, worse than ${base.agree}`);
      if (rebase && (!next[id] || next[id].agree == null || v < next[id].agree)) (next[id] ??= {}).agree = +v.toFixed(3);
    }
  }
  if (rebase) writeFileSync(BASELINE, `${JSON.stringify(next, null, 1)}\n`);
  const markdown = [
    `# Light bench (${report.mode}, ${report.size.join(' × ')}, ${report.spp} samples)`,
    '',
    'energy, lit, shade: the path’s light ÷ the reference’s over the subject, its brightest third and its darkest third (1 is right); error: the mean absolute error of the worst channel, a share of the subject’s mean light; furnace: how far a white metal sphere under a white sky is from white; highlight: how far the glint sits from the reference’s (sphere radii) / its width’s ratio; shadow: the umbra’s darkness and the penumbra’s width (pixels), the reference’s in brackets.',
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

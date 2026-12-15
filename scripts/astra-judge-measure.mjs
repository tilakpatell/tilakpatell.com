// The photoreal judge's verdict: every survey shot (scripts/astra-judge.mjs)
// measured by scripts/lib/photoreal.mjs against the real photographs of its
// type and view (scripts/astra-judge-refs.mjs), and the faults ranked, each
// with its world, camera, picture, measure, threshold and owning lane.
//   node scripts/astra-judge-measure.mjs [--shots lab/astra-judge/shots] [--out docs/superpowers/evidence/astra-judge]
// Writes <out>/references.json (each type and view's measured photographs),
// <out>/faults.json and <out>/faults.md (ranked), and lab/astra-judge/measures.json (every shot's numbers).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { aerial, banding, clipping, colour, holes, likeness, repetition, scale, shimmer, straightness } from './lib/photoreal.mjs';
import { treeForms } from '../src/astra/woodland.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const SHOTS = join(ROOT, arg('shots', 'lab/astra-judge/shots'));
const OUT = join(ROOT, arg('out', 'docs/superpowers/evidence/astra-judge'));
const REFS = join(ROOT, 'docs/superpowers/evidence/astra-judge/references');

// the lanes faults are sent to (the orchestrator's brief, 2026-12-15)
export const LANES = {
  shape: { name: 'ground shape', session: 'session_01HdSkfAsJGP7ohdLdvYXnvr' },
  cover: { name: 'ground cover', session: 'session_01HdSkfEHC3EPqvYWumRU5zm' },
  clouds: { name: 'clouds', session: 'session_01HdSkfBwnAWZv4ZrmUjP98d' },
  sea: { name: 'sea', session: 'session_01HdSkfDMr3V3gEEET6Dp1wi' },
  lava: { name: 'lava', session: 'session_01HdSkfCFvpuJ3GLq1zRiFSt' },
  weather: { name: 'weather', session: 'session_01HdSkfB3LmHXGNjKa61kbTu' },
  flight: { name: 'planet flight and readiness', session: 'session_01HdSkfCAyAhWLfa8JYqindi' },
  light: { name: 'ground lighting', session: 'session_01HdSkfB33tgAqQ8b97jXK3N' },
  route: { name: 'route (Astra on the site)', session: 'session_01HdSkfCq6cbGW77WkcXLd8M' },
};
const VEG = new Set(['forest', 'jungle', 'grassland', 'tundra', 'temperate']);
// who owns a measure's fault, by the measure, the view and the world's type
export function owner(measure, view, type) {
  if (measure === 'low-vs-ultra') return 'route';
  if (type === 'gas giant') return view === 'orbit' ? 'route' : 'clouds';
  if (measure === 'aerial') return 'weather';
  if (measure === 'holes') return 'shape';
  if (measure === 'silhouette') return 'light';
  if (measure === 'scale') return 'cover';
  if (measure === 'shimmer') return VEG.has(type) ? 'cover' : 'shape';
  if (measure === 'clipping' || measure === 'banding') return view === 'orbit' ? 'clouds' : 'light';
  if (measure === 'repetition' || measure === 'straight') return view === 'foot' && VEG.has(type) ? 'cover' : 'shape';
  // colour
  if (type === 'ocean') return 'sea';
  if (type === 'volcanic') return 'lava';
  if (view === 'orbit') return 'clouds';
  return VEG.has(type) && view !== 'high' ? 'cover' : 'light';
}

const read = async (file) => {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
};
const pow2 = (n) => 2 ** Math.floor(Math.log2(n));
// the ground's crop: under the horizon when there is one, else the middle
const cropOf = (img, horizonRow) => {
  const top = horizonRow ?? Math.floor(img.height * 0.2);
  const n = Math.min(256, pow2(Math.min(img.width, img.height - top)));
  return { x: Math.floor((img.width - n) / 2), y: Math.max(top, img.height - n), n };
};
async function measure(file) {
  const img = await read(file);
  const air = aerial(img);
  const crop = cropOf(img, air?.horizonRow);
  return {
    colour: colour(img),
    clipping: clipping(img),
    aerial: air,
    repetition: repetition(img, crop),
    straight: straightness(img, { top: air ? air.horizonRow + 12 : 0 }), // the horizon itself is a line the photographs have too
    banding: banding(img),
    holes: holes(img),
  };
}

const stat = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length);
  return { n: v.length, mean, sd, min: v[0], max: v[v.length - 1], p50: v[Math.floor(0.5 * (v.length - 1))], p90: v[Math.floor(0.9 * (v.length - 1))] };
};

// 1. the photographs
const sources = JSON.parse(readFileSync(join(REFS, 'sources.json'), 'utf8'));
const refs = [];
for (const s of sources) refs.push({ ...s, m: await measure(join(REFS, `${s.id}.jpg`)) });
const groupOf = (type, view, time = 'noon') => {
  const exact = refs.filter((r) => r.types.includes(type) && r.view === view && r.time === time);
  if (exact.length >= 2) return { refs: exact, match: 'type and view' };
  const near = refs.filter((r) => r.types.includes(type) && r.time === time && (r.view === view || (view === 'low' && r.view === 'high') || (view === 'high' && r.view === 'low')));
  if (near.length >= 2) return { refs: near, match: 'type, a neighbouring view' };
  const anyType = refs.filter((r) => r.view === view && r.time === time);
  if (anyType.length >= 2) return { refs: anyType, match: 'view, any type' };
  return { refs: [], match: 'none' };
};
const summary = (rs) => ({
  chroma: stat(rs.map((r) => r.m.colour.chroma)),
  saturation: stat(rs.map((r) => r.m.colour.saturation)),
  L: stat(rs.map((r) => r.m.colour.L)),
  a: stat(rs.map((r) => r.m.colour.a)),
  b: stat(rs.map((r) => r.m.colour.b)),
  aerial: stat(rs.map((r) => r.m.aerial?.contrastRatio)),
  repetition: stat(rs.map((r) => r.m.repetition.peak)),
  line: stat(rs.map((r) => r.m.straight.line)),
  axial: stat(rs.map((r) => r.m.straight.axial)),
  banding: stat(rs.map((r) => r.m.banding.perThousand)),
});
// edges and tiling are judged against the photographs taken in the air or on the ground (a disk's limb and a mosaic's frame are not ground)
const near = summary(refs.filter((r) => r.view !== 'orbit'));

// 2. the survey
const worlds = existsSync(SHOTS) ? readdirSync(SHOTS).filter((d) => existsSync(join(SHOTS, d, 'shots.json'))) : [];
const faults = [];
const rows = [];
const fault = (f) => faults.push({ ...f, lane: owner(f.measure, f.view, f.type), laneName: LANES[owner(f.measure, f.view, f.type)].name });
for (const id of worlds) {
  const rec = JSON.parse(readFileSync(join(SHOTS, id, 'shots.json'), 'utf8'));
  const type = rec.type;
  if (!rec.up || rec.errors?.length) fault({ world: id, at: rec.at, type, view: 'all', time: 'all', quality: 'all', picture: null, measure: 'holes', value: 'did not draw', threshold: 'draws', severity: 'high', note: (rec.errors ?? []).join(' ').slice(0, 200) });
  const got = {};
  for (const s of rec.shots.filter((x) => x.ok)) {
    const file = join(SHOTS, id, `${s.name}.jpg`);
    const m = await measure(file);
    got[s.name] = { s, m, file };
    rows.push({ world: id, type, ...s, m });
    const where = { world: id, at: rec.at, type, view: s.view, time: s.time, quality: s.quality, picture: `lab/astra-judge/shots/${id}/${s.name}.jpg` };
    if (s.name.startsWith('shimmer')) continue;
    // colour and saturation against the photographs of the same type and view, by day
    if (s.time === 'noon') {
      const g = groupOf(type, s.view);
      if (g.refs.length) {
        const r = summary(g.refs);
        const ratio = m.colour.chroma / Math.max(1, r.chroma.mean);
        const lo = Math.min(0.6, (r.chroma.min / r.chroma.mean) * 0.9), hi = Math.max(1.6, (r.chroma.max / r.chroma.mean) * 1.1);
        if (ratio > hi || ratio < lo) fault({ ...where, measure: 'colour', value: `chroma ${m.colour.chroma.toFixed(1)} (${ratio.toFixed(2)}x the photographs' ${r.chroma.mean.toFixed(1)})`, threshold: `${lo.toFixed(2)}x to ${hi.toFixed(2)}x (the photographs' own spread, ${g.match}, n ${g.refs.length})`, severity: ratio > hi * 1.4 || ratio < lo * 0.7 ? 'high' : 'medium', score: Math.abs(Math.log(ratio)) });
        const hue = Math.hypot(m.colour.a - r.a.mean, m.colour.b - r.b.mean);
        const spread = Math.hypot(r.a.sd, r.b.sd);
        if (hue > Math.max(12, 2.5 * spread)) fault({ ...where, measure: 'colour', value: `cast: Lab a ${m.colour.a.toFixed(1)}, b ${m.colour.b.toFixed(1)}, ${hue.toFixed(1)} from the photographs' a ${r.a.mean.toFixed(1)}, b ${r.b.mean.toFixed(1)}`, threshold: `${Math.max(12, 2.5 * spread).toFixed(1)} (2.5 x their spread, at least 12; ${g.match}, n ${g.refs.length})`, severity: hue > 2 * Math.max(12, 2.5 * spread) ? 'high' : 'medium', score: hue / 20 });
      }
    }
    // aerial perspective: by day, looking at a horizon from low flight or the ground
    if ((s.view === 'low' || s.view === 'foot') && s.time !== 'night' && m.aerial && type !== 'gas giant') {
      const lim = Math.max(1, 1.3 * (near.aerial?.p50 ?? 0.75));
      if (m.aerial.contrastRatio > lim) fault({ ...where, measure: 'aerial', value: `far ground keeps ${(100 * m.aerial.contrastRatio).toFixed(0)}% of the near ground's contrast; blue shift ${m.aerial.blueShift.toFixed(1)}`, threshold: `${(100 * lim).toFixed(0)}% (no fall-off at all; the photographs' median is ${(100 * (near.aerial?.p50 ?? 0)).toFixed(0)}%, n ${near.aerial?.n ?? 0})`, severity: m.aerial.contrastRatio > 1.5 * lim ? 'high' : 'medium', score: m.aerial.contrastRatio });
    }
    // tiling, straight edges and grids in the ground
    if (s.time !== 'night') {
      const repLim = Math.max(0.3, (near.repetition?.p90 ?? 0.2));
      if (m.repetition.peak > repLim) fault({ ...where, measure: 'repetition', value: `autocorrelation peak ${m.repetition.peak.toFixed(2)} at lag ${m.repetition.lag?.join(',')} px`, threshold: `${repLim.toFixed(2)} (the air and ground photographs' 90th percentile, at least 0.3)`, severity: m.repetition.peak > 0.5 ? 'high' : 'medium', score: m.repetition.peak * 2 });
      const lineLim = Math.max(0.35, 2.5 * (near.line?.p50 ?? 0.13)), axLim = Math.max(0.25, 1.5 * (near.axial?.p90 ?? 0.16));
      if ((s.view === 'low' || s.view === 'foot') && m.straight.edges > 500 && m.straight.line > lineLim) fault({ ...where, measure: 'straight', value: `a straight edge ${(100 * m.straight.line).toFixed(0)}% of the frame's diagonal in the ground`, threshold: `${(100 * lineLim).toFixed(0)}% (2.5 x the air and ground photographs' median, ${(100 * (near.line?.p50 ?? 0)).toFixed(0)}%)`, severity: m.straight.line > 0.6 ? 'high' : 'medium', score: m.straight.line * 2 });
      if (s.view !== 'orbit' && m.straight.edges > 500 && m.straight.axial > axLim) fault({ ...where, measure: 'straight', value: `${(100 * m.straight.axial).toFixed(0)}% of ground edges within 3 degrees of the frame's axes (a grid)`, threshold: `${(100 * axLim).toFixed(0)}% (1.5 x the air and ground photographs' 90th percentile)`, severity: m.straight.axial > 0.5 ? 'high' : 'medium', score: m.straight.axial * 2 });
    }
    // clipped whites, crushed blacks, banding
    if (s.time !== 'night') {
      if (m.clipping.white > 0.02) fault({ ...where, measure: 'clipping', value: `${(100 * m.clipping.white).toFixed(1)}% of pixels clipped white`, threshold: '2%', severity: m.clipping.white > 0.08 ? 'high' : 'medium', score: m.clipping.white * 10 });
      if (s.view !== 'orbit' && m.clipping.black > 0.15) fault({ ...where, measure: 'clipping', value: `${(100 * m.clipping.black).toFixed(1)}% of pixels crushed black by day`, threshold: '15%', severity: m.clipping.black > 0.35 ? 'high' : 'medium', score: m.clipping.black * 3 });
    }
    const bandLim = Math.max(4, 4 * (near.banding?.p50 ?? 1.4));
    if (m.banding.smooth > 20000 && m.banding.perThousand > bandLim) fault({ ...where, measure: 'banding', value: `${m.banding.perThousand.toFixed(1)} plateau steps per 1000 smooth pairs`, threshold: `${bandLim.toFixed(1)} (4 x the photographs' median, at least 4)`, severity: m.banding.perThousand > 3 * bandLim ? 'high' : 'medium', score: m.banding.perThousand / bandLim });
    if (m.holes.holes > 0.0005 || m.holes.errors > 0.0002) fault({ ...where, measure: s.view === 'foot' && !m.holes.errors ? 'silhouette' : 'holes', value: `${(100 * m.holes.holes).toFixed(3)}% near-black pixels in lit surroundings (on foot: leaves and branches crushed black against the sky), ${(100 * m.holes.errors).toFixed(3)}% error colour`, threshold: '0.05% holes, 0.02% error colour', severity: m.holes.holes > 0.005 || m.holes.errors > 0.002 ? 'high' : 'medium', score: 1 + m.holes.holes * 100 });
  }
  // temporal shimmer across a short camera move, less what changes with the camera still (wind, water)
  const a = got['shimmer-a'], still = got['shimmer-still'], b = got['shimmer-moved'];
  if (a && b && still) {
    const moved = shimmer(await read(a.file), await read(b.file)), base = shimmer(await read(a.file), await read(still.file));
    const excess = moved.ratio - base.ratio;
    rows.push({ world: id, type, name: 'shimmer', moved, still: base, excess });
    if (excess > 0.25) fault({ world: id, at: rec.at, type, view: 'low', time: 'noon', quality: 'ultra', picture: `lab/astra-judge/shots/${id}/shimmer-moved.jpg`, measure: 'shimmer', value: `${(100 * moved.ratio).toFixed(0)}% of the fine detail changed across a 0.23 degree turn, ${(100 * base.ratio).toFixed(0)}% with the camera still: ${(100 * excess).toFixed(0)}% from the move alone`, threshold: '25% from the move alone', severity: excess > 0.45 ? 'high' : 'medium', score: excess * 3 });
  }
  // Low against Ultra: the same picture, only cheaper
  for (const view of ['orbit', 'high', 'low', 'foot']) {
    const lo = got[`low-${view}-noon`], hi = got[`ultra-${view}-noon`];
    if (!lo || !hi) continue;
    const l = likeness(await read(lo.file), await read(hi.file));
    rows.push({ world: id, type, name: `likeness-${view}`, likeness: l });
    if (l.deltaE > 6 || l.ssim < 0.6) fault({ world: id, at: rec.at, type, view, time: 'noon', quality: 'low', picture: `lab/astra-judge/shots/${id}/low-${view}-noon.jpg`, measure: 'low-vs-ultra', value: `mean colour ${l.deltaE.toFixed(1)} apart (Lab), structure ${l.ssim.toFixed(2)} alike`, threshold: 'within 6 (Lab) and at least 0.60 alike', severity: l.deltaE > 12 || l.ssim < 0.4 ? 'high' : 'medium', score: l.deltaE / 6 + (1 - l.ssim) });
  }
}

// scale cues: Astra's trees at their tallest stature (src/astra/grove.js: a full stand at Earth's gravity,
// 1 + 0.16 of wood) against their true mature heights; the instances' own scatter is not in it
const STATURE = 1.16;
const truth = JSON.parse(readFileSync(join(ROOT, 'scripts/astra-judge/true-scale.json'), 'utf8')).trees;
const trees = scale(treeForms.map((t) => ({ name: t.name, height: t.height * STATURE })), truth);
for (const t of trees.filter((x) => x.wrong)) {
  fault({ world: 'every forest', at: 'src/astra/woodland.js', type: 'forest', view: 'foot', time: 'any', quality: 'any', picture: null, measure: 'scale', value: `${t.name} drawn ${t.height.toFixed(1)} m at its tallest, ${(100 * t.under).toFixed(0)}% of the true ${t.truth[0]} to ${t.truth[1]} m`, threshold: '80% of the true range\'s low end to 125% of its high end', severity: t.under < 0.6 || t.over > 1.5 ? 'high' : 'medium', score: Math.abs(Math.log(t.under < 1 ? t.under : t.over)) });
}
rows.push({ name: 'scale', trees });

// 3. the ranking: high before medium, then by how far past its threshold
const rank = { high: 0, medium: 1, low: 2 };
faults.sort((x, y) => rank[x.severity] - rank[y.severity] || (y.score ?? 0) - (x.score ?? 0));
faults.forEach((f, i) => (f.rank = i + 1));
mkdirSync(OUT, { recursive: true });
mkdirSync(join(ROOT, 'lab/astra-judge'), { recursive: true });
writeFileSync(join(ROOT, 'lab/astra-judge/measures.json'), `${JSON.stringify(rows)}\n`);
const round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
writeFileSync(join(OUT, 'references.json'), `${JSON.stringify(round({ all: summary(refs), airAndGround: near, each: refs.map((r) => ({ id: r.id, types: r.types, view: r.view, time: r.time, body: r.body, m: r.m })) }), null, 1)}\n`);
writeFileSync(join(OUT, 'faults.json'), `${JSON.stringify(round({ worlds: worlds.length, shots: rows.filter((r) => r.view).length, faults }), null, 1)}\n`);
const count = (sev) => faults.filter((f) => f.severity === sev).length;
const md = [
  '# Astra photoreal judge: ranked faults',
  '',
  `Made by \`node scripts/astra-judge-measure.mjs\` from ${worlds.length} worlds and ${rows.filter((r) => r.view).length} shots: ${count('high')} high, ${count('medium')} medium. Pictures are under \`lab/astra-judge/shots/\` (remade by \`node scripts/astra-judge.mjs\`).`,
  '',
  '| # | severity | world | camera | measure | value | threshold | lane |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...faults.map((f) => `| ${f.rank} | ${f.severity} | ${f.world} (${f.at}) | ${f.quality} ${f.view} ${f.time} | ${f.measure} | ${f.value} | ${f.threshold} | ${f.laneName} |`),
  '',
].join('\n');
writeFileSync(join(OUT, 'faults.md'), md);
console.log(`${worlds.length} worlds, ${faults.length} faults: ${count('high')} high, ${count('medium')} medium`);

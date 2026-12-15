// The table of every ship's engines, as Markdown: the inventory read off the
// code (an inventory.json: every ship the site flies or shows, what draws its
// exhaust and what lights it) joined to what scripts/engine-shots.mjs measured
// of the ones the universe map flies (its <label>.json).
//   node scripts/engine-table.mjs <inventory.json> <measured.json> > table.md
// A row: the ship, its engine kind (src/lib/flight/engineKinds.js), its nozzles, what draws its exhaust
// today, its lights, then, measured at boost on Ultra and on Low: the worst bell's luminance at its centre,
// middle and rim, the bloom's reach past the lip in the bell's own widths, the hull's clipped share in the
// sun, the frame's draw calls and triangles with the engines lit; and what reads as fake.
import { readFileSync } from 'node:fs';
import { kindOf } from '../src/lib/flight/engineKinds.js';

const [inventoryFile, measuredFile] = process.argv.slice(2);
const inventory = JSON.parse(readFileSync(inventoryFile, 'utf8'));
const measured = measuredFile ? JSON.parse(readFileSync(measuredFile, 'utf8')) : { ships: [] };

const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const short = (s, n = 150) => (cell(s).length > n ? `${cell(s).slice(0, n - 1)}…` : cell(s));
const stripWhere = (s) => cell(s).replace(/\s*\((?:src|public)\/[^)]*\)/g, '').replace(/\s+via\s+src\/\S+/g, '');

// what was measured of a ship, by its mode and kind: { ultra, low }
const runs = new Map();
for (const s of measured.ships) {
  if (!s.measures) continue;
  const key = `${s.info.mode}:${s.info.kind}`;
  runs.set(key, { ...(runs.get(key) ?? {}), [s.info.level]: s });
}
const keyOf = (e) => (e.scene === 'universe-map' ? `${/hero/.test(e.id) ? 'hero' : 'fleet'}:${e.kind}` : null);

function numbers(run) {
  if (!run) return '';
  const bells = run.measures.boost?.bells ?? [];
  const seen = bells.filter((b) => b.px.r >= 3);
  if (!seen.length) return `${bells.length ? 'bells too small to read' : 'no bell on the stage'}; hull clipped ${(100 * (run.measures.boost?.hull.clippedSunEnginesOn ?? 0)).toFixed(2)}%`;
  // the worst bell: the flattest (its rim nearest its centre), and the widest bloom
  const flattest = seen.reduce((a, b) => (b.centre - b.rim < a.centre - a.rim ? b : a));
  const bloom = Math.max(...seen.map((b) => b.bloom.bells));
  const { hull, cost } = run.measures.boost;
  const lit = seen.filter((b) => b.beside.light !== null && b.fiftyMetres.light !== null);
  const litOk = lit.filter((b) => b.beside.light > b.fiftyMetres.light + 0.002).length;
  return `${flattest.centre.toFixed(2)} / ${flattest.mid.toFixed(2)} / ${flattest.rim.toFixed(2)}${flattest.falls ? '' : ' (no falloff)'}; bloom ${bloom.toFixed(2)} bells; hull lit beside ${lit.length ? `${litOk} of ${lit.length}` : 'n/a'}; clipped ${(100 * hull.clippedSunEnginesOn).toFixed(2)}%; ${cost.lit.calls} calls, ${cost.lit.triangles.toLocaleString('en-GB')} tris`;
}

const groups = [
  ['The Star Destroyer', (e) => /destroyer/.test(e.kind) && e.scene === 'universe-map'],
  ['The ships you fly', (e) => e.scene === 'universe-map' && /hero/.test(e.id)],
  ['Capital ships on the universe map', (e) => e.scene === 'universe-map' && e.capital],
  ['Fighters and the rest of the universe map’s fleet', (e) => e.scene === 'universe-map'],
  ['The galaxy’s capital ships', (e) => e.scene === 'galaxy' && e.capital],
  ['The galaxy’s fighters and transports', (e) => e.scene === 'galaxy'],
  ['Everywhere else a ship is drawn', () => true],
];
const left = new Set(inventory.entries);
const out = [];
for (const [title, takes] of groups) {
  const rows = [...left].filter(takes);
  for (const e of rows) left.delete(e);
  if (!rows.length) continue;
  out.push(`### ${title}`, '', '| ship | engine kind | nozzles | what draws its exhaust today | its lights | measured at boost, Ultra | measured at boost, Low | what reads as fake |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const e of rows) {
    const r = runs.get(keyOf(e)) ?? {};
    const kind = e.engineKindToday === 'none' ? 'none' : (kindOf(e.kind) ?? 'none');
    const today = e.engineKindToday && e.engineKindToday !== kind ? ` (drawn today as ${e.engineKindToday})` : '';
    out.push(`| \`${cell(e.id)}\`${e.metres ? `, ${e.metres} m` : ''} | ${kind}${today} | ${e.nozzles ?? '?'} | ${(e.draws ?? []).map((d) => short(stripWhere(d), 110)).join('; ') || 'nothing'} | ${(e.lights ?? []).map((l) => short(stripWhere(l), 90)).join('; ') || 'none'} | ${numbers(r.ultra)} | ${numbers(r.low)} | ${short(e.fake, 220)} |`);
  }
  out.push('');
}
process.stdout.write(`${out.join('\n')}\n`);

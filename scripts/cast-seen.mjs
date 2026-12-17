// Which body a visitor sees for each of the Universe's Star Wars people, and
// how much there is of it: the Death Star's cast (rules/cast.js), the
// galaxy's cast table (src/lib/cast/bodies.js) and the cockpits' own files.
// A kind the cast table gives the 2017 game's body is seen as that body; the
// site's file beside it is only its stand-in should the game's not load. So
// the list of models to raise is the kinds whose final body is the site's,
// not every thin file on disk. Each file on disk is measured (triangles, its
// largest colour map, whether it has a normal and a metal-roughness map).
// Then the files in the people's folders that nothing loads any more.
//
//   node scripts/cast-seen.mjs [--md out] [--json out]
//
//   seenRows({ CAST, BODIES, fileOf, extra }) → [{ where, kind, shown, file, standIn }]   (pure)
//     where: 'deathstar' | 'galaxy' | 'cockpit'; shown: 'game' | 'site' | 'built'
//     file: the body drawn (a game row's light cut is <name>.lod1.glb beside it)
//     standIn: the site's file behind a game body, or null
//   finals(rows) → the rows whose final body is the site's or built in code, a file once   (pure)
//   unloaded(files, loaded, kept) → the files no row, no literal and no kept pattern names (pure)
//   table(rows, stats) → Markdown                                                           (pure)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MAIN = process.argv[1] === fileURLToPath(import.meta.url);

// the cockpits' people who are a file of their own, not a row of either table
export const COCKPIT = [
  { where: 'cockpit', kind: 'artoo (the X-wing’s socket)', shown: 'game', file: '/models/galaxy/bf2017/crew/astromech.glb', standIn: '/models/galaxy/surface/r2d2.glb' },
  { where: 'cockpit', kind: 'chewie (the Falcon’s seat)', shown: 'game', file: '/models/galaxy/bf2017/crew/chewie.glb', standIn: null },
];

export function seenRows({ CAST = {}, BODIES = {}, fileOf, extra = COCKPIT }) {
  const rows = [];
  for (const [kind, c] of Object.entries(CAST)) {
    const game = c.game && Object.hasOwn(BODIES, c.game) ? BODIES[c.game] : null;
    if (game) rows.push({ where: 'deathstar', kind, shown: 'game', file: fileOf(game), standIn: c.model ?? null });
    else if (c.model) rows.push({ where: 'deathstar', kind, shown: 'site', file: c.model, standIn: null });
    else rows.push({ where: 'deathstar', kind, shown: 'built', file: null, standIn: null });
  }
  for (const [kind, row] of Object.entries(BODIES)) {
    const faces = [row, ...(row.faces ?? [])];
    faces.forEach((f, i) => rows.push({ where: 'galaxy', kind: i ? `${kind} (face ${i + 1})` : kind, shown: row.source === 'site' ? 'site' : 'game', file: fileOf(f), standIn: null }));
  }
  return [...rows, ...extra];
}

// the bodies that are the last word: the site's own, each file once with
// everyone drawn as it, and the kinds built in code
export function finals(rows) {
  const by = new Map();
  for (const r of rows) {
    if (r.shown === 'game') continue;
    const key = r.file ?? `built:${r.where}/${r.kind}`;
    const got = by.get(key) ?? { file: r.file, shown: r.shown, as: [] };
    got.as.push(`${r.where}/${r.kind}`);
    by.set(key, got);
  }
  return [...by.values()];
}

export function unloaded(files, loaded, kept = []) {
  const has = new Set(loaded);
  return files.filter((f) => !has.has(f) && !has.has(f.replace(/\.(lo|hq|ultra|lod\d|far)\.glb$/, '.glb')) && !kept.some((re) => re.test(f)));
}

const n = (v) => (v == null ? '—' : v.toLocaleString('en-GB'));
export function table(list, stats) {
  const head = '| file | drawn as | triangles | colour map | normal | metal-rough | KB |\n|---|---|---|---|---|---|---|';
  const line = (r) => {
    const s = r.file ? stats.get(r.file) : null;
    const name = r.file ? `\`${r.file.replace('/models/', '')}\`` : '(built in code)';
    if (!s) return `| ${name} | ${r.as.join(', ')} | — | — | — | — | — |`;
    return `| ${name} | ${r.as.join(', ')} | ${n(s.tris)} | ${s.map || '—'} | ${s.normal ? 'yes' : 'no'} | ${s.mr ? 'yes' : 'no'} | ${n(Math.round(s.bytes / 1024))} |`;
  };
  return `${head}\n${list.map(line).join('\n')}`;
}

// ── the files (not pure) ──

let io = null;
export async function measure(file) {
  const path = join(ROOT, 'public', file);
  if (!existsSync(path)) return null;
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  await MeshoptDecoder.ready;
  const doc = await io.read(path);
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) tris += Math.floor((p.getIndices()?.getCount() ?? p.getAttribute('POSITION')?.getCount() ?? 0) / 3);
  let map = 0;
  let normal = false;
  let mr = false;
  for (const m of doc.getRoot().listMaterials()) {
    const size = m.getBaseColorTexture()?.getSize();
    if (size) map = Math.max(map, size[0], size[1]);
    normal ||= Boolean(m.getNormalTexture());
    mr ||= Boolean(m.getMetallicRoughnessTexture());
  }
  return { tris, map, normal, mr, bytes: statSync(path).size };
}

const FOLDERS = ['models/galaxy/troops', 'models/galaxy/crew', 'models/deathstar'];
// loaded by a pattern, not a name: the clip library's files, and a script's fixture
const KEPT = [/\/troops\/clip-[^/]+\.glb$/, /\/troops\/battledroid\.glb$/];

function literals(dir, out = new Set()) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) literals(p, out);
    else if (/\.(js|jsx|json)$/.test(e.name) && !/\.test\.|modelCredits\.json$/.test(e.name)) {
      const text = readFileSync(p, 'utf8');
      for (const m of text.matchAll(/\/models\/[\w./-]+\.glb/g)) out.add(m[0]);
      // the two tables that name a crew file by its name alone (galaxy/heroes.js's crew(), homeCast.js's sw())
      if (/heroes\.js$|homeCast\.js$/.test(e.name)) for (const m of text.matchAll(/\b(?:crew|sw)\('([\w-]+)'/g)) out.add(`/models/galaxy/crew/${m[1]}.glb`);
    }
  }
  return out;
}

if (MAIN) {
  const args = process.argv.slice(2);
  const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
  const { BODIES, fileOf, filesOf } = await import('../src/lib/cast/bodies.js');
  const { CAST } = await import('../src/components/deathstar/inside/rules/cast.js');
  const rows = seenRows({ CAST, BODIES, fileOf });
  const list = finals(rows);
  const stats = new Map();
  for (const r of list) if (r.file) stats.set(r.file, await measure(r.file));
  // most seen first (how many are drawn as it), then the thinnest
  list.sort((a, b) => b.as.length - a.as.length || (stats.get(a.file)?.tris ?? 0) - (stats.get(b.file)?.tris ?? 0));
  const standIns = [...new Set(rows.map((r) => r.standIn).filter(Boolean))].map((file) => ({ file, as: rows.filter((r) => r.standIn === file).map((r) => `${r.where}/${r.kind}`) }));
  for (const r of standIns) stats.set(r.file, await measure(r.file));

  const loaded = new Set([...literals(join(ROOT, 'src')), ...Object.values(BODIES).flatMap(filesOf), ...Object.values(CAST).map((c) => c.model).filter(Boolean)]);
  const onDisk = FOLDERS.flatMap((d) => readdirSync(join(ROOT, 'public', d)).filter((f) => f.endsWith('.glb')).map((f) => `/${d}/${f}`));
  const stale = unloaded(onDisk, loaded, KEPT);

  const game = rows.filter((r) => r.shown === 'game').length;
  const md = [
    `${rows.length} people: ${game} seen as the 2017 game’s body, ${rows.length - game} as the site’s own or built in code (${list.length} files).`,
    '',
    '## Final bodies that are the site’s',
    '',
    table(list, stats),
    '',
    '## Stand-ins behind a game body (seen only if the game’s does not load)',
    '',
    table(standIns, stats),
    '',
    '## Files nothing loads',
    '',
    stale.length ? stale.map((f) => `- \`${f}\``).join('\n') : 'None.',
    '',
  ].join('\n');
  const out = opt('--md');
  if (out) {
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, md);
  } else console.log(md);
  const json = opt('--json');
  if (json) await writeFile(json, JSON.stringify({ rows, finals: list.map((r) => ({ ...r, ...stats.get(r.file) })), standIns: standIns.map((r) => ({ ...r, ...stats.get(r.file) })), stale }, null, 2));
}

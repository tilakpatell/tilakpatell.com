// Which fixed source each of the site's Star Wars GLBs could be replaced from,
// and what both measure today. Reads only; writes manifest.json beside itself.
// Sources sit outside the repo (FIXED_AAA_ROOT to move them), and the manifest
// keeps their paths relative to that root.
//
//   node scripts/fixed-aaa-models/build-manifest.mjs
import { existsSync } from 'node:fs';
import { readdir, stat, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditGlbFile } from './pbr-audit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = fileURLToPath(new URL('./manifest.json', import.meta.url));
const SOURCE_ROOT = process.env.FIXED_AAA_ROOT ?? 'C:/Users/tilak/tatooine-master/work';
const SITE_DIRS = ['seven-forms', 'galaxy', 'tatooine', 'universe', 'imperial', 'deathstar'];

// In order of preference: where two bundles hold the same thing, the first wins.
export const BUNDLES = [
  'agy-vader-bf2-exact-v001',
  'agy-blender-eyes-arms-saber-verifier-v001',
  'agy-sith-heroes-aaa-v001',
  'agy-bfplus-characters-aaa-v001',
  'agy-weapons-blasters-aaa-v001/glbs',
  'agy-vehicles-starships-ilm-pbr-fix-v001',
  'agy-r2-interior-touchups-v001',
  'agy-lars-underground-interior-v001',
  'agy-interiors-palace-barge-cantina-v001',
  'agy-reinforcements-and-all-assets-v001',
];

// Only `fixed` is matched. The rest are what the fixes were made from, or
// pictures of them, and replacing a site file with one would undo work.
function sourceKind(path) {
  if (/(^|\/)(posed_snaps|cycles_posed_snaps|usds_v1_backup)\//.test(path)) return 'snapshot';
  if (/overrides\.usda$|(^|\/)lookdev\/|\/master_[^/]+\.usda$|^usds\/master_/.test(path)) return 'lookdev';
  if (/(^|\/)(raw|_decoded[^/]*|clips_decoded|crew_decoded)\//.test(path)) return 'raw-input';
  if (/(^|\/)extract\//.test(path)) return 'part';
  if (/(^|\/)_(pkg_shells|geo)\//.test(path)) return 'component';
  return 'fixed';
}

// [site name, source name, partial?] in normalized form. `partial` is a source
// that holds only a piece of what the site file shows: listed, never a swap.
const ALIASES = [
  ['vader', 'darthvader'], ['maul', 'darthmaul'], ['dooku', 'countdooku'], ['palpatine', 'emperorpalpatine'],
  ['grievous', 'generalgrievous'], ['iden', 'idenversio'],
  ['battledroid', 'b1battledroid'], ['superdroid', 'b2superdroid'], ['lando', 'landocalrissian'], ['leia', 'leiaorgana'],
  ['leiaprincess', 'leiaorgana'], ['luke', 'lukejedirotj'], ['jango', 'jangofett'],
  ['rex', 'captainrex'], ['ahsoka', 'ahsokatano'], ['ahsokafig', 'ahsokatano'],
  ['padme', 'padmeamidala'], ['c3po', 'protocoldroidc3po'],
  ['r5', 'r5d4'], ['astromech', 'r2d2'], ['gonk', 'gonkpowerdroid'],
  ['probe', 'imperialviperprobedroid'], ['gamorrean', 'gamorreanguard'],
  ['clone', 'repassaultphase2'],
  ['sandtrooper', 'impheavysandtrooper'], ['shoretrooper', 'impshoretrooper'], ['snowtrooper', 'impsnowtrooper'],
  ['stormtrooper', 'impassaultstormtrooper'], ['tiepilot', 'imperialtiepilot'], ['officer', 'impofficer'],
  ['superbattledroid', 'b2superbattledroid'],
  ['falcon', 'millenniumfalcon'], ['falconsm', 'millenniumfalcon'], ['n1', 'naboon1starfighter'],
  ['ywing', 'ywingrebel'], ['awing', 'awingrz1'], ['xwing', 'xwingt65red5'], ['xwing65', 'xwingt65red5'],
  ['xwingtraffic', 'xwingt65red5'], ['trifighter', 'droidtrifighter'], ['hyena', 'hyenabomber'],
  ['vulture', 'vulturedroid'], ['vwing', 'vwingstarfighter'], ['uwing', 'uwinggunship'],
  ['scimitar', 'scimitarsithinfiltrator'], ['tiefighter', 'tielnfighter'], ['tieadvanced', 'tieadvancedx1'],
  ['turbolaser', 'turbolaserbattery'], ['airspeeder', 't47snowspeeder'], ['swoop', 'liuvspeeder'],
  ['shuttle', 'kylocommandshuttle', true], ['eweb', 'ewebheavyblaster'],
  ['dockingbay', 'dockingbay94walls', true], ['cantina', 'cantina01exterior', true],
  ['moscantina', 'cantina01exterior', true], ['nevarrocantina', 'cantina01exterior', true],
  ['palace', 'jabbapalacetower', true],
];

const NOT_STAR_WARS = /^universe\/(home|aboard|inside\/(own|rm|kit-own|kit-rm)|rocks)\/|^universe\/inside\/(own|rm|kit-own|kit-rm)|(breakingbad|gaming|mario|marvel|piranha|rv-wings|hacienda|superlab)[^/]*\.glb$/;
const NOT_A_MODEL_SWAP = /(^|\/)(clips?-[^/]*|levels\/|fx\/)/;
const LOCKED = /^imperial\/star-destroyer[^/]*\.glb$/;

export function normalizeName(file) {
  return basename(file).toLowerCase()
    .replace(/\.(glb|usd[ac]?)$/, '')
    .replace(/(\.(lo|hq|far|ultra|pbr|lod\d))+$/g, '')
    .replace(/_mesh$/, '')
    .replace(/_(pbr_aaa|nedo|touched|rigged|squadleader)/g, '')
    .replace(/_+(idle|combat|walk|guard_2h|tatooine_idle)(_.*)?$/, '')
    .replace(/_bf2(_exact|017)?$/, '')
    .replace(/_bf2_exact.*$/, '')
    .replace(/^(bfp|bf)_/, '')
    .replace(/[^a-z0-9]/g, '');
}

const tokens = (file) => new Set(basename(file).replace(/\.[^/.]+$/, '')
  .replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().split(/[^a-z0-9]+/)
  .filter((t) => t && !/^(lo|hq|far|lod\d|pbr|aaa|bfp|bf|touched|mesh|01|02)$/.test(t)));

function similarity(a, b) {
  const shared = [...a].filter((t) => b.has(t)).length;
  return shared < 2 ? 0 : shared / (a.size + b.size - shared);
}

// Best first: the same name, then the alias table, then shared words.
export function matchSources(target, sources) {
  const name = normalizeName(target);
  const words = tokens(target);
  const found = [];
  for (const source of sources) {
    const exact = source.name === name;
    const alias = ALIASES.find(([site, from]) => site === name && from === source.name);
    const score = exact ? 1 : alias ? 0.9 : similarity(words, source.tokens) * 0.8;
    // two names in three words is not enough: a station is not its gunner
    if (score < 0.6) continue;
    found.push({
      source,
      score,
      confidence: exact ? 'exact' : alias ? (alias[2] ? 'partial' : 'alias') : 'fuzzy',
    });
  }
  return found.sort((a, b) => b.score - a.score
    || Number(b.source.isGlb) - Number(a.source.isGlb)
    || a.source.rank - b.source.rank
    || a.source.path.length - b.source.path.length
    || a.source.path.localeCompare(b.source.path));
}

async function listFiles(dir, pattern) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((e) => e.isFile() && pattern.test(e.name)).map((e) => join(e.parentPath, e.name)).sort();
}

async function scanSources() {
  const bundles = [];
  const sources = [];
  for (const [rank, bundle] of BUNDLES.entries()) {
    const dir = join(SOURCE_ROOT, bundle);
    const summary = { bundle, found: existsSync(dir), files: 0, kinds: {} };
    bundles.push(summary);
    if (!summary.found) continue;
    for (const file of await listFiles(dir, /\.(glb|usd[ac]?)$/i)) {
      const inside = relative(dir, file).replaceAll('\\', '/');
      const kind = sourceKind(inside);
      summary.files += 1;
      summary.kinds[kind] = (summary.kinds[kind] ?? 0) + 1;
      sources.push({
        file, bundle, rank, kind,
        path: `${bundle}/${inside}`,
        name: normalizeName(file),
        tokens: tokens(file),
        isGlb: file.toLowerCase().endsWith('.glb'),
      });
    }
  }
  return { bundles, sources };
}

// the numbers the manifest keeps from an audit
function metrics(audit) {
  const { extensions, coverage } = audit;
  return {
    bytes: audit.bytes,
    triangles: audit.triangles,
    bbox: audit.bbox && { size: audit.bbox.size, skinned: audit.bbox.skinned },
    materials: audit.materialCount,
    skins: audit.skinCount,
    animations: audit.animationCount,
    chromeBugs: audit.chromeBugs,
    missingBaseColor: audit.missingBaseColor,
    missingNormal: audit.missingNormal,
    missingOrm: audit.missingOrm,
    flatOrUnlit: audit.flatOrUnlit,
    runtimeTextures: audit.runtimeTextures,
    hasClearcoat: extensions.clearcoat,
    hasSheen: extensions.sheen,
    hasIor: extensions.ior,
    meshopt: extensions.meshopt,
    basisu: extensions.basisu,
    coverage,
  };
}

const audits = new Map();
async function measure(file) {
  if (!audits.has(file)) {
    audits.set(file, auditGlbFile(file).then(metrics, (error) => ({ error: error.message })));
  }
  return audits.get(file);
}

// what would be lost or broken by copying the source over the site file
function warningsFor(path, before, after, confidence) {
  const warnings = [];
  if (confidence === 'fuzzy') warnings.push('fuzzy name match: confirm by eye');
  if (confidence === 'partial') warnings.push('source holds only part of this model');
  if (/(\.(lo|far|lod\d)\.glb$)|(^|\/)lod\//.test(path)) warnings.push('lower detail tier: decimate the source first');
  if (!after || after.error) {
    if (before.skins) warnings.push('site file is rigged: check the conversion keeps the skeleton');
    return warnings;
  }
  if (before.skins && !after.skins) warnings.push('source has no skin: the rig would be lost');
  if (before.animations > after.animations) warnings.push('source has fewer animations');
  if (before.meshopt && !after.meshopt) warnings.push('source is not meshopt compressed');
  if (before.basisu && !after.basisu) warnings.push('source textures are not KTX2');
  if (before.triangles && after.triangles > before.triangles * 2) warnings.push('source has over twice the triangles');
  const [a, b] = [before.bbox?.size, after.bbox?.size].map((size) => size && Math.max(...size));
  if (a && b && (b / a > 1.25 || b / a < 0.8)) warnings.push(`scale differs: ${(b / a).toFixed(2)}x`);
  return warnings;
}

async function describeTarget(file, sources) {
  const path = relative(join(ROOT, 'public/models'), file).replaceAll('\\', '/');
  const entry = { path: `public/models/${path}`, action: 'audit-only', before: await measure(file) };
  if (NOT_STAR_WARS.test(path)) return { ...entry, reason: 'not a Star Wars model' };
  const locked = LOCKED.test(path);
  if (locked) return { ...entry, action: 'locked-pr3475', locked: true, reason: 'PR #3475 ILM AAA' };
  if (NOT_A_MODEL_SWAP.test(path)) return { ...entry, reason: 'animation, level or effect file' };

  const fixed = matchSources(path, sources.filter((s) => s.kind === 'fixed'));
  if (!fixed.length) {
    const inputs = matchSources(path, sources.filter((s) => s.kind === 'raw-input'));
    return {
      ...entry,
      reason: 'no fixed source',
      ...(inputs.length && { references: inputs.slice(0, 3).map((m) => m.source.path) }),
    };
  }
  const [best, ...rest] = fixed;
  const after = best.source.isGlb ? await measure(best.source.file) : null;
  const usdBytes = best.source.isGlb ? null : (await stat(best.source.file)).size;
  const action = best.confidence === 'partial' ? 'audit-only'
    : best.source.isGlb ? 'direct-glb-replace' : 'usd-to-glb-convert';
  return {
    ...entry,
    action,
    match: {
      source: best.source.path,
      format: best.source.isGlb ? 'glb' : 'usd',
      confidence: best.confidence,
      ...(after ? { metrics: after } : { bytes: usdBytes }),
    },
    alternates: rest.slice(0, 4).map((m) => m.source.path),
    warnings: warningsFor(path, entry.before, after, best.confidence),
  };
}

// Fixed sources nothing on the site answers to yet. Props and pieces of the
// interiors are what the touch-up bundles add; they would go to R2.
function additionsFrom(sources, targets) {
  const used = new Set(targets.flatMap((t) => (t.match ? [t.match.source, ...t.alternates] : [])));
  const usedNames = new Set(sources.filter((s) => used.has(s.path)).map((s) => s.name));
  const seen = new Set();
  return sources
    .filter((s) => s.kind === 'fixed' && !usedNames.has(s.name))
    .sort((a, b) => a.rank - b.rank || a.path.localeCompare(b.path))
    .filter((s) => !seen.has(s.name) && seen.add(s.name))
    .map((s) => ({ source: s.path, format: s.isGlb ? 'glb' : 'usd', action: 'new-r2-addition' }));
}

export function summarize(targets, additions) {
  const sum = (key) => targets.reduce((n, t) => n + (t.before[key] ?? 0), 0);
  const filesWith = (key) => targets.filter((t) => t.before[key] > 0).length;
  const actions = {};
  for (const t of targets) actions[t.action] = (actions[t.action] ?? 0) + 1;
  const matched = (format) => targets.filter((t) => t.match?.format === format && t.action !== 'audit-only').length;
  return {
    siteGlbs: targets.length,
    unreadable: targets.filter((t) => t.before.error).length,
    matchedFixedGlb: matched('glb'),
    matchedFixedUsd: matched('usd'),
    partialOnly: targets.filter((t) => t.match?.confidence === 'partial').length,
    fuzzy: targets.filter((t) => t.match?.confidence === 'fuzzy').length,
    locked: targets.filter((t) => t.locked).length,
    newAdditions: additions.length,
    actions,
    materials: sum('materials'),
    chromeBugs: { materials: sum('chromeBugs'), files: filesWith('chromeBugs') },
    missingNormal: { materials: sum('missingNormal'), files: filesWith('missingNormal') },
    missingOrm: { materials: sum('missingOrm'), files: filesWith('missingOrm') },
    runtimeTextureMaterials: sum('runtimeTextures'),
  };
}

// one entry to a line, so a diff of the manifest reads by model
function serialize({ summary, bundles, targets, additions }) {
  const lines = (list) => list.map((item) => `    ${JSON.stringify(item)}`).join(',\n');
  return `{
  "summary": ${JSON.stringify(summary)},
  "bundles": [
${lines(bundles)}
  ],
  "targets": [
${lines(targets)}
  ],
  "additions": [
${lines(additions)}
  ]
}
`;
}

async function main() {
  const { bundles, sources } = await scanSources();
  // without its sources a run would wipe every match from the manifest
  const missing = bundles.filter((b) => !b.found);
  if (missing.length) throw new Error(`source bundles missing under FIXED_AAA_ROOT: ${missing.map((b) => b.bundle).join(', ')}`);

  const targets = [];
  for (const dir of SITE_DIRS) {
    for (const file of await listFiles(join(ROOT, 'public/models', dir), /\.glb$/i)) {
      targets.push(await describeTarget(file, sources));
    }
  }
  const additions = additionsFrom(sources, targets);
  const summary = summarize(targets, additions);
  await writeFile(OUT, serialize({ summary, bundles, targets, additions }));
  console.log(JSON.stringify(summary, null, 2));
  console.log(bundles.map((b) => `${b.bundle}: ${b.files} ${JSON.stringify(b.kinds)}`).join('\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

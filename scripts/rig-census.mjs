// Which models should bend and do not: every GLB served from public/ (and,
// with --r2, every GLB in the tilak-assets bucket that public/ does not
// hold, Battlefront's hashed drop left out), read from its JSON chunk alone, sorted into one of five groups:
//
//   needs-rig    a figure or creature (by its folder or name) with no skin,
//                that the code names: a file to rig
//   unused-figure the same, but no source file names it (a rig would be
//                spent on a file nothing draws)
//   deliberate   a figure's file with no skin on purpose: a far level
//                (`.far.`), a clip-only file (clips, no mesh), a baked
//                pose or clip cut (`-idle`, `-run`, `act-…`), or one of
//                the Citadel's still crowd copies (drawn instanced, the
//                near ones promoted to their rigged files)
//   posed-only   skinned, with no clip of its own and not on Meshy's
//                skeleton (so the clip library cannot reach it): rig.js
//                poses it by role, nothing plays on it
//   rigged       skinned, with clips of its own or on Meshy's skeleton
//
// What breaks in a rig (a tear, a skin off its mesh) is
// skin-pose-check.mjs's, read in with --pose <its output>.
//
//   node scripts/rig-census.mjs [--r2] [--pose file] [--md out.md] [--json out.json]
//   groupOf(row) → one of the groups above                         (pure)
//   isMeshySkeleton(names) → bool                                   (pure)

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glbFile } from './lib/glb-file.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// folders and names whose files are figures or creatures
export const FIGURE = /(^|\/)(crew|creatures?|people|peoples|folk|cast|invincible|avengers|farm|figures?|characters?|npcs?|troopers?|enemies|animals?|beasts?|aliens?|droids?|monsters?|humans?|meshy|living|wildlife|fauna|critters?|birds?|fish)(\/|-|_|\.)/i;
// files of a figure that are unskinned on purpose
export const FAR = /\.far\.|\.lod\d|\.low\.|-far\./i;
export const CUT = /(^|[/-])(idle|run|walk|jog|act|clips?|anim|pose|sit|wave|dance|jump|fall|death|attack)(-|\.|$)/i;
export const CROWD = /games\/meshy\/crowd\//;

// Meshy's 24 bones, by the names its rigger writes
const MESHY = ['Hips', 'Spine', 'Spine01', 'Spine02', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
export function isMeshySkeleton(names) {
  const set = new Set(names);
  return MESHY.every((n) => set.has(n));
}

export function groupOf(r) {
  if (r.skin) return r.anims > 0 || r.meshy ? 'rigged' : 'posed-only';
  if (!r.figure) return null;
  if (FAR.test(r.path) || CROWD.test(r.path) || (r.anims > 0 && r.tris === 0) || CUT.test(basename(r.path))) return 'deliberate';
  return r.refs === 'none' ? 'unused-figure' : 'needs-rig';
}

// a GLB's JSON → the row's numbers
export function rowOf(path, json) {
  const joints = (json.skins ?? []).flatMap((s) => s.joints.map((i) => json.nodes[i]?.name ?? ''));
  const tris = (json.meshes ?? []).flatMap((m) => m.primitives).reduce((n, p) => {
    const a = json.accessors?.[p.indices ?? p.attributes?.POSITION];
    return n + Math.round((a?.count ?? 0) / 3);
  }, 0);
  return {
    path,
    skin: (json.skins ?? []).length > 0,
    joints: new Set(joints).size,
    meshy: joints.length > 0 && isMeshySkeleton(joints),
    anims: (json.animations ?? []).length,
    tris,
    gen: json.asset?.generator ?? '',
    figure: FIGURE.test(path),
  };
}

const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : p.endsWith('.glb') ? [p] : []);
const walkSrc = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walkSrc(join(p, f))) : /\.(m?jsx?|tsx?|json)$/.test(p) && !/\.test\./.test(p) ? [p] : []);

// how the code names a file: its path's tail, its file name, or its bare name in quotes
export function refsOf(path, src) {
  const stem = basename(path, '.glb');
  const tail = path.split('/').slice(-2).join('/');
  if (src.includes(tail) || src.includes(`${stem}.glb`)) return 'path';
  if (src.includes(`'${stem}'`) || src.includes(`"${stem}"`) || src.includes(`${stem}:`)) return 'name';
  return 'none';
}

function poseOf(file) {
  const out = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^(ok|BAD)\s+(?:public[\\/])?(\S+)\s+stretch\s+([\d.]+)(?:\s+\((.*)\))?/);
    if (m) out.set(m[2].replace(/\\/g, '/'), { ok: m[1] === 'ok', stretch: +m[3], clip: m[4] ?? '' });
  }
  return out;
}

async function r2Rows(have) {
  const { bucketEnv, list } = await import('./lib/bucket.mjs');
  const env = bucketEnv(process.env, fetch);
  if (!env) throw new Error('no R2 keys in the environment');
  // (the bucket's 50,000 hash-named folders are Battlefront's content-addressed
  // drop, its levels' meshes: left out, as Battlefront is; the named ones are read)
  const { folders } = await list(env.fetch, 'tilak-assets', '', { delimiter: '/' });
  const files = [];
  for (const f of folders.filter((x) => !/^[0-9a-f]{12}\/$/.test(x))) files.push(...(await list(env.fetch, 'tilak-assets', f)).files);
  const rows = [];
  for (const f of files.filter((x) => x.key.endsWith('.glb') && !have.has(x.key))) {
    const url = `https://assets.tilakpatell.com/${f.key}`;
    try {
      const head = Buffer.from(await (await fetch(url, { headers: { Range: 'bytes=0-19' } })).arrayBuffer());
      const len = head.readUInt32LE(12);
      const body = await (await fetch(url, { headers: { Range: `bytes=20-${19 + len}` } })).text();
      rows.push({ ...rowOf(`r2:${f.key}`, JSON.parse(body)), size: f.size });
    } catch (e) {
      rows.push({ path: `r2:${f.key}`, error: e.message });
    }
  }
  return rows;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
  const src = walkSrc(join(ROOT, 'src')).map((f) => readFileSync(f, 'utf8')).join('\n');
  const pub = join(ROOT, 'public');
  const rows = [];
  for (const f of walk(pub)) {
    const path = relative(pub, f).replace(/\\/g, '/');
    try {
      const g = glbFile(f);
      if (g) rows.push(rowOf(path, g.json));
    } catch (e) {
      rows.push({ path, error: e.message });
    }
  }
  if (args.includes('--r2')) rows.push(...(await r2Rows(new Set(rows.map((r) => r.path)))));
  const pose = opt('--pose') ? poseOf(opt('--pose')) : new Map();
  for (const r of rows) {
    if (r.error) { r.group = 'unread'; continue; }
    r.refs = refsOf(r.path.replace(/^r2:/, ''), src);
    r.group = groupOf(r);
    const p = pose.get(r.path);
    if (p) Object.assign(r, { poseOk: p.ok, stretch: p.stretch, worst: p.clip });
  }
  const kept = rows.filter((r) => r.group);
  const count = {};
  for (const r of kept) count[r.group] = (count[r.group] ?? 0) + 1;
  const broken = kept.filter((r) => r.poseOk === false);
  const r2 = rows.filter((r) => r.path.startsWith('r2:')).length;
  console.log(`${rows.length} GLBs read (${r2} from R2 alone); ${JSON.stringify(count)}; ${broken.length} rigs tear or sit off their mesh (of ${pose.size} pose-checked)`);
  if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(kept, null, 1));
  if (opt('--md')) writeFileSync(opt('--md'), markdown(kept));
}

const ORDER = ['needs-rig', 'broken', 'posed-only', 'unused-figure', 'deliberate'];
function markdown(rows) {
  const by = { broken: rows.filter((r) => r.poseOk === false) };
  for (const g of ['needs-rig', 'posed-only', 'unused-figure', 'deliberate']) by[g] = rows.filter((r) => r.group === g && r.poseOk !== false);
  const out = [];
  for (const g of ORDER) {
    out.push(`### ${g} (${by[g].length})`, '', '| file | joints | clips | triangles | code names it | pose check |', '| --- | --- | --- | --- | --- | --- |');
    for (const r of by[g].sort((a, b) => a.path.localeCompare(b.path)))
      out.push(`| \`${r.path}\` | ${r.joints} | ${r.anims} | ${r.tris} | ${r.refs} | ${r.stretch != null ? `${r.poseOk ? 'ok' : 'tears'} ${r.stretch.toFixed(1)}${r.worst ? ` (${r.worst})` : ''}` : ''} |`);
    out.push('');
  }
  return out.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

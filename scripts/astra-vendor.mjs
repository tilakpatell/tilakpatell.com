// Astra's source, vendored at a pin: vendor/astra/src is the src/ of the
// owner's astra-universe at one commit, byte for byte, with one patch on it
// (vendor/astra/host.patch: render.js takes a renderer its host made), and
// vendor/astra/MANIFEST.json says which commit, and the size and SHA-256 of
// every file as Astra has it and of each patched file as it stands here. The
// hosted view (Astra draws a generated planet, the site plays on it) is built
// from this copy, so no build and no visitor reaches into Astra's repository.
//
//   node scripts/astra-vendor.mjs --check
//       offline, and in npm test (astra-vendor.test.mjs): every file is the
//       manifest's, nothing is missing or extra, the patch is the committed
//       one, and a patched file with the patch taken back off is Astra's own
//   node scripts/astra-vendor.mjs --astra ../astra-universe
//       make the copy again from the manifest's commit (a checkout that has
//       it: `git -C ../astra-universe fetch --depth=1 origin <commit>` on a
//       shallow one)
//   node scripts/astra-vendor.mjs --astra ../astra-universe --pin <commit>
//       re-pin: take src/ at that commit, put the patch on it, write the
//       manifest. If the patch no longer fits it stops before anything is
//       written, and says which hunk: the patch is then brought up to the new
//       render.js by hand and the command run again
//
// The files are read out of Astra's git objects at the commit, never from
// its working tree, so a checkout with edits in it vendors the commit all the
// same. Nothing here is fetched from the network.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const VENDOR = 'vendor/astra';
export const REPOSITORY = 'tilakpatell/astra-universe';
const PATCH = 'host.patch';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const row = (bytes) => ({ bytes: bytes.length, sha256: sha(bytes) });

// every file under a folder, as paths from it with forward slashes, sorted
function walk(dir, under = '') {
  const out = [];
  for (const name of readdirSync(join(dir, under)).sort()) {
    const path = under ? `${under}/${name}` : name;
    if (statSync(join(dir, path)).isDirectory()) out.push(...walk(dir, path));
    else out.push(path);
  }
  return out;
}

// the vendored copy as the check reads it: its manifest, its patch, its files, and a way to take
// the patch back off a file (→ the bytes Astra has)
export function vendorTree(root = ROOT) {
  const at = join(root, VENDOR);
  return {
    manifest: () => JSON.parse(readFileSync(join(at, 'MANIFEST.json'), 'utf8')),
    patch: () => readFileSync(join(at, PATCH)),
    list: () => walk(at, 'src'),
    read: (path) => readFileSync(join(at, path)),
    unpatched: (path) => {
      const tmp = mkdtempSync(join(tmpdir(), 'astra-vendor-'));
      try {
        mkdirSync(dirname(join(tmp, path)), { recursive: true });
        cpSync(join(at, path), join(tmp, path));
        execFileSync('patch', ['-R', '-p1', '--quiet', '-i', join(at, PATCH)], { cwd: tmp, stdio: 'pipe' });
        return readFileSync(join(tmp, path));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    },
  };
}

// what is wrong with a vendored copy, a line each; none when it is the manifest's
export function check(tree) {
  const wrong = [];
  let m;
  try {
    m = tree.manifest();
  } catch (e) {
    return [`no manifest: ${e.message}`];
  }
  if (!/^[0-9a-f]{40}$/.test(m.commit ?? '')) wrong.push('the manifest names no whole commit');
  if (m.repository !== REPOSITORY) wrong.push(`the manifest's repository is ${m.repository}, not ${REPOSITORY}`);
  if (sha(tree.patch()) !== m.patch?.sha256) wrong.push(`${PATCH} is not the manifest's`);
  const have = new Set(tree.list());
  const want = Object.keys(m.files ?? {});
  for (const path of want) if (!have.has(path)) wrong.push(`missing: ${path}`);
  for (const path of have) if (!m.files?.[path]) wrong.push(`not Astra's: ${path}`);
  for (const path of Object.keys(m.patched ?? {})) if (!m.files?.[path]) wrong.push(`patched, but not one of Astra's files: ${path}`);
  for (const path of want) {
    if (!have.has(path)) continue;
    const bytes = tree.read(path);
    const patched = m.patched?.[path];
    if (!patched) {
      if (sha(bytes) !== m.files[path].sha256) wrong.push(`changed: ${path}`);
      continue;
    }
    if (sha(bytes) !== patched.sha256) {
      wrong.push(`changed since it was patched: ${path}`);
      continue;
    }
    // (the patch taken back off must leave Astra's own bytes: the copy is Astra plus the patch, and no more)
    let back = null;
    try {
      back = tree.unpatched(path);
    } catch {
      wrong.push(`${PATCH} does not come back off ${path}`);
    }
    if (back && sha(back) !== m.files[path].sha256) wrong.push(`with ${PATCH} off, not Astra's: ${path}`);
  }
  return wrong;
}

// take src/ at a commit out of a checkout's objects, patch it, and write it with its manifest
function vendor(astra, commit) {
  const git = (...args) => execFileSync('git', ['-C', astra, ...args], { maxBuffer: 256 << 20 });
  let whole;
  try {
    whole = git('rev-parse', '--verify', `${commit}^{commit}`).toString().trim();
  } catch {
    throw new Error(`${astra} has no commit ${commit}: fetch it there first (git -C ${astra} fetch --depth=1 origin ${commit})`);
  }
  const paths = git('ls-tree', '-r', '--name-only', whole, 'src').toString().trim().split('\n').filter(Boolean).sort();
  if (!paths.length) throw new Error(`${whole} has no src/`);
  const at = join(ROOT, VENDOR);
  const patch = readFileSync(join(at, PATCH));
  // built beside the copy and swapped in whole: a patch that does not fit leaves the copy as it was
  const next = mkdtempSync(join(tmpdir(), 'astra-vendor-'));
  try {
    const files = {};
    for (const path of paths) {
      const bytes = git('show', `${whole}:${path}`);
      files[path] = row(bytes);
      mkdirSync(dirname(join(next, path)), { recursive: true });
      writeFileSync(join(next, path), bytes);
    }
    try {
      execFileSync('patch', ['-p1', '--no-backup-if-mismatch', '-i', join(at, PATCH)], { cwd: next, stdio: 'pipe' });
    } catch (e) {
      throw new Error(`${VENDOR}/${PATCH} does not fit ${whole.slice(0, 7)}; nothing written.\n${String(e.stdout ?? '').trim()}`);
    }
    const patched = {};
    for (const path of paths) {
      const bytes = readFileSync(join(next, path));
      if (sha(bytes) !== files[path].sha256) patched[path] = row(bytes);
    }
    if (!Object.keys(patched).length) throw new Error(`${PATCH} changed nothing`);
    const manifest = { repository: REPOSITORY, commit: whole, patch: { file: PATCH, ...row(patch) }, patched, files };
    rmSync(join(at, 'src'), { recursive: true, force: true });
    cpSync(join(next, 'src'), join(at, 'src'), { recursive: true });
    writeFileSync(join(at, 'MANIFEST.json'), `${JSON.stringify(manifest, null, 1)}\n`);
    return manifest;
  } finally {
    rmSync(next, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : null;
  };
  if (process.argv.includes('--check')) {
    const wrong = check(vendorTree());
    for (const line of wrong) console.log(`FAIL ${line}`);
    if (!wrong.length) {
      const m = vendorTree().manifest();
      console.log(`ok   ${VENDOR} is ${REPOSITORY} at ${m.commit.slice(0, 7)}: ${Object.keys(m.files).length} files, ${Object.keys(m.patched).length} patched by ${PATCH}`);
    }
    process.exit(wrong.length ? 1 : 0);
  }
  const astra = resolve(arg('astra') ?? '../astra-universe');
  if (!existsSync(join(astra, '.git'))) throw new Error(`no Astra checkout at ${astra} (--astra <path>)`);
  const commit = arg('pin') ?? vendorTree().manifest().commit;
  const m = vendor(astra, commit);
  const total = Object.values(m.files).reduce((a, f) => a + f.bytes, 0);
  console.log(`${VENDOR}: ${REPOSITORY} at ${m.commit}, ${Object.keys(m.files).length} files, ${total} bytes; patched: ${Object.keys(m.patched).join(', ')}`);
  const wrong = check(vendorTree());
  for (const line of wrong) console.log(`FAIL ${line}`);
  process.exit(wrong.length ? 1 : 0);
}

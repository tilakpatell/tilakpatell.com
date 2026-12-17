// The capital ships' guns, counted (scripts/capital/armament.mjs's table) and every gun file the site holds
// measured: its triangles, its maps' sizes, its own bounds in the file's units, the parts it names (Base,
// Turret, Barrels, Muzzle_n), and whether any code loads it. Prints the report as Markdown.
//
//   node scripts/capital-armament.mjs [--write docs/superpowers/evidence/capital-ship/<date>-the-guns-counted.md]
//
// Reads files only, no render. The rows' facts and the allowance are held by scripts/capital/armament.test.mjs.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const argv = process.argv.slice(2);
const out = argv.includes('--write') ? argv[argv.indexOf('--write') + 1] : null;

const server = await createServer({ root: resolve('.'), server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
let rows, gaps;
try {
  const { armament, gapsOf } = await server.ssrLoadModule('/scripts/capital/armament.mjs');
  const { SOURCES } = await server.ssrLoadModule('/scripts/capital/sources.mjs');
  rows = armament(SOURCES);
  gaps = gapsOf(rows);
} finally {
  await server.close();
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const r1 = (v) => Math.round(v * 10) / 10;

// a map's pixel size from its own header (PNG, JPEG, WebP), so no decoder is needed
function sizeOf(buf, mime) {
  if (!buf) return null;
  const b = Buffer.from(buf);
  if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length - 9;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return mime ? [0, 0] : null;
}

async function measure(path) {
  const doc = await io.read(path);
  const root = doc.getRoot();
  let tris = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const scene of root.listScenes()) scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      tris += (idx ? idx.getCount() : pos.getCount()) / 3;
      const a = pos.getMin([]), z = pos.getMax([]);
      for (const c of [[a[0], a[1], a[2]], [z[0], z[1], z[2]], [a[0], z[1], a[2]], [z[0], a[1], z[2]], [a[0], a[1], z[2]], [z[0], z[1], a[2]], [a[0], z[1], z[2]], [z[0], a[1], a[2]]]) {
        const w = [0, 1, 2].map((k) => m[k] * c[0] + m[4 + k] * c[1] + m[8 + k] * c[2] + m[12 + k]);
        for (let k = 0; k < 3; k++) min[k] = Math.min(min[k], w[k]), max[k] = Math.max(max[k], w[k]);
      }
    }
  });
  const maps = [...new Set(root.listTextures().map((t) => (sizeOf(t.getImage(), t.getMimeType()) ?? [0, 0]).join('×')))];
  const names = root.listNodes().map((n) => n.getName());
  const parts = ['Base', 'Turret', 'House', 'Barrels'].filter((p) => names.includes(p));
  const muzzles = names.filter((n) => /^Muzzle_\d+$/.test(n)).length;
  return { tris: Math.round(tris), maps, size: min.map((v, k) => r1(max[k] - v)), parts, muzzles, names };
}

// which code names a file: a search of src/ for its name without the cut (`.lo`, `.hq`, `.ultra`); the kit's
// files are named by a template (`gun-kit-${gun}`), so for them the search is the template's stem
function usedBy(base) {
  try {
    return execFileSync('git', ['grep', '-l', base, '--', 'src'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).filter((f) => !f.endsWith('.test.js'));
  } catch {
    return [];
  }
}

const files = [];
const gen = 'public/models/gen3d';
const bases = [...new Set(readdirSync(gen).filter((f) => /^gun-.*\.glb$/.test(f)).map((f) => f.replace(/(\.lo|\.hq|\.ultra)?\.glb$/, '')))].sort();
for (const base of bases) {
  const cuts = ['', '.lo', '.hq', '.ultra'].filter((c) => { try { readFileSync(`${gen}/${base}${c}.glb`, { flag: 'r' }); return true; } catch { return false; } });
  const m = await measure(`${gen}/${base}.glb`);
  const top = cuts.includes('.ultra') ? await measure(`${gen}/${base}.ultra.glb`) : m;
  files.push({ file: `${gen}/${base}.glb`, cuts: cuts.map((c) => c || 'base'), ...m, ultraTris: top.tris, ultraMaps: top.maps, used: usedBy(base.startsWith('gun-kit-') ? 'gun-kit-' : base) });
}
for (const f of ['turbolaser.glb', 'turbolaser.lo.glb']) {
  const m = await measure(`public/models/imperial/turrets/${f}`);
  files.push({ file: `public/models/imperial/turrets/${f}`, cuts: ['base'], ...m, ultraTris: m.tris, ultraMaps: m.maps, used: usedBy('turrets/turbolaser') });
}

const yes = (v) => (v ? 'yes' : 'no');
const lines = [];
lines.push('## The count, ship by ship', '', 'Fights: `tour`, the Star Destroyer from her stations; `foe`, the ships she fights there and on the map’s roam; `map`, the universe map’s battles; `none`, no fight arms her. “Kit” rows are the guns stood on the ship, each fired by the rules as a heavy gun whatever it was designed as.', '');
lines.push('| ship | m | fight | battery | rules fire | drawn | file | drawn at (m) | turns | lifts | from its muzzle | dark when out | seen on a card |', '| --- | --: | --- | --- | --: | --: | --- | --: | --- | --- | --- | --- | --- |');
for (const r of rows) {
  const file = r.file ? `\`${r.file.replace('public/models/', '')}\`` : r.fromMiddle ? 'none: fires from her middle' : '—';
  const m = Array.isArray(r.metres) ? r.metres.join(', ') : r.metres ?? '—';
  const drawn = r.drawnAny ?? r.drawn;
  lines.push(`| ${r.ship} | ${r.length ?? 'no row'} | ${r.fight} | ${r.battery} | ${r.rules} | ${drawn} | ${file} | ${m} | ${drawn ? yes(r.turns) : '—'} | ${drawn ? yes(r.lifts) : '—'} | ${drawn ? yes(r.muzzle) : '—'} | ${drawn ? yes(r.dark) : '—'} | ${drawn ? yes(r.looked) : '—'} |`);
}
lines.push('', '## The gun files', '', 'Every gun model under `public/models/`: its triangles (its base cut, and its Ultra cut), its maps, its own bounds in the file’s units (x × y × z), the parts it names and who loads it.', '');
lines.push('| file | cuts | triangles | Ultra triangles | maps | Ultra maps | bounds | parts | Muzzle_n | loaded by |', '| --- | --- | --: | --: | --- | --- | --- | --- | --: | --- |');
for (const f of files) lines.push(`| \`${f.file.replace('public/models/', '')}\` | ${f.cuts.join(', ')} | ${f.tris} | ${f.ultraTris} | ${f.maps.join(', ') || 'none'} | ${f.ultraMaps.join(', ') || 'none'} | ${f.size.join(' × ')} | ${f.parts.join(', ') || 'none named'} | ${f.muzzles} | ${f.used.map((u) => `\`${u}\``).join(', ') || '**nothing**'} |`);
lines.push('', '## The gaps, worst first', '', '| # | where | what | how many |', '| --: | --- | --- | --: |');
const WORDS = { undrawn: 'fires from no drawn gun', kind: 'a gun of another kind, fired as a heavy gun', muzzle: 'the bolt leaves the mount’s foot, not a muzzle', lift: 'barrels do not lift', dark: 'still drawn whole when knocked out', looked: 'not yet seen on a graphics card' };
gaps.forEach((g, i) => lines.push(`| ${i + 1} | \`${g.key}\` | ${WORDS[g.what]} | ${g.missing} |`));
const text = lines.join('\n') + '\n';
if (out) writeFileSync(out, readFileSync(out, 'utf8').replace(/<!-- table -->[\s\S]*<!-- \/table -->/, `<!-- table -->\n${text}<!-- /table -->`));
else process.stdout.write(text);

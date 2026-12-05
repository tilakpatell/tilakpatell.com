// The folders of the site’s code that the architecture notes do not name
// (docs/architecture.md, the index, and its parts under docs/architecture/).
// Every folder under src/components/ and src/lib/,
// and every other folder straight under src/, is a part of the site a
// session will one day have to find; a part with no entry is found by a
// grep, and understood by reading it whole. A new folder fails the check
// until it has its entry, in the shape docs/DOCUMENTING.md gives.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isBattlefront } from '../docs-scope.mjs';
import { metric } from './context.mjs';

export const MAP = 'docs/architecture.md';
// the map’s parts, each a file of entries the index links
export const PARTS = 'docs/architecture';
// folders whose children are each a part of their own
export const SPLIT = ['src/components', 'src/lib'];

const folders = async (root, dir) => (await readdir(join(root, dir), { withFileTypes: true }).catch(() => []))
  .filter((e) => e.isDirectory()).map((e) => `${dir}/${e.name}`);

// the parts: src/<name> for each folder of src but the split ones, whose own
// folders stand in for them; Battlefront’s left out (../docs-scope.mjs)
export async function parts(root) {
  const out = [];
  for (const dir of await folders(root, 'src')) out.push(...(SPLIT.includes(dir) ? await folders(root, dir) : [dir]));
  return out.filter((p) => !isBattlefront(p)).sort();
}

// named: its path with the slash after it, as an entry writes a folder
export const named = (map, part) => map.includes(`${part}/`);

// the index and every part, as one text
export async function mapText(root) {
  const files = (await readdir(join(root, PARTS)).catch(() => [])).filter((f) => f.endsWith('.md')).sort().map((f) => `${PARTS}/${f}`);
  return (await Promise.all([MAP, ...files].map((f) => readFile(join(root, f), 'utf8').catch(() => '')))).join('\n');
}

export default async function docMap(ctx) {
  const map = await mapText(ctx.root);
  const detail = (await parts(ctx.root)).filter((p) => !named(map, p)).map((p) => ({ file: `${PARTS}/`, n: 1, note: `${p}/` }));
  return metric({ id: 'doc-map', label: 'folders of src/ with no entry in the architecture map (docs/architecture/)', unit: 'folders', detail });
}

// The living docs too long to read in one go. A session learns a page by
// reading it, and one read hands back so much and no more (Claude Code’s
// Read stops at 25,000 tokens); a page past that is read in pieces, or half
// read and taken for whole. ONE_READ is 64,000 bytes: these pages run about
// 2.65 bytes a token (landed/worlds.md, 170,955 bytes, read as 64,576 tokens
// on 2026-12-08), so about 24,000 tokens, just inside one read. The pages counted are the living ones (./doc-paths.mjs’s list) and the
// stack pages; the records (decisions, specs, plans, research, evidence, and
// what landed, docs/superpowers/landed/) are searched, not read whole, and
// are left out. So is the decisions’ index: it only grows, a row a decision,
// and is searched like the records it lists, so it has no cap (the owner,
// 2026-12-11; docs/decisions/2026-12-11-the-decisions-index-has-no-size-cap.md).
// Battlefront is left out (../docs-scope.mjs). A page over is split where it
// divides (docs/DOCUMENTING.md, “A page fits one read”).
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isBattlefront } from '../docs-scope.mjs';
import { metric } from './context.mjs';
import { living } from './doc-paths.mjs';

export const ONE_READ = 64_000;
const STACK = 'docs/stack';
const UNCAPPED = new Set(['docs/decisions/README.md']);

export async function pages(root) {
  const stack = (await readdir(join(root, STACK)).catch(() => [])).filter((f) => f.endsWith('.md')).map((f) => `${STACK}/${f}`);
  return [...new Set([...(await living(root)), ...stack])].filter((f) => !isBattlefront(f) && !UNCAPPED.has(f)).sort();
}

export default async function docSize(ctx) {
  const detail = [];
  for (const file of await pages(ctx.root)) {
    const { size } = await stat(join(ctx.root, file));
    if (size > ONE_READ) detail.push({ file, n: size, note: `${file}: ${Math.round(size / 1000)} KB of ${ONE_READ / 1000}` });
  }
  return metric({ id: 'doc-size', label: `living docs over one read (${ONE_READ / 1000} KB)`, unit: 'pages', detail });
}

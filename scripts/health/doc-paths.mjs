// The files the living docs name that are not there. A living doc is one a
// session reads to learn how the site is now: the entry files, the maps and
// rule pages under docs/, the architecture map’s parts, the asset notes and
// the hand-offs. A path in one that no longer exists sends the next session
// looking for it. The records (decisions, specs, plans, research, evidence,
// and what landed, docs/superpowers/landed/) are left out: they say what was
// true on their day. The stack pages have a test of their own
// (docs/stack/stack.test.js). Battlefront is left out, its pages and the
// paths of its that a page names (../docs-scope.mjs). The count may only fall: a path is fixed, or,
// where the doc is telling what went, written without its backticks.
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isBattlefront } from '../docs-scope.mjs';
import { metric } from './context.mjs';

// a file by its path, every .md straight under a folder (HANDOFF-* alone
// under docs/superpowers, whose other files are dated), or, for `<folder>/*/`,
// every .md in each folder under it (what is left, a file a line)
export const LIVING = ['README.md', 'AGENTS.md', 'CLAUDE.md', 'docs/', 'docs/architecture/', 'docs/health/', 'docs/assets/', 'docs/decisions/README.md', 'docs/superpowers/HANDOFF-', 'docs/superpowers/left/*/'];

export async function living(root) {
  const out = [];
  for (const entry of LIVING) {
    if (entry.endsWith('.md')) { if (existsSync(join(root, entry))) out.push(entry); continue; }
    if (entry.endsWith('/*/')) {
      const top = entry.slice(0, -3);
      for (const d of await readdir(join(root, top), { withFileTypes: true }).catch(() => [])) {
        if (!d.isDirectory()) continue;
        for (const e of await readdir(join(root, top, d.name), { withFileTypes: true })) if (e.isFile() && e.name.endsWith('.md')) out.push(`${top}/${d.name}/${e.name}`);
      }
      continue;
    }
    const dir = entry.endsWith('/') ? entry.slice(0, -1) : dirname(entry);
    const prefix = entry.endsWith('/') ? '' : entry.slice(dir.length + 1);
    for (const e of await readdir(join(root, dir), { withFileTypes: true }).catch(() => [])) {
      if (e.isFile() && e.name.endsWith('.md') && e.name.startsWith(prefix)) out.push(`${dir}/${e.name}`);
    }
  }
  return out.filter((f) => !isBattlefront(f)).sort();
}

// a backticked path from the repo’s root: a file with an extension the repo
// writes, or a folder ending in /. A pattern (<name>, *, {a,b}, …) is not one.
const PATH = /`((?:src|scripts|docs|public|cloudflare|supabase|\.github|\.claude)\/[^`\s*<>{}$|…,]*?(?:\.(?:js|jsx|mjs|css|json|jsonl|md|yml|html|py|sql)|\/))`/g;
// a markdown link to a file beside the doc (no scheme, no bare anchor, no
// placeholder in a shape’s example)
const LINK = /\]\(([^)#\s]+)(?:#[^)\s]*)?\)/g;

// what follows a path another open pull request is writing
const OWED = /^\s*\(owed by #\d+\)/;
const owed = (markdown, m) => OWED.test(markdown.slice(m.index + m[0].length));

export function namedIn(markdown, file) {
  const fromRoot = [...markdown.matchAll(PATH)].filter((m) => !owed(markdown, m)).map((m) => m[1]);
  const beside = [...markdown.matchAll(LINK)].filter((m) => !owed(markdown, m)).map((m) => m[1]).filter((p) => !/^[a-z][a-z0-9+.-]*:/i.test(p) && !/[…<>]/.test(p))
    .map((p) => join(dirname(file), decodeURI(p)).split('\\').join('/'));
  return [...new Set([...fromRoot, ...beside])];
}

export default async function docPaths(ctx) {
  const detail = [];
  for (const file of await living(ctx.root)) {
    const gone = namedIn(await readFile(join(ctx.root, file), 'utf8'), file).filter((p) => !isBattlefront(p) && !existsSync(join(ctx.root, p)));
    if (gone.length) detail.push({ file, n: gone.length, note: gone.slice(0, 4).join(', ') });
  }
  return metric({ id: 'doc-paths', label: 'files the living docs name that are not there', unit: 'paths', value: detail.reduce((s, d) => s + d.n, 0), detail });
}

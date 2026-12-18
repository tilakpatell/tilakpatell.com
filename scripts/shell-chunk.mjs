// The shell's own modules in one file. Everything the entry (src/main.jsx)
// imports statically, and everything those import, runs on every visit
// before the first page draws; split by rolldown's default, it came as
// about seventy files of a few hundred bytes to a few kB each (the shell's
// providers, its icons, its small libs), each a request on a phone's slow
// line. This group gathers them into one chunk, `shell`. It moves no code
// into or out of the first load: a module statically reachable from the
// entry is downloaded with it whatever chunk it sits in. React and the
// router stay in `vendor` (the group before this one), stylesheets where
// the build puts them, and the modules named in `keep` with the entry (and
// the entry module itself): src/App.jsx, which can import every page, and
// the hosts whose lazy imports are the shell's own later code, so the
// install packs (scripts/packs.mjs, which follows lazy imports but not the
// entry's) don't take them with a world's (vite.config.js's SHELL_KEEP).
//
//   codeSplitting.groups: [{ name: 'vendor', … }, shellGroup('src/main.jsx', VENDOR, { keep: SHELL_KEEP })]
//
// docs/superpowers/specs/2026-12-13-classic-performance-and-bloat-design.md, lane B task 11.
import { resolve } from 'node:path';

// A module's id with forward slashes. On Windows node:path resolves to
// C:\…, while the bundler names its modules C:/…: compared as written, the
// entry was never found, the closure came out empty and a build on Windows
// sent the shell as about eighty files again (2026-12-18).
export const slashed = (id) => id.replaceAll('\\', '/');

// The ids statically reachable from `entry` through `info(id).importedIds`
// (dynamic imports not followed: what they bring is lazy), with forward slashes.
export function staticClosure(entry, info) {
  const seen = new Set();
  const todo = [entry];
  if (!info(entry) && info(slashed(entry))) todo[0] = slashed(entry);
  while (todo.length) {
    const id = todo.pop();
    if (seen.has(slashed(id))) continue;
    const m = info(id);
    if (!m) continue;
    seen.add(slashed(id));
    for (const next of m.importedIds ?? []) if (!seen.has(slashed(next))) todo.push(next);
  }
  return seen;
}

// Whether a module goes in the shell's chunk: in the entry's closure, not a
// stylesheet, not one the vendor group takes and not one kept with the entry.
export const inShell = (id, closure, vendor, keep = new Set()) => closure.has(slashed(id)) && !keep.has(slashed(id)) && !/\.css($|\?)/.test(id) && !vendor.test(id);

// The group: its name is 'shell' for a module in the entry's closure, null
// for any other (left to the default). The closure is worked out once a build.
export function shellGroup(entry, vendor, { keep = [], root = process.cwd() } = {}) {
  const at = resolve(root, entry);
  // (the entry itself stays in its chunk too: a module the group takes brings what it imports)
  const kept = new Set([at, ...keep.map((k) => resolve(root, k))].map(slashed));
  let closure = null;
  return {
    name: (id, ctx) => {
      closure ??= staticClosure(at, (m) => ctx.getModuleInfo(m));
      return inShell(id, closure, vendor, kept) ? 'shell' : null;
    },
  };
}

// The shell's own modules in one file. Everything the entry (src/main.jsx)
// imports statically, and everything those import, runs on every visit
// before the first page draws; split by rolldown's default, it came as
// about seventy files of a few hundred bytes to a few kB each (the shell's
// providers, its icons, its small libs), each a request on a phone's slow
// line. This group gathers them into one chunk, `shell`. It moves no code
// into or out of the first load: a module statically reachable from the
// entry is downloaded with it whatever chunk it sits in. React and the
// router stay in `vendor` (the group before this one), and stylesheets
// where the build puts them.
//
//   codeSplitting.groups: [{ name: 'vendor', … }, shellGroup('src/main.jsx')]
//
// docs/superpowers/specs/2026-12-13-classic-performance-and-bloat-design.md, lane B task 11.
import { resolve } from 'node:path';

// The ids statically reachable from `entry` through `info(id).importedIds`
// (dynamic imports not followed: what they bring is lazy).
export function staticClosure(entry, info) {
  const seen = new Set();
  const todo = [entry];
  while (todo.length) {
    const id = todo.pop();
    if (seen.has(id)) continue;
    const m = info(id);
    if (!m) continue;
    seen.add(id);
    for (const next of m.importedIds ?? []) if (!seen.has(next)) todo.push(next);
  }
  return seen;
}

// Whether a module goes in the shell's chunk: in the entry's closure, not a
// stylesheet, and not one the vendor group takes.
export const inShell = (id, closure, vendor) => closure.has(id) && !/\.css($|\?)/.test(id) && !vendor.test(id);

// The group: its name is 'shell' for a module in the entry's closure, null
// for any other (left to the default). The closure is worked out once a build.
export function shellGroup(entry, vendor, root = process.cwd()) {
  const at = resolve(root, entry);
  let closure = null;
  return {
    name: (id, ctx) => {
      closure ??= staticClosure(at, (m) => ctx.getModuleInfo(m));
      return inShell(id, closure, vendor) ? 'shell' : null;
    },
  };
}

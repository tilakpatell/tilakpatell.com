// A lane's script, looked over before the desktop's GPU slot is taken
// (scripts/desktop/proof-run.mjs, and the `preflight` job of
// .github/workflows/desktop-proof.yml on GitHub's own windows-latest): the
// lanes write their scripts on Linux, the desktop is Windows, and a script
// that cannot start there should fail in seconds, not after the build.
//
//   node scripts/desktop/proof-preflight.mjs <checkout> <scripts/name.mjs>
//
// It reads the script and every local module it imports, and fails on:
//   - a static import that does not resolve from the checkout (Node's own resolver, on this machine);
//   - a dynamic import() of a built path (join, resolve, __dirname, process.cwd(), a template
//     with a path in it): Windows needs a file:// URL there (pathToFileURL(path).href);
//   - a POSIX shell (bash, sh -c);
// and warns (never fails) on an import() of a bare variable, which it cannot
// judge, and on a POSIX-only path (/tmp/, /opt/, /home/, …): most are a
// browser's Linux default, which the desktop replaces (proof-hook.mjs).

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATIC = /(?:^|[\s;])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|[\s;])import\s*['"]([^'"]+)['"]/g;
const DYNAMIC = /\bimport\s*\(\s*([^)]*)\)/g;
const BUILT_PATH = /\b(join|resolve|__dirname|__filename|process\.cwd\(\)|dirname)\b|\$\{[^}]*\}\//;
const POSIX = /['"`](\/(?:tmp|opt|home|usr|dev\/null|bin)\b[^'"`]*)['"`]/;
const SHELL = /\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync)\s*\(\s*['"`](?:bash|sh|zsh)['"`]|['"`]sh -c\b/;

// One file's text → its problems { line, problem, fatal } and the local modules it imports.
export function scan(text) {
  const problems = [];
  const locals = [];
  const lines = text.split('\n');
  lines.forEach((l, i) => {
    const line = i + 1;
    if (/^\s*(\/\/|\*)/.test(l)) return;
    for (const m of l.matchAll(DYNAMIC)) {
      const arg = m[1].trim();
      if (/^['"][^'"]+['"]$/.test(arg)) continue; // a literal: resolved as any import
      if (/pathToFileURL|^new URL\(|\.href\b|file:\/\//.test(arg)) continue;
      if (BUILT_PATH.test(arg)) problems.push({ line, fatal: true, problem: `import(${arg.slice(0, 60)}) of a built path: on Windows it must be a file:// URL, import(pathToFileURL(path).href)` });
      else problems.push({ line, fatal: false, problem: `import(${arg.slice(0, 60)}): if that is a path and not a URL, Windows refuses it (pathToFileURL(path).href)` });
    }
    const p = l.match(POSIX);
    if (p && !/process\.platform|existsSync\(/.test(l)) problems.push({ line, fatal: false, problem: `a POSIX-only path ${p[1].slice(0, 40)}: if it is written to or read from, not a browser's default, the desktop (Windows) has none (os.tmpdir(), path.join)` });
    if (SHELL.test(l)) problems.push({ line, fatal: true, problem: 'a POSIX shell: the desktop has none (spawn node or the tool itself, with an argument array)' });
  });
  for (const m of text.matchAll(STATIC)) {
    const spec = m[1] ?? m[2];
    if (spec?.startsWith('.')) locals.push(spec);
  }
  return { problems, locals: [...new Set(locals)], specs: [...new Set([...text.matchAll(STATIC)].map((m) => m[1] ?? m[2]).filter(Boolean))] };
}

// The script and its local modules → every problem, with its file. resolveFrom(spec, file) throws when a specifier does not resolve.
export function preflight(root, file, { read = (f) => readFileSync(f, 'utf8'), exists = existsSync, resolveFrom } = {}) {
  const out = [];
  const seen = new Set();
  const todo = [resolve(root, file)];
  while (todo.length && seen.size < 200) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    if (!exists(f)) {
      out.push({ file: f, line: 0, fatal: true, problem: 'not on this ref' });
      continue;
    }
    const { problems, locals, specs } = scan(read(f));
    for (const p of problems) out.push({ file: f, ...p });
    for (const s of specs) {
      if (s.startsWith('node:') || !resolveFrom) continue;
      try {
        resolveFrom(s, f);
      } catch (e) {
        out.push({ file: f, line: 0, fatal: true, problem: `import '${s}' does not resolve: ${String(e.message ?? e).split('\n')[0].slice(0, 120)}` });
      }
    }
    for (const l of locals) {
      const next = resolve(dirname(f), l);
      if (/\.(m?js|cjs)$/.test(next)) todo.push(next);
    }
  }
  return { ok: !out.some((p) => p.fatal), problems: out, files: seen.size };
}

// Whether a specifier resolves from a file: a relative one to a file beside
// it; a bare one to a package in a node_modules above it (require's resolver,
// else the package's folder: an import-only package has no require entry).
export const nodeResolve = (spec, from) => {
  if (spec.startsWith('.') || spec.startsWith('/')) {
    const f = resolve(dirname(from), spec);
    if (!existsSync(f)) throw new Error(`no file at ${f}`);
    return f;
  }
  try {
    return createRequire(from).resolve(spec);
  } catch {
    const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    for (let d = dirname(from); ; d = dirname(d)) {
      if (existsSync(join(d, 'node_modules', name, 'package.json'))) return join(d, 'node_modules', name);
      if (dirname(d) === d) throw new Error(`no package ${name} in a node_modules above it`);
    }
  }
};

export function report({ ok, problems, files }, root) {
  const rel = (f) => f.slice(resolve(root).length + 1).replace(/\\/g, '/');
  const lines = problems.map((p) => `${p.fatal ? 'FAIL' : 'warn'} ${rel(p.file)}${p.line ? `:${p.line}` : ''} ${p.problem}`);
  return [`preflight: ${files} file(s) read, ${ok ? 'nothing stops it on Windows' : 'it would fail on the desktop'}`, ...lines].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [root, file] = process.argv.slice(2);
  const r = preflight(root, join(file), { resolveFrom: nodeResolve });
  console.log(report(r, root));
  process.exitCode = r.ok ? 0 : 1;
}

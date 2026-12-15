import { describe, expect, it } from 'vitest';
import { preflight, scan } from './proof-preflight.mjs';

describe('a lane script, looked over for Windows before the GPU', () => {
  it('fails a dynamic import of a built path, as the decks’ tour check did', () => {
    const { problems } = scan("const m = await import(join(root, 'src/x.js'));\nconst n = await import(`${dir}/y.js`);");
    expect(problems.map((p) => [p.line, p.fatal])).toEqual([[1, true], [2, true]]);
    expect(problems[0].problem).toMatch(/pathToFileURL\(path\)\.href/);
  });
  it('lets a URL, a literal or pathToFileURL through, and only warns on a bare variable', () => {
    const { problems } = scan("await import(pathToFileURL(join(a, b)).href);\nawait import('./x.mjs');\nawait import(new URL('./y.js', import.meta.url));\nawait import(spec);");
    expect(problems).toEqual([{ line: 4, fatal: false, problem: expect.stringMatching(/if that is a path/) }]);
  });
  it('fails a shell, warns on a POSIX-only path, and lets one behind a check be', () => {
    expect(scan("const out = '/tmp/shots';").problems[0].fatal).toBe(false);
    expect(scan("execSync('bash', ['-c', 'x'])").problems[0].problem).toMatch(/POSIX shell/);
    expect(scan("const c = existsSync('/opt/pw-browsers/chromium') ? 'a' : 'b';").problems).toEqual([]);
    expect(scan("// import(join(a, b)) in a comment").problems).toEqual([]);
  });
  it('follows local imports and checks every specifier resolves', () => {
    const files = { '/r/scripts/a.mjs': "import { b } from './lib/b.mjs';\nimport x from 'missing-pkg';", '/r/scripts/lib/b.mjs': "const p = await import(resolve(here, 'c.js'));" };
    const r = preflight('/r', 'scripts/a.mjs', {
      read: (f) => files[f],
      exists: (f) => f in files,
      resolveFrom: (s) => {
        if (s === 'missing-pkg') throw new Error('Cannot find package');
      },
    });
    expect(r.ok).toBe(false);
    expect(r.files).toBe(2);
    expect(r.problems.map((p) => p.problem)).toEqual([expect.stringMatching(/'missing-pkg' does not resolve/), expect.stringMatching(/built path/)]);
    expect(preflight('/r', 'scripts/none.mjs', { read: () => '', exists: () => false }).problems[0].problem).toBe('not on this ref');
  });
});

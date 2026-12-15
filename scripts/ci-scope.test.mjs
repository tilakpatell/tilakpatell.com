// Which pull requests CI runs whole, and which only the pages’ half: one
// that changes nothing but pages leaves out the suite, the builds and the
// browsers, which no page can break. Anything in doubt runs whole.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PAGE_TESTS, isPage, isTool, scope } from './ci-scope.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const pr = (files) => scope({ event: 'pull_request', parents: 2, files });

describe('a page', () => {
  it('is a page, a picture or a record under docs/, or an entry file', () => {
    for (const f of ['docs/SESSION.md', 'docs/superpowers/HANDOFF-universe.md', 'docs/readme/hero.webp', 'docs/gen3d/hogwarts/owl.jpg', 'docs/superpowers/evidence/map-flight/after-10.json', 'docs/health/budgets.json', 'docs/superpowers/evidence/x/notes.txt', 'README.md', 'AGENTS.md', 'CLAUDE.md', 'CREDITS.md']) expect(isPage(f), f).toBe(true);
  });
  it('is not a test, a tool or a lockfile, even under docs/', () => {
    for (const f of ['docs/docs.test.js', 'docs/stack/stack.test.js', 'docs/superpowers/evidence/perf/tools/bench.sh', 'docs/superpowers/evidence/rust-for-speed/tools/prof.mjs', 'docs/superpowers/evidence/rust-for-speed/tools/fnl/Cargo.lock', 'docs/superpowers/evidence/bf2017-coverage/ledger.json.gz']) expect(isPage(f), f).toBe(false);
  });
  it('is not a README the code reads, or anything outside docs/', () => {
    // (src/data/bf2017/physics/NOTES.md and public/cc0/README.md are read by tests)
    for (const f of ['src/data/bf2017/physics/NOTES.md', 'public/cc0/README.md', 'scripts/ai-e2e/README.md', '.github/pull_request_template.md', 'package.json', 'src/App.jsx', '.github/workflows/ci.yml']) expect(isPage(f), f).toBe(false);
  });
});

describe('a tool', () => {
  it('is a page, a proof, a test, or the tooling of the docs and the sessions', () => {
    for (const f of ['docs/SESSION.md', 'proofs/Proofs/Sky.lean', 'proofs/lakefile.toml', 'src/lib/three/starLook.test.js', 'docs/docs.test.js', 'scripts/docs-check.mjs', 'scripts/docs-entries.mjs', 'scripts/health/doc-paths.mjs', 'scripts/hooks/claude.mjs', 'scripts/train.mjs', '.githooks/pre-push', '.claude/settings.json', '.github/workflows/docs.yml', '.github/pull_request_template.md', '.gitattributes']) expect(isTool(f), f).toBe(true);
  });
  it('is not what a browser is served, what its checks run, or CI itself', () => {
    for (const f of ['src/App.jsx', 'public/sw.js', 'index.html', 'package.json', 'package-lock.json', 'vite.config.js', 'cloudflare/worker.js', 'scripts/online-check.mjs', 'scripts/galaxy-check.mjs', 'scripts/lib/fake-relays.mjs', 'scripts/prerender.mjs', '.github/workflows/ci.yml', 'src/data/health/latest.json']) expect(isTool(f), f).toBe(false);
  });
  it('is nothing the dev server or a browser check imports', () => {
    // every file reached by relative imports from the dev server’s config and
    // the checks CI’s browser jobs run
    const seen = new Set();
    const walk = (file) => {
      const f = normalize(file);
      if (seen.has(f) || !existsSync(join(ROOT, f)) || statSync(join(ROOT, f)).isDirectory()) return;
      seen.add(f);
      for (const m of readFileSync(join(ROOT, f), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) walk(join(dirname(f), m[1]));
    };
    for (const f of ['vite.config.js', 'scripts/online-check.mjs', 'scripts/flyto-check.mjs', 'scripts/galaxy-check.mjs']) walk(f);
    expect(seen.size).toBeGreaterThan(20);
    expect([...seen].filter((f) => isTool(f))).toEqual([]);
  });
});

describe('the scope of a run', () => {
  it('leaves the browser jobs out when nothing a browser is served changed', () => {
    expect(pr(['scripts/docs-check.mjs', 'docs/SESSION.md', 'proofs/Proofs/Sky.lean'])).toMatchObject({ code: true, site: false });
    expect(pr(['scripts/docs-check.mjs', 'src/App.jsx'])).toMatchObject({ code: true, site: true });
    expect(pr(['docs/SESSION.md'])).toMatchObject({ code: false, site: false });
    expect(scope({ event: 'merge_group', parents: 2, files: ['docs/SESSION.md'] })).toMatchObject({ code: true, site: true });
  });
  it('is the pages’ half when a pull request changes pages alone', () => {
    expect(pr(['docs/SESSION.md', 'README.md', 'docs/readme/hero.webp'])).toMatchObject({ code: false });
  });
  it('is whole when any file is not a page', () => {
    expect(pr(['docs/SESSION.md', 'src/App.jsx'])).toMatchObject({ code: true });
    expect(pr(['docs/docs.test.js'])).toMatchObject({ code: true });
  });
  it('is whole for anything but a pull request’s merge commit', () => {
    expect(scope({ event: 'workflow_dispatch', parents: 2, files: ['docs/SESSION.md'] })).toMatchObject({ code: true });
    // (a checkout of the branch’s head, not the merge: HEAD^1 is not main)
    expect(scope({ event: 'pull_request', parents: 1, files: ['docs/SESSION.md'] })).toMatchObject({ code: true });
  });
  it('is whole when there is nothing to tell from', () => {
    expect(pr([])).toMatchObject({ code: true });
  });
  it('says why, either way', () => {
    expect(pr(['docs/SESSION.md']).why).toMatch(/1 file.*pages/);
    expect(pr(['docs/SESSION.md', 'src/App.jsx']).why).toMatch(/src\/App\.jsx/);
  });
});

describe('the tests the pages’ half runs', () => {
  it('are there', () => {
    for (const t of PAGE_TESTS) expect(readdirSync(join(ROOT, t, '..')), t).toContain(t.split('/').pop());
  });
  it('take in every test under docs/', () => {
    const under = readdirSync(join(ROOT, 'docs'), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && /\.test\.(js|jsx|mjs)$/.test(e.name))
      .map((e) => relative(ROOT, join(e.parentPath, e.name)).split('\\').join('/'));
    expect(under.length).toBeGreaterThan(0);
    for (const t of under) expect(PAGE_TESTS, t).toContain(t);
  });
  it('take in the private words’ test, which reads docs/', () => {
    expect(PAGE_TESTS).toContain('src/components/dickansh/private.test.js');
  });
});

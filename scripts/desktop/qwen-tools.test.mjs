import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cap, cleanEnv, globRe, redact, refused, tools, TOOLS } from './qwen-tools.mjs';

const FAKE = ['fake', 'for', 'tests'].join('-');

const checkout = () => {
  const root = mkdtempSync(join(tmpdir(), 'qwen-tools-'));
  mkdirSync(join(root, 'src', 'lib'), { recursive: true });
  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
  writeFileSync(join(root, 'src', 'lib', 'a.js'), Array.from({ length: 500 }, (_, i) => `export const v${i + 1} = ${i + 1};`).join('\n'));
  writeFileSync(join(root, 'src', 'lib', 'a.test.js'), "import { v1 } from './a.js';\n");
  writeFileSync(join(root, 'node_modules', 'x', 'index.js'), 'export const v1 = 0;');
  return root;
};

describe("the worker's tools", () => {
  it('describes every tool it can call, and only those', () => {
    const kit = tools(checkout());
    expect(TOOLS.map((t) => t.function.name).sort()).toEqual([...kit.names].sort());
  });
  it('reads a file in ranges of at most 300 numbered lines, and says how to read on', async () => {
    const kit = tools(checkout());
    const out = await kit.call('read_file', { path: 'src/lib/a.js', start: 10 });
    expect(out).toMatch(/^ {3}10 {2}export const v10 = 10;/);
    expect(out).toMatch(/lines 10-309 of 500; read on with start=310/);
    expect(await kit.call('read_file', { path: 'src/lib/a.js', start: 495 })).toMatch(/end of file, 500 lines/);
  });
  it('finds and searches without wandering into node_modules', async () => {
    const kit = tools(checkout());
    expect(await kit.call('find_files', { pattern: '**/*.test.js' })).toBe('src/lib/a.test.js');
    const hits = await kit.call('search', { regex: 'v1\\b' });
    expect(hits).toMatch(/src\/lib\/a.js:1: export const v1 = 1;/);
    expect(hits).toMatch(/src\/lib\/a.test.js:1:/);
    expect(hits).not.toMatch(/node_modules/);
  });
  it('edits exact text once, and says why when it cannot', async () => {
    const root = checkout();
    const kit = tools(root);
    expect(await kit.call('edit_file', { path: 'src/lib/a.js', old: 'v2 = 2;', new: 'v2 = 22;' })).toMatch(/edited src\/lib\/a.js/);
    expect(readFileSync(join(root, 'src/lib/a.js'), 'utf8')).toMatch(/v2 = 22;/);
    expect(await kit.call('edit_file', { path: 'src/lib/a.js', old: 'nowhere', new: 'x' })).toMatch(/not found/);
    expect(await kit.call('edit_file', { path: 'src/lib/a.js', old: 'export const', new: 'x' })).toMatch(/appears 500 times/);
    expect(kit.state.touched.has('src/lib/a.js')).toBe(true);
  });
  it('writes a new file with its folders', async () => {
    const root = checkout();
    await tools(root).call('write_file', { path: 'src/new/b.js', content: 'export {};\n' });
    expect(readFileSync(join(root, 'src/new/b.js'), 'utf8')).toBe('export {};\n');
  });
  it('runs a command in the checkout, without the keys in its environment', async () => {
    process.env.QWEN_KEY = ['hidden', 'from', 'shell'].join('-');
    const root = checkout();
    const out = await tools(root).call('run', { command: process.platform === 'win32' ? 'Get-ChildItem Env: | Out-String' : 'env; pwd' });
    expect(out).toMatch(/^exit 0/);
    expect(out).not.toMatch(/hidden-from-shell/);
    expect(out).toContain(root);
    delete process.env.QWEN_KEY;
  });
  it('leaves publishing to the job: no git push, commit or gh', async () => {
    expect(refused('git push origin main')).toMatch(/job/);
    expect(refused('git -C x commit -m y')).toMatch(/job/);
    expect(refused('npm test; gh pr create')).toMatch(/gh/);
    expect(refused('git commit --no-verify')).toBeTruthy();
    expect(refused('git diff -- src')).toBeNull();
    expect(refused('npx vitest run src/lib/a.test.js')).toBeNull();
    expect(await tools(checkout()).call('run', { command: 'git push' })).toMatch(/^refused/);
  });
  it('blanks a key out of anything it shows', async () => {
    const root = checkout();
    writeFileSync(join(root, 'leak.txt'), `the key is ${FAKE} ok`);
    expect(await tools(root, { secrets: [FAKE] }).call('read_file', { path: 'leak.txt' })).toMatch(/the key is \[key\] ok/);
    expect(redact('a abc b', ['abc'])).toBe('a abc b'); // too short to be a key
    expect(Object.keys(cleanEnv({ PATH: '1', GH_TOKEN: '2', OPENAI_API_KEY: '3', MY_SECRET: '4' }))).toEqual(['PATH']);
  });
  it('keeps notes, and finishes with a summary', async () => {
    const kit = tools(checkout());
    await kit.call('note', { text: 'a.js is generated' });
    await kit.call('done', { summary: 'changed a.js', complete: false });
    expect(kit.state.notes).toEqual(['a.js is generated']);
    expect(kit.state.finished).toEqual({ summary: 'changed a.js', complete: false });
  });
  it('says so for a tool it has not got, or one that throws', async () => {
    const kit = tools(checkout(), { fetcher: async () => Promise.reject(new Error('offline')) });
    expect(await kit.call('rm_rf', {})).toMatch(/no tool "rm_rf"/);
    expect(await kit.call('fetch_url', { url: 'https://example.com' })).toMatch(/fetch_url failed: offline/);
  });
  it('caps long output at its head and tail', () => {
    const s = 'a'.repeat(100) + 'b'.repeat(100);
    const c = cap(s, 50);
    expect(c.startsWith('a'.repeat(20))).toBe(true);
    expect(c.endsWith('b'.repeat(30))).toBe(true);
    expect(c).toMatch(/150 characters left out/);
  });
  it('reads globs as git does', () => {
    expect(globRe('src/**/*.test.js').test('src/lib/a.test.js')).toBe(true);
    expect(globRe('src/**/*.test.js').test('src/a.test.js')).toBe(true);
    expect(globRe('*.js').test('src/a.js')).toBe(false);
    expect(globRe('**/*.{js,mjs}').test('a/b.mjs')).toBe(true);
  });
});

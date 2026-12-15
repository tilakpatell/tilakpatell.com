import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { REPOSITORY, check, vendorTree } from './astra-vendor.mjs';

const sha = (text) => createHash('sha256').update(Buffer.from(text)).digest('hex');
const row = (text) => ({ bytes: Buffer.byteLength(text), sha256: sha(text) });
// a made-up copy: two files as Astra has them, the second patched by adding a line
const astra = { 'src/a.js': 'export const a = 1\n', 'src/render.js': 'draw()\n' };
const fake = (over = {}) => {
  const files = { 'src/a.js': astra['src/a.js'], 'src/render.js': 'draw()\nhost()\n', ...over.files };
  for (const [k, v] of Object.entries(files)) if (v === null) delete files[k];
  const manifest = {
    repository: REPOSITORY,
    commit: 'a'.repeat(40),
    patch: { file: 'host.patch', ...row('the patch') },
    patched: { 'src/render.js': row('draw()\nhost()\n') },
    files: Object.fromEntries(Object.entries(astra).map(([k, v]) => [k, row(v)])),
    ...over.manifest,
  };
  return {
    manifest: () => manifest,
    patch: () => Buffer.from(over.patch ?? 'the patch'),
    list: () => Object.keys(files).sort(),
    read: (path) => Buffer.from(files[path]),
    unpatched: over.unpatched ?? ((path) => Buffer.from(files[path].replace('host()\n', ''))),
  };
};

describe('Astra, vendored at its pin', () => {
  it('is the manifest’s on this tree: every file Astra’s, one patched, the patch coming back off', () => {
    const tree = vendorTree();
    expect(check(tree)).toEqual([]);
    const m = tree.manifest();
    expect(m.repository).toBe(REPOSITORY);
    expect(m.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(Object.keys(m.patched)).toEqual(['src/render.js']);
    expect(Object.keys(m.files).length).toBe(tree.list().length);
    // the host's three ways in are in the patched file, and nowhere else is touched
    const render = tree.read('src/render.js').toString();
    for (const line of ['export async function renderer(canvas,host={}){', 'host.beforeResolve?.(gl,v)', 'gl.resetState()']) expect(render).toContain(line);
  });

  it('passes a copy that is Astra plus the patch, and no more', () => {
    expect(check(fake())).toEqual([]);
  });

  it('says what is wrong with a copy, a line each', () => {
    expect(check(fake({ files: { 'src/a.js': 'export const a = 2\n' } }))).toEqual(['changed: src/a.js']);
    expect(check(fake({ files: { 'src/a.js': null } }))).toEqual(['missing: src/a.js']);
    expect(check(fake({ files: { 'src/extra.js': 'x\n' } }))).toEqual(['not Astra’s: src/extra.js'.replace('’', "'")]);
    expect(check(fake({ files: { 'src/render.js': 'draw()\nhost()\nmore()\n' } }))).toEqual(['changed since it was patched: src/render.js']);
    expect(check(fake({ patch: 'another patch' }))).toEqual(['host.patch is not the manifest\'s']);
    // a patch that comes off to something that is not Astra's file: the copy holds more than the patch
    expect(check(fake({ unpatched: () => Buffer.from('drawn()\n') }))).toEqual(['with host.patch off, not Astra\'s: src/render.js']);
    expect(check(fake({ unpatched: () => { throw new Error('reject'); } }))).toEqual(['host.patch does not come back off src/render.js']);
    expect(check(fake({ manifest: { commit: 'a9405ee' } }))).toEqual(['the manifest names no whole commit']);
    expect(check(fake({ manifest: { repository: 'someone/else' } }))).toEqual([`the manifest's repository is someone/else, not ${REPOSITORY}`]);
    expect(check({ manifest: () => { throw new Error('gone'); } })).toEqual(['no manifest: gone']);
  });
});

import { afterEach, expect, it, vi } from 'vitest';
import { CONTRACT } from './lib/bf2web-site.mjs';

const argv = process.argv;
afterEach(() => {
  process.argv = argv;
  vi.doUnmock('./lib/bf2web-r2.mjs');
  vi.doUnmock('node:fs');
  vi.restoreAllMocks();
  vi.resetModules();
});

it('rejects malformed manifest metadata before listing the bucket or taking the dry exit', async () => {
  vi.resetModules();
  const manifest = { schema: CONTRACT.schema, entries: CONTRACT.files.map((path) => ({ path, bytes: 1024, sha256: 'a'.repeat(64) })) };
  // A single-item array passes a coercing hash regex but is not a valid manifest hash.
  manifest.entries[0].sha256 = ['a'.repeat(64)];
  const r2 = { json: vi.fn(async () => manifest), files: vi.fn(async () => []), fetch: vi.fn() };
  vi.doMock('./lib/bf2web-r2.mjs', () => ({ BUCKET: 'test-bucket', open: () => r2 }));
  vi.doMock('node:fs', () => ({ readFileSync: () => JSON.stringify({ build: 'fixture' }) }));
  const exit = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('unexpected dry exit'); });
  process.argv = ['node', 'bf2web-compress.mjs', '--build', 'fixture', '--dry'];
  await expect(import('./bf2web-compress.mjs')).rejects.toThrow(/invalid compression entry/);
  expect(r2.json).toHaveBeenCalledWith('sites/fixture/manifest.json');
  expect(r2.files).not.toHaveBeenCalled();
  expect(r2.fetch).not.toHaveBeenCalled();
  expect(exit).not.toHaveBeenCalled();
});

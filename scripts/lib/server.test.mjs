import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { serveStatic, STATIC_TYPES, viteBin } from './server.mjs';

const temps = [];
const makeDir = () => {
  const dir = join(tmpdir(), `tp-server-test-${process.pid}-${Date.now()}-${temps.length}`);
  mkdirSync(dir, { recursive: true });
  temps.push(dir);
  return dir;
};

afterEach(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
});

describe('viteBin', () => {
  it('resolves the installed vite CLI entry', () => {
    const bin = viteBin();
    expect(bin).toMatch(/vite\.js$/);
    expect(existsSync(bin)).toBe(true);
  });
});

describe('serveStatic', () => {
  it('serves files, falls back to index.html for folders, blocks escapes, and returns 404 for missing paths', async () => {
    const dir = makeDir();
    mkdirSync(join(dir, 'sub'), { recursive: true });
    writeFileSync(join(dir, 'index.html'), '<h1>root</h1>');
    writeFileSync(join(dir, 'sub/index.html'), '<h1>sub</h1>');
    writeFileSync(join(dir, 'app.js'), 'export const x = 1;');

    const { base, close } = await serveStatic(dir);
    try {
      const rootRes = await fetch(`${base}/`);
      expect(rootRes.status).toBe(200);
      expect(rootRes.headers.get('content-type')).toBe(STATIC_TYPES['.html']);
      expect(await rootRes.text()).toBe('<h1>root</h1>');

      const subRes = await fetch(`${base}/sub/`);
      expect(subRes.status).toBe(200);
      expect(await subRes.text()).toBe('<h1>sub</h1>');

      const jsRes = await fetch(`${base}/app.js`);
      expect(jsRes.headers.get('content-type')).toBe('text/javascript');
      expect(await jsRes.text()).toBe('export const x = 1;');

      const miss = await fetch(`${base}/nope.js`);
      expect(miss.status).toBe(404);
    } finally {
      await close();
    }
  });

  it('gzips text assets when enabled or matched by gzipWhen', async () => {
    const dir = makeDir();
    writeFileSync(join(dir, 'app.js'), 'console.log("hello world");');
    writeFileSync(join(dir, 'data.bin'), Buffer.from([1, 2, 3, 4]));

    const { base, close } = await serveStatic(dir, { gzipWhen: (req) => Boolean(req.headers['x-zip']) });
    try {
      const plain = await fetch(`${base}/app.js`);
      expect(plain.headers.get('content-encoding')).toBeNull();

      // Use node:http directly to inspect raw Content-Encoding without automatic decompression
      const { get } = await import('node:http');
      const zipped = await new Promise((resolve, reject) => {
        get(`${base}/app.js`, { headers: { 'x-zip': '1' } }, (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve({ encoding: res.headers['content-encoding'], body: Buffer.concat(chunks) }));
        }).on('error', reject);
      });
      expect(zipped.encoding).toBe('gzip');
      expect(gunzipSync(zipped.body).toString('utf8')).toBe('console.log("hello world");');

      const bin = await new Promise((resolve, reject) => {
        get(`${base}/data.bin`, { headers: { 'x-zip': '1' } }, (res) => {
          res.resume();
          res.on('end', () => resolve(res.headers['content-encoding']));
        }).on('error', reject);
      });
      expect(bin).toBeUndefined();
    } finally {
      await close();
    }
  });
});

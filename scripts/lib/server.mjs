// Shared local server helpers for check and shot scripts:
//
//   startVite({ root, mode?, outDir?, probe?, timeoutMs?, intervalMs?, env?, onExitKill? })
//     → Promise<{ base, port, server, stop }>
//     Spawns Vite (`dev` or `preview`) on a free 127.0.0.1 port, resolved via
//     Node so worktrees without their own node_modules work, and polls `probe`
//     until HTTP 2xx or throws while killing the child.
//
//   serveStatic(dir, { gzip?, gzipWhen?, types? })
//     → Promise<{ server, base, port, close }>
//     Serves a built directory on an ephemeral 127.0.0.1 port with path-escape
//     protection, index.html directory fallback, Content-Type lookup, and
//     optional cached gzip compression for text assets.

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { freePort } from './noise.mjs';

export const STATIC_TYPES = Object.freeze({
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ktx2': 'image/ktx2',
  '.bin': 'application/octet-stream',
});

const TEXT_EXTS = new Set(['.html', '.js', '.css', '.json', '.svg']);

export function viteBin() {
  return join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin', 'vite.js');
}

export async function startVite({
  root = process.cwd(),
  mode = 'dev',
  outDir = null,
  port: explicitPort = null,
  probe = '/',
  timeoutMs = 60000,
  intervalMs = 300,
  env = undefined,
  onExitKill = false,
  target = null,
} = {}) {
  const port = explicitPort ?? (await freePort());
  const vite = viteBin();
  const cli = [vite];
  if (mode === 'preview') {
    cli.push('preview');
    if (outDir) cli.push('--outDir', outDir);
  } else if (target) {
    cli.push(target);
  }
  cli.push('--port', String(port), '--strictPort', '--host', '127.0.0.1');
  const server = spawn(process.execPath, cli, { cwd: root, stdio: 'ignore', windowsHide: true, ...(env ? { env } : {}) });
  if (onExitKill) process.on('exit', () => server.kill());
  let down = null;
  server.on('error', (e) => (down ??= e.message));
  server.on('exit', (code) => (down ??= `vite${mode === 'preview' ? ' preview' : ''} exited with ${code}`));
  const base = `http://127.0.0.1:${port}`;
  const url = probe.startsWith('/') ? `${base}${probe}` : `${base}/${probe}`;
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {
      /* not up yet */
    }
    if (down || Date.now() > until) {
      server.kill();
      throw new Error(down ?? `vite${mode === 'preview' ? ' preview' : ''} never answered on ${base}`);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return { base, port, server, stop: () => server.kill() };
}

export function serveStatic(dir, { gzip = false, gzipWhen = null, types = {} } = {}) {
  const rootDir = resolve(dir);
  const mime = { ...STATIC_TYPES, ...types };
  const zipped = new Map();
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(rootDir, pathname));
    if (file !== rootDir && !file.startsWith(rootDir + sep)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    const ext = extname(file).toLowerCase();
    const headers = { 'Content-Type': mime[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' };
    const shouldGzip = TEXT_EXTS.has(ext) && (gzipWhen ? Boolean(gzipWhen(req, ext)) : Boolean(gzip));
    if (shouldGzip) {
      if (!zipped.has(file)) zipped.set(file, gzipSync(readFileSync(file)));
      return res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }).end(zipped.get(file));
    }
    res.writeHead(200, headers).end(readFileSync(file));
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      ok({
        server,
        port,
        base: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

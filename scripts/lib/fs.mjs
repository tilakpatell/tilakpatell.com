// Shared filesystem and asset MIME helpers for scripts (Node built-ins only,
// so no-install workflows such as assets-to-r2.yml can import it safely).
//
//   walkFiles(path, { skipDir?, filter? }) → string[]
//     Recursively lists files under `path` (or `[path]` when `path` is a file,
//     `[]` when missing), optionally skipping directories or filtering files.
//   HEAVY_TYPES   MIME map for heavy binary/image asset kinds (assets-upload KINDS)
//   ASSET_TYPES   HEAVY_TYPES plus published JSON, binary, audio, video, and WASM

import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

export const HEAVY_TYPES = Object.freeze({
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.hdr': 'image/vnd.radiance',
  '.exr': 'image/x-exr',
});

export const ASSET_TYPES = Object.freeze({
  ...HEAVY_TYPES,
  '.json': 'application/json',
  '.bin': 'application/octet-stream',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
});

export function walkFiles(path, { skipDir = null, filter = null } = {}) {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) {
    const name = basename(path);
    return !filter || filter(path, name) ? [path] : [];
  }
  const out = [];
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skipDir || !skipDir(entry.name, full)) visit(full);
      } else if (!filter || filter(full, entry.name)) {
        out.push(full);
      }
    }
  };
  visit(path);
  return out;
}

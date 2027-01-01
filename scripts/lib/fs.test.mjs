import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ASSET_TYPES, HEAVY_TYPES, walkFiles } from './fs.mjs';

const temps = [];
const makeDir = () => {
  const dir = join(tmpdir(), `tp-fs-test-${process.pid}-${Date.now()}-${temps.length}`);
  mkdirSync(dir, { recursive: true });
  temps.push(dir);
  return dir;
};

afterEach(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
});

describe('walkFiles', () => {
  it('returns [] for missing paths and walks nested files with skipDir and filter', () => {
    const dir = makeDir();
    expect(walkFiles(join(dir, 'missing'))).toEqual([]);

    mkdirSync(join(dir, 'a/b'), { recursive: true });
    mkdirSync(join(dir, 'skipme'), { recursive: true });
    writeFileSync(join(dir, 'root.glb'), '1');
    writeFileSync(join(dir, 'a/keep.txt'), '2');
    writeFileSync(join(dir, 'a/b/mesh.glb'), '3');
    writeFileSync(join(dir, 'skipme/hidden.glb'), '4');

    const all = walkFiles(dir).sort();
    expect(all).toHaveLength(4);

    const glbs = walkFiles(dir, {
      skipDir: (name) => name === 'skipme',
      filter: (_full, name) => name.endsWith('.glb'),
    }).sort();
    expect(glbs).toEqual([join(dir, 'a/b/mesh.glb'), join(dir, 'root.glb')]);

    expect(walkFiles(join(dir, 'root.glb'), { filter: (p) => p.endsWith('.glb') })).toEqual([join(dir, 'root.glb')]);
    expect(walkFiles(join(dir, 'a/keep.txt'), { filter: (p) => p.endsWith('.glb') })).toEqual([]);
  });
});

describe('ASSET_TYPES and HEAVY_TYPES', () => {
  it('exposes heavy asset types and published extensions', () => {
    expect(HEAVY_TYPES['.glb']).toBe('model/gltf-binary');
    expect(HEAVY_TYPES['.ktx2']).toBe('image/ktx2');
    expect(ASSET_TYPES['.wasm']).toBe('application/wasm');
    expect(ASSET_TYPES['.glb']).toBe(HEAVY_TYPES['.glb']);
  });
});

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closure } from '../../../runtime/shadingClosure';

// The flight draws only with the classic renderer (its module is 'glsl' and has no node path), so
// nothing it reaches may make a node material: the classic renderer has no shader for one. A
// landmark's campfire once did (galaxy/surface/props/generic.js's flame), and the flight stopped
// where it stood. The other way round, a 'nodes' module reaching GLSL, is runtime/shading.test.js's.

const SRC = fileURLToPath(new URL('../../../', import.meta.url));
const disk = { read: (p) => readFileSync(p, 'utf8'), exists: (p) => existsSync(p) && statSync(p).isFile() };

describe('the flight reaches no node material', () => {
  it('imports nothing from three/webgpu or three/tsl, however far away', () => {
    const entry = join(SRC, 'components/expanse/flight/module.js');
    expect(readFileSync(entry, 'utf8')).toMatch(/shading:\s*'glsl'/);
    const bad = [];
    for (const p of closure(entry, disk)) {
      if (/from\s+['"]three\/(webgpu|tsl)['"]|new\s+\w+NodeMaterial\b/.test(readFileSync(p, 'utf8'))) bad.push(relative(SRC, p).split(sep).join('/'));
    }
    expect(bad).toEqual([]);
  });
});

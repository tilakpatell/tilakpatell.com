import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { makeContext } from './context.mjs';
import faceted, { EXEMPT, sites } from './faceted.mjs';

describe('faceted', () => {
  it('counts flat shading and polyhedra of no detail, a noted site and comments left out', () => {
    const text = [
      "const a = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });",
      "m.flatShading = true;",
      "const b = new THREE.IcosahedronGeometry(1, 0);",
      "const c = new THREE.OctahedronGeometry(0.4);",
      "const d = new THREE.DodecahedronGeometry(f(1, 2), 0).scale(1, 2, 1);",
      "const e = new THREE.IcosahedronGeometry(1, 3);",
      "const f2 = new THREE.TetrahedronGeometry(r, detail);",
      "// faceted: a cut gem",
      "const gem = new THREE.OctahedronGeometry(1, 0);",
      "const sheet = new THREE.MeshStandardMaterial({ flatShading: true }); // faceted: a folded sheet",
      "// an old IcosahedronGeometry(1, 0) in a comment, flatShading: true",
      "const off = { flatShading: false };",
    ].join('\n');
    expect(sites(text)).toEqual([
      { line: 1, what: 'flat shading' },
      { line: 2, what: 'flat shading' },
      { line: 3, what: 'icosahedron of no detail' },
      { line: 4, what: 'octahedron of no detail' },
      { line: 5, what: 'dodecahedron of no detail' },
    ]);
  });

  it('leaves the tributes to period hardware out, and measures the tree', async () => {
    expect(EXEMPT).toContain('src/components/dotmatrix/');
    const m = await faceted(await makeContext(fileURLToPath(new URL('../..', import.meta.url)), { dirs: ['src'] }));
    expect(m.id).toBe('faceted');
    expect(m.detail.every((d) => !EXEMPT.some((e) => d.file.startsWith(e)) && !/\.test\./.test(d.file))).toBe(true);
  });
});

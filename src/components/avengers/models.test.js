// The model bar (docs/superpowers/specs/2026-12-13-marvel-citadel-design.md,
// §4.6, rules 2 and 3): no box, cylinder, sphere, cone, plane, extrusion,
// lathe or polyhedron is made in the Marvel world's scene files for anything
// seen, and no sprite or card stands in for a thing. An exception says so
// where it is made, with an `// effect: <why>` comment on its line or the one
// before (the sky's dome, a collider never drawn, a full-screen pass, a
// volume of light). The manifest's half of the bar is manifest.test.js.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
// the folders the bar holds, as each is built (the atlas, the city and the patchwork come with their lanes)
const FOLDERS = ['citadel', 'atlas', 'city', 'patchwork'];

const PRIMITIVE = /\bnew\s+(?:THREE\.)?(Box|Cylinder|Sphere|Cone|Plane|Extrude|Lathe|Polyhedron|Icosahedron|Octahedron|Dodecahedron|Tetrahedron|Torus|TorusKnot|Capsule|Circle|Ring|Shape)Geometry\b|\bnew\s+(?:THREE\.)?(Sprite|SpriteMaterial|SpriteNodeMaterial)\b/;
const EFFECT = /\/\/\s*effect:\s*\S/;

const sceneFiles = (folder) => {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const at = join(dir, name);
      if (statSync(at).isDirectory()) walk(at);
      else if (/\.jsx?$/.test(name) && !/\.test\.jsx?$/.test(name)) out.push(at);
    }
  };
  const root = join(HERE, folder);
  if (existsSync(root)) walk(root);
  return out;
};

// each primitive or sprite made with no `// effect:` on its line or the line before
const unmarked = (source) => {
  const lines = source.split('\n');
  return lines.flatMap((line, i) => (PRIMITIVE.test(line) && !EFFECT.test(line) && !EFFECT.test(lines[i - 1] ?? '') ? [i + 1] : []));
};

describe('the model bar', () => {
  it('finds a primitive or a sprite made without its effect comment, and lets a marked one by', () => {
    expect(unmarked('const g = new THREE.BoxGeometry(1, 1, 1);')).toEqual([1]);
    expect(unmarked('const s = new Sprite(material);')).toEqual([1]);
    expect(unmarked('// effect: the sky\'s dome\nconst d = new THREE.SphereGeometry(1, 48, 24);')).toEqual([]);
    expect(unmarked('const d = new THREE.SphereGeometry(1); // effect: a collider, never drawn')).toEqual([]);
    expect(unmarked('const g = new THREE.BufferGeometry();')).toEqual([]);
  });

  it('holds every scene file in the Marvel world’s folders, and there is one to hold', () => {
    const files = FOLDERS.flatMap(sceneFiles);
    expect(files.length).toBeGreaterThan(5);
    const found = files.flatMap((f) => unmarked(readFileSync(f, 'utf8')).map((line) => `${relative(HERE, f)}:${line}`));
    expect(found).toEqual([]);
  });
});

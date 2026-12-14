import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { census, countGraph } from './census';

// a figure: a hips bone with a spine and two legs, and a skinned body on them
const figure = () => {
  const root = new THREE.Group();
  const hips = new THREE.Bone();
  const spine = new THREE.Bone();
  const left = new THREE.Bone();
  const right = new THREE.Bone();
  hips.add(spine, left, right);
  const body = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  body.bind(new THREE.Skeleton([hips, spine, left, right]));
  root.add(hips, body);
  return root;
};

describe('countGraph', () => {
  it('counts objects, the visible, meshes, skinned meshes, bones and lights', () => {
    const scene = new THREE.Scene();
    const a = figure();
    const b = figure();
    const prop = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const hidden = new THREE.Group();
    hidden.visible = false;
    hidden.add(new THREE.Mesh());
    scene.add(a, b, prop, hidden, new THREE.PointLight());
    // scene 1 + figures 2 × (group, 4 bones, body) + prop + hidden group and its mesh + light
    expect(countGraph(scene)).toEqual({ objects: 17, visible: 15, meshes: 4, skinned: 2, bones: 8, lights: 1 });
  });

  it('is zero for nothing', () => {
    expect(countGraph(null)).toEqual({ objects: 0, visible: 0, meshes: 0, skinned: 0, bones: 0, lights: 0 });
  });
});

describe('census', () => {
  it('counts each scene once, with the figures it holds and their bones', () => {
    const one = new THREE.Scene();
    const two = new THREE.Scene();
    const a = figure();
    const b = figure();
    const c = figure();
    const nest = new THREE.Group();
    nest.add(b);
    one.add(a, nest);
    two.add(c);
    const r = census(new Set([a, b, c]));
    expect(r.animators).toBe(3);
    expect(r.scenes.map((s) => [s.figures, s.figureBones, s.objects])).toEqual([
      [2, 8, 14],
      [1, 4, 7],
    ]);
  });
});

// the census reads the live figures through a hook in lib/three/animator.js
// that a production build must not carry: it sits behind import.meta.env.DEV
// and loads this file only from inside it
describe('the development hook', () => {
  const src = readFileSync(new URL('../animator.js', import.meta.url), 'utf8');
  it('is behind import.meta.env.DEV, and loads the census only there', () => {
    const block = src.match(/if \(import\.meta\.env\?\.DEV && typeof window !== 'undefined'\) \{[\s\S]*?\n\}/)?.[0] ?? '';
    expect(block).toContain('window.__tpFigures');
    expect(block).toContain("import('./gpuFigures/census.js')");
    const code = src.replace(block, '').replace(/^\s*\/\/.*$/gm, ''); // (outside the block, comments aside)
    expect(code).not.toContain('__tpFigures');
    expect(src).not.toMatch(/^import .*gpuFigures/m);
  });
  it('keeps the live set only in development', () => {
    expect(src).toMatch(/const LIVE = import\.meta\.env\?\.DEV \? new Set\(\) : null;/);
  });
});

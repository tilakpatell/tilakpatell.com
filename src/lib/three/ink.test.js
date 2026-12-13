import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { inkHull, inkReach, rimToon, smoothNormals } from './ink';

const at = (g, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i);
const ink = (g, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.inkNormal, i);

describe('smoothNormals', () => {
  it('gives every copy of a split corner one normal, pointing out of the corner', () => {
    const g = smoothNormals(new THREE.BoxGeometry(1, 1, 1));
    expect(g.attributes.position.count).toBe(24); // (split: three copies of each corner)
    for (let i = 0; i < g.attributes.position.count; i++) {
      const p = at(g, i);
      const n = ink(g, i);
      const want = new THREE.Vector3(Math.sign(p.x), Math.sign(p.y), Math.sign(p.z)).normalize();
      expect(n.distanceTo(want)).toBeLessThan(1e-5);
    }
  });

  it('writes unit normals on a geometry with no index and no normals', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    smoothNormals(g);
    for (let i = 0; i < 6; i++) expect(ink(g, i).length()).toBeCloseTo(1, 5);
  });

  it('does the work once per geometry', () => {
    const g = smoothNormals(new THREE.BoxGeometry(1, 1, 1));
    const was = g.attributes.inkNormal;
    smoothNormals(g);
    expect(g.attributes.inkNormal).toBe(was);
  });
});

describe('inkHull', () => {
  it('puts an ink mesh beside each mesh, sharing its geometry, with smoothed normals', () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    root.add(mesh);
    const mat = inkHull(root, 0.02);
    const inks = root.children.filter((o) => o.userData.ink);
    expect(inks).toHaveLength(1);
    expect(inks[0].geometry).toBe(mesh.geometry);
    expect(inks[0].material).toBe(mat);
    expect(mesh.geometry.attributes.inkNormal).toBeDefined();
    expect(mat.side).toBe(THREE.BackSide);
  });

  it('pushes a skinned mesh’s line out, not in: the back side’s flipped normal turned back', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
    const mat = inkHull(root, 0.02);
    const shader = { vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader, uniforms: {} };
    mat.onBeforeCompile(shader);
    // (three negates transformedNormal under FLIP_SIDED, which a BackSide
    // material defines: a skinned line pushed along it would sink into the
    // figure, out of sight)
    expect(THREE.ShaderChunk.defaultnormal_vertex).toMatch(/#ifdef FLIP_SIDED\s*transformedNormal = - transformedNormal;/);
    const skinned = shader.vertexShader.slice(shader.vertexShader.indexOf('#ifdef USE_SKINNING', shader.vertexShader.indexOf('#include <project_vertex>')));
    const branch = skinned.slice(0, skinned.indexOf('#else'));
    expect(branch).toMatch(/transformedNormal/);
    expect(branch).toMatch(/#ifdef FLIP_SIDED\s*inkN = -inkN;\s*#endif/);
  });

  it('draws nothing nearer the eye than `near`, when asked, so a camera inside a figure isn’t blacked out', () => {
    const compiled = (opts) => {
      const root = new THREE.Group();
      root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
      const mat = inkHull(root, 0.02, opts);
      const shader = { vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader, uniforms: {} };
      mat.onBeforeCompile(shader);
      return { mat, shader };
    };
    const near = compiled({ near: 0.6 });
    expect(near.shader.vertexShader).toMatch(/vInkZ = -mvPosition\.z;/);
    expect(near.shader.fragmentShader).toMatch(/if \(vInkZ < 0\.6\d*\) discard;/);
    // (by default none: a scene in other units, the cruiser's showroom, keeps its whole line)
    const plain = compiled();
    expect(plain.shader.fragmentShader).not.toMatch(/vInkZ < [\d.]+\) discard/);
    expect(near.mat.customProgramCacheKey()).not.toBe(plain.mat.customProgramCacheKey());
  });

  it('sets the line `sink` further from the eye along its line of sight, when asked, so it shows past the outline and not through the front', () => {
    const compiled = (opts) => {
      const root = new THREE.Group();
      root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
      const mat = inkHull(root, 0.01, opts);
      const shader = { vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader, uniforms: {} };
      mat.onBeforeCompile(shader);
      return { mat, shader };
    };
    const sunk = compiled({ sink: 0.04 });
    // (along the view ray, after the push out: the same place on screen, only deeper)
    const v = sunk.shader.vertexShader;
    expect(v).toMatch(/mvPosition\.xyz \+= normalize\(mvPosition\.xyz\) \* 0\.0400;/);
    expect(v.indexOf('normalize(mvPosition.xyz)')).toBeGreaterThan(v.indexOf('mvPosition.xyz += inkN'));
    expect(v.indexOf('normalize(mvPosition.xyz)')).toBeLessThan(v.indexOf('gl_Position = projectionMatrix * mvPosition;', v.indexOf('mvPosition.xyz += inkN')));
    // (by default none: every other line stays where it was)
    const plain = compiled();
    expect(plain.shader.vertexShader).not.toMatch(/normalize\(mvPosition\.xyz\)/);
    expect(sunk.mat.customProgramCacheKey()).toContain('sink-0.0400');
    expect(plain.mat.customProgramCacheKey()).not.toContain('sink');
  });
});

describe('rimToon', () => {
  it('keys its program on the rim, so it never shares one with a plain toon material', () => {
    const m = rimToon(new THREE.MeshToonMaterial());
    expect(m).toBeInstanceOf(THREE.MeshToonMaterial);
    expect(m.customProgramCacheKey()).toContain('rim');
  });
});

describe('inkReach', () => {
  // a line `width` wide at distance d covers width · H / (2 d tan(fov / 2)) pixels of a picture H high
  const px = (width, d, fov, h) => (width * h) / (2 * d * Math.tan(((fov * Math.PI) / 180) / 2));
  it('is the distance at which the line is one pixel wide', () => {
    const d = inkReach(0.01, 55, 720);
    expect(px(0.01, d, 55, 720)).toBeCloseTo(1, 9);
    // C-137's line, 1 cm, through its 55° lens: about 6.9 m on a 720-pixel picture, 10.4 on 1080
    expect(d).toBeCloseTo(6.92, 2);
    expect(inkReach(0.01, 55, 1080)).toBeCloseTo(10.37, 2);
  });
  it('is under a pixel past it, and over before', () => {
    const d = inkReach(0.01, 55, 1440);
    expect(px(0.01, d * 1.01, 55, 1440)).toBeLessThan(1);
    expect(px(0.01, d * 0.99, 55, 1440)).toBeGreaterThan(1);
  });
  it('reaches further for a thinner pixel asked for, a taller picture or a narrower lens', () => {
    expect(inkReach(0.01, 55, 720, 0.5)).toBeCloseTo(2 * inkReach(0.01, 55, 720), 9);
    expect(inkReach(0.01, 40, 720)).toBeGreaterThan(inkReach(0.01, 55, 720));
  });
});


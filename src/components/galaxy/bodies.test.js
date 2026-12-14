import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SYSTEMS } from './systems';
import { FAMILIES, FINE_PX, LOOKS, buildBody, nearOctaves, pxTall, segmentsFor } from './bodies';
import { astraFragment, giantOf } from './astraOrbit';
import { surfaceFrag } from './bodyShaders';
import { ORBIT_SKIN } from './bodySkin';
import { createRocks } from './rocks';
import { planetLook } from '../../lib/space/planetLook';
import COMPILED from './bodies.fixture.json';

// every look the systems name, each body and rock field they'd build: what
// can be checked without a GPU (the shaders themselves need a browser)
const used = () => {
  const ids = new Set();
  for (const s of SYSTEMS) {
    if (s.body) ids.add(s.body.look);
    if (s.parent) ids.add(s.parent.look);
    for (const m of s.moons ?? []) ids.add(m.look);
  }
  return [...ids];
};

describe('LOOKS', () => {
  it('has every look the systems use', () => {
    for (const id of used()) expect(LOOKS[id], id).toBeTruthy();
  });

  it('gives every look a name, a swatch, a family and all its colours', () => {
    for (const [id, l] of Object.entries(LOOKS)) {
      expect(typeof l.name, id).toBe('string');
      expect(l.swatch, id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(FAMILIES[l.family], id).toBeTruthy();
      for (const slot of FAMILIES[l.family].slots) expect(l.pal[slot], `${id} ${slot}`).toMatch(/^#[0-9a-f]{6}$/i);
      for (const k of Object.keys(l.p ?? {})) expect(FAMILIES[l.family].params, `${id} ${k}`).toContain(k);
    }
  });
});

describe('buildBody', () => {
  it('builds every look, sized as asked, its reach past its surface', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 9000);
    camera.position.set(0, 0, 200);
    for (const id of Object.keys(LOOKS)) {
      for (const small of [false, true]) {
        const b = buildBody(id, { r: 30, small });
        expect(b.group, id).toBeInstanceOf(THREE.Group);
        expect(b.radius, id).toBe(30);
        expect(b.reach, id).toBeGreaterThanOrEqual(30);
        // (a skin's rings show further: not on a small body, which wears no skin)
        const rings = !small && LOOKS[id].skin?.ringsAt;
        expect(b.reach, id).toBeLessThan(rings ? 30 * rings[1] + 1e-6 : 30 * 1.2);
        b.setSuns([{ dir: new THREE.Vector3(1, 0, 0), color: new THREE.Color(1.2, 1.1, 1) }, { dir: new THREE.Vector3(0, 0, 1), color: new THREE.Color(0.6, 0.5, 0.4) }]);
        b.update(12.5, camera);
        b.set('shield', 1);
        b.set('nonsense', 3);
        const surface = b.group.children[0];
        expect(surface.material.fragmentShader, id).toContain('void surface(');
        expect(surface.material.uniforms.uMaxOct.value, id).toBe(small ? 5 : 9);
        b.dispose();
      }
    }
  });

  it('drops its noise octaves with the detail asked for, never under 4', () => {
    const octaves = (b) => b.group.children[0].material.uniforms.uMaxOct.value;
    const b = buildBody('tatooine', { r: 30, small: false });
    b.setDetail(1);
    expect(octaves(b)).toBe(9);
    b.setDetail(0);
    expect(octaves(b)).toBe(4);
    b.setDetail(0.5);
    expect(octaves(b)).toBe(7); // round(4 + 5 * 0.5) = round(6.5)
    b.setDetail(7);
    expect(octaves(b)).toBe(9); // (asked for more than all: all)
    b.setDetail(-1);
    expect(octaves(b)).toBe(4);
    const s = buildBody('tatooine', { r: 30, small: true });
    s.setDetail(1);
    expect(octaves(s)).toBe(5);
    s.setDetail(0);
    expect(octaves(s)).toBe(4);
    s.setDetail(0.5);
    expect(octaves(s)).toBe(5); // round(4 + 1 * 0.5)
  });

  it('draws a lean body as the full one for less: the same shader, skin and all, with a small body’s counts', () => {
    const surface = (b) => b.group.children[0];
    const octaves = (b) => surface(b).material.uniforms.uMaxOct.value;
    for (const id of ['tatooine', 'hoth', 'coruscant']) {
      const full = buildBody(id, { r: 30 });
      const lean = buildBody(id, { r: 30, lean: true });
      const small = buildBody(id, { r: 30, small: true });
      // what is drawn is the full body's
      expect(surface(lean).material.fragmentShader.replace(/#define FBM_OCT \d+/, ''), id).toBe(surface(full).material.fragmentShader.replace(/#define FBM_OCT \d+/, ''));
      expect(Object.keys(surface(lean).material.uniforms).sort(), id).toEqual(Object.keys(surface(full).material.uniforms).sort());
      // what it costs is the small body's
      expect(surface(lean).geometry.getAttribute('position').count, id).toBe(surface(small).geometry.getAttribute('position').count);
      expect(surface(lean).geometry.getAttribute('position').count, id).toBeLessThan(surface(full).geometry.getAttribute('position').count);
      lean.setDetail(1);
      small.setDetail(1);
      full.setDetail(1);
      expect(octaves(lean), id).toBe(octaves(small));
      expect(octaves(lean), id).toBeLessThan(octaves(full));
    }
  });

  it('puts Scarif inside its shield, and nothing else in one', () => {
    expect(buildBody('scarif', { r: 32 }).reach).toBeCloseTo(32 * 1.12);
    expect(buildBody('hoth', { r: 36 }).reach).toBeLessThan(36 * 1.1);
  });

  it('lights Scarif’s shield where a ship bumps it, then lets it fade', () => {
    const b = buildBody('scarif', { r: 32 });
    b.set('shield', 1);
    expect(b.hitLeft).toBe(0);
    expect(b.hit(new THREE.Vector3(0, 0, 32 * 1.12))).toBe(true);
    expect(b.hitLeft).toBe(1);
    b.update(10);
    b.update(10.05);
    expect(b.hitLeft).toBeCloseTo(1 - 0.05 * 1.1, 5);
    b.update(20);
    expect(b.hitLeft).toBeCloseTo(1 - 0.15 * 1.1, 5); // (a long gap counts as a tenth of a second: a tab left in the background fades on its return)
    for (let t = 20.05; t < 21.2; t += 0.05) b.update(t);
    expect(b.hitLeft).toBe(0);
    expect(buildBody('hoth', { r: 36 }).hit(new THREE.Vector3(0, 0, 40))).toBe(false);
  });

  it('hands back the mesh a crash can mark', () => {
    for (const small of [false, true]) {
      const b = buildBody('hoth', { r: 20, small });
      expect(b.surface.isMesh).toBe(true);
      expect(b.group.children).toContain(b.surface);
    }
  });

  it('sets its middle where it is drawn, not where update() last saw it (a map drawn round the camera)', () => {
    const renderer = { getDrawingBufferSize: (v) => v.set(1920, 1080) };
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
    for (const small of [false, true]) {
      const map = new THREE.Group();
      const b = buildBody('hoth', { r: 40, small });
      b.group.position.set(1e6 + 120, 30, -50);
      map.add(b.group);
      b.update(0, camera);
      expect(b.surface.material.uniforms.uCenter.value.toArray()).toEqual([1e6 + 120, 30, -50]);
      map.position.set(-1e6, 0, 0); // (the draw's step: the camera at nought)
      map.updateMatrixWorld(true); // (as the renderer does)
      b.surface.onBeforeRender(renderer, null, camera);
      expect(b.surface.material.uniforms.uCenter.value.toArray()).toEqual([120, 30, -50]);
      b.dispose();
    }
  });

  it('works its ground two octaves finer from orbit on high (four on ultra), eased in, and not small', () => {
    const near = (b) => b.surface.material.uniforms.uNearOct.value;
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
    const renderer = { getDrawingBufferSize: (v) => v.set(1280, 720) };
    const frames = (b, from, n) => {
      for (let i = 0; i < n; i++) {
        b.surface.onBeforeRender(renderer, null, camera);
        b.update(from + i / 30, camera);
      }
    };
    for (const [tier, small, want] of [['high', false, 2], ['ultra', false, 4], ['mid', false, 0], ['low', false, 0], ['high', true, 0]]) {
      const b = buildBody('tatooine', { r: 30, small, tier });
      expect(near(b), tier).toBe(0);
      camera.position.set(0, 0, 30 * 2.4); // (parked: the world most of the screen tall)
      frames(b, 0, 2);
      expect(near(b), tier).toBeLessThanOrEqual(want); // (eased in, not jumped to)
      frames(b, 1, 60);
      expect(near(b), tier).toBeCloseTo(want, 6);
      camera.position.set(0, 0, 30 * 40); // (and off again, a disc in the sky)
      frames(b, 3, 60);
      expect(near(b), tier).toBeCloseTo(0, 6);
      b.dispose();
    }
  });
});

describe('nearOctaves', () => {
  it('is two on high and four on ultra for a world over 300 pixels tall, and none otherwise', () => {
    expect(nearOctaves({ tier: 'high', pxTall: 600 })).toBe(2);
    expect(nearOctaves({ tier: 'ultra', pxTall: 600 })).toBe(4);
    for (const tier of ['high', 'ultra']) expect(nearOctaves({ tier, pxTall: 200 })).toBe(0);
    for (const tier of ['mid', 'low']) {
      expect(nearOctaves({ tier, pxTall: 600 })).toBe(0);
      expect(nearOctaves({ tier, pxTall: 200 })).toBe(0);
    }
  });

  it('measures a world as tall as it is on the screen', () => {
    // (a world just filling a 60° view from top to bottom: sin 30° = r / d)
    expect(pxTall({ r: 1, dist: 2, fov: 60, height: 720 })).toBeCloseTo(720, 6);
    expect(pxTall({ r: 1, dist: 4, fov: 60, height: 720 })).toBeCloseTo((2 * Math.asin(0.25) * 720) / (Math.PI / 3), 6);
    expect(pxTall({ r: 1, dist: 0.5, fov: 60, height: 720 })).toBe(Infinity); // (inside it)
  });
});

describe('createRocks', () => {
  const kinds = [
    { kind: 'ring', at: [10, 0, -5], inner: 54, outer: 88, thickness: 5, tilt: [0.22, 0.08], count: 900, seed: 11 },
    { kind: 'field', at: [230, 30, 150], radius: 80, count: 420, seed: 7 },
    { kind: 'debris', at: [0, 0, 0], radius: 70, count: 520, seed: 3 },
  ];

  it('makes its solids, the big rocks, where the field is', () => {
    for (const k of kinds) {
      const r = createRocks(k);
      expect(r.solids.length, k.kind).toBeGreaterThan(0);
      expect(r.solids.length, k.kind).toBeLessThanOrEqual(60);
      const c = new THREE.Vector3(...k.at);
      const far = k.kind === 'ring' ? k.outer + k.thickness + 10 : k.radius * 1.3;
      for (const s of r.solids) {
        expect(s.id).toMatch(/^rock-\d+$/);
        expect(s.r).toBeGreaterThan(0);
        expect(s.reach).toBe(s.r);
        expect(new THREE.Vector3(...s.at).distanceTo(c), k.kind).toBeLessThan(far);
        if (k.kind === 'ring') expect(new THREE.Vector3(...s.at).distanceTo(c)).toBeGreaterThan(k.inner - k.thickness - 10);
      }
      r.update(30, null);
      r.dispose();
    }
  });

  it('gives the Hoth field a few huge rocks and the big ones room', () => {
    const r = createRocks(kinds[1]);
    const max = Math.max(...r.solids.map((s) => s.r));
    expect(max).toBeGreaterThan(4);
    expect(max).toBeLessThanOrEqual(8);
    for (let a = 0; a < r.solids.length; a++) {
      for (let b = a + 1; b < r.solids.length; b++) {
        const d = new THREE.Vector3(...r.solids[a].at).distanceTo(new THREE.Vector3(...r.solids[b].at));
        expect(d).toBeGreaterThan((r.solids[a].r + r.solids[b].r) * 0.9);
      }
    }
  });

  it('is the same field for everyone with the same seed', () => {
    const a = createRocks(kinds[2]).solids;
    const b = createRocks(kinds[2]).solids;
    expect(a).toEqual(b);
  });

  // every mesh of a field, with the triangles of one rock in it and the sizes of the rocks it draws
  const meshesOf = (r) => {
    const out = [];
    r.group.traverse((o) => o.isInstancedMesh && out.push(o));
    const m = new THREE.Matrix4();
    const s = new THREE.Vector3();
    return out.map((mesh) => {
      const sizes = Array.from({ length: mesh.count }, (_, i) => {
        mesh.getMatrixAt(i, m);
        return s.setFromMatrixScale(m).x;
      });
      return { mesh, sizes, size: sizes.reduce((a, b) => a + b, 0) / sizes.length, tris: mesh.geometry.attributes.position.count / 3 };
    });
  };

  it('writes its rocks once and turns them on the GPU', () => {
    const r = createRocks({ kind: 'ring', inner: 54, outer: 88, thickness: 5, count: 300, seed: 11 });
    const meshes = meshesOf(r).map((x) => x.mesh);
    expect(meshes.length).toBeGreaterThan(1);
    const versions = meshes.map((m) => m.instanceMatrix.version);
    r.update(10, null);
    r.update(55, { position: new THREE.Vector3(1e6, 0, 0) });
    expect(meshes.map((m) => m.instanceMatrix.version)).toEqual(versions);
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const sz = new THREE.Vector3();
    for (const mesh of meshes) {
      const axis = mesh.geometry.getAttribute('aSpinAxis');
      const spin = mesh.geometry.getAttribute('aSpin');
      expect(axis.isInstancedBufferAttribute).toBe(true);
      expect(spin.isInstancedBufferAttribute).toBe(true);
      expect(axis.count).toBe(mesh.count);
      expect(spin.count).toBe(mesh.count);
      expect(axis.itemSize).toBe(3);
      expect(spin.itemSize).toBe(2);
      for (let i = 0; i < mesh.count; i++) {
        expect(Math.hypot(axis.getX(i), axis.getY(i), axis.getZ(i))).toBeCloseTo(1, 4);
        expect(Math.abs(spin.getY(i))).toBeGreaterThan(0);
        // (an instance is a place and a size: the turning is the shader's)
        mesh.getMatrixAt(i, m);
        m.decompose(p, q, sz);
        expect(Math.abs(q.w)).toBeCloseTo(1, 4);
      }
    }
    r.dispose();
  });

  it('keeps every rock turning about its own axis from one time uniform', () => {
    const r = createRocks({ kind: 'debris', radius: 70, count: 200, seed: 3 });
    const found = [];
    r.group.traverse((o) => o.isInstancedMesh && !found.includes(o.material) && found.push(o.material));
    expect(found.length).toBe(2); // (the rock, the scorched debris)
    const uniforms = found.map((mat) => {
      expect(mat.customProgramCacheKey()).toBe('rock-spin');
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: '' };
      mat.onBeforeCompile(shader, null);
      expect(shader.vertexShader).toMatch(/attribute vec3 aSpinAxis;/);
      expect(shader.vertexShader).toMatch(/attribute vec2 aSpin;/);
      expect(shader.vertexShader).toMatch(/uniform float uTime;/);
      expect(shader.vertexShader).toMatch(/transformed = rockSpin\(transformed/);
      expect(shader.vertexShader).toMatch(/objectNormal = rockSpin\(objectNormal/);
      expect(shader.uniforms.uTime).toBeTruthy();
      return shader.uniforms.uTime;
    });
    expect(uniforms[0]).toBe(uniforms[1]);
    r.update(12.5, null);
    expect(uniforms[0].value).toBeCloseTo(12.5, 6);
    r.update(40, { position: new THREE.Vector3(1e6, 0, 0) });
    expect(uniforms[0].value).toBeCloseTo(40, 6);
    r.dispose();
  });

  it('gives the small rocks the coarser shape', () => {
    for (const k of kinds) {
      const r = createRocks(k);
      const all = meshesOf(r);
      const smallest = all.reduce((a, b) => (b.size < a.size ? b : a));
      const biggest = all.reduce((a, b) => (b.size > a.size ? b : a));
      expect(smallest.tris, k.kind).toBeLessThan(biggest.tris);
      // each rock by size, with the triangles it is drawn with: the finest shape (detail 3) is the big rocks' alone, and the smaller half
      // have lost a subdivision (80 faces of the 180 an ordinary rock has, 180 of the 320)
      const rocks = all.flatMap((x) => x.sizes.map((size) => ({ size, tris: x.tris }))).sort((a, b) => a.size - b.size);
      const half = Math.floor(rocks.length / 2);
      const [small, big] = [rocks.slice(0, half), rocks.slice(half)];
      const finest = Math.max(...rocks.map((x) => x.tris));
      expect(finest, k.kind).toBe(320);
      expect(Math.max(...small.map((x) => x.tris)), k.kind).toBeLessThan(finest);
      expect(Math.min(...big.map((x) => x.tris)), k.kind).toBeGreaterThanOrEqual(180);
      const mean = (list) => list.reduce((sum, x) => sum + x.tris, 0) / list.length;
      expect(mean(small), k.kind).toBeLessThan(mean(big));
      r.dispose();
    }
  });

  it('is still the same rocks in the same places', () => {
    const at = (r) =>
      meshesOf(r)
        .flatMap(({ mesh }) => Array.from({ length: mesh.count }, (_, i) => new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16).elements.slice(12, 15).map((x) => +x.toFixed(4)).join()))
        .sort();
    expect(at(createRocks(kinds[0]))).toEqual(at(createRocks(kinds[0])));
  });
});

describe("a world's sphere at ultra", () => {
  it('is twice as fine each way, and as it was below', () => {
    expect(segmentsFor('big', 'ultra')).toEqual([256, 192]);
    expect(segmentsFor('big', 'high')).toEqual([128, 96]);
    expect(segmentsFor('small', 'mid')).toEqual([64, 48]);
  });

  it('works its ground to more octaves only at ultra', () => {
    const at = (tier) => buildBody('tatooine', { tier });
    const hi = at('high');
    const ul = at('ultra');
    const mat = (b) => b.group.children[0].material;
    expect(mat(hi).defines.FBM_OCT).toBeUndefined();
    expect(mat(ul).defines.FBM_OCT).toBeGreaterThan(10);
    expect(mat(ul).uniforms.uMaxOct.value).toBeGreaterThan(mat(hi).uniforms.uMaxOct.value);
    hi.dispose();
    ul.dispose();
  });
});

// generated rows, written out (lane 2's sector E:1,0): a forest planet, a lava
// planet, a rock planet and a rocky moon, each on its own planetLook look
const ROWS = {
  forest: { id: 'e:1,0:3:2', type: 'forest', seed: '15974994588605929306', radius: 52, moons: 1, rings: false },
  lava: { id: 'e:1,0:2:4', type: 'lava', seed: '9427992116838759963', radius: 35, moons: 0, rings: false },
  rock: { id: 'e:1,0:2:2', type: 'rock', seed: '9427998713908529229', radius: 45, moons: 1, rings: false },
  moon: { id: 'e:1,0:0:4:0', type: 'rocky', seed: '15305569163418523559', radius: 3, parent: 'e:1,0:0:4' },
};
// what each compiles with no orbit map (bodies.fixture.json): the painted worlds as before a body could
// wear one, the generated ones with the Astra orbit shading every level has (astraOrbit.js)
const CASES = {
  hoth: () => ['hoth', {}],
  mustafar: () => ['mustafar', {}],
  'moon-grey, small': () => ['moon-grey', { small: true }],
  bespin: () => ['bespin', {}],
  'a forest planet': () => [planetLook(ROWS.forest), {}],
  'a lava planet': () => [planetLook(ROWS.lava), {}],
  'a rock planet': () => [planetLook(ROWS.rock), {}],
  'a rocky moon': () => [planetLook(ROWS.moon), { small: true }],
};
const sha1 = (s) => createHash('sha1').update(s).digest('hex');
const never = () => new Promise(() => {});
const settle = () => new Promise((r) => setTimeout(r, 0));
// a baked orbit map: an 8 × 4 sea over land, and its relief, as the planet
// flight's bake hands one over (row 0 the north pole, alpha 0 under water)
const bakedMap = ({ width = 8, height = 4, relief = true } = {}) => {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let k = 0; k < width * height; k++) rgba.set(k < width * 2 ? [40, 90, 160, 0] : [120, 110, 70, 255], k * 4);
  const bump = relief ? new Uint8Array(width * height * 4).fill(128) : null;
  return { width, height, rgba, biome: new Uint8Array(width * height), relief: bump };
};
const surfaceOf = (b) => b.surface.material;
const orbitCamera = (r, radii) => {
  const c = new THREE.PerspectiveCamera();
  c.position.set(0, 0, r * radii);
  return c;
};
// (a texture's id is three's count of every texture made: one made now, and
// one more than the last, means none was made between)
const textureCount = () => {
  const t = new THREE.Texture();
  t.dispose();
  return t.id;
};

describe('a body without an orbit map', () => {
  it('compiles what it did without an orbit map', () => {
    expect(Object.keys(COMPILED)).toEqual(Object.keys(CASES));
    for (const [name, make] of Object.entries(CASES)) {
      const [look, o] = make();
      const b = buildBody(look, { r: 40, tier: 'mid', load: never, ...o });
      const m = surfaceOf(b);
      expect({ defines: { ...m.defines }, fragment: sha1(m.fragmentShader), uniforms: Object.keys(m.uniforms).sort().join(' ') }, name).toEqual(COMPILED[name]);
      b.dispose();
    }
  });
});

describe('a body wearing an orbit map', () => {
  it('wears an orbit map once it lands, fading in, never by distance', async () => {
    const map = bakedMap();
    const b = buildBody(planetLook(ROWS.forest), { r: 40, orbit: { map: Promise.resolve(map) } });
    const m = surfaceOf(b);
    const { defines } = m;
    expect(Object.keys(defines)).toEqual(expect.arrayContaining(['SKIN', 'SKIN_SEAS', 'SKIN_NORMAL', 'CLOUDS']));
    expect(defines.SKIN_CLOUDS).toBeUndefined();
    const keys = Object.keys(defines);
    expect(m.uniforms.uSkinK.value.toArray()).toEqual([1, ORBIT_SKIN.normal, 1, ORBIT_SKIN.seas]);
    expect(m.uniforms.uSkinC.value.toArray()).toEqual([1, 0, 0, 0]);
    await settle();
    const far = orbitCamera(40, 6);
    b.update(0, far);
    expect(b.orbitIn()).toBe(0);
    const colour = m.uniforms.uSkinColor.value;
    expect(colour).toBeInstanceOf(THREE.DataTexture);
    expect([colour.image.width, colour.image.height]).toEqual([8, 4]);
    expect(colour.colorSpace).toBe(THREE.SRGBColorSpace);
    expect([colour.wrapS, colour.wrapT]).toEqual([THREE.RepeatWrapping, THREE.ClampToEdgeWrapping]);
    expect([colour.generateMipmaps, colour.minFilter, colour.magFilter]).toEqual([true, THREE.LinearMipmapLinearFilter, THREE.LinearFilter]);
    // (the south pole is the texture's first row, and the sea's alpha is the skin's wet)
    expect(Array.from(colour.image.data.slice(0, 4))).toEqual([120, 110, 70, 0]);
    expect(Array.from(colour.image.data.slice(-4))).toEqual([40, 90, 160, 255]);
    const relief = m.uniforms.uSkinNormal.value;
    expect(relief).toBeInstanceOf(THREE.DataTexture);
    expect(relief).not.toBe(colour);
    expect(relief.colorSpace).toBe(THREE.NoColorSpace);
    expect([relief.wrapS, relief.minFilter]).toEqual([THREE.RepeatWrapping, THREE.LinearMipmapLinearFilter]);
    for (const t of [0.1, 0.2, 0.3]) b.update(t, far);
    expect(Math.abs(b.orbitIn() - 0.5)).toBeLessThanOrEqual(0.01);
    expect(m.uniforms.uSkinMix.value).toBe(b.orbitIn());
    for (const t of [0.4, 0.5, 0.6]) b.update(t, far);
    expect(b.orbitIn()).toBeCloseTo(1, 6);
    b.update(0.7, orbitCamera(40, 1.1));
    expect(b.orbitIn()).toBe(1);
    b.update(5, orbitCamera(40, 1.01));
    expect(m.uniforms.uSkinMix.value).toBe(1);
    expect(m.defines).toBe(defines);
    expect(Object.keys(m.defines)).toEqual(keys);
    b.dispose();
  });

  it('asks for its finer map once it is FINE_PX tall, once, and wears it in place of the first', async () => {
    const renderer = { getDrawingBufferSize: (v) => v.set(1280, 720) };
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
    for (const small of [false, true]) {
      const asks = [];
      let answer;
      const fine = () => {
        asks.push(1);
        return new Promise((r) => (answer = r));
      };
      const b = buildBody(planetLook(small ? ROWS.moon : ROWS.forest), { r: 40, small, orbit: { map: Promise.resolve(bakedMap()), fine } });
      const m = surfaceOf(b);
      await settle();
      const first = m.uniforms.uSkinColor.value;
      // (a disc under FINE_PX: no ask)
      camera.position.set(0, 0, 40 / Math.sin(((FINE_PX * 0.8) / 720) * (Math.PI / 6)));
      b.surface.onBeforeRender(renderer, null, camera);
      expect(asks).toHaveLength(0);
      camera.position.set(0, 0, 40 * 2.4);
      b.surface.onBeforeRender(renderer, null, camera);
      b.surface.onBeforeRender(renderer, null, camera);
      expect(asks).toHaveLength(1);
      const made = textureCount();
      answer(bakedMap({ width: 16, height: 8 }));
      await settle();
      const colour = m.uniforms.uSkinColor.value;
      expect(colour).not.toBe(first);
      expect([colour.image.width, colour.image.height]).toEqual([16, 8]);
      expect(m.uniforms.uSkinNormal.value.image.width).toBe(16);
      expect(m.uniforms.uSkinTexel.value.toArray()).toEqual([1 / 16, 1 / 8]);
      expect(colour.id).toBeGreaterThan(made);
      b.dispose();
    }
    // (none asked for on a body with no fine ask, nor one gone before it came)
    expect(FINE_PX).toBeGreaterThan(100);
    let late;
    const gone = buildBody(planetLook(ROWS.forest), { r: 40, orbit: { map: Promise.resolve(bakedMap()), fine: () => new Promise((r) => (late = r)) } });
    await settle();
    gone.surface.onBeforeRender(renderer, null, camera);
    gone.dispose();
    const before = textureCount();
    late(bakedMap({ width: 16, height: 8 }));
    await settle();
    expect(textureCount()).toBe(before + 1);
  });

  it('fades its map in on the frame’s step where the clock stands still', async () => {
    // (the universe's orbit clock stands at nought with reduced motion and at a held pose: a fade on
    // the clock alone would never let the map in, so the caller hands the frame's own step)
    const far = orbitCamera(40, 6);
    const still = buildBody(planetLook(ROWS.forest), { r: 40, orbit: { map: Promise.resolve(bakedMap()) } });
    await settle();
    for (let i = 0; i < 8; i++) still.update(0, far);
    expect(still.orbitIn()).toBe(0); // (no step: the clock's, as before)
    const b = buildBody(planetLook(ROWS.forest), { r: 40, orbit: { map: Promise.resolve(bakedMap()) } });
    await settle();
    for (let i = 0; i < 3; i++) b.update(0, far, 0.1);
    expect(Math.abs(b.orbitIn() - 0.5)).toBeLessThanOrEqual(0.01);
    b.update(0, far, 5); // (a long frame steps no further than the clock's 0.1 s would)
    expect(Math.abs(b.orbitIn() - 4 / 6)).toBeLessThanOrEqual(0.01);
    for (let i = 0; i < 3; i++) b.update(0, far, 0.1);
    expect(b.orbitIn()).toBe(1);
    expect(surfaceOf(b).uniforms.uSkinMix.value).toBe(1);
    still.dispose();
    b.dispose();
  });

  it('leaves the look’s clouds and air as they are', () => {
    const air = (b) => {
      const m = surfaceOf(b);
      const u = m.uniforms;
      return { children: b.group.children.length, reach: b.reach, ATMO: 'ATMO' in m.defines, CLOUDS: 'CLOUDS' in m.defines, uCloud: u.uCloud.value.toArray(), uCloudCol: u.uCloudCol.value.getHex(), uAtmo: u.uAtmo.value.getHex(), uAtmoP: u.uAtmoP.value.toArray() };
    };
    for (const [row, small] of [[ROWS.forest, false], [ROWS.rock, false], [ROWS.moon, true]]) {
      const look = planetLook(row);
      const plain = buildBody(look, { r: 40, small });
      const worn = buildBody(look, { r: 40, small, orbit: { map: null } });
      expect(air(worn), row.id).toEqual(air(plain));
      if (row !== ROWS.forest) {
        expect(plain.group.children.length, row.id).toBe(1); // (no shell)
        expect(worn.reach, row.id).toBe(40);
      }
      plain.dispose();
      worn.dispose();
    }
    expect(air(buildBody(planetLook(ROWS.forest), { r: 40 })).children).toBe(2); // (the forest's shell, its own)
  });

  it('leaves a painted look’s skin alone under an orbit map', async () => {
    for (const id of ['endor', 'kamino', 'bespin']) {
      expect(LOOKS[id].skin?.color, id).toBeTruthy();
      expect(LOOKS[id].skin.rings, id).toBeUndefined();
      const load = vi.fn(() => Promise.resolve(new THREE.Texture()));
      const b = buildBody(id, { r: 40, tier: 'mid', load, orbit: { map: Promise.resolve(bakedMap()) } });
      const m = surfaceOf(b);
      expect(Object.keys(m.defines), id).toEqual(expect.arrayContaining(['SKIN', 'SKIN_SEAS', 'SKIN_NORMAL']));
      expect(m.defines.SKIN_CLOUDS, id).toBeUndefined();
      await settle();
      const near = orbitCamera(40, 1.1);
      for (let i = 0; i <= 6; i++) b.update(i / 10, near);
      expect(load, id).not.toHaveBeenCalled();
      expect(b.orbitIn(), id).toBeCloseTo(1, 6);
      expect(m.uniforms.uSkinColor.value.image.width, id).toBe(8);
      // (its air is the look's, not the painted skin's)
      expect(m.uniforms.uAtmo.value.getHex(), id).toBe(new THREE.Color(LOOKS[id].atmo.color).getHex());
      b.dispose();
    }
  });

  it('stays procedural for a map that never comes, and frees what it made', async () => {
    const plain = buildBody('hoth', { r: 40 });
    plain.update(1, orbitCamera(40, 6));
    expect(plain.orbitIn()).toBe(0);
    plain.dispose();
    const none = buildBody(planetLook(ROWS.rock), { r: 40, orbit: { map: Promise.resolve(null) } });
    const blank = surfaceOf(none).uniforms.uSkinColor.value;
    const blankNormal = surfaceOf(none).uniforms.uSkinNormal.value;
    const spare = [vi.spyOn(blank, 'dispose'), vi.spyOn(blankNormal, 'dispose')];
    await settle();
    for (let i = 0; i <= 6; i++) none.update(i / 10, orbitCamera(40, 6));
    expect(none.orbitIn()).toBe(0);
    expect(surfaceOf(none).uniforms.uSkinColor.value).toBe(blank);
    none.dispose();

    const b = buildBody(planetLook(ROWS.rock), { r: 40, orbit: { map: bakedMap() } });
    await settle();
    const u = surfaceOf(b).uniforms;
    const made = [vi.spyOn(u.uSkinColor.value, 'dispose'), vi.spyOn(u.uSkinNormal.value, 'dispose')];
    b.dispose();
    for (const d of made) expect(d).toHaveBeenCalledTimes(1);

    // a map with no relief keeps the blank normal, which isn't the body's to free
    const flat = buildBody(planetLook(ROWS.rock), { r: 40, orbit: { map: Promise.resolve(bakedMap({ relief: false })) } });
    await settle();
    expect(surfaceOf(flat).uniforms.uSkinNormal.value).toBe(blankNormal);
    flat.dispose();
    for (const d of spare) expect(d).not.toHaveBeenCalled();
  });

  it('makes nothing for a map that lands after it has gone', async () => {
    let land;
    const b = buildBody(planetLook(ROWS.forest), { r: 40, orbit: { map: new Promise((r) => (land = r)) } });
    const blank = surfaceOf(b).uniforms.uSkinColor.value;
    b.dispose();
    const before = textureCount();
    land(bakedMap());
    await settle();
    expect(textureCount()).toBe(before + 1);
    expect(surfaceOf(b).uniforms.uSkinColor.value).toBe(blank);
    b.update(1, orbitCamera(40, 6));
    b.update(2, orbitCamera(40, 6));
    expect(b.orbitIn()).toBe(0);
  });

  it('lets lava glow', () => {
    const look = planetLook(ROWS.lava);
    const hot = buildBody(look, { r: 40, orbit: { map: null, glow: true } });
    const cold = buildBody(look, { r: 40, orbit: { map: null, glow: false } });
    expect(surfaceOf(hot).fragmentShader).toContain(`* ${ORBIT_SKIN.glow.toFixed(1)}, k);`);
    expect(surfaceOf(hot).fragmentShader).not.toContain('s.emit *= 1.0 - k;');
    // (an orbit map's land is grained as fine as the pixel: bodySkin.js's SKIN_FINE)
    // (and over it the orbit shading every generated world wears, giant or not: astraOrbit.js)
    expect(surfaceOf(cold).fragmentShader).toBe(astraFragment(surfaceFrag('lava', FAMILIES.lava.slots, { skin: true, fine: true }), giantOf(look.astra)));
    expect(surfaceOf(hot).fragmentShader).toBe(astraFragment(surfaceFrag('lava', FAMILIES.lava.slots, { skin: true, fine: true, glow: ORBIT_SKIN.glow }), giantOf(look.astra)));
    hot.dispose();
    cold.dispose();
  });

  it('takes a moon', async () => {
    const b = buildBody(planetLook(ROWS.moon), { r: 3, small: true, orbit: { map: Promise.resolve(bakedMap()) } });
    expect(surfaceOf(b).defines.SKIN).toBe('');
    await settle();
    for (let i = 0; i <= 6; i++) b.update(i / 10);
    expect(b.orbitIn()).toBeCloseTo(1, 6);
    b.dispose();
  });
});

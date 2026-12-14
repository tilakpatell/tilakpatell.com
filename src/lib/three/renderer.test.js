import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { disposeTree, fitRatio, precompile, precompilePasses, watchdog } from './renderer';
import { fakeGl, fakeRenderer } from './gpuFake.fixture';

// Runs `seconds` of frames through a watchdog, each frame taking
// frameMs(ratio) at the ratio it's at then; the screen shows a frame on its
// next beat (`beat` ms apart), as a display with vsync does, or (beat 0) as
// soon as it's done.
function run({ ratio = 2, seconds = 30, beat = 1000 / 60, frameMs, hitchEvery = 0, shed }) {
  const seen = { ratio, slow: 0, steps: [] };
  const dog = watchdog({
    ratio,
    set: (r) => {
      seen.ratio = r;
      seen.steps.push(r);
    },
    onSlow: () => (seen.slow += 1),
    shed: shed ? () => shed(seen) : undefined,
  });
  let now = 1000;
  let n = 0;
  while (now < 1000 + seconds * 1000) {
    dog.watch(now);
    let work = frameMs(seen.ratio);
    if (hitchEvery && ++n % hitchEvery === 0) work += 400; // a model arriving
    now += beat ? Math.max(1, Math.ceil(work / beat)) * beat : work;
  }
  return seen;
}

describe('watchdog', () => {
  it('leaves a scene that keeps up alone', () => {
    const seen = run({ frameMs: () => 9 });
    expect(seen.steps).toEqual([]);
    expect(seen.slow).toBe(0);
  });

  it('is not fooled by the odd long frame', () => {
    const seen = run({ frameMs: () => 9, hitchEvery: 90 });
    expect(seen.steps).toEqual([]);
  });

  // fill-bound: the work goes with the pixels, so with the ratio squared
  it('trades sharpness for frame rate when the graphics chip is the limit', () => {
    const seen = run({ frameMs: (r) => 7 * r * r, beat: 0, seconds: 40 });
    expect(seen.ratio).toBeLessThan(2);
    expect(7 * seen.ratio * seen.ratio).toBeLessThan(22);
    expect(seen.slow).toBe(0);
  });

  it('asks the scene to give something back before it takes sharpness', () => {
    // (two things to give, neither enough; then nothing left, and the steps)
    const order = [];
    const seen = run({ frameMs: () => 30, seconds: 60, shed: (s) => (order.push(`shed ${s.steps.length}`), order.length <= 2) });
    expect(order.slice(0, 3)).toEqual(['shed 0', 'shed 0', 'shed 0']);
    expect(seen.steps[0]).toBe(1.75);
  });

  it('keeps the sharpness when what the scene gave back was enough', () => {
    let given = 0;
    const seen = run({ frameMs: () => (given ? 9 : 30), shed: () => (given ? false : ((given = 1), true)) });
    expect(given).toBe(1);
    expect(seen.steps).toEqual([]);
  });

  it('keeps going when one step is too small to show on the screen', () => {
    const seen = run({ frameMs: (r) => 6 * r * r, seconds: 40 });
    expect(seen.steps).toEqual([1.75, 1.5]);
    expect(seen.slow).toBe(0);
  });

  it('takes back steps that bought nothing (a screen held to 30fps)', () => {
    const seen = run({ frameMs: () => 5, beat: 1000 / 30, seconds: 40 });
    expect(seen.steps).toEqual([1.75, 1.5, 2]);
    expect(seen.ratio).toBe(2);
    expect(seen.slow).toBe(0);
  });

  it('keeps its ratio on a device that keeps its sharpness, after the scene has shed what it had', () => {
    const steps = [];
    let shed = 0;
    const dog = watchdog({ ratio: 2, set: (r) => steps.push(r), steady: true, shed: () => (shed += 1) < 3 });
    let now = 1000;
    for (let i = 0; i < 1200; i++) {
      dog.watch(now);
      now += 40;
    }
    expect(steps).toEqual([]);
    expect(shed).toBeGreaterThan(2);
  });

  it('steps from a ratio its owner set, not from the sharper one it began at', () => {
    const steps = [];
    const dog = watchdog({ ratio: 2, set: (r) => steps.push(r) });
    dog.rebase(1.5);
    let now = 1000;
    for (let i = 0; i < 600; i++) {
      dog.watch(now);
      now += 40; // slow frames, at any sharpness
    }
    expect(steps[0]).toBe(1.25);
    expect(Math.max(...steps)).toBeLessThanOrEqual(1.5);
  });

  it('at the floor and still slow, tells the scene once', () => {
    const seen = run({ ratio: 1, frameMs: (r) => 18 + 30 * r * r, beat: 0, seconds: 60 });
    expect(seen.ratio).toBe(0.75);
    expect(seen.slow).toBe(1);
  });
});

describe('fitRatio', () => {
  it('leaves an ordinary screen at the ratio asked', () => {
    expect(fitRatio(1512, 900, 1.75, { side: 8192 })).toBe(1.75);
    expect(fitRatio(2560, 1440, 2, { side: 16384 })).toBe(2);
  });

  it('keeps a very wide screen inside what the graphics chip can hold', () => {
    // a super-ultrawide at a retina ratio: 5120 × 1.75 is 8960, past an 8192 chip
    const r = fitRatio(5120, 900, 1.75, { side: 8192 });
    expect(Math.floor(5120 * r)).toBeLessThanOrEqual(8192);
    expect(r).toBeGreaterThan(1.5);
    // and a tall one the same way
    expect(Math.floor(5000 * fitRatio(800, 5000, 2, { side: 8192 }))).toBeLessThanOrEqual(8192);
  });

  it('draws no more pixels than the budget, all told', () => {
    const r = fitRatio(5120, 1440, 2, { side: 16384, pixels: 12e6 });
    expect(5120 * r * 1440 * r).toBeLessThanOrEqual(12e6 + 1);
    expect(fitRatio(1920, 1080, 1, { side: 16384, pixels: 12e6 })).toBe(1);
  });

  it('goes under one pixel per screen pixel only when it must', () => {
    expect(fitRatio(10000, 900, 1, { side: 8192 })).toBeCloseTo(0.8192, 4);
    expect(fitRatio(0, 0, 1.5, { side: 8192 })).toBe(1.5);
  });
});

describe('precompilePasses', () => {
  it("makes each pass's shader on a quad like the one the pass draws on (no normals: three's full-screen quad has none, and a shader made with them is another)", async () => {
    const r = fakeRenderer({ gl: fakeGl({ signalAfter: 1 }) });
    const seen = [];
    const compile = r.compile;
    r.compile = (root, ...rest) => {
      root.traverse((o) => o.geometry && seen.push(Object.keys(o.geometry.attributes).sort()));
      return compile(root, ...rest);
    };
    const blur = new THREE.ShaderMaterial();
    const grade = new THREE.ShaderMaterial();
    const composer = { passes: [{ enabled: true, blurs: [blur] }, { enabled: true, material: grade }], renderToScreen: true, isLastEnabledPass: (i) => i === 1, readBuffer: null };
    await precompilePasses(r, composer, new THREE.PerspectiveCamera());
    expect(r.compiled).toEqual(expect.arrayContaining([blur, grade]));
    expect(seen.length).toBeGreaterThan(0);
    for (const attrs of seen) expect(attrs).toEqual(['position', 'uv']);
  });
});

describe('precompile', () => {
  it('tells how far it has got, rising to 1, for a loading screen that says so', async () => {
    const r = fakeRenderer({ gl: fakeGl({ signalAfter: 1 }) });
    const scene = new THREE.Scene();
    for (let i = 0; i < 6; i++) scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: i })));
    const told = [];
    await precompile(r, scene, new THREE.PerspectiveCamera(), scene, undefined, { onStep: (k) => told.push(k) });
    expect(told.length).toBeGreaterThan(1);
    expect(told.at(-1)).toBe(1);
    for (let i = 1; i < told.length; i++) expect(told[i]).toBeGreaterThanOrEqual(told[i - 1]);
  });
});

describe('disposeTree', () => {
  // a mesh whose geometry, material and map count their dispose calls
  const counted = () => {
    const freed = { geometry: 0, material: 0, map: 0 };
    const map = new THREE.Texture();
    map.addEventListener('dispose', () => freed.map++);
    const material = new THREE.MeshBasicMaterial({ map });
    material.addEventListener('dispose', () => freed.material++);
    const geometry = new THREE.BoxGeometry();
    geometry.addEventListener('dispose', () => freed.geometry++);
    return { mesh: new THREE.Mesh(geometry, material), freed };
  };

  it('frees every geometry, material and texture under the root, each once', () => {
    const a = counted();
    const root = new THREE.Group();
    root.add(a.mesh, new THREE.Mesh(a.mesh.geometry, a.mesh.material));
    disposeTree(root);
    expect(a.freed).toEqual({ geometry: 1, material: 1, map: 1 });
  });

  it('with keepShared, leaves what a mesh marked shared holds (a kept cast’s), and frees the rest', () => {
    const own = counted();
    const theirs = counted();
    theirs.mesh.userData.shared = true;
    const root = new THREE.Group();
    root.add(own.mesh, theirs.mesh);
    disposeTree(root, { keepShared: true });
    expect(own.freed).toEqual({ geometry: 1, material: 1, map: 1 });
    expect(theirs.freed).toEqual({ geometry: 0, material: 0, map: 0 });
  });

  it('frees a skinned mesh’s skeleton (its bone texture), shared or not', () => {
    for (const shared of [false, true]) {
      const bone = new THREE.Bone();
      const skeleton = new THREE.Skeleton([bone]);
      skeleton.computeBoneTexture();
      let gone = 0;
      skeleton.boneTexture.addEventListener('dispose', () => gone++);
      const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
      mesh.add(bone);
      mesh.bind(skeleton);
      mesh.userData.shared = shared;
      disposeTree(mesh, { keepShared: true });
      expect(gone, `shared: ${shared}`).toBe(1);
    }
  });
});

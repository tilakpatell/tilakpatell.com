import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three/webgpu';
import { VERTS, buildChunk } from './chunk.js';
import { N, groundAt, latticeDir } from './lattice.js';
import { createGround, gridIndex } from './mesh.js';
import { runJob } from './jobs.js';
import { testWorld } from './fixtures/world.js';

const W = testWorld(5e3, 400, 0.03);

// a worker done in place: the same job, answered on the next turn
function fakeWorker() {
  const w = { onmessage: null, posted: [] };
  w.postMessage = (msg) => {
    w.posted.push(msg);
    if (msg.type === 'build') queueMicrotask(() => w.onmessage({ data: runJob(W, msg).message }));
  };
  w.terminate = () => {};
  return w;
}

describe('the ground drawn', () => {
  it('cuts each cell as the lattice does, wound outward', () => {
    const ix = gridIndex();
    expect(ix.length).toBe(N * N * 6);
    expect([...ix.slice(0, 6)]).toEqual([0, 1, VERTS + 1, 0, VERTS + 1, VERTS]);
    // the first triangle's normal points out of the planet, as the chunk's own normal does
    const c = buildChunk(W, 4, 3, 2, 5);
    const p = (v) => [0, 1, 2].map((a) => c.position[v * 3 + a]);
    const [a, b, d] = [p(ix[0]), p(ix[1]), p(ix[2])];
    const u = b.map((x, k) => x - a[k]), w = d.map((x, k) => x - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    expect(n[0] * c.normal[0] + n[1] * c.normal[1] + n[2] * c.normal[2]).toBeGreaterThan(0);
  });

  it('morphs in the node material, and hands the lanes its nodes (the ground layers\' surface, the air)', () => {
    let got = null;
    const ground = createGround({ world: W, profile: {}, elevate: [], makeWorker: fakeWorker, workers: 1, extend: (material, nodes) => { got = { material, nodes }; } });
    expect(got.material).toBe(ground.material);
    expect(ground.material.positionNode).toBe(got.nodes.position);
    expect(ground.material.normalNode).toBeTruthy();
    for (const k of ['morph', 'position', 'tilePosition', 'up', 'normal']) expect(got.nodes[k]).toBeTruthy();
    ground.dispose();
  });

  it('comes down to the eye\'s own ground, each chunk placed at its centre less the eye', async () => {
    const workers = [];
    const ground = createGround({ world: W, profile: {}, elevate: [], makeWorker: () => { const w = fakeWorker(); workers.push(w); return w; }, workers: 2, maxInFlight: 24, uploads: 64 });
    expect(workers.every((w) => w.posted[0].type === 'world')).toBe(true);
    const dir = latticeDir(4, 2, 50, 70), eye = dir.map((v) => v * (W.R + groundAt(W, dir) + 2));
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1e7);
    camera.up.set(...dir);
    camera.lookAt(...dir.map((v) => -v));
    for (let f = 0; f < 60; f++) {
      ground.update({ eye, camera, heightPx: 1080 });
      await new Promise((r) => setTimeout(r, 0));
    }
    const s = ground.stats();
    expect(s.drawn).toBeGreaterThan(0);
    const shown = ground.group.children.filter((m) => m.visible);
    expect(shown.length).toBe(s.drawn);
    expect(Math.max(...shown.map((m) => m.userData.chunk.level))).toBe(10);
    for (const m of shown) {
      const c = m.userData.chunk;
      expect(m.position.x).toBe(c.centre[0] - eye[0]);
      // what the node material reads from each mesh as it is drawn: its level's range and its tile origin
      expect(m.userData.range).toBeGreaterThan(0);
      expect(m.userData.tileOrigin.x).toBe(c.tileOrigin[0]);
    }
    expect(ground.groundAt(dir)).toBe(groundAt(W, dir));
    ground.dispose();
  });
});

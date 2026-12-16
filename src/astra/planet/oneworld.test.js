import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { describe, expect, it } from 'vitest';
import { buildChunk } from './chunk.js';
import { testWorld } from './fixtures/world.js';

// One world per seed, for the new engine from its first slice (docs/decisions/2026-12-16-one-world-per-seed.md;
// the orchestrator's ask on #3001). Its own tests hold the rest: a chunk is the same whatever was made before it,
// it morphs onto its parent with no crack and no pop, and the canonical ground stands on its lattice.

// What decides the ground (where the lattice is, and the chunk's heights) takes no transcendental function
// from Math: Chromium 158 and Node 22 give different last bits for 11 of the 12 the old ground calls, so two
// players' worlds would differ. + − × ÷, √, whole powers and the engine's own polynomials only. Where a vertex
// is drawn this frame (the morph, the view's selection: select.js, origin.js, drawnVertex) may use Math: it
// decides nothing that is kept or shared.
const CONTENT = ['cubeface.js', 'lattice.js', 'chunk.js'];
const FORBIDDEN = /Math\.(sin|cos|tan|atan2?|asin|acos|exp|expm1|log(?:2|10|1p)?|pow|cbrt|sinh|cosh|tanh|hypot|random)\b|Date\.now|performance\.now/;
// `**` only as 2 to a whole power or anything to a whole literal: both exact in every engine
const POWER = /\*\*/, EXACT_POWER = /(?:^|[^\w.])2\s*\*\*\s*[\w(]|\*\*\s*\d+(?![\d.])/;
// (the morph's distance, in drawnVertex: a frame's drawing, not the ground)
const DRAWING_LINE = /morphK\(Math\.hypot\(/;

describe('one world per seed, in the new engine', () => {
  it('decides the ground with exact arithmetic alone, the same bits in every engine', () => {
    const found = [];
    for (const file of CONTENT) {
      readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, '');
        if ((FORBIDDEN.test(code) || (POWER.test(code) && !EXACT_POWER.test(code))) && !DRAWING_LINE.test(code)) found.push(`${file}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(found, 'the ground takes a function whose last bit differs between engines').toEqual([]);
  });

  it('makes a chunk in a worker byte for byte as on the main thread', async () => {
    const chunkUrl = new URL('./chunk.js', import.meta.url).href, worldUrl = new URL('./fixtures/world.js', import.meta.url).href;
    const nodes = [[2, 5, 9, 17], [0, 3, 1, 1], [4, 7, 100, 3]];
    const bytes = (c) => [c.position, c.target, c.normal, c.targetNormal].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'));
    const W = testWorld(6000e3);
    const here = nodes.map(([f, L, i, j]) => bytes(buildChunk(W, f, L, i, j)));
    const there = await new Promise((resolve, reject) => {
      const w = new Worker(`
        const { parentPort, workerData } = require('node:worker_threads');
        Promise.all([import(workerData.chunkUrl), import(workerData.worldUrl)]).then(([{ buildChunk }, { testWorld }]) => {
          const W = testWorld(6000e3);
          const b = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
          parentPort.postMessage(workerData.nodes.map(([f, L, i, j]) => { const c = buildChunk(W, f, L, i, j); return [c.position, c.target, c.normal, c.targetNormal].map(b); }));
        });`, { eval: true, workerData: { chunkUrl, worldUrl, nodes } });
      w.once('message', (m) => { resolve(m); w.terminate(); });
      w.once('error', reject);
    });
    expect(there).toEqual(here);
  }, 60_000);
});

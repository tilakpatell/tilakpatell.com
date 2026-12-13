// FastNoiseLite as the site has it (the npm package, JavaScript) against the
// same library's own Rust port (fnl/, the fastnoise-lite crate at the npm
// package's version, built by build.sh), on the two 3D noises the planet
// flight's terrain spends most on: a point a call, as the site's closures ask,
// and a buffer a call, as a port of the whole leaf loop would.
//
//   sh docs/superpowers/evidence/rust-for-speed/tools/build.sh
//   node docs/superpowers/evidence/rust-for-speed/tools/bench-fnl.mjs
import { readFileSync } from 'node:fs';
import FastNoiseLite from 'fastnoise-lite';
import { WASM, median } from './vite.mjs';

const N = 65536;
const pts = new Float64Array(3 * N);
for (let i = 0; i < N; i++) {
  pts[3 * i] = Math.sin(i * 0.37) * 3000;
  pts[3 * i + 1] = Math.cos(i * 0.11) * 3000;
  pts[3 * i + 2] = (i % 977) * 3.1;
}
const builds = {};
for (const b of ['scalar', 'simd']) builds[b] = (await WebAssembly.instantiate(readFileSync(`${WASM}/fnl-${b}.wasm`))).instance.exports;

for (const [name, kind, type] of [['OpenSimplex2', 0, FastNoiseLite.NoiseType.OpenSimplex2], ['Cellular', 1, FastNoiseLite.NoiseType.Cellular]]) {
  const js = new FastNoiseLite(1337);
  js.SetNoiseType(type);
  js.SetFrequency(0.004);
  js.SetFractalType(FastNoiseLite.FractalType.FBm);
  js.SetFractalOctaves(4);
  const ways = {
    js: () => {
      let s = 0;
      for (let i = 0; i < N; i++) s += js.GetNoise(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]);
      return s;
    },
  };
  let off = 0;
  for (const [b, e] of Object.entries(builds)) {
    e.setup(1337, kind, 0.004, 4);
    const buf = new Float64Array(e.memory.buffer, e.buf_ptr(), 3 * N);
    const out = new Float64Array(e.memory.buffer, e.out_ptr(), N);
    ways[`rust ${b}, a point a call`] = () => {
      let s = 0;
      for (let i = 0; i < N; i++) s += e.get3(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]);
      return s;
    };
    ways[`rust ${b}, a buffer a call`] = () => {
      buf.set(pts);
      e.fill3(N);
      let s = 0;
      for (let i = 0; i < N; i++) s += out[i];
      return s;
    };
    for (let i = 0; i < 2000; i++) off = Math.max(off, Math.abs(e.get3(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]) - js.GetNoise(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2])));
  }
  for (const f of Object.values(ways)) for (let i = 0; i < 3; i++) f();
  const times = Object.fromEntries(Object.keys(ways).map((k) => [k, []]));
  for (let r = 0; r < 9; r++)
    for (const [k, f] of Object.entries(ways)) {
      const t0 = performance.now();
      f();
      times[k].push(performance.now() - t0);
    }
  const base = median(times.js);
  console.log(`${name}, 3D, fBm of 4 octaves: the Rust's answer off the JavaScript's by up to ${off.toExponential(1)}`);
  for (const [k, t] of Object.entries(times)) console.log(`  ${k.padEnd(26)} ${((1e6 * median(t)) / N).toFixed(0).padStart(4)} ns a point  ${(base / median(t)).toFixed(2)}×`);
}

// Minecraft's light fill (src/components/minecraft/rules/light.js's
// lightRegion) against the same fill in Rust (mclight/, built by build.sh)
// and a tuned copy in JavaScript (light-tuned.mjs), over six real 3 × 3s of
// generated chunks: every byte of the output checked the same, then timed in
// interleaved rounds. The Rust's time counts the copies in and out.
//
//   sh docs/superpowers/evidence/rust-for-speed/tools/build.sh
//   node docs/superpowers/evidence/rust-for-speed/tools/bench-light.mjs
import { readFileSync } from 'node:fs';
import { WASM, median, siteModules } from './vite.mjs';

const [light, chunk, worldgen, tuned] = await siteModules([
  '/src/components/minecraft/rules/light.js',
  '/src/components/minecraft/rules/chunk.js',
  '/src/components/minecraft/rules/worldgen.js',
  '/docs/superpowers/evidence/rust-for-speed/tools/light-tuned.mjs',
]);
const gen = worldgen.makeGenerator(1234);
const made = (cx, cz) => {
  const c = chunk.makeChunk(cx, cz);
  gen.generate(c);
  return c;
};
// the 3 × 3 in the Rust's order (row by row, north-west first); null is the centre
const ORDER = [['nxnz', -1, -1], ['nz', 0, -1], ['pxnz', 1, -1], ['nx', -1, 0], [null, 0, 0], ['px', 1, 0], ['nxpz', -1, 1], ['pz', 0, 1], ['pxpz', 1, 1]];
const cases = [[0, 0], [3, -2], [7, 5], [-4, 9], [12, -11], [20, 20]].map(([cx, cz]) => {
  const around = {};
  let centre;
  for (const [side, dx, dz] of ORDER) {
    const c = made(cx + dx, cz + dz);
    if (side) around[side] = c;
    else centre = c;
  }
  return { centre, around };
});

async function rust(file) {
  const { instance } = await WebAssembly.instantiate(readFileSync(`${WASM}/${file}`));
  const e = instance.exports;
  const heap = () => new Uint8Array(e.memory.buffer);
  heap().set(light.OPACITY, e.opacity_ptr());
  heap().set(light.EMIT, e.emit_ptr());
  return (centre, around) => {
    const m = heap();
    let present = 0;
    ORDER.forEach(([side], g) => {
      const c = side ? around[side] : centre;
      if (c) {
        m.set(c.ids, e.ids_ptr() + g * 65536);
        present |= 1 << g;
      }
    });
    e.light(present);
    const out = e.out_ptr();
    const r = { centre: m.slice(out + 4 * 65536, out + 5 * 65536), around: {} };
    ORDER.forEach(([side], g) => {
      if (side) r.around[side] = m.slice(out + g * 65536, out + (g + 1) * 65536);
    });
    return r;
  };
}

const ways = { js: light.lightRegion, 'js tuned': tuned.lightRegionTuned, 'rust (plain)': await rust('mclight-scalar.wasm'), 'rust (simd)': await rust('mclight-simd.wasm') };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
for (const [name, f] of Object.entries(ways))
  for (const { centre, around } of cases) {
    const want = light.lightRegion(centre, around);
    const got = f(centre, around);
    if (!same(want.centre, got.centre) || !Object.keys(want.around).every((s) => same(want.around[s], got.around[s]))) throw new Error(`${name}: not the same light`);
  }
for (const f of Object.values(ways)) for (let i = 0; i < 20; i++) for (const c of cases) f(c.centre, c.around);
const times = Object.fromEntries(Object.keys(ways).map((k) => [k, []]));
for (let round = 0; round < 15; round++)
  for (const [name, f] of Object.entries(ways)) {
    const t0 = performance.now();
    for (const c of cases) f(c.centre, c.around);
    times[name].push((performance.now() - t0) / cases.length);
  }
const base = median(times.js);
console.log('every way gives the same light, byte for byte');
for (const [name, t] of Object.entries(times)) console.log(`  ${name.padEnd(13)} ${median(t).toFixed(2)} ms a chunk  ${(base / median(t)).toFixed(2)}×`);

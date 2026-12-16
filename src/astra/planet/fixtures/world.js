// A world for the engine's tests: hills and stones from sines on the sphere,
// ten octaves from `top` metres down by halves, each faded out where the
// footprint is too coarse to hold it (as Astra's heights are), so a level's
// heights differ from its parent's and the morph has work to do. Cheap, so a
// test can build hundreds of chunks.
//
//   testWorld(R, top = 2000, amp = 0.08) → { R, heightFn, hmin, hmax }

export function testWorld(R, top = 2000, amp = 0.08) {
  const octaves = [];
  let a = 1;
  for (let k = 0; k < 10; k++) {
    const wave = top / 2 ** k;
    // fixed directions, from a golden-angle spiral, so it is the same world every run
    const z = 1 - (2 * k + 1) / 10, rr = Math.sqrt(1 - z * z), phi = k * 2.399963229728653;
    octaves.push({ wave, amp: amp * wave * a, d: [rr * Math.cos(phi), z, rr * Math.sin(phi)], e: [-Math.sin(phi), 0, Math.cos(phi)] });
    a *= 0.9;
  }
  const hmax = octaves.reduce((s, o) => s + o.amp * 2, 0);
  const heightFn = (dir, footprint) => {
    let h = 0;
    for (const o of octaves) {
      const w = Math.min(1, Math.max(0, o.wave / (4 * footprint) - 1));
      if (!w) continue;
      const u = (R * (dir[0] * o.d[0] + dir[1] * o.d[1] + dir[2] * o.d[2])) / o.wave;
      const v = (R * (dir[0] * o.e[0] + dir[1] * o.e[1] + dir[2] * o.e[2])) / o.wave;
      h += w * o.amp * (Math.sin(u * 6.283185307179586) + Math.sin(v * 6.283185307179586 + 1.3));
    }
    return h;
  };
  return { R, heightFn, hmin: -hmax, hmax };
}

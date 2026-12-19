// The sums scripts/station-bake.mjs packs a baked room with. Pure, tested beside it.
//
//   atlasSide(area, texel, most) → a room's atlas side: the power of two that gives its still surfaces `texel`
//     metres a texel with a packing of about two thirds, from 256 to `most`
//   dilate(rgba, side, passes) → texels the bake left empty (alpha 0) take the mean of their filled neighbours,
//     `passes` times over, so a texture read at an island's edge, or at a smaller mip, never reads black

export function atlasSide(area, texel = 0.06, most = 2048) {
  const want = Math.sqrt(area / 0.66) / texel;
  let s = 256;
  while (s < want && s < most) s *= 2;
  return s;
}

export function dilate(px, side, passes = 4) {
  const filled = new Uint8Array(side * side);
  for (let i = 0; i < side * side; i++) filled[i] = px[i * 4 + 3] > 0 ? 1 : 0;
  for (let p = 0; p < passes; p++) {
    const add = [];
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const i = y * side + x;
        if (filled[i]) continue;
        let n = 0;
        const s = [0, 0, 0];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= side || yy >= side) continue;
            const j = yy * side + xx;
            if (!filled[j]) continue;
            n++;
            for (let k = 0; k < 3; k++) s[k] += px[j * 4 + k];
          }
        if (n) add.push([i, s[0] / n, s[1] / n, s[2] / n]);
      }
    if (!add.length) break;
    for (const [i, r, g, b] of add) {
      px[i * 4] = r;
      px[i * 4 + 1] = g;
      px[i * 4 + 2] = b;
      px[i * 4 + 3] = 1;
      filled[i] = 1;
    }
  }
  return px;
}

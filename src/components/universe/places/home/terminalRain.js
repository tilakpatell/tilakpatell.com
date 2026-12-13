// The Terminal’s rain of code, the rule of it (pure): a column a cell wide falls down a surface of rows, each
// column its own speed, length and start, seeded so a visit is the same twice; its head white-hot, its trail
// dimming behind it; its glyphs drawn from the station’s own sheet, changing now and then as they fall. The
// shader (home/terminalRainMat.js) runs the same rule on the chip, a cell a fragment; the shell’s sheet
// (home/terminalSheets.jsx) runs it here, on a canvas behind its words.
//
//   GLYPHS: the sheet, the site’s own characters (hex, the shell’s signs) and half-width kana
//   RAIN: { speed: [min, max] rows a unit of flow, len: [min, max] rows of trail, gap: rows between one pass and
//     the next, flick: how often a glyph changes, a unit of flow }
//   hash(n) → 0 … 1, the same for the same n (the shader’s own: fract(sin(n · 12.9898) · 43758.5453))
//   columnOf(i) → { speed, len, start }   column i’s stream
//   trail(d, len) → 0 … 1   the light d rows behind the head: 1 at it, (1 − d / len)² down the trail, nothing
//     past it or ahead of it (proofs/Proofs/HomeTerminal.lean)
//   cellAt(i, row, flow, rows) → { b, head, glyph }   column i’s row at a flow (the time, scaled by how fast the
//     core runs): its light, whether the head is on it, which glyph

export const GLYPHS = Object.freeze([...'0123456789ABCDEF$~/|<>=+*:{}[]#ｱｳｴｵｶｷｹｺｻｼｽｾﾀﾂﾃﾅﾆﾇﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ']);
export const RAIN = Object.freeze({ speed: Object.freeze([6, 15]), len: Object.freeze([7, 22]), gap: 10, flick: 3 });

export const hash = (n) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

export function columnOf(i) {
  return {
    speed: RAIN.speed[0] + (RAIN.speed[1] - RAIN.speed[0]) * hash(i + 0.5),
    len: RAIN.len[0] + (RAIN.len[1] - RAIN.len[0]) * hash(i + 7.1),
    start: hash(i + 3.3),
  };
}

export function trail(d, len) {
  if (!(d >= 0) || !(d <= len) || len <= 0) return 0;
  const k = 1 - d / len;
  return k * k;
}

export function cellAt(i, row, flow, rows) {
  const { speed, len, start } = columnOf(i);
  const span = rows + len + RAIN.gap;
  // (the head’s row: from above the top, down past the foot, and round again)
  const head = ((((flow * speed + start * span) % span) + span) % span) - len;
  const d = head - row;
  const b = trail(d, len);
  // (the tick comes round every 64, as on the chip, where a sine of a big number loses its digits)
  const tick = Math.floor(flow * RAIN.flick + hash(i * 13.7 + row * 3.1) * 8) % 64;
  const glyph = Math.floor(hash(i * 31.7 + row * 7.3 + tick * 1.618) * GLYPHS.length) % GLYPHS.length;
  return { b, head: b > 0 && d < 1, glyph };
}

// A line of flowing Elvish-style letters on a 2D canvas, in the manner of the
// Tengwar (not a transcription): a letter is a stem, above or below the line,
// with one or two bows; vowels are marks over it; hairline flicks join them.
// The same text always writes the same way. White on whatever is there.
//
//   drawTengwar(ctx, text, { x, y, width, height, seed }) → the letters drawn

import { rng } from '../../../../lib/texture';

const VOWEL = /[aeiouyáéíóúû]/i;

export function drawTengwar(ctx, text, { x = 0, y = 0, width, height, seed = 5 }) {
  const words = text.split(/\s+/).filter(Boolean);
  // (a vowel rides on the letter before it, as a mark)
  const letters = words.map((w) => [...w].filter((c) => !VOWEL.test(c) && /\p{L}/u.test(c)).length || (/\p{L}/u.test(w) ? 1 : 0));
  const units = letters.reduce((t, n) => t + Math.max(n, 0.5) + 0.9, 0);
  const step = width / Math.max(1, units);
  const s = height; // the line's height: stems reach half of it either way of the body
  const body = s * 0.22;
  const rand = rng(seed);
  const pen = (w) => {
    ctx.lineWidth = Math.max(0.8, s * w);
  };
  const path = (fn) => {
    ctx.beginPath();
    fn();
    ctx.stroke();
  };
  ctx.save();
  ctx.translate(x, y + height / 2);
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let at = step * 0.4;
  let drawn = 0;
  for (let w = 0; w < words.length; w++) {
    if (!letters[w]) {
      // a stop: a lozenge of four dots
      for (const [dx, dy] of [[0, -body * 0.7], [0, body * 0.7], [-body * 0.45, 0], [body * 0.45, 0]])
        path(() => ctx.arc(at + dx, dy, s * 0.028, 0, Math.PI * 2));
    }
    for (let i = 0; i < letters[w]; i++) {
      const l = at;
      const wide = step * 0.82;
      const kind = rand();
      // the telco: a stem rising, falling, or short, its foot flicked
      const top = kind < 0.3 ? -s * 0.46 : -body;
      const foot = kind > 0.55 ? s * 0.46 : body;
      pen(0.075);
      path(() => {
        ctx.moveTo(l + wide * 0.16, top);
        ctx.bezierCurveTo(l + wide * 0.04, top * 0.3, l + wide * 0.2, foot * 0.6, l + wide * 0.06, foot);
      });
      pen(0.024);
      path(() => {
        ctx.moveTo(l + wide * 0.06, foot);
        ctx.quadraticCurveTo(l - wide * 0.12, foot + s * 0.04, l - wide * 0.16, foot - s * 0.07);
      });
      // the lúvar: one bow or two, open or closed under
      const bows = rand() < 0.45 ? 2 : 1;
      const shut = rand() < 0.5;
      for (let b = 0; b < bows; b++) {
        const from = l + wide * (0.12 + (0.72 / bows) * b);
        const to = from + (wide * 0.72) / bows;
        pen(0.06);
        path(() => {
          ctx.moveTo(from, -body * 0.55);
          ctx.bezierCurveTo(from + (to - from) * 0.5, -body * 1.35, to + (to - from) * 0.22, -body * 0.4, to - (to - from) * 0.08, body * 0.75);
          if (shut) ctx.quadraticCurveTo(from + (to - from) * 0.55, body * 1.3, from, body * 0.8);
        });
      }
      // the tehta: dots, an accent, or a curl
      const mark = rand();
      const mx = l + wide * 0.55;
      const my = -s * 0.36;
      pen(0.035);
      if (mark < 0.28)
        for (const d of [-1, 0, 1]) path(() => ctx.arc(mx + d * s * 0.08, my - (d ? 0 : s * 0.07), s * 0.018, 0, Math.PI * 2));
      else if (mark < 0.55)
        path(() => {
          ctx.moveTo(mx - s * 0.06, my + s * 0.04);
          ctx.quadraticCurveTo(mx + s * 0.01, my - s * 0.02, mx + s * 0.11, my - s * 0.09);
        });
      else if (mark < 0.75)
        path(() => {
          ctx.moveTo(mx - s * 0.1, my);
          ctx.bezierCurveTo(mx - s * 0.02, my - s * 0.12, mx + s * 0.12, my - s * 0.04, mx + s * 0.02, my + s * 0.02);
        });
      drawn += 1;
      at += step;
    }
    // the word's last flick, sweeping under into the next
    pen(0.018);
    path(() => {
      ctx.moveTo(at - step * 0.2, body * 0.9);
      ctx.bezierCurveTo(at + step * 0.2, body * 1.7, at + step * 0.5, body * 0.6, at + step * 0.75, body * 0.2);
    });
    at += step * (Math.max(letters[w], 0.5) - letters[w] + 0.9);
  }
  ctx.restore();
  return drawn;
}

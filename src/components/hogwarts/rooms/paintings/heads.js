// A sitter’s head, painted (./brush.js’s strokes): the face shaded by
// strokes laid round its form, lit from the upper left; the sockets, the
// eyes (open, looking where they are told, or shut in sleep), the brows,
// the nose’s lit bridge and shadowed side, the mouth, the cheek’s warmth,
// the years in lines; the hair behind and over, a beard, a hat. Invented
// sitters only: every face is put together from the seed, no one’s likeness.
//
//   SKINS: { name: [lit, mid, shade] }
//   head(g, rnd, { cx, cy, r, skin, hair, style, beard, hat, hatColour, turn, look, asleep, age, sex, lips, eyes })
//     r is half the face’s width; the crown is 1.3 r above cy, the chin 1.25 r below
//   hairBack(g, rnd, spec): what of the hair falls behind the head and the shoulders (painted before them)

import { blob, css, dab, ellipse, glaze, lay, lift, mix, rgb, shadeEgg } from './brush';

export const SKINS = {
  fair: ['#f4d8c0', '#dcae90', '#7c4c3a'],
  rosy: ['#f6d0b4', '#dc9f86', '#84463a'],
  olive: ['#e8c296', '#c39468', '#5e3c26'],
  brown: ['#cf9a6e', '#9e6844', '#4a2a18'],
  dark: ['#a8785a', '#6e432c', '#2e1a10'],
  pale: ['#f2e0d2', '#d4b6a2', '#7a5a4e'],
};

// the face’s outline: an egg, the jaw narrower for some, the far side a little drawn in by the turn
function outline(cx, cy, r, { turn = 0, jaw = 0.8 } = {}) {
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    let x = Math.sin(a);
    const y = -Math.cos(a) * 1.3;
    if (y > 0) x *= 1 - (1 - jaw) * Math.pow(y / 1.3, 1.6) - 0.18 * Math.pow(y / 1.3, 3);
    if (x * turn > 0) x *= 1 - Math.abs(turn) * 0.35;
    pts.push([cx + x * r + turn * r * 0.12, cy + y * r * (y > 0 ? 0.96 : 1)]);
  }
  return (g) => {
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
}

function eye(g, rnd, { x, y, w, h, iris, skin, look, asleep, lid }) {
  const [, mid, shade] = skin;
  // the socket and the lid above it
  glaze(g, x, y - h * 0.6, w * 0.95, h * 2.6, shade, 0.32);
  glaze(g, x, y - h * 1.4, w * 0.7, h * 0.9, lift(mid, 0.82), 0.4);
  const almond = () => {
    g.beginPath();
    g.moveTo(x - w / 2, y + h * 0.1);
    g.bezierCurveTo(x - w * 0.25, y - h * 1.05, x + w * 0.2, y - h * 1.1, x + w / 2, y - h * 0.05);
    g.bezierCurveTo(x + w * 0.2, y + h * 0.75, x - w * 0.25, y + h * 0.8, x - w / 2, y + h * 0.1);
    g.closePath();
  };
  if (asleep) {
    almond();
    g.fillStyle = css(lift(mid, 0.9));
    g.fill();
    g.strokeStyle = css(lift(shade, 0.6), 0.85);
    g.lineWidth = Math.max(1, h * 0.28);
    g.beginPath();
    g.moveTo(x - w / 2, y + h * 0.05);
    g.quadraticCurveTo(x, y + h * 0.75, x + w / 2, y);
    g.stroke();
    for (let i = 0; i < 6; i++) {
      const t = 0.2 + (i / 5) * 0.6;
      const lx = x - w / 2 + w * t;
      const ly = y + h * 0.55 * Math.sin(t * Math.PI);
      dab(g, lx, ly + h * 0.15, h * 0.5, 0.8, Math.PI / 2 + (t - 0.5) * 0.6, lift(shade, 0.5), 0.6, rnd);
    }
    return;
  }
  almond();
  const white = g.createLinearGradient(x, y - h, x, y + h);
  white.addColorStop(0, css(mix('#d6c8b4', shade, 0.45)));
  white.addColorStop(0.6, css('#e2d6c4'));
  white.addColorStop(1, css('#c8b8a2'));
  g.fillStyle = white;
  g.fill();
  g.save();
  almond();
  g.clip();
  const ix = x + look * w * 0.2;
  const ir = h * 0.95;
  ellipse(g, ix, y, ir, ir, iris);
  ellipse(g, ix, y, ir * 0.6, ir * 0.6, lift(iris, 0.6), 0.7);
  // (the iris's fibres out from the pupil and its darker rim: an eye at arm's length is not a flat disc)
  g.lineCap = 'round';
  g.strokeStyle = css(lift(iris, 1.45), 0.45);
  g.lineWidth = Math.max(0.4, ir * 0.08);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + rnd() * 0.3;
    g.beginPath();
    g.moveTo(ix + Math.cos(a) * ir * 0.5, y + Math.sin(a) * ir * 0.5);
    g.lineTo(ix + Math.cos(a) * ir * 0.9, y + Math.sin(a) * ir * 0.9);
    g.stroke();
  }
  g.strokeStyle = css(lift(iris, 0.45), 0.7);
  g.lineWidth = Math.max(0.5, ir * 0.14);
  g.beginPath();
  g.arc(ix, y, ir * 0.93, 0, Math.PI * 2);
  g.stroke();
  ellipse(g, ix, y, ir * 0.45, ir * 0.45, '#0e0806');
  // (the lid’s shadow across the top of the eye)
  glaze(g, x, y - h * 0.9, w * 0.7, h * 0.9, lift(shade, 0.5), 0.5);
  g.restore();
  ellipse(g, ix - ir * 0.35, y - ir * 0.35, ir * 0.18, ir * 0.18, '#fff8ee', 0.9);
  ellipse(g, ix + ir * 0.3, y + ir * 0.32, ir * 0.07, ir * 0.07, '#fff8ee', 0.5);
  // the upper lid’s dark line and its crease, the lower lid’s light rim
  g.lineCap = 'round';
  g.strokeStyle = css(lift(shade, 0.45), 0.9);
  g.lineWidth = Math.max(1, h * 0.32);
  g.beginPath();
  g.moveTo(x - w / 2, y + h * 0.1);
  g.bezierCurveTo(x - w * 0.25, y - h * 1.05, x + w * 0.2, y - h * 1.1, x + w / 2, y - h * 0.05);
  g.stroke();
  // the lashes: short strokes off the upper lid, longer and sweeping out toward its outer end
  g.strokeStyle = css(lift(shade, 0.3), 0.75);
  g.lineWidth = Math.max(0.4, h * 0.12);
  for (let k = 0; k < 8; k++) {
    const t = 0.15 + (k / 7) * 0.8;
    const lx = x - w / 2 + w * t;
    const ly = y - h * 0.95 * Math.sin(t * Math.PI) + h * 0.05;
    const out = (t - 0.4) * 1.4;
    const len = h * (0.45 + t * 0.35 + rnd() * 0.15);
    g.beginPath();
    g.moveTo(lx, ly);
    g.lineTo(lx + Math.sin(out) * len, ly - Math.cos(out) * len);
    g.stroke();
  }
  g.strokeStyle = css(shade, 0.35 + lid * 0.2);
  g.lineWidth = Math.max(0.8, h * 0.16);
  g.beginPath();
  g.moveTo(x - w * 0.42, y - h * 0.7);
  g.quadraticCurveTo(x, y - h * (1.9 - lid * 0.5), x + w * 0.45, y - h * 0.75);
  g.stroke();
  g.strokeStyle = css(lift(mid, 1.08), 0.5);
  g.lineWidth = Math.max(0.6, h * 0.14);
  g.beginPath();
  g.moveTo(x - w * 0.4, y + h * 0.55);
  g.quadraticCurveTo(x, y + h * 1.0, x + w * 0.42, y + h * 0.45);
  g.stroke();
}

function brow(g, rnd, { x, y, w, hair, thick, tilt }) {
  // (hairs, not a bar: more of them and finer, laid along the brow and lifting at its inner end)
  for (let i = 0; i < 28; i++) {
    const t = i / 27;
    const bx = x - w / 2 + w * t;
    const by = y - Math.sin(t * Math.PI) * w * 0.14 + tilt * (t - 0.5) * w * 0.2 + (rnd() - 0.5) * thick * 0.6;
    dab(g, bx, by, w * 0.13, thick * 0.7 * (1 - Math.abs(t - 0.35) * 0.8), (t < 0.2 ? -0.8 : -0.25) + t * 0.5, hair, 0.5, rnd);
  }
}

function hairStrokes(g, rnd, { path, box, hair, n, len, wid, ang, light = [-0.5, -0.7] }) {
  const [lit, mid, shade] = [lift(hair, 1.35), rgb(hair), lift(hair, 0.45)];
  const [x0, y0, x1, y1] = box;
  lay(g, rnd, {
    path,
    box,
    n,
    len,
    wid,
    a: 0.85,
    ang,
    colour: (x, y) => {
      const u = ((x - x0) / (x1 - x0)) * 2 - 1;
      const v = ((y - y0) / (y1 - y0)) * 2 - 1;
      const k = -(u * light[0] + v * light[1]) * 0.5 + (rnd() - 0.5) * 0.5;
      return k > 0.25 ? mix(mid, lit, Math.min(1, (k - 0.25) * 1.6)) : mix(shade, mid, Math.max(0, (k + 0.6) / 0.85));
    },
  });
}

export function hairBack(g, rnd, { cx, cy, r, hair, style, turn = 0 }) {
  if (style !== 'long' && style !== 'curls') return;
  const fall = style === 'long' ? 3.4 : 2.4;
  const w = style === 'curls' ? 1.65 : 1.35;
  const path = (p) => {
    p.moveTo(cx - r * w, cy - r * 0.2);
    p.bezierCurveTo(cx - r * w * 1.05, cy - r * 1.7, cx + r * w * 1.05, cy - r * 1.7, cx + r * w, cy - r * 0.2);
    p.bezierCurveTo(cx + r * w * 1.05, cy + r * fall * 0.6, cx + r * w * 0.8, cy + r * fall, cx + r * 0.6, cy + r * fall);
    p.lineTo(cx - r * 0.6, cy + r * fall);
    p.bezierCurveTo(cx - r * w * 0.8, cy + r * fall, cx - r * w * 1.05, cy + r * fall * 0.6, cx - r * w, cy - r * 0.2);
  };
  const box = [cx - r * w * 1.1, cy - r * 1.7, cx + r * w * 1.1, cy + r * fall];
  g.beginPath();
  path(g);
  g.fillStyle = css(lift(hair, 0.4));
  g.fill();
  if (style === 'curls') {
    g.save();
    g.beginPath();
    path(g);
    g.clip();
    for (let i = 0; i < 140; i++) {
      const x = box[0] + rnd() * (box[2] - box[0]);
      const y = box[1] + rnd() * (box[3] - box[1]);
      const cr = r * (0.12 + rnd() * 0.12);
      const k = 0.5 + (x < cx ? 0.35 : -0.1) - (y - cy) / (r * 8);
      g.strokeStyle = css(mix(lift(hair, 0.4), lift(hair, 1.3), Math.max(0, Math.min(1, k + (rnd() - 0.5) * 0.4))), 0.8);
      g.lineWidth = r * 0.05;
      g.beginPath();
      g.arc(x, y, cr, rnd() * 6, rnd() * 6 + 4);
      g.stroke();
    }
    g.restore();
    return;
  }
  hairStrokes(g, rnd, { path, box, hair, n: 260, len: r * 0.7, wid: r * 0.09, ang: (x) => Math.PI / 2 + (x - cx) / (r * 6) + turn * 0.2 });
}

function hairFront(g, rnd, { cx, cy, r, hair, style, turn, sex }) {
  if (style === 'none') return;
  const top = cy - r * 1.34;
  const line = cy - r * (style === 'bald' ? 1.25 : sex === 'f' ? 0.62 : 0.7);
  if (style === 'bald') {
    // a fringe round the sides and the back, the scalp lit
    for (const side of [-1, 1]) {
      const path = (p) => p.ellipse(cx + side * r * 0.92, cy - r * 0.35, r * 0.24, r * 0.55, side * 0.2, 0, Math.PI * 2);
      hairStrokes(g, rnd, { path, box: [cx + side * r * 0.92 - r * 0.3, cy - r * 0.95, cx + side * r * 0.92 + r * 0.3, cy + r * 0.25], hair, n: 50, len: r * 0.25, wid: r * 0.06, ang: () => Math.PI / 2 + side * 0.4 });
    }
    glaze(g, cx - r * 0.3, cy - r * 1.0, r * 0.35, r * 0.2, '#fff4e4', 0.35);
    return;
  }
  const part = cx + turn * r * 0.6 + (sex === 'f' ? 0 : -r * 0.35);
  const path = (p) => {
    p.moveTo(cx - r * 1.04, cy - r * 0.05);
    p.bezierCurveTo(cx - r * 1.12, top - r * 0.3, cx + r * 1.12, top - r * 0.3, cx + r * 1.04, cy - r * 0.05);
    p.lineTo(cx + r * 0.9, cy - r * 0.35);
    p.bezierCurveTo(cx + r * 0.6, line - r * 0.05, cx + r * 0.2, line + r * 0.05, part, line - r * 0.05);
    p.bezierCurveTo(cx - r * 0.2, line + r * 0.1, cx - r * 0.7, line, cx - r * 0.9, cy - r * 0.3);
    p.closePath();
  };
  const box = [cx - r * 1.15, top - r * 0.3, cx + r * 1.15, cy];
  const flow = (x, y) => Math.atan2(y - (top + r * 0.2), x - part) * 0.6 + (x < part ? Math.PI * 0.85 : Math.PI * 0.15);
  hairStrokes(g, rnd, { path, box, hair, n: 360, len: r * 0.5, wid: r * 0.07, ang: flow });
  // fine strands over the masses, a lit one here and a dark one there, so the hair is hair at arm's length
  g.save();
  g.beginPath();
  path(g);
  g.clip();
  g.lineCap = 'round';
  g.lineWidth = Math.max(0.5, r * 0.014);
  for (let i = 0; i < 70; i++) {
    const x = box[0] + rnd() * (box[2] - box[0]);
    const y = box[1] + rnd() * (box[3] - box[1]);
    const a = flow(x, y);
    const l = r * (0.25 + rnd() * 0.3);
    g.strokeStyle = css(i % 3 ? lift(hair, 1.5) : lift(hair, 0.4), 0.45);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * r * 0.05, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.restore();
  // a sheen where the light falls on the crown
  glaze(g, cx - r * 0.35, top + r * 0.45, r * 0.45, r * 0.16, lift(hair, 1.6), 0.35, -0.3);
  if (style === 'bun') {
    const bx = cx + r * 0.1;
    const by = top + r * 0.05;
    ellipse(g, bx, by, r * 0.5, r * 0.36, lift(hair, 0.6));
    hairStrokes(g, rnd, { path: (p) => p.ellipse(bx, by, r * 0.5, r * 0.36, 0, 0, Math.PI * 2), box: [bx - r * 0.5, by - r * 0.36, bx + r * 0.5, by + r * 0.36], hair, n: 80, len: r * 0.3, wid: r * 0.05, ang: (x, y) => Math.atan2(y - by, x - bx) + Math.PI / 2 });
  }
}

function beardOf(g, rnd, { cx, cy, r, hair, beard, turn }) {
  if (!beard || beard === 'none') return;
  const fx = cx + turn * r * 0.5;
  if (beard === 'moustache' || beard === 'full' || beard === 'goatee') {
    for (const side of [-1, 1])
      for (let i = 0; i < 14; i++) {
        const t = i / 13;
        dab(g, fx + side * r * (0.04 + t * 0.32), cy + r * (0.7 + t * 0.12), r * 0.16, r * 0.045, Math.PI / 2 - side * (1.1 - t * 0.5), lift(hair, 0.7 + rnd() * 0.5), 0.7, rnd);
      }
  }
  if (beard === 'full') {
    const path = (p) => {
      p.moveTo(cx - r * 0.98, cy + r * 0.1);
      p.bezierCurveTo(cx - r * 0.9, cy + r * 1.4, cx - r * 0.4, cy + r * 2.0, fx, cy + r * 2.1);
      p.bezierCurveTo(cx + r * 0.4, cy + r * 2.0, cx + r * 0.9, cy + r * 1.4, cx + r * 0.98, cy + r * 0.1);
      p.lineTo(cx + r * 0.7, cy + r * 0.45);
      p.quadraticCurveTo(fx, cy + r * 0.8, cx - r * 0.7, cy + r * 0.45);
      p.closePath();
    };
    hairStrokes(g, rnd, { path, box: [cx - r, cy, cx + r, cy + r * 2.1], hair, n: 320, len: r * 0.35, wid: r * 0.06, ang: (x) => Math.PI / 2 + (x - fx) / (r * 3) });
    // (the mouth left showing through it)
    ellipse(g, fx, cy + r * 0.9, r * 0.17, r * 0.05, lift(hair, 0.3), 0.7);
  }
  if (beard === 'goatee') {
    const path = (p) => p.ellipse(fx, cy + r * 1.18, r * 0.24, r * 0.32, 0, 0, Math.PI * 2);
    hairStrokes(g, rnd, { path, box: [fx - r * 0.25, cy + r * 0.85, fx + r * 0.25, cy + r * 1.5], hair, n: 70, len: r * 0.25, wid: r * 0.05, ang: () => Math.PI / 2 });
  }
  if (beard === 'stubble') glaze(g, fx, cy + r * 0.95, r * 0.75, r * 0.4, lift(hair, 0.6), 0.25);
}

function hatOf(g, rnd, { cx, cy, r, hat, colour }) {
  if (!hat || hat === 'none') return;
  const c = colour ?? '#2a1e2a';
  const top = cy - r * 1.3;
  const velvet = (path, box, n = 260) =>
    lay(g, rnd, { path, box, n, len: r * 0.35, wid: r * 0.1, a: 0.9, ang: () => 0.3, colour: shadeEgg((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, (box[2] - box[0]) / 2, (box[3] - box[1]) / 2, [lift(c, 1.5), c, lift(c, 0.35)]) });
  if (hat === 'cap') {
    const path = (p) => p.ellipse(cx + r * 0.15, top + r * 0.15, r * 1.25, r * 0.55, -0.12, Math.PI * 0.95, Math.PI * 2.05);
    g.beginPath();
    path(g);
    g.fillStyle = css(c);
    g.fill();
    velvet(path, [cx - r * 1.1, top - r * 0.45, cx + r * 1.4, top + r * 0.3]);
  } else if (hat === 'tall') {
    // a tall soft hat, its tip sagging over to one side
    const path = (p) => {
      p.moveTo(cx - r * 1.2, top + r * 0.35);
      p.quadraticCurveTo(cx - r * 0.5, top - r * 1.2, cx + r * 0.2, top - r * 2.4);
      p.quadraticCurveTo(cx + r * 1.1, top - r * 2.6, cx + r * 1.4, top - r * 1.7);
      p.quadraticCurveTo(cx + r * 0.6, top - r * 1.8, cx + r * 0.7, top - r * 0.6);
      p.quadraticCurveTo(cx + r * 1.0, top + r * 0.1, cx + r * 1.25, top + r * 0.35);
      p.closePath();
    };
    g.beginPath();
    path(g);
    g.fillStyle = css(c);
    g.fill();
    velvet(path, [cx - r * 1.2, top - r * 2.6, cx + r * 1.4, top + r * 0.4], 380);
    const brim = (p) => p.ellipse(cx, top + r * 0.32, r * 1.55, r * 0.28, 0, 0, Math.PI * 2);
    g.beginPath();
    brim(g);
    g.fillStyle = css(lift(c, 0.7));
    g.fill();
    velvet(brim, [cx - r * 1.55, top + r * 0.04, cx + r * 1.55, top + r * 0.6], 120);
  } else if (hat === 'brim') {
    const crown = (p) => p.rect(cx - r * 0.85, top - r * 0.9, r * 1.7, r * 1.1);
    g.fillStyle = css(c);
    g.beginPath();
    crown(g);
    g.fill();
    velvet(crown, [cx - r * 0.85, top - r * 0.9, cx + r * 0.85, top + r * 0.2]);
    const brim = (p) => p.ellipse(cx, top + r * 0.22, r * 1.9, r * 0.3, 0.04, 0, Math.PI * 2);
    g.beginPath();
    brim(g);
    g.fillStyle = css(lift(c, 0.8));
    g.fill();
    velvet(brim, [cx - r * 1.9, top - r * 0.08, cx + r * 1.9, top + r * 0.52], 140);
  } else if (hat === 'coif') {
    // a linen cap close round the face, its edge turned back
    const path = (p) => {
      p.moveTo(cx - r * 1.15, cy + r * 0.5);
      p.bezierCurveTo(cx - r * 1.3, top - r * 0.6, cx + r * 1.3, top - r * 0.6, cx + r * 1.15, cy + r * 0.5);
      p.lineTo(cx + r * 0.95, cy + r * 0.3);
      p.bezierCurveTo(cx + r * 1.0, top + r * 0.2, cx - r * 1.0, top + r * 0.2, cx - r * 0.95, cy + r * 0.3);
      p.closePath();
    };
    g.beginPath();
    path(g);
    g.fillStyle = css('#d8d0c0');
    g.fill();
    lay(g, rnd, { path, box: [cx - r * 1.3, top - r * 0.6, cx + r * 1.3, cy + r * 0.5], n: 220, len: r * 0.3, wid: r * 0.08, a: 0.8, ang: (x, y) => Math.atan2(y - cy, x - cx) + Math.PI / 2, colour: shadeEgg(cx, cy - r * 0.5, r * 1.3, r * 1.3, ['#fbf6ea', '#d4cab6', '#7a7060']) });
  } else if (hat === 'turban') {
    const path = (p) => p.ellipse(cx, top + r * 0.05, r * 1.25, r * 0.75, 0, 0, Math.PI * 2);
    g.beginPath();
    path(g);
    g.fillStyle = css(c);
    g.fill();
    lay(g, rnd, { path, box: [cx - r * 1.25, top - r * 0.7, cx + r * 1.25, top + r * 0.8], n: 300, len: r * 0.5, wid: r * 0.09, a: 0.9, ang: (x, y) => 0.5 + Math.sin(y * 0.2) * 0.6, colour: (x, y) => mix(lift(c, 0.4), lift(c, 1.5), Math.max(0, Math.min(1, 0.5 + Math.sin((x + y * 1.6) / (r * 0.18)) * 0.35 - (x - cx) / (r * 3)))) });
    ellipse(g, cx + r * 0.1, top + r * 0.15, r * 0.12, r * 0.15, '#c8a040');
    ellipse(g, cx + r * 0.07, top + r * 0.1, r * 0.04, r * 0.05, '#fff0c0', 0.8);
  }
}


// the neck and the shadow the jaw throws on it (painted before a collar, so the collar sits over it)
export function neckOf(g, rnd, { cx, cy, r, skin: skinName = 'fair' }) {
  const [, mid, shade] = (SKINS[skinName] ?? SKINS.fair).map(rgb);
  const neck = (p) => p.rect(cx - r * 0.55, cy + r * 0.6, r * 1.1, r * 1.2);
  g.fillStyle = css(mix(shade, mid, 0.55));
  g.beginPath();
  neck(g);
  g.fill();
  lay(g, rnd, { path: neck, box: [cx - r * 0.55, cy + r * 0.6, cx + r * 0.55, cy + r * 1.8], n: 120, len: r * 0.3, wid: r * 0.1, ang: () => Math.PI / 2, colour: (x) => mix(shade, mid, Math.max(0, Math.min(1, 0.7 - (x - cx) / r))) });
  glaze(g, cx + r * 0.1, cy + r * 1.0, r * 0.6, r * 0.3, lift(shade, 0.55), 0.6);
}

export function head(g, rnd, spec) {
  const { cx, cy, r, skin: skinName = 'fair', hair = '#4a3020', style = 'short', beard = 'none', hat = 'none', hatColour, turn = 0, look = 0, asleep = false, age = 0.4, sex = 'm', lips, eyes = '#4a3a2a' } = spec;
  const skin = (SKINS[skinName] ?? SKINS.fair).map(rgb);
  const [lit, mid, shade] = skin;
  const fx = cx + turn * r * 0.75; // the face’s middle line, turned
  if (spec.neck !== false) neckOf(g, rnd, spec);
  // the ear on the near side
  const ex = cx + (turn > 0 ? -1 : 1) * r * 0.97;
  ellipse(g, ex, cy + r * 0.15, r * 0.16, r * 0.3, lift(mid, 0.9));
  glaze(g, ex, cy + r * 0.15, r * 0.1, r * 0.2, shade, 0.5);
  // the face: its colour, then strokes round the form
  const face = outline(cx, cy, r, { turn, jaw: sex === 'f' ? 0.72 : 0.82 });
  g.beginPath();
  face(g);
  g.fillStyle = css(mid);
  g.fill();
  const form = shadeEgg(cx - r * 0.05, cy, r * 1.05, r * 1.4, skin, [-0.6, -0.5, 0.62]);
  const box = [cx - r * 1.1, cy - r * 1.4, cx + r * 1.1, cy + r * 1.3];
  lay(g, rnd, { path: face, box, n: 520, len: r * 0.32, wid: r * 0.1, a: 0.75, ang: (x, y) => Math.atan2(y - cy, x - cx) + Math.PI / 2, colour: form });
  lay(g, rnd, { path: face, box, n: 420, len: r * 0.16, wid: r * 0.05, a: 0.45, ang: (x, y) => Math.atan2(y - cy, x - cx) + Math.PI / 2, colour: (x, y) => lift(form(x, y), 1.03) });
  g.save();
  g.beginPath();
  face(g);
  g.clip();
  // the planes: the temple’s turn, the cheek under the bone, the jaw’s shadow side
  glaze(g, cx + r * 0.85, cy - r * 0.2, r * 0.5, r * 1.1, shade, 0.4);
  glaze(g, fx + r * 0.55, cy + r * 0.45, r * 0.35, r * 0.4, shade, 0.25);
  glaze(g, cx, cy + r * 1.2, r * 1.0, r * 0.25, shade, 0.25);
  // the cheek’s warmth and the lit forehead
  const warm = lips ?? mix(mid, '#c0504a', 0.55);
  glaze(g, fx - r * 0.5, cy + r * 0.38, r * 0.32, r * 0.24, warm, 0.22 + (1 - age) * 0.1);
  glaze(g, fx + r * 0.48, cy + r * 0.38, r * 0.28, r * 0.22, warm, 0.16);
  glaze(g, fx - r * 0.2, cy - r * 0.7, r * 0.55, r * 0.3, lit, 0.45);
  // the brow's shadow over each eye, the cheekbone's light, the jaw's turn into shadow, the face's own edge
  for (const side of [-1, 1]) glaze(g, fx + side * r * 0.4, cy - r * 0.14, r * 0.32, r * 0.11, shade, side > 0 ? 0.32 : 0.22);
  glaze(g, fx - r * 0.55, cy + r * 0.12, r * 0.24, r * 0.09, lit, 0.32, -0.3);
  glaze(g, cx + r * 0.35, cy + r * 1.05, r * 0.6, r * 0.18, lift(shade, 0.8), 0.4);
  g.strokeStyle = css(shade, 0.28);
  g.lineWidth = r * 0.06;
  g.beginPath();
  face(g);
  g.stroke();
  g.restore();
  // the eyes
  const near = 1;
  const far = 1 - Math.abs(turn) * 0.7;
  const eyeY = cy - r * 0.02;
  const ew = r * 0.3;
  const eh = r * 0.075;
  for (const side of [-1, 1]) {
    const k = side * turn > 0 ? far : near;
    eye(g, rnd, { x: fx + side * r * 0.4 * (side * turn > 0 ? far : 1), y: eyeY, w: ew * k, h: eh, iris: eyes, skin, look, asleep, lid: age });
  }
  for (const side of [-1, 1]) brow(g, rnd, { x: fx + side * r * 0.42 * (side * turn > 0 ? far : 1), y: eyeY - r * 0.27, w: r * 0.42, hair: lift(hair, sex === 'f' ? 0.8 : 0.7), thick: r * (sex === 'f' ? 0.035 : 0.06), tilt: side });
  // the nose: the shadow side, the lit bridge, the tip, the nostrils and the shadow it throws down
  const nx = cx + turn * r * 0.95;
  glaze(g, nx + r * 0.14, cy + r * 0.3, r * 0.14, r * 0.38, shade, 0.45);
  glaze(g, nx + r * 0.08, cy + r * 0.68, r * 0.3, r * 0.08, lift(shade, 0.7), 0.5);
  dab(g, nx - r * 0.05, cy + r * 0.25, r * 0.5, r * 0.06, Math.PI / 2 + 0.05, lift(lit, 1.06), 0.45, rnd);
  ellipse(g, nx, cy + r * 0.52, r * 0.13, r * 0.1, mix(mid, lit, 0.45), 0.85);
  ellipse(g, nx - r * 0.04, cy + r * 0.49, r * 0.05, r * 0.035, '#fff2e0', 0.55);
  for (const side of [-1, 1]) {
    ellipse(g, nx + side * r * 0.1, cy + r * 0.6, r * 0.05, r * 0.028, lift(shade, 0.45), 0.8, side * 0.3);
    g.strokeStyle = css(shade, 0.45);
    g.lineWidth = Math.max(0.8, r * 0.02);
    g.beginPath();
    g.arc(nx + side * r * 0.14, cy + r * 0.53, r * 0.08, side > 0 ? -0.8 : Math.PI - 0.6, side > 0 ? 1.2 : Math.PI + 1.3);
    g.stroke();
  }
  // the mouth: the upper lip in shadow, the lower lit, the line between darkest
  const my = cy + r * 0.86;
  const mw = r * 0.4;
  const lip = lips ?? mix(mid, '#a0404a', sex === 'f' ? 0.45 : 0.28);
  const mx = cx + turn * r * 0.72;
  g.beginPath();
  g.moveTo(mx - mw / 2, my);
  g.quadraticCurveTo(mx - mw * 0.2, my - r * 0.1, mx, my - r * 0.05);
  g.quadraticCurveTo(mx + mw * 0.2, my - r * 0.1, mx + mw / 2, my);
  g.closePath();
  g.fillStyle = css(lift(lip, 0.7), 0.85);
  g.fill();
  g.beginPath();
  g.moveTo(mx - mw / 2, my);
  g.quadraticCurveTo(mx, my + r * (sex === 'f' ? 0.17 : 0.12), mx + mw / 2, my);
  g.closePath();
  g.fillStyle = css(lip, 0.75);
  g.fill();
  glaze(g, mx - mw * 0.1, my + r * 0.06, mw * 0.22, r * 0.03, '#fff0e0', 0.35);
  g.strokeStyle = css(lift(shade, 0.4), 0.85);
  g.lineWidth = Math.max(0.8, r * 0.025);
  g.beginPath();
  g.moveTo(mx - mw / 2, my);
  g.quadraticCurveTo(mx, my + r * 0.02, mx + mw / 2, my - r * 0.01);
  g.stroke();
  glaze(g, mx, my + r * 0.24, mw * 0.4, r * 0.08, shade, 0.35);
  // the mouth's corners turned into the cheek, the groove down from the nose
  for (const side of [-1, 1]) ellipse(g, mx + side * mw * 0.52, my + r * 0.005, r * 0.035, r * 0.025, lift(shade, 0.5), 0.5);
  g.strokeStyle = css(shade, 0.16);
  g.lineWidth = Math.max(0.5, r * 0.02);
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(nx + side * r * 0.05, cy + r * 0.64);
    g.lineTo(mx + side * r * 0.06, my - r * 0.08);
    g.stroke();
  }
  blob(g, mx - r * 0.05, cy + r * 1.08, r * 0.16, lit, 0.3);
  // the years
  if (age > 0.45) {
    const k = (age - 0.45) * 1.6;
    g.strokeStyle = css(shade, 0.25 * k + 0.1);
    g.lineWidth = Math.max(0.6, r * 0.018);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(nx + side * r * 0.2, cy + r * 0.52);
      g.quadraticCurveTo(nx + side * r * 0.36, cy + r * 0.8, mx + side * mw * 0.62, my + r * 0.12);
      g.stroke();
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(fx + side * r * 0.62, eyeY + r * (i - 1) * 0.06);
        g.lineTo(fx + side * r * 0.78, eyeY + r * ((i - 1) * 0.1 - 0.02));
        g.stroke();
      }
      g.beginPath();
      g.moveTo(fx + side * r * 0.22, eyeY + r * 0.12);
      g.quadraticCurveTo(fx + side * r * 0.4, eyeY + r * 0.22, fx + side * r * 0.56, eyeY + r * 0.12);
      g.stroke();
    }
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(fx - r * 0.45, cy - r * (0.52 + i * 0.1));
      g.quadraticCurveTo(fx, cy - r * (0.56 + i * 0.1), fx + r * 0.45, cy - r * (0.52 + i * 0.1));
      g.stroke();
    }
  }
  beardOf(g, rnd, { cx, cy, r, hair, beard, turn });
  hairFront(g, rnd, { cx, cy, r, hair, style, turn, sex });
  hatOf(g, rnd, { cx, cy, r, hat, colour: hatColour });
}

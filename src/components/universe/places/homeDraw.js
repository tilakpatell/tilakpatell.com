// The words on a home station’s panels, painted: each panel’s picture drawn
// on a 2D canvas in its style (homePlan.js’s styles, homeWords.js’s words),
// every one of a station’s on one sheet, an atlas, so its panels are one
// texture and two draws. The DOM’s canvas, no three.js: homeDress.js puts the
// sheet on the panels.
//
//   packPanels(panels, { size }) → { size, ppm, cells: Map(panel id → { x, y, w, h }) } | null
//     every panel a cell its shape (but the screen and a terminal's, each drawn on its own), `ppm` pixels a metre (the most that fits, at most PPM, a panel
//     never wider than the sheet), packed in shelves; null where nothing fits
//   paintPanel(ctx, cell, panel, words, { accent, u, image }) paints one panel into its cell
//   paintCrt(ctx, w, h, lines, { typed, t }) a terminal’s screen, its lines typed out to `typed` characters
//   wrap(ctx, text, width) → lines

export const PPM = 150; // pixels a metre, at most
const GAP = 4;
const SANS = '"Archivo Variable", Archivo, system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';

export function packPanels(panels, { size = 2048 } = {}) {
  const list = panels.filter((p) => p.style !== 'screen' && p.style !== 'crt').map((p) => ({ id: p.id, w: p.w, h: p.h }));
  for (let ppm = PPM; ppm > 8; ppm *= 0.9) {
    const cells = new Map();
    const boxes = list.map((p) => {
      const k = Math.min(ppm, (size - 2 * GAP) / p.w);
      return { id: p.id, w: Math.max(8, Math.round(p.w * k)), h: Math.max(8, Math.round(p.h * k)) };
    });
    boxes.sort((a, b) => b.h - a.h);
    let x = GAP;
    let y = GAP;
    let row = 0;
    let fits = true;
    for (const b of boxes) {
      if (x + b.w + GAP > size) {
        x = GAP;
        y += row + GAP;
        row = 0;
      }
      if (y + b.h + GAP > size) {
        fits = false;
        break;
      }
      cells.set(b.id, { x, y, w: b.w, h: b.h });
      x += b.w + GAP;
      row = Math.max(row, b.h);
    }
    if (fits) return { size, ppm, cells };
  }
  return null;
}

export function wrap(ctx, text, width) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

// lines of text down a box, each wrapped, as many as fit
function textBlock(ctx, lines, { x, y, w, h, px, colour, face = SANS, weight = 400, gap = 1.35 }) {
  ctx.font = `${weight} ${px}px ${face}`;
  ctx.fillStyle = colour;
  let at = y;
  for (const line of lines) {
    for (const l of wrap(ctx, line, w)) {
      if (at + px > y + h) return at;
      ctx.fillText(l, x, at + px * 0.82);
      at += px * gap;
    }
  }
  return at;
}

function frame(ctx, c, accent, { fill = 'rgba(9, 13, 22, 0.94)', radius = 0.04 } = {}) {
  const r = Math.min(c.w, c.h) * radius;
  ctx.beginPath();
  ctx.roundRect(c.x, c.y, c.w, c.h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(2, c.h * 0.012);
  ctx.strokeStyle = rgba(accent, 0.85);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(c.x + r, c.y + ctx.lineWidth, c.w - 2 * r, Math.max(3, c.h * 0.02));
}

const STYLES = {
  plaque(ctx, c, words, { accent }) {
    frame(ctx, c, accent);
    const pad = c.h * 0.09;
    const x = c.x + pad;
    const w = c.w - 2 * pad;
    let y = c.y + pad * 1.2;
    const big = c.h * 0.13;
    y = textBlock(ctx, [words.title], { x, y, w, h: big * 2.6, px: big, colour: '#ffffff', weight: 700, gap: 1.15 });
    if (words.sub) y = textBlock(ctx, [words.sub], { x, y: y + big * 0.1, w, h: big * 1.9, px: big * 0.62, colour: accent, weight: 600 });
    const foot = words.foot ? big * 0.5 : 0;
    textBlock(ctx, words.lines ?? [], { x, y: y + big * 0.35, w, h: c.y + c.h - pad - foot * 1.6 - y - big * 0.35, px: big * 0.5, colour: 'rgba(230, 236, 245, 0.9)' });
    if (words.foot) textBlock(ctx, [words.foot], { x, y: c.y + c.h - pad - foot * 1.25, w, h: foot * 1.4, px: foot * 0.86, colour: rgba(accent, 0.85), face: MONO });
  },
  paper(ctx, c, words, { accent }) {
    ctx.fillStyle = '#f5f2ea';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = accent;
    ctx.fillRect(c.x, c.y, c.w, c.h * 0.025);
    const pad = c.h * 0.08;
    const x = c.x + pad;
    const w = c.w - 2 * pad;
    const big = c.h * 0.1;
    let y = textBlock(ctx, [words.title], { x, y: c.y + pad, w, h: big * 1.4, px: big, colour: '#1c1f26', weight: 700 });
    if (words.sub) y = textBlock(ctx, [words.sub], { x, y, w, h: big, px: big * 0.6, colour: '#5c5f69', weight: 600 });
    ctx.fillStyle = 'rgba(28, 31, 38, 0.18)';
    ctx.fillRect(x, y + big * 0.25, w, Math.max(1, c.h * 0.004));
    textBlock(ctx, words.lines ?? [], { x, y: y + big * 0.5, w, h: c.y + c.h - pad - y - big * 0.5, px: big * 0.5, colour: '#272a33', gap: 1.45 });
  },
  portrait(ctx, c, words, { accent, image }) {
    ctx.fillStyle = '#0b0f17';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    const band = c.h * 0.2;
    if (image) {
      // (covering the space above the band, its middle kept)
      const bw = c.w;
      const bh = c.h - band;
      const k = Math.max(bw / image.width, bh / image.height);
      const sw = bw / k;
      const sh = bh / k;
      ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2.6, sw, sh, c.x, c.y, bw, bh);
    }
    ctx.fillStyle = 'rgba(9, 13, 22, 0.96)';
    ctx.fillRect(c.x, c.y + c.h - band, c.w, band);
    ctx.fillStyle = accent;
    ctx.fillRect(c.x, c.y + c.h - band, c.w, Math.max(3, band * 0.05));
    const pad = band * 0.16;
    const y = textBlock(ctx, [words.title], { x: c.x + pad, y: c.y + c.h - band + pad, w: c.w - 2 * pad, h: band * 0.45, px: band * 0.3, colour: '#ffffff', weight: 700 });
    textBlock(ctx, [words.sub], { x: c.x + pad, y, w: c.w - 2 * pad, h: band * 0.4, px: band * 0.15, colour: accent, weight: 600 });
    ctx.lineWidth = Math.max(4, c.w * 0.015);
    ctx.strokeStyle = rgba(accent, 0.9);
    ctx.strokeRect(c.x + ctx.lineWidth / 2, c.y + ctx.lineWidth / 2, c.w - ctx.lineWidth, c.h - ctx.lineWidth);
  },
  sign(ctx, c, words, { accent }) {
    ctx.clearRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = 'rgba(8, 11, 18, 0.88)';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.textAlign = 'center';
    ctx.shadowColor = accent;
    ctx.shadowBlur = c.h * 0.08;
    ctx.font = `800 ${c.h * 0.46}px ${SANS}`;
    ctx.fillStyle = accent;
    ctx.fillText(words.title, c.x + c.w / 2, c.y + c.h * 0.56, c.w * 0.94);
    ctx.shadowBlur = 0;
    ctx.font = `500 ${c.h * 0.15}px ${SANS}`;
    ctx.fillStyle = 'rgba(240, 244, 250, 0.92)';
    ctx.fillText(words.sub ?? '', c.x + c.w / 2, c.y + c.h * 0.84, c.w * 0.94);
    ctx.textAlign = 'left';
  },
  way(ctx, c, words, { accent }) {
    ctx.fillStyle = 'rgba(8, 11, 18, 0.9)';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = accent;
    const a = c.h * 0.32;
    ctx.beginPath();
    ctx.moveTo(c.x + c.h * 0.5, c.y + c.h / 2 - a);
    ctx.lineTo(c.x + c.h * 0.5 + a, c.y + c.h / 2 + a * 0.7);
    ctx.lineTo(c.x + c.h * 0.5 - a, c.y + c.h / 2 + a * 0.7);
    ctx.fill();
    ctx.font = `600 ${c.h * 0.36}px ${SANS}`;
    ctx.fillText(words.title, c.x + c.h * 1.1, c.y + c.h * 0.63, c.w - c.h * 1.3);
  },
  crt(ctx, c, words) {
    paintCrt(ctx, c, words.lines ?? [], { title: words.title });
  },
  holo(ctx, c, words, { accent }) {
    ctx.clearRect(c.x, c.y, c.w, c.h);
    ctx.textAlign = 'center';
    ctx.shadowColor = accent;
    ctx.shadowBlur = c.h * 0.12;
    ctx.font = `800 ${c.h * 0.36}px ${SANS}`;
    ctx.fillStyle = rgba(accent, 0.95);
    ctx.fillText(words.title, c.x + c.w / 2, c.y + c.h * 0.48, c.w * 0.96);
    ctx.font = `500 ${c.h * 0.13}px ${SANS}`;
    ctx.fillStyle = 'rgba(225, 240, 255, 0.85)';
    ctx.fillText(words.sub ?? '', c.x + c.w / 2, c.y + c.h * 0.74, c.w * 0.96);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  },
  badge(ctx, c, words, { accent }) {
    ctx.clearRect(c.x, c.y, c.w, c.h);
    const r = Math.min(c.w, c.h) / 2;
    const g = ctx.createRadialGradient(c.x + r, c.y + r, r * 0.1, c.x + r, c.y + r, r);
    g.addColorStop(0, rgba(accent, 0.55));
    g.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = g;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.textAlign = 'center';
    ctx.font = `800 ${r * 0.52}px ${SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(words.badge ?? words.title, c.x + r, c.y + r * 1.18, c.w * 0.9);
    ctx.textAlign = 'left';
  },
  floor(ctx, c, words, { accent }) {
    ctx.clearRect(c.x, c.y, c.w, c.h);
    if (words.timeline) {
      // (a line down the middle, a mark and a label for each role, oldest at the bottom: by the lobby)
      const x = c.x + c.w / 2;
      ctx.fillStyle = rgba(accent, 0.75);
      ctx.fillRect(x - c.w * 0.03, c.y, c.w * 0.06, c.h);
      const n = words.lines.length;
      ctx.font = `700 ${c.w * 0.16}px ${SANS}`;
      ctx.textAlign = 'center';
      words.lines.forEach((l, i) => {
        const y = c.y + c.h - ((i + 0.5) / n) * c.h;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(x, y, c.w * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillText(l, x, y + c.w * 0.36);
      });
      ctx.textAlign = 'left';
      return;
    }
    const r = Math.min(c.w, c.h) / 2;
    ctx.lineWidth = r * 0.06;
    ctx.strokeStyle = rgba(accent, 0.9);
    ctx.beginPath();
    ctx.arc(c.x + r, c.y + r, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `800 ${r * 0.34}px ${SANS}`;
    ctx.fillText('E', c.x + r, c.y + r * 0.92);
    ctx.font = `600 ${r * 0.15}px ${SANS}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillText(words.title ?? 'Open the page', c.x + r, c.y + r * 1.28);
    ctx.textAlign = 'left';
  },
};

export function paintPanel(ctx, cell, panel, words, extra) {
  const paint = STYLES[panel.style] ?? STYLES.plaque;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cell.x, cell.y, cell.w, cell.h);
  ctx.clip();
  paint(ctx, cell, words ?? { title: '' }, extra);
  ctx.restore();
}

// a terminal’s screen: green on black, scan lines, the lines typed out to `typed` characters
export function paintCrt(ctx, c, lines, { typed = Infinity, title = '' } = {}) {
  ctx.fillStyle = '#021208';
  ctx.fillRect(c.x, c.y, c.w, c.h);
  const pad = c.h * 0.07;
  const px = Math.min(c.h * 0.07, (c.w - 2 * pad) / 44);
  ctx.font = `500 ${px}px ${MONO}`;
  let left = typed;
  let y = c.y + pad;
  if (title) {
    ctx.fillStyle = 'rgba(125, 255, 154, 0.55)';
    ctx.fillText(title, c.x + pad, y + px);
    y += px * 1.6;
  }
  // (as many of the last lines as fit, the cursor on the last)
  const fit = Math.max(1, Math.floor((c.y + c.h - pad - y) / (px * 1.32)));
  const shown = [];
  for (const l of lines) {
    if (left <= 0) break;
    shown.push(l.slice(0, Math.max(0, left)));
    left -= l.length + 1;
  }
  ctx.fillStyle = '#7dff9a';
  ctx.shadowColor = '#7dff9a';
  ctx.shadowBlur = px * 0.4;
  for (const l of shown.slice(-fit)) {
    ctx.fillText(l, c.x + pad, y + px, c.w - 2 * pad);
    y += px * 1.32;
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let s = c.y; s < c.y + c.h; s += Math.max(2, c.h / 160)) ctx.fillRect(c.x, s, c.w, Math.max(1, c.h / 420));
}

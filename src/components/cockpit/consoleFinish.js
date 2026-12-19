// Instrument banks and their aligned pigment, light and surface maps.
const GLYPHS = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
export function paintConsole(painted, rng, shade, { w = 512, h = 256, base = '#2a2b2e', seed = 11, lit = 0.35, palette = ['#ff4a3d', '#ffb02e', '#58e07a', '#5cc8ff', '#f4f1e8'], labels = true, grilles = 2 } = {}) {
  const r = rng(seed);
  // the layout first, so the face, its glow and its bump agree
  const items = [];
  const banks = [];
  const rows = 3 + Math.floor(r() * 2);
  const rowHeight = 0.8 / rows;
  for (let row = 0; row < rows; row++) {
    const y = 0.05 + row * rowHeight;
    const widths = [0.27 + r() * 0.12, 0.23 + r() * 0.1];
    widths.push(0.92 - widths[0] - widths[1]);
    let left = 0.04;
    for (const width of widths) {
      const legend = Array.from({ length: 3 + Math.floor(r() * 4) }, () => GLYPHS[Math.floor(r() * GLYPHS.length)]).join('');
      banks.push({ x: left, y, w: width - 0.011, h: rowHeight - 0.018, legend });
      const kind = r();
      const type = kind < 0.53 ? 'btn' : kind < 0.8 ? 'knob' : 'tog';
      const size = Math.max(0.018, Math.min(0.035, (h / w) * rowHeight * 0.38));
      const pitch = size * 1.55;
      const count = Math.floor((width - 0.042) / pitch);
      const bankColor = palette[Math.floor(r() * palette.length)];
      for (let i = 0; i < count; i++) {
        const color = i === count - 1 && r() > 0.65 ? palette[0] : bankColor;
        items.push({ type, x: left + 0.014 + pitch * i, y: y + rowHeight * 0.40, s: size, color, lit: r() < lit });
      }
      left += width;
    }
  }
  const grill = Array.from({ length: grilles }, (_, i) => ({ x: 0.06 + (0.88 * i) / grilles, y: 0.875, w: 0.76 / grilles, h: 0.065 }));

  const map = painted(w, h, (g, W, H) => {
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    // panel insets
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.lineWidth = 2;
    g.strokeRect(4, 4, W - 8, H - 8);
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.strokeRect(6, 6, W - 12, H - 12);
    g.font = `${Math.round(H * 0.025)}px monospace`;
    for (const bank of banks) {
      const x = bank.x * W;
      const y = bank.y * H;
      g.fillStyle = 'rgba(8,11,14,0.19)';
      g.fillRect(x, y, bank.w * W, bank.h * H);
      g.strokeStyle = 'rgba(10,11,13,0.68)';
      g.lineWidth = 1;
      g.strokeRect(x, y, bank.w * W, bank.h * H);
      g.fillStyle = 'rgba(211,214,201,0.67)';
      if (labels) g.fillText(bank.legend, x + 0.014 * W, y + rowHeight * H * 0.27);
    }
    for (const q of grill) {
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(q.x * W, q.y * H, q.w * W, q.h * H);
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      for (let k = 0; k < q.h * H; k += 3) {
        g.beginPath();
        g.moveTo(q.x * W, q.y * H + k);
        g.lineTo((q.x + q.w) * W, q.y * H + k);
        g.stroke();
      }
    }
    for (const it of items) {
      const px = it.x * W;
      const py = it.y * H;
      const s = it.s * W;
      if (it.type === 'btn') {
        g.fillStyle = 'rgba(0,0,0,0.65)';
        g.fillRect(px - 1, py - 1, s + 2, s + 2);
        const lens = g.createLinearGradient(px, py, px, py + s);
        lens.addColorStop(0, shade(it.color, it.lit ? -0.19 : -0.66));
        lens.addColorStop(1, shade(it.color, it.lit ? -0.57 : -0.93));
        g.fillStyle = lens;
        g.fillRect(px, py, s, s);
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.fillRect(px + 1, py + 1, s - 2, 1);
      } else if (it.type === 'knob') {
        g.fillStyle = '#111';
        g.beginPath();
        g.arc(px + s / 2, py + s / 2, s * 0.55, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#5b5c60';
        g.beginPath();
        g.arc(px + s / 2, py + s / 2, s * 0.4, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = it.lit ? it.color : '#d8d4c8';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(px + s / 2, py + s / 2);
        g.lineTo(px + s / 2, py + s * 0.12);
        g.stroke();
      } else {
        g.fillStyle = '#121212';
        g.fillRect(px, py, s * 0.7, s * 1.2);
        g.fillStyle = '#c9c6bd';
        g.fillRect(px + s * 0.2, py - s * 0.15, s * 0.3, s * 0.7);
      }
    }
  });
  const glow = painted(w, h, (g, W, H) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    for (const it of items) {
      if (!it.lit) continue;
      const px = it.x * W;
      const py = it.y * H;
      const s = it.s * W;
      g.fillStyle = it.color;
      if (it.type === 'btn') {
        // The diffuser has a coloured border around its luminous centre.
        g.fillRect(px + s * 0.13, py + s * 0.16, s * 0.74, s * 0.62);
      } else if (it.type === 'knob') {
        g.beginPath();
        g.arc(px + s / 2, py + s * 0.15, s * 0.1, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  const bump = painted(w, h, (g, W, H) => controlFinish(g, W, H, items, grill, banks, r), { srgb: false });
  return { map, glow, bump };
}

// Control faces pack height (R), roughness (G) and metalness (B) together.
// Anodized brushed metal chassis with finger-wear gloss patches around switch
// banks, recessed bank border grooves, metallic bezels and bare-metal toggles.
function controlFinish(g, w, h, items, grilles, banks, r) {
  g.fillStyle = 'rgb(124,175,72)';
  g.fillRect(0, 0, w, h);

  // Anodized brushed-metal grain across the chassis face.
  for (let i = 0; i < 64; i++) {
    const gy = r() * h;
    const gx = r() * w * 0.4;
    const gw = w * (0.35 + r() * 0.65);
    const rough = Math.round(152 + r() * 43);
    const metal = Math.round(58 + r() * 38);
    g.fillStyle = `rgba(128,${rough},${metal},0.45)`;
    g.fillRect(gx, gy, gw, 1);
  }

  // Chassis bevel / metallic rim edge.
  g.strokeStyle = 'rgb(154,118,158)';
  g.lineWidth = 2;
  g.strokeRect(4, 4, w - 8, h - 8);

  // Switch banks: finger-wear gloss patches (G = 115..195) + recessed border grooves.
  for (const bank of banks) {
    const bx = bank.x * w;
    const by = bank.y * h;
    const bw = bank.w * w;
    const bh = bank.h * h;
    const cx = bx + bw * 0.48;
    const cy = by + bh * 0.56;
    const rad = Math.max(bw, bh) * 0.52;
    const wear = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    wear.addColorStop(0, 'rgba(126,118,125,0.65)');
    wear.addColorStop(0.55, 'rgba(124,148,102,0.35)');
    wear.addColorStop(1, 'rgba(124,185,72,0)');
    g.fillStyle = wear;
    g.fillRect(bx, by, bw, bh);

    g.strokeStyle = 'rgb(56,222,42)';
    g.lineWidth = 2.5;
    g.strokeRect(bx, by, bw, bh);
    g.strokeStyle = 'rgb(148,126,148)';
    g.lineWidth = 1;
    g.strokeRect(bx + 2, by + 2, Math.max(1, bw - 4), Math.max(1, bh - 4));
  }

  for (const q of grilles) {
    g.fillStyle = 'rgb(90,195,115)';
    g.fillRect(q.x * w, q.y * h, q.w * w, q.h * h);
    g.fillStyle = 'rgb(30,242,35)';
    for (let y = 1; y < q.h * h; y += 3) g.fillRect(q.x * w, q.y * h + y, q.w * w, 1);
  }
  for (const it of items) {
    const x = it.x * w;
    const y = it.y * h;
    const s = it.s * w;
    if (it.type === 'knob') {
      g.fillStyle = 'rgb(48,210,64)';
      g.beginPath();
      g.arc(x + s / 2, y + s / 2, s * 0.55, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgb(220,150,165)';
      g.beginPath();
      g.arc(x + s / 2, y + s / 2, s * 0.4, 0, Math.PI * 2);
      g.fill();
    } else if (it.type === 'tog') {
      g.fillStyle = 'rgb(46,220,68)';
      g.fillRect(x, y, s * 0.7, s * 1.2);
      g.fillStyle = 'rgb(205,112,250)';
      g.fillRect(x + s * 0.2, y - s * 0.15, s * 0.3, s * 0.7);
    } else {
      g.fillStyle = 'rgb(56,230,60)';
      g.fillRect(x - 1, y - 1, s + 2, s + 2);
      g.fillStyle = 'rgb(179,98,12)';
      g.fillRect(x, y, s, s);
    }
  }
}

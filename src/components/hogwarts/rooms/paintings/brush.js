// The painter’s hand, for the castle’s pictures (./index.js): everything a
// canvas is painted with, in a browser’s 2D context. A picture is painted in
// its own space a thousand units wide (the context scaled to the cell), so a
// stroke is the same stroke at any size the tier paints at.
//
// The look comes from three things done together: form shaded by strokes
// laid along it (a colour asked of the form at each stroke’s foot, so the
// shading is the brushwork), a stroke made of bristles (a few thin lines of
// slightly different colour side by side, which is what a brush leaves), and
// age over the whole (a warm varnish, dirt toward the frame, the weave of the
// canvas and the cracks of old paint).
//
//   rand(seed) → () => [0, 1)
//   rgb(hex | [r, g, b]) → [r, g, b] 0..255; css(c, a); mix(a, b, t); lift(c, k) (k > 1 lighter)
//   blob(g, x, y, r, c, a): a soft round glow, gone at its edge
//   dab(g, x, y, len, wid, ang, c, a, rnd): one stroke of a loaded brush
//   lay(g, rnd, { path, n, box, len, wid, ang(x, y), colour(x, y), a }): strokes inside a shape
//   shadeEgg(cx, cy, rx, ry, [lit, mid, shade], light) → colour(x, y) of a lit rounded form
//   folds(g, rnd, …): cloth hanging in folds
//   age(g, rnd, w, h, { varnish, cracks, weave, dirt }): the years over a picture

export function rand(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rgb(c) {
  if (Array.isArray(c)) return c;
  let h = c.replace('#', '');
  if (h.length === 3) h = h.replace(/./g, (x) => x + x);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
export const css = (c, a = 1) => {
  const [r, g, b] = rgb(c);
  return a >= 1 ? `rgb(${clamp(r)},${clamp(g)},${clamp(b)})` : `rgba(${clamp(r)},${clamp(g)},${clamp(b)},${a})`;
};
export const mix = (a, b, t) => {
  const p = rgb(a);
  const q = rgb(b);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
};
// (lighter toward a warm white, darker toward a warm black: old paint never goes grey)
export const lift = (c, k) => (k >= 1 ? mix(c, [255, 246, 226], Math.min(1, k - 1)) : mix(c, [18, 12, 8], Math.min(1, 1 - k)));
export const jitter = (c, rnd, k = 10) => rgb(c).map((v) => v + (rnd() - 0.5) * 2 * k);

export function blob(g, x, y, r, c, a = 1) {
  if (r <= 0) return;
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, css(c, a));
  grad.addColorStop(0.55, css(c, a * 0.45));
  grad.addColorStop(1, css(c, 0));
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// a soft ellipse (a glaze laid over a form: a cheek’s warmth, an eye’s socket)
export function glaze(g, x, y, rx, ry, c, a = 1, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(1, ry / rx);
  blob(g, 0, 0, rx, c, a);
  g.restore();
}

export function ellipse(g, x, y, rx, ry, c, a = 1, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, Math.PI * 2);
  g.fillStyle = css(c, a);
  g.fill();
}

// one stroke: a few bristles side by side, each a hair different, thinning at both ends
export function dab(g, x, y, len, wid, ang, c, a, rnd) {
  const cs = Math.cos(ang);
  const sn = Math.sin(ang);
  const n = wid > 3 ? 4 : wid > 1.2 ? 3 : 1;
  const base = rgb(c);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const off = n === 1 ? 0 : (i / (n - 1) - 0.5) * wid;
    const bx = x - sn * off;
    const by = y + cs * off;
    const l = len * (0.75 + rnd() * 0.3);
    const bow = (rnd() - 0.5) * len * 0.12;
    g.strokeStyle = css(jitter(base, rnd, 9), a * (0.7 + rnd() * 0.3));
    g.lineWidth = Math.max(0.5, (wid / n) * (1.1 + rnd() * 0.6));
    g.beginPath();
    g.moveTo(bx - (cs * l) / 2, by - (sn * l) / 2);
    g.quadraticCurveTo(bx - sn * bow, by + cs * bow, bx + (cs * l) / 2, by + (sn * l) / 2);
    g.stroke();
  }
}

// strokes laid inside a shape (the path, clipped to), each coloured by the form where it starts
export function lay(g, rnd, { path = null, n = 400, box, len = 30, wid = 8, ang = () => 0, colour, a = 0.8 }) {
  g.save();
  if (path) {
    g.beginPath();
    path(g);
    g.clip();
  }
  const [x0, y0, x1, y1] = box;
  for (let i = 0; i < n; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const y = y0 + rnd() * (y1 - y0);
    dab(g, x, y, len * (0.6 + rnd() * 0.7), wid * (0.7 + rnd() * 0.6), ang(x, y) + (rnd() - 0.5) * 0.35, colour(x, y), a, rnd);
  }
  g.restore();
  // (a clip’s edge is hard, a pixel staircase at arm’s length: a soft line of the form’s own colours along it,
  // a couple of texels wide, feathers it into what is behind)
  if (path) {
    const px = 1 / Math.max(1e-6, Math.abs(g.getTransform?.().a ?? 1));
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    g.beginPath();
    path(g);
    g.lineJoin = 'round';
    for (const [w, k] of [[2.6, 0.18], [1.3, 0.32]]) {
      g.lineWidth = w * px;
      g.strokeStyle = css(mix(colour(cx, cy), colour(x0 + (x1 - x0) * 0.85, y0 + (y1 - y0) * 0.6), 0.5), k);
      g.stroke();
    }
  }
}

// a rounded form lit from `light` (a direction in the picture, toward the light, and up out of it):
// lit, mid and shade mixed by how much the surface faces it, a little reflected light at the far edge
export function shadeEgg(cx, cy, rx, ry, [lit, mid, shade], light = [-0.55, -0.6, 0.6]) {
  const [lx, ly, lz] = light;
  const ll = Math.hypot(lx, ly, lz);
  return (x, y) => {
    const u = (x - cx) / rx;
    const v = (y - cy) / ry;
    const d = Math.min(1, u * u + v * v);
    const nz = Math.sqrt(1 - d);
    const k = (u * lx + v * ly + nz * lz) / ll;
    const rim = Math.max(0, d - 0.82) * 1.6;
    if (k > 0.55) return mix(mid, lit, Math.min(1, (k - 0.55) / 0.4));
    if (k > 0.05) return mix(shade, mid, (k - 0.05) / 0.5);
    return mix(shade, mid, rim * 0.5);
  };
}

// cloth hanging in folds inside a shape: bands of light and dark running down it, each stroke along the fall
export function folds(g, rnd, { path, box, cloth, n = 700, wid = 12, len = 60, fold = 7, light = -0.5, sheen = 0.25 }) {
  const [x0, , x1] = box;
  const span = x1 - x0;
  const phase = rnd() * 6;
  const base = rgb(cloth);
  const k = (x, y) => {
    const t = (x - x0) / span;
    const wave = Math.sin(t * fold * Math.PI + phase + Math.sin(y * 0.01 + phase) * 0.8);
    const side = (0.5 - t) * light * 2;
    return 0.55 + wave * 0.28 + side * 0.25;
  };
  lay(g, rnd, {
    path,
    box,
    n,
    len,
    wid,
    a: 0.85,
    ang: (x, y) => Math.PI / 2 + Math.sin((x - x0) * 0.02 + y * 0.004) * 0.18,
    colour: (x, y) => {
      const v = Math.max(0.22, k(x, y));
      return v > 0.75 ? mix(base, lift(base, 1 + sheen), (v - 0.75) * 3) : mix(lift(base, 0.32), base, Math.max(0, v) / 0.75);
    },
  });
}

// a crack network: lines wandering from seeds, branching, each a dark hair with a lit lip
function cracks(g, rnd, w, h, n) {
  g.lineCap = 'round';
  const walk = (x, y, ang, steps, depth) => {
    const pts = [[x, y]];
    for (let i = 0; i < steps; i++) {
      ang += (rnd() - 0.5) * 1.1;
      x += Math.cos(ang) * (6 + rnd() * 10);
      y += Math.sin(ang) * (6 + rnd() * 10);
      pts.push([x, y]);
      if (depth < 2 && rnd() < 0.12) walk(x, y, ang + (rnd() < 0.5 ? 1.4 : -1.4), steps >> 1, depth + 1);
    }
    for (const [col, off, lw] of [['rgba(255,240,210,0.10)', 0.9, 0.9], ['rgba(16,10,6,0.42)', 0, 0.8]]) {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px + off, py + off) : g.moveTo(px + off, py + off)));
      g.stroke();
    }
  };
  for (let i = 0; i < n; i++) walk(rnd() * w, rnd() * h, rnd() * Math.PI * 2, 6 + Math.floor(rnd() * 14), 0);
}

export function age(g, rnd, w, h, { varnish = 0.18, cracks: nCracks = 60, weave = 0.05, dirt = 0.55, tone = '#8a6220', px = 1 } = {}) {
  // the weave of the canvas, under everything else that age does (a thread every two pixels, whatever the size)
  if (weave > 0) {
    const step = Math.max(2, px * 2);
    g.globalAlpha = weave;
    g.fillStyle = '#000';
    for (let y = 0; y < h; y += step) g.fillRect(0, y, w, px * 0.8);
    g.fillStyle = '#fff';
    for (let x = 0; x < w; x += step) g.fillRect(x, 0, px * 0.8, h);
    g.globalAlpha = 1;
  }
  // a broken texture of light and dark: the paint’s own body, catching the light unevenly
  for (let i = 0; i < 900; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,240,200,0.035)' : 'rgba(0,0,0,0.045)';
    g.fillRect(x, y, 2 + rnd() * 10, 1 + rnd() * 3);
  }
  // the varnish gone amber
  if (varnish > 0) {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = css(tone, varnish * 2.2);
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = css(tone, varnish * 0.35);
    g.fillRect(0, 0, w, h);
  }
  // dirt toward the frame, where no cleaner’s cloth reached
  if (dirt > 0) {
    const r = Math.hypot(w, h) / 2;
    const vig = g.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(12,8,4,${dirt})`);
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
  }
  if (nCracks > 0) cracks(g, rnd, w, h, nCracks);
}

// lettering in an old hand (a plate’s name, a map’s cartouche): the serif the browser has
export function letter(g, text, x, y, { size = 24, c = '#2a1e12', a = 0.9, align = 'center', italic = true, weight = 400 } = {}) {
  g.font = `${italic ? 'italic ' : ''}${weight} ${size}px Georgia, 'Times New Roman', serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = css(c, a);
  g.fillText(text, x, y);
}

// paper: a warm sheet, foxed with brown spots, darker at the edges
export function paper(g, rnd, w, h, { colour = '#e4d3ad', fox = 40 } = {}) {
  g.fillStyle = css(colour);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) blob(g, rnd() * w, rnd() * h, 20 + rnd() * 90, rnd() < 0.5 ? lift(colour, 1.08) : lift(colour, 0.9), 0.25);
  for (let i = 0; i < fox; i++) blob(g, rnd() * w, rnd() * h, 2 + rnd() * 9, '#9a6a38', 0.35 + rnd() * 0.3);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(120,90,50,0.06)' : 'rgba(255,250,235,0.08)';
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1);
  }
  const r = Math.hypot(w, h) / 2;
  const vig = g.createRadialGradient(w / 2, h / 2, r * 0.55, w / 2, h / 2, r);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(110,70,30,0.45)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);
}
